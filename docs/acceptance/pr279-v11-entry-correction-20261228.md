# PR279 V1.1 personal entry correction — 2026-12-28 JST

Status: user acceptance FAILED on old candidate page. Local entry correction tested; cloud candidate update and real-account visual acceptance remain pending. Earlier evidence is retained and does not establish this page acceptance.

## Baseline and discrepancy
- Claude import: bc0ab8c8649ce9e515fdf5f43bfa3ab19495f641, apps/systems/aione/pages/work-home/v11-preview.html.
- Current candidate before correction: 8a83417b27e4fe038f81d506fde7a84c2348c7cd, deployment dpl_FVkY569AksyC6QTG8XdW2D135t4N, origin https://miwa-aione-test-imrew52m7-info-64613987s-projects.vercel.app.
- Observed authenticated browser entry: /#/work, old 工作概览.
- Router only mounted V1.1 on work-mine with runtime.enabled=true. Candidate writes were deliberately disabled, so even work-mine fell back to the old page.

## Minimal correction
Reuse existing mountWorkHomeV11 and durable service, without changes to Claude HTML, authentication, IAM, backend, schema or business commands. Both unscoped work and work-mine mount V1.1 when server rollout is enabled OR the server identifies this as the isolated candidate. Rendering does not enable writes. Scoped legacy views and noncandidate rollback remain available.

Applicable baseline: docs/standards/standards-index.json; docs/standards/unified-construction-v1.md; docs/product-freeze/work-home-p0-20261227.md (VALIDATING). No new object/field/API; no ERP or Rakuten write.

## Evidence added
- test-work-home-release-browser.mjs passed locally: main entry, mine, isolated candidate with writes paused, POST blocked with 503, noncandidate rollback, query/global spoof resistance, retained scoped view; no page errors.
- node --check miwa-system.js and git diff --check passed.
- Opened actual cloud candidate and confirmed old page at /#/work.
- Opened original commit as a localhost reference and corrected localhost entry using existing isolated PostgreSQL fixture. Visually inspected home, 开展工作, 想做什么, and 确认这项工作 for the same synthetic input. Original layout, fields, primary interaction and product-home assignment are reused.
- This is NOT cloud acceptance. Existing live adapter differences remain: real identity/data replace sample people/work; unsupported assignment/project controls are hidden; platform header/footer surround the original page and reduce its viewport height. Full pixel equivalence is not claimed.

## Product listing closure
The wrapper exposes only load/create/start/savePlan/saveEvidence/complete/download to existing work-home services. No bridge to discovery, selection, profit analysis, product master, AI design, AI listing generation or Rakuten publishing is connected here. Original product workflow templates and interactions remain saved, but currently describe external/manual actions and simulated analysis. Existing product backend capabilities must be reused separately; this change does not implement or authorize them.

## Remaining gate
Cloud remains on 8a83417. Candidate frontend is immutable and WIF is bound to its exact deployment ID. A corrected deployment requires a new exact commit, paired candidate target and replacement WIF/Google origin configuration under existing approval rules. Do not claim the current cloud URL is corrected, or ask the user to accept it, before deploying and personally comparing it. No main merge, production deploy, new IAM, build approval, real Rakuten write or budget/expiry extension is performed by this correction.