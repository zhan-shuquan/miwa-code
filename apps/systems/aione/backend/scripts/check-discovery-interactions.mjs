import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { mkdir } from "node:fs/promises";
import {
  discoveryActions,
  discoveryBulkActions,
  discoveryRows,
} from "../../preview/workspace-v11/discovery-model.js";
const record = (id, extra = {}) => ({
  id,
  title: "【交互验收演示】" + id,
  rawUrl: "https://detail.1688.com/offer/12345.html",
  rawShare: "演示分享内容",
  channelId: "1688",
  owner: "employee-a",
  discoverer: "employee-a",
  createdAt: "2026/12/7 12:00:00",
  images: [],
  candidates: [],
  events: [],
  notes: {},
  data: {},
  ...extra,
});
const fixtures = [
  record("pending", { owner: null }),
  record("instagram", {
    channelId: "instagram",
    rawUrl: "https://www.instagram.com/p/DEMO/",
  }),
  record("image-only", {
    rawUrl: "",
    channelId: "other",
    images: [
      {
        name: "演示图片.svg",
        data:
          "data:image/svg+xml;base64," +
          Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#d4e9dd"/><text x="20" y="100">DEMO IMAGE</text></svg>',
          ).toString("base64"),
      },
    ],
  }),
  record("candidate", {
    candidates: [
      {
        id: "c1",
        title: "演示采购来源",
        url: "https://detail.1688.com/offer/456.html",
        match: "待确认",
      },
    ],
  }),
  record("confirmed", {
    sourceConfirmed: true,
    confirmedCandidate: "c2",
    candidates: [
      {
        id: "c2",
        url: "https://detail.1688.com/offer/456.html",
        match: "同款",
      },
    ],
  }),
  record("not-found", { sourcing: "not-found" }),
  record("pooled", { selectionId: "DEMO-SEL" }),
  record("other-owner", { owner: "employee-b" }),
];
assert.deepEqual(
  fixtures.slice(0, 7).map((r) => discoveryActions(r, "employee-a")[0].label),
  [
    "认领商品",
    "找同款",
    "找同款",
    "确认采购来源",
    "加入选品池",
    "继续查找",
    "查看关联选品记录",
  ],
);
assert(
  !discoveryActions(fixtures[1], "employee-a").some((a) => a.id === "transfer"),
);
assert(
  discoveryActions(fixtures[1], "manager").some((a) => a.id === "transfer"),
);
assert(discoveryActions(fixtures[0], "manager").some((a) => a.id === "assign"));
assert(
  !discoveryBulkActions([fixtures[0], fixtures[1]], "manager").some(
    (a) => a.id === "assign" || a.id === "transfer",
  ),
);
assert.equal(discoveryRows(fixtures, "all", "employee-a").length, 7);
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
const errors = [];
const requests = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("request", (r) => requests.push(r.url()));
const out = process.env.AIONE_PREVIEW_EVIDENCE || "preview-evidence";
await mkdir(out, { recursive: true });
const settle = () =>
  page.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
async function visit(scope = "all", id = "") {
  await page.goto(
    "http://127.0.0.1:8901/#/product-home?view=discovery&scope=" +
      scope +
      (id ? "&id=" + id : ""),
  );
  await page.waitForSelector("[data-role]");
  await settle();
}
const visible = (selector) => page.$eval(selector, (e) => e.checkVisibility());
try {
  await page.setViewport({ width: 1440, height: 1000 });
  await visit();
  await page.evaluate(
    (records) =>
      sessionStorage.setItem(
        "aione:design-preview:workspace-v11",
        JSON.stringify({ records }),
      ),
    fixtures,
  );
  await page.reload();
  await page.waitForSelector("[data-discovery-record]");
  for (const scope of ["channels", "pending", "mine", "all"]) {
    await visit(scope);
    assert.equal(
      await page.$eval("[data-add]", (e) => e.textContent),
      "＋ 添加商品",
    );
    assert.equal(await page.$$eval("[data-add]", (e) => e.length), 1);
    if (scope === "channels")
      assert.equal(await page.$('[aria-label="统一对象工具栏"]'), null);
    else {
      assert.equal(await visible("[data-selection-bar]"), false);
      assert.equal(await visible("[data-workspace-import]"), false);
      assert.equal(await visible("[data-workspace-export]"), false);
      assert.equal(await visible("[data-workspace-sort]"), false);
      if (scope === "pending")
        assert.equal(
          await page.$('[data-workspace-filter-key="status"]'),
          null,
        );
    }
  }
  assert(
    (await page.$eval('[data-scope="1"]', (e) => e.textContent)).includes("1"),
  );
  assert(
    (await page.$eval('[data-scope="2"]', (e) => e.textContent)).includes("6"),
  );
  await page.click('[data-workspace-view="card"]');
  const expected = [
    "认领商品",
    "找同款",
    "找同款",
    "确认采购来源",
    "加入选品池",
    "继续查找",
    "查看关联选品记录",
  ];
  assert.deepEqual(
    await page.$$eval(
      '[data-workspace-view-host="card"] [data-object-action].pw-primary',
      (es) => es.map((e) => e.textContent),
    ),
    expected,
  );
  await page.screenshot({
    path: out + "/discovery-actions-desktop.png",
    fullPage: true,
  });
  await page.click('[data-workspace-view-host="card"] [data-select="pending"]');
  assert(await visible("[data-selection-bar]"));
  assert.equal(await page.$('[data-selection-action="assign"]'), null);
  assert(await page.$('[data-selection-action="claim"]'));
  await page.click("[data-selection-clear]");
  assert.equal(await visible("[data-selection-bar]"), false);
  await page.click('[data-workspace-view="list"]');
  assert.deepEqual(
    await page.$$eval(
      '[data-workspace-view-host="list"] [data-object-action].pw-primary',
      (es) => es.map((e) => e.textContent),
    ),
    expected,
  );
  await page.click("[data-workspace-more] summary");
  assert.equal(await visible("[data-card-column-switch]"), false);
  await page.click("[data-workspace-more] summary");
  await page.click("[data-workspace-filters] summary");
  await page.select('[data-workspace-filter-key="channel"]', "instagram");
  assert.equal(
    await page.$$eval(
      '[data-workspace-view-host="list"] tbody tr',
      (es) => es.length,
    ),
    1,
  );
  await visit("all", "instagram");
  assert(await visible("[data-new-candidate]"));
  assert(
    !(await page.$eval(".pw-context-aside", (e) => e.innerText)).match(
      /ERP|预计利润/,
    ),
  );
  assert.equal(await page.$('[data-field="item_name"]'), null);
  await visit("all", "other-owner");
  assert(
    (await page.$eval(".pw", (e) => e.innerText)).includes("无法查看该商品"),
  );
  assert(
    !(await page.$eval("#aside-host", (e) => e.innerText)).includes(
      "演示员工乙",
    ),
  );
  await visit("pending");
  await page.select("[data-role]", "manager");
  await settle();
  await page.click('[data-workspace-view="card"]');
  await page.click('[data-workspace-view-host="card"] [data-select="pending"]');
  assert(await page.$('[data-selection-action="assign"]'));
  assert.equal(await page.$('[data-selection-action="transfer"]'), null);
  page.once("dialog", (d) => d.accept("employee-b"));
  await page.click('[data-selection-action="assign"]');
  await visit("all");
  await page.click('[data-workspace-view-host="card"] [data-select="pending"]');
  assert(await page.$('[data-selection-action="transfer"]'));
  assert.equal(await page.$('[data-selection-action="assign"]'), null);
  page.once("dialog", (d) => d.accept("employee-a"));
  await page.click('[data-selection-action="transfer"]');
  const transferred = await page.evaluate(() =>
    JSON.parse(
      sessionStorage.getItem("aione:design-preview:workspace-v11"),
    ).records.find((r) => r.id === "pending"),
  );
  assert.equal(transferred.owner, "employee-a");
  assert.deepEqual(
    transferred.events.map((e) => e.action),
    ["分配负责人", "转交负责人"],
  );
  await page.setViewport({ width: 390, height: 844 });
  await visit("all");
  assert(await visible("[data-add]"));
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await page.screenshot({
    path: out + "/discovery-actions-mobile.png",
    fullPage: true,
  });
  await page.evaluate(() => window.scrollTo(0, 1100));
  await settle();
  const addHit = await page.$eval("[data-add]", (e) => {
    const r = e.getBoundingClientRect();
    return {
      top: r.top,
      hit: e.contains(
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
      ),
    };
  });
  assert(addHit.hit, "mobile sticky add must remain touchable below Shell");
  await page.screenshot({ path: out + "/discovery-scrolled-mobile.png" });
  await page.click("[data-add]");
  assert.deepEqual(
    await page.$$eval("[data-import-tab]", (es) =>
      es.map((e) => e.textContent),
    ),
    ["链接／分享文字", "图片上传", "Excel／CSV导入"],
  );
  assert(await visible("[data-share]"));
  assert(
    await page.evaluate(
      () =>
        document.querySelector("dialog").getBoundingClientRect().right <=
        innerWidth,
    ),
  );
  await page.screenshot({
    path: out + "/discovery-add-mobile.png",
    fullPage: true,
  });
  await page.type(
    "[data-share]",
    "【手机粘贴验收演示】 https://detail.1688.com/offer/9876543210.html",
  );
  await page.click("[data-parse]");
  await page.waitForSelector("[data-commit]");
  await page.click("[data-commit]");
  await settle();
  assert(await page.$('[data-object-action="claim"]'));
  await page.click('[data-object-action="claim"]');
  await settle();
  const mobileAdded = await page.evaluate(() =>
    JSON.parse(
      sessionStorage.getItem("aione:design-preview:workspace-v11"),
    ).records.find((r) => r.rawUrl.includes("9876543210")),
  );
  assert(mobileAdded.owner);
  assert.equal(mobileAdded.channelId, "1688");
  assert.deepEqual(errors, []);
  assert(!requests.some((u) => u.includes("/api/")));
  console.log(
    "PASS discovery: 8 labeled fixtures, per-state actions, shared card/list actions, scoped counts, compact filters, conditional bulk actions, manager assignment/transfer, employee isolation and denied Aside, sourcing detail, 390px mobile add, no business API",
  );
} catch (e) {
  await page.screenshot({
    path: out + "/discovery-actions-failure.png",
    fullPage: true,
  });
  throw e;
} finally {
  await browser.close();
}
