import {applyProcurementObservation,reviewProcurementObservation} from "./procurement-observation.js";
// Untrusted URL input is previewed on the trusted origin; it never supplies identity or write authority.
export async function receiveBrowserHandoff({modal,api,command,rows,me,reload}){
 const params=new URLSearchParams(location.hash.split('?')[1]);const raw=params.get('browserSend');if(!raw)return;
 let input;try{input=JSON.parse(raw);if(!['discovery','pool','task'].includes(input.action))throw Error();const u=new URL(input.url);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||raw.length>48000)throw Error();}catch{throw Error('浏览器发送内容无效');}
 params.delete('browserSend');history.replaceState(null,'','#/product-home?'+params);
 const d=modal('浏览器发送至AIONE'),body=d.querySelector('[data-dialog-body]');
 const p=document.createElement('p');p.textContent=input.url;body.append(p);
 const note=document.createElement('p');note.textContent=input.action==='discovery'?'确认将此链接保存到商品发现。':'请核对当前链接确为采购商品来源；由您确认后执行。';body.append(note);
 let select;if(input.action==='task'){
  select=document.createElement('select');select.setAttribute('aria-label','当前找同款任务');select.append(new Option('请选择本人正在查找的商品',''));
  rows.filter(r=>r.owner===me.personId&&!r.selectionId&&['searching','candidate'].includes(r.state)).forEach(r=>select.append(new Option((r.title||'待识别商品')+' · '+r.id,r.id)));body.append(select);
 }
 const button=document.createElement('button');button.textContent=input.action==='discovery'?'确认发送':input.action==='task'?'提交采购候选（不自动入池）':'确认采购来源并入池';body.append(button);
 const status=document.createElement('p');status.setAttribute('role','status');body.append(status);const requestId=crypto.randomUUID();let sourceId;
 button.onclick=async()=>{button.disabled=true;try{
  if(input.action==='task'){if(!select.value)throw Error('请明确选择当前任务');await command(select.value,{action:'candidate',url:input.url,observation:input.observation},requestId);status.textContent='采购候选已提交，请在原任务中核对并确认入池。';}
  else{
   if(!sourceId){const result=await api('sources',{method:'POST',headers:{'idempotency-key':requestId},body:JSON.stringify({url:input.url,observation:input.observation})});sourceId=result.results?.[0]?.id;if(!sourceId)throw Error(result.results?.[0]?.error||'未保存');}
   if(input.action==='pool'){const admitted=await command(sourceId,{action:'pool',url:input.url},requestId+'-pool');await applyProcurementObservation(input.observation,admitted.selectionId);if(input.observation){const review=document.createElement("button");review.textContent="查看采购资料差异／确认更新";review.onclick=()=>reviewProcurementObservation(input.observation,admitted.selectionId);body.append(review);}}
   status.textContent=input.action==='pool'?'已确认采购来源并入池。':'已保存到商品发现。';
  }
  await reload();button.hidden=true;
 }catch(e){status.textContent=e.message;}finally{button.disabled=false;}};
}
