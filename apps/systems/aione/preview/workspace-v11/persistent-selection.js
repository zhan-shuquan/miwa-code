import { openMaterialImport } from "./material-import.js";
import { initSelectionWorkspace } from "../../js/pages/selection-workspace.js";
import { initSelectionPool } from "../../js/pages/selection-pool.js";
import { mountPersistentMature } from "./mature-bridge.js";
const base = "/__intake/selection-api";
const request = (path, options = {}) =>
  fetch(
    String(path).replace(/^.*\/api\/v1\/selection-workspace/, base),
    options,
  );
async function api(path, method = "GET", body) {
  const r = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await r.json();
  if (!r.ok)
    throw Object.assign(Error(data.error || "请求失败"), { status: r.status });
  return data;
}
export async function mountPersistentSelection(root, id, scope = "all") {
  root.classList.toggle("pw-mature", Boolean(id));
  root.innerHTML =
    '<div class="pw-notice"><strong>选品 · 真实隔离测试</strong><span>资料真实保存到隔离数据库；正式确认、ERP建档和采购未启用。</span></div><p><a href="/#/product-home?view=discovery&scope=all">返回商品发现</a> · <a href="/#/product-home?view=entry&scope=pool">选品池</a></p><button data-material-import>导入／补充选品资料</button><div data-selection-host></div>';
  const materialImport = root.querySelector("[data-material-import]");
  if (!id && scope === "pool") materialImport.remove();
  else materialImport.onclick=()=>openMaterialImport(api,id||undefined);
  const host = root.querySelector("[data-selection-host]");
  try {
    if (id) await mountPersistentMature(host, id, { api, fetch: request });
    else if (scope !== "pool") await initSelectionWorkspace(host, "list", { api, fetch: request, containerNavigation: true, allowedListActions: ["edit", "archive", "restore"], isolatedList: true, listScope: scope });
    else
      await initSelectionPool(host, {
        initialScope: "pending",
        importMaterials: (id,onApplied) => openMaterialImport(api,id,undefined,{onApplied}),
        api: (p, m, b) => api("/pool" + p, m, b),
        workspaceApi: (path, options = {}) => api(String(path).replace(/^\/api\/v1\/selection-workspace/, ''), options.method || 'GET', options.body ? JSON.parse(options.body) : undefined),
        imageUrl: async (path) => {
          const r = await request(path);
          if (!r.ok) throw Error("图片读取失败");
          return URL.createObjectURL(await r.blob());
        },
        download: async (path, options = {}) => {
          const r = await request(path);
          if (!r.ok) { const data = await r.json(); throw Error(data.error || "导出失败"); }
          const url = URL.createObjectURL(await r.blob());
          const a = document.createElement("a"); a.href = url; a.download = options.fileName || "selection-pool.xlsx";
          document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
      });
  } catch (e) {
    host.textContent =
      e.status === 401 ? "请先返回商品发现登录，再打开选品池。" : e.message;
  }
}
