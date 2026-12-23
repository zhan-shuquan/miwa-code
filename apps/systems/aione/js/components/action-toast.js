let current;
export function showActionToast({message='已删除',actionLabel='撤销',onAction,actions=[],duration=8000,tone='status'}){
  current?.remove();const toast=document.createElement('div');current=toast;toast.className='miwa-action-toast';toast.setAttribute('role',tone==='error'?'alert':'status');
  const text=document.createElement('span');text.textContent=message;toast.append(text);(document.querySelector('dialog[open]')||document.body).append(toast);
  let timer=setTimeout(()=>toast.remove(),duration);
  for(const action of [...(onAction?[{label:actionLabel,run:onAction}]:[]),...actions]){
    const button=document.createElement('button');button.textContent=action.label;toast.append(' ｜ ',button);
    button.onclick=async()=>{clearTimeout(timer);button.disabled=true;try{await action.run();toast.remove();}catch(e){text.textContent=e.message;button.disabled=false;timer=setTimeout(()=>toast.remove(),duration);}};
  }
  return toast;
}
// Results are supplied by the existing business service; never infer success from HTTP alone.
export function operationResultSummary(results=[]){
  const created=results.filter(r=>r.saved&&!r.duplicate).length,duplicate=results.filter(r=>r.saved&&r.duplicate).length,failed=results.filter(r=>!r.saved).length;
  const reasons=[...new Set(results.filter(r=>!r.saved).map(r=>r.error||'未确认保存，请重试'))];
  const existingIds=[...new Set(results.filter(r=>r.saved&&r.duplicate&&r.id).map(r=>r.id))];
  let message=results.length===1&&duplicate===1?'该商品已存在，未重复添加':results.length===1&&created===1?'已新增 1 条':`新增 ${created} 条 · 重复 ${duplicate} 条 · 失败 ${failed} 条`;
  if(!results.length)message='未取得提交结果，请重试';
  if(reasons.length)message+='；'+reasons.join('；');
  return {created,duplicate,failed,message,existingIds};
}
export function showOperationFeedback({results,error,onView,onRetry}){
  const summary=error?{created:0,duplicate:0,failed:1,message:error.message||String(error),existingIds:[]}:operationResultSummary(results);
  const actions=[];
  if(onView&&summary.existingIds.length)actions.push({label:'查看已有记录',run:()=>onView(summary.existingIds)});
  if(onRetry&&(error||summary.failed||!results?.length))actions.push({label:'重试',run:onRetry});
  showActionToast({message:summary.message,actions,duration:actions.length?15000:8000,tone:error||summary.failed?'error':'status'});
  return summary;
}
