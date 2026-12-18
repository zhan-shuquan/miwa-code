// Read model over existing facts. No counters, duplicated objects or history writes.
export const TIME_ZONE = 'Asia/Tokyo';
const json = value => { if (typeof value !== 'string') return value || {}; try { return JSON.parse(value); } catch { return {}; } };
export function businessDate(value) {
  const time = new Date(value).getTime();
  return value && Number.isFinite(time) ? new Date(time + 9 * 3600000).toISOString().slice(0, 10) : null;
}
export function statisticsRange(query = {}) {
  const parse = value => {
    if (!value) return null;
    const date = new Date(value + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== value)
      throw Object.assign(Error('统计日期须为有效的 YYYY-MM-DD（日本时间）'), {statusCode:400});
    return value;
  };
  const from = parse(query.from), to = parse(query.to);
  if (from && to && from >= to) throw Object.assign(Error('结束日期须晚于开始日期（结束日期不包含在内）'), {statusCode:400});
  return {from, to};
}
// Only explicit flags/labels, never broad words such as "测试" (sample testing is real work).
export function nonBusiness(row) {
  if (!row) return false;
  const metadata = json(row.metadata), payload = json(row.payload), context = json(row.object_context);
  const marked = data => ['testOnly','isTest','nonBusiness','is_test','test_only'].some(k => data[k] === true || data[k] === 'true')
    || ['test','non_business','acceptance'].includes(data.recordPurpose);
  return [row, metadata, payload, context, json(context.metadata)].some(marked)
    || /非业务|验收测试禁止ERP建档|\[(?:TEST|TEST-ONLY|验收测试)\]|【(?:TEST|验收测试)】/i.test([row.title,row.summary,context.title].filter(Boolean).join(' '));
}
const outcomeActions = new Set(['pool-collect','source-found','entry-complete','confirm-selection','market-completed','sample-purchased','sample-received','sample-inspected','sample-tested','sample-completed','sample-rechecked','sample-return-requested','sample-return-shipped','sample-refund-received','sample-disposition-completed','competitor-added','reference-uploaded']);
const successful = code => !['failed','error','rejected','superseded','planned','pending','processing'].includes(code);
const person = value => value == null || value === '' ? null : String(value);

function attribution(row, work) {
  const p = json(row.payload || row.metadata);
  const drive = Boolean(p.receipt?.evidence?.fileId || p.receipt?.evidence?.attribution === 'fixed-folder-binding');
  // Legacy pool events used a person id for both uploads and service-account ingestion.
  // A later receipt on the mutable object cannot establish who performed an earlier action.
  const legacyAdmission = row.action_code === 'pool-collect' && !p.operatorPersonId && !drive;
  const intake = row.event_type === 'discovery.intake-completed';
  const submitted = p.submitterPersonId || ((drive || legacyAdmission || intake) ? p.receipt?.by || row.person_id || row.actor_person_id : null);
  const system = p.actorKind === 'system' || drive || intake;
  return {operatorPersonId:system || legacyAdmission ? null : person(p.operatorPersonId || row.person_id || row.actor_person_id),
    responsiblePersonId:person(p.responsiblePersonId || p.claimant || work?.responsible_person_id || work?.owner_person_id),
    submitterPersonId:person(submitted), executorKind:system ? 'system' : legacyAdmission ? 'unknown' : (row.person_id || row.actor_person_id ? 'human' : 'unknown')};
}

export function summarizeWork({works=[], evidence=[], results=[], sessions=[], discovery=[]}, personId, query={}) {
  const range = statisticsRange(query), selected = String(personId);
  const inRange = at => { const day=businessDate(at); return day && (!range.from || day>=range.from) && (!range.to || day<range.to); };
  const workById = new Map(works.map(w=>[w.id,w]));
  const excluded = row => nonBusiness(row) || nonBusiness(row.linked_work) || nonBusiness(workById.get(row.work_item_id));
  const visibleWorks = works.filter(w=>!nonBusiness(w));
  const facts = [], seen = new Set(), sourceKeys = new Map();
  // One admission may be represented by pool evidence and a linked discovery completion.
  const poolAdmissions=new Map();
  for(const e of evidence.filter(e=>e.action_code==='pool-collect'&&successful(e.result_code)&&!excluded(e))) {
    const a=attribution(e,workById.get(e.work_item_id));
    const key=JSON.stringify([e.related_object_id,a.submitterPersonId||a.operatorPersonId]);
    const previous=poolAdmissions.get(key);
    if(!previous||new Date(e.happened_at)<new Date(previous))poolAdmissions.set(key,e.happened_at);
  }
  const add = (row, kind, type, at, key, valid, attrs, objectType, objectId) => {
    if (excluded(row)) return;
    // Deduplicate before date filtering: a retry on another day is not new work.
    const identity=JSON.stringify([objectType,objectId,type,attrs.operatorPersonId,attrs.submitterPersonId,valid?key:row.id]);
    sourceKeys.set(row.id,identity);
    if (seen.has(identity)) return;
    seen.add(identity);
    if (!inRange(at) || ![attrs.operatorPersonId,attrs.submitterPersonId].includes(selected)) return;
    facts.push({id:row.id,source:kind,businessDate:businessDate(at),businessType:type,objectType,objectId,validOutcome:valid,...attrs});
  };
  const sorted = (rows, field) => [...rows].sort((a,b)=>new Date(a[field])-new Date(b[field]) || String(a.id).localeCompare(String(b.id)));
  for (const e of sorted(evidence,'happened_at')) {
    const p=json(e.payload), w=workById.get(e.work_item_id), type=e.action_code || e.evidence_type;
    const occurrence=p.occurrenceId || p.result?.competitorId || p.result?.sampleAction?.id || p.result?.check || p.eventId || p.idempotencyKey;
    const key=occurrence || (outcomeActions.has(type) || type==='submit_completion' ? 'first' : e.id);
    const explicit = p.outcomeKey || p.resultKey;
    add(e,'evidence',type,e.happened_at,explicit || key,successful(e.result_code) && (outcomeActions.has(type) || p.validOutcome === true),attribution(e,w),e.related_object_type||w?.related_object_type||'work_item',e.related_object_id||w?.related_object_id||e.work_item_id||e.id);
  }
  for (const r of sorted(results,'observed_at')) {
    if (!['observed','validated'].includes(r.status)) continue;
    const linkedEvidence=evidence.find(e=>e.id===r.evidence_id);
    if(linkedEvidence&&excluded(linkedEvidence))continue;
    if (r.evidence_id && sourceKeys.has(r.evidence_id)) {
      // A result referencing existing evidence is the same accomplishment, not a second one.
      const fact=facts.find(f=>f.id===r.evidence_id); if (fact && !excluded(r)) fact.validOutcome=true;
      continue;
    }
    const p=json(r.metadata),w=workById.get(r.work_item_id);
    add(r,'result',r.metric_code||r.result_type,r.observed_at,p.outcomeKey||p.occurrenceId||'first',true,attribution(r,w),r.related_object_type||w?.related_object_type||'work_item',r.related_object_id||w?.related_object_id||r.work_item_id||r.id);
  }
  for (const d of sorted(discovery,'created_at')) {
    const p=json(d.payload),body=json(d.object_context), type=d.event_type;
    // Native 1688 needs no matching; a repeated link edit is not another sourcing outcome.
    const native=(body.sources||[]).some(s=>s.platform==='1688'||s.channelId==='1688');
    let valid=(type==='source.submitted' && p.duplicate!==true) || type==='discovery.intake-completed' || type==='discovery.delete'&&Boolean(body.deletedAt) || type==='discovery.candidate'&&!native;
    const attrs=attribution(d,workById.get(d.work_item_id));
    if(type==='discovery.intake-completed') {
      const admissionKey=JSON.stringify([p.selectionId,attrs.submitterPersonId||attrs.operatorPersonId]);
      if(poolAdmissions.has(admissionKey))valid=false;
      else poolAdmissions.set(admissionKey,d.created_at);
    }
    const key=valid?'first':d.id;
    add(d,'event',type,d.created_at,key,valid,attrs,'discovery',d.object_id);
  }
  const grouped=new Map();
  for (const f of facts) {
    const key=JSON.stringify([f.businessDate,f.businessType]);
    const g=grouped.get(key)||{businessDate:f.businessDate,businessType:f.businessType,events:0,validOutcomes:0,humanOutcomes:0,submittedOutcomes:0,systemOutcomes:0,objects:new Set()};
    g.events++; if(f.validOutcome){g.validOutcomes++;if(f.operatorPersonId===selected)g.humanOutcomes++;if(f.submitterPersonId===selected)g.submittedOutcomes++;if(f.executorKind==='system')g.systemOutcomes++;}g.objects.add(f.objectType+':'+f.objectId);grouped.set(key,g);
  }
  const eligibleSessions=sessions.filter(s=>String(s.person_id)===selected&&!excluded(s)&&inRange(s.started_at)&&['aione','external','other'].includes(s.session_type));
  // A default zero is not evidence of collection. Explicit measured zero may be represented in existing metadata.
  const measured=eligibleSessions.filter(s=>Number(s.active_seconds)>0 || json(s.metadata).activeTimeCollected===true);
  const attributed=visibleWorks.filter(w=>person(w.responsible_person_id||w.owner_person_id)===selected);
  const dated=attributed.filter(w=>inRange(w.completed_at||w.started_at||w.created_at));
  return {personId:selected,timeZone:TIME_ZONE,range,contractVersion:1,
    time:{effectiveWorkSeconds:measured.length?measured.reduce((n,s)=>n+Number(s.active_seconds||0),0):null,unclassifiedSeconds:sessions.filter(s=>String(s.person_id)===selected&&!excluded(s)&&inRange(s.started_at)&&s.session_type==='unclassified').reduce((n,s)=>n+Number(s.active_seconds||0),0),collectionStatus:measured.length?'collected':'not_collected',label:measured.length?'已采集':'未采集',dateBasis:'session-start-JST',businessElapsedIsLabor:false},
    work:{total:dated.length,completed:dated.filter(w=>w.status==='completed').length,open:dated.filter(w=>['pending','in_progress','blocked','waiting'].includes(w.status)).length,dateBasis:'completedAt-or-startedAt-or-createdAt',attribution:'responsible'},
    evidence:{evidenceCount:facts.filter(f=>f.source==='evidence').length},results:{resultCount:facts.filter(f=>f.validOutcome).length},
    groups:[...grouped.values()].map(g=>({...g,objects:g.objects.size})).sort((a,b)=>a.businessDate.localeCompare(b.businessDate)||a.businessType.localeCompare(b.businessType)),
    facts,limitations:['业务历时不作为人工有效工时','固定目录归属不等于实际上传人员','未建立明确关联的跨来源记录不猜测合并']};
}
