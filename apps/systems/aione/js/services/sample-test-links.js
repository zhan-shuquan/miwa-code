export const FIXED_SAMPLE_GOAL='核实商品品质、实际规格及经营价值，为采购和上架提供决策依据。';
export const COMMON_SAMPLE_TESTS=['气味测试','回弹性测试','支撑性测试','弹性测试','掉毛测试','缩水测试','镜片清晰度','佩戴舒适度','充电测试','续航测试','运行声音'];
const normalize=v=>String(v||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
export const sameTestName=(a,b)=>normalize(a)===normalize(b);
// Conservative, deterministic routing; ambiguous sources remain for manual linking.
export function suggestedTest(problem,checks){
 const source=String(problem||'');const matches=[];
 const exact=checks.filter(c=>source.includes(c.name));if(exact.length===1)return exact[0].id;
 for(const [pattern,name] of [[/异味|气味/,'气味测试'],[/包装.*(破损|损坏)|破损.*包装/,'包装完整性'],[/尺寸.*(不准|偏差|错误)|规格.*(不符|偏差)/,'规格一致性']])if(pattern.test(source))matches.push(name);
 if(new Set(matches).size!==1)return '';
 return checks.find(c=>sameTestName(c.name,matches[0]))?.id||'';
}
export function linkSampleSources(m,s,checks){let changed=false;for(const p of m.painPoints||[]){const old=s.painResults[p.id];if(old?.testId||old?.sourceProblem&&old.sourceProblem!==p.problem)continue;const id=suggestedTest(p.problem,checks);if(!id)continue;s.painResults[p.id]={status:'待验证',notes:'',assetId:'',sourceProblem:p.problem,sourceImprovement:p.improvement,...old,testId:id};changed=true;}return changed;}
export function sampleCheckUsed(c,s){return !['待测试','不适用'].includes(c.status)||!!c.notes||!!c.assetId||Object.values(s.assetNotes||{}).some(n=>n.testId===c.id)||Object.values(s.painResults||{}).some(p=>p.testId===c.id)||!!s.lifecycle?.events?.some(e=>e.basis?.includes(c.id));}
