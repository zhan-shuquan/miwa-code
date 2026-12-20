// Presentation only. Callers must revalidate authorization/state before execution.
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function objectActionControls(id, actions = []) {
  const button = (a) =>
    `<button data-object-action="${esc(a.id)}" data-object-id="${esc(id)}" class="${a.primary ? "pw-primary" : ""}">${esc(a.label)}</button>`;
  const primary = actions.filter((a) => a.primary);
  const secondary = actions.filter((a) => !a.primary);
  return (
    primary.map(button).join("") +
    (secondary.length
      ? `<details class="miwa-object-more"><summary>更多</summary><div class="miwa-workspace-popover">${secondary.map(button).join("")}</div></details>`
      : "")
  );
}
export function selectionActionBar(host, count, actions, onAction, onClear) {
  host.hidden = count === 0;
  host.innerHTML = count
    ? `<span>已选择 ${count} 件</span>${actions.map((a) => `<button data-selection-action="${esc(a.id)}">${esc(a.label)}</button>`).join("")}<button data-selection-clear>取消选择</button>`
    : "";
  host
    .querySelectorAll("[data-selection-action]")
    .forEach((b) => (b.onclick = () => onAction(b.dataset.selectionAction)));
  host
    .querySelector("[data-selection-clear]")
    ?.addEventListener("click", onClear);
}

export function objectActionHtml(action, item) {
  if (action.visible && !action.visible(item)) return "";
  if (action.disabled) {
    const label = typeof action.label === "function" ? action.label(item) : action.label;
    return `<span class="miwa-object-action-disabled" aria-disabled="true">${action.icon ? `<span data-icon="${esc(action.icon)}" aria-hidden="true"></span>` : ""}${esc(label)}</span>`;
  }
  if (action.groups) {
    const groups=action.groups.map(group=>{const items=group.items.map(child=>objectActionHtml(child,item)).join('');return items?`<section data-action-group="${esc(group.key)}" aria-label="${esc(group.label)}"><small>${esc(group.label)}</small>${items}</section>`:'';}).join('');
    return `<details class="miwa-object-actions-menu miwa-object-actions-menu--grouped"><summary title="更多操作" aria-label="更多操作">⋯</summary><div class="miwa-object-grouped-menu">${groups}</div></details>`;
  }
  if (action.items) {
    const items = action.items.map(child => objectActionHtml(child, item)).join("");
    return items ? `<details class="miwa-object-actions-menu"><summary aria-label="更多操作">⋯</summary>${items}</details>` : "";
  }
  if(action.icon){return `<button type="button" class="miwa-object-icon-action" data-object-action="${esc(action.key)}" data-object-id="${esc(item.id)}" title="${esc(action.label)}" aria-label="${esc(action.label)}"><span data-icon="${esc(action.icon)}"></span></button>`;}
  const label = typeof action.label === "function" ? action.label(item) : action.label;
  const href = typeof action.href === "function" ? action.href(item) : action.href;
  if (href) return `<a href="${esc(href)}" ${action.external ? 'target="_blank" rel="noopener noreferrer"' : ""}>${esc(label || "打开")}</a>`;
  return `<button type="button" class="${action.primary ? "miwa-object-primary" : ""}" data-object-action="${esc(action.key || "action")}" data-object-id="${esc(item.id || "")}">${esc(label || "操作")}</button>`;
}
