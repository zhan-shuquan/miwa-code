import puppeteer from "puppeteer-core";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
const out = process.env.AIONE_PREVIEW_EVIDENCE || "preview-evidence";
await mkdir(out, { recursive: true });
const file = out + "/upload-fixture.png";
await writeFile(
  file,
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5V8AAAAASUVORK5CYII=",
    "base64",
  ),
);
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000 });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
  await page.goto("http://127.0.0.1:8901/", { waitUntil: "networkidle0" });
  await page.click("[data-add]");
  await page.click('[data-import-tab="1"]');
  await (await page.$("dialog input[type=file]")).uploadFile(file);
  await page.waitForSelector("dialog .pw-gallery img");
  await page.click('[data-import-tab="0"]');
  await page.type("[data-share]", "https://www.instagram.com/p/IMAGEPREVIEW/");
  await page.click("[data-parse]");
  await page.waitForSelector("[data-commit]");
  assert.equal(
    await page.$$eval("[data-preview-rows] tbody tr", (r) => r.length),
    1,
  );
  assert.match(
    await page.$eval("[data-preview-rows] tbody", (e) => e.innerText),
    /1 张/,
  );
  await page.click("[data-commit]");
  await page.waitForSelector("[data-open]");
  await page.click("[data-open]");
  await page.waitForSelector("[data-cover]");
  await page.click("[data-cover]");
  await page.waitForSelector(".aw-big img");
  await page.click(".aw-big img");
  assert.equal(await page.$$eval("dialog.aw-dialog", (r) => r.length), 1);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("dialog.aw-dialog"));
  await page.click("[data-cover]");
  await page.waitForSelector(".aw-big img");
  await page.click("[data-close]");
  await page.waitForFunction(() => !document.querySelector("dialog.aw-dialog"));
  await page.click("[data-cover]");
  await page.waitForSelector(".aw-big img");
  await page.mouse.click(2, 2);
  await page.waitForFunction(() => !document.querySelector("dialog.aw-dialog"));
  await page.goto("http://127.0.0.1:8901/#/product-home?view=discovery", {
    waitUntil: "networkidle0",
  });
  await page.click("[data-add]");
  await page.type(
    "[data-share]",
    "相同商品 https://detail.1688.com/offer/98765.html\n相同商品 https://detail.1688.com/offer/98765.html",
  );
  await page.click("[data-parse]");
  await page.waitForSelector("[data-commit]");
  assert.equal(
    await page.$$eval("[data-include]:disabled", (r) => r.length),
    1,
  );
  await page.click("[data-commit]");
  await page.waitForSelector("[data-open]");
  const records = await page.evaluate(
    () =>
      JSON.parse(sessionStorage.getItem("aione:design-preview:workspace-v11"))
        .records,
  );
  assert.equal(records.length, 2);
  assert(records.every((r) => r.discoverer === null));
  assert(records.every((r) => r.importer === "employee-a"));
  assert.deepEqual(errors, []);
  console.log(
    "PASS images/dedup: shared paste-image draft, one-product grouping, image-click retention, Escape/X/backdrop close, duplicate product identity excluded, discoverer/importer separate",
  );
} finally {
  await browser.close();
}
