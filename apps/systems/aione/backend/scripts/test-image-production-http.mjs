import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import pg from "pg";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import {
  mountArtworkConnector,
  mountArtworkReader,
} from "../src/routes/artwork-read.js";
import {
  mountImageProduction,
  mountImageProductionConnector,
} from "../src/routes/image-production.js";
test("isolated database + HTTP image-production lifecycle and authorization", async (t) => {
  const schema = "image_production_test_" + process.pid;
  const pool = new pg.Pool({
    connectionString:
      process.env.AIONE_IMAGE_TEST_DB ||
      "postgres://aione_test:isolated-local-test-only@127.0.0.1:15432/aione_selection",
    options: `-c search_path=${schema}`,
  });
  await pool.query(`CREATE SCHEMA ${schema}`);
  for (const file of [
    "0207_artwork_read_cache.sql",
    "0208_image_production.sql",
  ])
    await pool.query(
      await readFile(
        new URL("../../../../../data-code/migrations/" + file, import.meta.url),
        "utf8",
      ),
    );
  await pool.query(
    "CREATE TABLE product_opportunities(id uuid PRIMARY KEY,selection_no text,title text,owner_person_id text,selection_workspace jsonb,archived_at timestamptz)",
  );
  const selectionId = randomUUID();
  const original = {
    data: { item_code: "test001", item_name: "Test" },
    pricing: { profit: 100 },
    sample: { saved: true },
    publicationAuthorization: true,
  };
  await pool.query(
    "INSERT INTO product_opportunities VALUES($1,$2,$3,$4,$5,NULL)",
    [selectionId, "SEL-1", "Test", "86991", original],
  );
  const tx = async (fn) => {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const r = await fn(c);
      await c.query("COMMIT");
      return r;
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  };
  const employees = [
    {
      memberId: "86990",
      status: "Active",
      loginEnabled: true,
      businessPermissions: { manage: true },
    },
    {
      memberId: "86991",
      status: "Active",
      loginEnabled: true,
      businessPermissions: { collect: true },
    },
    {
      memberId: "86992",
      status: "Active",
      loginEnabled: true,
      businessPermissions: { collect: true },
    },
  ];
  let age = 0;
  const config = async () => ({
    employees,
    receivedAt: new Date(Date.now() - age).toISOString(),
  });
  const app = express();
  app.use(express.json());
  const router = express.Router(),
    integration = (req, res, next) =>
      req.headers["x-test-connector"] === "isolated"
        ? next()
        : res.sendStatus(401),
    person = (req) => req.headers["x-test-member"];
  mountArtworkConnector(router, { pool, tx, integration });
  mountImageProductionConnector(router, { pool, tx, integration, config });
  mountImageProduction(router, { pool, tx, person, config });
  mountArtworkReader(router, { pool, tx, person, config, production: true });
  app.use(router);
  app.use((e, _req, res, _next) =>
    res.status(e.statusCode || 500).json({ error: e.message }),
  );
  const server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    }),
    base = "http://127.0.0.1:" + server.address().port;
  const req = async (
    path,
    { method, body, member = "86991", connector = false } = {},
  ) => {
    const r = await fetch(base + path, {
      method: method || (body ? "POST" : "GET"),
      headers: {
        "content-type": "application/json",
        "x-test-member": member,
        ...(connector ? { "x-test-connector": "isolated" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: r.status, data: await r.json().catch(() => null) };
  };
  const root = "/artwork/workspace/test001",
    h = (x) => x.repeat(64);
  const scan = () => ({
    itemCode: "test001",
    bindingId: h("a"),
    folder: "D:\\products\\test001",
    location: "local",
    complete: true,
    checkedAt: new Date().toISOString(),
    skus: [{ id: "SKU-1", name: "Black" }],
    assets: [
      {
        id: h("1"),
        filename: "test001_01.jpg",
        imageType: "main",
        sha256: h("b"),
        size: 10,
        width: 800,
        height: 800,
        mime: "image/jpeg",
        skuIds: [],
      },
      {
        id: h("2"),
        filename: "test001_c01.jpg",
        imageType: "sku",
        sha256: h("c"),
        size: 10,
        width: 800,
        height: 800,
        mime: "image/jpeg",
        skuIds: ["SKU-1"],
      },
    ],
  });
  const snapshot = () => ({
    schemaVersion: 1,
    capturedAt: new Date().toISOString(),
    products: [
      {
        itemCode: "test001",
        name: "Test",
        ownerMemberId: "86991",
        allowedMembers: ["86990", "86991"],
        status: null,
        taskStatuses: [],
        assets: [],
      },
    ],
  });
  const deliver = async (value = scan()) => {
    const jobs = (
      await req("/connector/artwork/scans/claim", { connector: true, body: {} })
    ).data.jobs;
    assert.equal(jobs.length, 1);
    const j = jobs[0];
    const r = await req("/connector/artwork/scans/" + j.id, {
      connector: true,
      body: { leaseToken: j.leaseToken, scan: value },
    });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    return j;
  };
  try {
    assert.equal(
      (
        await req("/connector/artwork/snapshot", {
          connector: true,
          body: snapshot(),
        })
      ).status,
      200,
    );
    await t.test(
      "list/details inherit identities; anonymous and different owner blocked",
      async () => {
        assert.equal(
          (await req("/artwork/workspace", { member: "" })).status,
          401,
        );
        assert.equal((await req(root, { member: "86992" })).status, 404);
        const p = (await req(root)).data;
        assert.equal(p.selectionId, selectionId);
        assert.equal(p.source.pricing.profit, 100);
        assert.equal(p.production.mode, "unset");
        assert.equal(
          (await req("/artwork/workspace?scope=finished")).data.total,
          1,
        );
        assert.equal((await req(root)).data.production.mode, "unset");
      },
    );
    await t.test(
      "mode persists with optimistic version; invalid requests do not mutate other data",
      async () => {
        assert.equal(
          (
            await req(root + "/mode", {
              method: "PUT",
              body: { mode: "manual", version: 0 },
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await req(root + "/mode", {
              method: "PUT",
              body: { mode: "automatic", version: 0 },
            })
          ).status,
          409,
        );
        assert.equal((await req(root)).data.production.mode, "manual");
        assert.equal(
          (
            await req(root + "/mode", {
              member: "86992",
              method: "PUT",
              body: { mode: "manual", version: 1 },
            })
          ).status,
          404,
        );
      },
    );
    await t.test(
      "scan request deduplicates, foreign lease rejected, complete scan atomically accepted",
      async () => {
        const body = { requestKey: randomUUID() };
        const first = await req(root + "/scans", { body });
        assert.equal(first.status, 202);
        assert.equal(
          (await req(root + "/scans", { body })).data.id,
          first.data.id,
        );
        assert.equal(
          (await req(root + "/scans", { body: { requestKey: randomUUID() } }))
            .status,
          409,
        );
        assert.equal(
          (
            await req("/connector/artwork/scans/" + first.data.id, {
              connector: true,
              body: { leaseToken: randomUUID(), scan: scan() },
            })
          ).status,
          409,
        );
        await deliver();
        const p = (await req(root)).data;
        assert.equal(p.production.scan.assets.length, 2);
        assert.equal(p.production.readiness.generic.ready, false);
      },
    );
    let files, generation;
    await t.test(
      "confirmation is pending until actual readback; never writes publication or original selection",
      async () => {
        const p = (await req(root)).data.production;
        files = p.scan.assets.map((a) => ({
          id: a.id,
          sha256: a.sha256,
          key: a.confirmationKey,
        }));
        generation = p.scan.generation;
        assert.equal(
          (
            await req(root + "/confirmations", {
              body: { requestKey: randomUUID(), generation, files },
            })
          ).status,
          202,
        );
        assert.equal(
          (
            await req(root + "/confirmations/" + files[0].id, {
              method: "DELETE",
              body: { version: p.version },
            })
          ).status,
          409,
        );
        assert.equal(
          (await req(root)).data.production.readiness.generic.ready,
          false,
        );
        await deliver();
        const after = (await req(root)).data.production;
        assert.equal(after.readiness.generic.usable, true);
        const duplicateId = randomUUID();
        await pool.query(
          "INSERT INTO product_opportunities VALUES($1,'DUP','Other owner','86992',$2,NULL)",
          [duplicateId, original],
        );
        const conflicted = (
          await req("/artwork/workspace?scope=finished")
        ).data.items.find((p) => p.itemCode === "test001");
        assert.equal(conflicted.mappingConflict, true);
        assert.equal(conflicted.production.readiness.generic.usable, false);
        assert.equal(conflicted.production.readiness.generic.ready, false);
        assert.equal((await req(root)).status, 409);
        await pool.query("DELETE FROM product_opportunities WHERE id=$1", [
          duplicateId,
        ]);
        age = 180001;
        assert.equal(
          (await req(root)).data.production.readiness.generic.usable,
          false,
        );
        assert.equal(
          (await req(root + "/contract")).data.readiness.generic.usable,
          false,
        );
        age = 0;
        assert.equal(
          (await req(root)).data.production.readiness.generic.usable,
          true,
        );
        assert.equal(after.publicationAuthorization, false);
        assert.deepEqual(
          (
            await pool.query(
              "SELECT selection_workspace FROM product_opportunities WHERE id=$1",
              [selectionId],
            )
          ).rows[0].selection_workspace,
          original,
        );
        for (const path of [
          "/artwork/publish",
          "/artwork/adopt",
          "/artwork/start",
        ])
          assert.equal((await req(path, { body: {} })).status, 405);
      },
    );
    await t.test(
      "actual file changed between confirmation request and readback: reject only stale confirmation",
      async () => {
        await req(root + "/confirmations", {
          body: { requestKey: randomUUID(), generation, files },
        });
        const changed = scan();
        changed.assets[0].sha256 = h("d");
        await deliver(changed);
        const p = (await req(root)).data;
        assert.equal(p.requests[0].status, "failed");
        assert.deepEqual(
          p.production.scan.assets.map((a) => a.confirmed),
          [false, true],
        );
        assert.equal(p.production.readiness.generic.ready, false);
      },
    );
    await t.test(
      "partial or failed read retains last complete index and marks unusable",
      async () => {
        await req(root + "/scans", { body: { requestKey: randomUUID() } });
        const j = (
          await req("/connector/artwork/scans/claim", {
            connector: true,
            body: {},
          })
        ).data.jobs[0];
        assert.equal(
          (
            await req("/connector/artwork/scans/" + j.id, {
              connector: true,
              body: {
                leaseToken: j.leaseToken,
                scan: { ...scan(), complete: false },
              },
            })
          ).status,
          400,
        );
        assert.equal((await req(root)).data.production.scan.assets.length, 2);
        assert.equal(
          (
            await req("/connector/artwork/scans/" + j.id, {
              connector: true,
              body: { leaseToken: j.leaseToken, error: true },
            })
          ).status,
          200,
        );
        assert.equal((await req(root)).data.production.readiness.stale, true);
      },
    );
    await t.test(
      "offline and expired employee projection block writes; metadata history remains",
      async () => {
        age = 180001;
        assert.equal(
          (await req(root + "/scans", { body: { requestKey: randomUUID() } }))
            .status,
          503,
        );
        age = 0;
        await req("/connector/artwork/heartbeat", {
          connector: true,
          body: { state: "erp_unavailable" },
        });
        assert.equal(
          (
            await req(root + "/confirmations", {
              body: { requestKey: randomUUID(), generation, files },
            })
          ).status,
          503,
        );
        assert.equal((await req(root)).data.production.scan.assets.length, 2);
        await req("/connector/artwork/heartbeat", {
          connector: true,
          body: { state: "online" },
        });
      },
    );
    await t.test(
      "revocation after queueing prevents accepting receipt",
      async () => {
        await req(root + "/scans", { body: { requestKey: randomUUID() } });
        employees[1].loginEnabled = false;
        await deliver();
        employees[1].loginEnabled = true;
        assert.equal((await req(root)).data.requests[0].status, "failed");
      },
    );
    await t.test(
      "deletion in a complete scan recalculates readiness; old hashes retained in audit",
      async () => {
        await req(root + "/scans", { body: { requestKey: randomUUID() } });
        const s = scan();
        s.assets.shift();
        await deliver(s);
        const p = (await req(root)).data;
        assert.equal(p.production.scan.assets.length, 1);
        assert.ok(
          p.production.readiness.generic.reasons.includes("缺少主图 _01"),
        );
        assert.ok(p.events.some((e) => e.action === "images_confirmed"));
        const contract = (await req(root + "/contract")).data;
        assert.equal(contract.executionAllowed, false);
        assert.equal(contract.publicationAuthorization, false);
      },
    );
    await t.test(
      "pre-code mode and audit survive assignment of the existing ERP identity",
      async () => {
        const draftId = randomUUID(),
          draftRoot = "/artwork/workspace/selection:" + draftId;
        await pool.query(
          "INSERT INTO product_opportunities VALUES($1,'SEL-NEW','Draft','86991',$2,NULL)",
          [draftId, { data: { item_name: "Draft" } }],
        );
        assert.equal(
          (
            await req(draftRoot + "/mode", {
              method: "PUT",
              body: { mode: "automatic", version: 0 },
            })
          ).status,
          200,
        );
        assert.equal(
          (
            await req(draftRoot + "/scans", {
              body: { requestKey: randomUUID() },
            })
          ).status,
          409,
        );
        await pool.query(
          "UPDATE product_opportunities SET selection_workspace=$2 WHERE id=$1",
          [draftId, { data: { item_code: "test002" } }],
        );
        const updated = snapshot();
        updated.products.push({ ...updated.products[0], itemCode: "test002" });
        await req("/connector/artwork/snapshot", {
          connector: true,
          body: updated,
        });
        const allocated = "/artwork/workspace/test002";
        assert.equal((await req(allocated)).data.production.mode, "automatic");
        const listed = (
          await req("/artwork/workspace?scope=automatic")
        ).data.items.find((x) => x.itemCode === "test002");
        assert.equal(listed.production.mode, "automatic");
        assert.equal(
          (
            await req(allocated + "/mode", {
              method: "PUT",
              body: { mode: "manual", version: 1 },
            })
          ).status,
          200,
        );
        assert.equal(
          (await req(allocated)).data.events.filter(
            (e) => e.action === "mode_changed",
          ).length,
          2,
        );
        assert.equal((await req(draftRoot)).status, 409);
      },
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    await pool.end();
  }
});
