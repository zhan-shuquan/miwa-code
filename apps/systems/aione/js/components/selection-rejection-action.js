// The only authorized workbench extension: an explicit decision in the existing More menu.
export function mountSelectionRejection(host,{getRecord,api,on,guarded,navigate}) {
 const record=getRecord();
 if(record?.decision?.result==='rejected'){
  const history=document.createElement('p'),decision=record.decision;
  history.textContent='正式淘汰记录 · '+decision.person+' · '+new Date(decision.at).toLocaleString('zh-CN',{timeZone:'Asia/Tokyo'})+' JST · '+decision.reason;
  host.querySelector('[data-history]')?.append(history);
 }
 if(!record || record.archived || !['draft','estimated'].includes(record.status))return;
 const button=document.createElement('button');
 button.type='button';button.dataset.rejectSelection='';button.textContent='正式淘汰';
 host.querySelector('[data-stage-two-actions]').append(button);
 on(button,'click',guarded(async()=>{
  const reason=prompt('正式淘汰原因（保留历史记录；暂无货源请勿使用此操作）：');
  if(reason===null)return;
  if(!reason.trim()||reason.trim().length>2000)throw Error('请填写1至2000字的正式淘汰原因');
  if(!confirm('确认正式淘汰并归档这条选品？未保存的修改不会提交；原商品资料、编号和历史记录将保留。'))return;
  const current=getRecord();button.disabled=true;
  try{await api('/batch','POST',{action:'reject',reason:reason.trim(),items:[{id:current.id,version:current.version}]});navigate('list');}
  finally{button.disabled=false;}
 }));
}
