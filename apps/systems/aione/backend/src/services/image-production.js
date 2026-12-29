// @ts-check
import { createHash } from "node:crypto";
import { reject, AUTH_MAX_AGE_MS } from "./erp-product-read-contract.js";
export const RULE_VERSION = "image-production-v2-1";
export const IMAGE_REQUIREMENTS = [
  "主图使用「货号_01」，其他商品图使用「货号_02、_03…」，SKU图使用「货号_c01、_c02…」。支持JPEG、PNG、WebP。",
  "保留历史白底_ma/_a及ERP交付清单分类；不重命名、不移动历史图片。SKU关联读取ERP已保存标识，不按列表顺序猜测。",
  "必要：主图、可解释的分类、SKU图稳定关联、当前采用版本确认。详情数量为建议，不强制9或15张。平台检查独立计算。",
];
export const digest = (v) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
const sha = (v) => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const safe = (v, max = 240) =>
  typeof v === "string" && v.length <= max && !/[\u0000-\u001f]/.test(v);
export function classifyName(code, name, declared) {
  if (!safe(name) || name.includes("..") || /[\\/]/.test(name))
    return "unknown";
  const stem = name.replace(/\.(jpg|jpeg|png|webp)$/i, "").toLowerCase();
  if (stem === name.toLowerCase() || !stem.startsWith(code.toLowerCase() + "_"))
    return "unknown";
  // Verified ERP manifest/group classification is authoritative; filename is a compatibility fallback.
  if (["white", "main", "gallery", "sku", "detail"].includes(declared))
    return declared === "gallery" ? "main" : declared;
  const suffix = stem.slice(code.length + 1);
  if (/^(ma|a)$/.test(suffix)) return "white";
  if (/^(c\d{2,}|sku\d+)$/.test(suffix)) return "sku";
  if (suffix === "01") return "main";
  if (/^(\d{2,}|d\d+|r\d+)$/.test(suffix)) return "detail";
  return "unknown";
}
/** @returns {import('./image-production-types.js').ImageScan} */
export function validateScan(value, code, now = Date.now()) {
  if (
    value?.itemCode !== code ||
    value.complete !== true ||
    !safe(value.bindingId, 64) ||
    !sha(value.bindingId) ||
    !safe(value.folder, 1024) ||
    !["local", "legacy"].includes(value.location) ||
    !Array.isArray(value.assets) ||
    value.assets.length > 120 ||
    !Array.isArray(value.skus) ||
    value.skus.length > 1000
  )
    reject("成品扫描结构无效");
  const age = now - Date.parse(value.checkedAt);
  if (!Number.isFinite(age) || age < -30000 || age > AUTH_MAX_AGE_MS)
    reject("扫描结果已过期", 409);
  const skus = value.skus.map((s) => {
    if (!safe(s.id, 140) || !s.id || !safe(s.name)) reject("SKU身份无效");
    return { id: s.id, name: s.name };
  });
  if (new Set(skus.map((s) => s.id)).size !== skus.length)
    reject("SKU身份重复");
  const ids = new Set(),
    names = new Set();
  const assets = value.assets.map((a, index) => {
    if (
      !sha(a.id) ||
      ids.has(a.id) ||
      !sha(a.sha256) ||
      !safe(a.filename) ||
      names.has(a.filename.toLowerCase()) ||
      !Number.isInteger(a.size) ||
      a.size < 1 ||
      a.size > 20971520 ||
      !Number.isInteger(a.width) ||
      !Number.isInteger(a.height) ||
      a.width < 1 ||
      a.height < 1 ||
      a.width * a.height > 40000000 ||
      !["image/jpeg", "image/png", "image/webp"].includes(a.mime) ||
      !Array.isArray(a.skuIds) ||
      a.skuIds.some((id) => !skus.some((s) => s.id === id))
    )
      reject("成品文件或SKU关联无效");
    ids.add(a.id);
    names.add(a.filename.toLowerCase());
    return {
      id: a.id,
      filename: a.filename,
      sha256: a.sha256,
      size: a.size,
      width: a.width,
      height: a.height,
      mime: a.mime,
      imageType: classifyName(code, a.filename, a.imageType),
      skuIds: [...new Set(a.skuIds)].sort(),
      order: index,
    };
  });
  /** @type {import('./image-production-types.js').ImageScan} */
  const scan = {
    itemCode: code,
    bindingId: value.bindingId,
    folder: value.folder,
    location: value.location,
    checkedAt: new Date(value.checkedAt).toISOString(),
    complete: true,
    skus,
    assets,
    ruleVersion: RULE_VERSION,
  };
  scan.generation = digest([scan.bindingId, skus, assets, RULE_VERSION]);
  return scan;
}
/** @param {import('./image-production-types.js').ImageScan} scan @param {import('./image-production-types.js').ImageAsset} a */
export function confirmationKey(scan, a) {
  return digest([scan.bindingId, a.id, a.sha256, a.skuIds, a.imageType]);
}
/** @param {import('./image-production-types.js').ProductionState} state @param {import('./image-production-types.js').SyncState} sync */
export function presentProduction(state = {}, sync = {}, now = Date.now()) {
  const scan = state.scan,
    confirmations = state.confirmations || {};
  const assets = scan
    ? scan.assets.map((a) => ({
        ...a,
        confirmationKey: confirmationKey(scan, a),
        confirmed:
          confirmations[a.id]?.key === confirmationKey(scan, a) &&
          confirmations[a.id]?.adopted !== false,
        excluded:
          confirmations[a.id]?.key === confirmationKey(scan, a) &&
          confirmations[a.id]?.adopted === false,
      }))
    : [];
  const adopted = assets.filter((a) => !a.excluded);
  const reasons = [];
  if (sync?.mappingConflict) reasons.push("商品关联异常，请核实选品与ERP身份");
  if (!scan?.complete) reasons.push("尚未完成成品扫描");
  if (scan?.location === "legacy")
    reasons.push("历史ERP交付目录尚未纳入V2本地交付");
  if (!adopted.some((a) => a.imageType === "main"))
    reasons.push("缺少主图 _01");
  if (adopted.some((a) => a.imageType === "unknown"))
    reasons.push("存在未识别命名");
  if (adopted.some((a) => a.imageType === "sku" && !a.skuIds.length))
    reasons.push("SKU图片尚未关联稳定SKU身份");
  if (adopted.some((a) => !a.confirmed))
    reasons.push("存在尚未确认的当前文件版本");
  if (
    adopted.some(
      (a) =>
        !{
          "image/jpeg": /\.(jpg|jpeg)$/i,
          "image/png": /\.png$/i,
          "image/webp": /\.webp$/i,
        }[a.mime]?.test(a.filename),
    )
  )
    reasons.push("文件扩展名与实际图片格式不一致");
  const age = now - Date.parse(scan?.checkedAt || ""),
    stale =
      !!scan?.unavailable ||
      sync.stale !== false ||
      sync.connection !== "online" ||
      !Number.isFinite(age) ||
      age > AUTH_MAX_AGE_MS ||
      age < -30000;
  const ready = !!scan && !reasons.length;
  // Image-only deterministic conditions from the existing ERP publisher.
  // Does not certify store, product information, remote upload or publication authority.
  const targetReasons = [...reasons];
  if (adopted.filter((a) => a.imageType === "main").length > 20)
    targetReasons.push("ERP商品主图最多20张");
  if (
    adopted.some(
      (a) =>
        !/^[a-z0-9_-]+\.jpg$/.test(
          a.filename.replace(/\.[^.]+$/, ".jpg").toLowerCase(),
        ) || a.filename.replace(/\.[^.]+$/, ".jpg").length > 20,
    )
  )
    targetReasons.push(
      "ERP楽天最终上传名称须为小写英数、横线或下划线，含扩展名最多20字符",
    );
  return {
    mode: state.mode || "unset",
    version: state.version || 0,
    progress: assets.length
      ? adopted.length && adopted.every((a) => a.confirmed)
        ? "completed"
        : "awaiting_confirmation"
      : state.mode && state.mode !== "unset"
        ? "in_progress"
        : "pending",
    scan: scan ? { ...scan, assets } : null,
    readiness: {
      generic: { ready, usable: ready && !stale, reasons },
      rakuten: {
        ready: !!scan && !targetReasons.length,
        usable: !!scan && !targetReasons.length && !stale,
        reasons: targetReasons,
        scope: "erp_image_conditions_only",
        ruleVersion: "erp-publishing-image-v1",
      },
      stale,
      ruleVersion: RULE_VERSION,
    },
    requirements: IMAGE_REQUIREMENTS,
    capabilities: { automaticGeneration: false, publication: false },
    publicationAuthorization: false,
  };
}
/** @param {import('./image-production-types.js').ImageScan} scan @param {import('./image-production-types.js').ConfirmationRequest[]} requested @param {Record<string,import('./image-production-types.js').Confirmation>} previous @param {string} actor */
export function confirmFiles(
  scan,
  requested,
  previous,
  actor,
  now = new Date().toISOString(),
) {
  if (
    !scan ||
    !Array.isArray(requested) ||
    !requested.length ||
    requested.length > 120 ||
    new Set(requested.map((a) => a.id)).size !== requested.length
  )
    reject("确认集合无效");
  const confirmations = { ...previous };
  for (const request of requested) {
    const a = scan.assets.find((a) => a.id === request.id);
    if (
      !a ||
      a.sha256 !== request.sha256 ||
      request.key !== confirmationKey(scan, a)
    )
      reject("文件版本或SKU关联已经变化，请重新检查", 409);
    confirmations[a.id] = { key: confirmationKey(scan, a), actor, at: now };
  }
  return confirmations;
}
