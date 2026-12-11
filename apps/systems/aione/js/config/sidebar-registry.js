import { PRODUCT_WORKSPACE_SIDEBAR } from "./product-workspace-navigation.js";
/* ========================================
   AIONE Universal Sidebar Registry｜CURRENT
   2026-09-05

   Header = 12之家切换
   Sidebar = 当前之家目录（章）
   Horizontal navigation = 当前目录章节 / View

   Legacy Business Space / Workbench sidebar routing has been removed.
======================================== */

import { ROUTE_REGISTRY } from "./route-registry.js";
import {selectionWorkspaceEnabled} from './selection-navigation.js';
import { HOME_REGISTRY } from "./home-registry.js";
import { MIWA_COMPANY_NAVIGATION } from "../data/miwa-company-content.js";
import { MIWA_BUSINESS_NAVIGATION, MIWA_BUSINESSES } from "../data/miwa-business-home-content.js";

const PLATFORM_CONTEXT_META = Object.freeze({
  company: { icon: "knowledge", type: "content" },
  work: { icon: "work", type: "content" },
  calendar: { icon: "calendar", type: "content" },
  "business-home": { icon: "apps", type: "content" },
  "channel-home": { icon: "store", type: "content" },
  "finance-home": { icon: "income", type: "content" },
  "relations-home": { icon: "customer", type: "content" },
  "product-home": { icon: "product", type: "content" },
  "category-home": { icon: "category", type: "content" },
  "talent-home": { icon: "talent", type: "content" },
  "ai-home": { icon: "ai", type: "content" },
  "ai-office": { icon: "ai", type: "content" },
  analysis: { icon: "analysis", type: "content" },
  "knowledge-home": { icon: "knowledge", type: "content" },
  "shared-home": { icon: "apps", type: "content" },
  "application-home": { icon: "apps", type: "tools" },
  notifications: { icon: "notification", type: "system" },
  settings: { icon: "settings", type: "system" },
  "platform-admin": { icon: "settings", type: "system" },
  "employee-profile": { icon: "people", type: "system" }
});

const TYPE_LABELS = Object.freeze({
  content: "当前空间",
  tools: "当前空间",
  system: "当前系统"
});

function getParentRoute(routeId) {
  return ROUTE_REGISTRY[routeId]?.parent || null;
}

function resolvePlatformRoot(routeId) {
  if (routeId === "category-home") return "product-home";
  if (PLATFORM_CONTEXT_META[routeId]) return routeId;

  let cursor = routeId;
  const visited = new Set();
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const parent = getParentRoute(cursor);
    if (!parent) break;
    if (PLATFORM_CONTEXT_META[parent]) return parent;
    cursor = parent;
  }
  return routeId;
}

function childrenFor(parentId) {
  return Object.values(ROUTE_REGISTRY)
    .filter((route) => route.parent === parentId && route.nav !== false)
    .map((route) => ({ id: route.id, label: route.label, route: route.id, icon: "" }));
}

function buildWorkItems() {
  const preferredBusinessIds = ["crossborder", "wholesale", "study-abroad"];
  const businessChildren = preferredBusinessIds
    .map((id) => MIWA_BUSINESSES.find((item) => item.id === id))
    .filter(Boolean)
    .map((item) => ({
      id: `work-business-${item.id}`,
      label: item.name,
      route: `work-business-${item.id}`,
      subtitle: `按${item.name}快速查看工作进展。`
    }));

  businessChildren.push({
    id: "work-business-more",
    label: "更多事业",
    route: "work-business-more",
    subtitle: "查看其他事业工作，仍然读取同一份Work Item。"
  });

  return [
    { id:"work-home", label:"工作概览", route:"work", icon:"work", children:[] },
    { id:"work-mine", label:"我的工作", route:"work-mine", icon:"work", children:[] },
    { id:"work-assigned", label:"我安排的", route:"work-assigned", icon:"work", children:[] },
    { id:"work-following", label:"我的关注", route:"work-following", icon:"notification", children:[], sectionGapBefore:true },
    { id:"work-favorites", label:"我的收藏", route:"work?view=favorites", icon:"brand", children:[] },
    { id:"work-learning", label:"我的学习", route:"work?view=learning", icon:"knowledge", children:[] },
    { id:"work-suggestions", label:"我的建议", route:"work-suggestions", icon:"file", children:[] },
    { id:"work-innovations", label:"我的创新", route:"work-innovations", icon:"brand", children:[] },
    { id:"work-summaries", label:"我的总结", route:"work-summaries", icon:"knowledge", children:[] },
    { id:"work-all", label:"全部工作", route:"work-all", icon:"apps", children:[], sectionGapBefore:true },
    { id:"work-business-group", label:"事业工作", route:"work-business-crossborder", icon:"apps", children:businessChildren },
    { id:"work-team", label:"团队工作", route:"work-team", icon:"people", children:[] },
    { id:"work-records", label:"工作记录", route:"work-records", icon:"knowledge", children:[], sectionGapBefore:true }
  ];
}

function buildRegistryHomeItems(rootId) {
  const definition = HOME_REGISTRY[rootId];
  if (!definition || definition.template === "personal-work-home") return null;

  const items = [];
  // 商品之家的根级入口属于 Main 横向导航，不进入承载16个业务中心的 Sidebar。
  if (definition.overview?.enabled && rootId !== "product-home") {
    items.push({
      id: `${rootId}-overview`,
      label: "概览",
      route: rootId,
      icon: PLATFORM_CONTEXT_META[rootId]?.icon || "apps",
      children: []
    });
  }

  definition.centers.forEach((item) => {
    items.push({
      id: item.id,
      label: item.label,
      route: item.route || `${rootId}?center=${encodeURIComponent(item.id)}`,
      icon: item.icon || "",
      children: rootId === "product-home" && item.id === "selection-center" && selectionWorkspaceEnabled() ? [
        { id: "product-discovery", label: "商品发现", route: "product-home?view=discovery", icon: "search" },
        { id: "product-pool", label: "选品池", route: "product-home?view=pool", icon: "product" },
        { id: "product-entry", label: "选品录入", route: "product-home?view=entry&new=1", icon: "file" },
        { id: "product-selections", label: "选品一览", route: "product-home?view=list", icon: "list" }
      ] : rootId === "product-home" && item.id === "product-center" ? [
        { id: "product-list", label: "商品一览", route: "product-home?center=product-center&view=1", icon: "list" },
        { id: "sku-list", label: "SKU一览", route: "product-home?center=product-center&view=2", icon: "layers" }
      ] : [],
      sectionGapBefore: Boolean(item.sectionGapBefore)
    });
  });

  if (definition.management?.enabled) {
    items.push({
      id: `${rootId}-management`,
      label: "管理",
      route: `${rootId}?view=management`,
      icon: "settings",
      children: [],
      sectionGapBefore: true
    });
  }

  return items;
}

function buildPlatformItems(rootId) {
  if(window.AIONE_PRODUCT_WORKSPACE_PREVIEW === true && rootId === 'product-home') return PRODUCT_WORKSPACE_SIDEBAR;
  if(window.AIONE_SELECTION_PREVIEW === true && !window.AIONE_EMPLOYEE_AUTH_ENABLED) {
    const definitions={
      'product-home':[['选品池','product-home?view=pool'],['选品录入','product-home?view=entry'],['选品一览','product-home?view=list']],
      'talent-home':[['我的档案','talent-home?section=my-profile'],...(window.AIONE_MANAGE_INVITATIONS?[['员工账号邀请','talent-home?section=account-invitations']]:[])],
      settings:[['ERP连接与同步','settings?section=selection-sync'],['表单布局','settings?section=selection-layout']]
    };
    if(definitions[rootId])return definitions[rootId].map(([label,route],i)=>({id:rootId+'-'+i,label,route,icon:'',children:[]}));
  }
  const root = ROUTE_REGISTRY[rootId];
  if (!root && !HOME_REGISTRY[rootId]) return [];
  if (rootId === "company") return MIWA_COMPANY_NAVIGATION;
  if (rootId === "business-home") return MIWA_BUSINESS_NAVIGATION;
  if (rootId === "work") return buildWorkItems();

  const registryItems = buildRegistryHomeItems(rootId);
  if (registryItems && HOME_REGISTRY[rootId]?.centers?.length) return registryItems;

  const children = childrenFor(rootId).map((item) => rootId === "finance-home" && item.id === "expense-home"
    ? { ...item, children: childrenFor(item.id) }
    : item);

  const homeLabel = children.length
    ? "概览"
    : (root?.label || HOME_REGISTRY[rootId]?.label || "概览");

  return [
    { id: `${rootId}-home`, label: homeLabel, route: rootId, icon: PLATFORM_CONTEXT_META[rootId]?.icon || "apps", children: [] },
    ...children,
    ...(selectionWorkspaceEnabled() && rootId === 'talent-home' ? [
      {id:'talent-my-profile',label:'我的档案',route:'talent-home?section=my-profile',icon:'',children:[]},
      ...(window.AIONE_MANAGE_INVITATIONS ? [{id:'talent-account-invitations',label:'员工账号邀请',route:'talent-home?section=account-invitations',icon:'',children:[]}] : [])
    ] : []),
    ...(selectionWorkspaceEnabled() && rootId === 'settings' ? [
      {id:'settings-selection-sync',label:'ERP连接与同步',route:'settings?section=selection-sync',icon:'',children:[]},
      {id:'settings-selection-layout',label:'表单布局',route:'settings?section=selection-layout',icon:'',children:[]}
    ] : [])
  ];
}

export function resolveSidebarContext(routeId) {
  const rootId = resolvePlatformRoot(routeId);
  const root = ROUTE_REGISTRY[rootId] || ROUTE_REGISTRY[routeId];
  const homeDefinition = HOME_REGISTRY[rootId];
  const meta = PLATFORM_CONTEXT_META[rootId] || { icon: "apps", type: "content" };

  const publicationActions = (rootId === "company" || rootId === "business-home" || (rootId === "work" && routeId === "work"))
    ? [
        { id:"publication-print", label:"打印", icon:"file", event:"aione:publication:print" },
        { id:"publication-pdf", label:"导出PDF", icon:"file", event:"aione:publication:pdf" }
      ]
    : [];

  return {
    type: meta.type,
    kicker: rootId === "work" ? "我的工作空间" : (TYPE_LABELS[meta.type] || "当前空间"),
    title: homeDefinition?.label || root?.label || "当前空间",
    icon: meta.icon,
    items: buildPlatformItems(rootId),
    activeWorkbenchId: null,
    primaryAction: null,
    quickActions: publicationActions
  };
}
