import assert from 'node:assert/strict';
import {previewSelectionBoundary as boundary} from '../../api/selection-deployment-boundary.js';

for (const status of [401,403,404,500,503]) assert.equal(boundary('v1/selection-runtime','preview',status),null);
assert.equal(boundary('v1/selection-runtime','preview'),null);
assert.deepEqual(boundary('v1/selection-runtime','preview',200),{status:200,body:{mode:'candidate',apiBase:'/api/v1/selection-candidate',isolated:true}});
for (const path of ['v1/selection-workspace','v1/selection-workspace/records','v1/selection-workspace/batch','v1/selection-workspace/connector/next','v1/selection%2dworkspace/records','v1//selection-workspace/records','v1/SELECTION-WORKSPACE/records']) {
  assert.equal(boundary(path,'preview')?.status,403,path);
  assert.equal(boundary(path,'production'),null,path);
}
for (const path of ['v1/%2e%2e/selection-workspace','v1/%zz']) assert.equal(boundary(path,'preview')?.status,400);
for (const path of ['v1/auth/session','v1/discovery/workspace/records','v1/selection-candidate/records','v1/selection-candidate-connector/next']) assert.equal(boundary(path,'preview',200),null,path);
assert.equal(boundary('v1/selection-runtime','production',200),null);
assert.equal(boundary('v1/selection-runtime',undefined,200),null);
console.log('PASS deployment boundary: authenticated preview runtime remains isolated, production selection paths rejected, auth failures preserved, canonical/discovery/candidate routes unchanged');
