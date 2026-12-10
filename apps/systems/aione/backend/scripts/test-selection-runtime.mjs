import assert from 'node:assert/strict';
import {selectionRuntime} from '../src/services/selection-runtime.js';
import {loadSelectionRuntime,validateSelectionRuntime} from '../../js/services/selection-runtime.js';
assert.equal(selectionRuntime({}).mode,'candidate');
const production={AIONE_SELECTION_RELEASE_MODE:'production',AIONE_EMPLOYEE_AUTH_ENABLED:'true',AIONE_SELECTION_WORKSPACE_ENABLED:'true'};
assert.equal(validateSelectionRuntime(selectionRuntime(production)).apiBase,'/api/v1/selection-workspace');
assert.equal(selectionRuntime(production).allowFinalization,false);
assert.equal(selectionRuntime({...production,AIONE_FORMAL_ITEM_INTAKE:'1'}).allowFinalization,true);
for(const env of [{...production,AIONE_ACCEPTANCE_ONLY:'true'}, {...production,AIONE_EMPLOYEE_AUTH_ENABLED:'false'},
  {...production,AIONE_SELECTION_WORKSPACE_ENABLED:'false'},{AIONE_SELECTION_RELEASE_MODE:'unknown'}])assert.throws(()=>selectionRuntime(env));
for(const value of [{mode:'production',apiBase:'https://other/api',isolated:false,allowFinalization:true},
  {mode:'production',apiBase:'/api/v1/selection-candidate',isolated:false,allowFinalization:true},
  {mode:'candidate',apiBase:'/api/v1/selection-workspace',isolated:true},
  {...selectionRuntime(production),allowFinalization:'true'}])assert.throws(()=>validateSelectionRuntime(value));
const missing=await loadSelectionRuntime(async()=>{throw Object.assign(Error('missing'),{status:404});});
assert.equal(missing.isolated,true);
for(const status of [401,403,500,503])await assert.rejects(loadSelectionRuntime(async()=>{throw Object.assign(Error('denied'),{status});}));
assert.equal((await loadSelectionRuntime(async()=>selectionRuntime(production))).mode,'production');
console.log('PASS explicit release mode, production prerequisites, finalization opt-in, candidate isolation and no outage database fallback');
