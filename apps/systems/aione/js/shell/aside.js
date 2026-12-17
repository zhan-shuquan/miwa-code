// Desktop opt-in content in the existing Shell host. Legacy three-state callers
// remain compatibility-only; other pages keep their existing hidden Aside.
let active, initialized = false;
function reset() {
  active?.dispose();
  const host = document.getElementById('aside-host');
  if (host) { host.replaceChildren(); host.hidden = true; host.style.removeProperty('display'); }
  const body = document.querySelector('.app-body');
  body?.removeAttribute('data-context-panel');
  body?.removeAttribute('data-aside-state');
  body?.classList.remove('has-aside');
}
export function mountAsideContent({element, title, key, personId}) {
  const host = document.getElementById('aside-host'), body = document.querySelector('.app-body');
  if (!host || !body || !element.parentNode || !personId) return () => {};
  reset();
  const anchor = document.createComment('context-content-home');
  element.before(anchor);
  const shell = document.createElement('section');
  shell.className = 'context-aside-shell'; shell.setAttribute('data-contextual-aside', '');
  const head = document.createElement('header'); head.className = 'context-aside-head';
  const heading = document.createElement('h2'); heading.textContent = title;
  const toggle = document.createElement('button'); toggle.type = 'button'; toggle.dataset.contextToggle = '';
  const content = document.createElement('div'); content.className = 'context-aside-body'; content.id = 'context-aside-content';
  toggle.setAttribute('aria-controls', content.id); head.append(heading, toggle); shell.append(head, content); host.append(shell);
  const storageKey = 'aione:aside:' + personId + ':' + key;
  let collapsed = false, disposed = false;
  try { collapsed = localStorage.getItem(storageKey) === 'collapsed'; } catch { /* optional preference */ }
  const desktop = window.matchMedia('(min-width:1100px)');
  function apply() {
    if (disposed) return;
    if (!anchor.isConnected) { dispose(); return; }
    if (!desktop.matches) {
      anchor.after(element); host.hidden = true; body.removeAttribute('data-context-panel'); return;
    }
    content.append(element); host.hidden = false;
    body.dataset.contextPanel = collapsed ? 'collapsed' : 'expanded';
    content.hidden = collapsed; heading.hidden = collapsed;
    toggle.textContent = collapsed ? '‹' : '›';
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.setAttribute('aria-label', (collapsed ? '展开' : '收起') + title);
    toggle.title = toggle.getAttribute('aria-label');
    host.style.setProperty('--context-top', (document.getElementById('desktop-header-host')?.getBoundingClientRect().height || 0) + 'px');
  }
  function setCollapsed(value) {
    collapsed = value;
    try { localStorage.setItem(storageKey, collapsed ? 'collapsed' : 'expanded'); } catch { /* optional preference */ }
    apply();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    desktop.removeEventListener('change', apply); resize?.disconnect();
    if (anchor.isConnected) anchor.after(element); else element.remove();
    anchor.remove(); shell.remove(); host.hidden = true; body.removeAttribute('data-context-panel');
    if (active?.dispose === dispose) active = null;
  }
  const header = document.getElementById('desktop-header-host');
  const resize = header ? new ResizeObserver(apply) : null;
  resize?.observe(header);
  toggle.onclick = () => setCollapsed(!collapsed);
  desktop.addEventListener('change', apply);
  active = {dispose, open: () => setCollapsed(false), close: () => setCollapsed(true)};
  apply();
  return dispose;
}
export function initAside() {
  reset();
  window.AIONEContextAside = Object.freeze({setContext() {}, open: () => active?.open(), close: () => active?.close()});
  if (!initialized) {
    window.addEventListener('aione:page-aside-context', reset);
    window.addEventListener('hashchange', reset);
    initialized = true;
  }
  return true;
}
