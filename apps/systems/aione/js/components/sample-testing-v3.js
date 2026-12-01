import {FIXED_SAMPLE_GOAL} from '../services/sample-test-links.js';
import {SAMPLE_DISPOSITIONS,sampleLifecycle,sampleTokyoDate} from '../services/sample-lifecycle.js';
import {sampleSummary} from '../services/selection-assessment.js';
import {sampleChecks,samplePainRows,sampleReference} from '../services/sample-testing.js';
import {escapeHtml as esc} from '../services/market-research.js';
import {costValue} from '../services/selection-profit-scenario.js';

export function applySampleV3({panel,s,m,boot,on,dirty,guard,save,assets,getData,getPricing,refreshSummary,api,getRecord}){
 if(!s.methods.length&&boot.sampleLogistics?.methods.some(m=>m.method===getData().custom_国际物流方式))s.methods=[getData().custom_国际物流方式];
 const key='aione.sample.modules.v3.'+boot.identity.id;
 let comparison=null,compareTimer,compareSerial=0;
 const recalculate=()=>{clearTimeout(compareTimer);compareTimer=setTimeout(async()=>{const record=getRecord();if(!record?.id)return;const serial=++compareSerial;try{const result=await api('/records/'+encodeURIComponent(record.id)+'/sample-logistics','POST',{version:record.version,sample:s});if(serial!==compareSerial)return;comparison=result.comparison;refreshSummary();}catch{if(serial===compareSerial){comparison=null;refreshSummary();}}},450);};
 let stored={};try{stored=JSON.parse(localStorage.getItem(key)||'{}');}catch{}
 const input=(label,path,type='text')=>`<label>${esc(label)}<input data-assess="sample.${path}" type="${type}" ${type==='number'?'min="0" step="any"':''} value="${esc(path.split('.').reduce((v,k)=>v?.[k],s))}"></label>`;
 const action=(type,label)=>`<button type="button" data-sample-action="${type}">${label}</button>`;
 const row=html=>`<div class="sw-assessment-grid">${html}</div>`;
 const line=(label,value)=>`<div class="sw-cost-row"><span>${esc(label)}</span><b>${esc(value==null||value===''?'待补充':typeof value==='number'?Number(value.toFixed(2)):value)}</b></div>`;
 const money=v=>v==null?'待补充':Number(v).toFixed(2);
 const cards=[...panel.querySelectorAll('.sw-card')],purchase=cards[0],inspection=cards[1],photos=cards[2],tests=cards[3],pains=cards[4],legacyCost=cards[5],conclusion=cards[6];
 const field=path=>panel.querySelector(`[data-assess="sample.${path}"]`)?.closest('label');
 const hide=path=>{const el=field(path);if(el)el.hidden=true;};
 const goal=document.createElement('section');goal.className='sw-card';goal.innerHTML=`<h3>测样目标</h3><div class="sample-goal-line"><div class="sw-assessment-platforms"><label><input type="radio" name="sample-required" value="false" ${!s.required?'checked':''}>无需测样</label><label><input type="radio" name="sample-required" value="true" ${s.required?'checked':''}>需要测样</label></div><small>${FIXED_SAMPLE_GOAL}</small></div>`;
 panel.prepend(goal);
 purchase.querySelector('[data-required]').closest('label').hidden=true;
 for(const path of ['purchase','buyer','expectedDate','purchaseNotes'])hide(path);
 purchase.querySelector('.sw-assessment-url').hidden=true;
 const purchaseRow=document.createElement('div');purchaseRow.className='sw-assessment-grid sample-purchase-row';
 for(const [path,label] of [['purchaseDate','采购日期'],['arrivalDate','到样日期'],['quantity','数量'],['unitPrice','单价（CNY）'],['shipping','运费（CNY）']]){const el=field(path);el.firstChild.textContent=label;purchaseRow.append(el);}
 purchase.querySelectorAll(':scope > .sw-assessment-grid').forEach(e=>e.hidden=true);purchase.append(purchaseRow);
 const arrival=field('arrivalDate'),arrivalInput=arrival.querySelector('input'),arrive=document.createElement('button');arrive.type='button';arrive.textContent='确认已到样';arrival.append(arrive);
 on(arrive,'click',guard(async()=>{s.arrivalDate=sampleTokyoDate();arrivalInput.value=s.arrivalDate;dirty();refresh();await save();}));

 const core=document.createElement('div');core.className='sw-assessment-grid sample-measure-row';
 for(const [path,label] of [['dimensions','实测规格'],['weight','实测净重（g）'],['package.weight','包装毛重（g）'],['package.length','包装长（cm）'],['package.width','宽（cm）'],['package.height','高（cm）']]){const el=field(path);el.firstChild.textContent=label;core.append(el);}
 inspection.querySelector('h3').after(core);
 const extra=document.createElement('details');extra.className='sample-extra';extra.innerHTML='<summary>其他实测资料</summary><div class="sample-extra-main"></div><div class="sample-extra-secondary"></div><details><summary>其他历史参数与包装说明</summary><div class="sample-extra-secondary" data-extra-history></div></details>';
 for(const path of ['material','color','style','package.method'])extra.querySelector('.sample-extra-main').append(field(path));
 for(const path of ['skuId'])extra.querySelector('.sample-extra-secondary').append(field(path));
 extra.querySelector('.sample-extra-secondary').insertAdjacentHTML('beforeend',input('其他实测及差异说明','differences'));
 for(const path of ['otherParameters','package.notes'])extra.querySelector('[data-extra-history]').append(field(path));
 hide('acceptanceDate');inspection.append(extra);
 const referencePaths=['dimensions','weight','package.weight','package.length','package.width','package.height','material','color','style','package.method'];
 for(const path of referencePaths){const small=document.createElement('small');small.dataset.measureReference=path;field(path).append(small);}
 const skus=getData().skus||[];if(!s.skuId&&skus.length===1){s.skuId=String(skus[0].supplierSkuId||skus[0].code||skus[0].id);field('skuId').querySelector('select').value=s.skuId;}
 inspection.querySelectorAll('h4,.sw-hint,[data-sample-diff]').forEach(e=>e.hidden=true);
 tests.classList.add('sample-test-grid');pains.querySelector('h3').remove();pains.classList.remove('sw-card');tests.append(pains);
 legacyCost.hidden=true;legacyCost.dataset.legacySampleCost='';
 // Historical fields remain bound and stored, while the daily workflow stays compact.
 for(const path of ['testDate','owner','recheckDate'])hide(path);
 conclusion.querySelectorAll('input[readonly]').forEach(e=>e.closest('label').hidden=true);const fixes=document.createElement('details');fixes.dataset.sampleFixes='';fixes.innerHTML='<summary>问题与整改事项</summary>';for(const path of ['issues','supplierFix','logisticsFix','recheck'])fixes.append(field(path));conclusion.append(fixes);conclusion.querySelector('h3').textContent='问题与整改事项';conclusion.insertAdjacentHTML('beforeend',`<div data-test-warning></div>${action('test-confirmed','确认完成测试')}`);
 const conclusionEditor=document.createElement('details');conclusionEditor.dataset.conclusionEditor='';conclusionEditor.innerHTML='<summary aria-label="编辑测试结论">测试结论 <span>✎ 编辑</span></summary><div class="sample-conclusion-fields"></div>';
 for(const path of ['result','listing','notes'])conclusionEditor.querySelector('div').append(field(path));
 conclusion.append(conclusionEditor);conclusionEditor.hidden=true;let editorFocus=null;
 on(conclusionEditor,'input',e=>{const key=e.target.dataset.assess?.slice(7);if(!key)return;s[key]=e.target.value;e.stopPropagation();dirty();});
 const prepareAside=()=>{if(conclusionEditor.contains(document.activeElement))editorFocus=document.activeElement;conclusionEditor.hidden=true;conclusion.append(conclusionEditor);};
 const bindAside=box=>{const host=box.querySelector('[data-conclusion-host]');if(host){conclusionEditor.hidden=false;host.append(conclusionEditor);for(const el of conclusionEditor.querySelectorAll('[data-assess]'))el.disabled=!!getRecord()?.archived;if(editorFocus){editorFocus.focus();editorFocus=null;}}};
 const disposal=document.createElement('section');disposal.className='sw-card';disposal.innerHTML=`<h3>样品处理</h3><div class="sw-assessment-platforms">${SAMPLE_DISPOSITIONS.map(t=>`<label><input type="radio" name="sample-disposition" value="${t}" ${s.disposition.type===t?'checked':''}>${t}</label>`).join('')}</div><div data-disposition="保留样品">${row(input('存放位置','disposition.location')+input('保留用途','disposition.use'))}</div><div data-disposition="整改复测">${row(input('计划复测日期','disposition.plannedDate','date')+input('复测事项','disposition.retestItems'))}${action('retest-confirmed','确认复测完成')}</div><div data-disposition="退样退款">${row(input('退样日期','disposition.returnDate','date')+input('物流单号','disposition.tracking')+input('退样运费（CNY）','disposition.returnShipping','number')+input('退款到账日期','disposition.refundDate','date')+input('实际退款（CNY）','disposition.refundAmount','number'))}<div class="sample-actions">${action('return-requested','开始退样')}${action('return-shipped','确认退样已寄出')}${action('refund-received','确认退款已到账')}</div></div><div data-disposition="其他处理">${input('处理说明','disposition.notes')}</div><div data-disposition-finish>${action('disposition-completed','确认处理完成')}</div>`;
 const modules=[goal,purchase,inspection,photos,tests,conclusion,disposal];
 const details=modules.map((section,i)=>{const el=document.createElement('details');el.className='sample-module';el.dataset.sampleModule=String(i);el.open=stored[i]!==false;const title=section.querySelector('h3');el.innerHTML=`<summary><span class="sample-module-icon" aria-hidden="true">${['◎','▣','✓','▧','☷','☑','↻'][i]}</span><strong>${esc(title.textContent)}</strong><small data-module-summary></small></summary>`;title.remove();el.append(section);panel.append(el);on(el,'toggle',()=>{stored[i]=el.open;try{localStorage.setItem(key,JSON.stringify(stored));}catch{}});return el;});
 panel.querySelector('[data-sample-details]').hidden=true;
 const toolbar=document.createElement('div');toolbar.className='sample-actions';toolbar.innerHTML='<button type="button" data-expand>全部展开</button><button type="button" data-collapse>全部折叠</button>';panel.prepend(toolbar);
 on(toolbar.querySelector('[data-expand]'),'click',()=>details.forEach(d=>d.open=true));on(toolbar.querySelector('[data-collapse]'),'click',()=>details.forEach(d=>d.open=false));
 function refresh(){const state=sampleLifecycle(s),stats=sampleSummary(s,assets(),boot.assessmentRules),ref=sampleReference(getData(),s),abnormal=sampleChecks(s,boot.assessmentRules).filter(c=>c.status==='异常');
  details.slice(1).forEach(d=>d.hidden=!s.required);arrivalInput.hidden=!s.arrivalDate;arrive.hidden=!!s.arrivalDate;
  const summaries=[s.required?'需要测样':'无需测样',`${s.quantity}件 · 合计${money(state.purchaseCost)} CNY`,s.acceptanceDate||'待记录',`${assets().length}份资料`,`${stats.done}/${stats.total} · 异常${stats.abnormal}`,state.testComplete?'测试已确认完成':s.result,state.dispositionStatus];details.forEach((d,i)=>d.querySelector('[data-module-summary]').textContent=summaries[i]);
  const original={weight:ref.originalWeight,material:ref.originalMaterial,'package.method':ref.originalPackaging};
  for(const el of inspection.querySelectorAll('[data-measure-reference]')){const path=el.dataset.measureReference,v=original[path];el.textContent='原始：'+(v==null||v===''?'未记录':v)+(path==='weight'&&ref.weightDifference!=null?' · 差异：'+(ref.weightDifference>0?'+':'')+ref.weightDifference+'g':'');}
  pains.hidden=!samplePainRows(m,s).some(p=>!p.testId||p.sourceChanged);
  disposal.querySelectorAll('[data-disposition]').forEach(e=>e.hidden=e.dataset.disposition!==s.disposition.type);disposal.querySelector('[data-disposition-finish]').hidden=s.disposition.type==='待处理';
  if(abnormal.length)fixes.open=true;conclusion.querySelector('[data-test-warning]').textContent=abnormal.length?`异常：${abnormal.map(c=>c.name).join('、')}${s.result==='通过'||s.listing==='建议上架'?'；结论与异常不一致，请复核。':''}`:'';
  const tester=panel.querySelector('[data-tester]');if(tester)tester.textContent=state.testComplete?'确认人：'+(s.lifecycle.completion.actorName||'姓名待核实')+' · '+sampleTokyoDate(new Date(s.lifecycle.completion.at)):'待确认测试完成';
  const header=panel.closest('.sw-entry')?.querySelector('[data-report-header]');if(header&&!panel.hidden)header.hidden=!s.required;
 }
 on(panel,'change',e=>{if(e.target.name==='sample-required'){s.required=e.target.value==='true';dirty();}if(e.target.name==='sample-disposition'){s.disposition.type=e.target.value;if(s.disposition.type==='整改复测'&&!s.disposition.retestItems){s.disposition.retestItems=sampleChecks(s,boot.assessmentRules).filter(c=>c.status==='异常').map(c=>c.name).join('；');const el=panel.querySelector('[data-assess="sample.disposition.retestItems"]');el.value=s.disposition.retestItems;}dirty();}refresh();});
 on(panel,'input',()=>{queueMicrotask(refresh);recalculate();});
 on(panel,'click',guard(async e=>{const button=e.target.closest('[data-sample-action]');if(!button)return;const type=button.dataset.sampleAction;let allowPending=false;if(type==='test-confirmed'&&sampleChecks(s,boot.assessmentRules).some(c=>c.status==='待测试')){allowPending=window.confirm('仍有待测试项目。确认完成当前测试并保留待测试记录？');if(!allowPending)return;}button.disabled=true;try{await save({type,id:crypto.randomUUID(),allowPending});for(const el of panel.querySelectorAll('[data-assess^="sample."]')){const v=el.dataset.assess.slice(7).split('.').reduce((v,k)=>v?.[k],s);if(v!=null)el.value=v;}refresh();refreshSummary();}finally{button.disabled=false;}}));
 function summary(){refresh();const state=sampleLifecycle(s);if(!s.required)return '<h3>样品测试</h3><p>无需测样</p>';
  const stats=sampleSummary(s,assets(),boot.assessmentRules),ref=sampleReference(getData(),s),d=getData(),p=getPricing(),volume=['length','width','height'].every(k=>Number(s.package[k])>0)?s.package.length*s.package.width*s.package.height:null;
  const names={'purchase-confirmed':'确认采购','receipt-confirmed':'确认到样','inspection-confirmed':'实物验收','test-confirmed':'确认测试完成','return-requested':'开始退样','return-shipped':'退样寄出','refund-received':'退款到账','retest-confirmed':'复测完成','disposition-completed':'处理完成'};
  return `<div class="sample-conclusion-summary"><h3>测试结论</h3>${line('上架建议',s.listing)}${line('测试结果',s.result)}<div data-conclusion-host></div></div><h3>测试摘要及异常</h3>${line('完成 / 适用',stats.done+' / '+stats.total)}<progress max="100" value="${stats.percent}"></progress>${line('通过 / 异常 / 不适用',`${stats.passed} / ${stats.abnormal} / ${stats.na}`)}${line('异常项目',sampleChecks(s,boot.assessmentRules).filter(c=>c.status==='异常').map(c=>c.name).join('、')||'无')}${line('实拍资料',assets().length)}${samplePainRows(m,s).map(p=>{const c=sampleChecks(s,boot.assessmentRules).find(c=>c.id===p.testId);return line(p.problem,c?c.name+' · '+c.status:'待关联');}).join('')}<h3>经营分析</h3>${line('实际售价 JPY',d.custom_实际售价)}${line('预计销售总成本 JPY',costValue(p,'totalCost'))}${line('预计利润 JPY',costValue(p,'运营后毛利润'))}${line('预计利润率 %',costValue(p,'运营后毛利率'))}<h3>实测关键数据</h3>${line('实测规格',s.dimensions)}${line('原始 / 实测净重 g',(ref.originalWeight??'未记录')+' / '+(s.weight??'未记录'))}${line('净重差异 g',ref.weightDifference)}${line('包装尺寸 cm',[s.package.length,s.package.width,s.package.height].map(v=>v??'—').join(' × '))}${line('包装毛重 g',s.package.weight)}${line('包装体积 cm³',volume)}${line('体积 / 计费重量','待核实 ERP 规则')}<details><summary>样品物流试算</summary>${comparison?.rows.map(r=>line(r.method,r.freightJPY==null?'待核算':money(r.freightJPY)+' JPY/件')).join('')||'<p>待核算或尚未选择物流方案</p>'}</details><h3>样品业务跟踪</h3>${line('当前阶段',state.stage)}${line('下一步',state.next)}${line('采购日期',s.purchaseDate)}${line('到样日期',s.arrivalDate)}${line('测试日期',s.testDate)}<details><summary>业务时间线（日本时间）</summary>${state.events.filter(e=>names[e.type]).map(e=>line(names[e.type],`${e.date||e.businessDate} · ${e.actorName||'已记录操作人'}${e.correctionOf?'（更正）':''}`)).join('')||'<p>暂无保存记录</p>'}</details><h3>样品费用及处理</h3>${line('采购合计 CNY',money(state.purchaseCost))}${line('已确认退款 CNY',money(state.refundReceived))}${line('样品净成本 CNY',money(state.netCost))}${line('处理状态',state.dispositionStatus)}${line('测试完成',state.testComplete?'已确认':'待确认')}${line('业务闭环',state.closed?'已完成':'未完成')}<h3>样品测试报告</h3><button type="button" data-report-preview>预览报告</button><button type="button" class="sw-primary" data-report-pdf>导出报告</button>`;

 }
 recalculate();refresh();return {refresh,summary,prepareAside,bindAside};
}
