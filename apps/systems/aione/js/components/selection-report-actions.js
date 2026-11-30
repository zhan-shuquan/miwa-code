// Shared action binding for the existing versioned report API and attachment store.
export function bindSelectionReport(box,{on,guard,save,api,getRecord,imageUrl,report,kind='market'}){
 const reportKind=()=>typeof kind==='function'?kind():kind;
 on(box.querySelector('[data-report-preview]'),'click',()=>{
  const windowRef=window.open('about:blank','_blank');
  if(!windowRef){report('浏览器拦截了报告窗口，请允许本站弹出窗口后重试。');return;}
  windowRef.opener=null;
  guard(async()=>{try{await save();const r=await api('/records/'+encodeURIComponent(getRecord().id)+'/'+reportKind()+'-report','POST',{format:'html',version:getRecord().version});const url=URL.createObjectURL(new Blob([r.html],{type:'text/html'}));windowRef.location.href=url;setTimeout(()=>URL.revokeObjectURL(url),300000);}catch(e){windowRef.close();throw e;}})();
 });
 on(box.querySelector('[data-report-pdf]'),'click',guard(async()=>{
  await save();const r=await api('/records/'+encodeURIComponent(getRecord().id)+'/'+reportKind()+'-report','POST',{format:'pdf',version:getRecord().version});
  const a=document.createElement('a');a.href=await imageUrl(getRecord().id,r.assetId);a.download=r.downloadName||r.filename;a.click();
  report(r.archive==='local_completed'?'报告已保存至商品目录；云端完成状态以同步回执为准。':r.archive==='queued'?'报告已保存，商品目录归档任务已排队；云端完成状态以同步回执为准。':'报告已保存为选品附件，取得正式货号后归档。');
 }));
}
