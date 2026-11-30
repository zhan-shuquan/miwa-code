import {MARKET_RULES,cycleChart,priceChart,escapeHtml as esc,businessDate} from '../../../js/services/market-research.js';
import {assessmentValue,marketSummary,safeWebUrl} from '../../../js/services/selection-assessment.js';
import {costValue} from '../../../js/services/selection-profit-scenario.js';
import {reportDocument,reportSection as section,reportText as text} from './business-report-template.js';
export function marketReportHtml({record,pricing,assets,brand,generatedAt,actorName}){
 const d=record.data,m=assessmentValue(record).market,stats=marketSummary(m),rationale=d.selectionRationale;
 const image=id=>assets.find(a=>a.id===id)?.uri||'',img=id=>image(id)?`<img src="${image(id)}" alt="参考图片">`:'',money=v=>v==null?'待补充':'¥'+Number(v).toLocaleString('ja-JP',{maximumFractionDigits:2});
 const link=v=>safeWebUrl(v)?`<a href="${esc(safeWebUrl(v))}" target="_blank" rel="noopener noreferrer">${esc(v)}</a>`:'';
 const actual=Number(d.custom_实际售价)>0?Number(d.custom_实际售价):null;
 const metric=(label,value)=>`<div class="fact">${label}<b>${esc(value)}</b></div>`;
 const rate=key=>actual&&costValue(pricing,key)!=null?costValue(pricing,key).toFixed(2)+'%':'待补充';
 const localTime=v=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',dateStyle:'short',timeStyle:'medium'}).format(new Date(v))+'（日本时间）':'待记录';
 const main=assets.find(a=>a.role==='product');
 let body=(record.demo?'<p class="badge">演示数据 · 仅用于页面及报告验收，不代表真实市场调查</p>':'')+section('01 商品概况',`<div class="hero">${main?img(main.id):'<div class="hint">商品主图待补充</div>'}<div><h3>${esc(d.item_name||d.custom_商品长标题中文||'待补充名称')}</h3>${text('选品编号',record.selectionNo)}${text('正式货号',d.item_code||'尚未取得')}${text('调研记录操作人',record.assessments?.updatedBy||'待记录')}${text('报告生成人',actorName)}${text('调研资料更新',localTime(record.assessments?.updatedAt))}</div></div>`);
 body+=section('02 市场定位',text('目标客户',m.targetCustomer||'待判断')+text('主要使用场景',m.usage)+text('商品定位',m.positioning||'待判断')+text('消费需求',m.demandDescription));
 body+=section('03 核心市场数据',`<div class="facts">${metric('竞品数量',stats.count)}${metric('最低售价',money(stats.min))}${metric('最高售价',money(stats.max))}${metric('平均售价',money(stats.average))}${metric('实际售价',money(actual))}${metric('预计销售总成本',money(costValue(pricing,'totalCost')))}${metric('未运营利润率',rate('未运营毛利率'))}${metric('运营后利润率',rate('运营后毛利率'))}</div><p class="meta">利润沿用现有ERP试算规则；金额为JPY。不同规格及套装需结合比较说明。${esc(pricing.status==='estimated'?'':'成本信息不完整。')}</p>`);
 body+=section('04 竞品分析',priceChart(m.competitors,actual)+(m.competitors.map((c,i)=>`<div class="card"><div class="grid"><div>${img(c.assetId)}</div><div><h3>${esc(c.name||'竞品'+(i+1))}</h3>${text('销售平台',record.channelNames?.[c.platform]||c.platform||'待补充')}${text('售价',money(c.price))}${text('评分 / 评价数量 / 销量',[c.rating??'待补充',c.reviews??'待补充',c.sales??'未获得真实销量'].join(' / '))}${text('主要卖点',c.sellingPoints)}${text('比较说明',c.comparison)}${text('数据来源',c.dataSource)}${text('调研日期',c.researchDate||'待补充')}${link(c.url)}</div></div></div>`).join('')||'<p>尚无竞品资料。</p>'));
 body+=section('05 销售周期',text('商品销售类型',m.salesType||'待判断')+cycleChart(m.cycle)+text('库存风险',m.inventoryRisk)+text('销售周期说明',m.cycleNotes));
 if(m.painPoints.length)body+=section('06 消费者痛点与改进方向',m.painPoints.map(p=>`<div class="card">${text('消费者痛点／竞品问题',p.problem)}${text('美和商品改进方向',p.improvement)}${img(p.assetId)}${link(p.url)}</div>`).join(''));
 body+=section('07 商品竞争力',text('市场需求',m.demand)+text('竞争程度',m.competition)+text('竞争优势',m.advantages.join('、')||'待判断'));
 body+=section('08 风险分析',`<table><thead><tr><th>风险项目</th><th>当前判断</th></tr></thead><tbody>${MARKET_RULES.risks.map(k=>`<tr><td>${k}</td><td>${esc(m.risks[k])}</td></tr>`).join('')}</tbody></table>${text('风险说明及解决方案',m.riskNotes)}<p class="hint">日本销售合规及知识产权未完成实际核实前，不构成通过或安全保证。</p>`);
 body+=section('09 最终选品建议',`<div class="conclusion">${text('推荐结论',m.recommendation)}${text('选品依据',rationale||'待补充')}${text('后续工作建议',m.nextSteps)}</div>`);
 const references=assets.filter(a=>a.role==='market');if(references.length)body+=section('市场参考图文资料',references.map(a=>{const n=m.assetNotes[a.id]||{};return `<div class="reference"><h3>${esc(n.title||a.filename)}</h3>${img(a.id)}${text('图片说明',n.description)}${link(n.url)}</div>`;}).join(''));
 body+=`<p class="meta">报告由现有已保存资料程序化生成；未调用AI、采购或上架。生成时间：${esc(localTime(generatedAt))} · 日本业务日期：${businessDate(new Date(generatedAt))}</p>`;
 return reportDocument({title:'精品选品市场调研报告',subtitle:(d.item_name||record.selectionNo)+' · '+(d.item_code||record.selectionNo),brand,body});
}
