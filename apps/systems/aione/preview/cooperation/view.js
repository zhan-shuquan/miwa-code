import {profiles,capabilities,shortcuts,load,save,act,status,permitted,sourceStore,addSources,projectSource} from "./model.js";
import {discoveryState} from "../workspace-v11/discovery-model.js";
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const label=id=>Object.values(profiles).find(p=>p.id===id)?.name||({manager:"演示内部验收人","employee-a":"演示员工甲"}[id]||"演示成员");
export function mountCooperation(root,{internal=false,filter="",reviewer="employee-a"}={}){
 let state=load(sessionStorage),profile=sessionStorage.getItem("aione:coop-profile")||"commerce",page=internal?"opportunities":"home",selected=null,notice="",kind=filter,parsed=[];
 const actor=()=>internal?{id:reviewer,name:reviewer==="manager"?"演示内部验收人":"演示内部员工",tags:[],grants:[]}:profiles[profile];
 const sources=()=>sourceStore(sessionStorage).records.filter(r=>internal||r.discoverer===actor().id||r.owner===actor().id);
 const mine=()=>state.opportunities.filter(o=>o.owner===actor().id);
 const opportunities=()=>state.opportunities.filter(o=>!kind||o.grant===kind||o.tag===kind);
 const button=(text,attrs="",primary=false)=>`<button ${attrs} class="${primary?"co-primary":""}">${text}</button>`;
 const card=o=>`<div class="co-op-row"><span class="co-glyph">${esc(shortcuts.find(s=>s[0]===o.grant)?.[3]||"◇")}</span><div><strong>${esc(o.title)}</strong><small>${status[o.state]} · ${o.mode==="apply"?"申请审核":"独占认领"} · ${esc(o.tag)}</small></div>${button("查看",`data-op="${o.id}"`)}</div>`;
 function home(){
  const matching=shortcuts.filter(s=>actor().tags.includes(s[2]));const quick=profile==="commerce"?shortcuts.slice(0,6):[...matching,...shortcuts.filter(s=>!matching.includes(s))].slice(0,6);
  return `<section class="co-income"><small>本月预计收益 · 尚未产生</small><strong>¥0</strong><div><span>累计已结算<b>¥0</b></span><span>待结算收益<b>¥0</b></span></div><small>隔离演示，无真实收益或付款</small></section><div class="co-shortcuts">${quick.map(([id,text,,icon])=>`<button data-short="${id}"><span class="co-glyph">${icon}</span>${text}${!actor().grants.includes(id)?'<small>需专项授权</small>':""}</button>`).join("")}</div><section class="co-section"><h2>我的成果</h2><div class="co-stats"><span><b>${new Set([...sources().map(r=>r.id),...mine().filter(o=>o.submissions.length).map(o=>o.sourceId||o.id)]).size}</b>已提交</span><span><b>${new Set([...sources().filter(r=>r.selectionId).map(r=>r.id),...mine().filter(o=>o.state==="accepted").map(o=>o.sourceId||o.id)]).size}</b>已采用</span><span><b>—</b>已出单未接通</span></div></section><section class="co-section"><header><h2>合作机会</h2>${button("查看全部 ›",'data-page="opportunities"')}</header>${state.opportunities.filter(o=>actor().tags.includes(o.tag)).slice(0,5).map(card).join("")||'<p>暂无匹配机会，可查看合作广场。</p>'}</section>`;
 }
 function opportunity(o){
  const owner=o.owner===actor().id;
  return `${button("← 合作广场",'data-page="opportunities"')}<h2>${esc(o.title)}</h2><p class="co-state">${status[o.state]}</p><dl><dt>合作目标</dt><dd>${esc(o.goal)}</dd><dt>交付与验收</dt><dd>${esc(o.criteria)}</dd><dt>收益及结算</dt><dd>${esc(o.reward)}；结算日期待确认</dd><dt>时间与条件版本</dt><dd>${esc(o.deadline)} · ${o.ruleVersion}</dd><dt>开放范围</dt><dd>受邀成员，${esc(o.grant)}专项授权；验收人为内部管理者</dd><dt>负责人</dt><dd>${o.owner?label(o.owner):"待参与"}</dd></dl>
  ${!internal&&o.state==="open"?`<label class="co-check"><input type="checkbox" data-agreed>我已了解演示交付条件及待确认的收益约定</label>${button(o.mode==="apply"?"申请合作":"认领机会",'data-action="participate"',true)}${!permitted(actor(),o)?'<p>当前没有此专项授权，提交将被拒绝；标签不会改变授权。</p>':""}`:""}
  ${internal&&reviewer==="manager"&&o.state==="applied"?button("批准申请",'data-action="approve"',true):""}
  ${owner&&["active","returned"].includes(o.state)?`${o.sourceId?'<label>候选采购链接<input data-purchase type="url" placeholder="https://"></label>':""}<label>成果说明及核验依据<textarea data-result placeholder="说明完成内容、证据链接及限制；请勿输入真实敏感资料"></textarea></label>${button("提交成果",'data-action="submit"',true)}`:""}
  ${owner&&["applied","active","returned"].includes(o.state)?button("释放机会",'data-action="release"'):""}
  ${internal&&reviewer==="manager"&&o.state==="submitted"?`<label>验收依据／退回原因<textarea data-review></textarea></label>${button("采用成果",'data-action="accept"',true)} ${button("退回补充",'data-action="return"')} ${button("不采用",'data-action="reject"')}`:""}
  ${o.review&&(internal||owner)?`<p>验收记录：${esc(o.review.reason)}（提交版本${o.review.version}）</p>`:""}
  <h3>成果版本</h3>${o.submissions.filter(s=>internal||s.actor===actor().id).map(s=>`<p>V${s.version} · ${label(s.actor)}<br>${esc(s.text)}</p>`).join("")||'<p>尚未提交</p>'}<h3>工作记录（模拟）</h3>${o.events.filter(e=>internal||e.actor===actor().id).map(e=>`<p class="co-log">${esc(e.at)} · ${label(e.actor)} · ${esc(e.action)}</p>`).join("")||'<p>暂无记录</p>'}`;
 }
 function add(){return `<h2>添加来源</h2><p>复制分享内容后粘贴即可；来源不等于正式商品。</p><form data-source><label>链接／分享文字<textarea name="text" placeholder="单条或批量分享内容、商品链接"></textarea></label><label>参考图片／手机拍照<input name="images" type="file" accept="image/*" multiple></label><label>Excel／CSV<input name="table" type="file" accept=".xlsx,.csv"></label><label>可选备注<input name="note"></label><label>后续处理<select name="mode"><option value="pending">交由内部认领找同款</option><option value="self">自己找同款</option><option value="known">已有采购来源，提交内部确认</option></select></label><label>已有采购来源（可选）<input name="purchase" type="url" placeholder="https://"></label>${button("识别并预览",'type="submit"',true)}</form><div data-import-preview></div><details><summary>其他专业合作建议</summary><form data-note><label>类型<select name="type"><option>新渠道</option><option>厂家资源</option><option>产品创意</option><option>技术建议</option></select></label><label>内容<textarea name="text" required></textarea></label>${button("提交建议",'type="submit"')}</form></details>`;}
 function resultRows(){return sources().map(r=>`<div class="co-result"><strong>${esc(r.title||r.rawShare||"图片来源")}</strong><small>${discoveryState(r)} · 原始发现人 ${label(r.discoverer)}</small>${internal?`<a href="/#/product-home?view=discovery&scope=all&id=${encodeURIComponent(r.id)}">进入原商品发现工作区</a>`:""}<details><summary>来源与工作记录</summary><p>${esc(r.rawUrl||r.rawShare)}</p><p>选品关联：${esc(r.selectionId||"尚未入池")}</p>${(r.events||[]).map(e=>`<p>${label(e.actor)} · ${esc(e.action)}</p>`).join("")}</details></div>`).join("")||'<p>尚无提交，去添加第一条来源。</p>';}
 function render(){
  save(sessionStorage,state);
  root.classList.add("co-root");root.classList.toggle("co-internal",internal);
  root.innerHTML=`${internal?'<h1>合作验收 · 内部隔离演示</h1><p>只有演示管理者可批准及验收；普通员工不获得管理操作。</p>':`<header class="co-brand"><strong>AIONE</strong><div>${button("♧",'data-notice aria-label="通知"')}${button("◎",'data-page="mine" aria-label="我的资料"')}</div></header>`}<div class="co-demo">Stage 1 隔离交互演示 · 不连接生产${!internal?`<label>演示身份<select data-profile>${Object.entries(profiles).map(([id,p])=>`<option value="${id}" ${id===profile?"selected":""}>${p.name}</option>`).join("")}</select></label>`:""}<a href="${internal?'/preview/cooperation/index.html':'/#/product-home?view=cooperation'}">${internal?"返回外部合作端":"切换内部验收视角（演示工具）"}</a></div><p role="status" class="co-message" ${notice?"":"hidden"}>${esc(notice)}</p><main class="co-content">${selected?opportunity(state.opportunities.find(o=>o.id===selected)):page==="home"?home():page==="opportunities"?`<h2>合作广场</h2><label>能力／业务筛选<select data-filter><option value="">全部机会</option>${capabilities.map(c=>`<option ${kind===c?'selected':''}>${c}</option>`).join("")}</select></label>${opportunities().map(card).join("")||'<p>当前范围暂无机会</p>'}${internal?'<h2>待处理商品来源</h2>'+resultRows():""}`:page==="add"?add():page==="earnings"?'<h2>收益</h2><div class="co-stats"><span><b>¥0</b>预计收益</span><span><b>¥0</b>待结算</span><span><b>¥0</b>已结算</span></div><p>尚无真实收益记录。正式收益计算、月度结算单、汇款及对账未接通；不收集真实收款账户。</p>':`<h2>${esc(actor().name)}</h2><p>${esc(actor().kind||"内部管理")}</p><h3>能力标签（自主声明演示）</h3><div class="co-tags">${[...actor().tags,...(state.customTags[actor().id]||[])].map(t=>`<span>${esc(t)}</span>`).join("")}</div><form data-tags><label>建议新能力标签<input name="tag" maxlength="30" required></label>${button("保存声明",'type="submit"')}</form><p>标签不改变业务授权。当前授权：${esc(actor().grants.join("、"))}</p><h3>我的参与</h3>${mine().map(card).join("")||'<p>尚未参与</p>'}<h3>我的来源成果</h3>${resultRows()}<h3>我的建议</h3>${state.notes.filter(n=>n.actor===actor().id).map(n=>`<p>${esc(n.type)} · ${esc(n.text)} · 待内部核验</p>`).join("")}<p>合作协议：演示规则v1，正式条款待确认。收款账户：未开放。</p>`}</main>${!internal?`<nav class="co-bottom" aria-label="合作端导航">${[["home","⌂","首页"],["opportunities","◎","机会"],["add","⊕","添加"],["earnings","▤","收益"],["mine","♙","我的"]].map(([id,icon,title])=>`<button data-page="${id}" ${page===id&&!selected?'aria-current="page"':''}><span>${icon}</span>${title}</button>`).join("")}</nav>`:""}`;
  root.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{window.scrollTo(0,0);page=b.dataset.page;selected=null;notice="";kind="";render()});
  root.querySelector('[data-profile]')?.addEventListener('change',e=>{profile=e.target.value;sessionStorage.setItem("aione:coop-profile",profile);selected=null;kind="";notice="";render()});
  root.querySelector('[data-filter]')?.addEventListener('change',e=>{kind=e.target.value;render()});
  root.querySelectorAll('[data-op]').forEach(b=>b.onclick=()=>{selected=b.dataset.op;notice="";render();window.scrollTo(0,0)});
  root.querySelectorAll('[data-short]').forEach(b=>b.onclick=()=>{page=b.dataset.short==="discover"?"add":"opportunities";kind=b.dataset.short;render()});
  root.querySelector('[data-notice]')?.addEventListener('click',()=>{notice="暂无新通知。成果状态可在我的参与查看（隔离演示）。";render()});
  root.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{try{
    const payload={agreed:root.querySelector('[data-agreed]')?.checked,text:root.querySelector('[data-result]')?.value,reason:root.querySelector('[data-review]')?.value,purchaseUrl:root.querySelector('[data-purchase]')?.value};
    const next=structuredClone(state),op=next.opportunities.find(o=>o.id===selected);
    if(op.sourceId&&b.dataset.action==="submit"){const u=new URL(payload.purchaseUrl);if(!["http:","https:"].includes(u.protocol)||u.username||u.password)throw Error("请填写有效采购链接")}
    act(next,selected,b.dataset.action,actor(),payload);projectSource(sessionStorage,op,b.dataset.action,actor(),payload);state=next;
    notice="已记录模拟状态变化；没有产生真实授权或收益。";
   }catch(e){notice=e.message}render()});
  root.querySelector('[data-tags]')?.addEventListener('submit',e=>{e.preventDefault();const tag=new FormData(e.target).get('tag').trim();state.customTags[actor().id]=[...new Set([...(state.customTags[actor().id]||[]),tag])];notice="已保存自主声明；实际授权未改变。";render()});
  root.querySelector('[data-note]')?.addEventListener('submit',e=>{
   e.preventDefault();const f=new FormData(e.target),text=String(f.get('text')||'').trim();if(!text)return;
   const id="DEMO-SUG-"+crypto.randomUUID(),at=new Date().toISOString();
   state.opportunities.push({id,title:f.get('type')+"建议",grant:"discover",tag:actor().tags[0],mode:"apply",state:"submitted",owner:actor().id,ruleVersion:"DEMO-v1",deadline:"待确认",reward:"收益及结算待正式约定",goal:"主动创造价值："+f.get('type'),criteria:"建议来源可核验、无敏感信息、由内部人员确认采用",submissions:[{version:1,actor:actor().id,text,at}],events:[{id:id+":submit:1",actor:actor().id,action:"submit",at}],suggestion:true});
   notice="建议已提交到同一合作验收列表（隔离演示）。";page="mine";render();
  });
  root.querySelector('[data-source]')?.addEventListener('submit',async e=>{
   e.preventDefault();const form=e.target,btn=form.querySelector('button');btn.disabled=true;
   try{
    const f=new FormData(form),images=[...form.elements.images.files];if(images.length>8||images.some(x=>x.size>2*1024*1024))throw Error("最多8张图片，每张不超过2MB");
    const read=file=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});
    const body={text:f.get('text'),images:await Promise.all(images.map(async x=>({name:x.name,data:await read(x)})))};
    const file=form.elements.table.files[0];if(file){if(file.size>8*1024*1024)throw Error("表格不得超过8MB");body.file={name:file.name,base64:(await read(file)).split(',')[1]}}
    const res=await fetch('/__design/parse',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const data=await res.json();if(!res.ok)throw Error(data.error||"解析失败");
    if(body.images.length){if(data.rows?.length)data.rows[0].images=[...(data.rows[0].images||[]),...body.images];else data.rows=[{title:"图片来源",images:body.images,rawShare:body.text,rawUrl:""}]}
    parsed=(data.rows||[]).map(r=>({...r,note:f.get('note'),purchaseUrl:f.get('purchase')||r.purchaseUrl}));
    if(!parsed.length)throw Error("请提供链接、分享内容或图片");
    const preview=root.querySelector('[data-import-preview]');preview.innerHTML=`<h3>导入预览 · ${parsed.length}条</h3>${parsed.map(r=>`<p>${esc(r.title||r.rawUrl||r.rawShare||"图片来源")} · ${esc(r.channelId||"待识别")} ${esc(r.error||r.warning||"")}</p>`).join("")}${button("确认添加来源",'data-confirm-source',true)}`;
    preview.querySelector('button').onclick=()=>{try{if(f.get('mode')==="self"&&!actor().grants.includes('source'))throw Error("没有找同款授权，请选择交由内部处理");const result=addSources(sessionStorage,parsed,actor(),f.get('mode'));state=load(sessionStorage);notice=`已添加${result.added}条，重复排除${result.duplicates}条（隔离会话）`;page="mine";render()}catch(err){notice=err.message;root.querySelector('[role=status]').hidden=false;root.querySelector('[role=status]').textContent=notice}};
   }catch(err){root.querySelector('[role=status]').hidden=false;root.querySelector('[role=status]').textContent=err.message}finally{btn.disabled=false}
  });
 }
 render();return {refresh:()=>{state=load(sessionStorage);render()}};
}
