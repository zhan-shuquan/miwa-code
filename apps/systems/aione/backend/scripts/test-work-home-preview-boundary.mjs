import assert from 'node:assert/strict';
import {workHomePreviewBoundary as boundary} from '../../api/work-home-preview-boundary.js';
for(const path of ['work-home','work-home/abc/plan','work-home/abc/evidence','work-home/abc/complete','work-items/abc','work-evidence','results','work-sessions']){
 for(const method of ['POST','PATCH','PUT','DELETE'])assert.equal(boundary('v1/'+path,'preview',method)?.status,409);
 for(const deployment of ['production','development',undefined])assert.equal(boundary('v1/'+path,deployment,'POST'),null);
 assert.equal(boundary('v1/'+path,'preview','GET'),null);
}
assert.equal(boundary('v1/selection-candidate/records','preview','POST'),null);
console.log('PASS: Vercel preview work mutations blocked; production and existing isolated selection unchanged');
