import {confirmationIssues} from './selection-workspace-contract.js';
import {confirmSpecifications} from './selection-specifications.js';

export function selectionModuleValidation(data,snapshot){
 data=data||{};
 let information,verificationUnavailable;
 try{information=confirmationIssues(data,snapshot);}catch{verificationUnavailable='现有ERP参数不完整，暂不能核实商品资料完整性';}
 let sku;
 // Project saved rows through the existing confirmation rules; never reparse
 // attachment workbooks while listing cards. Import/save already validates files.
 try{confirmSpecifications({...data,skuSourceFiles:[]},snapshot);sku=[];}catch(error){sku=[{message:error.message}];}
 // No SKU data is not proof of a completed specification assessment.
 if(!data.skus?.some(s=>s.selected!==false)&&!data.specificationAttributes?.length)sku=undefined;
 return {information,sku,verificationUnavailable};
}
export function selectionBusinessFacts(discoveries=[],evidence=[]){
 // Multiple linked discoveries remain separate in storage; don't guess one person's credit.
 const one=discoveries.length===1?discoveries[0]:null;
 const source=evidence.filter(e=>e.action_code==='source-found'&&e.person_id);
 return {milestones:evidence.filter(e=>['entry-complete','market-completed','sample-completed'].includes(e.action_code)).map(e=>({action:e.action_code,person:e.person_id,at:e.happened_at})),discovery:one?{person:one.discoverer||null,at:one.createdAt||null,channel:one.sources?.[0]?.channel||one.sources?.[0]?.platform||null,url:one.sources?.[0]?.url||null}:null,
  sourcing:one?.finderId?{person:one.finderId,at:one.sourcedAt,channel:one.purchaseSource?.platform,url:one.purchaseSource?.url}:source.length===1?{person:source[0].person_id,at:source[0].happened_at}:null};
}
