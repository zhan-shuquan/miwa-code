// Accepted product navigation. Formal routing preserves service release gates; preview data is never promoted.
export const PRODUCT_WORKSPACE_NAVIGATION = [
  {
    view: "discovery",
    label: "商品发现",
    tabs: [
      ["channels", "商品发现渠道"],
      ["pending", "待认领"],
      ["mine", "我的认领"],
      ["all", "全部发现"],
    ],
  },
  {
    view: "entry",
    label: "选品与录入",
    tabs: [
      ["mine", "我的选品"],
      ["pending", "待认领"],
      ["all", "全部选品"],
    ],
  },
  {
    view: "images",
    label: "图片制作",
    tabs: [
      ["pending", "待制作"],
      ["active", "制作中"],
      ["completed", "已完成"],
      ["all", "全部"],
    ],
  },
  {
    view: "listing",
    label: "商品上架",
    tabs: [
      ["pending", "待上架"],
      ["active", "上架中"],
      ["published", "已上架"],
      ["all", "全部"],
    ],
  },
  {
    view: "products",
    label: "商品一览",
    tabs: [
      ["all", "全部商品"],
      ["developing", "开发中"],
      ["published", "已上架"],
      ["archived", "已归档"],
    ],
  },
];
PRODUCT_WORKSPACE_NAVIGATION.push(
  {view:"video",label:"视频制作",tabs:[["all","合作机会（演示）"]]},
  {view:"operations",label:"商品运营",tabs:[["all","合作机会（演示）"]]},
  {view:"cooperation",label:"合作验收",tabs:[["all","全部"]]}
);
export function workspaceRoute(hash) {
  const query = new URLSearchParams(String(hash).split("?")[1] || "");
  let view = query.get("view") || "discovery";
  if (view === "pool" || view === "list") {
    if (!query.has("scope")) query.set("scope", view === "pool" ? "pool" : "all");
    view = "entry";
  }
  const config =
    PRODUCT_WORKSPACE_NAVIGATION.find((n) => n.view === view) ||
    PRODUCT_WORKSPACE_NAVIGATION[0];
  if(config.view === "entry" && query.get("scope") === "pool") query.set("scope", "pending");
  const scope = config.tabs.some(([id]) => id === query.get("scope"))
    ? query.get("scope")
    : config.view === "entry" && !query.get("id") ? "mine" : config.tabs[0][0];
  query.set("view", config.view);
  query.set("scope", scope);
  return {
    view: config.view,
    scope,
    id: query.get("id") || "",
    hash: "#/product-home?" + query,
  };
}

// One selection collection entry; existing single-object and legacy collection routes remain compatible.
export const PRODUCT_WORKSPACE_SIDEBAR = [
  { id: "product-selection", label: "选品与录入", route: "product-home?view=discovery&scope=channels", icon: "product", children: [
    { id: "product-discovery", label: "商品发现", route: "product-home?view=discovery&scope=channels", icon: "search", children: [] },
    { id: "product-selections", label: "选品与录入", route: "product-home?view=entry&scope=mine", icon: "product", children: [] },
  ] },
  ...["images","video","listing","operations","products"].map(view=>PRODUCT_WORKSPACE_NAVIGATION.find(n=>n.view===view)).map(n => ({ id: "product-"+n.view, label:n.label, route:"product-home?view="+n.view, icon:"product", children:[] })),
];
