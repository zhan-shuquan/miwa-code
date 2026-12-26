import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {renderObjectCards,businessModulesHtml} from '../js/components/object-presenter.js';
import {channelSummary,productModules,profitText,projection,channelsHtml,responsibilityText} from '../js/pages/erp-product-catalog.js';
import {productBusinessRoute} from '../js/config/selection-navigation.js';
test('formal product uses the existing presenter with read-only modules and escaped fields',()=>{
 const host={innerHTML:''};renderObjectCards(host,[{id:'ERP-1',name:'<script>bad</script>'}],{variant:'product',title:p=>p.name,number:p=>p.id,href:()=> '#/product-home?view=products&id=ERP-1',detailLabel:'查看正式商品',mediaAction:'image',business:()=>({readOnly:true,subtitle:'分类 · SKU 2',relations:[{label:'商品负责人',person:'86001'}],modules:[{key:'listing',label:'商品上架',status:'待核实'}],metrics:[{label:'库存',value:0}],time:'建档未记录'})});
 assert(!host.innerHTML.includes('<script>'));assert(host.innerHTML.includes('&lt;script&gt;'));assert(host.innerHTML.includes('data-object-action="image"'));assert(!host.innerHTML.includes('&amp;tab='));assert(host.innerHTML.includes('>0</strong>'));
});
test('selection module deep links remain unchanged unless explicit readonly variant',()=>{const html=businessModulesHtml({modules:[{key:'sample',label:'样品测试',status:'待采购'}]},'#/product-home?view=entry&id=existing');assert(html.includes('&amp;tab=sample'));});
test('channel summaries count store records, not SKU prices, and preserve separate platforms',()=>{const p={channels:[{platform:'Rakuten',storeId:'one',publication:'verified',prices:[1,2,3]},{platform:'Rakuten',storeId:'two',publication:'pending'},{platform:'Amazon',storeId:'a',publication:'unknown'}]};const groups=channelSummary(p);assert.equal(groups.length,2);assert.equal(groups[0].rows.length,2);assert.equal(groups[0].label,'1店已核实发布');});
test('existing product route now carries exact ERP identity and does not route to old writes',()=>{assert.equal(productBusinessRoute('#/product-home?view=products&id=ERP-1').id,'ERP-1');const source=readFileSync(new URL('../js/pages/product-home-current.js',import.meta.url),'utf8');assert(!source.includes('product-manual-entry'));assert(source.includes('initErpProductCatalog'));});

test('locked four modules and two-by-two metrics use shared presenter without affecting selection',()=>{
 const p={id:'ERP1',status:null,channels:[]};const modules=productModules(p);assert.deepEqual(modules.map(m=>m.label),['图片制作','视频制作','商品上架','商品运营']);
 const html=businessModulesHtml({objectId:p.id,modules});assert.equal((html.match(/<button/g)||[]).length,4);assert(html.includes('data-module="video"'));assert(html.includes('视频制作：待核实'));
 assert.equal(profitText({estimatedProfit:{status:'partial',min:0,max:12.5,covered:1,total:2}}),'0–12.5%（部分 1/2）');assert.equal(profitText({}),'待计算');
});


test('verified product URLs reject internal paths and platform homepages', async()=>{
 const {productSaleUrl,profitRange}=await import('../js/services/erp-product-facts.js');
 for(const value of ['http://localhost:8081','https://item.rakuten.co.jp/','https://evil.test/a/b/','https://user:pass@item.rakuten.co.jp/a/b/'])assert.equal(productSaleUrl(value,'Rakuten'),null);
 assert.equal(productSaleUrl('https://item.rakuten.co.jp/shop/product/','Rakuten'),'https://item.rakuten.co.jp/shop/product/');
 assert.equal(productSaleUrl('https://www.amazon.co.jp/dp/B012345678','Amazon'),'https://www.amazon.co.jp/dp/B012345678');
 assert.equal(productSaleUrl('https://shop.tiktok.com/view/product/123456','TikTok Shop'),'https://shop.tiktok.com/view/product/123456');
 assert.deepEqual(profitRange([{min:0,max:0,status:'estimated',covered:1,total:1},{min:10,max:20,status:'partial',covered:1,total:2}]),{status:'partial',min:0,max:20,covered:2,total:3});
 assert.equal(profitRange([null]).status,'pending');
});

test('media-aside has one metric block; selection stays default',()=>{
 const p={id:'ERP1',itemCode:'ERP1',name:'长名称',category:'分类',brand:'品牌',skuCount:2,channels:[],selectionContributor:{state:'verified',memberId:'86000'},ownerMemberId:'86001'};
 const host={innerHTML:''};renderObjectCards(host,[p],{variant:'product',title:p=>p.name,business:projection});
 assert(host.innerHTML.includes('miwa-object-card--media-aside'));assert.equal((host.innerHTML.match(/miwa-object-business__metrics--two/g)||[]).length,1);
 assert(host.innerHTML.includes('选品人'));assert(!host.innerHTML.includes('86001'));assert(!host.innerHTML.includes('分配'));
 assert.deepEqual(projection(p).metrics.map(m=>m.label),['采购价 CNY','ERP库存','在售价格 JPY','预计利润率']);
 const original={innerHTML:''};renderObjectCards(original,[p],{variant:'product',business:()=>({relations:[],modules:[],metrics:[]})});assert(!original.innerHTML.includes('media-aside'));
});
test('one summary for 1/3/10/25 stores and all platforms; same list aggregate',()=>{
 for(const count of [1,3,10,25]){const p={itemCode:'X',channels:Array.from({length:count},(_,i)=>({platform:['Rakuten','Amazon','TikTok Shop','Yahoo','Shopify','Other'][i%6],storeId:String(i),publication:'unknown'}))};
 const html=channelsHtml(p),list=channelsHtml(p,true);assert.equal((html.match(/<button/g)||[]).length,1);assert.equal((html.match(/miwa-object-channel-summary__platforms/g)||[]).length,1);assert(html.includes(count+'店'));assert(list.includes(count+'店'));assert(!list.includes('__platforms'));if(count>=10)assert(html.includes('其他 +4'));
 }
 assert.equal(responsibilityText({state:'restricted',memberId:'86000'}),'受限');assert.equal(responsibilityText({state:'unassigned'}),'未分配');
});


test('listing task popup and sales channel popup have separate responsibilities',()=>{
 const source=readFileSync(new URL('../js/pages/erp-product-catalog.js',import.meta.url),'utf8');
 const listing=source.split('function renderListing(body,p){')[1].split('function renderChannels')[0];
 const sales=source.split('function renderChannels(body,p){')[1].split('function interactions')[0];
 assert(listing.includes('p.channels'));assert(listing.includes('listingResponsibility'));
 for(const field of ['c.prices','c.productUrl','c.operationsResponsibility','c.estimatedProfit'])assert(!listing.includes(field));
 assert(!sales.includes('listingResponsibility'));assert(sales.includes('operationsResponsibility'));
});

test('unstarted local image production does not replace existing ERP status',()=>{
 const p={channels:[],status:'ERP已有状态',imageProduction:{version:0}};
 assert.equal(productModules(p)[0].status,productModules({...p,imageProduction:undefined})[0].status);
});
