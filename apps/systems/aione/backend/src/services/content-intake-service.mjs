// Unified discovery service. PostgreSQL pool is explicitly injected; no production connection imports.
import {publishBusinessSync} from "./realtime-business-sync.js";
import { AsyncLocalStorage } from "node:async_hooks";
import {saveDiscovery,discoveryPurchase,discoveryCompleted,discoveryMetrics,reconcileDiscovery} from "./discovery-lifecycle.js";


import { newSessionToken, tokenDigest } from "../auth/password-credentials.js";
import { makeId } from "./event-service.js";
import {
  sourceIdentity,
  parseShareText,
  parseIntakeWorkbook,
  fingerprint,
} from "./selection-intake-contract.js";
import { identifyChannel } from "../../../preview/workspace-v11/channels.js";
const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
const stamp = () => new Date().toISOString();
export function safeSource(raw) {
  const u = new URL(raw);
  const host = u.hostname.toLowerCase();
  if (
    !["http:", "https:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    (u.port && !["80", "443"].includes(u.port))
  )
    fail("来源必须为普通HTTP/HTTPS公开网址");
  // No outbound requests, DNS lookup, redirect following or automatic remote images.
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".ts.net") ||
    !host.includes(".") ||
    /^[\d.]+$/.test(host) ||
    host.includes(":")
  )
    fail("不接受内部地址或IP来源");
  const s = sourceIdentity(raw);
  const channel = identifyChannel(raw);
  const patterns = {
    taobao: () => u.searchParams.get("id"),
    tmall: () => u.searchParams.get("id"),
    pdd: () => u.searchParams.get("goods_id"),
    youtube: () =>
      u.searchParams.get("v") ||
      u.pathname.match(/\/(?:shorts\/)?([\w-]{11})\/?$/)?.[1],
    x: () => u.pathname.match(/\/status\/(\d+)/)?.[1],
    xiaohongshu: () =>
      u.pathname.match(/\/(?:explore|discovery\/item)\/([a-z0-9]+)/i)?.[1],
    douyin: () => u.pathname.match(/\/video\/(\d+)/)?.[1],
    mercari: () => u.pathname.match(/\/item\/([^/]+)/)?.[1],
    "amazon-jp": () =>
      u.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i)?.[1],
    rakuten: () =>
      u.hostname === "item.rakuten.co.jp"
        ? u.pathname.replace(/\/$/, "")
        : null,
    "yahoo-jp": () =>
      u.hostname === "store.shopping.yahoo.co.jp" ? u.pathname : null,
    qoo10: () => u.searchParams.get("goodscode"),
    temu: () => u.pathname.match(/-g-(\d+)/)?.[1],
    shein: () => u.pathname.match(/-p-(\d+)/)?.[1],
  };
  const id = patterns[channel]?.();
  if (id && /^[\w./-]{1,160}$/.test(id)) s.key = channel + ":" + id;
  return { ...s, rawUrl: raw, channelId: channel, normalizedUrl: s.url };
}
export function createIntakeStore(pool) {
  const scope = new AsyncLocalStorage();
  const client = () => scope.getStore() || pool;
  const q = async (sql, ...v) => (await client().query(sql, v)).rows;
  const run = async (sql, ...v) => client().query(sql, v);
  const get = async (id) => {
    const r = (
      await q("SELECT body FROM discovery_records WHERE id=$1", id)
    )[0];
    if (!r) fail("记录不存在", 404);
    return JSON.parse(r.body);
  };
  const put = r => saveDiscovery(client(),r);
  const event = async (actor, id, type, payload = {}) =>
    await run(
      "INSERT INTO discovery_events VALUES($1,$2,$3,$4,$5,$6)",
      makeId("evt"),
      id,
      actor.personId,
      type,
      stamp(),
      JSON.stringify(payload),
    );
  const visible = (a, r) =>
    a.role === "manager" || a.role === "employee" ||
    r.discoverer === a.personId;
  const access = (a, r) => {
    if (!visible(a, r)) fail("无权访问该记录", 403);
  };
  async function transaction(fn) {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      // One transaction covers source identity, claim and canonical selection handoff.
      await c.query(
        "SELECT pg_advisory_xact_lock(hashtext('discovery-write'))",
      );
      const r = await scope.run(c, fn);
      await c.query("COMMIT");
      return r;
    } catch (e) {
      await c.query("ROLLBACK");
      if (e.statusCode) e.status = e.statusCode;
      if(e.code==='P0001'&&e.message.includes('编号已达999'))e.status=409;
      throw e;
    } finally {
      c.release();
    }
  }
  async function once(a, key, body, fn) {
    if (typeof key !== "string" || !/^[-\w:]{8,150}$/.test(key))
      fail("缺少有效幂等键");
    return await transaction(async () => {
      if(a.revalidate)await a.revalidate(client());
      const credential = (
        await q(
          "SELECT revoked,expires_at FROM discovery_credentials WHERE hash=$1",
          a.credential,
        )
      )[0];
      if (!credential || credential.revoked || credential.expires_at < stamp())
        fail("凭证已失效", 401);
      const digest = fingerprint(JSON.stringify(body)),
        old = (
          await q(
            "SELECT * FROM discovery_requests WHERE actor=$1 AND key=$2",
            a.personId,
            key,
          )
        )[0];
      if (old) {
        if (old.digest !== digest) fail("同一请求编号不能更改内容", 409);
        return JSON.parse(old.response);
      }
      const result = await fn();
      await run(
        "INSERT INTO discovery_requests VALUES($1,$2,$3,$4)",
        a.personId,
        key,
        digest,
        JSON.stringify(result),
      );
      return result;
    });
  }
  async function issue({
    personId,
    displayName,
    role = "external",
    purpose = "web",
    days = 7,
    parent = null,
  }) {
    if (
      !personId ||
      !displayName ||
      !["manager", "employee", "external"].includes(role) ||
      !["web", "share", "session"].includes(purpose)
    )
      fail("无效测试身份");
    const token = newSessionToken();
    await run(
      "INSERT INTO discovery_credentials VALUES($1,$2,$3,$4,$5,$6,0,$7)",
      tokenDigest(token),
      personId,
      displayName,
      role,
      purpose,
      new Date(Date.now() + days * 86400000).toISOString(),
      parent,
    );
    return token;
  }
  async function authenticate(token) {
    if (typeof token !== "string" || token.length > 256) fail("请先登录", 401);
    if(token.startsWith('dv_') && token.length===46)fail('设备凭证必须通过统一授权服务校验',401);
    const c = (
      await q(
        "SELECT * FROM discovery_credentials WHERE hash=$1",
        tokenDigest(token),
      )
    )[0];
    if (!c || c.revoked || c.expires_at < stamp())
      fail("凭证已失效，请重新授权", 401);
    let parent = c.parent;
    for (let depth = 0; parent && depth < 8; depth++) {
      const p = (
        await q(
          "SELECT revoked,expires_at,parent FROM discovery_credentials WHERE hash=$1",
          parent,
        )
      )[0];
      if (!p || p.revoked || p.expires_at < stamp())
        fail("上级凭证已撤销", 401);
      parent = p.parent;
    }
    if (parent) fail("凭证链无效", 401);
    return {
      personId: c.person_id,
      name: c.display_name,
      role: c.role,
      purpose: c.purpose,
      credential: c.hash,
      rootCredential: c.parent || c.hash,
    };
  }
  async function intake(a, body, key) {
    if (
      body.discoverer &&
      body.discoverer !== a.personId &&
      (a.role !== "manager" || a.purpose === "share")
    )
      fail("无权代他人提交", 403);
    if (
      body.discoverer &&
      body.discoverer !== a.personId &&
      body.discoverer !== "unknown" &&
      !(
        await q(
          "SELECT 1 FROM discovery_credentials WHERE person_id=$1",
          body.discoverer,
        )
      ).length
    )
      fail("发现人不在授权测试人员中");
    if(body.observation && (JSON.stringify(body.observation).length>48000 || !body.url || safeSource(body.observation.url).key!==safeSource(body.url).key))fail("浏览器资料与来源不一致或过大");
    // Discovery is link/text-only. Legacy share attachments are ignored, never stored.
    let rows;
    if (body.workbook) {
      const bytes = Buffer.from(body.workbook.base64 || "", "base64");
      if (bytes.length > 4 * 1024 * 1024) fail("表格上限4MB");
      const parsed = await parseIntakeWorkbook(
        bytes,
        String(body.workbook.name || ""),
      );
      rows = parsed.rows.map((r) => ({
        ...r,
        rawUrl: r.source?.url,
        rawShare: r.rawShare || "",
      }));
    } else if (body.url) {
      rows = [
        { rawUrl: String(body.url), rawShare: String(body.text || body.url) },
      ];
    } else {
      rows = parseShareText(String(body.text || "")).map((r) => ({
        ...r,
        rawUrl:
          r.rawShare
            ?.match(/https?:\/\/[^\s<>"「」【】]+/i)?.[0]
            ?.replace(/[，。；！、）)\]}]+$/g, "") || r.source?.url,
      }));
    }
    if (!rows.length) fail("请分享商品链接或文字，商品发现不接收图片");
    if(rows.length>200)fail("一次最多200条");
    for (const row of rows) {
      try {

        if (row.rawUrl) row.source = safeSource(row.rawUrl);
      } catch (e) {
        row.error = e.message;
      }
    }
    return await once(a, key, body, async () => {
      const results = [];
      for (const row of rows) {
        if (row.error) {
          results.push({ error: row.error, line: row.line });
          continue;
        }
        const files = [],
          identity = row.source?.key;
        let rid = identity
          ? (
              await q(
                "SELECT record_id FROM discovery_source_keys WHERE key=$1",
                identity,
              )
            )[0]?.record_id ||
            (
              await q(
                "SELECT record_id FROM discovery_selection_links WHERE purchase_key=$1",
                identity,
              )
            )[0]?.record_id
          : null;
        if (!rid && !identity && !files.length) {
          const textKey = "text:" + fingerprint(row.rawShare);
          rid = (
            await q(
              "SELECT record_id FROM discovery_source_keys WHERE key=$1",
              textKey,
            )
          )[0]?.record_id;
        }
        if (body.recordId) {
          const target = await get(body.recordId);
          access(a, target);
          if(target.owner!==a.personId||discoveryCompleted(target))fail("仅认领人可补充待处理记录",403);
          if (target.mergedInto) fail("请补充至合并后的记录", 409);
          if (rid && rid !== target.id)
            fail("来源已属于其他记录，请管理者确认合并", 409);
          rid = target.id;
        }
        if (rid && (await get(rid)).mergedInto)
          rid = (await get(rid)).mergedInto;
        if (rid && (await get(rid)).deletedAt) fail("该商品发现已删除，请撤销删除后再补充，未创建重复记录", 409);
        const duplicate = Boolean(rid),
          r = rid
            ? await get(rid)
            : {
                id: makeId("discovery"),
                title:
                  row.title && !/^https?:/.test(row.title) ? row.title : "",
                discoverer: body.discoverer || a.personId,
                discovererName:
                  body.discoverer && body.discoverer !== a.personId
                    ? body.discoverer
                    : a.name,
                submittedBy: a.personId,
                createdAt: stamp(),
                state: "pending",
                owner: null,
                candidates: [],
                sources: [],
                confirmed: null,
              };
        // Duplicate contributions do not grant visibility or change the original discoverer.
        if (row.source && !r.sources.some((s) => s.key === identity))
          r.sources.push(row.source);
        await put(r);
        if (identity)
          await run(
            "INSERT INTO discovery_source_keys VALUES($1,$2) ON CONFLICT DO NOTHING",
            identity,
            r.id,
          );
        if (!identity && !files.length)
          await run(
            "INSERT INTO discovery_source_keys VALUES($1,$2) ON CONFLICT DO NOTHING",
            "text:" + fingerprint(row.rawShare),
            r.id,
          );
        const submission = makeId("submission");
        await run(
          "INSERT INTO discovery_submissions VALUES($1,$2,$3,$4,$5)",
          submission,
          r.id,
          a.personId,
          stamp(),
          JSON.stringify({
            rawText: body.text || row.rawShare,
            rawUrl: row.rawUrl || "",
            fileIds: files.map((f) => f.id),
            importName: body.workbook?.name || null,
            sourceFacts: row.sourceFacts || null,
            observation: null,
            discoverer: body.discoverer || a.personId,
          }),
        );
        await event(a, r.id, "source.submitted", { submission, duplicate });
        results.push({
          id: visible(a, r) ? r.id : null,
          submission,
          duplicate,
          saved: true,
        });
      }
      return {
        ok: results.some((r) => r.saved),
        saved: results.filter((r) => r.saved).length,
        results,
      };
    });
  }
  async function selectionProjection(_a,r){ return r; }
  const publicProgress = r => ({id:r.id,discoveryNo:r.discoveryNo,title:r.title,sources:r.sources,discoverer:r.discoverer,discovererName:r.discovererName,createdAt:r.createdAt,state:r.libraryCompletion?"completed":"pending",libraryCompletion:r.libraryCompletion?{at:r.libraryCompletion.at}:null,files:r.files||[]});
  async function detail(a, id) {
    if (a.purpose === "share") fail("分享凭证不能读取业务数据", 403);
    const r = await selectionProjection(a,await get(id));
    access(a, r);
    if(a.role === "external") return publicProgress(r);
    const related = [
      id,
      ...(
        await q(
          "SELECT source FROM discovery_merges WHERE target=$1 AND undone=0",
          id,
        )
      ).map((x) => x.source),
    ];
    const marks = related.map((_, i) => "$" + (i + 1)).join(",");
    const sources = [];
    for (const rid of related) sources.push(...(await get(rid)).sources);
    return {
      ...r,
      sources,
      files: (
        await q(
          `SELECT DISTINCT file_id FROM discovery_record_files WHERE record_id IN (${marks})`,
          ...related,
        )
      ).map((f) => f.file_id),
      submissions: (
        await q(
          `SELECT id,actor,created_at,body FROM discovery_submissions WHERE record_id IN (${marks}) ORDER BY created_at`,
          ...related,
        )
      ).map((x) => ({ ...x, body: JSON.parse(x.body) })),
      events: (
        await q(
          `SELECT * FROM discovery_events WHERE object_id IN (${marks}) ORDER BY created_at,id`,
          ...related,
        )
      ).map((x) => ({ ...x, payload: JSON.parse(x.payload) })),
      durations: discoveryMetrics(r),
    };
  }
  async function deleted(a) {
    if (a.purpose === "share") fail("分享凭证不能读取列表", 403);
    return (await q("SELECT body FROM discovery_records")).map(x=>JSON.parse(x.body))
      .filter(r=>r.deletedAt && !r.mergedInto && visible(a,r) && (a.role==="manager" || (a.role==="employee" && (r.owner===a.personId || (!r.owner && r.discoverer===a.personId)))))
      .sort((a,b)=>b.deletedAt.localeCompare(a.deletedAt))
      .map(r=>({id:r.id,discoveryNo:r.discoveryNo,title:r.title || "商品机会",deletedAt:r.deletedAt,deletedBy:r.deletedBy,canRestore:r.deletedBy===a.personId}));
  }
  async function list(a) {
    if (a.purpose === "share") fail("分享凭证不能读取列表", 403);
    const rows = (await q("SELECT body FROM discovery_records"))
      .map((x) => JSON.parse(x.body))
      .filter((r) => !r.mergedInto && !r.deletedAt);
    const out = [];
    for (const raw of rows) {
      const r=await selectionProjection(a,raw);if(!visible(a,r))continue;
      out.push({
        ...r,durations:discoveryMetrics(r),
        files: (
          await q(
            "SELECT file_id FROM discovery_record_files WHERE record_id=$1",
            r.id,
          )
        ).map((f) => f.file_id),
      });
    }
    return a.role === "external" ? out.map(publicProgress) : out;
  }

  async function command(a, id, body, key) {
    if (a.purpose === "share") fail("分享凭证不能处理商品", 403);
    if (a.role === "external") fail("外部人员仅可添加机会及查看自己的进度", 403);
    return await once(a, key, { ...body, id }, async () => {
      const r = await get(id);
      access(a, r);
      if (r.mergedInto) fail("请操作合并后的记录", 409);
      const manager = a.role === "manager";
      const own = r.owner === a.personId;
      const action = body.action;
      const at = stamp();
      if (r.deletedAt && !["restore", "delete"].includes(action)) fail("该商品发现已删除", 409);
      if (["complete-library","pool","confirm","transfer","correct","not-found","reopen"].includes(action)) fail("请认领并关联1688链接，资料入池后由系统确认完成",409);
      if (r.owner && !own && !["restore"].includes(action)) fail("当前记录由其他人员处理",403);
      if (r.archivedAt && !["unarchive","archive"].includes(action)) fail("请先取消归档",409);
      if (discoveryCompleted(r) && !["restore","archive","unarchive"].includes(action)) fail("记录已进入选品池",409);
      if (action === 'archive' || action === 'unarchive') {
        if (!own) fail('仅认领人可管理该记录的归档状态',403);
        if (action === 'archive') {r.archivedAt ||= at;r.archivedBy ||= a.personId;}
        else {if (!r.archivedAt) fail('该记录尚未归档',409);delete r.archivedAt;delete r.archivedBy;r.unarchivedAt=at;}
      } else if (action === "delete" || action === "restore") {
        if (action === 'delete') {
          if(r.selectionId || (await q('SELECT 1 FROM discovery_selection_links WHERE record_id=$1',r.id)).length)fail('已入选品池的商品发现不能删除',409);
          if(!own)fail('请先认领，再删除本人处理的记录',403);
          r.deletedAt ||= at;r.deletedBy ||= a.personId;
          const session=r.workSessions?.at(-1);if(session&&!session.endAt){session.endAt=at;session.result='deleted';}
        } else {
          if(!r.deletedAt||r.deletedBy!==a.personId)fail('仅删除人可撤销本次删除',403);
          r.restoredAt=at;delete r.deletedAt;delete r.deletedBy;
          r.owner=null;r.ownerName=null;r.claimedAt=null;r.state='pending';
        }
      } else if (action === 'claim') {
        if(r.owner)fail('已被认领，请刷新',409);
        r.owner=a.personId;r.ownerName=a.name;r.claimedAt=at;
        const source=discoveryPurchase(r);if(source&&!r.purchaseSource){r.purchaseSource={...source,mode:'original'};r.sourceReadyAt=r.createdAt;}
        r.state=source?'awaiting-materials':'searching';
        (r.workSessions ||= []).push({personId:a.personId,name:a.name,startAt:at,phase:source?'awaiting-materials':'sourcing'});
      } else if (action === 'unclaim') {
        if(!own)fail('仅认领人可取消认领',403);
        const session=r.workSessions?.at(-1);if(session&&!session.endAt){session.endAt=at;session.result='released';}
        r.owner=null;r.ownerName=null;r.claimedAt=null;r.state='pending';
      } else if (action === "candidate") {
        if(!own)fail('请先认领',403);
        if(r.selectionId)fail('已入池，不能更改关联',409);
        let source;try{if(typeof body.url!=='string'||body.url.length>4000)throw Error();source=safeSource(body.url);}catch{fail('请粘贴有效的1688商品链接');}
        if(source.platform!=='1688'||!source.platformId)fail('请粘贴包含商品ID的1688商品链接');
        if(r.sources[0]?.channelId==='1688')fail('1688来源自动继承原始链接，无需重复粘贴');
        if(r.purchaseSource?.key===source.key)return {ok:true,id:r.id,state:r.state};
        r.purchaseSource={...source,mode:'matched'};r.sourcedAt=at;r.sourceReadyAt=at;r.finderId=a.personId;r.finderName=a.name;r.state='awaiting-materials';
        r.candidates.push({...source,by:a.personId,name:a.name,at,mode:'manual'});
        const session=r.workSessions?.at(-1);if(session&&!session.sourcedAt)session.sourcedAt=at;
      } else if (action === "merge") {
        if (!manager) fail("需要管理权限", 403);
        const target = await get(body.target);
        if (
          target.id === r.id ||
          target.mergedInto ||
          target.deletedAt ||
          r.selectionId ||
          target.selectionId ||
          r.owner ||
          target.owner ||
          (
            await q(
              "SELECT 1 FROM discovery_merges WHERE target=$1 AND undone=0",
              r.id,
            )
          ).length
        )
          fail("只允许未认领、未入池记录合并；复杂归属需先核查", 409);
        r.mergedInto = target.id;
        const mid = makeId("merge");
        await run(
          "INSERT INTO discovery_merges VALUES($1,$2,$3,0)",
          mid,
          r.id,
          target.id,
        );
        await event(a, target.id, "source.merge", {
          mergeId: mid,
          source: r.id,
          reason: body.reason || "",
        });
      } else if (action === "undo-merge") {
        if (!manager) fail("需要管理权限", 403);
        const m = (
          await q(
            "SELECT * FROM discovery_merges WHERE target=$1 AND undone=0",
            id,
          )
        ).find((x) => x.id === body.mergeId);
        if (!m) fail("合并记录不存在");
        const source = await get(m.source);
        delete source.mergedInto;
        await put(source);
        await run("UPDATE discovery_merges SET undone=1 WHERE id=$1", m.id);
      } else fail("不支持的操作");
      await put(r);
      if(["claim","candidate","unarchive"].includes(action)){await reconcileDiscovery(client(),r);Object.assign(r,await get(id));}
      await event(a, id, "discovery." + action, {
        ...body,
        fromOwner: own ? a.personId : null,
        at, actorName:a.name, discoveryNo:r.discoveryNo, metrics:discoveryMetrics(r),
      });
      if (["claim","unclaim"].includes(action)) await publishBusinessSync(client(),{topic:"discovery.claim",id,action,at});
      return {
        ok: true,
        id,
        state: r.state,
        selectionId: r.selectionId || null,
      };
    });
  }
  async function file(a, id) {
    if (a.purpose === "share") fail("分享凭证不能读取图片", 403);
    let allowed = false;
    for (const x of await q(
      "SELECT record_id FROM discovery_record_files WHERE file_id=$1",
      id,
    )) {
      const r = await get(x.record_id);
      if (
        visible(a, r) ||
        (r.mergedInto && visible(a, await get(r.mergedInto)))
      )
        allowed = true;
    }
    if (!allowed) fail("无权读取图片", 403);
    const f = (await q("SELECT * FROM discovery_files WHERE id=$1", id))[0];
    if (!f) fail("图片不存在", 404);
    return f;
  }
  async function revoke(a, hash) {
    const c = (
      await q("SELECT * FROM discovery_credentials WHERE hash=$1", hash)
    )[0];
    if (!c || c.person_id !== a.personId) fail("无权撤销", 403);
    await run(
      "UPDATE discovery_credentials SET revoked=1 WHERE hash=$1 OR parent=$2",
      hash,
      hash,
    );
    await event(a, a.personId, "credential.revoked", { hash });
  }
  return {
    intake,
    list,
    deleted,
    detail,
    command,
    file,
    issue,
    authenticate,
    revoke,
    close: () => pool.end(),
    credentialList: async (a) =>
      await q(
        "SELECT hash,purpose,expires_at,revoked FROM discovery_credentials WHERE person_id=$1",
        a.personId,
      ),
    pool,
  };
}
