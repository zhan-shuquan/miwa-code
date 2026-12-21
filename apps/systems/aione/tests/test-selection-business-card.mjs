import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {selectionCardProjection} from '../js/services/selection-card-projection.js';
import {selectionBusinessFacts,selectionModuleValidation} from '../backend/src/services/selection-card-facts.js';
import {businessModulesHtml} from '../js/components/object-presenter.js';
import {batchActionEligible} from '../js/components/workspace-batch-selection.js';
const project=r=>selectionCardProjection(r,{route:'#/product-home?view=entry&id=x',date:v=>v||'',assign:null});
test('strict selection batch eligibility is opt-in; existing discovery consumer remains compatible',()=>{
 const mixed=[{owner:null},{owner:'86001'}],claim=r=>!r.owner;
 assert.equal(batchActionEligible(mixed,claim),true);
 assert.equal(batchActionEligible(mixed,claim,true),false);
 assert.equal(batchActionEligible([{owner:null}],claim,true),true);
 assert.equal(batchActionEligible([],claim),false);
 assert.equal(batchActionEligible([],claim,true),false);
 const page=readFileSync(new URL('../js/pages/selection-pool.js',import.meta.url),'utf8');
 assert.match(page,/batch:\{alwaysVisible:true,requireAllEligible:true/);
});
test('card and list compact modules preserve exact state, safe text and original tab destinations',()=>{
 const p=project({data:{item_name:'商品'},assessments:{market:{required:false},sample:{required:false}}});
 const html=businessModulesHtml(p,'#/product-home?view=entry&id=x');
 assert.equal((html.match(/<a /g)||[]).length,5);
 for(const key of ['entry','specifications','profit','market','sample'])assert(html.includes('&amp;tab='+key));
 assert.match(html,/aria-label="样品测试：无需测样"/);assert.match(html,/>−<\/span>样品测试/);
 const escaped=businessModulesHtml({modules:[{key:'entry',label:'<script>',status:'待判断',detail:'"说明"'}]},'');
 assert(!escaped.includes('<script>'));assert(escaped.includes('&lt;script&gt;'));assert(escaped.includes('&quot;说明&quot;'));
});
test('card preserves real contribution and never guesses from selector or current owner',()=>{
 const r={selector:'86000',owner:'86004',source:{platform:'1688',url:'https://detail.1688.com/offer/123.html'},createdAt:'2026-12-20'};
 let p=project(r);assert.equal(p.relations[0].person,undefined);assert.equal(p.relations[1].person,undefined);assert.equal(p.relations[2].person,'86004');
 r.businessFacts=selectionBusinessFacts([{discoverer:'86000',createdAt:'a',sources:[{channel:'乐天排行榜',url:'https://example.com'}],finderId:'86001',sourcedAt:'b',purchaseSource:{platform:'1688',url:r.source.url}}]);
 p=project(r);assert.deepEqual(p.relations.map(x=>x.person),['86000','86001','86004']);assert.equal(p.relations[0].channel,'乐天排行榜');
 assert.equal(selectionBusinessFacts([{discoverer:'86000'},{discoverer:'86001'}]).discovery,null);
 assert.equal(selectionBusinessFacts([{discoverer:'86000'},null]).discovery,null);
});

test('original application transport permits the explicitly authorized rejection action',()=>{
 const transport=readFileSync(new URL('../preview/workspace-v11/persistent-selection.js',import.meta.url),'utf8');
 assert.match(transport,/allowedListActions:\['edit','archive','restore','reject'/);
});

test('work-home business deep links allow only the existing entry and sample destinations',()=>{
 const page=readFileSync(new URL('../js/pages/miwa-work-home.js',import.meta.url),'utf8');
 const match=page.match(/businessDriven&&\/(.+)\/.test\(item.metadata.url/);
 assert(match);const allowed=new RegExp(match[1]);
 for(const url of ['#/product-home?view=entry&id=a','#/product-home?view=entry&id=a&tab=sample'])assert(allowed.test(url));
 for(const url of ['https://example.com','#/product-home?view=entry&id=a&tab=admin','#/settings','#/product-home?view=entry&id=a&tab=sample&redirect=x'])assert(!allowed.test(url));
});
test('missing prices and unknown module facts never masquerade as completed work',()=>{
 const p=project({data:{item_name:'真实对象'},assessments:{market:{required:false},sample:{required:false}}});
 assert.deepEqual(p.metrics.map(m=>m.value),['—','—','—']);
 assert.equal(p.modules[0].status,'待判断');assert.equal(p.modules[3].status,'无需调研');assert.equal(p.modules[4].status,'无需测样');
 assert.equal(project({pricing:{status:'failed',results:{custom_运营后毛利率:42}},data:{custom_实际售价:1000}}).metrics[2].value,'—');
});
test('saved validation projection does not decode archived supplier workbooks',()=>{
 const snapshot={fields:[],settings:{logistics:[]},itemAttributes:[]};
 assert.doesNotThrow(()=>selectionModuleValidation(undefined,snapshot));
 const data={skuSourceFiles:[{get base64(){throw Error('List must not parse file bytes');}}]};
 assert.doesNotThrow(()=>selectionModuleValidation(data,snapshot));
});
