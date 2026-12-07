// Operator-run public asset verification. Never used for user-supplied URLs.
import { channels } from "../../preview/workspace-v11/channels.js";
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
const target = new URL("../../preview/workspace-v11/logos/", import.meta.url);
await mkdir(target, { recursive: true });
async function request(url) {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(10000),
    headers: { "user-agent": "Mozilla/5.0" },
  });
  return r;
}
const report = [];
let cursor = 0;
await Promise.all(
  Array.from({ length: 5 }, async () => {
    while (cursor < channels.length) {
      const c = channels[cursor++];
      if (!c.url) continue;
      const row = { id: c.id, url: c.url, checkedAt: new Date().toISOString() };
      try {
        const r = await request(c.url);
        row.status = r.status;
        row.finalUrl = r.url;
        const html = (await r.text()).slice(0, 1500000);
        const tags = [...html.matchAll(/<link\b[^>]*>/gi)]
          .map((m) => m[0])
          .filter((t) => /rel=["'][^"']*icon/i.test(t));
        const icons = tags
          .map((t) => t.match(/href=["']([^"']+)/i)?.[1])
          .filter(Boolean)
          .map((h) => new URL(h.replaceAll("&amp;", "&"), r.url).href);
        icons.push(new URL("/favicon.ico", c.url).href);
        for (const url of [...new Set(icons)].slice(0, 5)) {
          try {
            const icon = await request(url);
            if (!icon.ok) continue;
            const bytes = Buffer.from(await icon.arrayBuffer());
            if (bytes.length > 2e6) continue;
            let input = bytes;
            if (bytes.readUInt16LE(0) === 0 && bytes.readUInt16LE(2) === 1) {
              const count = bytes.readUInt16LE(4);
              let found;
              for (let i = 0; i < count; i++) {
                const off = 6 + i * 16,
                  size = bytes.readUInt32LE(off + 8),
                  start = bytes.readUInt32LE(off + 12);
                const b = bytes.subarray(start, start + size);
                if (b[0] === 137 && b[1] === 80) found = b;
              }
              if (!found) continue;
              input = found;
            }
            const png = await sharp(input)
              .resize(80, 80, { fit: "inside", withoutEnlargement: true })
              .png()
              .toBuffer();
            await writeFile(new URL(c.id + ".png", target), png);
            row.logoUrl = url;
            row.logo = "verified-download";
            break;
          } catch {}
        }
        if (!row.logo) row.logo = "unresolved";
      } catch (e) {
        row.error = e.message;
        row.logo = "unresolved";
      }
      report.push(row);
      console.log(c.id, row.status || row.error, row.logo);
    }
  }),
);
await writeFile(
  new URL("verification.json", target),
  JSON.stringify(report, null, 2),
);
