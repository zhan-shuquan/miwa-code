import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { mkdir } from "node:fs/promises";
import {
  PRODUCT_WORKSPACE_NAVIGATION as navigation,
  workspaceRoute,
} from "../../js/config/product-workspace-navigation.js";
import {
  listRows,
  entryStage,
} from "../../preview/workspace-v11/list-model.js";
const record = (id, extra = {}) => ({
  id,
  title: "导航测试 " + id,
  selectionId: "TEST-" + id,
  owner: "employee-a",
  rawUrl: "",
  rawShare: "",
  images: [],
  candidates: [],
  events: [],
  data: {},
  notes: {},
  ...extra,
});
const fixtures = [
  record("pending"),
  record("active", { imageStatus: "active", listingStatus: "active" }),
  record("published", {
    imageStatus: "completed",
    listingStatus: "published",
    erpItemCode: "TEST-ERP",
    platformListings: [
      { platform: "楽天", store: "隔离测试店", status: "published" },
    ],
  }),
  record("archived", { archived: true }),
  record("other", { owner: "employee-b" }),
  record("erp-only", { selectionId: null, erpItemCode: "TEST-ERP-ONLY" }),
  record("discovery-only", { selectionId: null }),
];
assert.equal(
  workspaceRoute("#/product-home?view=pool&id=pending").hash,
  "#/product-home?view=entry&id=pending&scope=pool",
);
assert.equal(
  workspaceRoute("#/product-home?view=list&id=pending").scope,
  "all",
);
assert.equal(listRows(fixtures, "products", "all", "employee-a").length, 5);
assert.equal(
  listRows(fixtures, "products", "archived", "employee-a")[0].id,
  "archived",
);
assert.equal(
  listRows(fixtures, "products", "published", "employee-a")[0].id,
  "published",
);
assert.equal(
  listRows(fixtures, "images", "active", "employee-a")[0].id,
  "active",
);
assert.equal(entryStage("products", fixtures[1]), 3);
assert(
  !listRows(fixtures, "products", "all", "employee-a").some((r) =>
    ["other", "discovery-only"].includes(r.id),
  ),
);
const snapshot = JSON.stringify(fixtures);
for (const v of navigation.slice(1))
  for (const [scope] of v.tabs) listRows(fixtures, v.view, scope, "employee-a");
assert.equal(JSON.stringify(fixtures), snapshot);
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.log("PAGE ERROR", e.message);
});
await page.setViewport({ width: 1440, height: 1000 });
const out = process.env.AIONE_PREVIEW_EVIDENCE || "preview-evidence";
await mkdir(out, { recursive: true });
async function visit(view, scope, id) {
  await page.goto(
    "http://127.0.0.1:8901/#/product-home?" +
      new URLSearchParams({
        view,
        ...(scope ? { scope } : {}),
        ...(id ? { id } : {}),
      }),
  );
  await page.waitForSelector(".pw h1");
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}
try {
  await page.goto("http://127.0.0.1:8901/", { waitUntil: "networkidle0" });
  await page.evaluate(
    (records) =>
      sessionStorage.setItem(
        "aione:design-preview:workspace-v11",
        JSON.stringify({ records }),
      ),
    fixtures,
  );
  await page.reload({ waitUntil: "networkidle0" });
  assert.deepEqual(
    await page.$$eval("#sidebar-navigation-tree a", (els) =>
      els.map((e) => e.textContent.trim()),
    ),
    navigation.map((n) => n.label),
  );
  for (const config of navigation.slice(1)) {
    await visit(config.view);
    await page.waitForSelector("[data-list-scope]");
    assert.deepEqual(
      await page.$$eval("[data-list-scope]", (els) =>
        els.map((e) => e.textContent),
      ),
      config.tabs.map((t) => t[1]),
    );
    assert.equal(
      await page.$eval(
        "[data-list-scope][aria-pressed=true]",
        (e) => e.textContent,
      ),
      config.tabs[0][1],
    );
    assert(
      !(await page.$eval("[data-workspace-filter-key]", (e) =>
        e.innerText.includes("查找中"),
      )),
    );
  }
  await visit("products", "all");
  assert(
    (await page.$eval("[data-list]", (e) => e.textContent)).includes(
      "后续接入",
    ),
  );
  assert.equal(
    await page.$$eval(
      "[data-open]",
      (els) => new Set(els.map((e) => e.dataset.open)).size,
    ),
    5,
  );
  await page.screenshot({
    path: out + "/lifecycle-desktop.png",
    fullPage: true,
  });
  for (const [view, id, expected] of [
    ["entry", "pending", 1],
    ["images", "pending", 2],
    ["listing", "pending", 3],
    ["products", "active", 3],
    ["products", "erp-only", 1],
    ["pool", "pending", 1],
    ["list", "pending", 1],
  ]) {
    await visit(view, undefined, id);
    await page.waitForSelector("[data-stage]");
    assert.equal(
      await page.$eval("[aria-current=step]", (e) => Number(e.dataset.stage)),
      expected,
    );
    assert.equal(new URL(await page.url()).hash.includes("id=" + id), true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.click("[data-back]");
    await page.waitForSelector("[data-list-scope]");
  }
  await visit("products", "all", "other");
  await page.waitForFunction(
    () => document.querySelector(".pw h1")?.textContent === "无法查看该商品",
  );
  assert.equal(await page.$("[data-stage]"), null);
  const after = await page.evaluate(
    () =>
      JSON.parse(sessionStorage.getItem("aione:design-preview:workspace-v11"))
        .records,
  );
  assert.deepEqual(
    after,
    fixtures,
    "navigation must not mutate business records",
  );
  await visit("entry");
  await page.click("[data-new-selection]");
  await page.waitForSelector('[data-field="sourceUrl"]');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click("[data-back]");
  await page.waitForSelector("[data-list-scope]");
  assert.equal(
    await page.$eval(
      "[data-list-scope][aria-pressed=true]",
      (e) => e.textContent,
    ),
    "选品池",
  );

  await visit("entry");
  await page.click("[data-add]");
  await page.type(
    "[data-share]",
    "直接选品 https://detail.1688.com/offer/994411.html",
  );
  await page.click("[data-parse]");
  await page.waitForSelector("[data-commit]");
  assert(
    (await page.$eval("[data-commit]", (e) => e.textContent)).includes(
      "选品池",
    ),
  );
  await page.click("[data-commit]");
  await page.waitForSelector("[data-list-scope]");
  const direct = await page.evaluate(() =>
    JSON.parse(
      sessionStorage.getItem("aione:design-preview:workspace-v11"),
    ).records.find((r) => r.rawUrl?.includes("994411")),
  );
  assert(direct.selectionId);
  assert.equal(direct.sourceConfirmed, false);
  await page.evaluate(() => {
    const create = URL.createObjectURL;
    URL.createObjectURL = (blob) => {
      blob.text().then((text) => (window.__exportText = text));
      return create(blob);
    };
    document.addEventListener(
      "click",
      (e) => {
        if (e.target.matches("a[download]")) e.preventDefault();
      },
      true,
    );
  });
  await page.click("[data-workspace-export]");
  await page.waitForFunction(() => Boolean(window.__exportText));
  const csv = await page.evaluate(() => window.__exportText);
  assert(csv.includes("直接选品"));
  assert(!csv.includes("导航测试 other"));
  assert(!csv.includes("discovery-only"));
  await page.setViewport({ width: 390, height: 844 });
  await visit("products");
  await page.screenshot({
    path: out + "/lifecycle-mobile.png",
    fullPage: true,
  });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS five-entry navigation, all secondary tabs/defaults, per-domain filters, lifecycle/archive/ERP-only inclusion, scope exclusion, direct-link denial, legacy routes, entry-stage mapping, shared object identity, unchanged business facts, direct selection and mobile layout",
  );
} catch (e) {
  console.log(await page.evaluate(() => document.body.innerText));
  throw e;
} finally {
  await browser.close();
}
