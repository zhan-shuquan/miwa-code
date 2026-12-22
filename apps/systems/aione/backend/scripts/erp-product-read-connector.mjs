// @ts-check
import { createHash } from "node:crypto";
import { imageDerivative } from "../src/services/selection-image-preview.js";
import {
  CHUNK_BYTES,
  MAX_IMAGE_BYTES,
} from "../src/services/erp-product-read-contract.js";

// Called inside the existing connector. Independent bounded read lane; no business writes.
export function createErpProductReadCycle({
  erp,
  api,
  now = Date.now,
  imageProductionEnabled = false,
}) {
  let nextSnapshot = 0;
  return async function cycle() {
    try {
      if (now() >= nextSnapshot) {
        const data = await erp("erp-product-read.py", {
          action: "snapshot",
        });
        if (!data.ok) throw Error("ERP catalogue snapshot unavailable");
        await api("/connector/catalogue/snapshot", data.result);
        nextSnapshot = now() + 60000;
      }
      const { jobs } = await api("/connector/catalogue/claim", {});
      let healthy = true;
      await Promise.all(
        jobs.map(async (j) => {
          try {
            const r = await erp("erp-product-read.py", {
              action: "image",
              itemCode: j.itemCode,
              assetId: j.assetId,
              sha256: j.sha256,
              memberId: j.memberId,
            });
            if (!r.ok) {
              if (r.error === "erp_read_failed") healthy = false;
              throw Error("Image unavailable");
            }
            const original = Buffer.from(r.result.base64, "base64");
            if (
              !original.length ||
              original.length > MAX_IMAGE_BYTES ||
              createHash("sha256").update(original).digest("hex") !== j.sha256
            )
              throw Error("Image integrity");
            const bytes =
              j.variant === "original"
                ? original
                : await imageDerivative(
                    { bytes: original, sha256: j.sha256 },
                    j.variant,
                  );
            const contentType =
              j.variant === "original" ? r.result.contentType : "image/webp";
            const contentHash = createHash("sha256")
              .update(bytes)
              .digest("hex");
            for (let offset = 0; offset < bytes.length; offset += CHUNK_BYTES)
              await api("/connector/catalogue/results/" + j.id, {
                leaseToken: j.leaseToken,
                offset,
                base64: bytes
                  .subarray(offset, offset + CHUNK_BYTES)
                  .toString("base64"),
                contentHash,
                contentType,
                final: offset + CHUNK_BYTES >= bytes.length,
              });
          } catch {
            await api("/connector/catalogue/results/" + j.id, {
              leaseToken: j.leaseToken,
              error: "image_unavailable",
            }).catch(() => {});
          }
        }),
      );
      // Reuse the same bounded read lane and ERP adapter. Scanning never writes files.
      if (imageProductionEnabled) {
        try {
          const {jobs: scans} = await api("/connector/artwork/scans/claim", {});
          for (const job of scans.slice(0, 1)) {
            try {
              const result = await erp("erp-product-read.py", {action:"scan",itemCode:job.itemCode,memberId:job.memberId});
              if (!result.ok) throw Error("scan_unavailable");
              await api("/connector/artwork/scans/"+job.id, {leaseToken:job.leaseToken,scan:result.result});
            } catch {
              await api("/connector/artwork/scans/"+job.id, {leaseToken:job.leaseToken,error:"scan_unavailable"}).catch(()=>{});
            }
          }
        } catch { /* Scan failures do not change the existing catalogue heartbeat. */ }
      }
      if (!healthy) nextSnapshot = 0;
      await api("/connector/catalogue/heartbeat", {
        state: healthy ? "online" : "erp_unavailable",
      });
      return jobs.length;
    } catch (error) {
      console.warn(
        "ErpProduct read cycle pending: " +
          (error.code || error.status || "read_unavailable"),
      );
      nextSnapshot = 0;
      await api("/connector/catalogue/heartbeat", {
        state: "erp_unavailable",
      }).catch(() => {});
      return 0;
    }
  };
}
