import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {COMPONENT_REGISTRY, getComponentDefinition} from '../../apps/systems/aione/js/components/component-registry.js';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = p => fs.readFileSync(path.join(root,p),'utf8').replaceAll('\r\n','\n');
export const loadInputs = () => ({
  index: JSON.parse(read('docs/standards/standards-index.json')),
  registry: COMPONENT_REGISTRY,
  legacy: JSON.parse(read('tools/aione-release-checks/fixtures/component-registry-legacy.json')),
  runtime: read('docs/governance/AIONE_CURRENT_RUNTIME_BASELINE_V1.0.md'),
  retired: read('docs/governance/discovery-deprecated-current.md'),
  baseline: read('infra/gcp/cloud-shell/CURRENT_BASELINE.sh'),
});

// Deliberately scoped: indexed standards, one registry and the known conflicting definitions.
// No cloud/database calls, broad source inference, or automatic semantic status promotion.
export function validateGovernance(input, base=root) {
  const errors=[];
  const fail=(where, message)=>errors.push(`${where}: ${message}`);
  const nonempty=v=>typeof v==='string' && v.trim().length>0;
  const file=(p,where)=>{
    if (!nonempty(p) || path.isAbsolute(p) || /^[A-Za-z]:|\\/.test(p) || p.split('/').includes('..')) {
      fail(where, '必须使用仓库内相对文件路径'); return;
    }
    if (!fs.existsSync(path.join(base,p)) || !fs.statSync(path.join(base,p)).isFile()) fail(where, `引用文件不存在：${p}；修正索引或源码路径`);
  };
  const fields=(item,names,where)=>{for(const k of names) if(!nonempty(item?.[k]))fail(where,`缺少非空字段 ${k}`);};
  const paths=(v,where,allowEmpty=false)=>{
    if(!Array.isArray(v) || (!allowEmpty&&!v.length)){fail(where,'必须提供文件路径数组');return;}
    v.forEach(p=>file(p,where));
  };
  if(input.index?.schemaVersion!==1)fail('standards-index','不支持的schemaVersion');
  const standards=input.index?.standards;
  if(!Array.isArray(standards)||!standards.length)fail('standards-index','standards不能为空');
  const scopes=new Set(),ids=new Set();
  for(const item of Array.isArray(standards)?standards:[]){
    const where=`standard ${item.id||'(missing id)'}`;
    fields(item,['id','name','category','scope','status','version','path','implementationStatus'],where);
    if(ids.has(item.id))fail(where,'重复标准ID');ids.add(item.id);
    if(!['DRAFT','VALIDATING','CURRENT','SUPERSEDED','DEPRECATED'].includes(item.status))fail(where,'无效正式状态');
    if(item.status==='CURRENT'){
      const scope=String(item.scope||'').trim().toLowerCase();
      if(scopes.has(scope))fail(where,`重复CURRENT范围 ${scope}；明确替代关系，不能并列CURRENT`);
      scopes.add(scope);
    }
    if(!Array.isArray(item.supersedes)||item.supersedes.some(x=>!nonempty(x)))fail(where,'supersedes须为明确替代依据数组（无替代时可空）');
    file(item.path,where);paths(item.acceptance,`${where} acceptance`);
  }
  const registry=input.registry;
  if(!registry||typeof registry!=='object'||Array.isArray(registry))fail('registry','必须为原key→definition对象Contract');
  const componentIds=new Set();
  for(const [key,item] of Object.entries(registry||{})){
    const where=`component ${key}`;
    fields(item,['id','category','responsibility','source','contract','reuse','implementationStatus','acceptance'],where);
    if(componentIds.has(item.id))fail(where,`重复组件ID ${item.id}`);componentIds.add(item.id);
    if(!['platform','template','shared','business','basic'].includes(item.category))fail(where,'未知组件分类');
    if(!['KEEP','REUSE','IMPROVE','VERIFY','BUILD'].includes(item.reuse))fail(where,'未知复用决策');
    file(item.source,where);paths(item.dependencies,`${where} dependencies`,true);paths(item.usage,`${where} usage`,true);
    if(Array.isArray(item.usage)&&!item.usage.length&&item.reuse!=='VERIFY')fail(where,'缺少调用证据时须标记VERIFY');
  }
  for(const [key,expected] of Object.entries(input.legacy||{})){
    if(!registry?.[key]){fail(`component ${key}`,'旧注册项被移除；恢复兼容Contract');continue;}
    for(const [field,value] of Object.entries(expected))if(!isDeepStrictEqual(registry[key][field],value))fail(`component ${key}.${field}`,'旧Contract改变；恢复原ID/requiredBy/fixedOrder/platform');
  }
  const runtime=input.runtime||'';
  if(!/^Cloud SQL\s+aione-pg-dev\s*$/m.test(runtime) || !/```text\s+aione-pg-dev\s+Database: aione/.test(runtime))fail('runtime baseline','正式Cloud SQL必须为aione-pg-dev；依据ADR-20261211');
  const deprecated=runtime.split('## Deprecated / Cleanup')[1]?.split('\n## ')[0]||'';
  if([...deprecated.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].some(m=>/^aione-pg-dev\s*$/m.test(m[1])))fail('runtime baseline','受保护正式库被列入废弃资源');
  if(!/export AIONE_SQL_INSTANCE="aione-pg-dev"/.test(input.baseline||''))fail('CURRENT_BASELINE.sh','正式实例定义偏离已确认ADR；不得通过本文档修改生产配置');
  if((input.retired||'').includes('|发现流程先认领、粘贴采购链接、提前入池|'))fail('discovery deprecated','认领/关联是CURRENT；恢复2026-12-12替代条款');
  if(!(input.retired||'').includes('../product/discovery/current-closeout-20261212.md'))fail('discovery deprecated','须直接引用2026-12-12 CURRENT');
  return errors;
}

export function verifyLookup(registry=COMPONENT_REGISTRY,lookup=getComponentDefinition){
  const errors=[];
  if(!Object.isFrozen(registry))errors.push('registry: 原顶层Object.freeze Contract丢失');
  for(const item of Object.values(registry))if(lookup(item.id)!==item)errors.push(`registry: ${item.id} lookup必须返回原对象`);
  if(lookup('__missing__')!==null)errors.push('registry: 未知ID必须返回null');
  return errors;
}
if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const errors=[...validateGovernance(loadInputs()),...verifyLookup()];
  if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}
  else console.log('Governance PASS: standards paths/scopes, retired definitions, component metadata and legacy Contract. No production access.');
}
