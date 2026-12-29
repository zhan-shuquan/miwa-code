import { mountLevel2EmptyBase } from "../templates/level2-empty-base.js";
import { businessWorkspaceHeader, syncWorkspaceRepresentativeImage } from "../components/business-workspace-header.js";
import { createAssessmentModules } from "../components/assessment-modules.js";
import { createUniversalWorkspace } from "../components/universal-workspace.js";
import { createArtworkImages } from "../components/artwork-images.js";
import { imageSourceMarkup } from "../components/image-production-source.js";
import { aioneApi, aioneImageBlobInfo } from "../services/aione-api-client.js";
const BASE = "/api/v1/selection-workspace/artwork";
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const modes = {
  unset: "未选择",
  manual: "手动做图",
  automatic: "自动做图",
  finished: "成品图片",
};
const progress = {
  pending: "待制作",
  in_progress: "制作中",
  awaiting_confirmation: "待确认",
  completed: "已完成",
};
const types = {
  white: "白底图",
  main: "主图",
  sku: "SKU图",
  detail: "详情图",
  unknown: "待识别",
};
const stamp = (v) => (v ? new Date(v).toLocaleString("zh-CN") : "尚未扫描");
const href = (scope, id) =>
  "#/product-home?" +
  new URLSearchParams({ view: "images", scope, ...(id ? { item: id } : {}) });
let dispose;
export async function initImageProduction(host) {
  dispose?.();
  host.classList.add("pw-mature");
  const controller = new AbortController(),
    signal = controller.signal;
  let refreshTimer;
  dispose = () => {
    controller.abort();
    clearTimeout(refreshTimer);
  };
  window.addEventListener("hashchange", dispose, { once: true });
  const on = (el, type, fn) => el?.addEventListener(type, fn, { signal });
  for (const path of ["selection-workspace", "artwork-read"])
    if (!document.querySelector(`link[data-image-style="${path}"]`)) {
      const l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = "/css/pages/" + path + ".css";
      l.dataset.imageStyle = path;
      document.head.append(l);
    }
  const base = await mountLevel2EmptyBase(host, {
    routeId: "product-home",
    recipeId: "standard-business",
    pageKind: "image-production",
  });
  if (signal.aborted) return;
  base.root.classList.add("artwork-read", "sw", "sw-entry");
  const params = new URLSearchParams(location.hash.split("?")[1]),
    scope = ["manual", "automatic", "finished"].includes(params.get("scope"))
      ? params.get("scope")
      : "manual",
    id = params.get("item") || params.get("id");
  const tabs = () =>
    ["manual", "automatic", "finished"]
      .map(
        (k) =>
          `<button type="button" data-image-scope="${k}" aria-pressed="${k === scope}">${modes[k]}</button>`,
      )
      .join("");
  const api = (path, method = "GET", body) =>
    aioneApi(BASE + path, {
      signal,
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const images = createArtworkImages({ api:path=>aioneApi("/api/v1/selection-workspace/catalogue"+path,{signal}), signal, base, on });
  const sourceImages = createArtworkImages({
    source: true,
    signal,
    base,
    on,
    readImage: async (p, a, variant) => {
      const path = `/api/v1/selection-workspace/records/${encodeURIComponent(p.selectionId)}/assets/${encodeURIComponent(a.id)}`;
      return aioneImageBlobInfo(
        path + (variant === "original" ? "" : `?size=${variant}`),
      );
    },
  });
  const connection = (s) =>
    `${s.connection === "online" && !s.stale ? "ERP Connector已连接" : "ERP离线或同步过期"} · 最近同步 ${stamp(s.lastSyncedAt)}`;
  base.main.innerHTML =
    '<div class="aw-message" role="alert" hidden></div><div data-content></div>';
  const content = base.main.querySelector("[data-content]"),
    message = base.main.querySelector(".aw-message");
  const error = (e) => {
    if (signal.aborted) return;
    message.hidden = false;
    message.textContent = e.message || "读取失败，请稍后重试";
  };
  const act = (fn) => async () => {
    try {
      message.hidden = true;
      await fn();
    } catch (e) {
      error(e);
    }
  };
  const header = (title, identity, status, conn) => {
    base.pageHeader.innerHTML = businessWorkspaceHeader({
      title,
      identity,
      status,
      connection: conn,
      actions: id ? `<a href="${href(scope)}">返回商品列表</a>` : "",
      more: "<button data-refresh>刷新资料</button>",
      tabs: tabs(),
      representativeImage: !!id,
    });
    on(base.pageHeader.querySelector("[data-refresh]"), "click", () =>
      location.reload(),
    );
    base.pageHeader.querySelectorAll("[data-image-scope]").forEach((button) =>
      on(button, "click", () => {
        location.hash = href(button.dataset.imageScope, id);
      }),
    );
  };
  if (!id) {
    header("图片制作", "商品资料直接引用，成品统一管理。", "", "正在读取");
    let ws,
      serial = 0,
      debounce;
    signal.addEventListener("abort", () => clearTimeout(debounce), {
      once: true,
    });
    const load = async () => {
      if (!ws) return;
      const seq = ++serial,
        s = ws.getState();
      ws.showLoading();
      try {
        const r = await api(
          "/workspace?" +
            new URLSearchParams({
              scope,
              q: s.query,
              filter: s.filter,
              page: s.page - 1,
            }),
        );
        if (signal.aborted || seq !== serial) return;
        header(
          "图片制作",
          "商品资料直接引用，成品统一管理。",
          "",
          connection(r.sync),
        );
        ws.hideState();
        ws.setRemoteCount(r.total, r.items.length);
        const { head, body } = ws.getTableNodes();
        head.innerHTML =
          "<tr>" +
          [
            "商品 / 选品编号",
            "实际制作人员",
            "制作方式",
            "制作进度",
            "成品数量",
            "图片就绪",
            "操作",
          ]
            .map((v) => `<th>${v}</th>`)
            .join("") +
          "</tr>";
        body.innerHTML = r.items
          .map(
            (p) =>
              `<tr><td><div class="miwa-selection-list-product"><span class="miwa-selection-list-thumb" data-list-image="${esc(p.subjectId)}">◇</span><span><strong>${esc(p.name)}</strong><small>${esc(p.itemCode || "正式货号待分配")} · ${esc(p.selectionNo || "ERP历史商品")}</small></span></div></td><td>${esc(p.maker?.state === "verified" ? (p.maker.name || p.maker.memberId) : "待核实")}</td><td>${modes[p.production.mode]}</td><td>${progress[p.production.progress]}</td><td>${p.production.scan?.assets.length || 0}</td><td>${p.mappingConflict ? "商品关联异常" : p.production.readiness.generic.ready ? (p.production.readiness.stale ? "上次已就绪" : "已就绪") : "未就绪"}</td><td><a href="${href(scope, p.subjectId)}">${scope === "finished" ? "查看成品" : "进入制作"}</a></td></tr>`,
          )
          .join("");
        if (r.sync.connection === "online" && !r.sync.stale)
          void images.loadThumbs(
            r.items.flatMap((p, i) => {
              const a =
                p.production.scan?.assets.find((a) => a.imageType === "main") ||
                p.production.scan?.assets[0] || (!p.production.scan ? p.representative : null);
              return a
                ? [{ p, a, el: body.querySelectorAll("[data-list-image]")[i] }]
                : [];
            }),
          );
        if (!r.items.length)
          s.query || s.filter
            ? ws.showNoResults()
            : ws.showEmpty(
                "当前范围暂无商品",
                r.sync.stale
                  ? "等待ERP授权商品同步；选品资料仍在原选品工作区。"
                  : "请选择其他视图或录入选品。",
              );
      } catch (e) {
        if (seq === serial && !signal.aborted) {
          e.status === 403 ? ws.showForbidden() : ws.showError(e.message);
        }
      }
    };
    ws = createUniversalWorkspace(content, {
      pageId: "image-production-" + scope,
      title: "商品列表",
      views: ["list"],
      pageSize: 24,
      allowImport: false,
      allowExport: false,
      searchPlaceholder: "货号 / 选品编号 / 名称 / 员工编号",
      filters: [{key:"filter",label:"制作状态",options: [
        { value: "unset", label: "未选择制作方式" },
        ...Object.entries(progress).map(([value, label]) => ({ value, label })),
        { value: "ready", label: "图片已就绪" },
        { value: "not_ready", label: "图片未就绪" },
        { value: "error", label: "异常" },
      ]}],
      onStateChange: () => {
        clearTimeout(debounce);
        debounce = setTimeout(load, 200);
      },
    });
    await load();
    return;
  }
  const endpoint = "/workspace/" + encodeURIComponent(id);
  let detailSerial = 0;
  async function load() {
    const serial = ++detailSerial;
    const p = await api(endpoint);
    if (signal.aborted || serial !== detailSerial) return;
    content.style.setProperty("--sw-left", `${p.layoutRatio}%`);
    const v = p.production,
      scan = v.scan,
      assets = scan?.assets || [],
      pending = p.requests.some((r) =>
        ["queued", "reading"].includes(r.status),
      ),
      online = p.sync.connection === "online" && !p.sync.stale;
    header(
      p.name || "图片制作",
      `${esc(p.itemCode || "货号待分配")} · ${esc(p.selectionNo || "ERP历史商品")} · 实际制作人员 ${esc(p.maker?.state === "verified" ? (p.maker.name || p.maker.memberId) : "待核实")} · SKU ${p.skuCount ?? scan?.skus.length ?? p.source?.data?.skus?.length ?? "待扫描"}`,
      progress[v.progress],
      connection(p.sync),
    );
    let representativeControl;
    const representative = scan?.assets.find(a=>a.imageType==="main") || scan?.assets[0] || p.representative;
    if (representative && online) {
      const slot=base.pageHeader.querySelector('[data-workspace-image]');
      slot.hidden=false;
      const control=document.createElement('button');control.type='button';control.className='sw-workspace-representative';
      control.title='放大商品代表图片';control.textContent='正在读取图片';slot.append(control);
      on(control,'click',()=>images.lightbox(p,0,[representative]));
      representativeControl=control;
    }
    content.innerHTML =
      '<div class="sw-split"><div class="sw-assessment" data-modules></div><aside class="sw-profit sw-card" data-summary></aside></div>';
    const panel = content.querySelector("[data-modules]"),
      modules = [];
    const add = (key, title, html, summary = "") => {
      const section = document.createElement("section");
      section.className = "sw-card";
      section.innerHTML = `<h3>${title}</h3>${html}`;
      panel.append(section);
      modules.push({ id: key, section, icon: "◇", summary });
    };
    if (scope !== "finished") {
      add(
        "mode",
        "制作方式",
        `<p>根据商品实际情况选择手动做图或自动做图，所有成品图片统一保存至对应商品文件夹。</p><div class="sw-assessment-platforms">${["manual", "automatic"].map((k) => `<label><input type="radio" name="image-mode" value="${k}" ${v.mode === k ? "checked" : ""} ${!online ? "disabled" : ""}>${modes[k]}</label>`).join("")}</div><p>${v.mode === "unset" ? "请选择制作方式；浏览视图不会替你保存选择。" : "切换方式保留图片、确认及历史记录，不启动任务。"}</p>`,
        modes[v.mode],
      );
      const source = p.source?.data || {};
      add(
        "source",
        "商品原始资料",
        `<p>${p.selectionId ? "引用已有选品资料，无需重新录入。" : "ERP历史商品；尚未建立唯一AIONE选品关联。"}</p><p>${esc(source.item_name || p.name)} · ${esc(source.item_group || "")}</p>${p.selectionId ? `<a href="#/product-home?view=entry&id=${encodeURIComponent(p.selectionId)}">查看商品资料、采购图片与SKU</a>` : ""}<p>市场调研与样品测试按原选品资料引用，可选资料未提供不阻断图片检查。</p>${imageSourceMarkup(p.sourceFacts, scan?.skus)}<div data-source-assets>${p.selectionId ? "正在读取已有图片资料…" : "尚无关联选品图片资料"}</div>`,
        "直接引用",
      );
    }
    if (scope === "manual") {
      add(
        "requirements",
        "图片制作要求",
        (v.requirements || []).map((text) => `<p>${esc(text)}</p>`).join(""),
      );
      add(
        "folder",
        "本地保存位置",
        `<p>${scan ? esc(scan.folder) : "尚未定位；有正式货号后扫描以读取ERP目录绑定。"}</p><p>${scan?.location === "legacy" ? "历史ERP交付目录：只读兼容，未经授权不迁移。" : "沿用已有商品文件夹及唯一成品图入口。"}</p><p>最后完整扫描：${stamp(scan?.checkedAt)}</p>${scan ? "<button data-copy>复制目录路径</button>" : ""}`,
      );
      add(
        "scan",
        "成品图片检查",
        `<p>在指定目录保存成品后扫描，无需再次上传。扫描不会采用图片或授权发布。</p><button data-scan ${!online || pending || !p.itemCode || v.mode === "unset" ? "disabled" : ""}>扫描成品图片</button> <a href="${href("finished", id)}">查看成品图片</a>`,
        pending ? "核验处理中" : `${assets.length} 张`,
      );
    } else if (scope === "automatic") {
      add(
        "templates",
        "图片制作模板",
        "<p>ERP模板读取将在下一阶段接入；本阶段不建立第二套模板库。</p>",
        "尚未接入",
      );
      add(
        "settings",
        "制作任务设置",
        "<p>后续按模板、输入版本、图片范围及费用上限明确授权。本阶段不提供付费执行按钮。</p>",
      );
      add(
        "task",
        "自动做图任务",
        "<p>尚未接入真实执行。选择自动方式不会创建任务或产生费用。</p>",
        "尚未接入",
      );
      add(
        "scan",
        "成品图片检查",
        `<p>已有成品仍通过统一文件扫描及确认管理。</p><button data-scan ${!online || pending || !p.itemCode || v.mode === "unset" ? "disabled" : ""}>扫描成品图片</button> <a href="${href("finished", id)}">查看成品图片</a>`,
      );
    } else {
      add(
        "identity",
        "商品基础信息",
        `<p>${esc(p.itemCode || "正式货号待分配")} · ${esc(p.selectionNo || "ERP历史商品")}</p><p>${esc(scan?.folder || "尚未定位成品目录")}</p>`,
      );
      add(
        "summary",
        "成品图片摘要",
        `<p>${assets.length} 张 · 当前版本已确认 ${assets.filter((a) => a.confirmed).length} 张 · 最近扫描 ${stamp(scan?.checkedAt)}</p><button data-scan ${!online || pending || !p.itemCode || v.mode === "unset" ? "disabled" : ""}>扫描成品图片</button>${v.mode === "unset" ? ` <a href="${href("manual", id)}">先选择制作方式</a>` : ""}`,
      );
      add(
        "gallery",
        "图片分类及预览",
        assets.length
          ? `<div class="aw-grid aw-images">${assets.map((a, i) => `<article class="aw-card"><button class="aw-thumb" data-image="${i}" aria-label="预览 ${esc(a.filename)}">读取缩略图…</button><strong>${esc(a.filename)}</strong><small>${types[a.imageType]} · ${a.width}×${a.height}<br>${esc(a.skuIds.join("、"))}</small><p>${a.confirmed ? "已确认当前版本" : a.excluded ? "未采用当前版本" : "待确认"}</p><button data-confirm="${i}" ${!online || pending ? "disabled" : ""}>${a.confirmed ? "取消采用" : "确认此图"}</button></article>`).join("")}</div>`
          : "<p>尚无已识别成品。请保存至绑定目录并扫描。</p>",
      );
      add(
        "readiness",
        "图片就绪检查",
        `<ul>${v.readiness.generic.reasons.map((r) => `<li>${esc(r)}</li>`).join("") || "<li>通用图片条件满足</li>"}</ul><p>${v.readiness.stale ? "当前文件未重新核验；历史结果不用于发布。" : "当前扫描有效。"}</p><p>ERP楽天图片条件：${esc(v.readiness.rakuten.reasons.join("；") || "满足")}</p><p>图片检查不代表商品资料、店铺或发布授权已通过。建议按实际商品补充详情，不强制营销图数量。</p>`,
        v.readiness.generic.ready
          ? v.readiness.stale
            ? "上次已就绪"
            : "已就绪"
          : "未就绪",
      );
      add(
        "confirm",
        "图片确认",
        `<p>确认前再次读取实际文件，版本或SKU关联改变时拒绝本次确认。采用图片不授权发布。</p><button data-confirm-all ${!online || pending || !assets.length ? "disabled" : ""}>确认本组当前版本</button>`,
        pending ? "核验处理中" : "",
      );
    }
    add(
      "history",
      "修改记录 / Connector处理状态",
      `<ul>${p.requests.map((r) => `<li>${stamp(r.created_at)} · ${r.kind === "scan" ? "扫描" : "确认核验"} · ${esc(r.status)} ${esc(r.result?.error || "")}</li>`).join("")}</ul><ul>${p.events.map((e) => `<li>${stamp(e.created_at)} · ${esc(e.actor_id)} · ${esc(e.action)}</li>`).join("") || "<li>暂无操作记录</li>"}</ul>`,
    );
    const shared = createAssessmentModules({
      panel,
      modules,
      key: "image-production:" + scope,
      on,
      attribute: "imageModule",
    });
    const sourceBody = panel.querySelector("[data-source-assets]");
    if (sourceBody && p.selectionId)
      void (async () => {
        try {
          const r = await aioneApi(
            "/api/v1/selection-workspace/records/" +
              encodeURIComponent(p.selectionId),
            { signal },
          );
          if (
            signal.aborted ||
            serial !== detailSerial ||
            !sourceBody.isConnected
          )
            return;
          const grouped = [
            ["采购与商品图片", r.assets],
            ["样品实拍", r.sampleAssets],
            ["市场调研", r.marketAssets],
          ];
          const all = [];
          sourceBody.innerHTML = grouped
            .map(
              ([name, rows]) =>
                `<h4>${name}</h4><div class="aw-grid aw-images">${
                  (rows || [])
                    .filter((a) => a.content_type?.startsWith("image/"))
                    .map((a) => {
                      const i = all.push(a) - 1;
                      return `<article class="aw-card"><button class="aw-thumb" data-source-image="${i}" aria-label="查看原始资料 ${esc(a.filename)}">读取缩略图…</button><small>${esc(a.filename)}</small></article>`;
                    })
                    .join("") || "<p>未提供</p>"
                }</div>`,
            )
            .join("");
          const tasks = all.map((a, i) => ({
            p: { ...p, itemCode: p.selectionId },
            a,
            el: sourceBody.querySelector(`[data-source-image="${i}"]`),
          }));
          for (const { el } of tasks)
            on(
              el,
              "click",
              act(() =>
                sourceImages.lightbox(p, Number(el.dataset.sourceImage), all),
              ),
            );
          await sourceImages.loadThumbs(tasks);
        } catch (e) {
          if (sourceBody.isConnected && !signal.aborted)
            sourceBody.textContent = "原始资料读取失败：" + e.message;
        }
      })();
    shared.details.forEach(
      (d, i) =>
        (d.querySelector("[data-module-summary]").textContent =
          modules[i].summary),
    );
    content.querySelector("[data-summary]").innerHTML =
      `<h3>${modes[scope]}</h3><p>制作方式：${modes[v.mode]}</p><p>制作进度：${progress[v.progress]}</p><p>成品数量：${assets.length}</p><p>图片确认：${assets.filter((a) => a.confirmed).length}/${assets.length}</p><p>通用就绪：${v.readiness.generic.ready ? (v.readiness.stale ? "上次已就绪" : "已就绪") : "未就绪"}</p><p>${esc(connection(p.sync))}</p><p>图片确认不改变发布授权。本阶段不提供正式发布。</p>`;
    const enqueue = async (kind, selected) => {
      await api(endpoint + "/" + kind, "POST", {
        requestKey: crypto.randomUUID(),
        ...(selected
          ? {
              generation: scan.generation,
              files: selected.map((a) => ({
                id: a.id,
                sha256: a.sha256,
                key: a.confirmationKey,
              })),
            }
          : {}),
      });
      await load();
    };
    panel.querySelectorAll('[name="image-mode"]').forEach((r) =>
      on(
        r,
        "change",
        act(async () => {
          await api(endpoint + "/mode", "PUT", {
            mode: r.value,
            version: v.version,
          });
          await load();
        }),
      ),
    );
    on(
      panel.querySelector("[data-copy]"),
      "click",
      act(() => navigator.clipboard.writeText(scan.folder)),
    );
    on(
      panel.querySelector("[data-scan]"),
      "click",
      act(() => enqueue("scans")),
    );
    on(
      panel.querySelector("[data-confirm-all]"),
      "click",
      act(() =>
        enqueue(
          "confirmations",
          assets.filter((a) => !a.excluded),
        ),
      ),
    );
    panel.querySelectorAll("[data-confirm]").forEach((b) =>
      on(
        b,
        "click",
        act(async () => {
          const a = assets[Number(b.dataset.confirm)];
          if (a.confirmed) {
            await api(
              endpoint + "/confirmations/" + encodeURIComponent(a.id),
              "DELETE",
              { version: v.version },
            );
            await load();
          } else await enqueue("confirmations", [a]);
        }),
      ),
    );
    panel.querySelectorAll("[data-image]").forEach((b) =>
      on(
        b,
        "click",
        act(() => images.lightbox(p, Number(b.dataset.image), assets)),
      ),
    );
    if (online)
      void images.loadThumbs(
        [...(representativeControl?[{p,a:representative,el:representativeControl}]:[]),...assets.flatMap((a, i) => {
          const el = panel.querySelector(`[data-image="${i}"]`);
          return el ? [{ p, a, el }] : [];
        })],
      ).then(()=>{
        if(representativeControl?.isConnected && representativeControl.querySelector('img'))syncWorkspaceRepresentativeImage(base.pageHeader,representativeControl);
      });
    else
      panel
        .querySelectorAll("[data-image]")
        .forEach((b) => (b.textContent = "离线 · 图片待读取"));
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => void act(load)(), pending ? 3000 : 30000);
  }
  await act(load)();
}
