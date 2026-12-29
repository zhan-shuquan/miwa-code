import { escapeHtml as esc } from "../services/market-research.js";
import { safeWebUrl } from "../services/selection-assessment.js";

// Presentation only. Source identity, normalization and optional-data semantics are server-owned.
export function imageSourceMarkup(facts, erpSkus = []) {
  if (!facts)
    return `<p>ERP SKU：${esc(erpSkus.map((s) => `${s.name}（${s.id}）`).join("、") || "待扫描")}</p>`;
  const m = facts.market,
    s = facts.sample;
  return `<p>品牌：${esc(facts.product.brand || "未提供")} · 材质：${esc(facts.product.custom_主要材质1 || "未提供")}</p>
    <p>商品补充资料：${esc(facts.product.custom_miwa_auxiliary_info || "未提供")}</p><p>选品理由：${esc(facts.rationale || "未提供")}</p>
    <h4>SKU与参考图片（原始资料）</h4><ul>${
      facts.skus
        .map(
          (k) =>
            `<li>${esc(
              Object.entries(k.attributes)
                .map(([a, v]) => `${a}：${v}`)
                .join(" / ") ||
                k.supplierTitle ||
                "规格未填写",
            )}${safeWebUrl(k.supplierImageUrl) ? ` · <a href="${esc(k.supplierImageUrl)}" target="_blank" rel="noopener noreferrer">查看供应商SKU参考图片</a>` : " · 参考图未提供"}</li>`,
        )
        .join("") || "<li>原选品尚无SKU资料</li>"
    }</ul>
    <p>ERP稳定SKU：${esc(erpSkus.map((k) => `${k.name}（${k.id}）`).join("、") || "尚未扫描")}</p>
    <h4>市场调研资料</h4><p>${m.required ? "需要调研" : "无需调研"} · ${esc(m.recommendation)}</p><p>目标客户：${esc(m.targetCustomer || "未提供")} · 使用场景：${esc(m.usage || "未提供")}</p><p>需求说明：${esc(m.demandDescription || "未提供")}</p><p>商品优势：${esc(m.advantages.join("、") || "未提供")}</p><p>风险及后续：${esc([m.riskNotes, m.nextSteps].filter(Boolean).join("；") || "未提供")}</p>
    <h4>样品测试结论</h4><p>${s.required ? "需要测样" : "无需测样"} · ${esc(s.result || "待测试")} · ${esc(s.listing || "待判断")}</p><p>问题：${esc(s.issues || "未提供")}</p><p>备注：${esc(s.notes || "未提供")}</p><p>以上为已有资料，不代表图片已确认或商品已获发布授权；缺少可选资料不阻断图片检查。</p>`;
}
