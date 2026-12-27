// Phase 1 UI acceptance only. Keep the existing shell and work services intact.
const frameId = "aione-work-v11-frame";
const styleId = "aione-work-v11-shell-style";

export function mountWorkHomeV11(host) {
  if (!host) throw new Error("Work Home host missing");
  if (!document.getElementById(styleId)) {
    const sheet = document.createElement("style");
    sheet.id = styleId;
    sheet.textContent = `
      .app-body:has(#${frameId}) { display: flex !important; min-width: 0 !important; gap: 0 !important; }
      .app-body:has(#${frameId}) > #sidebar-host,
      .app-body:has(#${frameId}) > #aside-host { display: none !important; }
      .app-body:has(#${frameId}) > .app-main,
      .app-main:has(#${frameId}) > #app-main-host {
        flex: 1 1 auto !important; width: 100% !important; max-width: none !important;
        min-width: 0 !important; padding: 0 !important; margin: 0 !important;
      }
      #${frameId} { display: block; width: 100%; border: 0; min-height: 320px; background: #f8f8f5; }
    `;
    document.head.append(sheet);
  }
  const frame = document.createElement("iframe");
  frame.id = frameId;
  frame.title = "AIONE 个人工作之家 V1.1 交互预览";
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox");
  frame.src = new URL("../../pages/work-home/v11-preview.html", import.meta.url).href;
  host.replaceChildren(frame);
  const fit = () => {
    if (!frame.isConnected) return;
    const vh = window.visualViewport?.height || window.innerHeight;
    const bottom = document.getElementById("mobile-bottom-host");
    const desktopFooter = document.getElementById("desktop-footer-host");
    const bottomHeight = (bottom?.getBoundingClientRect().height || 0) + (desktopFooter?.getBoundingClientRect().height || 0);
    frame.style.height = Math.max(320, Math.floor(vh - Math.max(0, frame.getBoundingClientRect().top) - bottomHeight)) + "px";
  };
  const resize = new ResizeObserver(fit);
  for (const id of ["desktop-header-host","mobile-topbar-host","mobile-info-host","mobile-bottom-host","desktop-footer-host"]) {
    const elem = document.getElementById(id);
    if (elem) resize.observe(elem);
  }
  window.addEventListener("resize", fit);
  window.visualViewport?.addEventListener("resize", fit);
  const cleanup = new MutationObserver(() => {
    if (frame.isConnected) return;
    resize.disconnect();
    window.removeEventListener("resize", fit);
    window.visualViewport?.removeEventListener("resize", fit);
    cleanup.disconnect();
  });
  cleanup.observe(host, {childList: true});
  requestAnimationFrame(fit);
}
