import puppeteer from "puppeteer-core";
import { fileURLToPath } from "node:url";
import { readFile, writeFile } from "node:fs/promises";
const root = new URL("../../preview/workspace-v11/logos/", import.meta.url);
const report = JSON.parse(
  await readFile(new URL("verification.json", root), "utf8"),
);
const targets = {
  tmall: "https://img.alicdn.com/tfs/TB1XlF3RpXXXXc6XXXXXXXXXXXX-16-16.png",
  mercari: "https://jp.mercari.com/favicon.ico",
  "amazon-jp": "https://www.amazon.co.jp/favicon.ico",
  "google-trends": "https://www.gstatic.com/trends/favicon.ico",
  fastmoss: "https://uscdn.fastmoss.com/fastMoss_Pc/favicon.ico",
  "tiktok-creative":
    "https://sf16-scmcdn-sg.ibytedtos.com/obj/goofy-sg/account_center_i18n_web_v2/sg/statics_v2/images/favicon.ico",
  douyin: "https://www.douyin.com/favicon.ico",
  temu: "https://aimg.kwcdn.com/upload_aimg/web/c9653751-0a91-46f1-806a-b639dd32931b.png.slim.png",
  kalodata: "https://d4ewq8axz3ayo.cloudfront.net/global/favicon.png",
  "tiktok-shop-jp":
    "https://lf16-cdn-tos.tiktokcdn-us.com/obj/static-tx/i18n/ecom/TTS/normal/tts.ico",
};
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  for (const [id, url] of Object.entries(targets)) {
    const page = await browser.newPage();
    try {
      const r = await fetch(url, {
        signal: AbortSignal.timeout(15000),
        headers: { "user-agent": "Mozilla/5.0" },
      });
      if (!r.ok) throw Error("HTTP " + r.status);
      const bytes = Buffer.from(await r.arrayBuffer());
      const type = r.headers.get("content-type") || "image/x-icon";
      await page.setContent(
        `<body style="margin:0;background:transparent"><img id="logo" src="data:${type};base64,${bytes.toString("base64")}" style="width:64px;height:64px;object-fit:contain"></body>`,
      );
      await page.waitForFunction(
        () =>
          document.querySelector("img").complete &&
          document.querySelector("img").naturalWidth > 0,
        { timeout: 4000 },
      );
      await page.$eval("img", (el) => el.decode());
      await (
        await page.$("#logo")
      ).screenshot({
        path: fileURLToPath(new URL(id + ".png", root)),
        omitBackground: true,
      });
      let row = report.find((r) => r.id === id);
      if (!row) {
        row = { id, url: "https://seller.tiktok.com/jp", status: 200 };
        report.push(row);
      }
      Object.assign(row, {
        logoUrl: url,
        logo: "verified-download",
        verifiedBy: "browser decode",
      });
      console.log(id, "ok");
    } catch (e) {
      console.log(id, e.message);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  await writeFile(
    new URL("verification.json", root),
    JSON.stringify(report, null, 2),
  );
}
