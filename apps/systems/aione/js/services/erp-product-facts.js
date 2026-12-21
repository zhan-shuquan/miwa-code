// Presentation of existing ERP/selection cost results; no new profit formula.
import {costValue} from './selection-profit-scenario.js';
export function productSaleUrl(value,platform) {
 try {const u=new URL(value),h=u.hostname.toLowerCase();if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
 const valid=platform==='Rakuten'?h==='item.rakuten.co.jp'&&/^\/[^/]+\/[^/]+\/?$/.test(u.pathname)
  :platform==='Amazon'?(h==='www.amazon.co.jp'||h==='amazon.co.jp')&&/\/(?:dp|gp\/product)\/[A-Z0-9]{10}(?:\/|$)/i.test(u.pathname)
  :platform==='TikTok Shop'?(h==='shop.tiktok.com'||h==='www.tiktok.com')&&/\/(?:view\/product|product)\/\d+/.test(u.pathname):false;
 return valid?u.href:null;
 }catch{return null;}
}
export function profitRange(rows,total=rows.length) {
 const values=rows.filter(r=>r&&Number.isFinite(r.min)&&Number.isFinite(r.max));
 return {status:!values.length?'pending':values.length===total&&values.every(v=>v.status!=='partial')?'estimated':'partial',min:values.length?Math.min(...values.map(v=>v.min)):null,max:values.length?Math.max(...values.map(v=>v.max)):null,covered:values.reduce((n,v)=>n+(v.covered??1),0),total:rows.reduce((n,v)=>n+(v?.total??1),0)+(total-rows.length)};
}
export function costResultRate(result) {return result?.reconciliation?.status==='matched'?costValue(result,'运营后毛利率'):null;}
