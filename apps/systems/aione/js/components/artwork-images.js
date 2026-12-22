const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function createArtworkImages({
  api,
  signal,
  base,
  on,
  readImage,
  source = false,
  imageLabel = null,
}) {
  const urls = new Set();
  const thumbnails = new Map();
  signal.addEventListener("abort", () => urls.forEach(URL.revokeObjectURL), {
    once: true,
  });
  async function image(p, a, variant = "thumbnail") {
    if (readImage) {
      const result = await readImage(p, a, variant);
      if (signal.aborted) {
        URL.revokeObjectURL(result.url);
        throw new DOMException("Aborted", "AbortError");
      }
      urls.add(result.url);
      return result;
    }
    const path = `/products/${encodeURIComponent(p.itemCode)}/images/${encodeURIComponent(a.id)}?variant=${variant}`;
    const began = performance.now();
    let meta;
    for (let n = 0; n < 30; n++) {
      meta = await api(path);
      if (!meta.pending) break;
      await new Promise((resolve, reject) => {
        const timer = setTimeout(done, 1500);
        function done() {
          signal.removeEventListener("abort", cancel);
          resolve();
        }
        function cancel() {
          clearTimeout(timer);
          reject(new DOMException("Aborted", "AbortError"));
        }
        signal.addEventListener("abort", cancel, { once: true });
      });
    }
    if (!meta?.sha256) throw Error("图片仍在读取，请稍后重试");
    if (
      !Number.isInteger(meta.size) ||
      meta.size < 1 ||
      meta.size > 20 * 1024 * 1024 ||
      meta.chunkBytes !== 262144 ||
      !["image/jpeg", "image/png", "image/webp"].includes(meta.contentType)
    )
      throw Error("图片读取响应无效");
    const parts = [];
    for (let part = 0; part * meta.chunkBytes < meta.size; part++) {
      const chunk = await api(path + "&part=" + part);
      parts.push(Uint8Array.from(atob(chunk.base64), (c) => c.charCodeAt(0)));
    }
    const blob = new Blob(parts, { type: meta.contentType }),
      digest = Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()),
        ),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
    if (blob.size !== meta.size || digest !== meta.sha256)
      throw Error("图片校验失败，请重新读取");
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    const url = URL.createObjectURL(blob);
    urls.add(url);
    return { url, ms: Math.round(performance.now() - began), size: blob.size };
  }
  async function loadThumbs(tasks) {
    const keys = new Set(
      tasks.map(({ p, a }) => `${p.itemCode}:${a.id}:${a.sha256}`),
    );
    for (const [key, pending] of thumbnails) {
      if (!keys.has(key)) {
        thumbnails.delete(key);
        void pending.then(
          (r) => {
            URL.revokeObjectURL(r.url);
            urls.delete(r.url);
          },
          () => {},
        );
      }
    }
    let index = 0;
    await Promise.all(
      Array.from({ length: Math.min(3, tasks.length) }, async () => {
        while (index < tasks.length && !signal.aborted) {
          const task = tasks[index++];
          if (!task.el.isConnected) continue;
          try {
            const key = `${task.p.itemCode}:${task.a.id}:${task.a.sha256}`;
            if (!thumbnails.has(key))
              thumbnails.set(
                key,
                image(task.p, task.a).catch((e) => {
                  thumbnails.delete(key);
                  throw e;
                }),
              );
            const r = await thumbnails.get(key);
            if (!task.el.isConnected) continue;
            task.el.innerHTML = `<img alt="${esc(task.a.filename)}" src="${r.url}">`;
            task.el.dataset.loadMs = r.ms;
            task.el.dataset.bytes = r.size;
          } catch (e) {
            if (!signal.aborted && task.el.isConnected) {
              task.el.textContent = "图片暂不可用";
              task.el.title = e.message;
            }
          }
        }
      }),
    );
  }
  async function lightbox(p, start, assets) {
    const dialog = document.createElement("dialog");
    dialog.className = "aw-dialog";
    base.portal.append(dialog);
    let index = start,
      version = 0,
      currentUrl;
    dialog.innerHTML = `<header><strong></strong><button data-close aria-label="关闭预览">×</button></header><div class="aw-big"></div><p class="aw-image-state" role="status"></p><footer><button data-prev>上一张</button><button data-original>查看原图</button><button data-next>下一张</button></footer>`;
    const show = async (original = false) => {
      const token = ++version,
        a = assets[index];
      dialog.querySelector("strong").textContent =
        `${p.itemCode} · ${a.filename}`;
      dialog.querySelector(".aw-image-state").textContent =
        `${imageLabel || (source ? "采购／样品原始资料" : a.confirmed ? "已确认当前版本" : "待确认")} · ${original ? "正在读取原图" : "正在读取预览"}`;
      dialog.querySelector("[data-prev]").disabled = index === 0;
      dialog.querySelector("[data-next]").disabled =
        index === assets.length - 1;
      try {
        const r = await image(p, a, original ? "original" : "preview");
        if (token !== version || !dialog.open) {
          URL.revokeObjectURL(r.url);
          urls.delete(r.url);
          return;
        }
        if (currentUrl) {
          URL.revokeObjectURL(currentUrl);
          urls.delete(currentUrl);
        }
        currentUrl = r.url;
        dialog.querySelector(".aw-big").innerHTML =
          `<img src="${r.url}" alt="${esc(a.filename)}">`;
        dialog.querySelector(".aw-image-state").textContent =
          `${imageLabel || (source ? "采购／样品原始资料" : a.confirmed ? "已确认当前版本" : "待确认")} · ${original ? (source ? "资料原图" : "ERP高清原图") : "预览"}`;
      } catch (e) {
        if (token === version && !signal.aborted)
          dialog.querySelector(".aw-image-state").textContent = e.message;
      }
    };
    on(dialog.querySelector("[data-close]"), "click", () => dialog.close());
    const move = (delta) => {
      const next = index + delta;
      if (next >= 0 && next < assets.length) {
        index = next;
        void show();
      }
    };
    on(dialog.querySelector("[data-prev]"), "click", () => move(-1));
    on(dialog.querySelector("[data-next]"), "click", () => move(1));
    on(dialog.querySelector("[data-original]"), "click", () => void show(true));
    on(dialog, "keydown", (e) => {
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "ArrowRight") move(1);
    });
    on(dialog, "close", () => {
      version++;
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
        urls.delete(currentUrl);
      }
      dialog.remove();
    });
    signal.addEventListener(
      "abort",
      () => {
        dialog.close();
        dialog.remove();
      },
      { once: true },
    );
    on(dialog, 'click', (event) => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if(event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    on(dialog.querySelector('.aw-big'), 'click', event => { if (event.target.classList.contains('aw-big')) dialog.close(); });
    dialog.showModal();
    await show();
  }

  return { image, loadThumbs, lightbox };
}