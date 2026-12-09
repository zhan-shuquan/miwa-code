import { storeSelectionAsset } from "./selection-asset-store.js";
import {
  createOpportunity,
  checkPurchaseSource,
  registerKeys,
  syncResearchTask,
} from "./selection-pool-service.js";
import { recordSelectionWork } from "./selection-workflow.js";
import { sourceIdentity } from "./selection-intake-contract.js";
import { fail } from "./selection-workspace-contract.js";

export async function discoverySelectionIdentity(c, personId) {
  const mapping = (
    await c.query(
      "SELECT value FROM selection_workspace_config WHERE key='discovery-test-identities'",
    )
  ).rows[0]?.value;
  const id = mapping?.[personId];
  if (!id) fail("此测试身份尚未明确关联选品测试人员", 403);
  const employee = (
    await c.query("SELECT * FROM aione_employee_directory WHERE id=$1", [id])
  ).rows[0];
  if (
    !employee ||
    employee.status !== "Active" ||
    !employee.employee_id?.startsWith("FIXTURE-")
  )
    fail("测试身份映射无效", 403);
  return id;
}

// Caller owns the PostgreSQL transaction. No HTTP, ERP or second database writes.
export async function admitDiscovery(c, actor, discovery) {
  const existing = (
    await c.query(
      "SELECT p.* FROM discovery_selection_links l JOIN product_opportunities p ON p.id=l.selection_id WHERE l.record_id=$1",
      [discovery.id],
    )
  ).rows[0];
  if (existing) return existing;
  const executor = await discoverySelectionIdentity(c, actor.personId);
  const discoverer = await discoverySelectionIdentity(c, discovery.discoverer);
  if (!discovery.confirmed) {
    const grants=(await c.query("SELECT value FROM selection_workspace_config WHERE key='pool-grants'")).rows[0]?.value||{};
    if(!grants[executor]?.collect)fail("当前身份没有选品池收集权限",403);
    const snapshot=(await c.query("SELECT value FROM selection_workspace_config WHERE key='erp'")).rows[0]?.value;
    if(!snapshot) fail("隔离选品参数尚未配置",503);
    await c.query("SELECT pg_advisory_xact_lock(hashtext('selection-number-flow'))");
    const source=discovery.sources[0]?.url ? sourceIdentity(discovery.sources[0].url) : null;
    const key=source?.key || 'discovery:'+discovery.id;
    const duplicate=(await c.query('SELECT selection_id FROM selection_identity_keys WHERE identity_key=$1',[key])).rows[0];
    if(duplicate) fail("该来源已存在选品，请打开原选品，不重复入池",409);
    let row=await createOpportunity(c,{actor:discoverer,candidate:{source,title:discovery.title,sourceFacts:{discoveryId:discovery.id}},snapshot});
    const w=row.selection_workspace;w.data.referenceLinks=discovery.sources.map(x=>x.url);w.pool.discoveryId=discovery.id;
    w.discovery={id:discovery.id,discoverer:discovery.discoverer,sourceUrls:discovery.sources.map(x=>x.url),mode:'opportunity-first',testOnly:true};
    row=(await c.query('UPDATE product_opportunities SET selection_workspace=$2 WHERE id=$1 RETURNING *',[row.id,JSON.stringify(w)])).rows[0];
    await registerKeys(c,[key],row.id);
    await c.query('INSERT INTO discovery_selection_links(record_id,selection_id,purchase_key) VALUES($1,$2,$3)',[discovery.id,row.id,key]);
    await syncResearchTask(c,row,executor);
    await recordSelectionWork(c,row,'pool-collect',{personId:discoverer,detail:{discoveryId:discovery.id,mode:'opportunity-first'}});
    return attachDiscoveryReferences(c,row,discovery,executor);
  }
  const owner = await discoverySelectionIdentity(c, discovery.owner);
  const source = sourceIdentity(discovery.confirmed.url);
  if (source.kind !== "purchase") fail("请提供可识别的采购商品链接", 400);
  const snapshot = (
    await c.query(
      "SELECT value FROM selection_workspace_config WHERE key='erp'",
    )
  ).rows[0]?.value;
  if (!snapshot) fail("隔离选品参数尚未配置", 503);
  await c.query("SELECT pg_advisory_xact_lock(hashtext('selection-number-flow'))");
  const matches=(await c.query("SELECT DISTINCT p.* FROM product_opportunities p LEFT JOIN selection_identity_keys k ON k.selection_id=p.id WHERE k.identity_key=$1 OR p.source_url=$2",[source.key,source.url])).rows;
  if(matches.length>1)fail("同采购来源存在多个选品，请在资料导入中明确目标",409);
  if(matches.length===1){
    const target=matches[0];
    if(target.owner_person_id!==executor || target.archived_at)fail("已有采购选品不在当前可写范围",409);
    const linked=(await c.query("SELECT record_id FROM discovery_selection_links WHERE purchase_key=$1",[source.key])).rows[0];
    if(linked && linked.record_id!==discovery.id)fail("采购来源已关联另一发现，请打开原选品补充资料，不重复入池",409);
    await c.query("INSERT INTO discovery_selection_links(record_id,selection_id,purchase_key) VALUES($1,$2,$3)",[discovery.id,target.id,source.key]);
    await recordSelectionWork(c,target,"discovery-linked",{personId:executor,detail:{discoveryId:discovery.id,reused:true}});
    return await attachDiscoveryReferences(c, target, discovery, executor);
  }
  // Existing shared lock/index prevents two discoveries creating the same selection.
  await checkPurchaseSource(c, { sourceUrl: source.url }, null, snapshot);
  let row = await createOpportunity(c, {
    actor: discoverer,
    candidate: {
      source,
      title: discovery.title,
      rawShare: "",
      sourceFacts: { discoveryId: discovery.id },
    },
    snapshot,
  });
  const w = row.selection_workspace;
  w.data.referenceLinks = discovery.sources.map((s) => s.url);
  w.pool = {
    ...w.pool,
    state: "claimed",
    claimedBy: executor,
    claimedAt: new Date().toISOString(),
    discoveryId: discovery.id,
  };
  w.discovery = {
    id: discovery.id,
    discoverer: discovery.discoverer,
    importer: discovery.submittedBy,
    executor: actor.personId,
    sourceUrls: discovery.sources.map((s) => s.url),
    purchaseUrl: source.url,
    mode: discovery.confirmed.mode,
    testOnly: true,
  };
  row = (
    await c.query(
      "UPDATE product_opportunities SET owner_person_id=$2,selection_workspace=$3,updated_at=now() WHERE id=$1 RETURNING *",
      [row.id, owner, JSON.stringify(w)],
    )
  ).rows[0];
  await registerKeys(c, [source.key], row.id);
  await c.query(
    "INSERT INTO discovery_selection_links(record_id,selection_id,purchase_key) VALUES($1,$2,$3)",
    [discovery.id, row.id, source.key],
  );
  await syncResearchTask(c, row, executor);
  await recordSelectionWork(c, row, "pool-collect", {
    personId: discoverer,
    detail: { discoveryId: discovery.id, testOnly: true },
  });
  await recordSelectionWork(c, row, "source-found", {
    personId: executor,
    detail: { mode: discovery.confirmed.mode, testOnly: true },
  });
  await c.query(
    "INSERT INTO selection_workspace_events(selection_id,actor_id,action,version,detail) VALUES($1,$2,$3,$4,$5)",
    [
      row.id,
      executor,
      "discovery-admitted",
      row.record_version,
      JSON.stringify(w.discovery),
    ],
  );
  return await attachDiscoveryReferences(c, row, discovery, executor);
}

async function attachDiscoveryReferences(c, row, discovery, executor) {
  const files = (await c.query("SELECT DISTINCT f.* FROM discovery_files f JOIN discovery_record_files rf ON rf.file_id=f.id WHERE rf.record_id=$1 OR rf.record_id IN (SELECT source FROM discovery_merges WHERE target=$1 AND undone=0)", [discovery.id])).rows;
  const existing = (await c.query("SELECT id,sha256 FROM selection_workspace_assets WHERE selection_id=$1", [row.id])).rows;
  const added = [];
  for (const file of files) {
    if (existing.some(asset => asset.sha256 === file.id)) continue;
    added.push(await storeSelectionAsset(c, row.id, {filename:"discovery-"+file.id.slice(0,12)+"."+file.mime.split("/")[1], contentType:file.mime, bytes:file.bytes, sha256:file.id}, existing.length+added.length));
  }
  if (!added.length) return row;
  const w = row.selection_workspace;
  // Opportunity evidence is reference imagery, never confirmed procurement/SKU imagery.
  w.researchAssetIds = [...new Set([...(w.researchAssetIds || []), ...added])];
  w.pool ||= {};
  w.pool.originalAssetIds = [...new Set([...(w.pool.originalAssetIds || []), ...added])];
  row = (await c.query("UPDATE product_opportunities SET selection_workspace=$2,record_version=record_version+1,updated_at=now() WHERE id=$1 RETURNING *", [row.id,JSON.stringify(w)])).rows[0];
  await recordSelectionWork(c, row, "reference-uploaded", {personId:executor, occurrence:discovery.id, detail:{discoveryId:discovery.id,assetIds:added,kind:"market"}});
  return row;
}

// Late intake/metadata images use the same additive reference asset service.
export async function syncDiscoveryReferences(c, discovery) {
  if (!discovery.selectionId || discovery.deletedAt) return;
  const row=(await c.query("SELECT * FROM product_opportunities WHERE id=$1 FOR UPDATE",[discovery.selectionId])).rows[0];
  if(!row || row.archived_at || ["submitted","submitting"].includes(row.selection_workspace.status)) return;
  const executor=await discoverySelectionIdentity(c,discovery.owner||discovery.discoverer);
  if(row.owner_person_id && row.owner_person_id!==executor) return;
  return attachDiscoveryReferences(c,row,discovery,executor);
}
