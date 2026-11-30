import {costValue,composition,judgement,finite} from '../services/selection-profit-scenario.js';
const amount=v=>finite(v)?'¥'+Number(v).toLocaleString('ja-JP',{maximumFractionDigits:2}):'—';
const row=(label,key)=>`<div class="sw-cost-row"><span>${label}</span><b data-cost="${key}">—</b></div>`;

// Relocate existing dynamic-form nodes. Preserve field bindings, permissions and listeners.
export function arrangeProfitWorkspace(root) {
  const split=root.querySelector('.sw-split'), main=split.firstElementChild, aside=split.querySelector('.sw-profit');
  const panel=document.createElement('section'); panel.dataset.profitPanel=''; panel.className='sw-profit-main';
  main.append(panel);
  const cost=root.querySelector('[data-layout-group="cost"]');
  if(cost){
    panel.append(cost);cost.open=true;cost.classList.add('sw-profit-cost');
    const heading=cost.querySelector('summary'); if(heading)heading.lastChild.textContent='成本核算';
    const grid=cost.querySelector('.sw-grid');
    const categories=[['到日本仓成本','breakdown:purchase_jpy','breakdown:cn_domestic','国际物流成本','中国包装成本','breakdown:duty'],['日本配送日本','日本包装成本','日本配送费'],['平台交易成本'],['销售运营成本']];
    for(const keys of categories){const column=document.createElement('div');column.className='sw-cost-column';
      for(const key of keys){const field=grid.querySelector(`[data-cost="${key}"]`)?.closest('.sw-cost-row');if(field)column.append(field);}
      if(keys[0]==='平台交易成本'){
        column.insertAdjacentHTML('beforeend','<div class="sw-cost-row"><span>销售平台</span><b data-profit-platform>—</b></div><div class="sw-cost-row"><span>平台费率</span><b data-profit-platform-rate>—</b></div>');
      }
      if(keys[0]==='销售运营成本') column.insertAdjacentHTML('beforeend',['优惠券','积分','广告','其他运营费用'].map((label,i)=>row(label,'operation:'+i)).join(''));
      grid.append(column);
    }
    const total=grid.querySelector('[data-cost="totalCost"]')?.closest('.sw-cost-row');if(total)grid.append(total);
  }
  for(const id of ['operations','strategy','pricing','profit']){
    const group=root.querySelector(`[data-layout-group="${id}"]`);if(!group)continue;
    group.open=true;panel.append(group);group.classList.add('sw-profit-'+id);
  }
  const pricing=panel.querySelector('[data-layout-group="pricing"]');
  for(const [key,label] of [['到日本仓成本','到日本总成本'],['未运营毛利润','未运营预计利润'],['未运营毛利率','未运营预计利润率'],['运营后毛利润','运营后预计利润'],['运营后毛利率','运营后预计利润率']]){
    const name=panel.querySelector(`[data-cost="${key}"]`)?.previousElementSibling;
    if(name){const text=[...name.childNodes].find(n=>n.nodeType===3);if(text)text.textContent=label;}
  }
  pricing?.querySelector('.sw-grid').insertAdjacentHTML('afterbegin',row('实际售价（JPY）','实际售价'));
  const context=root.querySelector('.sw-context-help');if(context&&pricing)pricing.append(context);
  const facts=root.querySelector('[data-platform-facts]');if(facts&&context){facts.hidden=false;context.append(facts);}
  // Reuse the same controls, moving only the coupon unit into its input suffix.
  const mode=panel.querySelector('[data-coupon-mode]');
  if(mode){
    const field=mode.closest('.sw-field'),label=field.querySelector('label'),caption=label.querySelector('span');
    const input=field.querySelector('input[data-field]'),box=document.createElement('div');box.className='sw-coupon-input';
    mode.removeAttribute('style');caption.textContent='优惠券';input.setAttribute('aria-label','优惠券');
    box.append(input,mode);label.append(box);
  }
  const strategy=panel.querySelector('textarea[data-field="operatingStrategy"]');
  if(strategy){
    const input=document.createElement('input');
    for(const attr of strategy.attributes)if(!['rows','cols','style','data-auto-grow'].includes(attr.name))input.setAttribute(attr.name,attr.value);
    input.type='text';input.value=strategy.value;input.title=strategy.value;
    // The canonical data object retains historical multiline text until explicitly edited.
    strategy.replaceWith(input);panel.querySelector('[data-expand-text="operatingStrategy"]')?.remove();
  }
  const audit=root.querySelector('[data-reconciliation]');if(audit&&cost)cost.append(audit);
  const status=root.querySelector('[data-profit]');if(status)panel.prepend(status);
  // Any configured residual computed groups remain accessible in Main.
  for(const group of [...aside.querySelectorAll('[data-layout-group]')])panel.append(group);
  aside.insertAdjacentHTML('beforeend',`<section class="sw-live-profit" aria-label="共享实时利润分析">
    <h2>实时利润分析 <small data-scenario-label>正式售价</small></h2>
    <div data-scenario-summary></div>
    <div class="sw-cost-row"><span>实际售价（JPY）</span><b data-actual-price>—</b></div>
    <label class="sw-trial-label">试算售价（JPY）<input data-trial-price type="text" inputmode="decimal" autocomplete="off" placeholder="输入临时售价" aria-describedby="sw-trial-status"></label>
    <div class="sw-trial-actions"><button type="button" data-trial-reset>重置</button><button type="button" data-trial-adopt class="sw-primary" disabled>采用试算售价</button></div>
    <small id="sw-trial-status" data-trial-status role="status"></small>
    <div class="sw-profit-pair" data-scenario-profit></div>
    <figure class="sw-profit-composition" data-composition></figure>
    <section class="sw-business-judgement"><strong>经营判断</strong><p data-judgement></p></section>
    <section class="sw-ai-pricing"><strong>AI定价建议</strong><p>待分析 · 现有AI服务尚未启用。市场价格与竞争力仍需市场资料验证。</p></section>
  </section>`);
  return {panel,aside};
}

export function renderProfitScenario(root,{data,formal,trial,formalError='',canAdopt=true}) {
  const active=trial.state==='valid', invalid=trial.state==='invalid';
  const price=active?trial.value:Number(data.custom_实际售价);
  const p=active?trial.result:formal, error=active?trial.error:formalError;
  const available=!invalid&&!error&&p?.status==='estimated';
  const value=key=>available?costValue(p,key):null;
  const aside=root.querySelector('.sw-live-profit');
  aside.querySelector('[data-scenario-label]').textContent=active?'试算中':invalid?'试算无效':'正式售价';
  aside.querySelector('[data-actual-price]').textContent=amount(data.custom_实际售价);
  aside.querySelector('[data-trial-adopt]').disabled=!canAdopt||!active||trial.value===Number(data.custom_实际售价);
  aside.querySelector('[data-trial-status]').textContent=invalid?'请输入大于0的有效售价；正式资料未改变。':error|| (active?(trial.pending?'试算中…':'临时试算，未修改正式售价。'):'试算不会自动保存。');
  const metrics=[['预计销售总成本','totalCost'],['目标利润率达标售价','目标毛利率达标售价']];
  aside.querySelector('[data-scenario-summary]').innerHTML=metrics.map(([label,key])=>`<div class="sw-cost-row"><span>${label}</span><b>${amount(key==='totalCost'&&!(price>0)?null:value(key))}</b></div>`).join('');
  const profit=price>0?value('运营后毛利润'):null,rate=price>0?value('运营后毛利率'):null;
  aside.querySelector('[data-scenario-profit]').innerHTML=`<div><span>${active?'试算':'预计'}单件利润</span><b class="${profit<0?'sw-loss':''}">${amount(profit)}</b></div><div><span>${active?'试算':'预计'}利润率</span><b class="${rate<0?'sw-loss':''}">${rate===null?'—':rate.toFixed(2)+'%'}</b></div>`;
  const chart=available?composition(p,price):null, figure=aside.querySelector('[data-composition]');
  if(!chart)figure.innerHTML='<p>利润构成 · 待有效售价与完整成本</p>';
  else {
    const labels=['到日本成本','日本履约成本','平台及运营费用','预计利润'];
    let offset=0;
    const stops=chart.values.map((n,i)=>{const from=offset;offset+=chart.total>0?n/chart.total*100:0;return `var(--sw-chart-${i}) ${from}% ${offset}%`;});
    figure.innerHTML=`<div class="sw-profit-donut" role="img" aria-label="${chart.loss?'亏损场景成本构成':'成本及利润构成'}" style="background:conic-gradient(${stops.join(',')})"><div><small>${active?'试算售价':'实际售价'}</small><b>${amount(price)}</b></div></div><figcaption>${labels.map((s,i)=>`<div><i class="sw-chart-key-${i}"></i><span>${s}</span><b>${amount(chart.values[i])}</b></div>`).join('')}${chart.loss?`<p class="sw-loss">亏损场景 · 亏损 ${amount(chart.loss)}；圆环为成本构成。</p>`:''}</figcaption>`;
  }
  aside.querySelector('[data-judgement]').textContent=available?judgement(p,price):'数据不足：等待必要成本及售价';
  aside.querySelector('[data-judgement]').classList.toggle('sw-loss',profit!==null&&profit<0);
  const platform=root.querySelector('[data-profit-platform]');
  if(platform){const option=root.querySelector('[data-field="salesPlatform"] option:checked');platform.textContent=option?.textContent||data.salesPlatform||'待选择';}
}
