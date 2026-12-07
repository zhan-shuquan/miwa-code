import puppeteer from "puppeteer-core";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const requests = [];
page.on("request", (r) => requests.push(r.url()));
await page.setViewport({ width: 1440, height: 1000 });
const out = process.env.AIONE_PREVIEW_EVIDENCE || "preview-evidence";
await mkdir(out, { recursive: true });
try {
  await page.goto("http://127.0.0.1:8901/", { waitUntil: "networkidle0" });
  await page.waitForSelector("[data-add]");
  assert.equal(
    await page.$$eval("#sidebar-navigation-tree a", (els) => els.length),
    5,
  );
  assert.equal(await page.$$eval(".pw-channel", (els) => els.length), 32);
  await page.screenshot({
    path: out + "/discovery-desktop.png",
    fullPage: true,
  });
  await page.click("[data-add]");
  await page.type(
    "[data-share]",
    "测试采购商品 https://detail.1688.com/offer/9123456.html\n市场参考 https://www.instagram.com/p/PREVIEW123/",
  );
  await page.click("[data-parse]");
  await page.waitForSelector("[data-commit]");
  assert.equal(
    await page.$$eval("[data-preview-rows] tbody tr", (els) => els.length),
    2,
  );
  await page.screenshot({ path: out + "/import-preview.png", fullPage: true });
  await page.click("[data-commit]");
  await page.waitForSelector("[data-open]");
  await page.click('[data-object-action="claim"]');
  await page.click("[data-open]");
  await page.waitForSelector("[data-stage]");
  await page.click('[data-sub="1"]');
  await page.click("[data-new-candidate]");
  await page.type(
    'dialog input[name="url"]',
    "https://detail.1688.com/offer/9123456.html",
  );
  await page.type('dialog input[name="title"]', "测试候选采购商品");
  await page.click('dialog button[type="submit"]');
  await page.click("[data-adopt]");
  assert.equal(await page.$eval("[data-to-pool]", (e) => e.disabled), false);
  await page.screenshot({ path: out + "/procurement.png", fullPage: true });
  await page.click("[data-to-pool]");
  await page.waitForSelector('[data-field="sourceUrl"]');
  assert.equal(
    await page.$eval('[data-field="sourceUrl"]', (e) => e.value),
    "https://detail.1688.com/offer/9123456.html",
  );
  await page.type('[data-field="item_name"]', "预览商品简称");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('[data-stage="2"]');
  await page.waitForSelector("[data-template]");
  await page.screenshot({
    path: out + "/image-production.png",
    fullPage: true,
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('[data-stage="1"]');
  assert.equal(
    await page.$eval('[data-field="item_name"]', (e) => e.value),
    "预览商品简称",
  );
  await page.screenshot({ path: out + "/product-info.png", fullPage: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('[data-stage="3"]');
  await page.click('[data-sub="2"]');
  assert.equal(
    await page.$eval("[data-stage-body] button", (e) => e.disabled),
    true,
  );
  await page.setViewport({ width: 390, height: 844 });
  await page.goto("http://127.0.0.1:8901/#/product-home?view=discovery", {
    waitUntil: "networkidle0",
  });
  await page.waitForSelector("[data-add]");
  await page.click('[data-scope="0"]');
  await page.screenshot({
    path: out + "/discovery-mobile.png",
    fullPage: true,
  });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
    "mobile horizontal overflow",
  );
  assert.deepEqual(errors, []);
  assert(
    !requests.some((u) => u.includes("/api/")),
    "Preview should not call production APIs",
  );
  console.log(
    "PASS browser: 5 sidebar routes, 32 channels, mixed import, claim, candidate confirmation, pool link, shared identity, draft preservation, disabled publishing, mobile width, no page errors or business API calls",
  );
} catch (e) {
  await page.screenshot({ path: out + "/failure.png", fullPage: true });
  console.log(
    (await page.locator("body").waitHandle()).asElement()
      ? await page.evaluate(() => document.body.innerText)
      : "",
  );
  throw e;
} finally {
  await writeFile(
    out + "/browser-errors.json",
    JSON.stringify(errors, null, 2),
  );
  await browser.close();
}
