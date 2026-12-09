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
