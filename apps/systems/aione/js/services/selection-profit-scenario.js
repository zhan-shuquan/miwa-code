// Presentation of the existing /calculate contract; no costing formulas live here.
export const totalKeys = ['到日本仓成本','日本配送日本','平台交易成本','销售运营成本'];
export const finite = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
export function costValue(pricing, key) {
  if (pricing?.status !== 'estimated') return null;
  const r = pricing.results || {};
  if (key === 'totalCost') {
    const values = totalKeys.map(k => r['custom_' + k]);
    return values.every(finite) ? values.reduce((a,b)=>a+Number(b),0) : null;
  }
  const value = key.startsWith('operation:') ? pricing.operationFees?.[Number(key.slice(10))]
    : key.startsWith('breakdown:') ? pricing.breakdown?.[key.slice(10)] : r['custom_' + key];
  // The reviewed ERP contract returns 0 when no positive target price is achievable.
  if (key==='目标毛利率达标售价' && Number(value)<=0) return null;
  return finite(value) ? Number(value) : null;
}
// Formal input currently uses step=any; do not invent a new rounding restriction.
export function trialValue(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return {state:'empty',value:null};
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) && Number.isFinite(Number(text)) && Number(text)>0
    ? {state:'valid',value:Number(text)} : {state:'invalid',value:null};
}
export function judgement(pricing, price) {
  const profit=costValue(pricing,'运营后毛利润'), rate=costValue(pricing,'运营后毛利率');
  if (!(price>0) || profit===null || rate===null || pricing?.reconciliation?.status==='mismatch') return '数据不足：等待必要成本及售价';
  if (profit<0) return '亏损风险';
  if (profit===0) return '保本状态';
  const target=pricing.calculationContext?.targetMargin;
  return !finite(target) ? '已有盈利，目标利润率待配置' : rate<Number(target) ? '低于目标利润率' : '达到目标利润率';
}
export function composition(pricing, price) {
  const parts=totalKeys.map(k=>costValue(pricing,k)), profit=costValue(pricing,'运营后毛利润');
  if (!(price>0) || parts.some(v=>v===null || v<0) || profit===null || pricing?.reconciliation?.status==='mismatch') return null;
  // Coupon cost is already included in the ERP operating total, never subtract it twice.
  const values=[parts[0],parts[1],parts[2]+parts[3],Math.max(0,profit)];
  if (Math.abs(parts.reduce((a,b)=>a+b,0)+profit-price)>0.05) return null;
  return {values,loss:Math.max(0,-profit),total:values.reduce((a,b)=>a+b,0)};
}
// One ephemeral scalar per mounted selection workspace; never attached to record.data.
export function createTrialScenario(calculate, changed) {
  let raw='', result=null, error='', pending=false, revision=0;
  return {
    get state() {return {raw,...trialValue(raw),result,error,pending};},
    set(value) {raw=value; result=null; error=''; pending=false; revision++;},
    invalidate() {result=null; error=''; pending=false; revision++;},
    async refresh(data) {
      const seq=++revision, trial=trialValue(raw);
      result=null; error=''; pending=trial.state==='valid'; changed();
      if (!pending) return;
      try {
        // Request-only override. The canonical business object is never mutated.
        const response=await calculate({...data,custom_实际售价:trial.value});
        if(seq!==revision)return;
        result=response;
      } catch(e) {if(seq!==revision)return;error=e.message;}
      if(seq===revision){pending=false;changed();}
    },
    dispose(){revision++;},
  };
}
