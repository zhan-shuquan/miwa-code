import {fileBase64,bindFileIntake} from './file-intake.js';
import {loadSelectionRuntime} from '../services/selection-runtime.js';
import {aioneApi} from '../services/aione-api-client.js';

// Presentation only. Uses the same /pool/preflight and /pool/collect contract
// as selection-pool; validation, ownership, deduplication and completion stay there.
export function openWorkbookIntake({modal,onApplied,discovery,onFailure}) {
  const dialog=modal('导入1688商品表格'),body=dialog.querySelector('[data-dialog-body]');
  dialog.classList.add('miwa-intake-dialog');
  body.innerHTML='<p>选择文件 → 检查数据 → 确认导入</p><p>选择1688导出的原始.xlsx或.csv商品表格。系统按商品ID识别、去重并关联商品发现；成功后无需重复上传Drive。</p><label data-file-zone>选择或拖入原始商品表格<input type="file" accept=".xlsx,.csv" aria-label="1688商品表格"></label><p role="status" aria-live="polite"></p><div data-intake-results></div><footer class="miwa-intake-actions"><button data-cancel>取消</button><button data-preview class="miwa-object-primary">检查数据</button><button data-collect class="miwa-object-primary" hidden disabled>确认导入</button></footer>';
  if(discovery){const context=document.createElement('p');context.textContent='当前商品：'+discovery.discoveryNo+' · '+(discovery.title||'')+'。仅接收对应1688商品ID的资料。';body.prepend(context);}
  const input=body.querySelector('input'),preview=body.querySelector('[data-preview]'),collect=body.querySelector('[data-collect]'),status=body.querySelector('[role=status]');
  let payload,key,runtime,busy=false,file;
  const abort=new AbortController();dialog.addEventListener('close',()=>abort.abort(),{once:true});
  const cancel=body.querySelector('[data-cancel]');cancel.onclick=()=>dialog.close();
  const showRows=rows=>{const box=body.querySelector('[data-intake-results]');box.replaceChildren();for(const row of rows){const p=document.createElement('p');p.textContent=[row.line?'第'+row.line+'行':'',row.title||row.source?.url||row.id||'',row.reason||row.state||''].filter(Boolean).join(' · ');box.append(p);}};
  const request=async(path,data)=>{
    runtime||=await loadSelectionRuntime(p=>aioneApi(p,{}, {baseUrl:''}));
    return aioneApi(runtime.apiBase+'/pool'+path,{method:'POST',headers:{'content-type':'application/json','x-aione-request':'1'},body:JSON.stringify(data)},{baseUrl:'',selectionPrefix:runtime.apiBase});
  };
  bindFileIntake({zone:body.querySelector('[data-file-zone]'),input,signal:abort.signal,onFiles:files=>{if(busy)return;file=files[0];payload=null;key=null;collect.disabled=true;collect.hidden=true;preview.hidden=false;body.querySelector('[data-intake-results]').replaceChildren();status.textContent=file.name+' · 请先检查数据。';}});
  preview.onclick=async()=>{
    if(busy)return;busy=true;preview.disabled=true;collect.disabled=true;input.disabled=true;cancel.disabled=true;
    try{
      if(!file)throw Error('请选择1688商品表格');
      payload={file:{filename:file.name,base64:await fileBase64(file)},...(discovery?{discoveryId:discovery.id}:{})};key=crypto.randomUUID();
      const result=await request('/preflight',payload);
      showRows(result.rows||[]);
      status.textContent=`有效 ${result.valid} · 重复 ${result.duplicate} · 异常 ${result.invalid} · 待核对 ${result.suspected}。异常资料不会被强制入库。`;
      collect.disabled=!(result.valid||result.duplicate);
      collect.hidden=collect.disabled;preview.hidden=!collect.disabled;
    }catch(e){payload=null;status.textContent=e.message;onFailure?.(e);}
    finally{busy=false;preview.disabled=false;input.disabled=false;cancel.disabled=false;}
  };
  collect.onclick=async()=>{
    if(busy||!payload)return;busy=true;collect.disabled=true;preview.disabled=true;input.disabled=true;cancel.disabled=true;
    try{
      const result=await request('/collect',{...payload,requestKey:key+':0',keepSuspected:false});
      const items=result.items||[];
      showRows(items);
      status.textContent=`加入 ${items.filter(r=>r.state==='created').length} 条；重复 ${items.filter(r=>r.state==='duplicate').length} 条；待处理 ${items.filter(r=>!['created','duplicate'].includes(r.state)).length} 条。请在选品池及商品发现核对结果。`;
      if(result.discovery){const link=document.createElement('a');link.href='/#/product-home?view=entry&id='+encodeURIComponent(result.discovery.selectionId);link.textContent='进入选品 '+result.discovery.selectionNo;body.querySelector('[data-intake-results]').append(link);status.textContent='资料已导入并准确关联当前商品发现。';}
      payload=null;collect.hidden=true;preview.hidden=false;cancel.textContent='关闭';await onApplied?.(result);
    }catch(e){status.textContent=e.message;onFailure?.(e);collect.disabled=false;}
    finally{busy=false;preview.disabled=false;input.disabled=false;cancel.disabled=false;}
  };
  return dialog;
}
