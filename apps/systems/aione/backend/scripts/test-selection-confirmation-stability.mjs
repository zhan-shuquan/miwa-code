import assert from 'node:assert/strict';
import {decisionFacts} from '../src/services/selection-workspace-contract.js';
const confirmed = {item_code:'zsq022',sourceUrl:'https://detail.1688.com/offer/1065657004887.html',custom_单个采购价:4.7,custom_单个净重g:85,custom_实际售价:980};
assert.deepEqual(decisionFacts(confirmed),decisionFacts({...confirmed,item_name:''}));
assert.deepEqual(decisionFacts(confirmed),decisionFacts({...confirmed,item_name:null,custom_aione_coupon_mode:'百分比',custom_aione_coupon_amount:0}));
for (const change of [{item_name:'验收袜'},{custom_单个采购价:5},{custom_实际售价:990},{custom_单个净重g:0},{sourceUrl:'https://example.invalid/other'},{custom_aione_coupon_amount:10}])
  assert.notDeepEqual(decisionFacts(confirmed),decisionFacts({...confirmed,...change}));
assert.notDeepEqual(decisionFacts({...confirmed,item_name:'验收袜'}),decisionFacts({...confirmed,item_name:''}));
console.log('Confirmation stability: absent/empty optional name preserved; real decision changes invalidate.');
