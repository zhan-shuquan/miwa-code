import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {renderObjectCards,businessModulesHtml} from '../js/components/object-presenter.js';
import {channelSummary} from '../js/pages/erp-product-catalog.js';
import {productBusinessRoute} from '../js/config/selection-navigation.js';
test('formal product uses the existing presenter with read-only modules and escaped fields',()=>{
 const host={innerHTML:''};renderObjectCards(host,[{id:'ERP-1',name:'<script>bad</script>'}],{variant:'product',title:p=>p.name,number:p=>p.id,href:()=> '#/product-home?view=products&id=ERP-1',detailLabel:'查看正式商品',mediaAction:'image',business:()=>({readOnly:true,subtitle:'分类 · SKU 2',relations:[{label:'商品负责人',person:'86001'}],modules:[{key:'listing',label:'商品上架',status:'待核实'}],metrics:[{label:'库存',value:0}],time:'建档未记录'})});
 assert(!host.innerHTML.includes('<script>'));assert(host.innerHTML.includes('&lt;script&gt;'));assert(host.innerHTML.includes('data-object-action="image"'));assert(!host.innerHTML.includes('&amp;tab='));assert(host.innerHTML.includes('>0</strong>'));
});
test('selection module deep links remain unchanged unless explicit readonly variant',()=>{const html=businessModulesHtml({modules:[{key:'sample',label:'样品测试',status:'待采购'}]},'#/product-home?view=entry&id=existing');assert(html.includes('&amp;tab=sample'));});
test('channel summaries count store records, not SKU prices, and preserve separate platforms',()=>{const p={channels:[{platform:'Rakuten',storeId:'one',publication:'verified',prices:[1,2,3]},{platform:'Rakuten',storeId:'two',publication:'pending'},{platform:'Amazon',storeId:'a',publication:'unknown'}]};const groups=channelSummary(p);assert.equal(groups.length,2);assert.equal(groups[0].rows.length,2);assert.equal(groups[0].label,'1店已核实发布');});
test('existing product route now carries exact ERP identity and does not route to old writes',()=>{assert.equal(productBusinessRoute('#/product-home?view=products&id=ERP-1').id,'ERP-1');const source=readFileSync(new URL('../js/pages/product-home-current.js',import.meta.url),'utf8');assert(!source.includes('product-manual-entry'));assert(source.includes('initErpProductCatalog'));});
