import { resolveLocalEnvironment } from './shell/local-environment.js';
import { setCurrentBusinessSpace } from "./shell/platform-context.js";
import { BUSINESS_SPACES } from "./config/business-navigation.js";
/* ========================================
   MIWA System JS Entry｜AIONE全局外壳与内部路由
   外壳只负责统一入口和页面装载；现有业务代码由各工作台模块独立初始化。
======================================== */

import { systemConfig } from "./config/system-config.js";
import { ROUTE_REGISTRY, getRouteDefinition, getRouteId } from "./config/route-registry.js";
import { loadComponents } from "./core/component-loader.js";
import { initHeader } from "./shell/header.js";
import { initPrimaryNavigation } from "./shell/primary-navigation.js?v=20261011-product-center-v7";
import { initPlatformContext } from "./shell/platform-context.js";
import { initAside } from "./shell/aside.js";
import { initMiwaAILayer } from "./shell/miwa-ai-layer.js?v=20260826-v1.9.30.2-work-attention";
import { initFooter } from "./shell/footer.js";
import { initSystemSettings } from "./shell/system-settings.js";
import { initSelectionWorkbench } from "./pages/selection-workbench.js?v=20260829-selection-v3";
import { initSelectionOverview } from "./pages/selection-overview.js?v=20260829-selection-route-scroll-v4-3";
import { initSelectionSecondaryPage } from "./pages/selection-secondary-pages.js?v=20260829-selection-root-overview-v4-1";
import { initSamplingQueue, initSamplingTasks, initSamplingWorkbench } from "./pages/sampling-workbench.js";
import { completeTaskForBusinessObject } from "./data/collaboration-store.js";
import { initMiwaCalendar } from "./pages/miwa-calendar.js";
import { initMiwaWorkHome } from "./pages/miwa-work-home.js?v=20260828-v1.9.39-work-home-real-use-baseline";
import { aioneApi } from './services/aione-api-client.js';
import { initBusinessPage } from "./pages/business-page-template.js";
import { initContentPage } from "./pages/content-page-template.js";
import { initMiwaCompanyHome } from "./pages/miwa-company-home-book.js?v=20260827-v1.9.31.5-digital-publication";
import { initMiwaBusinessHome } from "./pages/miwa-business-home-book.js?v=20260827-v1.9.31.5-digital-publication";
import { initProductHomeCurrent } from "./pages/product-home-current.js";
import { initNotificationsPage } from "./pages/notifications.js";
import { initNotificationDetailPage } from "./pages/notification-detail.js";
import { syncNotificationHeader } from "./data/notification-store.js";
import { initWorkAttentionSync } from "./services/work-attention-service.js?v=20260826-v1.9.30.2-work-attention";
import { resolvePreviewIdentity, getPreviewHeaderConfig, getPreviewPermissionContext } from "./auth/preview-auth.js";
import { recordPreviewActivity, getPreviewActivityRecords, getPreviewActivitySummary } from "./auth/preview-activity.js";

const SELECTION_SUBVIEWS = Object.freeze({
  all: Object.freeze({ page:"./pages/selection-workbench/home.html", init:()=>initSelectionWorkbench() }),
  overview: Object.freeze({ page:"./pages/selection-workbench/overview.html", init:()=>initSelectionOverview() }),
  mine: Object.freeze({ page:"./pages/selection-workbench/my-selection.html", init:()=>initSelectionSecondaryPage("mine") }),
  ai: Object.freeze({ page:"./pages/selection-workbench/ai-selection.html", init:()=>initSelectionSecondaryPage("ai") }),
  "product-development": Object.freeze({ page:"./pages/selection-workbench/product-development.html", init:()=>initSelectionSecondaryPage("product-development") }),
  following: Object.freeze({ page:"./pages/selection-workbench/following.html", init:()=>initSelectionSecondaryPage("following") }),
  // 旧“选品任务”入口仅作兼容，不再形成独立目录。
  tasks: Object.freeze({ page:"./pages/selection-workbench/my-selection.html", init:()=>initSelectionSecondaryPage("mine") })
});

const BUSINESS_TEMPLATE_ROUTES = new Set([
  "finance-home",
  "channel-home",
  "business-home",
  "category-home", "customer-home", "supplier-home", "talent-home", "ai-home", "ai-office", "shared-home",
  "store-home", "application-home", "income-home", "expense-home", "cash-expense", "analysis"
]);
// V1.9.32 legacy work route order: "work-today","work-mine","work-all","work-blocked","work-review","work-records"
// V1.9.34 legacy cache token: v1.9.34-work-home-context-records-upgrade
const WORK_HOME_ROUTES = new Set(["work","work-today","work-mine","work-all","work-following","work-suggestions","work-innovations","work-summaries","work-business-crossborder","work-business-wholesale","work-business-procurement-agency","work-business-logistics","work-business-study-abroad","work-business-real-estate","work-business-consulting","work-business-brand","work-business-more","work-waiting","work-blocked","work-review","work-records","work-pending","work-active","work-completed"]);
const CONTENT_TEMPLATE_ROUTES = new Set(["knowledge-home"]);

function routeHasManualSection(hash = window.location.hash) {
  const raw = String(hash || "");
  if (!raw.includes("?")) return false;
  return Boolean(new URLSearchParams(raw.slice(raw.indexOf("?") + 1)).get("section"));
}

function resetRouteScrollPosition({ settle = true } = {}) {
  const reset = () => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const main = document.querySelector(".app-main");
    const host = document.getElementById("app-main-host");
    if (main) main.scrollTop = 0;
    if (host) host.scrollTop = 0;
  };

  reset();
  if (!settle) return;

  window.requestAnimationFrame(() => {
    reset();
    window.requestAnimationFrame(reset);
  });
  window.setTimeout(reset, 80);
  window.setTimeout(reset, 240);
}

function getSelectionSubview(hash = window.location.hash) {
  const path = String(hash || "").replace(/^#\/?/, "").split("?")[0];
  const [root, child] = path.split("/");
  if (root !== "selection" || !child) return null;
  return SELECTION_SUBVIEWS[child] || null;
}

function getOpportunityRoute(hash = window.location.hash) {
  const match = String(hash).match(/^#\/(selection|sampling)\/opportunity\/([^?]+)/);
  if (!match) return null;
  const search = String(hash).includes("?") ? String(hash).slice(String(hash).indexOf("?")) : "";
  return {
    workbench: match[1],
    opportunityId: decodeURIComponent(match[2]),
    params: new URLSearchParams(search)
  };
}

function renderOpportunityFrame(context) {
  const host = document.getElementById("app-main-host");
  if (!host) return;

  const source = new URL("./pages/selection-workbench/record-detail/index.html", window.location.href);
  source.searchParams.set("opportunity_id", context.opportunityId);
  source.searchParams.set("mode", context.params.get("mode") || "edit");
  source.searchParams.set("embed", "1");
  source.searchParams.set("entry", context.workbench);
  const selectionType = context.params.get("selection_type");
  if (selectionType) source.searchParams.set("selection_type", selectionType);
  ["owner", "created_at"].forEach((key) => {
    const value = context.params.get(key);
    if (value) source.searchParams.set(key, value);
  });
  source.hash = `/${context.workbench}/opportunity/${encodeURIComponent(context.opportunityId)}`;

  host.innerHTML = `
    <section class="route-business-frame" aria-label="${context.workbench === "sampling" ? "测样工作台" : "商品机会记录详情"}">
      <iframe title="${context.workbench === "sampling" ? "测样工作台" : "商品机会记录详情"}" src="${source.href}"></iframe>
    </section>
  `;
}

function renderReservedRoute(route) {
  const host = document.getElementById("app-main-host");
  if (!host) return;
  const parent = route.parent ? ROUTE_REGISTRY[route.parent] : null;
  const returnLink = parent
    ? `<a class="route-reserved__back" href="#/${parent.id}">← 返回${parent.label}</a>`
    : "";
  host.innerHTML = `
    <section class="route-reserved" aria-labelledby="route-reserved-title">
      <div class="route-reserved__identity">
        ${returnLink}
        <h1 id="route-reserved-title">${route.title}</h1>
        <p>内部入口和所属位置已经预设，正式内容将在该模块进入建设阶段后接入。</p>
        <span>当前状态｜入口已就位 · 内容待建设</span>
      </div>
    </section>
  `;
}

async function renderCurrentRoute() {
  if(getRouteId()==='talent-home' && new URLSearchParams(location.hash.split('?')[1]).get('section')==='account-invitations'){
    const {initEmployeeInvitations}=await import('./pages/employee-invitations.js');
    await initEmployeeInvitations(document.getElementById('app-main-host'));return;
  }
  if(window.AIONE_EMPLOYEE_AUTH_ENABLED===true && getRouteId()==='employee-profile') {
    const {initEmployeeAccount}=await import('./auth/employee-account.js');
    await initEmployeeAccount(document.getElementById('app-main-host'));return;
  }
  const {selectionWorkspaceEnabled, selectionRouteAllowed}=await import('./config/selection-navigation.js');
  if(selectionWorkspaceEnabled()){
    const id=getRouteId();
    if(id==='talent-home'&&[null,'my-profile','selection-prefix'].includes(new URLSearchParams(location.hash.split('?')[1]).get('section'))){
      const {initSelectionPeople}=await import('./pages/selection-people.js');
      await initSelectionPeople(document.getElementById('app-main-host'));return;
    }
    if(id==='settings'&&new URLSearchParams(location.hash.split('?')[1]).get('section')?.startsWith('selection-')){
      const {initSelectionWorkspace}=await import('./pages/selection-workspace.js');
      const section=new URLSearchParams(location.hash.split('?')[1]).get('section');
      await initSelectionWorkspace(document.getElementById('app-main-host'),section==='selection-layout'?'layout':'sync');return;
    }
    const allowed=['work','calendar','talent-home','ai-home','ai-office','product-home','notifications','notification-detail','settings','employee-profile'];
    if(!allowed.includes(id)&&!selectionRouteAllowed(id)&&!location.hash.includes('帮助中心')){location.hash='#/work';return;}
  }
  const route = getRouteDefinition();
  const routeId = getRouteId();
  window.dispatchEvent(new CustomEvent("aione:page-aside-context", { detail: { state: "light", kicker: "当前上下文", title: route.title, text: "当前页面暂无必须展开的辅助信息；如出现关键状态、风险或关联信息，右侧将按需更新。" } }));

  document.title = `美和AIONE一体化工作平台｜${route.title}`;
  document.body.dataset.currentRoute = routeId;
  document.body.dataset.pageMode = "application";
  document.getElementById("miwa-publication-mobile-tools")?.remove();
  const appBody = document.querySelector(".app-body");
  if (appBody) appBody.dataset.pageMode = "application";

  const opportunityRoute = getOpportunityRoute();
  if (opportunityRoute) {
    renderOpportunityFrame(opportunityRoute);
    return;
  }

  if (routeId === "selection") {
    const subview = getSelectionSubview();
    const page = subview?.page || ROUTE_REGISTRY.selection.page;
    await loadComponents([["app-main-host", page]]);
    if (subview?.init) await subview.init();
    else await initSelectionOverview();
    return;
  }

  if (routeId === "sampling") {
    await loadComponents([["app-main-host", ROUTE_REGISTRY.sampling.page]]);
    initSamplingWorkbench();
    return;
  }

  if (routeId === "sampling-overview") {
    await loadComponents([["app-main-host", ROUTE_REGISTRY["sampling-overview"].page]]);
    return;
  }

  if (routeId === "sampling-tasks") {
    await loadComponents([["app-main-host", ROUTE_REGISTRY["sampling-tasks"].page]]);
    initSamplingTasks();
    return;
  }

  if (routeId === "sampling-queue") {
    await loadComponents([["app-main-host", ROUTE_REGISTRY["sampling-queue"].page]]);
    initSamplingQueue();
    return;
  }

  if (routeId === "calendar") {
    await loadComponents([["app-main-host", ROUTE_REGISTRY.calendar.page]]);
    initMiwaCalendar();
    return;
  }

  if (WORK_HOME_ROUTES.has(routeId) || routeId === "work-assigned" || routeId === "work-team") {
    // Render the accepted personal home at its main entry. The server still gates writes.
    let workRuntime;
    try { workRuntime=await aioneApi('/api/v1/work-home/runtime'); } catch { /* Old backend or paused service: retain the existing entry. */ }
    const personalEntry = ['work','work-mine'].includes(routeId) && !new URLSearchParams(location.hash.split('?')[1]).has('view') && !routeHasManualSection();
    if (personalEntry && (workRuntime?.enabled===true || workRuntime?.isolation==='work-candidate-v1')) {
      const { mountWorkHomeV11 } = await import("./pages/work-home-v11-preview.js");
      mountWorkHomeV11(document.getElementById("app-main-host"),{live:true});
      return;
    }
    await loadComponents([["app-main-host", route.page || ROUTE_REGISTRY.work.page]]);
    await initMiwaWorkHome();
    return;
  }

  if (routeId === "company" || routeId.startsWith("company-")) {
    await loadComponents([["app-main-host", route.page || ROUTE_REGISTRY.company.page]]);
    await initMiwaCompanyHome();
    return;
  }

  if (CONTENT_TEMPLATE_ROUTES.has(routeId)) {
    await loadComponents([["app-main-host", route.page]]);
    await initContentPage();
    return;
  }
  if (routeId === "business-home" || routeId.startsWith("business-")) {
    await loadComponents([["app-main-host", route.page || ROUTE_REGISTRY["business-home"].page]]);
    await initMiwaBusinessHome();
    return;
  }

  if (routeId === "product-home") {
    await initProductHomeCurrent();
    return;
  }

  if (BUSINESS_TEMPLATE_ROUTES.has(routeId)) {
    await loadComponents([["app-main-host", route.page]]);
    const initialized = await initBusinessPage();
    if (initialized === false && selectionRouteAllowed(routeId)) renderReservedRoute(route);
    return;
  }

  if (routeId === "notifications") {
    await loadComponents([["app-main-host", route.page]]);
    initNotificationsPage();
    return;
  }

  if (routeId === "notification-detail") {
    await loadComponents([["app-main-host", route.page]]);
    initNotificationDetailPage();
    return;
  }

  renderReservedRoute(route);
}

function showStartupError(error) {
  console.error("[AIONE] startup failed", error);
  document.querySelector(".miwa-system-error")?.remove();
  const panel = document.createElement("pre");
  panel.className = "miwa-system-error";
  panel.textContent = `AIONE启动失败：${String(error)}`;
  document.body.appendChild(panel);
}

async function safeRenderCurrentRoute() {
  const requestedHash = window.location.hash;
  try {
    const preserveManualSection = routeHasManualSection();
    if (!preserveManualSection) resetRouteScrollPosition({ settle: false });
    await renderCurrentRoute();
    if (!preserveManualSection) resetRouteScrollPosition();
    document.querySelector(".miwa-system-error")?.remove();
    return true;
  } catch (error) {
    if (window.location.hash !== requestedHash) return false;
    const host = document.getElementById('app-main-host');
    if (!host) { showStartupError(error); return false; }
    const panel = document.createElement('section');
    panel.className = 'miwa-work-error';
    panel.setAttribute('role', 'alert');
    const heading = document.createElement('h1');
    heading.textContent = error.status === 403 ? '当前页面暂无访问权限' : '页面暂时无法读取';
    const message = document.createElement('p');
    message.textContent = error.status === 403 ? error.message : '请稍后重试，或返回工作之家继续处理其他工作。';
    const retry = document.createElement('button');
    retry.type = 'button'; retry.textContent = '重试';
    retry.addEventListener('click', () => safeRenderCurrentRoute());
    const back = document.createElement('a');
    back.href = '#/work'; back.textContent = '返回工作之家';
    panel.append(heading, message, retry, back);
    host.replaceChildren(panel);
    return false;
  }
}

async function startMiwaSystem() {
  try {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    const previewIdentity = await resolvePreviewIdentity();
    const previewHeaderConfig = getPreviewHeaderConfig(previewIdentity);
    window.AIONEPreviewPermissionContext = getPreviewPermissionContext(previewIdentity);
    window.AIONEPreviewActivity = Object.freeze({
      record: (eventType, payload = {}) => recordPreviewActivity(previewIdentity, eventType, payload),
      records: () => getPreviewActivityRecords(previewIdentity.subjectId),
      summary: () => getPreviewActivitySummary(previewIdentity.subjectId)
    });

    if (!window.location.hash) {
      const { selectionWorkspaceEnabled } = await import('./config/selection-navigation.js');
      history.replaceState(null, "", selectionWorkspaceEnabled() ? "#/work" : "#/selection");
    }
    initPlatformContext();

    const shellComponents = systemConfig.components.filter(([hostId]) => hostId !== "app-main-host");
    await loadComponents(shellComponents);

    const initShellModule = (name, fn) => {
      try { return fn(); }
      catch (error) {
        console.error(`[AIONE] ${name} 初始化失败；其他Shell区域继续启动。`, error);
        return false;
      }
    };

    initShellModule("Header", () => initHeader({
      ...systemConfig.header,
      ...previewHeaderConfig,
      user: { ...systemConfig.header.user, ...resolveLocalEnvironment(previewHeaderConfig.user, systemConfig.header.user) }
    }));
    const {configureSelectionNavigation}=await import('./config/selection-navigation.js');
    await configureSelectionNavigation();
    initShellModule("Primary Navigation", () => initPrimaryNavigation());
    initShellModule("Aside", () => initAside(systemConfig.aside));
    initShellModule("美和AI", () => initMiwaAILayer());
    initShellModule("Footer", () => initFooter(systemConfig.footer));
    initShellModule("System Settings", () => initSystemSettings());
    initShellModule("Notification Header", () => syncNotificationHeader());
    initShellModule("Work Attention Sync", () => initWorkAttentionSync());

    // 路由监听必须独立于任何单个工作台初始化。即使某个页面局部报错，
    // 也不能阻断其他工作台、平台入口和后续 hash 路由切换。
    window.addEventListener("message", (event) => {
      const payload = event?.data;
      if (!payload || payload.type !== "aione:sampling-completed" || !payload.opportunityId) return;
      completeTaskForBusinessObject("sampling", String(payload.opportunityId));
    });

    window.addEventListener("miwa:header:notice-detail", (event) => {
      const noticeId = event?.detail?.noticeId;
      window.location.hash = noticeId
        ? `#/notification-detail?id=${encodeURIComponent(String(noticeId))}`
        : "#/notifications";
    });

    window.addEventListener("hashchange", async () => {
      await safeRenderCurrentRoute();
      recordPreviewActivity(previewIdentity, "route.view", { route: window.location.hash || "#/selection" });
    });

    await safeRenderCurrentRoute();
    recordPreviewActivity(previewIdentity, "route.view", { route: window.location.hash || "#/selection" });

    document.documentElement.dataset.miwaSystemReady = "true";
  } catch (error) {
    showStartupError(error);
  }
}

startMiwaSystem();
