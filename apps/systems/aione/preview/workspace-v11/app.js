import {mountPersistentSelection} from "./persistent-selection.js";
import { mountPersistentDiscovery } from "./intake-client.js";
import {resolveEmployeeLogin} from '../../js/auth/employee-login.js';
const formal = location.hostname !== 'miwa-office.taild44d46.ts.net';
window.AIONE_SELECTION_PREVIEW = true;
const identity = formal ? await resolveEmployeeLogin() : null;
const intakeMode = await fetch(formal ? '/api/v1/discovery/workspace/mode' : '/__intake/mode').then(r=>{if(!r.ok)throw Error('商品发现服务暂时不可用');return r.json();}).catch(error=>{if(formal){document.querySelector('#app-main-host').textContent=error.message;throw error;}return {enabled:false};});
const intakeEnabled=intakeMode.enabled===true;
import { mountCooperation } from "../cooperation/view.js";
import { profiles as partnerProfiles } from "../cooperation/model.js";
import { matureDemo } from "./mature-demo.js";
import { mountMature, disposeMature, canLeaveMature } from "./mature-bridge.js";
import {
  discoveryState,
  discoveryRows,
  discoveryActions,
  discoveryBulkActions,
} from "./discovery-model.js";
import {
  objectActionControls,
  selectionActionBar,
} from "../../js/components/object-action-controls.js";
import {
  PRODUCT_WORKSPACE_NAVIGATION,
  workspaceRoute,
} from "../../js/config/product-workspace-navigation.js";
import {
  visibleRecord,
  entryStage,
  listRows,
  listStatus,
  listFilters,
  selectionStatus,
  entryStatus,
} from "./list-model.js";
import { loadComponents } from "../../js/core/component-loader.js";
import { systemConfig } from "../../js/config/system-config.js";
import { initPrimaryNavigation } from "../../js/shell/primary-navigation.js";
import { renderSemanticIcons } from "../../js/config/semantic-icons.js";
import { createUniversalWorkspace } from "../../js/components/universal-workspace.js";
import { businessWorkspaceHeader } from "../../js/components/business-workspace-header.js";
import { bindFileIntake } from "../../js/components/file-intake.js";
import { createArtworkImages } from "../../js/components/artwork-images.js";
import { channels, identifyChannel } from "./channels.js";

const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const safeUrl = (v) => {
  try {
    const u = new URL(v);
    return ["http:", "https:"].includes(u.protocol) &&
      !u.username &&
      !u.password
      ? u.href
      : "";
  } catch {
    return "";
  }
};
const link = (url, label = "打开原始商品") =>
  safeUrl(url)
    ? `<a href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`
    : "<span>没有可打开的链接</span>";
const stamp = () =>
  new Date().toLocaleString("zh-CN", { timeZone: "Asia/Tokyo", hour12: false });
const key = "aione:design-preview:workspace-v11";
let records = [],
  role = "employee-a",
  selectedId = "",
  scope = "channels",
  currentView = "discovery",
  stage = 0,
  sub = 0,
  group = "",
  listScope = "pool";
let draft = {
  text: "",
  images: [],
  rows: [],
  file: null,
  mode: "together",
  tab: 0,
  encoding: "utf8",
  discoverer: "",
  mapping: {},
};
try {
  const saved = JSON.parse(sessionStorage.getItem(key) || "{}");
  records = saved.records || [];
  draft = { ...draft, ...saved.draft };
  selectedId = saved.selectedId || "";
} catch {}
function save() {
  try {
    sessionStorage.setItem(key, JSON.stringify({ records, draft, selectedId }));
  } catch {
    message("浏览器空间不足，草稿只保留在当前页面；请减少图片大小。");
  }
}
const name = (id) =>
  ({
    "employee-a": "演示员工甲",
    "employee-b": "演示员工乙",
    manager: "演示管理者",
  })[id] || Object.values(partnerProfiles).find(p=>p.id===id)?.name || "待确认";
const current = () => records.find((r) => r.id === selectedId);
const canEdit = (r) =>
  r && !r.archived && (role === "manager" || r.owner === role || !r.owner);
const state = discoveryState;
function event(r, action) {
  r.events.push({ action, actor: role, at: stamp() });
  save();
}
const navTabs = (items, active, attr) =>
  `<nav class="sw-workspace-tabs" aria-label="业务导航">${items.map((t, i) => `<button ${attr}="${i}" aria-pressed="${active === i}">${esc(t)}</button>`).join("")}</nav>`;
const channelName = (id) => channels.find((c) => c.id === id)?.name || "待识别";
function imageHtml(r, cls = "pw-thumb") {
  const src = r.images?.[0]?.data || r.imageUrl;
  return src
    ? `<img class="${cls}" src="${esc(src)}" alt="${esc(r.title || "商品参考图片")}">`
    : `<div class="${cls} pw-row" aria-label="暂无图片">暂无图片</div>`;
}
const stages = ["选品", "资料录入", "图片制作", "商品上架"];
const stageTabs = [
  ["选品来源", "找同款", "选品记录"],
  ["商品信息", "SKU", "利润分析", "市场调研", "样品测试"],
  ["手动做图", "自动做图", "成品图片"],
  ["上架设置", "商品文案", "上架检查", "上架记录"],
];
window.AIONE_SELECTION_PREVIEW = true;
window.AIONE_PRODUCT_WORKSPACE_PREVIEW = true;
if (!location.hash) location.hash = "#/product-home?view=discovery";
await loadComponents(
  systemConfig.components.filter(
    ([id]) =>
      ![
        "app-main-host",
        "miwa-ai-layer-host",
        "global-settings-host",
        "aside-host",
      ].includes(id),
  ).map(([id, path]) => [id, new URL(path, location.origin + '/').href]),
);
document.querySelector("#desktop-user-name").textContent = identity?.displayName || identity?.name || "设计预览";
document.querySelector("#desktop-user-avatar").textContent = (identity?.displayName || identity?.name || "预").slice(0,1);
document.querySelector("#mobile-user-name").textContent = identity?.displayName || identity?.name || "设计预览";
document.querySelector("#mobile-user-avatar").textContent = (identity?.displayName || identity?.name || "预").slice(0,1);
document.querySelector("#mobile-position-grade").textContent = "";
document.querySelector("#desktop-position-grade").textContent = "";
document.querySelector("#footer-environment").textContent = formal ? '正式环境' : "本机隔离设计预览";
document.querySelector("#footer-system-status").textContent = "未连接ERP";
document.querySelector("#footer-current-year").textContent = "2026";
initPrimaryNavigation();
renderSemanticIcons(document);
const main = document.querySelector("#app-main-host");
const root = document.createElement("div");
root.className = "pw sw";
main.append(root);
const abort = new AbortController();
const images = createArtworkImages({
  signal: abort.signal,
  base: { portal: document.body },
  source: true,
  on: (el, e, fn) => el.addEventListener(e, fn, { signal: abort.signal }),
  readImage: async (p, a) => {
    const [header, encoded] = a.data.split(",");
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    return {
      url: URL.createObjectURL(
        new Blob([bytes], { type: header.slice(5).split(";")[0] }),
      ),
    };
  },
});
function message(text) {
  let box = document.querySelector("[data-message]");
  if (box) {
    box.textContent = text;
    box.hidden = false;
  }
}
function aside(r) {
  if (currentView === "discovery" && stage === 0) {
    document.querySelector("#aside-host").innerHTML =
      `<div class="pw-aside"><h3>商品发现 · 上下文</h3>${r ? `<dl><dt>当前状态</dt><dd>${state(r)}</dd><dt>发现人</dt><dd>${name(r.discoverer)}</dd><dt>当前负责人</dt><dd>${name(r.owner)}</dd><dt>原始发现渠道</dt><dd>${channelName(r.channelId)}</dd><dt>候选采购来源</dt><dd>${r.candidates?.length || 0} 个</dd><dt>采购来源确认</dt><dd>${r.sourceConfirmed ? "已确认" : "待确认"}</dd><dt>最近工作记录</dt><dd>${esc(r.events?.at(-1)?.action || "暂无记录")}</dd></dl>` : '<p class="pw-muted">选择商品后查看工作上下文。</p>'}</div>`;
    return;
  }
  document.querySelector("#aside-host").innerHTML =
    `<div class="pw-aside"><h3>${r ? stages[stage] : "商品发现"} · 上下文</h3><dl><dt>当前状态</dt><dd>${r ? state(r) : "暂无选中商品"}</dd><dt>负责人</dt><dd>${r ? name(r.owner) : "待认领"}</dd><dt>采购来源</dt><dd>${r?.sourceConfirmed ? "已在演示中确认" : "待确认"}</dd><dt>ERP连接</dt><dd>未连接</dd><dt>预计利润</dt><dd>暂无数据</dd>${stage === 2 ? "<dt>正式目录及成品</dt><dd>待Connector核验</dd>" : ""}${stage === 3 ? "<dt>发布授权</dt><dd>未授权</dd>" : ""}</dl></div>`;
}
function top() {
  if(intakeEnabled && currentView === "discovery" && intakeMode.production!==false)return `<p data-message role="status" hidden></p>`;
  if (intakeEnabled && currentView === "discovery") return `<div class="pw-notice"><strong>商品发现 · 真实隔离测试</strong><span>商品链接保存到测试服务，不连接生产ERP。</span></div><p data-message role="status" hidden></p>`;
  return `<div class="pw-notice"><strong>统一商品工作台 V1.0 · 最终设计验收</strong><span>仅本机演示；业务操作不写入正式系统。</span><label>演示视角 <select data-role>${["employee-a", "employee-b", "manager"].map((id) => `<option value="${id}" ${role === id ? "selected" : ""}>${name(id)}</option>`).join("")}</select></label></div><p><a href="/preview/cooperation/index.html">外部合作端（隔离演示）</a> · <a href="/#/product-home?view=cooperation">内部合作验收</a></p><p><button data-mature-demo>打开成熟模块验收样例（隔离）</button></p><p data-message role="status" hidden></p>`;
}
function render() {
  if(formal && (currentView!=='discovery'||selectedId)){root.textContent='请返回商品发现；其他业务范围本次不变更。';return;}
  disposeMature();
  root.classList.toggle("pw-mature", Boolean(selectedId && stage === 1));
  root.innerHTML = top();
  if (["cooperation","video","operations"].includes(currentView)) {
    const host=document.createElement("div");root.append(host);
    mountCooperation(host,{internal:true,reviewer:role,filter:currentView==="video"?"video":currentView==="operations"?"operate":""});
    aside(null);bindCommon();return;
  }
  if(intakeEnabled && currentView === "entry"){aside(null);mountPersistentSelection(root,selectedId,listScope).catch(message);return;}
  const r = current();
  aside(r && visibleRecord(r, role) ? r : null);
  if (selectedId && (!r || !visibleRecord(r, role))) {
    root.insertAdjacentHTML(
      "beforeend",
      '<section class="pw-card"><h1>无法查看该商品</h1><p>记录不存在或不在当前账号可见范围内。</p><button data-back>返回列表</button></section>',
    );
    bindCommon();
    return;
  }
  if (r) {
    renderProduct(r);
    bindCommon();
    save();
    return;
  }
  if (currentView === "discovery" && !r) {
    renderDiscovery();
  } else if (
    currentView === "entry" ||
    currentView === "products" ||
    (currentView === "images" && !r) ||
    (currentView === "listing" && !r)
  )
    renderList(currentView);
  else if (r) renderProduct(r);
  else {
    root.insertAdjacentHTML(
      "beforeend",
      '<div class="pw-heading"><h1>统一商品工作台</h1></div><section class="pw-card"><p>尚未选择商品。可以先添加商品发现，或创建空白演示选品。</p><button data-new-selection class="pw-primary">新建演示选品</button><button data-back>返回商品发现</button></section>',
    );
  }
  bindCommon();
  if (intakeEnabled && currentView === "discovery" && !r) mountPersistentDiscovery(root,{scope,modal}).catch(e=>message(e.message));
  save();
}
let acceptedHash = location.hash;
function allowLeave() { if (canLeaveMature()) return true; message("调研／样品有未保存修改，请先使用原页面的保存操作再切换业务范围。"); return false; }
function route() {
  if (!allowLeave()) { window.history.replaceState(null,"",acceptedHash); window.dispatchEvent(new Event("aione:platform-context-change")); return; }
  const resolved = workspaceRoute(location.hash);
  if (location.hash !== resolved.hash) {
    window.history.replaceState(null, "", resolved.hash);
    window.dispatchEvent(new Event("aione:platform-context-change"));
  }
  acceptedHash = resolved.hash;
  currentView = resolved.view;
  selectedId = resolved.id;
  if (currentView === "discovery") scope = resolved.scope;
  else listScope = resolved.scope;
  stage = current() ? entryStage(currentView, current()) : 0;
  sub = 0;
  render();
}
window.addEventListener("hashchange", route);
function go(view, id = "", nextScope) {
  const config = PRODUCT_WORKSPACE_NAVIGATION.find((n) => n.view === view);
  const chosen =
    nextScope ||
    (view === currentView
      ? view === "discovery"
        ? scope
        : listScope
      : config?.tabs[0][0]);
  const hash =
    "#/product-home?" +
    new URLSearchParams({
      view,
      ...(chosen ? { scope: chosen } : {}),
      ...(id ? { id } : {}),
    });
  if (location.hash === hash) route();
  else location.hash = hash;
}
function renderDiscovery() {
  root.insertAdjacentHTML(
    "beforeend",
    `<div class="pw-heading" data-page-primary-header><div><h1>商品发现</h1></div><button class="pw-primary" data-add>＋ 添加来源</button></div>${navTabs(["商品发现渠道", `待入池 · ${discoveryRows(records, "pending", role).length}`, `我负责的 · ${discoveryRows(records, "mine", role).length}`, "全部发现"], ["channels", "pending", "mine", "all"].indexOf(scope), "data-scope")}<div data-discovery-content></div>`,
  );
  root.querySelectorAll("[data-scope]").forEach(
    (b) =>
      (b.onclick = () => {
        scope = ["channels", "pending", "mine", "all"][+b.dataset.scope];
        go("discovery", "", scope);
      }),
  );
  if (scope === "channels") {
    const host = root.querySelector("[data-discovery-content]");
    const groups = [...new Set(channels.map(c => c.group))];
    host.innerHTML = `<section class="pw-card pw-channel-module"><header class="pw-channel-header"><button data-channel-toggle aria-expanded="true" aria-controls="discovery-channel-rows"><span aria-hidden="true">◎</span> 商品发现渠道 <span data-channel-chevron aria-hidden="true">⌃</span></button></header><div id="discovery-channel-rows">${groups.map((g,i)=>`<div class="pw-channel-row"><div class="pw-channel-category">${esc(g)}</div><div class="pw-channels" tabindex="0" role="region" aria-label="${esc(g)}，可左右滑动" id="channel-row-${i}">${channels.filter(c=>c.group===g).map(c=>c.url ? `<a class="pw-channel" href="${c.url}" target="_blank" rel="noopener noreferrer"><img src="${c.logo}" alt="${c.name} Logo" data-logo><span>${c.name}</span></a>` : `<button class="pw-channel" data-channel="${c.id}">${c.id==="tiktok-shop-jp"?`<img src="${c.logo}" alt="TikTok Shop Logo" data-logo>`:'<span class="pw-logo-fallback" aria-hidden="true">◇</span>'}<span>${c.name}</span></button>`).join("")}</div><button class="pw-channel-next" data-channel-scroll="channel-row-${i}" aria-label="向右浏览${esc(g)}">›</button></div>`).join("")}<div class="pw-channel-row pw-channel-community"><div class="pw-channel-category">新发现渠道</div><span class="pw-muted">员工共同建设</span><button data-add-channel>＋ 添加渠道</button></div><footer class="pw-channel-footer"><span>共${channels.filter(c=>!c.id.startsWith("method-")).length}个基础渠道</span><span>团队共同建设</span></footer></div></section>`;
    host.querySelector("[data-channel-toggle]").onclick = (e) => {
      const button=e.currentTarget, expanded=button.getAttribute("aria-expanded")==="true";
      button.setAttribute("aria-expanded",String(!expanded));
      host.querySelector("#discovery-channel-rows").hidden=expanded;
      host.querySelector("[data-channel-chevron]").textContent=expanded?"⌄":"⌃";
    };
    host.querySelectorAll("[data-channel-scroll]").forEach(button=>button.onclick=()=>{
      const row=host.querySelector(`#${button.dataset.channelScroll}`);
      row.scrollBy({left:row.scrollLeft+row.clientWidth>=row.scrollWidth-2?-row.scrollWidth:row.clientWidth*.8,behavior:"smooth"});
    });
    host.querySelector("[data-add-channel]").onclick=()=>{
      const dialog=modal("添加渠道");
      dialog.querySelector("[data-dialog-body]").innerHTML='<p>新发现渠道 · 员工共同建设</p><p class="pw-muted">此入口为设计预留，尚未接入渠道提交与审核服务。</p>';
    };
    host.querySelectorAll("[data-logo]").forEach(
      (img) =>
        (img.onerror = () => {
          const span = document.createElement("span");
          span.className = "pw-logo-fallback";
          span.textContent = "Logo待核验";
          img.replaceWith(span);
        }),
    );
    host.querySelectorAll("[data-channel]").forEach(
      (b) =>
        (b.onclick = () => {
          draft.channelId = b.dataset.channel;
          openImport();
        }),
    );
  } else if (!intakeEnabled)
    mountList(
      root.querySelector("[data-discovery-content]"),
      discoveryRows(records, scope, role),
    );
}
function renderList(view) {
  const config = PRODUCT_WORKSPACE_NAVIGATION.find((n) => n.view === view);
  root.insertAdjacentHTML(
    "beforeend",
    `<div class="pw-heading"><div><h1>${view === "entry" ? (listScope === "pool" ? "选品池" : "选品一览") : config.label}</h1><p class="pw-muted">${view === "products" ? "统一商品生命周期视图 · ERP为正式商品主数据权威" : "从同一商品对象进入对应业务阶段。"}</p></div>${view === "entry" ? '<div class="pw-row"><button data-new-selection>＋ 新增并录入</button><button data-add class="pw-primary">＋ 批量添加</button></div>' : ""}</div>${navTabs(
      config.tabs.map((t) => t[1]),
      config.tabs.findIndex((t) => t[0] === listScope),
      "data-list-scope",
    )}<div class="pw-row" data-status-counts>${config.tabs.map(([id, label]) => `<span class="pw-status">${label} ${listRows(records, view, id, role).length}</span>`).join("")}</div><div data-list></div>`,
  );
  root
    .querySelectorAll("[data-list-scope]")
    .forEach(
      (b) =>
        (b.onclick = () => go(view, "", config.tabs[+b.dataset.listScope][0])),
    );
  mountList(
    root.querySelector("[data-list]"),
    listRows(records, view, listScope, role),
    view,
  );
}
function productFacts(r) {
  const rows = [
    ["商品货号", r.erpItemCode || r.data?.item_code || "尚无正式货号"],
    ["选品编号", r.selectionId || "未关联选品"],
    ["SKU数量", r.skus?.length ?? "待核验"],
    ["选品进度", selectionStatus(r)],
    ["资料录入", entryStatus(r)],
    ["图片制作", listStatus("images", { ...r, archived: false })],
    ["商品上架", listStatus("listing", { ...r, archived: false })],
    [
      "平台／店铺",
      r.platformListings?.length
        ? r.platformListings
            .map((p) =>
              [p.platform, p.store, p.status].filter(Boolean).join(" / "),
            )
            .join("；")
        : "暂无上架记录",
    ],
    ["ERP建档", r.erpItemCode ? "已关联货号 · 状态待核验" : "未接通／待核验"],
    [
      "预计利润",
      r.estimatedProfitVerified === true && r.estimatedProfit != null
        ? r.estimatedProfit
        : "暂无数据",
    ],
    ["实际销售／经营利润", "后续接入"],
  ];
  return (
    '<dl class="pw-lifecycle-facts">' +
    rows
      .map(
        ([label, value]) =>
          `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`,
      )
      .join("") +
    "</dl>"
  );
}
function discoveryLogo(r) {
  const c = channels.find((c) => c.id === r.channelId);
  return `<span class="pw-source-logo">${c?.logo ? `<img src="${esc(c.logo)}" alt="" onerror="this.hidden=true">` : ""}${esc(channelName(r.channelId))}</span>`;
}
function discoveryCard(r, checked) {
  return `<article class="pw-card" data-discovery-record="${esc(r.id)}"><div class="pw-row"><input aria-label="选择 ${esc(r.title || "商品")}" type="checkbox" data-select="${esc(r.id)}" ${checked.has(r.id) ? "checked" : ""}>${discoveryLogo(r)}</div><button class="pw-record-image" data-open="${esc(r.id)}" aria-label="查看商品发现详情">${imageHtml(r)}</button><h3><button class="pw-record-title" data-open="${esc(r.id)}">${esc(r.title || r.rawShare || "图片商品发现")}</button></h3><span class="pw-status">${state(r)}</span><p class="pw-muted">发现人 ${name(r.discoverer)} · ${esc(r.createdAt)}<br>负责人 ${r.owner ? name(r.owner) : "待认领"}</p><div class="pw-object-actions">${objectActionControls(r.id, discoveryActions(r, role))}</div><div class="pw-row"><button data-open="${esc(r.id)}">详情</button>${safeUrl(r.rawUrl) ? link(r.rawUrl, "查看来源") : ""}</div></article>`;
}
function discoveryRow(r, checked) {
  return `<tr data-discovery-record="${esc(r.id)}"><td><input aria-label="选择 ${esc(r.title || "商品")}" type="checkbox" data-select="${esc(r.id)}" ${checked.has(r.id) ? "checked" : ""}></td><td><button data-open="${esc(r.id)}" class="pw-record-image pw-row-image">${imageHtml(r)}</button><button data-open="${esc(r.id)}">${esc(r.title || r.rawShare || "图片商品发现")}</button><small>${esc(r.createdAt)}</small></td><td>${discoveryLogo(r)}</td><td>${name(r.discoverer)}</td><td>${r.owner ? name(r.owner) : "待认领"}</td><td>${state(r)}</td><td><div class="pw-object-actions">${objectActionControls(r.id, discoveryActions(r, role))}</div><button data-open="${esc(r.id)}">详情</button>${safeUrl(r.rawUrl) ? link(r.rawUrl, "查看来源") : ""}</td></tr>`;
}
function bindDiscoveryActions(host) {
  host
    .querySelectorAll("[data-object-action]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          performDiscoveryAction(b.dataset.objectAction, [b.dataset.objectId])),
    );
}
function joinSelectionPool(r) {
  if (!canEdit(r) || !r.sourceConfirmed || r.selectionId) return false;
  r.selectionId = "PREVIEW-SEL-" + r.id.slice(-8);
  r.owner ??= role;
  event(r, "关联演示选品池");
  return true;
}
async function performDiscoveryAction(action, ids) {
  const chosen = ids.map((id) => records.find((r) => r.id === id));
  if (
    chosen.some(
      (r) => !r || !discoveryActions(r, role).some((a) => a.id === action),
    )
  )
    return message("当前状态或权限不允许此操作");
  const r = chosen[0];
  if (action === "selection") return go("entry", r.id);
  if (action === "source" || action === "detail") return go("discovery", r.id);
  if (action === "copy") {
    try {
      await navigator.clipboard.writeText(r.rawUrl);
      message("已复制来源链接");
    } catch {
      message("复制失败，请从查看来源打开链接后复制。");
    }
    return;
  }
  let owner;
  if (action === "assign" || action === "transfer") {
    owner = prompt(
      action === "assign"
        ? "分配未认领商品：输入 employee-a 或 employee-b"
        : "转交已有负责人商品：输入 employee-a 或 employee-b",
      "employee-b",
    );
    if (!["employee-a", "employee-b"].includes(owner)) return;
  }
  for (const item of chosen) {
    // Recheck at execution time; hidden controls never substitute for permission checks.
    if (!discoveryActions(item, role).some((a) => a.id === action)) continue;
    if (action === "claim") {
      item.owner = role;
      event(item, "认领");
    }
    if (
      (action === "assign" || action === "transfer") &&
      owner !== item.owner
    ) {
      item.owner = owner;
      event(item, action === "assign" ? "分配负责人" : "转交负责人");
    }
    if (action === "archive") {
      item.archived = true;
      event(item, "归档");
    }
    if (action === "pool") joinSelectionPool(item);
  }
  if (action === "pool") go("entry", r.id);
  else render();
}
function mountList(host, items, view = "discovery") {
  const displayState = (r) =>
    view === "discovery" ? state(r) : listStatus(view, r);
  const collaborative = view === "discovery" || view === "entry";
  const checked = new Set();
  host.innerHTML =
    view === "discovery"
      ? '<div class="pw-row" data-selection-bar hidden aria-live="polite"></div>'
      : collaborative
        ? '<div class="pw-row"><button data-bulk="claim">批量认领</button><button data-bulk="assign">批量分配／转交</button><button data-bulk="archive">归档</button></div>'
        : '<p class="pw-muted">选择商品后进入统一工作台处理业务。</p>';
  let ws;
  const matchesQuery = (r) =>
    [
      r.title,
      r.data?.item_name,
      r.erpItemCode,
      r.data?.item_code,
      r.rawUrl,
      r.rawShare,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(ws.state.query.toLowerCase());
  function matchesDiscovery(r) {
    const f = ws.state.filters;
    if (f.status && state(r) !== f.status) return false;
    if (f.channel && r.channelId !== f.channel) return false;
    if (f.discoverer && r.discoverer !== f.discoverer) return false;
    if (f.owner && r.owner !== f.owner) return false;
    if (f.date) {
      const dateKey = (d) =>
        new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(d);
      const parsed = new Date(
        String(r.createdAt).replace(/年|月/g, "/").replace("日", ""),
      );
      if (Number.isNaN(+parsed)) return false;
      const today = dateKey(new Date());
      const earliest =
        f.date === "today"
          ? today
          : dateKey(new Date(Date.now() - 6 * 86400000));
      if (dateKey(parsed) < earliest || dateKey(parsed) > today) return false;
    }
    return true;
  }
  function updateSelection() {
    const bar = host.querySelector("[data-selection-bar]");
    if (!bar) return;
    const chosen = items.filter((r) => checked.has(r.id));
    selectionActionBar(
      bar,
      chosen.length,
      discoveryBulkActions(chosen, role),
      (action) => {
        performDiscoveryAction(
          action,
          chosen.map((r) => r.id),
        );
      },
      () => {
        checked.clear();
        draw();
      },
    );
  }
  function draw() {
    if (!ws) return;
    let rows = items.filter(
      (r) =>
        [
          r.title,
          r.data?.item_name,
          r.erpItemCode,
          r.data?.item_code,
          r.rawUrl,
          r.rawShare,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(ws.state.query.toLowerCase()) &&
        (view === "discovery"
          ? matchesDiscovery(r)
          : !ws.state.filter || displayState(r) === ws.state.filter),
    );
    if (view === "discovery") {
      for (const id of checked)
        if (!rows.some((r) => r.id === id)) checked.delete(id);
      updateSelection();
      if (ws.state.sort === "oldest")
        rows.sort(
          (a, b) =>
            (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0),
        );
      if (ws.state.sort === "newest")
        rows.sort(
          (a, b) =>
            (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0),
        );
    }
    ws.setCount(rows.length);
    if (!rows.length) {
      ws.showEmpty(
        "暂无符合条件的商品",
        view === "discovery"
          ? "使用「＋ 添加来源」记录第一条商品机会。"
          : view === "entry"
            ? "直接添加选品，或从商品发现确认采购来源后加入。"
            : "当前权限范围与业务状态下暂无商品，可切换横向导航查看。",
      );
      return;
    }
    ws.hideState();
    rows = ws.paginateItems(rows).rows;
    ws.getViewHost("card").innerHTML = rows
      .map((r) =>
        view === "discovery"
          ? discoveryCard(r, checked)
          : `<article class="pw-card"><label class="pw-row"><input type="checkbox" data-select="${r.id}" ${checked.has(r.id) ? "checked" : ""}>${esc(channelName(r.channelId))}</label>${imageHtml(r)}<h3>${esc(r.data?.custom_商品长标题中文 || r.data?.item_name || r.title || r.rawUrl || "待整理商品")}</h3><p><span class="pw-status">${displayState(r)}</span></p><small>发现人 ${name(r.discoverer)} · ${esc(r.createdAt)}<br>负责人 ${name(r.owner)}</small>${view === "products" ? productFacts(r) : ""}<p><button data-open="${r.id}">${view === "entry" ? "继续录入" : "打开工作台"}</button>${collaborative && !r.owner ? `<button data-claim="${r.id}">认领并录入</button>` : ""}</p></article>`,
      )
      .join("");
    const t = ws.getTableNodes();
    t.head.innerHTML = `<tr><th>选择</th><th>商品</th><th>渠道</th><th>发现人</th><th>负责人</th><th>状态</th>${view === "products" ? "<th>生命周期与经营数据</th>" : ""}<th>操作</th></tr>`;
    t.body.innerHTML = rows
      .map((r) =>
        view === "discovery"
          ? discoveryRow(r, checked)
          : `<tr><td><input type="checkbox" data-select="${r.id}" ${checked.has(r.id) ? "checked" : ""}></td><td>${esc(r.data?.custom_商品长标题中文 || r.data?.item_name || r.title || r.rawUrl || "待整理")}</td><td>${channelName(r.channelId)}</td><td>${name(r.discoverer)}</td><td>${name(r.owner)}</td><td>${displayState(r)}</td>${view === "products" ? `<td>${productFacts(r)}</td>` : ""}<td><button data-open="${r.id}">${view === "entry" ? "继续录入" : "打开"}</button></td></tr>`,
      )
      .join("");
    host.querySelectorAll("[data-select]").forEach(
      (b) =>
        (b.onchange = () => {
          b.checked
            ? checked.add(b.dataset.select)
            : checked.delete(b.dataset.select);
          if (view === "discovery") {
            updateSelection();
            draw();
          }
        }),
    );
    if (view === "discovery") bindDiscoveryActions(host);
    host.querySelectorAll("[data-open]").forEach(
      (b) =>
        (b.onclick = () => {
          stage =
            currentView === "images" ? 2 : currentView === "listing" ? 3 : 0;
          sub = 0;
          go(currentView, b.dataset.open);
        }),
    );
    host.querySelectorAll("[data-claim]").forEach(
      (b) =>
        (b.onclick = () => {
          const r = records.find((r) => r.id === b.dataset.claim);
          r.owner = role;
          event(r, "认领");
          go("entry", r.id);
        }),
    );
  }
  ws = createUniversalWorkspace(host, {
    pageId: "discovery-v11-" + currentView,
    ...(view === "discovery"
      ? {
          toolbarMode: "compact",
          filters: [
            ...(scope === "pending"
              ? []
              : [
                  {
                    key: "status",
                    label: "状态",
                    options: [
                      "查找中",
                      "待确认采购来源",
                      "采购来源已确认",
                      "未找到",
                      "已入池",
                      ...(scope === "all" ? ["待认领"] : []),
                    ],
                  },
                ]),
            {
              key: "channel",
              label: "渠道",
              options: channels.map((c) => ({ value: c.id, label: c.name })),
            },
            {
              key: "discoverer",
              label: "发现人",
              options: ["employee-a", "employee-b", "manager"].map((value) => ({
                value,
                label: name(value),
              })),
            },
            ...(scope === "all" && role === "manager"
              ? [
                  {
                    key: "owner",
                    label: "负责人",
                    options: ["employee-a", "employee-b", "manager"].map(
                      (value) => ({ value, label: name(value) }),
                    ),
                  },
                ]
              : []),
            {
              key: "date",
              label: "发现日期",
              options: [
                { value: "today", label: "今天" },
                { value: "week", label: "近7天" },
              ],
            },
          ],
          sortOptions: [
            { value: "default", label: "默认排序" },
            { value: "newest", label: "发现时间从新到旧" },
            { value: "oldest", label: "发现时间从旧到新" },
          ],
        }
      : {}),
    title: "商品工作列表",
    description: "发现、采购来源、选品与后续阶段保持关联。",
    views: ["card", "list"],
    pageSize: 12,
    pagination: true,
    allowImport: view === "entry",
    allowExport: ["entry", "products", "discovery"].includes(view),
    onImportRequest: () => openImport("entry"),
    onExportRequest: () =>
      exportList(
        items.filter(
          (r) =>
            matchesQuery(r) &&
            (!checked.size || checked.has(r.id)) &&
            (view === "discovery"
              ? matchesDiscovery(r)
              : !ws.state.filter || displayState(r) === ws.state.filter),
        ),
      ),
    filterOptions: (view === "discovery"
      ? ["待认领", "查找中", "已找到", "未找到", "已入池"]
      : listFilters(view)
    ).map((value) => ({ value, label: value })),
    onStateChange: draw,
  });
  draw();
  host.querySelectorAll("[data-bulk]").forEach(
    (b) =>
      (b.onclick = () => {
        if (!checked.size) return message("请先选择商品");
        const action = b.dataset.bulk;
        if (action === "assign" && role !== "manager")
          return message("批量分配仅演示管理者可操作");
        let owner = role;
        if (action === "assign") {
          owner = prompt("输入 employee-a 或 employee-b", "employee-b");
          if (!["employee-a", "employee-b"].includes(owner)) return;
        }
        for (const id of checked) {
          const r = records.find((r) => r.id === id);
          if (!canEdit(r)) continue;
          if (action === "claim" && !r.owner) {
            r.owner = role;
            event(r, "认领");
          }
          if (action === "assign") {
            r.owner = owner;
            event(r, "分配／转交");
          }
          if (action === "archive") {
            r.archived = true;
            event(r, "归档");
          }
        }
        render();
      }),
  );
}
function renderProduct(r) {
  if (stage === 1) {
    root.insertAdjacentHTML("beforeend", `<div class="pw-row"><button data-back>← 返回列表</button><strong>隔离Mock：所有参数、计算、保存及ERP提交均为模拟</strong><a href="/preview/workspace-v11/mature-before.html" target="_blank">改造前同组件对照</a></div><nav class="pw-stages" aria-label="商品业务阶段">${stages.map((label,i)=>`<button data-stage="${i}" ${i===1?'aria-current="step"':""}>${i+1}. ${label}</button>`).join("")}</nav><div data-mature-host></div>`);
    root.querySelectorAll("[data-stage]").forEach(b=>b.onclick=()=>{if(!allowLeave())return;stage=Number(b.dataset.stage);sub=0;render();});
    mountMature(root.querySelector("[data-mature-host]"),r,{tab:sub,readOnly:!canEdit(r),identity:{id:role,name:name(role)},ownerName:name(r.owner),selectorName:name(r.discoverer),onReady:controller=>{const nav=root.querySelector(".pw-stages");controller.content.querySelector(".sw-workspace-tabs").before(nav);}}).catch(message);
    return;
  }
  const discovery = currentView === "discovery" && stage === 0;
  root.insertAdjacentHTML(
    "beforeend",
    `<div class="pw-row"><button data-back>← 返回列表</button><span class="pw-status">${state(r)}</span></div><div class="pw-card pw-identity"><button class="pw-cover-button" data-cover aria-label="预览商品图片">${imageHtml(r, "pw-cover")}</button>${businessWorkspaceHeader({ title: r.data?.custom_商品长标题中文 || r.data?.item_name || r.title || "待整理商品", identity: discovery ? `<p>来源：${channelName(r.channelId)} · 发现人：${name(r.discoverer)} · 负责人：${name(r.owner)}</p>` : `<p>货号：${esc(r.erpItemCode || r.data?.item_code || "未建档")}　选品：${esc(r.selectionId || r.id)}　SKU：${r.skus?.length || 0}</p><small>原始选品人 ${name(r.discoverer)}　负责人 ${name(r.owner)}　ERP：${esc(r.workspaceSummary?.erpStatus === "failed" ? "模拟建档失败" : "未接通／待核验")}</small>`, status: "", connection: discovery ? "" : "未连接ERP", actions: "", more: "", tabs: "" })}</div><div class="pw-row"><button data-edit-image>添加／更换图片</button><button data-image-url>图片网址</button><button data-save-image ${!r.images?.length ? "disabled" : ""}>保存图片</button><button data-delete-image ${!r.images?.length && !r.imageUrl ? "disabled" : ""}>删除识别图</button><small>识别图与正式成品分开管理</small></div><nav class="pw-stages" aria-label="商品业务阶段">${stages.map((s, i) => `${i ? '<span aria-hidden="true">→</span>' : ""}<button data-stage="${i}" ${stage === i ? 'aria-current="step"' : ""}>${i + 1}. ${s}</button>`).join("")}</nav>${navTabs(stageTabs[stage], sub, "data-sub")}<div data-stage-body></div>`,
  );
  const body = root.querySelector("[data-stage-body]");
  if (stage === 0) {
    if (sub === 0)
      body.innerHTML = sourcePanel(r) + (discovery ? candidatePanel(r) : "");
    if (sub === 1) body.innerHTML = sourcePanel(r) + candidatePanel(r);
    if (sub === 2) body.innerHTML = history(r);
  }
  if (stage === 2) body.innerHTML = imageStage(r);
  if (stage === 3) body.innerHTML = listingStage(r);
  root.querySelectorAll("[data-stage]").forEach(
    (b) =>
      (b.onclick = () => {
        stage = +b.dataset.stage;
        sub = 0;
        render();
      }),
  );
  root.querySelectorAll("[data-sub]").forEach(
    (b) =>
      (b.onclick = () => {
        sub = +b.dataset.sub;
        render();
      }),
  );
  root.querySelectorAll("[data-note]").forEach(
    (el) =>
      (el.oninput = () => {
        r.notes ??= {};
        r.notes[el.dataset.note] = el.value;
        save();
      }),
  );
  root.querySelector("[data-cover]").onclick = () => previewImage(r);
  root.querySelector("[data-edit-image]").onclick = () =>
    pickImages(async (files) => {
      r.images = await readImages(files);
      event(r, "修改演示识别图");
      render();
    });
  root.querySelector("[data-image-url]").onclick = () => {
    const url = prompt("商品图片网址", r.imageUrl || "");
    if (url === null) return;
    if (!safeUrl(url)) return message("请输入有效HTTP(S)图片地址");
    r.imageUrl = url;
    r.images = [];
    event(r, "保存演示图片网址");
    render();
  };
  root.querySelector("[data-delete-image]").onclick = () => {
    r.images = [];
    r.imageUrl = "";
    event(r, "删除演示识别图引用");
    render();
  };
  root.querySelector("[data-save-image]").onclick = () => {
    const a = document.createElement("a");
    a.href = r.images[0].data;
    a.download = r.images[0].name;
    a.click();
  };
  if (discovery) {
    const controls = document.createElement("div");
    controls.className = "pw-row pw-detail-next";
    // Candidate confirmation remains an explicit choice in the sourcing workspace.
    const next = discoveryActions(r, role).filter((a) =>
      ["claim", "selection"].includes(a.id),
    );
    controls.innerHTML = objectActionControls(r.id, next);
    body.prepend(controls);
    bindDiscoveryActions(controls);
  }
  bindCandidates(r);
  bindImageStage(r);
  const split = document.createElement("div");
  split.className = "sw-split pw-context-split";
  const context = document.createElement("aside");
  context.className = "pw-card pw-context-aside";
  context.innerHTML = document.querySelector("#aside-host").innerHTML;
  body.before(split);
  split.append(body, context);
  if (!canEdit(r)) {
    root
      .querySelectorAll(
        "[data-edit-image],[data-image-url],[data-delete-image]",
      )
      .forEach((el) => (el.disabled = true));
    body
      .querySelectorAll("input,textarea,select,button")
      .forEach((el) => (el.disabled = true));
    message("当前演示角色没有此对象编辑权限");
  }
}
function sourcePanel(r) {
  return `<details open class="pw-card"><summary>原始商品资料</summary><p>${link(r.rawUrl)}</p><p>来源渠道：${channelName(r.channelId)}　发现人：${name(r.discoverer)}　导入人：${name(r.importer)}</p><p>发现时间：${esc(r.createdAt)}</p><label>原始分享内容<textarea readonly>${esc(r.rawShare)}</textarea></label><label>选品想法<textarea data-note="idea">${esc(r.notes?.idea || r.note || "")}</textarea></label></details>`;
}
function candidatePanel(r) {
  return `<details open class="pw-card"><summary>查找工具</summary><p>${link("https://www.1688.com/", "1688找同款")}　${link("https://www.taobao.com/", "淘宝")}　${link("https://www.google.com/", "外部搜索")}</p><p>员工手动查找；已有明确采购来源时可直接添加并确认。</p></details><details open class="pw-card"><summary>候选采购来源</summary><div class="pw-table-wrap"><table><thead><tr><th>商品／链接</th><th>供应商</th><th>参考价格</th><th>起订量</th><th>同款判断</th><th>操作</th></tr></thead><tbody>${r.candidates.map((c, i) => `<tr><td>${esc(c.title || "待补充")}<br>${link(c.url, "采购链接")}</td><td>${esc(c.supplier)}</td><td>${esc(c.price || "未提供")}</td><td>${esc(c.moq || "未提供")}</td><td>${esc(c.match)}</td><td><button data-adopt="${i}" ${c.match === "非同款" ? "disabled" : ""}>${r.confirmedCandidate === c.id ? "已采用" : "采用并确认"}</button><button data-edit-candidate="${i}">编辑</button><button data-remove-candidate="${i}">移除</button></td></tr>`).join("") || '<tr><td colspan="6">暂无候选采购来源</td></tr>'}</tbody></table></div><p><button data-new-candidate class="${!r.sourceConfirmed ? "pw-primary" : ""}">＋ 添加候选采购来源</button><button data-not-found>标记未找到</button></p></details><div class="pw-row"><button data-to-pool class="${r.sourceConfirmed && !r.selectionId ? "pw-primary" : ""}" ${!r.sourceConfirmed || r.selectionId ? "disabled" : ""}>${r.selectionId ? "已加入演示选品池" : "加入选品池（演示）"}</button><span>${r.sourceConfirmed ? "采购来源已确认" : "需先确认有效采购来源"}</span></div>${history(r)}`;
}
function history(r) {
  return `<details open class="pw-card"><summary>工作记录</summary>${r.events.map((e) => `<p>${esc(e.at)} · ${name(e.actor)} · ${esc(e.action)}</p>`).join("") || "<p>暂无工作记录</p>"}<small>演示操作记录不计入真实员工贡献。</small></details>`;
}
function bindCandidates(r) {
  root.querySelector("[data-new-candidate]")?.addEventListener("click", () => {
    if (canEdit(r)) candidateDialog(r);
  });
  root
    .querySelectorAll("[data-edit-candidate]")
    .forEach(
      (b) => (b.onclick = () => candidateDialog(r, +b.dataset.editCandidate)),
    );
  root.querySelectorAll("[data-adopt]").forEach(
    (b) =>
      (b.onclick = () => {
        if (!canEdit(r) || r.selectionId) return;
        const c = r.candidates[+b.dataset.adopt];
        if (!c || c.match === "非同款" || !safeUrl(c.url)) return;
        r.confirmedCandidate = c.id;
        r.sourceConfirmed = true;
        r.purchaseUrl = c.url;
        r.data ??= {};
        r.data.sourceUrl = c.url;
        event(r, "确认采购来源");
        render();
      }),
  );
  root.querySelectorAll("[data-remove-candidate]").forEach(
    (b) =>
      (b.onclick = () => {
        const c = r.candidates[+b.dataset.removeCandidate];
        if (r.selectionId && c.id === r.confirmedCandidate)
          return message("已入池采用来源需后续正式变更流程，不能直接移除");
        if (c.id === r.confirmedCandidate) {
          r.sourceConfirmed = false;
          r.confirmedCandidate = null;
          r.purchaseUrl = "";
        }
        r.candidates.splice(+b.dataset.removeCandidate, 1);
        event(r, "移除候选");
        render();
      }),
  );
  root.querySelector("[data-not-found]")?.addEventListener("click", () => {
    r.sourcing = "not-found";
    event(r, "记录未找到");
    render();
  });
  root.querySelector("[data-to-pool]")?.addEventListener("click", () => {
    if (!joinSelectionPool(r)) return;
    stage = 1;
    sub = 0;
    go("entry", r.id);
  });
}
function modal(title) {
  const d = document.createElement("dialog");
  d.className = "pw pw-dialog";
  d.innerHTML = `<header><h2>${esc(title)}</h2><button data-close aria-label="关闭">×</button></header><div data-dialog-body></div>`;
  document.body.append(d);
  d.querySelector("[data-close]").onclick = () => d.close();
  d.addEventListener("click", (e) => {
    if (e.target === d) {
      const b = d.getBoundingClientRect();
      if (
        e.clientX < b.left ||
        e.clientX > b.right ||
        e.clientY < b.top ||
        e.clientY > b.bottom
      )
        d.close();
    }
  });
  d.addEventListener("close", () => d.remove());
  d.showModal();
  return d;
}
function candidateDialog(r, index) {
  if (
    index !== undefined &&
    r.selectionId &&
    r.candidates[index]?.id === r.confirmedCandidate
  )
    return message("已入池采用来源需后续正式变更流程");
  const c = r.candidates[index] || {
    url: r.purchaseUrl || "",
    title: "",
    supplier: "",
    price: "",
    moq: "",
    match: "完全同款",
    note: "",
  };
  const d = modal("候选采购来源");
  d.querySelector("[data-dialog-body]").innerHTML = `<form class="pw-grid">${[
    ["url", "采购商品链接"],
    ["title", "商品名称"],
    ["supplier", "供应商"],
    ["price", "参考采购价格（含币种）"],
    ["moq", "起订量"],
    ["note", "备注"],
  ]
    .map(
      ([k, n]) =>
        `<label>${n}<input name="${k}" value="${esc(c[k])}" ${k === "url" ? 'required type="url"' : ""}></label>`,
    )
    .join(
      "",
    )}<label>同款判断<select name="match">${["完全同款", "相似款", "非同款"].map((n) => `<option ${c.match === n ? "selected" : ""}>${n}</option>`).join("")}</select></label><button class="pw-primary" type="submit">保存候选</button></form>`;
  d.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    if (!safeUrl(v.url)) return;
    if (index !== undefined && r.confirmedCandidate === c.id) {
      r.sourceConfirmed = false;
      r.confirmedCandidate = null;
    }
    const next = {
      ...v,
      id: c.id || crypto.randomUUID(),
      actor: c.actor || role,
      at: c.at || stamp(),
      modifiedBy: role,
      modifiedAt: stamp(),
    };
    index === undefined
      ? r.candidates.push(next)
      : (r.candidates[index] = next);
    event(r, "保存候选采购来源");
    d.close();
    render();
  };
}
function imageStage(r) {
  if (sub === 0)
    return `<section class="pw-card"><h2>手动做图</h2><p>使用外部工具制作，再保存到正式商品目录。没有模板也可以完成工作。</p><div class="pw-row">${[
      ["GPT", "https://chatgpt.com/"],
      ["Gemini", "https://gemini.google.com/"],
      ["Canva", "https://www.canva.com/"],
      ["Photoroom", "https://www.photoroom.com/"],
    ]
      .map(([n, u]) => link(u, n))
      .join(
        "　",
      )}</div></section><div class="pw-grid"><section class="pw-card"><h3>商品原始资料</h3>${link(r.purchaseUrl, "采购来源")}<p>采购原图 / SKU参考图 / 样品实拍图：待正式资料服务读取</p></section><section class="pw-card"><h3>正式成品保存位置</h3><p>未取得受控目录绑定，待Connector核验。</p><button disabled>扫描正式成品</button></section></div><section class="pw-card"><h3>图片制作模板</h3><p>无模板也可继续。模板链接由员工自行添加。</p><button data-template>＋ 添加外部模板链接</button>${(r.templates || []).map((t) => `<p>${link(t.url, t.title)} · ${name(t.actor)} · ${esc(t.at)}</p>`).join("")}</section>${history(r)}`;
  if (sub === 1)
    return '<section class="pw-card"><h2>自动做图</h2><p>复用ERP自动美工。当前未连接ERP执行能力，未获得付费授权。</p><button disabled>启动ERP自动做图</button></section>';
  return `<section class="pw-card"><h2>成品图片</h2><p>手动、ERP自动与外部成品共用正式索引。Connector未连接，扫描与正式确认不可执行。</p><div class="pw-row"><button disabled>扫描正式目录</button><button disabled>确认正式成品</button><button data-local-art>选择本机图片查看布局</button></div><div class="pw-gallery">${(r.previewArt || []).map((a, i) => `<div><button data-art="${i}"><img src="${a.data}" alt="${esc(a.name)}"></button><label>类型<select data-art-kind="${i}">${["待分类", "主图", "白底图", "SKU图", "模特图", "详情图", "营销图"].map((k) => `<option ${a.kind === k ? "selected" : ""}>${k}</option>`).join("")}</select></label><small>本机预览，未扫描／未确认</small></div>`).join("")}</div></section>`;
}
function bindImageStage(r) {
  root.querySelector("[data-template]")?.addEventListener("click", () => {
    const url = prompt("外部模板网址（GPT Project、Skill或其他工具）");
    if (!safeUrl(url)) return;
    r.templates ??= [];
    r.templates.push({ url, title: "外部制作模板", actor: role, at: stamp() });
    event(r, "添加演示模板引用");
    render();
  });
  root.querySelector("[data-local-art]")?.addEventListener("click", () =>
    pickImages(async (files) => {
      r.previewArt = await readImages(files);
      save();
      render();
    }),
  );
  root.querySelectorAll("[data-art-kind]").forEach(
    (s) =>
      (s.onchange = () => {
        r.previewArt[+s.dataset.artKind].kind = s.value;
        save();
      }),
  );
  root
    .querySelectorAll("[data-art]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          previewImage({ ...r, images: r.previewArt }, +b.dataset.art)),
    );
}
function listingStage(r) {
  if (sub === 0)
    return `<section class="pw-card"><h2>上架设置</h2><div class="pw-grid"><label>目标平台<select><option>楽天（优先）</option><option>其他平台（后续）</option></select></label><label>目标店铺<select disabled><option>待正式店铺配置</option></select></label></div><p>继承同一商品资料、SKU及已确认成品；准备与发布授权分开。</p></section>`;
  if (sub === 1)
    return `<section class="pw-card"><h2>商品文案</h2><label>文案草稿<textarea data-note="listing-copy">${esc(r.notes?.["listing-copy"] || "")}</textarea></label><small>仅演示草稿，不写入平台。</small></section>`;
  if (sub === 2)
    return '<section class="pw-card"><h2>上架检查</h2><p>商品资料：待核验</p><p>SKU与图片：待核验</p><p>平台规则及店铺权限：待核验</p><p>人工发布授权：未授权</p><button disabled>发布商品</button></section>';
  return '<section class="pw-card"><h2>上架记录</h2><p>暂无真实平台发布记录。</p><small>后续按平台及店铺分别管理。</small></section>';
}
async function readImages(files) {
  const list = [];
  for (const file of files) {
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 3 * 1024 * 1024
    ) {
      message("Preview仅支持3MB以内PNG/JPEG/WebP");
      continue;
    }
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    list.push({ name: file.name, data });
  }
  return list;
}
function pickImages(fn) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png,image/jpeg,image/webp";
  input.multiple = true;
  input.onchange = () => fn([...input.files]);
  input.click();
}
function previewImage(r, start = 0) {
  if (!r.images?.length)
    return message("暂无本机可预览图片；远程网址请先验证资源可用性");
  images.lightbox(
    { itemCode: r.selectionId || r.id },
    start,
    r.images.map((a, i) => ({ ...a, id: String(i), filename: a.name })),
  );
}
function bindCommon() {
  root.querySelector("[data-mature-demo]")?.addEventListener("click",()=>{let r=records.find(x=>x.id===matureDemo.id);if(!r){r=Object.assign(newRecord({}),structuredClone(matureDemo),{owner:role,discoverer:role,sourceConfirmed:true});records.push(r);}go("entry",r.id);});
  if (root.querySelector("[data-role]")) root.querySelector("[data-role]").onchange = (e) => {
    if (!allowLeave()) { e.target.value=role; return; }
    role = e.target.value;
    selectedId = "";
    go("discovery");
    render();
  };
  root
    .querySelectorAll("[data-add]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          openImport(currentView === "entry" ? "entry" : "discovery")),
    );
  root.querySelectorAll("[data-back]").forEach(
    (b) =>
      (b.onclick = () => {
        selectedId = "";
        go(currentView);
      }),
  );
  root.querySelector("[data-new-selection]")?.addEventListener("click", () => {
    const r = newRecord({ title: "", rawShare: "", images: [] });
    r.selectionId = "PREVIEW-SEL-" + r.id.slice(-8);
    r.discoverer = role;
    r.owner = role;
    records.push(r);
    stage = 1;
    sub = 0;
    go("entry", r.id);
  });
}
function exportList(items) {
  const quote = (v) =>
    '"' +
    String(v ?? "")
      .replaceAll('"', '""')
      .replace(/^[=+@-]/, "'$&") +
    '"';
  const lines = [
    [
      "商品货号",
      "商品名称",
      "选品编号",
      "负责人",
      "来源渠道",
      "选品进度",
      "资料进度",
      "图片进度",
      "上架进度",
    ],
    ...items.map((r) => [
      r.erpItemCode || r.data?.item_code,
      r.data?.custom_商品长标题中文 || r.data?.item_name || r.title,
      r.selectionId,
      name(r.owner),
      channelName(r.channelId),
      selectionStatus(r),
      entryStatus(r),
      listStatus("images", { ...r, archived: false }),
      listStatus("listing", { ...r, archived: false }),
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(
      ["\uFEFF" + lines.map((row) => row.map(quote).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "aione-preview-products.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function newRecord(row) {
  return {
    ...row,
    id: "DISC-" + crypto.randomUUID(),
    createdAt: stamp(),
    discoverer: draft.discoverer || null,
    importer: role,
    owner: null,
    sourceConfirmed: false,
    candidates: [],
    events: [{ action: "导入演示商品发现", actor: role, at: stamp() }],
    data: { sourceUrl: "", custom_商品长标题中文: row.title || "" },
    notes: {},
    selectionId: null,
  };
}
function openImport(target = "discovery") {
  if(target==="discovery"){message("商品发现请使用已连接服务的＋ 添加入口；旧演示图片导入已废止。");return;}
  const dialog = modal(
    target === "entry" ? "批量添加选品（演示）" : "添加来源",
  );
  const content = dialog.querySelector("[data-dialog-body]");
  let controller;
  function show() {
    controller?.abort();
    controller = new AbortController();
    content.innerHTML = `${navTabs(target === "entry" ? ["批量粘贴", "图片上传", "表格导入"] : ["链接／分享文字", "图片上传", "Excel／CSV导入"], draft.tab, "data-import-tab")}<div data-intake-content></div><div class="pw-row"><label>商品发现人<select data-discoverer><option value="">未知／待确认</option>${["employee-a", "employee-b", "manager"].map((id) => `<option value="${id}" ${draft.discoverer === id ? "selected" : ""}>${name(id)}</option>`).join("")}</select></label><span>导入人：${name(role)}</span><button class="pw-primary" data-parse>识别并预览</button></div><p data-import-message role="status"></p><div data-preview-rows></div>`;
    content.querySelectorAll("[data-import-tab]").forEach(
      (b) =>
        (b.onclick = () => {
          draft.tab = +b.dataset.importTab;
          save();
          show();
        }),
    );
    content.querySelector("[data-discoverer]").onchange = (e) => {
      draft.discoverer = e.target.value;
      save();
    };
    const area = content.querySelector("[data-intake-content]");
    if (draft.tab === 0) {
      area.innerHTML = `<label>商品链接或完整分享文字<textarea data-share rows="7" placeholder="直接粘贴Instagram链接、多条1688分享文字或混合平台内容">${esc(draft.text)}</textarea></label><p class="pw-muted">保留原文；短链接不能解析也可保存。仅口令会标记待人工处理。</p>`;
      area.querySelector("[data-share]").oninput = (e) => {
        draft.text = e.target.value;
        save();
      };
    }
    if (draft.tab === 1) {
      area.innerHTML = `<div class="pw-drop" tabindex="0" data-drop><button data-files>选择图片／手机相册</button><p>支持拖拽与剪贴板粘贴。多图归组由你决定。</p><input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden><div class="pw-gallery">${draft.images.map((a) => `<img src="${a.data}" alt="${esc(a.name)}">`).join("")}</div></div><label>处理方式<select data-mode><option value="together" ${draft.mode === "together" ? "selected" : ""}>多张图片属于同一商品</option><option value="separate" ${draft.mode === "separate" ? "selected" : ""}>每张图片分别创建商品</option></select></label><button data-clear-images>清空待导入图片</button>`;
      const input = area.querySelector("input");
      area.querySelector("[data-files]").onclick = () => input.click();
      bindFileIntake({
        zone: area.querySelector("[data-drop]"),
        input,
        signal: controller.signal,
        onFiles: async (files) => {
          draft.images.push(...(await readImages(files)));
          save();
          show();
        },
      });
      area.querySelector("[data-mode]").onchange = (e) => {
        draft.mode = e.target.value;
        save();
      };
      area.querySelector("[data-clear-images]").onclick = () => {
        draft.images = [];
        save();
        show();
      };
    }
    if (draft.tab === 2) {
      area.innerHTML = `<div class="pw-drop"><input type="file" accept=".xlsx,.csv" data-workbook><p>${esc(draft.file?.name || "支持单列商品链接、标准xlsx及CSV")}</p><a href="/__design/template.xlsx" download>下载标准Excel模板</a></div><label>CSV编码<select data-encoding><option value="utf8" ${draft.encoding === "utf8" ? "selected" : ""}>UTF-8（默认）</option><option value="cp932" ${draft.encoding === "cp932" ? "selected" : ""}>CP932 / Shift-JIS</option></select></label><details><summary>字段映射（填写文件列名）</summary><div class="pw-grid">${Object.entries(
        {
          url: "商品来源链接",
          rawShare: "原始分享内容",
          title: "商品名称",
          channel: "来源渠道",
          image: "图片URL",
          purchaseUrl: "采购链接",
          price: "参考采购价格",
          note: "选品想法",
        },
      )
        .map(
          ([k, n]) =>
            `<label>${n}<input data-map="${k}" value="${esc(draft.mapping[k] || "")}" placeholder="自动识别"></label>`,
        )
        .join("")}</div></details>`;
      area.querySelector("[data-workbook]").onchange = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        if (f.size > 8 * 1024 * 1024) return tell("表格超过8MB");
        const buffer = await f.arrayBuffer();
        let s = "";
        for (const b of new Uint8Array(buffer)) s += String.fromCharCode(b);
        draft.file = { name: f.name, base64: btoa(s) };
        save();
        show();
      };
      area.querySelector("[data-encoding]").onchange = (e) => {
        draft.encoding = e.target.value;
        save();
      };
      area.querySelectorAll("[data-map]").forEach(
        (el) =>
          (el.oninput = () => {
            draft.mapping[el.dataset.map] = el.value;
            save();
          }),
      );
    }
    content.querySelector("[data-parse]").onclick = parse;
    drawRows();
  }
  function tell(s) {
    content.querySelector("[data-import-message]").textContent = s;
  }
  async function parse() {
    try {
      const results = [];
      if (draft.text.trim()) {
        const r = await fetch("/__design/parse", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: draft.text }),
        });
        const j = await r.json();
        if (!r.ok) throw Error(j.error);
        results.push(...j.rows);
      }
      if (draft.file) {
        const r = await fetch("/__design/parse", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            file: draft.file,
            encoding: draft.encoding,
            mapping: draft.mapping,
          }),
        });
        const j = await r.json();
        if (!r.ok) throw Error(j.error);
        results.push(...j.rows);
      }
      if (draft.images.length) {
        if (draft.mode === "together" && results.length === 1)
          results[0].images.push(...draft.images);
        else if (draft.mode === "together")
          results.push({
            title: "",
            rawUrl: "",
            rawShare: "",
            images: [...draft.images],
          });
        else
          for (const image of draft.images)
            results.push({
              title: "",
              rawUrl: "",
              rawShare: "",
              images: [image],
            });
      }
      draft.rows = results.map((row) => ({
        ...row,
        channelId: row.channelId || draft.channelId || "",
        include: !row.error,
      }));
      save();
      drawRows();
      tell(
        `识别 ${draft.rows.length} 条。可修改、排除或将图片合并到指定商品。`,
      );
    } catch (e) {
      tell(e.message);
    }
  }
  function duplicate(row, index) {
    return Boolean(
      row.identity &&
        (records.some((r) => r.identity === row.identity) ||
          draft.rows
            .slice(0, index)
            .some((r) => r.identity === row.identity && r.include)),
    );
  }
  function drawRows() {
    const host = content.querySelector("[data-preview-rows]");
    if (!draft.rows.length) {
      host.innerHTML = "";
      return;
    }
    host.innerHTML = `<h3>导入预览</h3><p>总计 ${draft.rows.length} · 有效 ${draft.rows.filter((r, i) => !r.error && !duplicate(r, i)).length} · 确定重复 ${draft.rows.filter(duplicate).length} · 异常 ${draft.rows.filter((r) => r.error).length} · 待核验 ${draft.rows.filter((r) => r.warning).length}</p><div class="pw-table-wrap"><table><thead><tr><th>导入</th><th>商品名称／来源</th><th>渠道</th><th>图片</th><th>识别结果</th><th>关联图片</th></tr></thead><tbody>${draft.rows.map((r, i) => `<tr><td><input type="checkbox" data-include="${i}" ${r.include && !duplicate(r, i) ? "checked" : ""} ${r.error || duplicate(r, i) ? "disabled" : ""}></td><td><input aria-label="商品${i + 1}名称" data-row-title="${i}" value="${esc(r.title)}"><input aria-label="商品${i + 1}来源链接" data-row-url="${i}" value="${esc(r.rawUrl)}" placeholder="来源链接（可选）"><small>${esc(r.rawShare || "原始内容已保留")}</small></td><td><select data-row-channel="${i}"><option value="">待识别</option>${channels.map((c) => `<option value="${c.id}" ${r.channelId === c.id ? "selected" : ""}>${c.name}</option>`).join("")}</select></td><td>${r.images?.length || 0} 张</td><td>${duplicate(r, i) ? "确定重复：排除" : esc(r.error || r.warning || (r.rawUrl && !r.identity ? "待人工判断" : "有效"))}</td><td>${r.images?.length ? `<select data-merge-row="${i}"><option value="">保留当前归组</option>${draft.rows.map((_, j) => (j !== i ? `<option value="${j}">合并图片到第${j + 1}条</option>` : "")).join("")}</select>` : ""}</td></tr>`).join("")}</tbody></table></div><p><button data-commit class="pw-primary">确认导入到演示${target === "entry" ? "选品池" : "发现列表"}</button> <small>正式导入服务和数据库幂等将在Phase 1实施。</small></p>`;
    host.querySelectorAll("[data-include]").forEach(
      (el) =>
        (el.onchange = () => {
          draft.rows[+el.dataset.include].include = el.checked;
          save();
        }),
    );
    host.querySelectorAll("[data-row-title]").forEach(
      (el) =>
        (el.oninput = () => {
          draft.rows[+el.dataset.rowTitle].title = el.value;
          save();
        }),
    );
    host.querySelectorAll("[data-row-channel]").forEach(
      (el) =>
        (el.onchange = () => {
          draft.rows[+el.dataset.rowChannel].channelId = el.value;
          save();
        }),
    );
    host.querySelectorAll("[data-merge-row]").forEach(
      (el) =>
        (el.onchange = () => {
          if (el.value === "") return;
          const r = draft.rows[+el.dataset.mergeRow];
          draft.rows[+el.value].images.push(...r.images);
          r.images = [];
          if (!r.rawUrl && !r.rawShare) r.include = false;
          save();
          drawRows();
        }),
    );
    host.querySelectorAll("[data-row-url]").forEach(
      (el) =>
        (el.onchange = async () => {
          const row = draft.rows[+el.dataset.rowUrl];
          row.rawUrl = el.value.trim();
          if (row.rawUrl) {
            const response = await fetch("/__design/parse", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ text: row.rawUrl }),
            });
            const parsed = await response.json();
            const found = parsed.rows?.[0];
            row.identity = found?.identity;
            row.normalizedUrl = found?.normalizedUrl;
            row.channelId = identifyChannel(row.rawUrl);
            row.error = safeUrl(row.rawUrl) ? "" : "无效来源链接";
            row.warning = found?.warning || "";
          } else {
            row.identity = null;
            row.error =
              row.rawShare || row.images?.length ? "" : "缺少有效来源";
          }
          row.include = !row.error;
          save();
          drawRows();
        }),
    );
    host.querySelector("[data-commit]").onclick = () => {
      let n = 0;
      draft.rows.forEach((row, i) => {
        if (!row.include || row.error || duplicate(row, i)) return;
        const signature = JSON.stringify([
          row.rawUrl,
          row.rawShare,
          row.images,
          row.title,
        ]);
        if (records.some((r) => r.importSignature === signature)) return;
        const added = { ...newRecord(row), importSignature: signature };
        if (target === "entry") {
          added.selectionId = "PREVIEW-SEL-" + added.id.slice(-8);
          added.owner = role;
          added.events[0].action = "直接添加演示选品";
        }
        records.push(added);
        n++;
      });
      draft = {
        text: "",
        images: [],
        rows: [],
        file: null,
        mode: "together",
        tab: 0,
        encoding: "utf8",
        discoverer: "",
        mapping: {},
      };
      scope = "pending";
      selectedId = "";
      currentView = target;
      if (target === "entry") listScope = "pool";
      save();
      dialog.close();
      go(target, "", target === "entry" ? "pool" : "pending");
      render();
      message(
        `已保存 ${n} 条演示${target === "entry" ? "选品" : "发现"}记录。未写入正式系统。`,
      );
    };
  }
  dialog.addEventListener("close", () => controller?.abort());
  show();
}
route();
