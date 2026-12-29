import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {loadInputs,validateGovernance,verifyLookup,root} from './verify-governance.mjs';

test('current standards and runtime registry are valid',()=>{
  assert.deepEqual(validateGovernance(loadInputs()),[]);
  assert.deepEqual(verifyLookup(),[]);
});
const rejects=(name,mutate,pattern)=>test(name,()=>{
  const data=structuredClone(loadInputs());mutate(data);
  assert.match(validateGovernance(data).join('\n'),pattern);
});
rejects('missing standard path',d=>d.index.standards[0].path='docs/missing.md',/引用文件不存在/);
rejects('outside repository path',d=>d.index.standards[0].path='../outside',/仓库内/);
rejects('duplicate CURRENT scope ignoring whitespace/case',d=>d.index.standards.push({...d.index.standards[0],id:'duplicate',scope:' PLATFORM.CONSTRUCTION '}),/重复CURRENT/);
rejects('duplicate standard id',d=>d.index.standards.push({...d.index.standards[0],scope:'regression.unique-scope'}),/重复标准ID/);
rejects('invalid schemaVersion',d=>d.index.schemaVersion=2,/不支持的schemaVersion/);
rejects('malformed supersedes',d=>d.index.standards[0].supersedes=[''],/supersedes须为明确替代依据数组/);
rejects('missing definition/implementation distinction',d=>delete d.index.standards[0].implementationStatus,/implementationStatus/);
rejects('missing acceptance evidence',d=>d.index.standards[0].acceptance=[],/路径数组/);
rejects('invalid status',d=>d.index.standards[0].status='READY',/无效正式状态/);
rejects('duplicate component id',d=>d.registry.typeRail.id=d.registry.flow.id,/重复组件ID/);
rejects('missing component source',d=>delete d.registry.flow.source,/source/);
rejects('missing dependency source',d=>d.registry.flow.dependencies=['missing.js'],/引用文件不存在/);
rejects('legacy id changed',d=>d.registry.flow.id='new-flow',/旧Contract改变/);
rejects('legacy requiredBy changed',d=>d.registry.pageHeader.requiredBy=[],/旧Contract改变/);
rejects('legacy nine-element order changed',d=>d.registry.miwaNineElements.fixedOrder.reverse(),/旧Contract改变/);
rejects('legacy platform flag changed',d=>d.registry.contextualAside.platform=false,/旧Contract改变/);
rejects('legacy registration removed',d=>delete d.registry.flow,/旧注册项被移除/);
rejects('old formal database definition',d=>d.runtime=d.runtime.replace('Cloud SQL      aione-pg-dev','Cloud SQL      aione-postgres'),/正式Cloud SQL/);
rejects('protected database in retirement block',d=>d.runtime=d.runtime.replace('aione-backend-dev\n','aione-backend-dev\naione-pg-dev\n'),/受保护正式库/);
rejects('active baseline regression',d=>d.baseline=d.baseline.replaceAll('aione-pg-dev','aione-postgres'),/实例定义偏离/);
rejects('retired claim regression',d=>d.retired+='\n|发现流程先认领、粘贴采购链接、提前入池|旧结果|',/认领\/关联是CURRENT/);
test('superseded records may share a CURRENT scope',()=>{
 const d=structuredClone(loadInputs());d.index.standards.push({...d.index.standards[0],id:'old',status:'SUPERSEDED'});
 assert.deepEqual(validateGovernance(d),[]);
});
test('historical database mentions are not falsely banned',()=>{
 const d=structuredClone(loadInputs());d.runtime+='\n历史错误：aione-postgres；不代表CURRENT。';
 assert.deepEqual(validateGovernance(d),[]);
});
test('fixture exactly preserves starting main runtime contract',()=>{
 const old=execFileSync('git',['show','16575dff39b7af2bb9ad825a384a76c17ae3299b:apps/systems/aione/js/components/component-registry.js'],{cwd:root,encoding:'utf8'});
 // Baseline source is data + getter only; parse object literal in an isolated VM, not application bootstrap.
 const literal=old.match(/Object\.freeze\((\{.*\})\);/)[1];
 // Compare via JSON to normalize cross-realm prototypes.
 return import('node:vm').then(({runInNewContext})=>assert.deepEqual(JSON.parse(JSON.stringify(runInNewContext('('+literal+')',Object.create(null),{timeout:1000}))),loadInputs().legacy));
});
