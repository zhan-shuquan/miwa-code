import {samplePhotoTools,sampleLightbox} from './sample-photo-tools.js';
import {enhanceSample} from './sample-testing-workspace.js';
import {bindSelectionReport} from './selection-report-actions.js';
import {enhanceMarket} from './market-research-workspace.js';
import {assessmentValue,marketSummary,sampleSummary,safeWebUrl,channelSearch} from '../services/selection-assessment.js';
import {costValue} from '../services/selection-profit-scenario.js';
import {bindFileIntake,fileBase64} from './file-intake.js';

export function createAssessmentWorkspace({root,boot,getRecord,getData,getPricing,ensureDraft,api,imageUrl,onSaved,signal,report,icon,renderIcons}){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const rules=boot.assessmentRules,channels=boot.researchChannels||[],value=assessmentValue(getRecord()||{data:getData()},rules);
 const m=value.market,s=value.sample,on=(e,type,fn)=>e?.addEventListener(type,fn,{signal});
 const guard=fn=>async(...args)=>{try{await fn(...args);}catch(e){report(e.message,true);}};
 const main=root.querySelector('.sw-split').firstElementChild,aside=root.querySelector('.sw-profit');
 root.querySelector('[data-layout-group="market"]')?.remove();root.querySelector('[data-sample-panel]')?.remove();
 const market=document.createElement('section'),sample=document.createElement('section'),summary=document.createElement('section');
 market.className=sample.className='sw-assessment';market.dataset.marketPanel='';sample.dataset.samplePanel='';summary.className='sw-assessment-summary';
 main.append(market,sample);aside.prepend(summary);market.hidden=sample.hidden=summary.hidden=true;
 const option=(options,selected)=>options.map(v=>`<option ${v===selected?'selected':''}>${esc(v)}</option>`).join('');
 const select=(label,key,options,current)=>`<label>${esc(label)}<select data-assess="${key}">${option(options,current)}</select></label>`;
 const input=(label,key,current,type='text')=>`<label>${esc(label)}<input data-assess="${key}" type="${type}" ${type==='number'?'min="0" step="any"':''} value="${esc(current)}"></label>`;
 const fieldset=(title,body)=>`<section class="sw-card"><h3>${esc(title)}</h3>${body}</section>`;
 const uploads=kind=>`<div class="sw-assessment-drop" data-files-zone="${kind}" tabindex="0"><button type="button" data-add-files="${kind}">添加资料</button><span>上传、粘贴或拖拽 · 图片、PDF等附件</span><input type="file" data-files-input="${kind}" accept="image/png,image/jpeg,image/webp,.pdf,.xlsx,.docx,.txt,.csv" multiple hidden><div class="sw-assessment-assets" data-files="${kind}"></div></div>`;
 const platformOptions=selected=>`<option value="">待补充</option>`+channels.map(c=>`<option value="${esc(c.channel_code)}" ${selected===c.channel_code?'selected':''}>${esc(c.channel_name)}</option>`).join('')+(selected&&!channels.some(c=>c.channel_code===selected)?`<option selected value="${esc(selected)}">${esc(selected)}（历史）</option>`:'');
 market.innerHTML=fieldset('调研平台',`<div class="sw-assessment-platforms">${channels.map(c=>`<label><input type="checkbox" data-channel="${esc(c.channel_code)}" ${m.platforms.includes(c.channel_code)?'checked':''}><span class="sw-platform-icon">${esc(c.icon_text||c.channel_name.slice(0,1))}</span>${esc(c.channel_name)}</label>`).join('')||'<span>ERP尚未配置调研平台</span>'}</div><div class="sw-assessment-keyword">${input('市场调研关键词','market.keyword',m.keyword)}<div data-search-links></div></div>`)+
 fieldset('竞品资料',`<div class="sw-assessment-table"><table><thead><tr>${['参考图片','销售平台','商品链接','售价（JPY）','评价数量','操作'].map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody data-competitors></tbody></table></div><button type="button" data-add-competitor>添加竞品</button>`)+
 fieldset('市场参考资料',uploads('market'))+
 fieldset('市场分析与选品依据',`<div class="sw-assessment-grid">${select('市场需求','market.demand',rules.demand,m.demand)}${select('竞争程度','market.competition',rules.competition,m.competition)}${select('推荐结论','market.recommendation',rules.recommendation,m.recommendation)}</div><div class="sw-assessment-platforms">${rules.advantages.map(a=>`<label><input type="checkbox" data-advantage="${esc(a)}" ${m.advantages.includes(a)?'checked':''}>${esc(a)}</label>`).join('')}</div><label>选品依据<textarea data-assess="rationale" rows="2">${esc(value.rationale)}</textarea></label>`);
 let savedValue=JSON.stringify(value);
 let marketEnhancement,sampleEnhancement;
 let active='',fileQueue=Promise.resolve(),marketAssets=getRecord()?.marketAssets||[],sampleAssets=getRecord()?.sampleAssets||[],saveQueue=Promise.resolve();
 const money=v=>v==null?'待补充':'¥'+Number(v).toLocaleString('ja-JP',{maximumFractionDigits:2});
 const line=(label,v)=>`<div class="sw-cost-row"><span>${esc(label)}</span><b>${esc(v)}</b></div>`;
 function refreshSummary(){
  if(active==='sample'&&sampleEnhancement){summary.innerHTML=sampleEnhancement.summary();sampleEnhancement.bindReport(summary);return;}
  if(active==='market'&&marketEnhancement){summary.innerHTML=marketEnhancement.summary();marketEnhancement.bindReport(summary);return;}
  if(active==='market'){
   const stats=marketSummary(m,marketAssets),p=getPricing(),d=getData();
   summary.innerHTML=`<h3>市场调研摘要</h3>${line('竞品数量',stats.count)}${line('市场价格区间',stats.min==null?'待补充':money(stats.min)+'–'+money(stats.max))}${line('竞品平均售价',money(stats.average))}${line('参考资料数量',stats.attachments)}${line('调研结论',stats.conclusion)}<h3>价格竞争力</h3>${line('实际售价',money(Number(d.custom_实际售价)>0?Number(d.custom_实际售价):null))}${line('预计销售总成本',money(costValue(p,'totalCost')))}${line('预计利润',Number(d.custom_实际售价)>0?money(costValue(p,'运营后毛利润')):'待补充')}${line('预计利润率',Number(d.custom_实际售价)>0&&costValue(p,'运营后毛利率')!=null?costValue(p,'运营后毛利率').toFixed(2)+'%':'待补充')}<h3>AI市场分析</h3><button disabled>待启用</button>`;
  }else if(active==='sample'){
   const stats=sampleSummary(s,sampleAssets,rules),d=getData();
   summary.innerHTML=`<h3>样品测试摘要</h3>${line('样品采购状态',s.purchase)}${line('测试结论',s.required?s.result:'无需样品测试')}${line('测试项目完成',stats.done+' / '+stats.total)}<progress max="100" value="${stats.percent}" aria-label="测试进度"></progress>${line('已通过 / 不适用',stats.passed+' / '+stats.na)}${line('异常项目数量',stats.abnormal)}${line('附件数量',stats.attachments)}<h3>商品原始资料</h3>${line('正式商品货号',d.item_code||'待生成')}${line('商品简称',d.item_name||'待补充')}${line('原始净重',d.custom_单个净重g==null?'待补充':d.custom_单个净重g+' g')}${line('SKU数量',d.skus?.length||0)}`;
  }
 }
 const dirty=()=>{root.querySelector('[data-save-state]').textContent='有未保存修改';refreshSummary();};
 function searchLinks(){market.querySelector('[data-search-links]').innerHTML=channels.filter(c=>m.platforms.includes(c.channel_code)).map(c=>`<a target="_blank" rel="noopener noreferrer" href="${esc(channelSearch(c,m.keyword))}" title="${esc(c.search_url_template?'搜索 '+m.keyword:'ERP未配置关键词搜索模板，打开官方入口')}">${esc(c.channel_name)} ${icon('external')}</a>`).join('');renderIcons(market);}
 sampleEnhancement=enhanceSample({panel:sample,s,m,boot,on,dirty,guard,assets:()=>sampleAssets,getRecord,getData,getPricing,save,api,imageUrl,report,uploads,refreshSummary,marketAssets:()=>marketAssets,previewAsset});
 const photoTools=samplePhotoTools({panel:sample,s,on,dirty,guard,upload:enqueueFiles,assets:()=>sampleAssets,api,getRecord,reload:loadAssets});
 for(const panel of [market,sample]){
  on(panel,'input',e=>{const key=e.target.dataset.assess;if(!key)return;const keys=key.split('.');let obj=value;for(const part of keys.slice(0,-1))obj=obj[part];obj[keys.at(-1)]=e.target.type==='number'?(e.target.value===''?null:Number(e.target.value)):e.target.value;dirty();if(key==='market.keyword')searchLinks();});
 }
 on(market,'change',e=>{if(e.target.dataset.channel){m.platforms=[...market.querySelectorAll('[data-channel]:checked')].map(e=>e.dataset.channel);searchLinks();dirty();}if(e.target.dataset.advantage){m.advantages=[...market.querySelectorAll('[data-advantage]:checked')].map(e=>e.dataset.advantage);dirty();}});
 on(sample.querySelector('[data-required]'),'change',e=>{s.required=e.target.value==='true';sample.querySelector('[data-sample-details]').hidden=!s.required;dirty();});
 function previewAsset(asset){if(sampleAssets.some(a=>a.id===asset.id))return guard(()=>sampleLightbox({asset,assets:()=>sampleAssets,s,on,imageUrl,recordId:getRecord().id,root,dirty}))();return guard(async()=>{const url=await imageUrl(getRecord().id,asset.id);const dialog=document.createElement('dialog');dialog.className='sw-image-dialog sw-assessment-dialog';dialog.innerHTML=`<button type="button">关闭</button>${asset.content_type.startsWith('image/')?`<img src="${url}" alt="${esc(asset.filename)}">`:`<iframe title="${esc(asset.filename)}" src="${url}"></iframe><a href="${url}" download="${esc(asset.filename)}">下载 ${esc(asset.filename)}</a>`}`;root.append(dialog);on(dialog.querySelector('button'),'click',()=>dialog.remove());on(dialog,'close',()=>dialog.remove());dialog.showModal();})();}
 async function renderAssets(){
  for(const [kind,assets,panel] of [['market',marketAssets,market],['sample',sampleAssets,sample]]){
   const box=panel.querySelector(`[data-files="${kind}"]`);box.replaceChildren();
   for(const asset of assets){const card=document.createElement('div');card.className='sw-assessment-asset';card.innerHTML=`<button type="button" data-preview>${asset.content_type.startsWith('image/')?`<img alt="${esc(asset.filename)}">`:'查看附件'}</button><small>${esc(asset.filename)}</small><button type="button" data-replace>更换</button><input type="file" data-replace-file hidden accept="image/png,image/jpeg,image/webp,.pdf,.xlsx,.docx,.txt,.csv"><button type="button" data-delete>删除</button>`;box.append(card);if(kind==='market')marketEnhancement?.notes(card,asset);else {sampleEnhancement?.notes(card,asset);photoTools.card(card,asset);}
    if(kind==='sample')for(const [label,offset] of [['前移',-1],['后移',1]]){const button=document.createElement('button');button.type='button';button.textContent=label;card.append(button);on(button,'click',guard(async()=>{const ids=sampleAssets.map(a=>a.id),index=ids.indexOf(asset.id),next=index+offset;if(next<0||next>=ids.length)return;[ids[index],ids[next]]=[ids[next],ids[index]];await api('/records/'+encodeURIComponent(getRecord().id)+'/assets','PUT',{kind,expectedIds:sampleAssets.map(a=>a.id),ids});await loadAssets();}));}
    if(asset.content_type.startsWith('image/'))card.querySelector('img').src=await imageUrl(getRecord().id,asset.id,'thumbnail');
    on(card.querySelector('[data-preview]'),'click',()=>previewAsset(asset));
    on(card.querySelector('[data-replace]'),'click',()=>card.querySelector('[data-replace-file]').click());
    on(card.querySelector('[data-replace-file]'),'change',guard(async e=>{
     const file=e.target.files?.[0];if(!file)return;const linked=(kind==='sample'?[...Object.values(s.checkNotes),...s.customChecks,...Object.values(s.painResults)]:[...m.competitors,...m.painPoints]).filter(c=>c.assetId===asset.id);
     if(kind==='market'&&linked.length&&!file.type.startsWith('image/'))throw Error('竞品参考图请选择图片');
     const added=await enqueueFiles(kind,[file]);const replacement=added[0];if(replacement.id===asset.id)return;
     if(kind==='market' && m.assetNotes[asset.id]){m.assetNotes[replacement.id]={...m.assetNotes[asset.id]};delete m.assetNotes[asset.id];} if(kind==='sample'&&s.assetNotes[asset.id]){s.assetNotes[replacement.id]={...s.assetNotes[asset.id]};delete s.assetNotes[asset.id];} if(linked.length || ['market','sample'].includes(kind)){linked.forEach(c=>c.assetId=replacement.id);dirty();await save();}
     const current=kind==='market'?marketAssets:sampleAssets;
     await api('/records/'+encodeURIComponent(getRecord().id)+'/assets','PUT',{kind,expectedIds:current.map(a=>a.id),...(kind==='sample'?{replace:{from:asset.id,to:replacement.id}}:{}),ids:kind==='sample'?current.filter(a=>a.id!==replacement.id).map(a=>a.id===asset.id?replacement.id:a.id):current.filter(a=>a.id!==asset.id).map(a=>a.id)});await loadAssets();
    }));
    on(card.querySelector('[data-delete]'),'click',guard(async()=>{if((kind==='sample'?[...Object.values(s.checkNotes),...s.customChecks,...Object.values(s.painResults)]:[...m.competitors,...m.painPoints]).some(c=>c.assetId===asset.id))throw Error('请先更换或删除竞品图片关联并保存，再删除参考资料');await api('/records/'+encodeURIComponent(getRecord().id)+'/assets','PUT',{kind,expectedIds:assets.map(a=>a.id),ids:assets.filter(a=>a.id!==asset.id).map(a=>a.id)});if(kind==='sample')delete s.assetNotes[asset.id];await loadAssets();}));
   }
  }refreshSummary();lock();
 }
 async function loadAssets(){const fresh=await api('/records/'+encodeURIComponent(getRecord().id));marketAssets=fresh.marketAssets||[];sampleAssets=fresh.sampleAssets||[];await renderAssets();marketEnhancement?.pains();sampleEnhancement?.refreshAssets();await thumbnails();}
 async function thumbnails(){for(const row of market.querySelectorAll('[data-competitor-row]')){const c=m.competitors.find(c=>c.id===row.dataset.competitorRow),asset=marketAssets.find(a=>a.id===c?.assetId),button=row.querySelector('[data-image-preview]');button.hidden=!asset;if(asset)button.querySelector('img').src=await imageUrl(getRecord().id,asset.id,'thumbnail');}}
 function enqueueFiles(kind,files,competitor){const task=async()=>{await ensureDraft();const results=[];for(const file of files){if(file.size>boot.uploadPolicy.maxBytes)throw Error('附件超过允许大小');if(competitor&&!file.type.startsWith('image/'))throw Error('竞品参考图请选择图片');const added=await api('/records/'+encodeURIComponent(getRecord().id)+'/assets','POST',{kind,filename:file.name,base64:await fileBase64(file)});results.push(added);if(competitor){competitor.assetId=added.id;dirty();}}await loadAssets();return results;};fileQueue=fileQueue.then(task,task);return fileQueue;}
 function renderCompetitors(){
  if(marketEnhancement){marketEnhancement.renderCompetitors();lock();return;}
  market.querySelector('[data-competitors]').innerHTML=m.competitors.map((c,i)=>`<tr data-competitor-row="${esc(c.id)}"><td><button type="button" data-image-preview hidden><img alt="竞品参考图"></button><button type="button" data-image-add>添加／更换</button><input type="file" accept="image/png,image/jpeg,image/webp" hidden data-row-file></td><td><select aria-label="竞品${i+1}销售平台" data-cell="platform">${platformOptions(c.platform)}</select></td><td><div class="sw-assessment-url"><input aria-label="竞品${i+1}商品链接" data-cell="url" type="url" value="${esc(c.url)}"><a ${safeWebUrl(c.url)?`href="${esc(safeWebUrl(c.url))}"`:''} target="_blank" rel="noopener noreferrer" aria-label="打开竞品链接">${icon('external')}</a></div></td><td><input aria-label="竞品${i+1}售价" data-cell="price" type="number" min="0" step="any" value="${esc(c.price)}"></td><td><input aria-label="竞品${i+1}评价数量" data-cell="reviews" type="number" min="0" step="1" value="${esc(c.reviews)}"></td><td><button type="button" data-remove-row>删除</button></td></tr>`).join('');
  for(const row of market.querySelectorAll('[data-competitor-row]')){const c=m.competitors.find(c=>c.id===row.dataset.competitorRow);on(row,'input',e=>{const key=e.target.dataset.cell;if(!key)return;c[key]=['price','reviews'].includes(key)?(e.target.value===''?null:Number(e.target.value)):e.target.value;if(key==='url'){const a=row.querySelector('a');a.removeAttribute('href');if(safeWebUrl(c.url))a.href=safeWebUrl(c.url);}dirty();});
   on(row.querySelector('[data-remove-row]'),'click',()=>{m.competitors=m.competitors.filter(v=>v.id!==c.id);renderCompetitors();dirty();});on(row.querySelector('[data-image-add]'),'click',()=>row.querySelector('[data-row-file]').click());on(row.querySelector('[data-image-preview]'),'click',()=>previewAsset(marketAssets.find(a=>a.id===c.assetId)));
   bindFileIntake({zone:row.querySelector('td'),input:row.querySelector('[data-row-file]'),signal,onFiles:guard(files=>enqueueFiles('market',files.slice(0,1),c))});
  }renderIcons(market);guard(thumbnails)();lock();
 }
 on(market.querySelector('[data-add-competitor]'),'click',()=>{m.competitors.push(marketEnhancement.newCompetitor());renderCompetitors();dirty();});
 for(const [kind,panel] of [['market',market],['sample',sample]]){on(panel.querySelector('[data-add-files]'),'click',()=>panel.querySelector('[data-files-input]').click());bindFileIntake({zone:panel.querySelector('[data-files-zone]'),input:panel.querySelector('[data-files-input]'),signal,onFiles:guard(files=>enqueueFiles(kind,files))});}
 function lock(){if(getRecord()?.archived)for(const panel of [market,sample])panel.querySelectorAll('input,select,textarea,button:not([data-preview]):not([data-image-preview])').forEach(e=>e.disabled=true);}
 function syncSample(target,source){for(const k of Object.keys(target))if(!(k in source))delete target[k];for(const [k,v] of Object.entries(source)){if(v&&typeof v==='object'&&target[k]&&typeof target[k]==='object'&&Array.isArray(v)===Array.isArray(target[k])){syncSample(target[k],v);if(Array.isArray(v))target[k].length=v.length;}else target[k]=structuredClone(v);}}
 async function save(sampleAction){
  const run=async()=>{await fileQueue;await ensureDraft();const sent=structuredClone(value),record=getRecord();const saved=await api('/records/'+encodeURIComponent(record.id)+'/assessments','PUT',{version:record.version,value:sent,...(sampleAction?.type?{sampleAction}:{})});if(JSON.stringify(value)===JSON.stringify(sent)&&saved.assessments?.sample){syncSample(s,saved.assessments.sample);sent.sample=structuredClone(s);}savedValue=JSON.stringify(sent);onSaved(saved,sent.rationale);sampleEnhancement.refresh();if(JSON.stringify(value)!==JSON.stringify(sent))dirty();report('调研及样品资料已保存，选品及ERP状态保持不变。');refreshSummary();return saved;};saveQueue=saveQueue.then(run,run);return saveQueue;
 }
 function show(tab){active=tab;if(reportHeader){reportHeader.hidden=!['market','sample'].includes(tab);reportHeader.querySelector('[data-report-pdf]').classList.toggle('sw-primary',tab==='sample');reportHeader.setAttribute('aria-label',tab==='sample'?'样品测试报告':'市场调研报告');}if(tab==='sample')sampleEnhancement.refresh();root.querySelector('.sw-split').classList.toggle('sw-assessment-active',['market','sample'].includes(tab));market.hidden=tab!=='market';sample.hidden=tab!=='sample';summary.hidden=!['market','sample'].includes(tab);root.querySelector('.sw-live-profit').hidden=!summary.hidden;const button=root.querySelector('[data-save]');button.textContent=!summary.hidden?'保存调研／样品资料':getRecord()?.status==='submitted'?'保存运营设置':'保存草稿';refreshSummary();}
 marketEnhancement=enhanceMarket({panel:market,m,value,channels,on,dirty,guard,assets:()=>marketAssets,upload:enqueueFiles,preview:previewAsset,imageUrl,getRecord,save,api,report,getData,getPricing});
 const reportHeader=root.querySelector('[data-report-header]');
 if(reportHeader)bindSelectionReport(reportHeader,{on,guard,save,api,getRecord,imageUrl,report,kind:()=>active==='sample'?'sample':'market'});
 renderCompetitors();searchLinks();guard(renderAssets)();lock();
 return {show,refresh:refreshSummary,save,get dirty(){return JSON.stringify(value)!==savedValue;},get active(){return ['market','sample'].includes(active);}};
}
