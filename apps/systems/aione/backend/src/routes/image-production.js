// @ts-check
import { randomUUID } from "node:crypto";
import { defaultLayout } from "../services/selection-workspace-contract.js";
import {
  imageSourceFacts,
  resolveImageSelection,
} from "../services/image-production-source.js";
import { createErpProductAccess } from "./erp-product-read.js";
import {
  authorize,
  publicProduct,
  readState,
  reject,
} from "../services/erp-product-read-contract.js";
import {
  validateScan,
  presentProduction,
  confirmFiles,
  digest,
  confirmationKey,
} from "../services/image-production.js";
const wrap = (fn) => async (req, res, next) => {
  try {
    res.set("Cache-Control", "private, no-store");
    await fn(req, res);
  } catch (e) {
    next(e);
  }
};
const uuid = (v) =>
  typeof v === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const productionSync = (source, req) => {
  const sync = readState(source);
  return { ...sync, stale: sync.stale || req.cataloguePersonnelStale === true };
};
const event = (c, subject, actor, action, detail) =>
  c.query(
    "INSERT INTO image_production_events(subject_id,actor_id,action,detail) VALUES($1,$2,$3,$4)",
    [subject, actor, action, detail],
  );
async function stored(c, id, lock = false) {
  if (!id.startsWith("selection:")) {
    const prior = (
      await c.query(
        "SELECT s.* FROM image_production_state s JOIN product_opportunities p ON s.subject_id='selection:'||p.id::text WHERE p.archived_at IS NULL AND p.selection_workspace->'data'->>'item_code'=$1",
        [id],
      )
    ).rows;
    if (prior.length > 1) reject("商品关联不唯一", 409);
    if (prior.length === 1) {
      const current = (
        await c.query(
          "SELECT * FROM image_production_state WHERE subject_id=$1",
          [id],
        )
      ).rows[0];
      if (!current) {
        if (!lock) return { ...prior[0], subject_id: id };
        await c.query(
          "INSERT INTO image_production_state(subject_id,mode,version) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
          [id, prior[0].mode, prior[0].version],
        );
      }
    }
  }
  if (lock)
    await c.query(
      "INSERT INTO image_production_state(subject_id) VALUES($1) ON CONFLICT DO NOTHING",
      [id],
    );
  return (
    (
      await c.query(
        "SELECT * FROM image_production_state WHERE subject_id=$1" +
          (lock ? " FOR UPDATE" : ""),
        [id],
      )
    ).rows[0] || {}
  );
}
export function mountImageProductionConnector(
  router,
  { pool, tx, integration, config },
) {
  router.post(
    "/connector/artwork/scans/claim",
    integration,
    wrap(async (_req, res) => {
      const jobs = await tx(async (c) => {
        await c.query(
          "UPDATE image_production_reads SET status='failed',result='{" +
            '"error":"request_expired"' +
            "}',completed_at=now() WHERE status IN ('queued','reading') AND created_at<now()-interval '10 minutes'",
        );
        const rows = (
          await c.query(
            "SELECT * FROM image_production_reads WHERE status='queued' OR (status='reading' AND lease_until<now()) ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED",
          )
        ).rows;
        for (const j of rows) {
          j.lease_token = randomUUID();
          await c.query(
            "UPDATE image_production_reads SET status='reading',lease_token=$2,lease_until=now()+interval '90 seconds' WHERE id=$1",
            [j.id, j.lease_token],
          );
        }
        return rows.map((j) => ({
          id: j.id,
          leaseToken: j.lease_token,
          itemCode: j.subject_id,
          memberId: j.requested_by,
        }));
      });
      res.json({ jobs });
    }),
  );
  router.post(
    "/connector/artwork/scans/:id",
    integration,
    wrap(async (req, res) => {
      if (!uuid(req.params.id) || !uuid(req.body.leaseToken))
        reject("扫描回执无效");
      await tx(async (c) => {
        const j = (
          await c.query(
            "SELECT * FROM image_production_reads WHERE id=$1 AND lease_token=$2 AND status='reading' AND lease_until>now() FOR UPDATE",
            [req.params.id, req.body.leaseToken],
          )
        ).rows[0];
        if (!j) reject("扫描租约已失效", 409);
        const fail = async (error) => {
          await c.query(
            "UPDATE image_production_reads SET status='failed',result=$2,completed_at=now() WHERE id=$1",
            [j.id, { error }],
          );
          await c.query(
            "UPDATE image_production_state SET scan=jsonb_set(scan,'{unavailable}','true') WHERE subject_id=$1 AND scan IS NOT NULL",
            [j.subject_id],
          );
          await event(c, j.subject_id, j.requested_by, "scan_failed", {
            requestId: j.id,
            error,
          });
        };
        if (req.body.error) {
          await fail("目录、文件或当前权限不可核验；保留上次完整扫描");
          return;
        }
        // Recheck current employee and catalogue authorization before accepting even a signed receipt.
        const access = createErpProductAccess({
          pool: c,
          config,
          person: () => j.requested_by,
        });
        const request = {};
        let catalogue;
        try {
          await access.identity(request);
          catalogue = authorize(
            await access.state(request),
            j.requested_by,
            j.subject_id,
          );
        } catch {
          await fail("当前权限或连接不可核验");
          return;
        }
        if (!catalogue) {
          await fail("商品不可访问");
          return;
        }
        const scan = validateScan(req.body.scan, j.subject_id),
          state = await stored(c, j.subject_id, true);
        if (
          state.scan &&
          Date.parse(state.scan.checkedAt) > Date.parse(scan.checkedAt)
        )
          reject("拒绝旧扫描", 409);
        let confirmations = state.confirmations || {},
          conflict = false;
        if (j.kind === "confirm") {
          try {
            confirmations = confirmFiles(
              scan,
              j.payload.files,
              confirmations,
              j.requested_by,
            );
          } catch {
            conflict = true;
          }
        }
        await c.query(
          "UPDATE image_production_state SET scan=$2,confirmations=$3,version=version+1,updated_at=now() WHERE subject_id=$1",
          [j.subject_id, scan, confirmations],
        );
        const result = {
          generation: scan.generation,
          count: scan.assets.length,
          ...(conflict ? { error: "文件版本或关联发生变化，未应用确认" } : {}),
        };
        await c.query(
          "UPDATE image_production_reads SET status=$2,result=$3,completed_at=now() WHERE id=$1",
          [j.id, conflict ? "failed" : "succeeded", result],
        );
        await event(
          c,
          j.subject_id,
          j.requested_by,
          conflict
            ? "confirmation_conflict"
            : j.kind === "confirm"
              ? "images_confirmed"
              : "images_scanned",
          {
            requestId: j.id,
            generation: scan.generation,
            previousGeneration: state.scan?.generation || null,
            files:
              j.kind === "confirm"
                ? j.payload.files
                : scan.assets.map((a) => ({ id: a.id, sha256: a.sha256 })),
            publicationAuthorizationChanged: false,
          },
        );
      });
      res.json({ ok: true });
    }),
  );
}
export function mountImageProduction(router, { pool, tx, person, config }) {
  const access = createErpProductAccess({
    pool,
    person,
    config,

  });
  async function subject(req, id) {
    const member = await access.identity(req);
    const source = await access.state(req);
    if (id.startsWith("selection:")) {
      const selectionId = id.slice(10);
      if (!uuid(selectionId)) reject("商品不存在", 404);
      const row = (
        await pool.query(
          "SELECT id,selection_no,title,owner_person_id,selection_workspace FROM product_opportunities WHERE id=$1 AND archived_at IS NULL AND ($2::boolean OR owner_person_id=$3)",
          [selectionId, req.catalogueManage, member],
        )
      ).rows[0];
      if (!row) reject("商品不存在或无权访问", 404);
      if (row.selection_workspace?.data?.item_code)
        reject("商品已取得正式货号，请返回列表刷新", 409);
      return {
        subjectId: id,
        itemCode: null,
        name: row.title,
        selectionId: row.id,
        selectionNo: row.selection_no,
        source: row.selection_workspace,
        sourceFacts: imageSourceFacts(row.selection_workspace),
        assets: [],
        sync: productionSync(source, req),
      };
    }
    const p = authorize(source, member, id);
    const matches = (
      await pool.query(
        "SELECT id,selection_no,owner_person_id,selection_workspace FROM product_opportunities WHERE archived_at IS NULL AND (selection_workspace->'data'->>'item_code'=$1 OR id::text=$2)",
        [id, p.selectionId || null],
      )
    ).rows;
    const r = resolveImageSelection(matches, p, member, req.catalogueManage);
    return {
      subjectId: id,
      itemCode: p.itemCode,
      name: p.name,
      ownerMemberId: p.ownerMemberId,
      maker: publicProduct(p,member).responsibilities?.images || {state:"unknown"},
      representative: p.assets[0] || null,
      skuCount: p.skus.length,
      selectionId: r?.id || null,
      selectionNo: r?.selection_no || null,
      source: r?.selection_workspace || null,
      sourceFacts: imageSourceFacts(r?.selection_workspace),
      assets: p.assets,
      sync: productionSync(source, req),
    };
  }
  async function detail(req, id) {
    const p = await subject(req, id),
      state = await stored(pool, id),
      production = presentProduction(state, p.sync);
    const layout = await config("layout");
    const ratio = Number(layout?.ratio ?? defaultLayout([]).ratio);
    return {
      ...p,
      layoutRatio:
        Number.isFinite(ratio) && ratio >= 50 && ratio <= 85
          ? ratio
          : defaultLayout([]).ratio,
      assets: undefined,
      production,
      events: (
        await pool.query(
          "SELECT action,actor_id,detail,created_at FROM image_production_events WHERE subject_id=$1 OR subject_id=$2 ORDER BY id DESC LIMIT 50",
          [id, p.selectionId ? "selection:" + p.selectionId : id],
        )
      ).rows,
      requests: (
        await pool.query(
          "SELECT id,kind,status,result,created_at FROM image_production_reads WHERE subject_id=$1 ORDER BY created_at DESC LIMIT 5",
          [id],
        )
      ).rows,
    };
  }
  router.get(
    "/artwork/workspace",
    wrap(async (req, res) => {
      const member = await access.identity(req),
        s = await access.state(req),
        sync = productionSync(s, req);
      const allSelectionRows = (
        await pool.query(
          "SELECT id,selection_no,title,owner_person_id,selection_workspace FROM product_opportunities WHERE selection_workspace IS NOT NULL AND archived_at IS NULL",
        )
      ).rows;
      const selectionRows = allSelectionRows.filter(
        (r) => req.catalogueManage || r.owner_person_id === member,
      );
      const states = (await pool.query("SELECT * FROM image_production_state"))
        .rows;
      let items = (s?.snapshot?.products || [])
        .filter((p) => p.allowedMembers.includes(member))
        .map((p) => {
          let row = null,
            mappingConflict = false;
          try {
            row = resolveImageSelection(
              allSelectionRows,
              p,
              member,
              req.catalogueManage,
            );
          } catch (e) {
            if (e.statusCode !== 409) throw e;
            mappingConflict = true;
          }
          return {
            subjectId: p.itemCode,
            itemCode: p.itemCode,
            name: p.name,
            owner: p.ownerMemberId,
            maker: publicProduct(p,member).responsibilities?.images || {state:"unknown"},
            representative: p.assets[0] || null,
            selectionNo: row?.selection_no || null,
            selectionSubject: row ? "selection:" + row.id : null,
            mappingConflict,
          };
        });
      items.push(
        ...selectionRows
          .filter((r) => !r.selection_workspace?.data?.item_code)
          .map((r) => ({
            subjectId: "selection:" + r.id,
            itemCode: null,
            name: r.title,
            owner: r.owner_person_id,
            selectionNo: r.selection_no,
          })),
      );
      items = items.map((p) => ({
        ...p,
        production: presentProduction(
          states.find((x) => x.subject_id === p.subjectId) ||
            states.find((x) => x.subject_id === p.selectionSubject),
          { ...sync, mappingConflict: p.mappingConflict === true },
        ),
      }));
      const q = String(req.query.q || "")
          .trim()
          .toLowerCase()
          .slice(0, 100),
        scope = req.query.scope || "manual",
        filter = req.query.filter || "";
      if (!["manual", "automatic", "finished"].includes(scope))
        reject("视图无效");
      items = items.filter(
        (p) =>
          (scope === "finished" ||
            p.production.mode === "unset" ||
            p.production.mode === scope) &&
          [p.itemCode, p.name, p.selectionNo, p.maker?.memberId, p.maker?.name]
            .join(" ")
            .toLowerCase()
            .includes(q),
      );
      if (filter)
        items = items.filter((p) =>
          filter === "ready"
            ? p.production.readiness.generic.usable
            : filter === "not_ready"
              ? !p.production.readiness.generic.usable
              : filter === "error"
                ? p.mappingConflict || p.production.scan?.unavailable || (p.production.scan && p.production.readiness.stale)
                : p.production.progress === filter || p.production.mode === filter,
        );
      const page = Number(req.query.page || 0);
      if (!Number.isInteger(page) || page < 0) reject("页码无效");
      res.json({
        sync,
        total: items.length,
        items: items.slice(page * 24, page * 24 + 24),
        page,
      });
    }),
  );
  router.get(
    "/artwork/workspace/:id",
    wrap(async (req, res) => res.json(await detail(req, req.params.id))),
  );
  router.put(
    "/artwork/workspace/:id/mode",
    wrap(async (req, res) => {
      const p = await subject(req, req.params.id);
      if (!["manual", "automatic"].includes(req.body.mode))
        reject("制作方式无效");
      await tx(async (c) => {
        const s = await stored(c, p.subjectId, true);
        if (req.body.version !== s.version) reject("状态已变化，请刷新", 409);
        await c.query(
          "UPDATE image_production_state SET mode=$2,version=version+1,updated_at=now() WHERE subject_id=$1",
          [p.subjectId, req.body.mode],
        );
        await event(c, p.subjectId, person(req), "mode_changed", {
          from: s.mode,
          to: req.body.mode,
        });
      });
      res.json(await detail(req, p.subjectId));
    }),
  );
  for (const kind of ["scan", "confirm"])
    router.post(
      "/artwork/workspace/:id/" + (kind === "scan" ? "scans" : "confirmations"),
      wrap(async (req, res) => {
        const p = await subject(req, req.params.id);
        if (!p.itemCode)
          reject("正式货号尚未分配；可准备资料，暂不能归档扫描", 409);
        if (!uuid(req.body.requestKey)) reject("请求标识无效");
        const job = await tx(async (c) => {
          const s = await stored(c, p.subjectId, true);
          if (s.mode === "unset") reject("请先选择制作方式", 409);
          let payload = {};
          if (kind === "confirm") {
            if (req.body.generation !== s.scan?.generation)
              reject("扫描版本已变化", 409);
            payload = { files: req.body.files };
            confirmFiles(s.scan, payload.files, s.confirmations, person(req));
          }
          const old = (
            await c.query(
              "SELECT * FROM image_production_reads WHERE requested_by=$1 AND request_key=$2",
              [person(req), req.body.requestKey],
            )
          ).rows[0];
          if (old) {
            if (
              old.subject_id !== p.subjectId ||
              old.kind !== kind ||
              digest(old.payload) !== digest(payload)
            )
              reject("幂等请求内容冲突", 409);
            return old;
          }
          if (
            (
              await c.query(
                "SELECT id FROM image_production_reads WHERE subject_id=$1 AND status IN ('queued','reading')",
                [p.subjectId],
              )
            ).rowCount
          )
            reject("当前商品已有扫描或确认核验，请等待完成", 409);
          const j = (
            await c.query(
              "INSERT INTO image_production_reads(id,subject_id,requested_by,request_key,kind,payload) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
              [
                randomUUID(),
                p.subjectId,
                person(req),
                req.body.requestKey,
                kind,
                payload,
              ],
            )
          ).rows[0];
          await event(c, p.subjectId, person(req), kind + "_requested", {
            requestId: j.id,
          });
          return j;
        });
        res.status(202).json({ id: job.id, status: job.status });
      }),
    );
  router.delete(
    "/artwork/workspace/:id/confirmations/:asset",
    wrap(async (req, res) => {
      await subject(req, req.params.id);
      await tx(async (c) => {
        const s = await stored(c, req.params.id, true);
        if (req.body.version !== s.version) reject("状态已变化", 409);
        if (
          (
            await c.query(
              "SELECT id FROM image_production_reads WHERE subject_id=$1 AND status IN ('queued','reading')",
              [req.params.id],
            )
          ).rowCount
        )
          reject("扫描或确认核验尚未完成，请稍后取消采用", 409);
        const confirmations = { ...s.confirmations };
        const asset = s.scan?.assets.find((a) => a.id === req.params.asset);
        if (!asset) reject("图片不存在", 404);
        confirmations[req.params.asset] = {
          key: confirmationKey(s.scan, asset),
          actor: person(req),
          at: new Date().toISOString(),
          adopted: false,
        };
        await c.query(
          "UPDATE image_production_state SET confirmations=$2,version=version+1 WHERE subject_id=$1",
          [req.params.id, confirmations],
        );
        await event(c, req.params.id, person(req), "confirmation_revoked", {
          assetId: req.params.asset,
        });
      });
      res.json(await detail(req, req.params.id));
    }),
  );
  router.get(
    "/artwork/workspace/:id/contract",
    wrap(async (req, res) => {
      const p = await detail(req, req.params.id);
      res.json({
        schemaVersion: 1,
        subject: { selectionId: p.selectionId, erpItemCode: p.itemCode },
        mode: p.production.mode,
        progress: p.production.progress,
        scan: p.production.scan,
        readiness: p.production.readiness,
        publicationAuthorization: false,
        executionAllowed: false,
      });
    }),
  );
  router.all(/^\/artwork(?:\/.*)?$/, (_req,res)=>res.status(405).json({error:"图片工作区未开放自动生成或发布执行"}));
}
