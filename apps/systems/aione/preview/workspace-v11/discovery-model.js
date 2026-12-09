// Historical local selection/sourcing compatibility only. Canonical discovery
// status and actions live in discovery-workspace.js and its authenticated service.
import { visibleRecord } from "./list-model.js";
export function discoveryState(r) {
  if (r.archived) return "已归档";
  if (r.selectionId) return "已入池";
  if (r.sourceConfirmed) return "采购来源已确认";
  if (!r.owner) return "待认领";
  if (r.sourcing === "not-found") return "未找到";
  if (r.candidates?.some((c) => c.match !== "非同款")) return "待确认采购来源";
  return "查找中";
}
export function discoveryRows(records, scope, role) {
  return records.filter(
    (r) =>
      !r.archived &&
      visibleRecord(r, role) &&
      (scope === "pending"
        ? !r.owner
        : scope === "mine"
          ? r.owner === role
          : true),
  );
}
export function discoveryActions(r, role) {
  if (!visibleRecord(r, role)) return [];
  const edit =
    !r.archived && (role === "manager" || r.owner === role || !r.owner);
  const main = r.selectionId
    ? { id: "selection", label: "查看关联选品记录" }
    : !r.owner
      ? { id: "claim", label: "认领商品" }
      : r.sourceConfirmed
        ? { id: "pool", label: "加入选品池" }
        : r.sourcing === "not-found"
          ? { id: "source", label: "继续查找" }
          : r.candidates?.some((c) => c.match !== "非同款")
            ? { id: "source", label: "确认采购来源" }
            : { id: "source", label: "找同款" };
  const actions = [
    {
      ...(edit || r.selectionId ? main : { id: "detail", label: "查看详情" }),
      primary: true,
    },
  ];
  if (r.rawUrl) actions.push({ id: "copy", label: "复制来源链接" });
  if (edit && !r.selectionId) {
    if (!r.owner && role === "manager")
      actions.push({ id: "assign", label: "分配负责人" });
    // Existing Preview management permission is retained for both assignment and transfer.
    if (r.owner && role === "manager")
      actions.push({ id: "transfer", label: "转交负责人" });
    actions.push({ id: "archive", label: "归档" });
  }
  return actions;
}
export function discoveryBulkActions(rows, role) {
  if (!rows.length) return [];
  return [
    { id: "claim", label: "批量认领" },
    { id: "assign", label: "批量分配" },
    { id: "transfer", label: "批量转交" },
    { id: "archive", label: "批量归档" },
  ].filter((a) =>
    rows.every((r) => discoveryActions(r, role).some((x) => x.id === a.id)),
  );
}
