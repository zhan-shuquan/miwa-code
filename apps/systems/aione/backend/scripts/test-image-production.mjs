import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyName,
  validateScan,
  confirmationKey,
  confirmFiles,
  presentProduction,
} from "../src/services/image-production.js";
const hash = (n) => n.repeat(64);
const asset = (id, name, type = "main", skuIds = []) => ({
  id: hash(id),
  filename: name,
  imageType: type,
  sha256: hash("f"),
  size: 100,
  width: 1000,
  height: 1000,
  mime: "image/jpeg",
  skuIds,
});
const raw = () => ({
  itemCode: "zjl275",
  bindingId: hash("a"),
  folder: "D:\\Products\\zjl275",
  location: "local",
  complete: true,
  checkedAt: new Date().toISOString(),
  skus: [{ id: "stable-sku-1", name: "黑色" }],
  assets: [
    asset("1", "zjl275_01.jpg"),
    asset("2", "zjl275_c01.jpg", "sku", ["stable-sku-1"]),
  ],
});
const online = { stale: false, connection: "online" };
test("simple and historical naming coexist; verified ERP classification wins", () => {
  for (const [name, kind] of [
    ["zjl275_01.jpg", "main"],
    ["zjl275_02.png", "detail"],
    ["zjl275_c01.webp", "sku"],
    ["zjl275_ma.jpg", "white"],
    ["zjl275_a.jpg", "white"],
    ["zjl275_d01.jpg", "detail"],
    ["zjl275_sku1.jpg", "sku"],
    ["../zjl275_01.jpg", "unknown"],
    ["zjl275_01.gif", "unknown"],
  ])
    assert.equal(classifyName("zjl275", name), kind);
  assert.equal(classifyName("zjl275", "zjl275_02.jpg", "gallery"), "main");
});
test("one confirmation contract for both production modes; no publication authority", () => {
  const scan = validateScan(raw(), "zjl275"),
    files = scan.assets.map((a) => ({
      id: a.id,
      sha256: a.sha256,
      key: confirmationKey(scan, a),
    }));
  const confirmations = confirmFiles(scan, files, {}, "employee");
  for (const mode of ["manual", "automatic"]) {
    const p = presentProduction({ mode, scan, confirmations }, online);
    assert.equal(p.readiness.generic.usable, true);
    assert.equal(p.progress, "completed");
    assert.equal(p.publicationAuthorization, false);
    assert.equal(p.capabilities.automaticGeneration, false);
    assert.equal(p.readiness.rakuten.ready, true);
  }
});
test("changed bytes invalidate only the affected confirmation; mapping and binding also invalidate", () => {
  const scan = validateScan(raw(), "zjl275"),
    files = scan.assets.map((a) => ({
      id: a.id,
      sha256: a.sha256,
      key: confirmationKey(scan, a),
    })),
    confirmations = confirmFiles(scan, files, {}, "employee");
  const changed = structuredClone(scan);
  changed.assets[0].sha256 = hash("e");
  const p = presentProduction({ scan: changed, confirmations }, online);
  assert.deepEqual(
    p.scan.assets.map((a) => a.confirmed),
    [false, true],
  );
  assert.equal(p.readiness.generic.ready, false);
  assert.throws(() => confirmFiles(changed, files, confirmations, "employee"));
  changed.assets[1].skuIds = [];
  assert.equal(
    presentProduction({ scan: changed, confirmations }, online).scan.assets[1]
      .confirmed,
    false,
  );
  const moved = { ...scan, bindingId: hash("b") };
  assert.ok(
    presentProduction({ scan: moved, confirmations }, online).scan.assets.every(
      (a) => !a.confirmed,
    ),
  );
});
test("missing main, ambiguous SKU, unknown names and legacy directory cannot be V2 ready", () => {
  for (const change of [
    (s) => s.assets.shift(),
    (s) => (s.assets[1].skuIds = []),
    (s) => (s.location = "legacy"),
    (s) => {
      s.assets[1].filename = "random.txt";
      s.assets[1].imageType = "unknown";
    },
  ]) {
    const r = raw();
    change(r);
    const scan = validateScan(r, "zjl275");
    const confirmations = confirmFiles(
      scan,
      scan.assets.map((a) => ({
        id: a.id,
        sha256: a.sha256,
        key: confirmationKey(scan, a),
      })),
      {},
      "employee",
    );
    assert.equal(
      presentProduction({ scan, confirmations }, online).readiness.generic
        .ready,
      false,
    );
  }
});
test("no fixed marketing quantity or mandatory per-SKU image; existing SKU images must be mapped", () => {
  const r = raw();
  r.assets = r.assets.slice(0, 1);
  const scan = validateScan(r, "zjl275"),
    a = scan.assets[0];
  const confirmations = confirmFiles(
    scan,
    [{ id: a.id, sha256: a.sha256, key: confirmationKey(scan, a) }],
    {},
    "employee",
  );
  assert.equal(
    presentProduction({ scan, confirmations }, online).readiness.generic.ready,
    true,
  );
});
test("offline, failed scan and stale snapshot preserve history but disallow current use", () => {
  const scan = validateScan(raw(), "zjl275"),
    confirmations = confirmFiles(
      scan,
      scan.assets.map((a) => ({
        id: a.id,
        sha256: a.sha256,
        key: confirmationKey(scan, a),
      })),
      {},
      "employee",
    );
  for (const [s, sync] of [
    [scan, { connection: "unknown", stale: true }],
    [{ ...scan, unavailable: true }, online],
    [{ ...scan, checkedAt: "2020-01-01" }, online],
  ]) {
    const p = presentProduction({ scan: s, confirmations }, sync);
    assert.equal(p.readiness.generic.ready, true);
    assert.equal(p.readiness.generic.usable, false);
  }
});
test("excluded current version does not block adoption; changed exclusion needs review and main remains required", () => {
  const scan = validateScan(raw(), "zjl275");
  const confirmations = confirmFiles(
    scan,
    scan.assets.map((a) => ({
      id: a.id,
      sha256: a.sha256,
      key: confirmationKey(scan, a),
    })),
    {},
    "employee",
  );
  confirmations[scan.assets[1].id].adopted = false;
  assert.equal(
    presentProduction({ scan, confirmations }, online).readiness.generic.ready,
    true,
  );
  const changed = structuredClone(scan);
  changed.assets[1].sha256 = hash("e");
  assert.equal(
    presentProduction({ scan: changed, confirmations }, online).readiness
      .generic.ready,
    false,
  );
  confirmations[scan.assets[0].id].adopted = false;
  assert.equal(
    presentProduction({ scan, confirmations }, online).readiness.generic.ready,
    false,
  );
});
test("actual decoded format must agree with the filename before readiness", () => {
  const scan = validateScan(raw(), "zjl275");
  scan.assets[0].mime = "image/png";
  const confirmations = confirmFiles(
    scan,
    scan.assets.map((a) => ({
      id: a.id,
      sha256: a.sha256,
      key: confirmationKey(scan, a),
    })),
    {},
    "employee",
  );
  assert.ok(
    presentProduction(
      { scan, confirmations },
      online,
    ).readiness.generic.reasons.includes("文件扩展名与实际图片格式不一致"),
  );
});
test("reject malformed, incomplete, conflicting and oversized scan; duplicate confirmation rejected", () => {
  for (const change of [
    (s) => (s.complete = false),
    (s) => s.assets.push(s.assets[0]),
    (s) => (s.assets[0].skuIds = ["invented"]),
    (s) => (s.assets[0].sha256 = "bad"),
    (s) => (s.assets[0].size = 20971521),
    (s) => (s.checkedAt = "2000-01-01"),
  ]) {
    const r = raw();
    change(r);
    assert.throws(() => validateScan(r, "zjl275"));
  }
  const s = validateScan(raw(), "zjl275"),
    a = s.assets[0],
    request = { id: a.id, sha256: a.sha256, key: confirmationKey(s, a) };
  assert.throws(() => confirmFiles(s, [request, request], {}, "employee"));
});
