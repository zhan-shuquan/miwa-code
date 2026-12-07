// Isolated design preview: no DB, ERP, connector, auth or publishing imports.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";
import {
  parseShareText,
  sourceIdentity,
} from "../src/services/selection-intake-contract.js";
import {
  identifyChannel,
  channels,
} from "../../preview/workspace-v11/channels.js";
const appRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const port = Number(process.env.AIONE_WORKSPACE_PREVIEW_PORT || 8901);
const localOrigin = `http://127.0.0.1:${port}`;
const aliases = {
  url: ["商品来源链接", "来源链接", "商品链接", "链接", "url"],
  rawShare: ["原始分享内容", "分享内容", "分享文字"],
  title: ["商品名称", "商品标题", "名称", "title"],
  channel: ["来源渠道", "来源平台", "平台"],
  image: ["图片URL", "图片地址", "商品图片"],
  purchaseUrl: ["采购链接", "采购URL"],
  price: ["参考采购价格", "采购价格"],
  note: ["选品想法", "备注"],
};
const value = (v) =>
  String(
    v?.hyperlink ??
      v?.text ??
      v?.richText?.map((x) => x.text).join("") ??
      v ??
      "",
  );
export function normalizeRow(row) {
  const rawUrl = String(row.rawUrl || row.url || "").trim();
  let source = null,
    error = "";
  if (rawUrl)
    try {
      source = sourceIdentity(rawUrl);
    } catch (e) {
      error = e.message;
    }
  const channelId = row.channelId || identifyChannel(rawUrl);
  const images = Array.isArray(row.images) ? row.images : [];
  const rawShare = String(row.rawShare || "");
  return {
    ...row,
    rawUrl,
    normalizedUrl: source?.url || "",
    channelId,
    title: String(row.title || ""),
    rawShare,
    images,
    identity: source?.platformId ? source.key : null,
    error:
      error ||
      (!rawUrl && !rawShare && !images.length && !row.imageUrl
        ? "缺少链接、分享内容或图片"
        : ""),
    warning:
      row.warning ||
      (!source?.platformId && rawUrl ? "商品身份未确认，重复项需人工判断" : ""),
    purchaseUrl: String(row.purchaseUrl || ""),
    sourceConfirmed: false,
  };
}
export async function parseInput(body) {
  if (body.file) {
    const bytes = Buffer.from(body.file.base64 || "", "base64");
    if (bytes.length > 8 * 1024 * 1024) throw Error("表格超过8MB");
    const book = new ExcelJS.Workbook();
    if (/\.xlsx$/i.test(body.file.name)) await book.xlsx.load(bytes);
    else if (/\.csv$/i.test(body.file.name)) {
      let decoded;
      try {
        decoded = new TextDecoder(
          body.encoding === "cp932" ? "shift_jis" : "utf-8",
          { fatal: true },
        ).decode(bytes);
      } catch {
        throw Error("编码无法确定，请选择UTF-8或CP932重新预览");
      }
      const { Readable } = await import("node:stream");
      await book.csv.read(Readable.from([decoded]));
    } else throw Error("仅支持xlsx和csv");
    const sheet = book.worksheets[0];
    if (!sheet) throw Error("空工作表");
    if (sheet.rowCount > 500) throw Error("Preview最多500行");
    const headers = sheet.getRow(1).values.slice(1).map(value);
    const mapping = body.mapping || {};
    const indexes = Object.fromEntries(
      Object.entries(aliases).map(([k, names]) => [
        k,
        headers.findIndex((h) =>
          mapping[k] ? h === mapping[k] : names.includes(h),
        ),
      ]),
    );
    const noHeader = indexes.url < 0 && /^https?:\/\//i.test(headers[0] || "");
    if (noHeader) indexes.url = 0;
    const embedded = new Map();
    for (const image of sheet.getImages()) {
      const media = book.getImage(image.imageId);
      if (media?.buffer) {
        const row = image.range.tl.nativeRow + 1;
        const list = embedded.get(row) || [];
        list.push({
          name: "embedded." + media.extension,
          data:
            "data:image/" +
            media.extension +
            ";base64," +
            Buffer.from(media.buffer).toString("base64"),
        });
        embedded.set(row, list);
      }
    }
    const rows = [];
    for (let n = noHeader ? 1 : 2; n <= sheet.rowCount; n++) {
      const row = sheet.getRow(n);
      if (!row.hasValues && !embedded.has(n)) continue;
      const get = (k) =>
        indexes[k] >= 0 ? value(row.getCell(indexes[k] + 1).value).trim() : "";
      const url = get("url"),
        imageUrl = get("image"),
        raw = get("rawShare");
      const shared = !url && raw ? parseShareText(raw)[0] : null;
      rows.push(
        normalizeRow({
          rawUrl: url || shared?.source?.url || "",
          rawShare: raw,
          title: get("title") || shared?.title || "",
          channelId:
            channels.find(
              (c) => c.id === get("channel") || c.name === get("channel"),
            )?.id || "",
          purchaseUrl: get("purchaseUrl"),
          price: get("price"),
          note: get("note"),
          imageUrl: /^https?:\/\//i.test(imageUrl) ? imageUrl : "",
          images: embedded.get(n) || [],
          warning:
            imageUrl && !/^https?:\/\//i.test(imageUrl)
              ? "本地图片路径不可访问，请补充上传"
              : "",
          line: n,
        }),
      );
    }
    return { rows, headers, fields: Object.keys(aliases) };
  }
  const raw = String(body.text || "");
  const rows = parseShareText(raw).map((r) =>
    normalizeRow({
      title: r.title,
      rawShare: r.rawShare,
      rawUrl:
        r.rawShare
          ?.match(/https?:\/\/[^\s<>"「」【】]+/i)?.[0]
          ?.replace(/[，。；！、）)\]}]+$/g, "") || "",
      warning: r.recognition || r.error || "",
    }),
  );
  return { rows };
}
export async function template() {
  const b = new ExcelJS.Workbook();
  b.addWorksheet("商品发现").addRow(Object.values(aliases).map((a) => a[0]));
  return Buffer.from(await b.xlsx.writeBuffer());
}
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
};
export const server = http.createServer(async (req, res) => {
  try {
    if (
      req.headers.host !== `127.0.0.1:${port}` &&
      req.headers.host !== `localhost:${port}`
    ) {
      res.writeHead(403).end();
      return;
    }
    const url = new URL(req.url, localOrigin);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self'; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
    );
    if (url.pathname.startsWith("/api/")) {
      res
        .writeHead(503, { "content-type": "application/json" })
        .end(JSON.stringify({ error: "Preview未连接生产服务" }));
      return;
    }
    if (url.pathname === "/__design/parse" && req.method === "POST") {
      if (
        ![localOrigin, `http://localhost:${port}`].includes(req.headers.origin)
      ) {
        res.writeHead(403).end();
        return;
      }
      let bytes = 0;
      const parts = [];
      for await (const part of req) {
        bytes += part.length;
        if (bytes > 12 * 1024 * 1024) throw Error("上传内容超过限制");
        parts.push(part);
      }
      const result = await parseInput(
        JSON.parse(Buffer.concat(parts).toString("utf8")),
      );
      res
        .writeHead(200, { "content-type": "application/json; charset=utf-8" })
        .end(JSON.stringify(result));
      return;
    }
    if (url.pathname === "/__design/template.xlsx") {
      res
        .writeHead(200, {
          "content-type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition":
            'attachment; filename="product-discovery.xlsx"',
        })
        .end(await template());
      return;
    }
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405).end();
      return;
    }
    let pathname =
      url.pathname === "/"
        ? "/preview/workspace-v11/index.html"
        : decodeURIComponent(url.pathname);
    const path = resolve(appRoot, "." + pathname);
    if (
      pathname.split("/").some((part) => part.startsWith(".")) ||
      !path.startsWith(appRoot + sep) ||
      /(^|[\\/])(?:backend|api|\.git|node_modules|\.local)([\\/]|$)/.test(
        pathname,
      )
    ) {
      res.writeHead(404).end();
      return;
    }
    const data = await readFile(path);
    res
      .writeHead(200, {
        "content-type": mime[extname(path)] || "application/octet-stream",
      })
      .end(data);
  } catch (e) {
    res
      .writeHead(e.code === "ENOENT" ? 404 : 400, {
        "content-type": "application/json; charset=utf-8",
      })
      .end(
        JSON.stringify({
          error: e.code === "ENOENT" ? "Not found" : e.message,
        }),
      );
  }
});
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.env.NODE_ENV === "production") throw Error("仅供本机隔离Preview");
  server.listen(port, "127.0.0.1", () =>
    console.log("Design Preview " + localOrigin),
  );
}
