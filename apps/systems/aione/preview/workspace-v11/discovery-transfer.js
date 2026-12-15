import {CSV_LIMITS,parseCsv,downloadCsv} from '../../js/components/delimited-text.js';
import {channels} from './channels.js';
const columns=['商品链接','分享文字','商品机会','url','link','text'];
export function parseDiscoveryImport(source,format='txt'){
  if(new TextEncoder().encode(source).length>CSV_LIMITS.bytes)throw Error('文件不能超过2MB');
  let values;
  if(format==='csv'){
    const rows=parseCsv(source);if(!rows.length)throw Error('没有可导入内容');
    const header=rows[0].map(x=>x.trim().toLowerCase()),indexes=header.map((name,i)=>columns.includes(name)?i:-1).filter(i=>i>=0);
    if(indexes.length)values=rows.slice(1).map((r,i)=>({line:i+2,text:indexes.map(c=>(r[c]||'').trim()).find(Boolean)||''}));
    else if(rows.every(r=>r.length===1))values=rows.map((r,i)=>({line:i+1,text:r[0].trim()}));
    else throw Error('CSV需要“商品链接”或“分享文字”列；其他字段不会用于修改原记录');
  }else values=source.replace(/^\uFEFF/,'').split(/\r?\n/).map((text,i)=>({line:i+1,text:text.trim()})).filter(r=>r.text);
  if(!values.length)throw Error('没有可导入内容');if(values.length>CSV_LIMITS.rows)throw Error('每次最多导入500行');
  return values.map(r=>({...r,error:!r.text?'内容为空':r.text.length>CSV_LIMITS.cell?'内容超过20000字':/^(?:javascript|data|file|vbscript):/i.test(r.text)?'只支持商品链接或分享文字':''}));
}
export function discoveryExportRows(records,{external=false}={}){
  const header=['商品链接','分享文字','发现编号','发现人','发现人编号','发现渠道','发现时间','业务状态','认领人','认领时间','1688商品链接','找同款人员','同款保存时间','导入归属','导入成功时间','关联选品编号','完成时间','找同款次数','找同款历时毫秒','资料流转历时毫秒','完整处理周期毫秒'];
  return [header,...records.map(r=>[r.sources?.map(s=>s.url).join('\n')||'',r.title||'',r.discoveryNo||'',r.discovererName||r.discoverer,r.discoverer,
    r.sources?.map(s=>channels.find(c=>c.id===s.channelId)?.name||s.channelId||'其他来源').join('；')||'其他来源',r.createdAt,
    r.libraryCompletion?'已完成':!r.owner?'待认领':r.purchaseSource?'等待资料接收':'寻找同款',external?'':r.ownerName||r.owner||'',external?'':r.claimedAt||'',external?'':r.purchaseSource?.url||'',external?'':r.finderName||'',external?'':r.sourcedAt||'',external?'':r.importedBy||'',external?'':r.importedAt||'',external?'':r.selectionNo||'',r.libraryCompletion?.at||'',external?'':r.durations?.sourcingCount??'',external?'':r.durations?.sourcingElapsedMs??'',external?'':r.durations?.materialFlowElapsedMs??'',external?'':r.durations?.totalElapsedMs??''])];
}
export function openDiscoveryImport({modal,submit,reload}){
  const d=modal('导入商品发现'),body=d.querySelector('[data-dialog-body]');
  body.innerHTML='<p>每行一个商品链接或分享文字，最多500行。可选择UTF-8 CSV或TXT文件（2MB以内）。发现人按本人账号记录；重复商品沿用原发现人、时间和状态。</p><label>选择文件 <input type="file" accept=".csv,.txt" data-import-file></label><button type="button" data-template>下载CSV模板</button><label>或粘贴内容<textarea rows="6" data-import-text aria-label="导入内容"></textarea></label><button type="button" data-preview>预览</button><p role="status" data-import-status></p><div data-import-results></div><button type="button" class="pw-primary" data-import-confirm hidden>确认导入</button>';
  const input=body.querySelector('[data-import-file]'),area=body.querySelector('[data-import-text]'),preview=body.querySelector('[data-preview]'),confirm=body.querySelector('[data-import-confirm]'),status=body.querySelector('[data-import-status]'),results=body.querySelector('[data-import-results]');
  let format='txt',rows=[],running=false,fileRead=0;
  const reset=()=>{rows=[];confirm.hidden=true;results.replaceChildren();status.textContent='';};
  area.oninput=()=>{fileRead++;preview.disabled=false;format='txt';input.value='';reset();};
  input.onchange=async()=>{reset();const serial=++fileRead,f=input.files[0];if(!f)return;preview.disabled=true;area.value='';status.textContent='正在读取文件…';try{if(!/\.(csv|txt)$/i.test(f.name))throw Error('请选择CSV或TXT文件');if(f.size>CSV_LIMITS.bytes)throw Error('文件不能超过2MB');const content=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());if(serial!==fileRead)return;area.value=content;format=/\.csv$/i.test(f.name)?'csv':'txt';status.textContent='文件已读取，请预览后确认';}catch(e){if(serial!==fileRead)return;area.value='';status.textContent=e instanceof TypeError?'文件不是UTF-8编码，请另存为CSV UTF-8后重试':e.message;}finally{if(serial===fileRead)preview.disabled=false;}};
  body.querySelector('[data-template]').onclick=()=>downloadCsv('商品发现导入模板.csv',[['商品链接']]);
  function draw(){results.replaceChildren();const table=document.createElement('table');table.className='miwa-object-table';const head=document.createElement('tr');for(const t of ['行','内容','结果']){const th=document.createElement('th');th.textContent=t;head.append(th);}table.append(head);for(const r of rows){const tr=document.createElement('tr');for(const t of [r.line,r.text,r.result||r.error||'待导入']){const td=document.createElement('td');td.textContent=t;tr.append(td);}table.append(tr);}results.append(table);}
  preview.onclick=()=>{try{rows=parseDiscoveryImport(area.value,format).map(r=>({...r,key:crypto.randomUUID(),done:false}));draw();const valid=rows.filter(r=>!r.error).length;status.textContent=`共${rows.length}行，可导入${valid}行，请核对后确认。`;confirm.hidden=!valid;confirm.textContent='确认导入';}catch(e){reset();status.textContent=e.message;}};
  d.addEventListener('cancel',e=>{if(running)e.preventDefault();});d.addEventListener('click',e=>{if(running&&e.target===d)e.stopImmediatePropagation();},true);
  confirm.onclick=async()=>{
    if(running)return;running=true;let stopped='';for(const el of [input,area,preview,confirm,d.querySelector('[data-close]')])if(el)el.disabled=true;
    try{for(const r of rows.filter(r=>!r.error&&!r.done)){
      try{const response=await submit(r.text,r.key);if(!response.ok)throw Error(response.results?.filter(x=>x.error).map(x=>x.error).join('；')||'未确认保存');r.done=true;r.result=response.results?.every(x=>x.duplicate)?'重复，沿用原记录':'已保存';}
      catch(e){r.result=e.message||'未确认保存，请重试';if(e.status===401||e.status===403){stopped='账号授权失效，已停止后续导入。请重新登录。';break;}}
      draw();status.textContent=`已处理${rows.filter(r=>r.done).length}/${rows.filter(r=>!r.error).length}行`;
    }await reload();}finally{running=false;for(const el of [input,area,preview,confirm,d.querySelector('[data-close]')])if(el)el.disabled=false;draw();const pending=rows.filter(r=>!r.error&&!r.done).length;confirm.hidden=!pending;confirm.textContent='重试未成功的行';status.textContent=`保存成功${rows.filter(r=>r.done&&r.result==='已保存').length}行，重复${rows.filter(r=>r.done&&r.result!=='已保存').length}行，未成功${rows.filter(r=>!r.done).length}行。`+stopped;
    }
  };
  return d;
}
