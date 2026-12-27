import {aioneApi} from '../services/aione-api-client.js';
import {HOME_REGISTRY} from '../config/home-registry.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const actor=()=>window.AIONEPreviewIdentity?.subjectId||window.AIONEPreviewIdentity?.personId||'current';
const key=(id,form)=>`aione.work.unsynced.v1:${actor()}:${id}:${form}`;
function read(id,form){try{return JSON.parse(localStorage.getItem(key(id,form))||'null');}catch{return null;}}
function write(id,form,data){try{if(data)localStorage.setItem(key(id,form),JSON.stringify(data));else localStorage.removeItem(key(id,form));return true;}catch{return false;}}
function status(form,text){let el=form.querySelector('[data-save-status]');if(!el){el=document.createElement('p');el.dataset.saveStatus='';el.setAttribute('role','status');form.append(el);}el.textContent=text;}
export const homeOptions=(selected='')=>`<option value="">待补充归属</option>${Object.values(HOME_REGISTRY).map(h=>`<option value="${esc(h.id)}"${h.id===selected?' selected':''}>${esc(h.label)}</option>`).join('')}`;
export function workPlanHtml(detail){
  const item=detail.workItem,plan=item.metadata?.workPlan||{steps:[],currentStepId:null},editable=detail.permissions?.canEditPlan;
  return `<section class="miwa-work-plan"><h3>工作清单与恢复位置</h3><p>编号：${esc(item.id)} · ${esc(HOME_REGISTRY[item.metadata?.homeId]?.label||'待补充归属')} ${esc(item.metadata?.projectName||'')}</p>
  <form class="miwa-work-detail-form" data-work-plan-form${editable?'':' data-readonly'}>
  <div data-step-rows>${stepRows(plan.steps,editable)}</div>
  ${editable?'<button type="button" data-step-add>＋ 添加步骤</button>':''}
  <label>当前步骤<select name="currentStepId"${editable?'':' disabled'}>${stepOptions(plan.steps,plan.currentStepId)}</select></label>
  <label>下一步<textarea name="nextAction" rows="2"${editable?'':' readonly'}>${esc(item.metadata?.nextAction||'')}</textarea></label>
  <label>十二之家归属<select name="homeId"${editable?'':' disabled'}>${homeOptions(item.metadata?.homeId)}</select></label>
  ${editable?`<label>补充业务/项目关联<select name="sourceWorkId"><option value="">保持现有关联</option>${(detail.sources||[]).filter(w=>w.id!==item.id).map(w=>`<option value="${esc(w.id)}">${esc(w.title)}</option>`).join('')}</select></label>`:''}
  ${editable?'<button type="submit" class="primary">保存清单及下一步</button>':''}<p data-save-status role="status">已读取服务端记录；新输入需保存后才能跨设备恢复。</p></form></section>`;
}
function stepOptions(steps,selected){return `<option value="">暂不指定</option>${steps.map(s=>`<option value="${esc(s.id)}"${s.id===selected?' selected':''}>${esc(s.text.slice(0,80))}</option>`).join('')}`;}
function stepRows(steps,editable=true){return steps.map(s=>`<div class="miwa-work-step" data-step-id="${esc(s.id)}">
  <label><input type="checkbox" data-step-done ${s.done?'checked':''} ${editable?'':'disabled'}>完成</label>
  <textarea data-step-text rows="2" aria-label="步骤内容"${editable?'':' readonly'}>${esc(s.text)}</textarea>
  <label>上级步骤<select data-step-parent ${editable?'':'disabled'}><option value="">顶层步骤</option>${steps.filter(p=>p.id!==s.id).map(p=>`<option value="${esc(p.id)}"${s.parentId===p.id?' selected':''}>${esc(p.text.slice(0,60))}</option>`).join('')}</select></label>
  ${editable?`<div><button type="button" data-step-child="${esc(s.id)}">＋ 子步骤</button><button type="button" data-step-up aria-label="上移步骤">↑</button><button type="button" data-step-down aria-label="下移步骤">↓</button></div>`:''}</div>`).join('');}
function planData(form){return {steps:[...form.querySelectorAll('[data-step-id]')].map(row=>({id:row.dataset.stepId,text:row.querySelector('[data-step-text]').value,done:row.querySelector('[data-step-done]').checked,parentId:row.querySelector('[data-step-parent]').value||null})),currentStepId:form.elements.currentStepId.value||null,nextAction:form.elements.nextAction.value,homeId:form.elements.homeId.value||null,sourceWorkId:form.elements.sourceWorkId?.value||''};}
function restorePlan(form,data){form.querySelector('[data-step-rows]').innerHTML=stepRows(data.steps||[]);form.elements.currentStepId.innerHTML=stepOptions(data.steps||[],data.currentStepId);form.elements.nextAction.value=data.nextAction||'';form.elements.homeId.value=data.homeId||'';if(form.elements.sourceWorkId)form.elements.sourceWorkId.value=data.sourceWorkId||'';}

// Keep the exact failed request for safe retry. Drafts are explicitly local,
// scoped to the current person, and never presented as cloud-saved data.
export function bindSavedForm(form,{workId,name,version,path,method='POST',collect,restore,onSaved}){
  if(!form)return;
  let draft=read(workId,name),pending=draft?.pending||null,busy=false,localRetained=Boolean(draft);
  if(draft?.data){
    if(name==='plan'){
      const remote=document.createElement('details'),label=document.createElement('summary'),content=document.createElement('pre');
      label.textContent='核对服务端最新清单（下方输入为本设备草稿）';content.textContent=JSON.stringify(collect(),null,2);remote.append(label,content);form.prepend(remote);
    }
    restore?.(draft.data);form.hidden=false;status(form,'本设备有未同步草稿；请核对服务端最新内容后保存，尚不能跨设备恢复。');
  }
  const freeze=value=>{for(const el of form.querySelectorAll('input,textarea,select,button[type="button"]'))if(!el.matches('[data-close],[data-work-form-cancel]'))el.disabled=value;};
  if(pending){freeze(true);status(form,'上次保存尚未确认。请点击保存重试原请求；不会重复新增。');}
  form.addEventListener('input',()=>{if(pending)return;localRetained=write(workId,name,{data:collect()});status(form,localRetained?'未保存 · 仅此设备草稿':'未保存 · 本地草稿存储失败，请保留页面或复制原文，关闭后可能丢失。');});
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy)return;
    if(!pending){const data=collect();pending={...data,requestId:crypto.randomUUID(),...(version!==undefined?{recordVersion:version}:{})};localRetained=write(workId,name,{data,pending});}
    busy=true;freeze(true);const submit=form.querySelector('[type="submit"]');if(submit)submit.disabled=true;status(form,'正在保存…');
    try{const result=await aioneApi(path,{method,body:JSON.stringify(pending)});write(workId,name,null);pending=null;status(form,'已同步到服务端');try{await onSaved(result);}catch{status(form,'已保存到服务端，但重新读取失败，请刷新工作查看。');}}
    catch(error){status(form,`未确认保存：${error.message}。${localRetained?'原内容保留，可重试。':'本地草稿存储失败，请勿关闭本页面，可重试原请求或复制原文。'}`);
      if(error.status===409 || (error.status>=400&&error.status<500&&error.status!==408)){
        const data={...pending};delete data.requestId;delete data.recordVersion;localRetained=write(workId,name,{data});pending=null;freeze(false);
        if(error.status===409)status(form,localRetained?'未保存：其他设备或状态已变化。草稿已保留，请关闭并重新打开工作，核对最新内容后再保存。':'未保存：发生版本冲突且本地草稿存储失败。请先复制输入内容，再重新打开工作核对。');
      }
    }finally{busy=false;if(!pending)freeze(false);if(submit)submit.disabled=false;}
  });
}
export function bindWorkPlan(root,detail,onSaved){
  const form=root.querySelector('[data-work-plan-form]');if(!form||!detail.permissions?.canEditPlan)return;
  const render=data=>restorePlan(form,data);
  bindSavedForm(form,{workId:detail.workItem.id,name:'plan',version:detail.workItem.recordVersion,path:`/api/v1/work-home/${encodeURIComponent(detail.workItem.id)}/plan`,method:'PATCH',collect:()=>planData(form),restore:render,onSaved});
  form.addEventListener('click',e=>{
    const button=e.target.closest('button');if(!button||button.disabled)return;
    if(button.matches('[data-step-add],[data-step-child]')){
      const data=planData(form);data.steps.push({id:crypto.randomUUID(),parentId:button.dataset.stepChild||null,text:'',done:false});render(data);form.dispatchEvent(new Event('input',{bubbles:true}));
    }
    if(button.matches('[data-step-up],[data-step-down]')){const data=planData(form),id=button.closest('[data-step-id]').dataset.stepId,i=data.steps.findIndex(s=>s.id===id),j=i+(button.hasAttribute('data-step-up')?-1:1);if(j>=0&&j<data.steps.length){[data.steps[i],data.steps[j]]=[data.steps[j],data.steps[i]];render(data);form.dispatchEvent(new Event('input',{bubbles:true}));}}
  });
}
export function openManualWork(items,onSaved){
  const dialog=document.createElement('dialog');dialog.className='miwa-work-detail';
  dialog.innerHTML=`<div class="miwa-work-detail-body"><h2>开展工作</h2><form class="miwa-work-detail-form"><label>工作内容<textarea name="content" rows="5" required placeholder="这次要做什么？"></textarea></label><label>十二之家归属<select name="homeId">${homeOptions()}</select></label><label>继承已有工作业务/项目（可选）<select name="sourceWorkId"><option value="">暂不关联，先开展工作</option>${items.map(i=>`<option value="${esc(i.id)}">${esc(i.title)}</option>`).join('')}</select></label><p>默认本人执行。继续未完成工作请从原工作进入，避免重复开展。</p><div><button type="button" data-close>关闭</button><button type="submit" class="primary">开展工作</button></div><p data-save-status role="status">填写后保存到服务端。</p></form></div>`;
  document.body.append(dialog);const form=dialog.querySelector('form');
  bindSavedForm(form,{workId:'new',name:'create',path:'/api/v1/work-home',collect:()=>Object.fromEntries(new FormData(form)),restore:data=>{for(const [k,v] of Object.entries(data))if(form.elements[k])form.elements[k].value=v||'';},onSaved:async result=>{dialog.close();await onSaved(result.workItem);}});
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();
}
export function bindEvidenceForm(form,detail,onSaved){
  bindSavedForm(form,{workId:detail.workItem.id,name:'evidence',version:detail.workItem.recordVersion,path:`/api/v1/work-home/${encodeURIComponent(detail.workItem.id)}/evidence`,collect:()=>Object.fromEntries(new FormData(form)),restore:data=>{for(const [k,v] of Object.entries(data))if(form.elements[k])form.elements[k].value=v||'';},onSaved});
}
