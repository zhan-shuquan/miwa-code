import {randomUUID} from 'node:crypto';
import {sourceIdentity,fingerprint} from './selection-intake-contract.js';

export function discoveryPurchase(r){
 const raw=r.purchaseSource?.url || (r.sources||[]).find(s=>s.platform==='1688'||s.channelId==='1688')?.url;
 if(!raw)return null;
 try{const s=sourceIdentity(raw);return s.platform==='1688'&&s.platformId?s:null;}catch{return null;}
}
export function discoveryCompleted(r){return !!(r.selectionId&&r.selectionNo&&r.pooledAt&&r.libraryCompletion);}
export function discoveryMetrics(r){
 const span=(a,b)=>a&&b&&Number.isFinite(Date.parse(a))&&Number.isFinite(Date.parse(b))?Math.max(0,Date.parse(b)-Date.parse(a)):null;
 const sourcing=(r.workSessions||[]).filter(s=>s.phase==='sourcing');
 return {kind:'business-elapsed-not-active-labor',sourcingCount:r.finderId?1:0,
  sourcingElapsedMs:sourcing.length?sourcing.reduce((n,s)=>n+(span(s.startAt,s.sourcedAt||s.endAt)||0),0):null,
  materialWaitingElapsedMs:(r.workSessions||[]).reduce((n,s)=>n+(span(s.phase==='awaiting-materials'?s.startAt:s.sourcedAt,s.endAt)||0),0),
  materialFlowElapsedMs:span(r.sourceReadyAt,r.pooledAt),totalElapsedMs:span(r.createdAt,r.pooledAt||r.deletedAt),
  waitingClaimElapsedMs:span(r.createdAt,r.workSessions?.[0]?.startAt||r.claimedAt),
  sessions:r.workSessions||[]};
}
export async function saveDiscovery(c,r){
 // Explicit columns retain the original object schema and trigger-owned stable number.
 const old=(await c.query('SELECT body FROM discovery_records WHERE id=$1',[r.id])).rows[0];
 if(old){const saved=(await c.query('UPDATE discovery_records SET body=$2 WHERE id=$1 RETURNING body',[r.id,JSON.stringify(r)])).rows[0];Object.assign(r,JSON.parse(saved.body));}
 else {const saved=(await c.query('INSERT INTO discovery_records(id,body) VALUES($1,$2) RETURNING body',[r.id,JSON.stringify(r)])).rows[0];Object.assign(r,JSON.parse(saved.body));}
 return r;
}
export async function discoveryEvent(c,r,actor,type,payload,at=new Date().toISOString()){
 await c.query('INSERT INTO discovery_events(id,object_id,actor_person_id,event_type,created_at,payload) VALUES($1,$2,$3,$4,$5,$6)',['evt_'+randomUUID(),r.id,actor,type,at,JSON.stringify(payload)]);
}
// The caller holds discovery-write before selection locks. A receipt is recorded only
// for parsed workbook/Drive rows, never for a pasted URL or an AI/title/time guess.
export async function recordDiscoveryIntake(c,{selectionId,row,actor,evidence}){
 if(!evidence||row.source?.platform!=='1688'||!row.source.platformId)return;
 const p=(await c.query('SELECT * FROM product_opportunities WHERE id=$1 FOR UPDATE',[selectionId])).rows[0];
 if(!p||p.archived_at)return;
 let actual;try{actual=sourceIdentity(p.source_url);}catch{return;}
 if(actual.key!==row.source.key)return;
 const w=p.selection_workspace;
 const receiptKey=fingerprint(JSON.stringify({actor,evidence}));
 const history=w.pool.received1688History||[];
 if(!history.length&&w.pool.received1688)history.push(w.pool.received1688);
 let receipt=history.find(x=>x.receiptKey===receiptKey);
 if(!receipt){receipt={receiptKey,platformId:actual.platformId,by:actor,at:new Date().toISOString(),evidence};history.push(receipt);
  w.pool.received1688 ||= receipt;w.pool.received1688History=history;
  await c.query('UPDATE product_opportunities SET selection_workspace=$2,record_version=record_version+1,updated_at=now() WHERE id=$1',[p.id,w]);}
 await completeMatchingDiscoveries(c,actual,p,receipt);
}
export async function completeMatchingDiscoveries(c,source,p,receipt,onlyId){
 if(!receipt||receipt.platformId!==source.platformId||!p.selection_no||p.archived_at)return;
 const all=(await c.query('SELECT body FROM discovery_records')).rows.map(x=>JSON.parse(x.body));
 for(const r of all){
  if(onlyId&&r.id!==onlyId)continue;
  if(r.deletedAt||r.archivedAt||r.mergedInto||!r.owner||discoveryCompleted(r)||discoveryPurchase(r)?.key!==source.key)continue;
  const old=(await c.query('SELECT selection_id FROM discovery_selection_links WHERE record_id=$1',[r.id])).rows[0];
  if(old&&old.selection_id!==p.id)continue;
  const at=new Date().toISOString();
  await c.query('INSERT INTO discovery_selection_links(record_id,selection_id,purchase_key) VALUES($1,$2,$3) ON CONFLICT(record_id) DO NOTHING',[r.id,p.id,source.key]);
  r.selectionId=p.id;r.selectionNo=p.selection_no;r.importedBy=receipt.by;r.importedAt=receipt.at;r.pooledAt=at;
  r.libraryCompletion={at,importedAt:receipt.at,importerId:receipt.by,finderId:r.finderId||null,finderName:r.finderName||null,result:'已进入选品池',evidence:receipt.evidence};r.state='completed';
  const session=r.workSessions?.at(-1);if(session&&!session.endAt){session.endAt=at;session.result='pooled';}
  await saveDiscovery(c,r);await discoveryEvent(c,r,receipt.by,'discovery.intake-completed',{selectionId:p.id,selectionNo:p.selection_no,discoverer:r.discoverer,claimant:r.owner,finder:r.finderId||null,receipt,metrics:discoveryMetrics(r)},at);
 }
}
export async function reconcileDiscovery(c,r){
 const source=discoveryPurchase(r);if(!source)return;
 const matches=(await c.query('SELECT p.* FROM product_opportunities p JOIN selection_identity_keys k ON k.selection_id=p.id WHERE k.identity_key=$1 AND p.archived_at IS NULL',[source.key])).rows;
 if(matches.length===1)await completeMatchingDiscoveries(c,source,matches[0],matches[0].selection_workspace?.pool?.received1688History?.at(-1)||matches[0].selection_workspace?.pool?.received1688,r.id);
}
