import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {selectionBusinessPhases,selectionPhaseFor} from '../js/config/selection-business-progress.js';
import {objectActionHtml} from '../js/components/object-action-controls.js';
import {businessWorkspaceHeader} from '../js/components/business-workspace-header.js';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8').replaceAll('\r\n','\n');
const hash=s=>createHash('sha256').update(s).digest('hex');
// Locked main baseline a054cda8747736febc61f88dd88a191c55a85eef. Only shared field extraction and representative-image hooks are allowed.
test('five original workspace modules and all existing workspace logic are protected',()=>{
 let s=read('js/pages/selection-workspace.js')
 .replace("import {mountSelectionRejection} from '../components/selection-rejection-action.js';\n",'')
 .replace('    mountSelectionRejection(content,{getRecord:()=>record,api,on,guarded,navigate});\n','')
 .replace(', syncWorkspaceRepresentativeImage','')
 .replace('      // PR269 representative-image extension (shared header only).\n      representativeImage: true,\n','')
 .replace('      syncWorkspaceRepresentativeImage(content, null);\n','')
 .replace('      syncWorkspaceRepresentativeImage(content, box.querySelector(".sw-image-open"));\n','')
 // 2026-12-20 authorized module deep-link hook; all remaining baseline bytes stay protected.
 .replace("    // Authorized tab deep link; keep the original five panels and access checks.\n    const requestedTab=new URLSearchParams(location.hash.split('?')[1]||'').get('tab');\n    if(['entry','specifications','profit','market','sample'].includes(requestedTab))switchWorkspace(requestedTab);\n",'');
 assert.equal(hash(s),'0943dd1f062319ba753cda71de9d11fce39a8a1f44846cce49f71da4f79bbfa7','Unauthorized change outside shared-header image hooks');
 const protectedFiles={"js/components/product-info-layout.js": "98ccc836c9111a74086442d2b24912d849b8ec4c1c350cae683de1ed1038b417", "js/components/selection-profit-workspace.js": "612143acbd017ee4eafa8410eda94b87257e24793f0e45eadd06436c470edcd7", "js/components/selection-assessment-workspace.js": "6b48a9bf293a8a2e61f2ee0caacb5dfa9bcd6ec994948b1eccf11aacf8128a62", "js/services/selection-profit-scenario.js": "99d1fc2f659a359469362f0b30f308fe5ee2faa4e6b75b024558286f17f04795", "backend/src/services/selection-workflow.js": "04305e38554a02759cf04df11ffd27ba44e78e7e1669498dae3f329c28bf7c73", "css/components/selection-profit-workspace.css": "e048c628921726b3d6f50c150382c5c1e7169e2cd068bff1d3fc4e9983ac55fa", "css/components/selection-assessment-workspace.css": "003667d2840b4643de296c1c6b5beb3a10f482ac130b3ec0f967d7363a559069"};
 for(const [path,expected] of Object.entries(protectedFiles)){
  let source=read(path);
  // Authorized sample-purchase evidence links to the existing purchase task; other callers retain their original default.
  if(path==='backend/src/services/selection-workflow.js')source=source.replace('occurrence, workItemId = null','occurrence').replace("id=COALESCE($8,'selection-research:'||$3)","id='selection-research:'||$3").replace('}), workItemId]);','})]);');
  assert.equal(hash(source),expected,path);
 }
 const field=read('js/components/selection-field-input.js').slice(read('js/components/selection-field-input.js').indexOf('function fieldInput(')).replace(/\s+/g,'');
 assert.equal(hash(field),'b179a8baea81fda5c27a9ef24c7f0ddb7ac1f78ed6440f336e67509fbf64a16c','Field defaults/rendering must match stable main');
});
test('business phases group facts, not ten sequential status steps',()=>{
 assert.equal(selectionBusinessPhases.length,3);
 assert.deepEqual(selectionBusinessPhases.map(p=>[p.key,p.label]),[['responsibility','认领／分配'],['preparation','资料录入与评估'],['decision','确认或淘汰']]);
 assert.equal(selectionPhaseFor({stage:{code:'source_found'}}),'preparation');
 assert.equal(selectionPhaseFor({stage:{code:'entering'}}),'preparation');
 assert.equal(selectionPhaseFor({stage:{code:'confirmed'}}),'decision');
 assert.equal(selectionPhaseFor({stage:{code:'no_source'}}),'decision');
 assert.equal(selectionPhaseFor({stage:{code:'erp_success'}}),'decision');
 assert(!selectionBusinessPhases.some(p=>/ERP|找货源|已归档/.test(p.label)));
});
test('grouped menu is opt-in and retains legacy action rendering',()=>{
 assert.equal(objectActionHtml({key:'x',label:'原操作'},{id:'1'}),'<button type="button" class="" data-object-action="x" data-object-id="1">原操作</button>');
 const html=objectActionHtml({groups:[{key:'business',label:'业务操作',items:[{key:'return',label:'取消认领'}]}]},{id:'1'});
 assert.equal((html.match(/<details/g)||[]).length,1);assert.match(html,/data-action-group="business"/);
});
test('shared header retains identity, status, operations and tabs; image is opt-in',()=>{
 const props={title:'选品',identity:'身份',status:'状态',connection:'连接',actions:'保存',more:'更多',tabs:'五模块'};
 const old=businessWorkspaceHeader(props),image=businessWorkspaceHeader({...props,representativeImage:true});
 assert(!old.includes('data-workspace-image'));assert.equal(image.replace('<div data-workspace-image hidden></div>',''),old);
 assert.match(old,/<header[\s\S]*data-workspace-status[\s\S]*sw-workspace-tabs[\s\S]*<\/header>/);
});
