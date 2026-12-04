// @ts-check
import { createHash } from "node:crypto";
import { imageDerivative } from "../src/services/selection-image-preview.js";
import {
  CHUNK_BYTES,
  MAX_IMAGE_BYTES,
} from "../src/services/artwork-read-contract.js";

// Called inside the existing connector. Independent bounded read lane; no business writes.
export function createArtworkReadCycle({
  erp,
  api,
  now = Date.now,
  production = false,
}) {
  let nextSnapshot = 0;
  return async function cycle() {
    try {
      if (now() >= nextSnapshot) {
        const data = await erp("erp-artwork-read.py", {
          action: production ? "catalogue_v2" : "snapshot",
        });
        if (!data.ok) throw Error("ERP artwork snapshot unavailable");
        await api("/connector/artwork/snapshot", data.result);
        nextSnapshot = now() + 60000;
      }
      if (production) {
        const reads = await api("/connector/artwork/scans/claim", {});
        for (const j of reads.jobs) {
          try {
            const result = await erp("erp-artwork-read.py", {
              action: "scan_v2",
              itemCode: j.itemCode,
              memberId: j.memberId,
            });
            await api("/connector/artwork/scans/" + j.id, {
              leaseToken: j.leaseToken,
              ...(result.ok
                ? { scan: result.result }
                : { error: "scan_unavailable" }),
            });
          } catch {
            await api("/connector/artwork/scans/" + j.id, {
              leaseToken: j.leaseToken,
              error: "scan_unavailable",
            }).catch(() => {});
          }
        }
      }
      const { jobs } = await api("/connector/artwork/claim", {});
      let healthy = true;
      await Promise.all(
        jobs.map(async (j) => {
          try {
            const r = await erp("erp-artwork-read.py", {
              action: production ? "image_v2" : "image",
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
              await api("/connector/artwork/results/" + j.id, {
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
            await api("/connector/artwork/results/" + j.id, {
              leaseToken: j.leaseToken,
              error: "image_unavailable",
            }).catch(() => {});
          }
        }),
      );
      if (!healthy) nextSnapshot = 0;
      await api("/connector/artwork/heartbeat", {
        state: healthy ? "online" : "erp_unavailable",
      });
      return jobs.length;
    } catch (error) {
      console.warn(
        "Artwork read cycle pending: " +
          (error.code || error.status || "read_unavailable"),
      );
      nextSnapshot = 0;
      await api("/connector/artwork/heartbeat", {
        state: "erp_unavailable",
      }).catch(() => {});
      return 0;
    }
  };
}
