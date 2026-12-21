import {selectionModuleValidation,selectionBusinessFacts} from '../services/selection-card-facts.js';
import {createObjectInteractions} from './object-interactions.js';
import {createEmployeePermissionWriteback} from '../services/employee-permission-writeback.js';
import {createSelectionCollector} from '../services/selection-collector.js';
import { Router } from "express";
import ExcelJS from "exceljs";
import { syncResearchTask } from "../services/selection-pool-service.js";
import { uploadPolicy } from "../services/selection-upload-policy.js";
import { imageDerivative } from "../services/selection-image-preview.js";
import { fail, applyDefaults } from "../services/selection-workspace-contract.js";
import { selectionStage } from "../services/selection-workflow.js";

export function createSelectionPoolRouter({
  pool,
  tx,
  actor,
  person,
  admin,
  config,
  putConfig,
  event,
  snapshot,
  employees,
  employeeTable,
  allowRemoteFetch = true,
}) {
  const router = Router(),
    run = (fn) => async (req, res, next) => {
      try {
        await fn(req, res);
      } catch (e) {
        next(e);
      }
    };
  const grants = async (req, c = pool) =>
    admin(req.aioneIdentity)
      ? { collect: true, assign: true, manage: true }
      : (await c.query("SELECT value FROM selection_workspace_config WHERE key='pool-grants'")).rows[0]?.value?.[person(req)] || {};
  const requireGrant = async (req, key) => {
    if (!(await grants(req))[key]) fail("没有此选品池操作权限", 403);
  };
  const publicView = (r) => ({
    stage: selectionStage(r),
    id: r.id,
    selectionNo: r.selection_no,
    title:
      r.title ||
      r.selection_workspace.data.custom_商品长标题中文 ||
      r.selection_workspace.pool?.rawShare?.replace(/https?:\/\/\S+/g, '').trim().slice(0, 120) ||
      "图片选品",
    source: r.selection_workspace.pool?.source,
    referencePrice: r.selection_workspace.pool?.referencePrice,
    selector: r.created_by_person_id,
    selectorEmployeeId: r.selector_employee_id,
    ownerEmployeeId: r.owner_employee_id,
    selectorName:r.selector_name || null,
    ownerName:r.owner_name || null,
    owner: r.owner_person_id,
    createdAt: r.created_at,
    version: r.record_version,
    claimState: r.selection_workspace.pool?.state,
    taskSource: !r.owner_person_id ? null : r.selection_workspace.pool?.state === "assigned" && r.selection_workspace.pool?.assignedBy ? "assigned" : r.selection_workspace.pool?.state === "claimed" && r.selection_workspace.pool?.claimedBy === r.owner_person_id ? "autonomous" : null,
    itemCode: r.selection_workspace.data?.item_code || null,
    archivedAt: r.archived_at || null,
    status: r.selection_workspace.status,
    assets: r.assets || [],
  });
  const canRead = (req, r, g) =>
    g.manage ||
    r.owner_person_id === person(req) ||
    (r.selection_workspace.pool?.origin === "public" &&
      r.selection_workspace.pool.state === "pending" &&
      !r.archived_at) ||
    (g.collect && r.created_by_person_id === person(req));
  const load = async (req, c, id, lock = false) => {
    const r = (
      await c.query(
        `SELECT *, (SELECT display_name FROM ${employeeTable} WHERE id=product_opportunities.created_by_person_id) AS selector_name, (SELECT display_name FROM ${employeeTable} WHERE id=product_opportunities.owner_person_id) AS owner_name FROM product_opportunities WHERE id=$1 AND selection_workspace IS NOT NULL ${lock ? "FOR UPDATE" : ""}`,
        [id],
      )
    ).rows[0];
    if (!r || !canRead(req, r, await grants(req, c)))
      fail("记录不存在或无权访问", 404);
    return r;
  };
  router.get('/interaction-notices',run(async(req,res)=>{
    const g=await grants(req),messages=await pool.query(`SELECT m.*,p.selection_workspace,p.owner_person_id,p.created_by_person_id,p.archived_at,p.selection_no
      FROM public.object_messages m JOIN product_opportunities p ON p.id=m.object_id
      WHERE m.object_type='product_opportunity' AND m.person_id<>$1 AND ($1=ANY(m.recipients) OR EXISTS (SELECT 1 FROM public.object_reactions r WHERE r.object_type=m.object_type AND r.object_id=m.object_id AND r.person_id=$1 AND r.reaction_type='follow' AND r.removed_at IS NULL AND m.created_at>=r.created_at)) ORDER BY m.created_at DESC,m.id DESC LIMIT 100`,[person(req)]);
    res.set('Cache-Control','no-store').json({items:messages.rows.filter(r=>canRead(req,r,g)).map(r=>({id:'object-message:'+r.id,createdAt:r.created_at,level:'normal',requiresAck:false,
      title:(r.kind==='share'?'收到商品分享：':'商品评论提醒：')+r.selection_no,summary:r.body,source:'选品与录入',url:'#/product-home?view=entry&id='+encodeURIComponent(r.object_id)}))});
  }));
  router.use('/records/:id/interactions',createObjectInteractions({pool,tx,person,load,objectType:'product_opportunity',
    recipients:async(req,c=pool)=>{
      const r=await load(req,c,req.params.id),all=await employees.eligible({client:c}),out=[];
      for(const p of all){const identity={personId:p.id,subjectId:p.id,subjectType:'person'},other={aioneIdentity:identity};if(canRead(other,r,await grants(other,c)))out.push(p);}
      return out;
    }
  }));
  router.get(
    "/bootstrap",
    run(async (req, res) => {
      const g = await grants(req),
        s = await snapshot();
      const people =
        g.assign || g.manage
          ? await employees.eligible()
          : [];
      res.json({
        permissions: {
          ...g,
          configurePeople: admin(req.aioneIdentity),
          configureGrants: admin(req.aioneIdentity) || !!g.manageGrants,
        },
        people,
        grantPeople: (admin(req.aioneIdentity) || g.manageGrants) ? await employees.eligible({includeUnassigned:true}) : [],
        identity: { memberId: person(req) || null },
        channels: (s.selectionChannels || []).filter(ch => {
          try { const u = new URL(ch.official_url); return u.protocol === 'https:' && !u.username && !u.password; }
          catch { return false; }
        }),
        uploadPolicy,
        importFields: [
          "title",
          "url",
          "platformId",
          "image",
          "referencePrice",
          "monthlySales",
          "platform",
          "supplier",
          "sourceAddedAt",
          "group",
          "tags",
          "note",
        ],
        erpReviewAvailable: Array.isArray(s.catalog),
        grants: (admin(req.aioneIdentity) || g.manageGrants) ? await config("pool-grants") : undefined,
      });
    }),
  );
  const permissionWriteback=createEmployeePermissionWriteback({pool});
  router.get('/grants/current',run(async(req,res)=>res.set('Cache-Control','no-store').json(await permissionWriteback.list(req.aioneIdentity))));
  router.post('/grants/requests',run(async(req,res)=>res.status(202).json(await permissionWriteback.submit(req.aioneIdentity,req.body))));
  router.post('/grants/status',run(async(req,res)=>res.json(await permissionWriteback.status(req.aioneIdentity,req.body?.requestIds))));
  router.put(
    "/grants",
    run(async (req, res) => {
      if (!admin(req.aioneIdentity) && !(await grants(req)).manageGrants)
        fail("没有负责人授权管理权限", 403);
      const staffSnapshot=await config('erp-employees');
      if (staffSnapshot?.identitySchemaVersion === 1 || staffSnapshot?.permissionsSchemaVersion === 1)
        fail('员工业务权限由ERP员工档案统一维护，请在ERP修改后等待自动同步', 409);
      const people = new Set(
          (await employees.eligible({includeUnassigned:true})).map((p) => p.id),
        ),
        value = {};
      for (const [id, g] of Object.entries(req.body || {})) {
        if (!people.has(id)) fail("人员档案不存在");
        value[id] = Object.fromEntries(
          ["research", "collect", "assign", "manage", "manageGrants"].map((k) => [
            k,
            g[k] === true,
          ]),
        );
      }
      await putConfig("pool-grants", value);
      res.json({ ok: true });
    }),
  );
  const collector=createSelectionCollector({pool,tx,actor,person,requireGrant,snapshot,event,publicView,allowRemoteFetch});
  router.post('/preflight',run(async(req,res)=>res.json(await collector.preflight(req))));
  router.post('/collect',run(async(req,res)=>res.status(201).json(await collector.collect(req))));
  async function list(req, exporting = false) {
    const g = await grants(req),
      q = req.query,
      scope = q.scope || "mine";

    const values = [person(req) || ""],
      conditions = [
        "$1::text IS NOT NULL",
        "selection_workspace IS NOT NULL",
        ...(g.manage ? [] : ["(owner_person_id=$1 OR (selection_workspace->'pool'->>'origin'='public' AND selection_workspace->'pool'->>'state'='pending' AND archived_at IS NULL)" + (g.collect ? " OR created_by_person_id=$1)" : ")")]),
      ];
    if (scope === "pending")
      conditions.push(
        "owner_person_id IS NULL AND selection_workspace->'pool'->>'origin'='public' AND selection_workspace->'pool'->>'state'='pending' AND archived_at IS NULL",
      );
    else if (scope === "mine")
      conditions.push("owner_person_id=$1 AND archived_at IS NULL");
    else if (scope !== "all") fail("列表范围无效");
    const bind = (v) => {
      values.push(v);
      return "$" + values.length;
    };
    if(q.ids){const ids=String(q.ids).split(',');if(ids.length>1000)fail('一次最多导出1000条');conditions.push('id=ANY('+bind(ids)+'::text[])');}
    if (q.q) {
      const p = bind("%" + String(q.q).slice(0, 300) + "%");
      conditions.push(
        `(selection_no ILIKE ${p} OR title ILIKE ${p} OR selection_workspace->'data'->>'custom_商品长标题中文' ILIKE ${p} OR selection_workspace->'data'->>'item_name' ILIKE ${p} OR selection_workspace->'data'->>'item_code' ILIKE ${p})`,
      );
    }
    for (const [key, field] of Object.entries({
      selector: "created_by_person_id",
      owner: "owner_person_id",
      platform: "selection_workspace->'pool'->'source'->>'platform'",
      state: "selection_workspace->'pool'->>'state'",
    }))
      if (q[key]) conditions.push(field + "=" + bind(String(q[key])));
    for (const key of ["from", "to"])
      if (q[key]) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(q[key])) fail("日期无效");
        conditions.push(
          `(created_at AT TIME ZONE 'Asia/Tokyo')::date ${key === "from" ? ">=" : "<="} ${bind(q[key])}::date`,
        );
      }
    const sorts = {
      selectionNo: "(selection_date,length(selection_no),selection_no)",
      title: "title",
      platform: "selection_workspace->'pool'->'source'->>'platform'",
      referencePrice:
        "NULLIF(selection_workspace->'pool'->>'referencePrice','')::numeric",
      selector: `(SELECT display_name FROM ${employeeTable} WHERE id=product_opportunities.created_by_person_id)`,
      owner: `(SELECT display_name FROM ${employeeTable} WHERE id=product_opportunities.owner_person_id)`,
      createdAt: "created_at",
      claimState: "selection_workspace->'pool'->>'state'",
      status: "selection_workspace->>'status'",
    };
    const where = conditions.join(" AND "),
      total = Number(
        (
          await pool.query(
            "SELECT count(*) FROM product_opportunities WHERE " + where,
            values,
          )
        ).rows[0].count,
      );
    const limit = exporting
        ? 10000
        : Math.min(100, Math.max(1, Number(q.limit) || 24)),
      offset = exporting ? 0 : Math.max(0, Number(q.offset) || 0);
    const stageCounts = {};
    if (!exporting) {
      const facts = (await pool.query(`SELECT owner_person_id,archived_at,
        jsonb_build_object('status',selection_workspace->'status',
          'pool',(selection_workspace->'pool') - 'rawShare' - 'sourceFacts',
          'erpResult',selection_workspace->'erpResult',
          'pricing',jsonb_build_object('verified',selection_workspace->'pricing'->'verified','status',selection_workspace->'pricing'->'status'),
          'data',jsonb_build_object('sourceUrl',selection_workspace->'data'->'sourceUrl','item_name',selection_workspace->'data'->'item_name','skus',selection_workspace->'data'->'skus')) AS selection_workspace
        FROM product_opportunities WHERE ${where}`, values)).rows;
      for (const fact of facts) {
        const stage = selectionStage(fact);
        stageCounts[stage.code] ||= { ...stage, count: 0 };
        stageCounts[stage.code].count++;
      }
    }
    const rows = (
      await pool.query(
        `SELECT *, (SELECT display_name FROM ${employeeTable} WHERE id=product_opportunities.created_by_person_id) AS selector_name, (SELECT display_name FROM ${employeeTable} WHERE id=product_opportunities.owner_person_id) AS owner_name FROM product_opportunities WHERE ${where} ORDER BY ${sorts[q.sort] || "created_at"} ${q.direction === "asc" ? "ASC" : "DESC"} NULLS LAST,selection_date DESC,length(selection_no) DESC,selection_no DESC,id LIMIT ${bind(limit)} OFFSET ${bind(offset)}`,
        values,
      )
    ).rows;
    for (const r of rows)
      r.assets = (
        await pool.query(
          "SELECT id,filename FROM selection_workspace_assets WHERE selection_id=$1 AND NOT (id::text IN (SELECT jsonb_array_elements_text(COALESCE($2::jsonb,'[]')))) ORDER BY position,created_at",
          [r.id, JSON.stringify([...(r.selection_workspace.auxiliaryAssetIds || []), ...(r.selection_workspace.researchAssetIds || []).filter(id => !(r.selection_workspace.pool?.originalAssetIds || []).includes(id))])],
        )
      ).rows;
    const interactionRows=rows.length?(await pool.query("SELECT object_id,reaction_type,person_id FROM public.object_reactions WHERE object_type='product_opportunity' AND object_id=ANY($1::text[]) AND removed_at IS NULL",[rows.map(r=>r.id)])).rows:[];
    const cardSnapshot=await snapshot();
    const discoveries=rows.length?(await pool.query('SELECT l.selection_id,d.body FROM discovery_selection_links l JOIN discovery_records d ON d.id=l.record_id WHERE l.selection_id=ANY($1::text[])',[rows.map(r=>r.id)])).rows:[];
    const evidence=rows.length?(await pool.query("SELECT related_object_id,person_id,action_code,happened_at FROM work_evidence WHERE related_object_type='product_opportunity' AND related_object_id=ANY($1::text[]) AND action_code IN ('source-found','entry-complete','market-completed','sample-completed') ORDER BY happened_at",[rows.map(r=>r.id)])).rows:[];
    return { items: rows.map(r=>{
      const item={...publicView(r),interactions:interactionRows.filter(i=>i.object_id===r.id).map(i=>({reaction_type:i.reaction_type,person_id:i.person_id}))};
      if(g.manage || r.owner_person_id===person(req)){
        const linked=discoveries.filter(d=>d.selection_id===r.id).map(d=>{try{return typeof d.body==='string'?JSON.parse(d.body):d.body;}catch{return null;}});
        Object.assign(item,{data:r.selection_workspace.data,pricing:r.selection_workspace.pricing,assessments:r.selection_workspace.assessments,decision:r.selection_workspace.decision,
          moduleValidation:selectionModuleValidation(r.selection_workspace.data,cardSnapshot),
          businessFacts:selectionBusinessFacts(linked,evidence.filter(e=>e.related_object_id===r.id))});
      }
      return item;
    }), total, limit, offset, stageCounts: Object.values(stageCounts) };
  }
  router.get(
    "/records",
    run(async (req, res) => res.json(await list(req))),
  );
  router.get(
    "/export",
    run(async (req, res) => {
      const result = await list(req, true),
        book = new ExcelJS.Workbook(),
        sheet = book.addWorksheet("选品池");
      sheet.addRow([
        "选品货号",
        "标题",
        "来源",
        "参考采购价",
        "原始选品人",
        "负责人",
        "入池时间",
        "认领状态",
        "研究状态",
        "来源链接",
      ]);
      for (const r of result.items)
        sheet.addRow([
          r.selectionNo,
          r.title,
          r.source?.platform,
          r.referencePrice,
          r.selector,
          r.owner,
          r.createdAt,
          r.claimState,
          r.status,
          r.source?.url,
        ]);
      res
        .attachment("selection-pool.xlsx")
        .send(Buffer.from(await book.xlsx.writeBuffer()));
    }),
  );
  router.get(
    "/records/:id",
    run(async (req, res) => {
      const r = await load(req, pool, req.params.id);
      res.json({
        ...publicView(r),
        rawShare: r.selection_workspace.pool?.rawShare || "",
        sourceFacts: r.selection_workspace.pool?.sourceFacts || {},
      });
    }),
  );
  router.get(
    "/records/:id/assets/:asset",
    run(async (req, res) => {
      const r = await load(req, pool, req.params.id);
      const a = (
        await pool.query(
          "SELECT * FROM selection_workspace_assets WHERE selection_id=$1 AND id=$2",
          [r.id, req.params.asset],
        )
      ).rows[0];
      if (!a || (r.selection_workspace.auxiliaryAssetIds || []).includes(a.id) || ((r.selection_workspace.researchAssetIds || []).includes(a.id) && !(r.selection_workspace.pool?.originalAssetIds || []).includes(a.id)))
        fail("图片不存在", 404);
      res
        .set("Cache-Control", "private,no-store")
        .type("image/webp")
        .send(
          await imageDerivative(
            a,
            req.query.size === "thumbnail" ? "thumbnail" : "preview",
          ),
        );
    }),
  );
  router.post(
    "/action",
    run(async (req, res) => {
      const { action, ids, owner, reason } = req.body,
        g = await grants(req);
      if (
        !Array.isArray(ids) ||
        !ids.length ||
        ids.length > 200 ||
        new Set(ids).size !== ids.length
      )
        fail("请选择1至200条不同记录");
      if (!["claim", "assign", "return", "abandon", "archive"].includes(action))
        fail("操作无效");
      if (action === "assign" && !g.assign) fail("没有分配权限", 403);
      if (action === "archive" && !g.manage) fail("没有归档权限", 403);
      if (action === "claim" && !person(req)) fail("请先关联会员档案");
      if (action === "abandon" && !String(reason || "").trim())
        fail("请填写简短放弃原因");
      if (
        action === "assign" &&
        !(await employees.eligible()).some(e=>e.id===owner)
      )
        fail("负责人尚未关联在职ERP员工或未获选品业务权限");
      const taskOptions=req.body.taskOptions;
      if(taskOptions!=null && (typeof taskOptions!=='object'||Array.isArray(taskOptions)||
        Object.keys(taskOptions).some(k=>!['note','priority','dueAt'].includes(k))||
        (taskOptions.note!=null&&(typeof taskOptions.note!=='string'||taskOptions.note.length>2000))||
        (taskOptions.priority!=null&&!['low','normal','high','urgent'].includes(taskOptions.priority))||
        (taskOptions.dueAt!=null&&!Number.isFinite(Date.parse(taskOptions.dueAt)))))fail('任务补充要求无效');
      const result = await tx(async (c) => {
        await c.query(
          "SELECT pg_advisory_xact_lock(hashtext('selection-number-flow'))",
        );
        const out = [];
        for (const id of [...ids].sort()) {
          // Assignment managers may access claimed rows without receiving their private data.
          const r = (
            await c.query(
              `SELECT *, (SELECT display_name FROM ${employeeTable} WHERE id=product_opportunities.created_by_person_id) AS selector_name, (SELECT display_name FROM ${employeeTable} WHERE id=product_opportunities.owner_person_id) AS owner_name FROM product_opportunities WHERE id=$1 AND selection_workspace IS NOT NULL FOR UPDATE`,
              [id],
            )
          ).rows[0];
          if (!r)
            fail("记录不存在", 404);
          if (r.selection_workspace.pool?.origin !== "public" && !g.manage && r.owner_person_id !== person(req)) fail("无权分配此记录",403);
          const ws = r.selection_workspace,
            p = ws.pool ||= {};
          if (
            r.archived_at ||
            ws.status === "submitted" ||
            (ws.data.item_code && action !== "assign")
          )
            fail("此状态不允许当前操作；正式货号保持不变", 409);
          if (action === "claim" && p.state !== "pending") {
            if (r.owner_person_id === person(req) && p.state === "claimed") {
              out.push(publicView(r));
              continue;
            }
            fail("该商品已经被认领", 409);
          }
          if (
            !["claim", "assign"].includes(action) &&
            !g.manage &&
            r.owner_person_id !== person(req)
          )
            fail("没有此记录操作权限", 403);
          const now = new Date().toISOString(),
            previousOwner = r.owner_person_id;
          if (action === "assign" && previousOwner === owner && p.state === "assigned" && (!taskOptions || Object.entries(taskOptions).every(([key,value])=>p.taskOptions?.[key]===value))) {
            out.push(publicView(r));
            continue;
          }
          if (action === "assign") {
            const expected = req.body.versions?.[id];
            if (!Number.isInteger(expected) || expected !== r.record_version)
              fail("商品负责人或资料已变化，请重新载入后分配", 409);
            if (previousOwner && previousOwner !== owner && req.body.confirmReassignment !== true)
              fail("已有负责人，请确认责任转交后重新分配", 409);
          }
          if (["claim", "assign"].includes(action))
            ws.data = applyDefaults(ws.data || {}, await snapshot());
          if (action === "claim") {
            r.owner_person_id = person(req);
            Object.assign(p, {
              state: "claimed",
              claimedBy: person(req),
              claimedAt: now,
            });
          }
          if (action === "assign") {
            r.owner_person_id = owner;
            Object.assign(p, {
              state: "assigned",
              assignedBy: actor(req),
              assignedAt: previousOwner===owner ? p.assignedAt || now : now,
              ...(taskOptions?{taskOptions:{...p.taskOptions,...taskOptions}}:{}),
            });
          }
          if (action === "return") {
            r.owner_person_id = null;
            p.state = "pending";
            p.origin = "public";
          }
          if (action === "abandon") {
            p.state = "abandoned";
            p.abandonReason = String(reason).slice(0, 2000);
          }
          if (action === "archive") p.state = "archived";
          // A pending number request cannot remain queued for a former owner.
          if (["assign", "return", "abandon", "archive"].includes(action)) {
            const active = (
              await c.query(
                "SELECT id FROM selection_erp_commands WHERE selection_id=$1 AND kind='formal_number' AND status='processing' FOR UPDATE",
                [id],
              )
            ).rowCount;
            if (active) fail("正式货号正在申请，请待申请完成后处理", 409);
            await c.query(
              "UPDATE selection_erp_commands SET status='failed',result='{\"message\":\"负责人变更，需重新确认\"}' WHERE selection_id=$1 AND kind='formal_number' AND status='queued'",
              [id],
            );
            if (ws.status === "number_pending") ws.status = "draft";
          }
          const updated = (
            await c.query(
              "UPDATE product_opportunities SET owner_person_id=$2,selection_workspace=$3,archived_at=CASE WHEN $4 THEN now() ELSE archived_at END,record_version=record_version+1,updated_at=now() WHERE id=$1 RETURNING *",
              [id, r.owner_person_id, JSON.stringify(ws), action === "archive"],
            )
          ).rows[0];
          await syncResearchTask(c, updated, actor(req));
          await event(c, req, updated, "pool-" + action, {
            previousOwner,
            owner: updated.owner_person_id,
            reason: reason || null,
            ...(action==='assign' && taskOptions?{taskOptions}:{}),
          });
          out.push(publicView(updated));
        }
        return { items: out };
      });
      res.json(result);
    }),
  );
  router.get(
    "/tasks",
    run(async (req, res) => {
      const exists = (
        await pool.query("SELECT to_regclass('public.work_items') AS t")
      ).rows[0].t;
      res.json({
        items: exists
          ? (
              await pool.query(
                `SELECT id,title,status,metadata,owner_person_id,(SELECT display_name FROM ${employeeTable} WHERE id=work_items.owner_person_id) AS owner_name FROM work_items WHERE owner_person_id=$1 AND work_type='selection_research' AND status NOT IN ('cancelled','archived') ORDER BY updated_at DESC`,
                [person(req)],
              )
            ).rows
          : [],
      });
    }),
  );
  router.get('/people',run(async(req,res)=> {
    const own=await employees.profile(person(req));
    res.json({...own, canEdit:false, people:own.employee ? [{id:own.employee.memberId,display_name:own.employee.name,erp:own.employee}] : []});
  }));
  router.post('/people/prefix',run(async()=>fail('正式人员资料请在ERP员工档案中维护',410)));
  return router;
}
