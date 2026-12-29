// @ts-check
// Read-only projection of the existing selection. No new product, SKU or file store.
import {
  assessmentValue,
  safeWebUrl,
} from "../../../js/services/selection-assessment.js";
import { reject } from "./erp-product-read-contract.js";

export function resolveImageSelection(rows, product, member, manage) {
  const matches = rows.filter(
    (r) =>
      r.selection_workspace?.data?.item_code === product.itemCode ||
      (product.selectionId && r.id === product.selectionId),
  );
  if (matches.length > 1) reject("商品关联不唯一，请核对选品与ERP映射", 409);
  const row = matches[0];
  if (!row) return null;
  if (
    row.selection_workspace?.data?.item_code !== product.itemCode ||
    (product.selectionId && row.id !== product.selectionId)
  )
    reject("ERP选品身份与货号关联不一致", 409);
  return manage || row.owner_person_id === member ? row : null;
}

export function imageSourceFacts(workspace) {
  if (!workspace) return null;
  const data = workspace.data || {},
    assessment = assessmentValue(workspace);
  return {
    product: Object.fromEntries(
      [
        "item_code",
        "item_name",
        "item_group",
        "brand",
        "custom_主要材质1",
        "custom_miwa_auxiliary_info",
        "selectionRationale",
      ].map((k) => [k, data[k] ?? ""]),
    ),
    skus: (data.skus || [])
      .filter((s) => s.selected !== false)
      .map((s) => ({
        draftKey: s.key || s.id || null,
        attributes: s.attributeValues || {},
        supplierTitle: s.supplierTitle || s.name || "",
        supplierImageUrl: safeWebUrl(s.supplierImageUrl),
        confirmed: s.confirmed === true,
      })),
    market: assessment.market,
    sample: assessment.sample,
    rationale: assessment.rationale,
  };
}
