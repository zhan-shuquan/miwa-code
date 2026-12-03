// Isolated loopback Preview. Same production reader/connector modules, no business writer routes.
import express from "express";
import pg from "pg";
import { randomUUID, randomBytes, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  mountArtworkConnector,
  mountArtworkReader,
} from "../src/routes/artwork-read.js";
import {
  mountImageProduction,
  mountImageProductionConnector,
} from "../src/routes/image-production.js";
import { createArtworkReadCycle } from "./artwork-read-connector.mjs";
import { assertContainerTarget } from "./erp-connector-target.mjs";
const here = dirname(fileURLToPath(import.meta.url)),
  root = resolve(here, "../../../../.."),
  appRoot = resolve(here, "../..");
if (process.env.NODE_ENV === "production")
  throw Error("Preview prohibited in production");
const port = 8893,
  origin = `http://127.0.0.1:${port}`;
// Never inherit DATABASE_URL. Separate schema in the pre-existing isolated test instance.
const pool = new pg.Pool({
  connectionString:
    "postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_selection",
  options: "-c search_path=image_production_preview,public",
});
await pool.query("CREATE SCHEMA IF NOT EXISTS image_production_preview");
await pool.query(
  await readFile(
    resolve(root, "data-code/migrations/0207_artwork_read_cache.sql"),
    "utf8",
  ),
);
await pool.query(
  await readFile(
    resolve(root, "data-code/migrations/0208_image_production.sql"),
    "utf8",
  ),
);
await pool.query(
  "CREATE TABLE IF NOT EXISTS product_opportunities(id uuid PRIMARY KEY,selection_no text,title text,owner_person_id text,selection_workspace jsonb,archived_at timestamptz)",
);
await pool.query(
  "CREATE TABLE IF NOT EXISTS image_production_preview.personnel_snapshot(id boolean PRIMARY KEY CHECK(id),value jsonb NOT NULL)",
);
const token = randomBytes(32).toString("hex"),
  app = express(),
  sessions = new Map();
app.disable("x-powered-by");
app.use(express.json({ limit: "512kb" }));
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    req.headers.host !== `127.0.0.1:${port}` &&
    req.headers.host !== `localhost:${port}`
  )
    return res.sendStatus(403);
  next();
});
const tx = async (fn) => {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const v = await fn(c);
    await c.query("COMMIT");
    return v;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
};
const config = async () =>
  (
    await pool.query(
      "SELECT value FROM image_production_preview.personnel_snapshot WHERE id=true",
    )
  ).rows[0]?.value;
app.get("/preview", async (_req, res) =>
  res
    .type("html")
    .send(
      `<!doctype html><html lang="zh"><meta charset="utf-8"><title>AIONE 图片制作 V2隔离Preview</title><body><h1>图片制作 V2 · 只读隔离Preview</h1><p>真实ERP图库，仅ERP只读；确认写入隔离数据库；本地验收身份，不是正式员工登录。正式环境未变更。</p><button data-member="86000">管理员86000验收</button><button data-member="86001">负责人86001验收</button><button data-member="86006">普通员工86006权限检查</button><script>document.onclick=async e=>{if(e.target.dataset.member){const r=await fetch('/__preview/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({member:e.target.dataset.member})});if(r.ok)location.href='/#/product-home?view=artwork';else alert('ERP人员快照尚未准备就绪或该身份未启用');}}</script></body></html>`,
    ),
);
app.post("/__preview/login", async (req, res) => {
  if (req.headers.origin !== origin) return res.sendStatus(403);
  const e = (await config())?.employees.find(
    (e) => e.memberId === req.body.member,
  );
  if (!e || !["86000", "86001", "86006"].includes(e.memberId))
    return res.sendStatus(403);
  const id = randomUUID();
  sessions.set(id, {
    personId: e.memberId,
    subjectId: e.memberId,
    subjectType: "person",
    identitySource: "isolated_test",
    displayName: `隔离验收 ${e.memberId}`,
    expiresAt: Date.now() + 8 * 3600000,
  });
  res.cookie("image_production_preview", id, {
    httpOnly: true,
    sameSite: "strict",
    maxAge: 8 * 3600000,
  });
  res.json({ ok: true });
});
app.use((req, _res, next) => {
  const id = String(req.headers.cookie || "")
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith("image_production_preview="))
    ?.slice("image_production_preview=".length);
  const identity = sessions.get(id);
  if (identity?.expiresAt > Date.now()) req.aioneIdentity = identity;
  next();
});
app.get("/api/v1/me", (req, res) =>
  req.aioneIdentity ? res.json(req.aioneIdentity) : res.sendStatus(401),
);
app.get("/__preview/identity", (req, res) =>
  req.aioneIdentity ? res.json(req.aioneIdentity) : res.sendStatus(401),
);
app.get("/api/v1/selection-workspace/pool/bootstrap", async (req, res) => {
  const e = (await config())?.employees.find(
    (e) => e.memberId === req.aioneIdentity?.personId,
  );
  if (!e) return res.sendStatus(401);
  res.json({ permissions: { manage: e.manage } });
});
const router = express.Router();
const integration = (req, res, next) => {
  const value = String(req.headers["x-aione-connector-token"] || "");
  if (
    value.length !== token.length ||
    !timingSafeEqual(Buffer.from(value), Buffer.from(token))
  )
    return res.sendStatus(401);
  next();
};
mountArtworkConnector(router, { pool, tx, integration });
mountImageProductionConnector(router, { pool, tx, integration, config });
router.use((req, res, next) =>
  req.aioneIdentity ? next() : res.sendStatus(401),
);
mountImageProduction(router, {
  pool,
  tx,
  config,
  person: (req) => req.aioneIdentity?.personId,
});
mountArtworkReader(router, {
  pool,
  tx,
  config,
  person: (req) => req.aioneIdentity?.personId,
  production: true,
});
app.use("/api/v1/selection-workspace", router);
app.use("/api", (_req, res) =>
  res
    .status(403)
    .json({ error: "隔离Preview仅开放只读图库，未开放其他业务操作" }),
);
app.get("/", async (req, res) => {
  if (!req.aioneIdentity) return res.redirect("/preview");
  let html = await readFile(resolve(appRoot, "index.html"), "utf8");
  html = html.replace(
    "<head>",
    "<head><script>window.AIONE_SELECTION_PREVIEW=true;</script>",
  );
  html = html.replace(
    /<body([^>]*)>/,
    '<body$1><p role="note">受限验收 Preview：ERP只读；制作方式与图片确认仅保存到隔离数据库，不修改正式发布授权。</p>',
  );
  res.type("html").send(html);
});
for (const dir of [
  "js",
  "css",
  "components",
  "pages",
  "assets",
  "fonts",
  "images",
  "layouts",
])
  app.use("/" + dir, express.static(resolve(appRoot, dir)));
app.use((error, _req, res, _next) =>
  res
    .status(error.statusCode || 500)
    .json({ error: error.statusCode ? error.message : "读取服务暂不可用" }),
);
const docker =
  process.env.DOCKER_EXE ||
  resolve(
    process.env.LOCALAPPDATA,
    "Programs/DockerDesktop/resources/bin/docker.exe",
  );
function command(args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn(docker, args, { windowsHide: true });
    let out = "";
    const timer = setTimeout(() => {
      p.kill();
      reject(Object.assign(Error("Read timeout"), { code: "docker_timeout" }));
    }, 60000);
    p.stdout.on("data", (b) => {
      out += b;
      if (out.length > 32 * 1024 * 1024) {
        p.kill();
        reject(Error("Read limit"));
      }
    });
    p.stderr.resume();
    p.on("error", reject);
    p.on("close", (code) => {
      clearTimeout(timer);
      if (code)
        reject(
          Object.assign(Error("ERP read unavailable"), {
            code: "docker_exit_" + code,
          }),
        );
      else resolve(out);
    });
    p.stdin.end(input);
  });
}
async function erp(file, input) {
  if (file !== "erp-artwork-read.py")
    throw Error("Preview allows read adapter only");
  const inspection = JSON.parse(
    await command(["inspect", "miwa-erp-dev-backend-1"]),
  )[0];
  assertContainerTarget({ project: "miwa-erp-dev" }, inspection);
  const source = (await readFile(resolve(here, file))).toString("base64");
  const result = JSON.parse(
    await command(
      [
        "exec",
        "-i",
        "-e",
        "MIWA_CONNECTOR_SITE=miwa-dev.localhost",
        "-w",
        "/home/frappe/frappe-bench",
        "miwa-erp-dev-backend-1",
        "env/bin/python",
        "-B",
        "-c",
        `import base64;exec(compile(base64.b64decode('${source}'),'<artwork-read>','exec'))`,
      ],
      JSON.stringify(input),
    ),
  );
  if (input.action === "catalogue_v2" && result.ok)
    await pool.query(
      "INSERT INTO image_production_preview.personnel_snapshot(id,value) VALUES(true,$1) ON CONFLICT(id) DO UPDATE SET value=EXCLUDED.value",
      [
        {
          employees: result.result.employees,
          receivedAt: new Date().toISOString(),
        },
      ],
    );
  return result;
}
const api = async (path, body) => {
  const r = await fetch(origin + "/api/v1/selection-workspace" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-aione-connector-token": token,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok)
    throw Object.assign(Error("Preview read callback unavailable"), {
      status: r.status,
    });
  return r.json();
};
await new Promise((resolve) => app.listen(port, "127.0.0.1", resolve));
const cycle = createArtworkReadCycle({ erp, api, production: true });
async function tick() {
  const count = await cycle();
  setTimeout(tick, count ? 100 : 3000).unref();
}
// Explicit isolated fault injection, never changes the production Connector or ERP.
if (process.env.AIONE_IMAGE_PREVIEW_OFFLINE === "1")
  await api("/connector/artwork/heartbeat", { state: "erp_unavailable" });
else void tick();
console.log(`Isolated artwork Preview: ${origin}/preview`);
