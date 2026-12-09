// Product Freeze catalogue proposal. Production remains ERP MIWA Selection Channel.
const groups = [
  "采购及货源平台",
  "社交媒体",
  "日本电商及排行榜",
  "海外电商",
  "趋势与数据分析",
  "其他商品发现渠道",
];
const rows = [
  ["1688", "1688", 0, "https://www.1688.com/", ["1688.com", "alibaba.cn"]],
  ["taobao", "淘宝", 0, "https://www.taobao.com/", ["taobao.com", "tb.cn"]],
  ["tmall", "天猫", 0, "https://www.tmall.com/", ["tmall.com"]],
  [
    "pdd",
    "拼多多",
    0,
    "https://www.pinduoduo.com/",
    ["pinduoduo.com", "yangkeduo.com"],
  ],
  [
    "instagram",
    "Instagram",
    1,
    "https://www.instagram.com/",
    ["instagram.com"],
  ],
  [
    "xiaohongshu",
    "小红书",
    1,
    "https://www.xiaohongshu.com/",
    ["xiaohongshu.com", "xhslink.com"],
  ],
  ["tiktok", "TikTok", 1, "https://www.tiktok.com/", ["tiktok.com"]],
  ["douyin", "抖音", 1, "https://www.douyin.com/", ["douyin.com"]],
  [
    "youtube",
    "YouTube",
    1,
    "https://www.youtube.com/",
    ["youtube.com", "youtu.be"],
  ],
  [
    "pinterest",
    "Pinterest",
    1,
    "https://www.pinterest.com/",
    ["pinterest.com", "pin.it"],
  ],
  ["x", "X", 1, "https://x.com/", ["x.com", "twitter.com"]],
  [
    "rakuten",
    "楽天ランキング",
    2,
    "https://ranking.rakuten.co.jp/",
    ["rakuten.co.jp"],
  ],
  [
    "amazon-jp",
    "Amazon売れ筋",
    2,
    "https://www.amazon.co.jp/gp/bestsellers/",
    ["amazon.co.jp", "amazon.com", "amzn.asia", "amzn.to"],
  ],
  [
    "yahoo-jp",
    "Yahoo!ショッピング",
    2,
    "https://shopping.yahoo.co.jp/",
    ["shopping.yahoo.co.jp"],
  ],
  ["tiktok-shop-jp", "TikTok Shop Japan", 2, null, []],
  ["mercari", "メルカリ", 2, "https://jp.mercari.com/", ["mercari.com"]],
  ["qoo10", "Qoo10", 2, "https://www.qoo10.jp/", ["qoo10.jp"]],
  ["temu", "Temu", 3, "https://www.temu.com/", ["temu.com"]],
  ["shein", "SHEIN", 3, "https://jp.shein.com/", ["shein.com"]],
  [
    "google-trends",
    "Google Trends",
    4,
    "https://trends.google.com/",
    ["trends.google.com"],
  ],
  [
    "tiktok-creative",
    "TikTok Creative Center",
    4,
    "https://ads.tiktok.com/business/creativecenter/",
    ["ads.tiktok.com"],
  ],
  ["kalodata", "Kalodata", 4, "https://www.kalodata.com/", ["kalodata.com"]],
  ["fastmoss", "FastMoss", 4, "https://www.fastmoss.com/", ["fastmoss.com"]],
  ...[
    "实体店",
    "展会",
    "供应商推荐",
    "工厂新品",
    "客户需求",
    "内部推荐",
    "自主创意",
    "AI推荐",
    "其他",
  ].map((n, i) => ["method-" + i, n, 5, null, []]),
];
export const channels = rows.map(([id, name, g, url, domains], order) => ({
  id,
  name,
  group: groups[g],
  url,
  domains,
  order,
  enabled: true,
  logo: "/preview/workspace-v11/logos/" + id + ".png",
}));
export function identifyChannel(raw) {
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return (
      [...channels]
        .sort(
          (a, b) =>
            Math.max(0, ...b.domains.map((d) => d.length)) -
            Math.max(0, ...a.domains.map((d) => d.length)),
        )
        .find((c) =>
          c.domains.some((d) => host === d || host.endsWith("." + d)),
        )?.id || ""
    );
  } catch {
    return "";
  }
}
