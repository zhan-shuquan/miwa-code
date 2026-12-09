import {fileBase64} from '../../js/components/file-intake.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label={new:'新增',supplement:'补充',update:'更新',skip:'跳过',error:'异常','target-required':'请选择目标'};
const display=v=>v==null?'（空）':typeof v==='object'?JSON.stringify(v,(k,x)=>k==='base64'?'（原文件）':x).slice(0,600):String(v);
const skuLabels={originalName:'原始规格名称',spec:'规格名称',sourceParts:'原始规格',attributeValues:'规格属性',supplierImageUrl:'参考图片',supplierCostText:'原始采购价',supplierCost:'参考采购价',supplierCalculatedCost:'参考计算价',supplierStock:'参考库存',cost:'采购价（人民币）',referenceWeight:'参考净重',confirmed:'规格确认状态',selected:'选用状态',warnings:'待核实项',supplierTitle:'供应商标题'};
const fieldLabel=field=>field.startsWith('sku-add:')?'新增 SKU '+field.slice(8):field.startsWith('sku:')?'SKU '+field.slice(4,field.lastIndexOf(':'))+' · '+(skuLabels[field.slice(field.lastIndexOf(':')+1)]||'参考资料'):null;
const fieldValue=(field,value)=>{
 if(value==null)return '（空）';
 if(field==='skuSourceFiles')return value.map(f=>f.filename).join('、')||'（空）';
 if(field.startsWith('sku-add:'))return '规格：'+(value.originalName||'待核实')+'；采购价：'+(value.cost??'待核实')+'；图片：'+(value.supplierImageUrl||'待补图');
 if(field.endsWith(':attributeValues')||field==='fixedSpecifications')return Object.entries(value).map(([k,v])=>k+'：'+v).join('；')||'待核实';
 if(field==='specificationAttributes')return value.map(v=>v.attribute+(v.sales?'（销售可选）':'（固定）')).join('、')||'（空）';
 return display(value);
};
export function openMaterialImport(api,targetId,observation,options={}){
 let discoveryTargets={};
 const dialog=document.createElement('dialog');dialog.className='sw pw-dialog';
 dialog.innerHTML='<button data-close>关闭</button><h2>导入选品资料</h2><p>默认补充空白字段；勾选差异才更新已有值。原编号、负责人及正式货号保持不变。</p><label>文件类型 <select data-format><option value="product">采购助手商品列表 Excel / CSV</option></select></label><p><input data-file type="file" accept=".xlsx,.csv"></p><button data-preview>解析并预览</button><p role="status"></p><div data-results></div><button data-apply hidden>确认应用选中资料</button>';
 document.body.append(dialog);dialog.showModal();dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 const status=dialog.querySelector('[role=status]'),box=dialog.querySelector('[data-results]'),apply=dialog.querySelector('[data-apply]');let plan,payload,pendingPayload,targets={};
 if(!options.file&&!observation)api("/import-updates/pending").then(({items})=>{if(!items.length)return;const label=document.createElement("label");label.textContent="待匹配资料 ";const select=document.createElement("select");select.innerHTML='<option value="">请选择后台已接收资料</option>'+items.map(x=>`<option value="${esc(x.id)}">${esc(x.filename)}</option>`).join("");label.append(select);dialog.querySelector("[data-file]").parentElement.before(label);select.onchange=async()=>{pendingPayload=select.value?await api("/import-updates/pending/"+select.value):null;targets={};apply.hidden=true;box.replaceChildren();status.textContent=pendingPayload?"点击解析预览并选择对应选品":"";};}).catch(()=>{});
 const preview=async()=>{
  status.textContent='正在解析…';apply.hidden=true;
  try{
   const file=options.file||dialog.querySelector('[data-file]').files[0];if(!file&&!observation&&!pendingPayload)throw Error('请选择表格或待匹配资料');if(file?.size>4*1024*1024)throw Error('文件上限4MB');
   payload=pendingPayload?{...pendingPayload,targetId,targets}:observation?{observation,targetId,targets}:{filename:file.name,base64:await fileBase64(file),format:options.format||dialog.querySelector('[data-format]').value,targetId,targets};
   plan=await api('/import-updates/preview','POST',{...payload,discoveryTargets});
   box.innerHTML=plan.rows.map(r=>`<section class="sw-card" data-line="${r.line}"><h3>第${r.line}行 · ${esc(label[r.action])} · ${esc(r.selectionNo||'')}</h3>${r.error?`<p>${esc(r.error)}</p>`:''}${r.warning?`<p>${esc(r.warning)}</p>`:''}${r.candidates?`<select data-target><option value="">请选择目标后重新预览</option>${r.allowNew?'<option value="__new__">确认是独立新商品并新增选品</option>':''}${r.candidates.map(c=>`<option value="${esc(c.id)}">${esc(c.selectionNo||c.id)}</option>`).join('')}</select>`:''}${r.differences?`<label><input data-include type="checkbox" checked>处理本行${r.action==='new'?'，已确认该采购来源并新增选品':''}</label><table><thead><tr><th>字段</th><th>当前值</th><th>导入值</th><th>操作</th></tr></thead><tbody>${r.differences.map(d=>`<tr><td>${esc(({sourceUrl:"采购链接",custom_商品长标题中文:"商品标题",custom_单个采购价:"采购价（人民币）",custom_单个净重g:"净重（克）",custom_miwa_selection_notes:"选品备注",supplier:"供应商",supplierReference:"供应商原始资料",skuSourceFiles:"SKU原文件",specificationAttributes:"SKU属性",fixedSpecifications:"固定规格"})[d.field]||fieldLabel(d.field)||d.field)}</td><td>${esc(fieldValue(d.field,d.old))}</td><td>${esc(fieldValue(d.field,d.value))}</td><td>${d.action==='supplement'?'补空':`<label><input type="checkbox" data-update="${esc(d.field)}">确认更新</label>`}</td></tr>`).join('')}</tbody></table>`:''}</section>`).join('');
   box.querySelectorAll('[data-target]').forEach(el=>el.onchange=()=>{targets[el.closest('[data-line]').dataset.line]=el.value;apply.hidden=true;status.textContent='目标已选择，请重新解析预览';});
   for(const r of plan.rows){if(!r.discoveryCandidates)continue;const section=box.querySelector('[data-line="'+r.line+'"]'),label=document.createElement('label'),select=document.createElement('select');label.textContent='关联原商品发现（请核实后选择）';select.innerHTML='<option value="">待确认：请选择发现记录</option><option value="__none__">确认本商品不来自商品发现</option>'+r.discoveryCandidates.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.discoverer+' · '+c.title)+'</option>').join('');label.append(select);section.prepend(label);select.onchange=()=>{discoveryTargets[r.line]=select.value;preview();};}
   status.textContent='请核对目标、字段差异及采购来源。更新项默认不勾选。';apply.hidden=false;
  }catch(e){status.textContent=e.message;}
 };
 if(observation||options.file){dialog.querySelector('[data-file]').hidden=true;dialog.querySelector('[data-format]').disabled=true;}
 if(options.format==='sku'){dialog.querySelector('h2').textContent='SKU表格导入 · 差异确认';dialog.querySelector('[data-format]').closest('label').hidden=true;}
 dialog.querySelector('[data-preview]').onclick=preview;
 dialog.querySelector('[data-file]').onchange=()=>{plan=null;pendingPayload=null;targets={};apply.hidden=true;box.replaceChildren();};
 dialog.querySelector('[data-format]').onchange=()=>{plan=null;apply.hidden=true;box.replaceChildren();};
 apply.onclick=async()=>{apply.disabled=true;try{
  const rows=plan.rows.map(r=>{const section=box.querySelector(`[data-line="${r.line}"]`);return {line:r.line,skip:section.querySelector('[data-include]')?.checked===false,confirmPurchase:r.action==='new',updateFields:[...section.querySelectorAll('[data-update]:checked')].map(e=>e.dataset.update)};});
  const result=await api('/import-updates/apply','POST',{planId:plan.id,confirm:true,rows});
  status.textContent=Object.entries(result.counts).map(([k,v])=>`${label[k]} ${v}`).join('；');
  box.innerHTML=result.results.map(r=>`<p>第${r.line}行：${esc(label[r.status])} ${esc(r.selectionNo||'')} ${esc(r.error||'')}${r.id?` <a href="/#/product-home?view=entry&id=${encodeURIComponent(r.id)}">打开原选品</a>`:''}</p>`).join('');
  box.querySelectorAll('a').forEach(a=>a.onclick=()=>dialog.close());apply.hidden=true;
  if(options.onApplied && result.counts.error===0){dialog.onclose=()=>{dialog.remove();options.onApplied();};}
 }catch(e){status.textContent=e.message;}finally{apply.disabled=false;}};
 if(options.file)preview();
}
