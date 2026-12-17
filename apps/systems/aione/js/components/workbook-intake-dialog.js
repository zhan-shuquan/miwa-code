import {fileBase64} from './file-intake.js';
import {loadSelectionRuntime} from '../services/selection-runtime.js';
import {aioneApi} from '../services/aione-api-client.js';

// Presentation only. Uses the same /pool/preflight and /pool/collect contract
// as selection-pool; validation, ownership, deduplication and completion stay there.
export function openWorkbookIntake({modal,onApplied}) {
  const dialog=modal('导入1688商品表格'),body=dialog.querySelector('[data-dialog-body]');
  body.innerHTML='<p>选择1688导出的原始.xlsx或.csv商品表格。系统按商品ID识别、去重并关联商品发现；成功后无需重复上传Drive。</p><input type="file" accept=".xlsx,.csv" aria-label="1688商品表格"><button data-preview>检查表格</button><button data-collect disabled>导入选品池</button><p role="status"></p><div data-intake-results></div>';
  const input=body.querySelector('input'),preview=body.querySelector('[data-preview]'),collect=body.querySelector('[data-collect]'),status=body.querySelector('[role=status]');
  let payload,key,runtime,busy=false;
  const showRows=rows=>{const box=body.querySelector('[data-intake-results]');box.replaceChildren();for(const row of rows){const p=document.createElement('p');p.textContent=[row.line?'第'+row.line+'行':'',row.title||row.source?.url||row.id||'',row.reason||row.state||''].filter(Boolean).join(' · ');box.append(p);}};
  const request=async(path,data)=>{
    runtime||=await loadSelectionRuntime(p=>aioneApi(p,{}, {baseUrl:''}));
    return aioneApi(runtime.apiBase+'/pool'+path,{method:'POST',headers:{'content-type':'application/json','x-aione-request':'1'},body:JSON.stringify(data)},{baseUrl:'',selectionPrefix:runtime.apiBase});
  };
  input.onchange=()=>{payload=null;key=null;collect.disabled=true;status.textContent='请先检查表格。';};
  preview.onclick=async()=>{
    if(busy)return;busy=true;preview.disabled=true;collect.disabled=true;input.disabled=true;
    try{
      const file=input.files[0];if(!file)throw Error('请选择1688商品表格');
      payload={file:{filename:file.name,base64:await fileBase64(file)}};key=crypto.randomUUID();
      const result=await request('/preflight',payload);
      showRows(result.rows||[]);
      status.textContent=`有效 ${result.valid} · 重复 ${result.duplicate} · 异常 ${result.invalid} · 待核对 ${result.suspected}。异常资料不会被强制入库。`;
      collect.disabled=!(result.valid||result.duplicate);
    }catch(e){payload=null;status.textContent=e.message;}
    finally{busy=false;preview.disabled=false;input.disabled=false;}
  };
  collect.onclick=async()=>{
    if(busy||!payload)return;busy=true;collect.disabled=true;preview.disabled=true;input.disabled=true;
    try{
      const result=await request('/collect',{...payload,requestKey:key+':0',keepSuspected:false});
      const items=result.items||[];
      showRows(items);
      status.textContent=`加入 ${items.filter(r=>r.state==='created').length} 条；重复 ${items.filter(r=>r.state==='duplicate').length} 条；待处理 ${items.filter(r=>!['created','duplicate'].includes(r.state)).length} 条。请在选品池及商品发现核对结果。`;
      payload=null;await onApplied?.();
    }catch(e){status.textContent=e.message;collect.disabled=false;}
    finally{busy=false;preview.disabled=false;input.disabled=false;}
  };
  return dialog;
}
