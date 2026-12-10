// Read-only projections of the SAME preview records. No status mutation on navigation.
export const isProduct = (r) => Boolean(r.selectionId || r.erpItemCode);
export const visibleRecord = (r, role) =>
  role === "manager" || r.owner === role || (!isProduct(r) && !r.owner);
export const imageStatus = (r) =>
  ["pending", "active", "completed"].includes(r.imageStatus)
    ? r.imageStatus
    : "pending";
export const listingStatus = (r) =>
  ["pending", "active", "published"].includes(r.listingStatus)
    ? r.listingStatus
    : "pending";
export const selectionStatus = (r) =>
  !r.selectionId
    ? "未关联选品"
    : (r.workspaceSummary?.status || r.selectionStatus) === "confirmed"
      ? "已确认选品"
      : "选品进行中";
export const entryStatus = (r) =>
  r.entryStatus === "completed" ? "资料已确认" : "资料待完善";
export function lifecycleStage(r) {
  if (["active", "published"].includes(r.listingStatus)) return 3;
  if (["active", "completed"].includes(r.imageStatus)) return 2;
  return isProduct(r) ? 1 : 0;
}
export const entryStage = (view, r) =>
  view === "images"
    ? 2
    : view === "listing"
      ? 3
      : view === "products"
        ? lifecycleStage(r)
        : view === "entry"
          ? 1
          : 0;
export function listStatus(view, r) {
  if (r.archived) return "已归档";
  if (view === "images")
    return { pending: "待制作", active: "制作中", completed: "已完成" }[
      imageStatus(r)
    ];
  if (view === "listing")
    return { pending: "待上架", active: "上架中", published: "已上架" }[
      listingStatus(r)
    ];
  if (view === "products")
    return listingStatus(r) === "published" ? "已上架" : "开发中";
  return selectionStatus(r);
}
export function listRows(records, view, scope, role) {
  return records
    .filter(
      (r) =>
        (view === "entry" ? Boolean(r.selectionId) : isProduct(r)) &&
        visibleRecord(r, role),
    )
    .filter((r) => {
      if (view === "products")
        return (
          scope === "all" ||
          (scope === "archived"
            ? Boolean(r.archived)
            : !r.archived &&
              (scope === "published"
                ? listingStatus(r) === "published"
                : listingStatus(r) !== "published"))
        );
      if (r.archived) return false;
      if (view === "entry") return scope !== "mine" || r.owner === role;
      return (
        scope === "all" ||
        (view === "images" ? imageStatus(r) : listingStatus(r)) === scope
      );
    });
}
export const listFilters = (view) =>
  ({
    entry: ["选品进行中", "已确认选品"],
    images: ["待制作", "制作中", "已完成"],
    listing: ["待上架", "上架中", "已上架"],
    products: ["开发中", "已上架", "已归档"],
  })[view];
