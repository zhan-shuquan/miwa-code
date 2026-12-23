import {recordDiscoveryIntake,discoveryPurchase,discoveryCompleted} from './discovery-lifecycle.js';
import {randomUUID} from 'node:crypto';
import {fetchSelectionImage} from './selection-remote-image.js';
import {get1688RuntimeStatus,fetch1688ProductByUrl} from '../integrations/alibaba1688-client.js';
import {parseShareText,parseIntakeWorkbook,sourceIdentity,fingerprint} from './selection-intake-contract.js';
import {candidateKeys,findDuplicate,registerKeys,intakeOnce,createOpportunity,syncResearchTask} from './selection-pool-service.js';
import {uploadPolicy} from './selection-upload-policy.js';
import {imageDerivative} from './selection-image-preview.js';
import {fail} from './selection-workspace-contract.js';
// Browser uploads and background inbox deliveries share the same application service.
export function createSelectionCollector({pool,tx,actor,person,requireGrant,snapshot,event,publicView,allowRemoteFetch=true,refreshSourceFacts=false}) {
  async function candidates(req) {
    let rows;
    if (req.body.file) {
      const f = req.body.file,
        bytes = Buffer.from(f.base64 || "", "base64");
      if (bytes.length > uploadPolicy.maxBytes) fail("导入文件超过后台限制");
      const parsed = await parseIntakeWorkbook(
        bytes,
        f.filename,
        req.body.mapping || {},
      );
      rows = parsed.rows;
    } else if (req.body.text !== undefined)
      rows = parseShareText(req.body.text);
    else if (Array.isArray(req.body.candidates))
      rows = req.body.candidates.map((r) => {
        const shares = parseShareText(String(r.rawShare || ""));
        const linked = shares.filter((s) => s.source);
        const inferred = linked.length === 1 ? linked[0] : null;
        return {
          ...r,
          title: r.title || inferred?.title || "",
          source: r.source?.url ? sourceIdentity(r.source.url) : inferred?.source || null,
          ...(linked.length > 1 ? { warning: "包含多个链接，已保留分享原文和图片，请补充该商品的准确来源" } : {}),
        };
      });
    else fail("请提供分享内容、图片或导入文件");
    if (!rows.length || rows.length > 500) fail("每次收集1至500条机会");
    for (const row of rows) {
      if (allowRemoteFetch && row.source?.platform === "1688" && !row.source.platformId) {
        try {
          const resolved = await fetchSelectionImage(
            row.source.url.replace(/^http:/, "https:"),
            0,
            0,
            true,
          );
          const canonical = sourceIdentity(resolved.url);
          if (canonical.platformId) {
            row.sourceFacts = {
              ...row.sourceFacts,
              originalUrl: row.source.url,
            };
            row.source = canonical;
          }
        } catch {
          /* Unresolved short links remain collectable. */
        }
      }
    }
    return rows;
  }
  // Optional discovery context tightens the existing collector, never creates another importer.
  async function checkDiscovery(c, req, rows) {
    if (!req.body.discoveryId) return null;
    const record = (await c.query('SELECT body FROM discovery_records WHERE id=$1', [req.body.discoveryId])).rows[0];
    if (!record) fail('商品发现记录不存在', 404);
    const r = JSON.parse(record.body);
    if (r.owner !== person(req)) fail('仅当前认领人可从该商品导入资料', 403);
    if (r.deletedAt || r.archivedAt || r.mergedInto) fail('该商品已移出日常工作，请恢复后再导入', 409);
    const source = discoveryPurchase(r);
    if (!source) fail('请先关联有效1688同款链接', 409);
    if (!req.body.file) fail('请提交1688原始商品表格');
    if (rows.some(row => row.error || row.source?.key !== source.key))
      fail('表格包含与当前商品1688 ID不一致或无法识别的资料。未导入任何记录；请选择对应商品表格，或使用工具栏批量导入。', 409);
    return r;
  }
  async function assess(c, row, s) {
    if (row.error) return { state: "invalid", reason: row.error };
    if (!row.source && !row.title && !row.rawShare && !row.images?.length)
      return { state: "invalid", reason: "此行没有可保存资料" };
    const keys = candidateKeys(row),
      duplicate = await findDuplicate(c, keys);
    if (duplicate)
      return { state: "duplicate", id:duplicate, reason: "已存在相同来源或图片" };
    const erp = (s.catalog || []).find((r) => {
      try {
        return (
          row.source &&
          !row.source.sns &&
          r.url &&
          sourceIdentity(r.url).key === row.source.key
        );
      } catch {
        return false;
      }
    });
    if (erp) return { state: "duplicate", reason: "ERP已存在对应商品" };
    let suspected = false;
    if (row.source?.sns)
      suspected = !!(
        await c.query(
          "SELECT id FROM product_opportunities WHERE selection_workspace->'pool'->'source'->>'key'=$1 LIMIT 1",
          [row.source.key],
        )
      ).rowCount;
    return {
      state: suspected ? "suspected" : "valid",
      keys,
      reason: suspected
        ? "相同SNS内容可能包含多个商品，请核对后保留独立机会"
        : null,
    };
  }
  async function preflight(req) {
      await requireGrant(req, "collect");
      const rows = await candidates(req),
        s = await snapshot(),
        seen = new Set(),
        out = [];
      await tx(async (c) => {
        await checkDiscovery(c, req, rows);
        for (const row of rows) {
          let a = await assess(c, row, s);
          if (a.keys?.some((k) => seen.has(k)))
            a = { state: "duplicate", reason: "本批次重复" };
          for (const k of a.keys || []) seen.add(k);
          out.push({
            line: row.line,
            title: row.title,
            source: row.source,
            state: a.state,
            reason: a.reason,
          });
        }
      });
      return {
        rows: out,
        valid: out.filter((r) => r.state === "valid").length,
        duplicate: out.filter((r) => r.state === "duplicate").length,
        invalid: out.filter((r) => r.state === "invalid").length,
        suspected: out.filter((r) => r.state === "suspected").length,
      };
  }
  async function collect(req) {
      await requireGrant(req, "collect");
      if (!person(req)) fail("请先关联会员档案", 400);
      if (!req.body.requestKey) fail("缺少收集请求标识");
      const rows = await candidates(req),
        s = await snapshot();
      if(req.body.discoveryId)await tx(c=>checkDiscovery(c,req,rows));
      // Decode before opening a transaction, preserving the shared original/preview contract.
      for (const row of rows) {
        if (
          row.referencePrice != null &&
          (!Number.isFinite(Number(row.referencePrice)) ||
            Number(row.referencePrice) < 0)
        )
          row.error = "参考采购价格无效";
        if (allowRemoteFetch && row.source?.platform === "1688" && get1688RuntimeStatus().ready &&
            (!row.title || (!row.images?.length && !row.sourceFacts?.image) || row.referencePrice == null)) {
          try {
            const { product } = await fetch1688ProductByUrl(row.source.url);
            row.title ||= product.title;
            row.referencePrice ??= product.purchasePrice;
            row.sourceFacts = {
              ...row.sourceFacts,
              recognizedAt: product.fetchedAt,
              image: row.sourceFacts?.image || product.mainImage,
              supplier: row.sourceFacts?.supplier || product.supplier?.name,
            };
          } catch (e) {
            row.sourceFacts = {
              ...row.sourceFacts,
              recognitionWarning: e.message,
            };
          }
        }
        if (allowRemoteFetch && !row.images?.length && row.sourceFacts?.image) {
          try {
            row.images = [
              await fetchSelectionImage(
                row.sourceFacts.image,
                uploadPolicy.maxBytes,
              ),
            ];
          } catch (e) {
            row.sourceFacts.imageWarning = e.message;
          }
        }
        try {
          row.prepared = [];
          for (const file of row.images || []) {
            const bytes = Buffer.from(file.base64 || "", "base64");
            if (bytes.length > uploadPolicy.maxBytes)
              throw Error("单张图片超过后台限制");
            const contentType = bytes
              .subarray(0, 8)
              .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
              ? "image/png"
              : bytes[0] === 255 && bytes[1] === 216
                ? "image/jpeg"
                : bytes.toString("ascii", 0, 4) === "RIFF" &&
                    bytes.toString("ascii", 8, 12) === "WEBP"
                  ? "image/webp"
                  : null;
            if (!contentType) throw Error("请上传有效JPG、PNG或WebP图片");
            const sha256 = fingerprint(bytes);
            if (row.prepared.some((i) => i.sha256 === sha256)) continue;
            await imageDerivative({ bytes, sha256 }, "preview");
            await imageDerivative({ bytes, sha256 }, "thumbnail");
            row.prepared.push({
              bytes,
              sha256,
              contentType,
              filename: String(file.filename || "image").replace(/[\\/]/g, "_"),
            });
          }
        } catch (e) {
          if (row.source || row.title || row.rawShare)
            row.warning = [row.warning, '部分图片无法读取，已保留链接和可用资料：' + e.message].filter(Boolean).join('；');
          else row.error = e.message;
        }
      }
      const result = await tx(async (c) => {
        await c.query("SELECT pg_advisory_xact_lock(hashtext('discovery-write'))");
        await checkDiscovery(c, req, rows);
        const received = await intakeOnce(c, actor(req), req.body.requestKey, req.body, async () => {
          const items = [];
          for (const row of rows) {
            const a = await assess(c, row, s);
            if (["invalid", "duplicate"].includes(a.state)) {
              if(a.state==='duplicate' && refreshSourceFacts && row.source && !row.source.sns){
                const existing=(await c.query('SELECT * FROM product_opportunities WHERE id=$1 FOR UPDATE',[a.id])).rows[0];
                if(existing?.selection_workspace?.pool?.source?.key===row.source.key){
                  const ws=existing.selection_workspace;
                  const facts=Object.fromEntries(Object.entries(row.sourceFacts||{}).filter(([,v])=>v!==''&&v!=null));
                  const merged={...ws.pool.sourceFacts,...facts};
                  // The first source timestamp is historical evidence, not a refreshable supplier field.
                  if(ws.pool.sourceFacts?.sourceAddedAt)merged.sourceAddedAt=ws.pool.sourceFacts.sourceAddedAt;
                  if(JSON.stringify(merged)!==JSON.stringify(ws.pool.sourceFacts)){
                    ws.pool.sourceFacts=merged;
                    const updated=(await c.query('UPDATE product_opportunities SET selection_workspace=$2,record_version=record_version+1,updated_at=now() WHERE id=$1 RETURNING *',[a.id,JSON.stringify(ws)])).rows[0];
                    await event(c,req,updated,'source-facts-refresh',{provider:'google-drive'});
                    items.push({state:'updated',id:a.id,line:row.line});continue;
                  }
                }
              }
              items.push({ state: a.state, id:a.id, line: row.line, reason: a.reason });
              continue;
            }
            if (a.state === "suspected" && !req.body.keepSuspected) {
              items.push({
                state: "suspected",
                line: row.line,
                reason: a.reason,
              });
              continue;
            }
            const r = await createOpportunity(c, {
              actor: actor(req),
              candidate: row,
              snapshot: await snapshot(),
            });
            await registerKeys(c, a.keys, r.id);
            await syncResearchTask(c, r, actor(req));
            const originalAssetIds = [];
            for (const [position, img] of row.prepared.entries()) {
              const assetId = randomUUID();
              originalAssetIds.push(assetId);
              await c.query(
                "INSERT INTO selection_workspace_assets(id,selection_id,filename,content_type,bytes,sha256,position) VALUES($1,$2,$3,$4,$5,$6,$7)",
                [
                  assetId,
                  r.id,
                  img.filename,
                  img.contentType,
                  img.bytes,
                  img.sha256,
                  position,
                ],
              );
            }
            r.selection_workspace.pool.originalAssetIds = originalAssetIds;
            if (row.source?.kind !== 'purchase') r.selection_workspace.researchAssetIds = originalAssetIds;
            await c.query('UPDATE product_opportunities SET selection_workspace=$2 WHERE id=$1',
              [r.id, JSON.stringify(r.selection_workspace)]);
            await event(c, req, r, "pool-collect", {
              source: row.source?.platform || "image",
            });
            items.push({
              state: "created",
              ...publicView(r),
              reason:
                [
                  row.warning,
                  !row.title ? "商品标题待补充" : null,
                  !row.prepared.length ? "商品图片待补充" : null,
                  row.sourceFacts?.imageWarning,
                  row.sourceFacts?.recognitionWarning,
                ]
                  .filter(Boolean)
                  .join("；") || undefined,
            });
          }
          return { items };
        });
        for(const [index,row] of rows.entries()){
          const item=received.items.find(i=>i.line!=null&&i.line===row.line)||received.items[index];
          if(!item?.id||!['created','updated','duplicate'].includes(item.state)||row.error)continue;
          const evidence=(refreshSourceFacts?row.sourceFacts?.drive:null)||(req.body.file?{filename:req.body.file.filename,hash:fingerprint(Buffer.from(req.body.file.base64,'base64')),line:row.line}:null);
          await recordDiscoveryIntake(c,{selectionId:item.id,row,actor:person(req),evidence});
        }
        if (req.body.discoveryId) {
          const r = await checkDiscovery(c, req, rows);
          if (!discoveryCompleted(r)) fail('资料尚未准确关联到该商品发现，导入未完成；请核对商品ID和现有选品记录。', 409);
          return {...received, discovery: {id:r.id, selectionId:r.selectionId, selectionNo:r.selectionNo}};
        }
        return received;
      });
      return result;
  }
  return {preflight,collect};
}
