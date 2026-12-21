import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {renderObjectCards,businessModulesHtml} from '../js/components/object-presenter.js';
import {channelSummary,productModules,profitText} from '../js/pages/erp-product-catalog.js';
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
