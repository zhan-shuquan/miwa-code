// Shared deterministic metadata reader. In the extension it runs only on user action.
export function captureOpportunityMetadata(input) {
 const page=input||{url:location.href,title:document.title,metas:[...document.querySelectorAll('meta[property],meta[name],meta[itemprop]')].map(e=>({key:e.getAttribute('property')||e.getAttribute('name')||e.getAttribute('itemprop'),value:e.content})),json:[...document.querySelectorAll('script[type="application/ld+json"]')].filter(e=>e.textContent.length<500000).slice(0,20).map(e=>e.textContent)};
 const meta=k=>page.metas.find(m=>m.key?.toLowerCase()===k)?.value||'';
 const products=[];function visit(v,depth=0){if(!v||depth>6)return;if(Array.isArray(v)){v.slice(0,100).forEach(x=>visit(x,depth+1));return;}if(typeof v!=='object')return;if([v['@type']].flat().includes('Product'))products.push(v);if(v['@graph'])visit(v['@graph'],depth+1);if(v.mainEntity)visit(v.mainEntity,depth+1);}
 for(const j of page.json){try{visit(JSON.parse(j));}catch{}}
 const p=products.length===1?products[0]:{},offers=[p.offers||[]].flat(),o=offers.length===1?offers[0]:{};
 const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:typeof v==='string'&&/^\d+(\.\d+)?$/.test(v.trim())?Number(v):null;
 const amount=num(o.price??(o.lowPrice===o.highPrice?o.lowPrice:undefined)??(meta('product:price:amount')||meta('og:price:amount')||meta('price')));
 const currency=String(o.priceCurrency||meta('product:price:currency')||meta('og:price:currency')||meta('pricecurrency')).toUpperCase();
 const low=num(o.lowPrice??meta('lowprice')),high=num(o.highPrice??meta('highprice'));
 const range=low!=null&&high!=null&&high>low;
 const title=String(p.name||meta('og:title')||meta('twitter:title')||page.title||'').trim().slice(0,1000);
 const blocked=/^(instagram$|ログイン|login|登录|アクセスが集中|access denied|just a moment)/i.test(title)&&!p.name;
 const image=[p.image||[]].flat().map(x=>typeof x==='string'?x:x?.url).concat(meta('og:image'),meta('twitter:image')).find(Boolean);
 let images=[];try{const u=new URL(image,page.url);if(image&&['http:','https:'].includes(u.protocol))images=[u.href];}catch{}
 return {url:page.url,capturedAt:new Date().toISOString(),title:blocked?'':title,images:blocked?[]:images,...(!blocked&&(amount!=null||range)&&/^[A-Z]{3}$/.test(currency)?{price:{value:range?low:amount,currency,...(range?{maxValue:high,kind:'range'}:{kind:'single'})}}:{}),raw:{status:blocked?'blocked-or-generic-page':'public-page-metadata',productCount:products.length}};
}
