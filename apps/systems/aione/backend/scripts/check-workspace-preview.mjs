import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {
  parseInput,
  normalizeRow,
  template,
} from "./product-workspace-preview.mjs";
import { identifyChannel } from "../../preview/workspace-v11/channels.js";
const raw =
  "商品甲 https://detail.1688.com/offer/123456.html?spm=abc\n商品乙 https://www.instagram.com/p/ABC/";
const parsed = await parseInput({ text: raw });
assert.equal(parsed.rows.length, 2);
assert.equal(parsed.rows[0].channelId, "1688");
assert.equal(parsed.rows[1].channelId, "instagram");
assert(parsed.rows[0].rawUrl.includes("spm=abc"));
assert(!parsed.rows[0].normalizedUrl.includes("spm"));
assert.equal(parsed.rows[0].sourceConfirmed, false);
assert.equal(identifyChannel("https://1688.com.evil.test/x"), "");
assert.equal(identifyChannel("https://detail.1688.com/offer/1.html"), "1688");
assert.equal(identifyChannel("https://www.tmall.com/"), "tmall");
assert.equal(identifyChannel("https://v.douyin.com/a"), "douyin");
const token = await parseInput({ text: "复制口令￥abc￥" });
assert.equal(token.rows.length, 1);
assert.equal(token.rows[0].rawShare, "复制口令￥abc￥");
assert.equal(token.rows[0].error, "");
const short = await parseInput({ text: "商品 https://m.1688.com/short/test" });
assert.equal(short.rows[0].rawUrl, "https://m.1688.com/short/test");
assert.equal(short.rows[0].identity, null);
assert(normalizeRow({ url: "javascript:alert(1)" }).error);
assert(normalizeRow({}).error);
assert.equal(normalizeRow({ images: [{ data: "test" }] }).error, "");
const book = new ExcelJS.Workbook();
book
  .addWorksheet("单列")
  .addRows([["商品来源链接"], ["https://detail.1688.com/offer/123.html"]]);
const single = await parseInput({
  file: {
    name: "single.xlsx",
    base64: Buffer.from(await book.xlsx.writeBuffer()).toString("base64"),
  },
});
assert.equal(single.rows.length, 1);
assert.equal(single.rows[0].rawUrl, "https://detail.1688.com/offer/123.html");
const csv = Buffer.from(
  "商品来源链接,原始分享内容,商品名称,图片URL\nhttps://www.instagram.com/p/a/,完整原文,名称,C:\\images\\a.jpg",
);
const standard = await parseInput({
  file: { name: "standard.csv", base64: csv.toString("base64") },
});
assert.equal(standard.rows[0].rawShare, "完整原文");
assert.match(standard.rows[0].warning, /本地图片路径/);
const cp932 = Buffer.concat([
  Buffer.from("url,title\nhttps://www.instagram.com/p/a/,"),
  Buffer.from([0x83, 0x65, 0x83, 0x58, 0x83, 0x67]),
]);
const decoded = await parseInput({
  file: { name: "cp932.csv", base64: cp932.toString("base64") },
  encoding: "cp932",
});
assert.equal(decoded.rows[0].title, "テスト");
await assert.rejects(
  () =>
    parseInput({
      file: { name: "cp932.csv", base64: cp932.toString("base64") },
    }),
  /编码/,
);
assert((await template()).length > 100);
console.log(
  "PASS import: mixed shares, raw URL, channel boundaries, token/short URL preservation, no auto-confirmation, image-only, single-column XLSX, CSV paths, CP932, template",
);
const forbidden = await fetch(
  "http://127.0.0.1:8901/api/v1/selection-workspace",
);
assert.equal(forbidden.status, 503);
const privateFile = await fetch("http://127.0.0.1:8901/backend/package.json");
assert.equal(privateFile.status, 404);
const post = await fetch("http://127.0.0.1:8901/__design/parse", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: "{}",
});
assert.equal(post.status, 403);
console.log(
  "PASS preview: production API blocked, backend files hidden, cross-origin POST rejected",
);
