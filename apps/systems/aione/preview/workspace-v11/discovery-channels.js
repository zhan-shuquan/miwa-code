import {channels} from './channels.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Original channel catalogue, shared by the persistent and legacy workspace.
export function mountDiscoveryChannels(host,{modal,onAdd}) {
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
          onAdd(b.dataset.channel);
        }),
    );
}
