// Product Freeze V1.1 navigation amendment. Runtime activation remains Preview-only.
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
    label: "选品录入",
    tabs: [
      ["pool", "选品池"],
      ["mine", "我的选品"],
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
export function workspaceRoute(hash) {
  const query = new URLSearchParams(String(hash).split("?")[1] || "");
  let view = query.get("view") || "discovery";
  if (view === "pool" || view === "list") {
    query.set("scope", view === "pool" ? "pool" : "all");
    view = "entry";
  }
  const config =
    PRODUCT_WORKSPACE_NAVIGATION.find((n) => n.view === view) ||
    PRODUCT_WORKSPACE_NAVIGATION[0];
  const scope = config.tabs.some(([id]) => id === query.get("scope"))
    ? query.get("scope")
    : config.tabs[0][0];
  query.set("view", config.view);
  query.set("scope", scope);
  return {
    view: config.view,
    scope,
    id: query.get("id") || "",
    hash: "#/product-home?" + query,
  };
}
