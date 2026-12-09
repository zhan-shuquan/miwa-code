import {openMaterialImport} from "./material-import.js";
export async function applyProcurementObservation(observation,targetId){
 if(!observation || !targetId)return null;
 const api=async(path,body)=>{const r=await fetch('/__intake/selection-api/import-updates/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.error||'采购资料保存失败');return data;};
 const plan=await api('preview',{observation,targetId});
 if(plan.rows.some(r=>r.action==='error'||r.action==='target-required'))throw Error(plan.rows.map(r=>r.error||'需选择目标').join('；'));
 // Blank-only apply is the default. Non-empty differences remain available for explicit review.
 const result=await api('apply',{planId:plan.id,confirm:true,rows:plan.rows.map(r=>({line:r.line,updateFields:[]}))});
 if(result.results.some(r=>r.status==='error'))throw Error(result.results.map(r=>r.error||'').join('；'));
 return {plan,result,pendingUpdates:plan.rows.flatMap(r=>r.differences||[]).filter(d=>d.action==='update').length};
}

export function reviewProcurementObservation(observation,targetId){
 const api=async(path,method,body)=>{const r=await fetch('/__intake/selection-api'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Error(data.error);return data;};
 openMaterialImport(api,targetId,observation);
}
