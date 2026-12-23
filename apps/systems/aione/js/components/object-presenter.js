import {objectActionHtml as actionHtml} from './object-action-controls.js';
import {renderSemanticIcons} from '../config/semantic-icons.js';
/* ========================================
   Object Presenter｜标准对象卡片与列表唯一渲染组件
   支持标准卡片与Rich Media卡片；页面只传字段/数据/动作配置。
======================================== */
const esc = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "'":"&#39;", '"':"&quot;" }[char]));

function valueOf(field, item) {
  if (typeof field.value === "function") return field.value(item);
  return item?.[field.key];
}
// Caller supplies an already authorized, exact related object; no matching or storage here.
export function mountRelatedObject(host,{id,label,imageUrl,href}) {
  if(!host?.isConnected||!id||!href?.startsWith('/#/'))return;
  const target=host.querySelector('[data-related-selection]');
  if(target){const a=document.createElement('a');a.href=href;a.textContent=label;target.replaceWith(a);}
  if(typeof imageUrl!=='string'||! /^(https:\/\/|\/(?!\/))/i.test(imageUrl)||imageUrl.includes('\\'))return;
  host.querySelector('.miwa-related-object-image')?.remove();
  const a=document.createElement('a'),img=document.createElement('img');a.href=href;a.className='miwa-related-object-image';img.src=imageUrl;img.alt='关联选品商品主图';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>a.remove();a.append(img);
  (host.matches('tr')?host.querySelector('td:not(.miwa-table-selection)'):host.querySelector('.miwa-object-card__rich-identity'))?.prepend(a);
}
function htmlOf(field, item) {
  if(field.actions){return field.result?.(item)?`<span class="miwa-object-result">${esc(field.result(item))}</span>`:field.actions.map(a=>actionHtml(a,item)).join('');}
  if(field.link){const href=field.link(item);const label=esc(valueOf(field,item)??'—');return /^https?:\/\//i.test(href||'')?`<span class="miwa-table-source"><span title="${label}">${label}</span><a href="${esc(href)}" title="${esc(href)}" aria-label="打开原始商品页面" target="_blank" rel="noopener noreferrer"><span data-icon="external"></span></a></span>`:label;}
  if (typeof field.renderHtml === "function") return field.renderHtml(item);
  return esc(valueOf(field, item) ?? "—");
}
function visualHtml(item, options, title) {
  const image = options.image?.(item) || item.image || item.imageUrl || item.representativeImage?.url || "";
  if (image) return `<img src="${esc(image)}" alt="${esc(title)}" loading="lazy">`;
  const visual = options.visual?.(item) ?? String(title).slice(0, 2);
  return String(visual ?? "");
}

// Existing source fields projected into inline links; shared by card and list.
export function objectSourceLinksHtml(links=[]) {
  return '<span class="miwa-object-source-links">'+links.filter(link=>/^https?:\/\//i.test(link.href||'')).map(link=>`<a href="${esc(link.href)}" target="_blank" rel="noopener noreferrer" data-source-role="${esc(link.role||'source')}" data-tooltip="${esc(link.hint||link.label)}">${esc(link.label)} ↗</a>`).join(' · ')+'</span>';
}
// Opt-in action presentation of the same object and action renderer.
function actionCardHtml(item, options={}) {
  const title=options.title?.(item)||item.id,source=options.sourceHref?.(item),error=options.error?.(item),guidance=String(options.guidance?.(item)||'').trim();
  return `<article class="miwa-object-card miwa-object-card--action" data-object-id="${esc(item.id)}">
    <header><h3>${esc(title)}</h3>${(options.headerActions||[]).map(a=>actionHtml(a,item)).join('')}</header>
    <div class="miwa-object-card__rich-identity">${item.title?`<p class="miwa-action-name">${esc(item.title)}</p>`:''}</div>
    <div class="miwa-action-context">${objectSourceLinksHtml(options.sourceLinks?.(item)||(source?[{href:source,label:'原商品',hint:'查看原始发现商品'}]:[]))}<span class="miwa-object-card__state">${esc(options.state?.(item)||'')}</span></div>
    ${error?`<p class="miwa-action-error" role="alert">${esc(error)}</p>`:''}
    <footer>${(options.actions||[]).map(a=>actionHtml(a,item)).join('')}${options.awaitRelated?.(item)?'<span data-related-primary></span>':''}</footer>
    ${guidance?`<details class="miwa-action-guide"><summary>操作方法</summary><p>${esc(guidance)}</p></details>`:''}
  </article>`;
}
function renderRichCard(item, options = {}) {
  const fields = Array.isArray(options.fields) ? options.fields : [];
  const metaFields = Array.isArray(options.metaFields) ? options.metaFields : [];
  const actions = Array.isArray(options.actions) ? options.actions : [];
  const title = options.title?.(item) ?? item.name ?? item.title ?? "未命名";
  const type = options.type?.(item) ?? item.type ?? options.objectName ?? "对象";
  const state = options.state?.(item) ?? item.state ?? item.status ?? "待确认";
  const href = options.sourceHref?.(item);
  const sourceLink = content => href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${content}</a>` : content;
  const goal = options.goal?.(item) || "";
  const result = options.result?.(item) || null;
  return `<article class="miwa-object-card miwa-object-card--rich-media${options.density === 'compact' ? ' miwa-object-card--compact' : ''}${options.naturalHeight?' miwa-object-card--natural':''}${options.focusId && String(options.focusId) === String(item.id) ? " is-focused" : ""}" data-object-id="${esc(item.id || "")}">
    <header class="miwa-object-card__rich-head"><h3 title="${esc(title)}">${sourceLink(esc(title))}</h3>${href ? `<a class="miwa-object-card__source-icon" href="${esc(href)}" target="_blank" rel="noopener noreferrer" title="打开原商品链接" aria-label="打开原商品链接">↗</a>` : ""}${options.hideState?"":`<span class="miwa-object-card__state">${esc(state)}</span>`}${(options.headerActions||[]).map(a=>actionHtml(a,item)).join("")}</header>
    <div class="miwa-object-card__rich-identity${options.adaptiveFields?' miwa-object-fields--adaptive':''}">
      ${options.media===false || (options.hideMissingImage && !options.image?.(item)) ? "" : `<div class="miwa-object-card__rich-visual">${sourceLink(visualHtml(item, options, title))}</div>`}
      <div class="miwa-object-card__rich-meta">
        <span class="miwa-object-card__type">${esc(type)}</span>
        ${metaFields.filter(field=>!field.visible || field.visible(item)).map((field) => `<div class="${field.wrap?'miwa-object-field--wrap':''}"><span>${esc(field.label || "")}</span><strong title="${esc(valueOf(field, item) ?? "")}">${htmlOf(field, item)}</strong></div>`).join("")}
      </div>
    </div>
    ${goal ? `<div class="miwa-object-card__goal"><strong>目标：</strong><span>${esc(goal)}</span></div>` : ""}
    ${fields.length ? `<div class="miwa-object-card__facts">${fields.map((field) => `<div><span>${esc(field.label)}</span><strong title="${esc(valueOf(field, item) ?? "")}">${esc(valueOf(field, item) ?? "—")}</strong></div>`).join("")}</div>` : ""}
    ${result ? `<div class="miwa-object-card__result is-${esc(result.tone || "neutral")}"><span>${esc(result.label || "待形成")}</span>${result.reason ? `<p><strong>判断依据：</strong>${esc(result.reason)}</p>` : ""}</div>` : ""}
    ${options.resultLabel?.(item)?`<footer><span class="miwa-object-result">${esc(options.resultLabel(item))}</span></footer>`:actions.length ? `<footer>${actions.map((action) => actionHtml(action, item)).join("")}</footer>` : ""}
  </article>`;
}

// Inherited compact product layout: identity, square image, title, facts, actions.
// The presenter owns markup; domains supply existing fields and authorized actions.
function productCardHtml(item,options={}) {
  const href=options.href?.(item)||'',title=options.title?.(item)||item.title||'';
  const link=(content,cls='')=>href?`<a class="${cls}" href="${esc(href)}">${content}</a>`:`<span class="${cls}" title="认领后进入完整选品工作台">${content}</span>`;
  const work=options.business?.(item);
  const split=work?.layout==='media-aside';
  const metrics=work?`<div class="miwa-object-business__metrics${work.metricsColumns===2?' miwa-object-business__metrics--two':''}">${(work.metrics||[]).map(m=>`<div title="${esc(m.label+'：'+(m.value??'—'))}"><span>${esc(m.label)}</span><strong>${esc(m.value??'—')}</strong></div>`).join('')}</div>`:'';
  const business=work?`<div class="miwa-object-business">
    ${split?'':work.subtitle ? `<div class="miwa-object-business__identity">${esc(work.subtitle)}</div>` : `<div class="miwa-object-business__identity"><span>${esc(work.identifierLabel)}</span><strong>${esc(work.identifier)}</strong><span>${esc(work.origin||'')}</span></div>`}
    <div class="miwa-object-business__relations">${(work.relations||[]).map(f=>`<div><span>${f.href?`<a href="${esc(f.href)}">${esc(f.label)} ↗</a>`:esc(f.label)}</span><span>${f.url&&/^https?:\/\//i.test(f.url)?`<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.channel||'未记录')} ↗</a>`:esc(f.channel||'')}</span><span title="${esc(f.detail||'')}">${esc(f.person||'未记录')}</span><span class="miwa-object-business__relation-actions">${(f.actions||[]).map(a=>actionHtml(a,item)).join('')}</span></div>`).join('')}</div>
    ${businessModulesHtml(work,work.readOnly?'':href)}
    ${work.channelsHtml||''}
    ${split?'':metrics}
    <div class="miwa-object-business__time">${esc(work.time||'')}${work.relatedHref?` · <a href="${esc(work.relatedHref)}">原选品记录 ↗</a>`:''}</div></div>`:'';
  const visual=options.mediaAction?`<button class="sp-image" type="button" data-object-action="${esc(options.mediaAction)}" data-object-id="${esc(item.id)}" aria-label="查看商品图片">${visualHtml(item,options,title)}</button>`:link(visualHtml(item,options,title),"sp-image");
  const titleHtml=`<h3 title="${esc(title)}">${link(esc(title))}</h3>`;
  const intro=split?`<div class="miwa-object-card__media-aside">${visual}<div class="miwa-object-card__media-facts">${titleHtml}<div class="miwa-object-business__subtitle" title="${esc(work.subtitle)}">${esc(work.subtitle)}</div>${metrics}</div></div>`:visual+titleHtml;
  return `<article class="miwa-object-card sw-card sp-card${work?' miwa-object-card--business':''}${split?' miwa-object-card--media-aside':''}" data-object-id="${esc(item.id)}"><header class="sp-card-top">${link(esc(options.number?.(item)||item.id))}${href?`<a href="${esc(href)}" aria-label="${esc(options.detailLabel||'进入选品工作台')}">↗</a>`:""}</header>${intro}${business||`<div class="sp-facts">${(options.metaFields||[]).filter(f=>!f.visible||f.visible(item)).map(f=>`<span>${esc(f.label)} ${htmlOf(f,item)}</span>`).join('')}</div>`}<footer class="sw-toolbar">${(options.actions||[]).map(a=>actionHtml(a,item)).join('')}</footer></article>`;
}

// Both object views consume the same domain projection and original tab links.
export function businessModulesHtml(work,href='') {
 return `<div class="miwa-object-business__modules${(work.modules||[]).some(m=>m.action)?" miwa-object-business__modules--interactive":""}">${(work.modules||[]).map(m=>m.action?`<button type="button" class="is-${esc(m.tone||'neutral')}" data-object-action="${esc(m.action)}" data-object-id="${esc(work.objectId)}" data-module="${esc(m.key)}" aria-label="${esc(m.label+'：'+m.status)}" title="${esc(m.status)}"><span data-icon="${esc(m.icon||'info')}" aria-hidden="true"></span>${esc(m.label)}</button>`:`<a class="is-${esc(m.tone||'neutral')}" ${href?`href="${esc(href+'&tab='+m.key)}"`:''} aria-label="${esc(m.label+'：'+m.status)}" title="${esc(m.status+(m.detail?' · '+m.detail:''))}"><span aria-hidden="true">${m.status.startsWith('无需')?'−':({success:'✓',warning:'◐',danger:'!'})[m.tone]||'○'}</span>${esc(m.label)}</a>`).join('')}</div>`;
}

function standardCardHtml(item, options = {}) {
  const fields = Array.isArray(options.fields) ? options.fields : [];
  const actions = Array.isArray(options.actions) ? options.actions : [];
  const title = options.title?.(item) ?? item.name ?? item.title ?? "未命名";
  const type = options.type?.(item) ?? item.type ?? options.objectName ?? "对象";
  const state = options.state?.(item) ?? item.state ?? item.status ?? "待确认";
  const summary = options.summary?.(item) || "";
  return `<article class="miwa-object-card${options.focusId && String(options.focusId) === String(item.id) ? " is-focused" : ""}" data-object-id="${esc(item.id || "")}">
    <header><div class="miwa-object-card__identity"><span class="miwa-object-card__visual">${visualHtml(item, options, title)}</span><div><span class="miwa-object-card__type">${esc(type)}</span><h3>${esc(title)}</h3></div></div><span class="miwa-object-card__state">${esc(state)}</span></header>
    ${fields.length ? `<div class="miwa-object-card__facts">${fields.map((field) => `<div><span>${esc(field.label)}</span><strong title="${esc(valueOf(field, item) ?? "")}">${esc(valueOf(field, item) ?? "—")}</strong></div>`).join("")}</div>` : ""}
    ${summary ? `<p class="miwa-object-card__summary">${esc(summary)}</p>` : ""}
    ${actions.length ? `<footer>${actions.map((action) => actionHtml(action, item)).join("")}</footer>` : ""}
  </article>`;
}

export function renderObjectCards(host, items = [], options = {}) {
  if (!host) return;
  const groups = Array.isArray(options.groups) && options.groups.length ? options.groups : null;
  const renderCard = (item) => options.variant === "action" ? actionCardHtml(item,options) : options.variant === "product" ? productCardHtml(item, options) : options.variant === "rich-media" ? renderRichCard(item, options) : standardCardHtml(item, options);
  if (groups) {
    host.innerHTML = groups.map((group) => `<div class="miwa-object-group-heading"><strong>${esc(group.label || "未分组")}</strong><span>${Number(group.items?.length || 0)}</span></div>${(group.items || []).map(renderCard).join("")}`).join("");
    if(host.querySelectorAll)renderSemanticIcons(host);return;
  }
  host.innerHTML = items.map(renderCard).join("");
  if(host.querySelectorAll)renderSemanticIcons(host);
}

export function renderObjectList(head, body, items = [], options = {}) {
  if (!head || !body) return;
  const fields = Array.isArray(options.fields) ? options.fields : [];
  const actions = Array.isArray(options.actions) ? options.actions : [];
  const selection=!!options.selectionColumn,controlled=options.density==='compact';
  const table=head.closest?.('table');table?.classList.toggle('miwa-object-table--controlled',controlled);
  table?.querySelector('colgroup')?.remove();
  if(controlled&&table){const cols=document.createElement('colgroup');const widths=[...(selection?[32]:[]),...fields.map(f=>Number(f.width)||100),...(actions.length?[options.actionWidth||156]:[])];cols.innerHTML=widths.map(w=>`<col style="width:${w}px">`).join('');table.prepend(cols);table.style.minWidth=widths.reduce((a,b)=>a+b,0)+'px';}
  const columnCount = fields.length + (actions.length ? 1 : 0)+(selection?1:0);
  const rowHtml = (item) => `<tr data-object-id="${esc(item.id || "")}" class="${esc(options.rowClass?.(item) || "")}">${selection ? '<td class="miwa-table-selection" data-table-selection></td>' : ""}${fields.map((field) => `<td class="${esc(field.className || "")}" title="${esc(field.fullValue?.(item) ?? valueOf(field,item) ?? "")}">${field.visible&&!field.visible(item)?"—":htmlOf(field, item)}</td>`).join("")}${actions.length ? `<td class="miwa-table-actions"><div>${actions.map((action) => actionHtml(action, item)).join("")}</div></td>` : ""}</tr>`;
  head.innerHTML = `<tr>${selection ? '<th class="miwa-table-selection" aria-label="选择"></th>' : ""}${fields.map((field) => `<th class="${esc(field.className||'')}">${esc(field.label)}</th>`).join("")}${actions.length ? '<th class="miwa-table-actions">操作</th>' : ""}</tr>`;
  const groups = Array.isArray(options.groups) && options.groups.length ? options.groups : null;
  body.innerHTML = groups
    ? groups.map((group) => `<tr class="miwa-object-group-row"><td colspan="${columnCount}"><strong>${esc(group.label || "未分组")}</strong><span>${Number(group.items?.length || 0)}</span></td></tr>${(group.items || []).map(rowHtml).join("")}`).join("")
    : items.map(rowHtml).join("");
  if(body.querySelectorAll)renderSemanticIcons(body);
}

export function objectChannelSummaryHtml({objectId,totalLabel,items=[],compact=false,detail=''}) {
 return `<button type="button" class="miwa-object-channel-summary${compact?' miwa-object-channel-summary--compact':''}" data-object-action="channels" data-object-id="${esc(objectId)}" aria-label="销售渠道：${esc(totalLabel)}，展开全部店铺" title="${esc(detail)}"><span class="miwa-object-channel-summary__heading"><span>销售渠道</span><strong>${esc(totalLabel)}</strong><span aria-hidden="true">⌄</span></span>${compact?'':`<span class="miwa-object-channel-summary__platforms">${items.map(v=>`<span>${esc(v)}</span>`).join('')}</span>`}</button>`;
}
