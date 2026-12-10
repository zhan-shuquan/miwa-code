// Shared read-only source evidence; never loads remote images or executes source markup.
export function mountSupplierReference(host,reference){
 if(!reference)return;
 const section=document.createElement('details');section.className='sw-card';const summary=document.createElement('summary');summary.textContent='供应商参考资料与待核实项';section.append(summary);
 const values={供应商:reference.supplier||reference.raw?.supplier,原始采购价格:reference.referencePrice,原始重量:reference.weightG,起订量:reference.raw?.minimumOrder,资料采集时间:reference.capturedAt};
 for(const [label,value] of Object.entries(values)){if(value==null||value==='')continue;const p=document.createElement('p');p.textContent=label+'：'+(typeof value==='object'?JSON.stringify(value):value);section.append(p);}
 const links=[reference.url,reference.image,...(Array.isArray(reference.images)?reference.images:[])].filter(v=>typeof v==='string');
 for(const value of [...new Set(links)]){try{const u=new URL(value);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)continue;const p=document.createElement('p'),a=document.createElement('a');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=value===reference.url?'查看采购来源':'查看原始图片来源';p.append(a);section.append(p);}catch{}}
 const raw=document.createElement('details'),title=document.createElement('summary'),pre=document.createElement('pre');title.textContent='查看原始资料';pre.textContent=JSON.stringify(reference,null,2);pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';raw.append(title,pre);section.append(raw);host.append(section);
}
