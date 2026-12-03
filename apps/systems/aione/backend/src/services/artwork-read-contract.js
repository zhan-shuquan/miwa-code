import { createHash } from "node:crypto";
export const AUTH_MAX_AGE_MS = 180000; // Same freshness horizon as employee-master.profile.
export const CHUNK_BYTES = 256 * 1024;
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
export const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** @returns {never} */
export function reject(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
const text = (v, max = 240) =>
  typeof v === "string" && v.length <= max && !/[\u0000-\u001f]/.test(v);
export function validateSnapshot(s, now = Date.now()) {
  if (
    s?.schemaVersion !== 1 ||
    !Number.isFinite(Date.parse(s.capturedAt)) ||
    Date.parse(s.capturedAt) > now + 30000 ||
    now - Date.parse(s.capturedAt) > AUTH_MAX_AGE_MS ||
    !Array.isArray(s.products) ||
    s.products.length > 5000
  )
    reject("图库快照无效");
  const codes = new Set(),
    ids = new Set();
  const products = s.products.map((p) => {
    if (
      !text(p.itemCode, 100) ||
      !p.itemCode ||
      codes.has(p.itemCode) ||
      !text(p.name) ||
      !Array.isArray(p.allowedMembers) ||
      p.allowedMembers.length > 2000 ||
      p.allowedMembers.some((m) => !/^\d{3,12}$/.test(m)) ||
      !Array.isArray(p.assets) ||
      p.assets.length > 300
    )
      reject("图库商品无效");
    codes.add(p.itemCode);
    const assets = p.assets.map((a, index) => {
      if (
        !text(a.id, 100) ||
        !a.id ||
        ids.has(a.id) ||
        !text(a.taskId, 100) ||
        !text(a.filename) ||
        !text(a.imageType, 80) ||
        !text(a.subtype || "", 160) ||
        !text(a.reviewStatus, 80) ||
        !/^[a-f0-9]{64}$/.test(a.sha256) ||
        a.order !== index ||
        typeof a.approved !== "boolean" ||
        typeof a.current !== "boolean" ||
        !Number.isInteger(a.revision)
      )
        reject("图库图片无效");
      ids.add(a.id);
      return {
        id: a.id,
        taskId: a.taskId,
        filename: a.filename,
        imageType: a.imageType,
        subtype: a.subtype || "",
        reviewStatus: a.reviewStatus,
        sha256: a.sha256,
        order: index,
        approved: a.approved,
        current: a.current,
        revision: a.revision,
      };
    });
    if (p.status !== null && !text(p.status, 80)) reject("制作状态无效");
    if (
      !Array.isArray(p.taskStatuses) ||
      p.taskStatuses.some((v) => !text(v, 80))
    )
      reject("任务状态无效");
    if (p.ownerMemberId != null && !/^\d{3,12}$/.test(p.ownerMemberId))
      reject("商品关联无效");
    if (
      p.selectionId != null &&
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
        p.selectionId,
      )
    )
      reject("选品身份无效");
    return {
      itemCode: p.itemCode,
      selectionId: p.selectionId || null,
      ownerMemberId: p.ownerMemberId || null,
      name: p.name,
      status: p.status,
      taskStatuses: p.taskStatuses,
      allowedMembers: [...new Set(p.allowedMembers)],
      assets,
    };
  });
  return {
    schemaVersion: 1,
    capturedAt: new Date(s.capturedAt).toISOString(),
    products,
  };
}
export function readState(state, now = Date.now()) {
  const age = now - Date.parse(state?.snapshot?.capturedAt);
  const heartbeatAge = now - new Date(state?.heartbeat_at).getTime();
  return {
    lastSyncedAt: state?.received_at || null,
    sourceCapturedAt: state?.snapshot?.capturedAt || null,
    connection:
      !state?.heartbeat_at || heartbeatAge > AUTH_MAX_AGE_MS
        ? "unknown"
        : state.connection_state,
    stale: !Number.isFinite(age) || age < -30000 || age > AUTH_MAX_AGE_MS,
  };
}
export function authorize(
  state,
  member,
  itemCode,
  { image = false, now = Date.now() } = {},
) {
  if (!member) reject("请登录有效员工账号", 401);
  const p = state?.snapshot?.products?.find(
    (p) => p.itemCode === itemCode && p.allowedMembers.includes(member),
  );
  if (!p) reject("记录不存在或无权访问", 404);
  const status = readState(state, now);
  if (image && (status.stale || status.connection !== "online"))
    reject("权限或ERP连接暂不可核验，请稍后重试", 503);
  return p;
}
export function cacheKey(code, asset, variant) {
  return hash(JSON.stringify([code, asset.id, asset.sha256, variant, "v1"]));
}
export function publicProduct(p) {
  const { allowedMembers, ownerMemberId, ...rest } = p;
  return rest;
}
