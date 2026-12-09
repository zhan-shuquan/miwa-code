// Runs only after the user invokes the extension, in the already-open page.
// No network calls, cookies, hidden application state or platform API access.
export function captureVisibleProduct(){
 const url=location.href,capturedAt=new Date().toISOString();
 if(!/(^|\.)1688\.com$/.test(location.hostname))return {url,capturedAt};
 const meta=key=>document.querySelector(`meta[property="${key}"]`)?.content||'';
 const products=[];
 function visit(v,depth=0){if(!v||depth>4)return;if(Array.isArray(v)){v.slice(0,30).forEach(x=>visit(x,depth+1));return;}if(typeof v!=='object')return;if([v['@type']].flat().includes('Product'))products.push(v);if(v['@graph'])visit(v['@graph'],depth+1);}
 for(const el of [...document.querySelectorAll('script[type="application/ld+json"]')].slice(0,10)){try{if(el.textContent.length<100000)visit(JSON.parse(el.textContent));}catch{}}
 if(products.length!==1 && /登录|验证码|安全验证|访问受限/.test(document.title))return {url,capturedAt,raw:{status:"blocked-or-login",message:"请正常完成访问验证，未提取商品资料"}};
 const p=products.length===1?products[0]:{};
 const offers=Array.isArray(p.offers)?p.offers:p.offers?[p.offers]:[];
 const offer=offers.length===1?offers[0]:{};
 const number=v=>typeof v==='number'?v:typeof v==='string'&&/^\d+(\.\d+)?$/.test(v.trim())?Number(v):null;
 const amount=number(offer.price),weight=number(p.weight?.value);
 const imageValues=[meta('og:image'),...[p.image||[]].flat().map(v=>typeof v==='string'?v:v?.url)].filter(Boolean);
 const images=[...new Set(imageValues)].filter(v=>{try{return ['http:','https:'].includes(new URL(v).protocol);}catch{return false;}}).slice(0,12);
 return {url,capturedAt,title:String(p.name||meta('og:title')||document.title||'').slice(0,1000),images,
  ...(amount!=null && offer.priceCurrency==='CNY'?{price:{value:amount,currency:'CNY'}}:{}),
  ...(weight!=null && ['g','GRM'].includes(p.weight?.unitCode||p.weight?.unitText)?{weight:{value:weight,unit:'g'}}:{}),
  raw:{structuredProducts:JSON.stringify(products).slice(0,16000),supplier:offer.seller?.name||'',minimumOrder:offer.eligibleQuantity||null,description:String(p.description||'').slice(0,3000),status:products.length===1?'single-structured-product':'metadata-only-or-ambiguous',sku:'未唯一识别，优先导入官方采购助手SKU文件',detailImages:'未可靠识别，Stage04完善'}};
}
