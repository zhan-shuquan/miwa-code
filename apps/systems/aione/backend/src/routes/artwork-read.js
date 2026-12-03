import { randomUUID } from "node:crypto";
import {
  AUTH_MAX_AGE_MS,
  CHUNK_BYTES,
  MAX_IMAGE_BYTES,
  hash,
  reject,
  validateSnapshot,
  readState,
  authorize,
  cacheKey,
  publicProduct,
} from "../services/artwork-read-contract.js";
const formats = new Set(["image/jpeg", "image/png", "image/webp"]);
const uuid = (v) => /^[a-f0-9-]{36}$/.test(v || "");
const wrap = (fn) => async (req, res, next) => {
  try {
    res.set("Cache-Control", "private, no-store");
    await fn(req, res);
  } catch (e) {
    next(e);
  }
};

export function mountArtworkConnector(router, { pool, tx, integration }) {
  const cleanup = async (c) => {
    await c.query("DELETE FROM artwork_read_transport WHERE expires_at<=now()");
  };
  router.post(
    "/connector/artwork/snapshot",
    integration,
    wrap(async (req, res) => {
      const s = validateSnapshot(req.body);
      await tx(async (c) => {
        const old = (
          await c.query(
            "SELECT snapshot FROM artwork_read_state WHERE id=true FOR UPDATE",
          )
        ).rows[0]?.snapshot;
        if (old && Date.parse(old.capturedAt) >= Date.parse(s.capturedAt))
          reject("拒绝旧图库快照", 409);
        await c.query(
          "UPDATE artwork_read_state SET snapshot=$1,received_at=now(),heartbeat_at=now(),connection_state='online' WHERE id=true",
          [s],
        );
        await cleanup(c);
      });
      res.json({ ok: true });
    }),
  );
  router.post(
    "/connector/artwork/heartbeat",
    integration,
    wrap(async (req, res) => {
      if (!["online", "erp_unavailable"].includes(req.body.state))
        reject("连接状态无效");
      await pool.query(
        "UPDATE artwork_read_state SET heartbeat_at=now(),connection_state=$1 WHERE id=true",
        [req.body.state],
      );
      res.json({ ok: true });
    }),
  );
  router.post(
    "/connector/artwork/claim",
    integration,
    wrap(async (req, res) => {
      const jobs = await tx(async (c) => {
        await cleanup(c);
        const selected = (
          await c.query(
            "SELECT * FROM artwork_read_transport WHERE status='queued' OR (status='reading' AND lease_until<now()) ORDER BY CASE variant WHEN 'original' THEN 0 WHEN 'preview' THEN 1 ELSE 2 END,created_at LIMIT 2 FOR UPDATE SKIP LOCKED",
          )
        ).rows;
        for (const j of selected) {
          j.lease_token = randomUUID();
          await c.query(
            "UPDATE artwork_read_transport SET status='reading',lease_token=$2,lease_until=now()+interval '90 seconds',bytes=NULL WHERE id=$1",
            [j.id, j.lease_token],
          );
        }
        return selected.map((j) => ({
          id: j.id,
          leaseToken: j.lease_token,
          itemCode: j.item_code,
          assetId: j.asset_id,
          sha256: j.source_hash,
          variant: j.variant,
          memberId: j.requested_by,
        }));
      });
      res.json({ jobs });
    }),
  );
  router.post(
    "/connector/artwork/results/:id",
    integration,
    wrap(async (req, res) => {
      if (!uuid(req.params.id) || !uuid(req.body.leaseToken))
        reject("读取回执无效");
      await tx(async (c) => {
        await c.query(
          "SELECT pg_advisory_xact_lock(hashtext('artwork-cache-budget'))",
        );
        const j = (
          await c.query(
            "SELECT * FROM artwork_read_transport WHERE id=$1 AND lease_token=$2 AND status='reading' AND lease_until>now() AND expires_at>now() FOR UPDATE",
            [req.params.id, req.body.leaseToken],
          )
        ).rows[0];
        if (!j) reject("读取任务已过期", 409);
        if (req.body.error) {
          await c.query(
            "UPDATE artwork_read_transport SET status='failed',bytes=NULL,error_code='image_unavailable',expires_at=now()+interval '15 seconds' WHERE id=$1",
            [j.id],
          );
          return;
        }
        const { base64, offset, contentType, contentHash, final } = req.body;
        if (
          typeof base64 !== "string" ||
          base64.length > Math.ceil(CHUNK_BYTES / 3) * 4 ||
          !Number.isInteger(offset) ||
          offset < 0 ||
          !formats.has(contentType) ||
          !/^[a-f0-9]{64}$/.test(contentHash) ||
          typeof final !== "boolean"
        )
          reject("图片分片无效");
        const part = Buffer.from(base64, "base64"),
          prior = j.bytes || Buffer.alloc(0);
        if (
          part.toString("base64") !== base64 ||
          !part.length ||
          offset + part.length > MAX_IMAGE_BYTES
        )
          reject("图片大小或编码无效");
        if (offset < prior.length) {
          if (!prior.subarray(offset, offset + part.length).equals(part))
            reject("重复分片冲突", 409);
          return;
        }
        if (offset !== prior.length) reject("图片分片顺序无效", 409);
        if (
          prior.length &&
          (j.content_type !== contentType || j.content_hash !== contentHash)
        )
          reject("图片分片版本不一致", 409);
        const used = Number(
          (
            await c.query(
              "SELECT COALESCE(sum(octet_length(bytes)),0) n FROM artwork_read_transport WHERE expires_at>now()",
            )
          ).rows[0].n,
        );
        if (used + part.length > 64 * 1024 * 1024)
          reject("图片缓存繁忙，请稍后重试", 503);
        const bytes = Buffer.concat([prior, part]);
        if (
          final &&
          (hash(bytes) !== contentHash ||
            (j.variant === "original" && contentHash !== j.source_hash))
        )
          reject("图片完整性校验失败");
        await c.query(
          "UPDATE artwork_read_transport SET bytes=$2,content_type=$3,content_hash=$4,status=$5,lease_until=now()+interval '90 seconds' WHERE id=$1",
          [j.id, bytes, contentType, contentHash, final ? "ready" : "reading"],
        );
      });
      res.json({ ok: true });
    }),
  );
}

export function createArtworkAccess({
  pool,
  person,
  config,
  production = false,
}) {
  const state = async (req) => {
    const s = (
      await pool.query("SELECT * FROM artwork_read_state WHERE id=true")
    ).rows[0];
    if (s?.snapshot) {
      s.snapshot = {
        ...s.snapshot,
        products: s.snapshot.products.filter(
          (p) => req.artworkManage || p.ownerMemberId === person(req),
        ),
      };
      if (production) {
        const scans = (
          await pool.query(
            "SELECT subject_id,scan FROM image_production_state WHERE scan IS NOT NULL",
          )
        ).rows;
        s.snapshot.products = s.snapshot.products.map((p) => {
          const scan = scans.find((r) => r.subject_id === p.itemCode)?.scan;
          return scan ? { ...p, assets: scan.assets } : p;
        });
      }
    }
    return s;
  };
  async function identity(req, { image = false } = {}) {
    const member = person(req);
    if (!member) reject("请登录有效员工账号", 401);
    // Also inspect current employee projection on every cache hit, never trust request-supplied roles.
    const directory = await config("erp-employees"),
      e = directory?.employees?.find((e) => e.memberId === member);
    if (!e || e.status !== "Active" || e.loginEnabled === false)
      reject("员工不可访问", 403);
    req.artworkManage = e.businessPermissions?.manage === true;
    const personnelAge = Date.now() - Date.parse(directory.receivedAt);
    req.artworkPersonnelStale =
      !Number.isFinite(personnelAge) ||
      personnelAge < -30000 ||
      personnelAge > AUTH_MAX_AGE_MS;
    if (
      image &&
      (!Number.isFinite(personnelAge) ||
        personnelAge < -30000 ||
        personnelAge > AUTH_MAX_AGE_MS)
    )
      reject("员工权限暂不可核验", 503);
    return member;
  }
  return { identity, state };
}

export function mountArtworkReader(
  router,
  { pool, tx, person, config, production = false },
) {
  const { identity, state } = createArtworkAccess({
    pool,
    person,
    config,
    production,
  });
  router.get(
    "/artwork/products",
    wrap(async (req, res) => {
      const member = await identity(req),
        s = await state(req);
      const q = String(req.query.q || "")
        .trim()
        .toLowerCase()
        .slice(0, 100);
      const page = Number(req.query.page || 0);
      if (!Number.isInteger(page) || page < 0) reject("页码无效");
      const products = (s?.snapshot?.products || []).filter(
        (p) =>
          p.allowedMembers.includes(member) &&
          (!q ||
            p.itemCode.toLowerCase().includes(q) ||
            p.name.toLowerCase().includes(q)),
      );
      res.json({
        sync: readState(s),
        total: products.length,
        page,
        items: products.slice(page * 24, page * 24 + 24).map((p) => ({
          ...publicProduct(p),
          count: p.assets.length,
          assets: p.assets.slice(0, 1),
        })),
      });
    }),
  );
  router.get(
    "/artwork/products/:code",
    wrap(async (req, res) => {
      const member = await identity(req),
        s = await state(req);
      res.json({
        sync: readState(s),
        product: publicProduct(authorize(s, member, req.params.code)),
      });
    }),
  );
  router.get(
    "/artwork/products/:code/images/:asset",
    wrap(async (req, res) => {
      const member = await identity(req, { image: true }),
        s = await state(req),
        p = authorize(s, member, req.params.code, { image: true });
      const asset = p.assets.find((a) => a.id === req.params.asset);
      if (!asset) reject("记录不存在或无权访问", 404);
      const variant = req.query.variant || "thumbnail";
      if (!["thumbnail", "preview", "original"].includes(variant))
        reject("图片尺寸无效");
      const key = cacheKey(p.itemCode, asset, variant);
      const job = await tx(async (c) => {
        await c.query(
          "SELECT pg_advisory_xact_lock(hashtext('artwork-read-queue'))",
        );
        await c.query(
          "DELETE FROM artwork_read_transport WHERE expires_at<=now()",
        );
        let j = (
          await c.query(
            "SELECT * FROM artwork_read_transport WHERE cache_key=$1",
            [key],
          )
        ).rows[0];
        if (!j) {
          const count = Number(
            (await c.query("SELECT count(*) n FROM artwork_read_transport"))
              .rows[0].n,
          );
          if (count >= 128) reject("图片读取繁忙，请稍后重试", 503);
          j = (
            await c.query(
              "INSERT INTO artwork_read_transport(id,cache_key,item_code,asset_id,source_hash,requested_by,variant,status) VALUES($1,$2,$3,$4,$5,$6,$7,'queued') RETURNING *",
              [
                randomUUID(),
                key,
                p.itemCode,
                asset.id,
                asset.sha256,
                member,
                variant,
              ],
            )
          ).rows[0];
        }
        return j;
      });
      if (job.status === "failed")
        return res.status(503).json({ error: "图片暂不可用，请稍后重试" });
      if (job.status !== "ready")
        return res.status(202).json({ pending: true, retryAfterMs: 1500 });
      // Repeat authorization after awaiting transport/database work.
      await identity(req, { image: true });
      const latest = authorize(await state(req), member, p.itemCode, {
        image: true,
      });
      if (
        !latest.assets.some(
          (a) => a.id === asset.id && a.sha256 === asset.sha256,
        )
      )
        reject("图片版本已变化，请刷新图库", 409);
      if (req.query.part !== undefined) {
        const part = Number(req.query.part);
        if (
          !Number.isInteger(part) ||
          part < 0 ||
          part * CHUNK_BYTES >= job.bytes.length
        )
          reject("图片分片不存在", 404);
        return res.json({
          base64: job.bytes
            .subarray(part * CHUNK_BYTES, (part + 1) * CHUNK_BYTES)
            .toString("base64"),
        });
      }
      res.json({
        size: job.bytes.length,
        sha256: job.content_hash,
        contentType: job.content_type,
        chunkBytes: CHUNK_BYTES,
        sourceSha256: asset.sha256,
      });
    }),
  );
  router.all(/^\/artwork(?:\/.*)?$/, (_req, res) =>
    res.status(405).json({ error: "自动美工第一阶段仅提供只读展示" }),
  );
}
