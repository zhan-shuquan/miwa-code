# Selection candidate acceptance — 2026-12-10

Status: original-page cloud workflow and isolated native ERP integration verified. This is not production ERP rollout approval or Stage 03 closure.

## Verified behavior

- Existing account authentication, original selection UI, original save service and isolated PostgreSQL retain one selection object, number, source and personnel associations across save and refresh.
- Manual entry, selection-pool claim and original supplier workbook import share the existing business service. Scheduled Drive intake and ZIP material processing are connected to that object; invalid inputs are held rather than invented or silently imported.
- Market research, sample lifecycle, pricing, SKU editing, reports, CSV/XLSX export and versioned batch archive/restore passed existing-page regression.
- Actual cloud UI confirmation and ERP submission created one template and two variants in isolated native ERP. Recoverable retry retained one job and one business object.
- Final product-file receipt passed ERP hash verification and updated two SKU cells. Original employee workbook content, formulas and styles are preserved; conflicts and ambiguous SKU mappings fail closed.
- Research work is completed with the original responsible person; downstream design work remains unassigned. Repeated processing does not duplicate business evidence.
- ZIP attachment relative paths are normalized to safe leaf names only at the ERP boundary. Source provenance remains in AIONE.
- Original form controls and pricing initialize independently of reference-image loading. No page redesign or duplicate save service was introduced.

Detailed record identifiers, source URLs, employee identities and evidence are retained outside the public repository in restricted local acceptance artifacts. They are intentionally absent from this public report.

## Validation

- Existing backend `npm run check` passed.
- ESLint passed for changed source and regression scripts.
- Candidate connector boundary TypeScript check passed; this is not full type coverage of the historical JavaScript application.
- `test-selection-candidate-business.mjs`: original-page interaction plus real isolated PostgreSQL, authentication rejection, persistence, imports, claims, market/sample records, exports and batch operations passed.
- `test-launch-final.mjs`: supplier and manual SKU matching, reordered rows, idempotency, ambiguity rejection and workbook preservation passed.
- Isolated native ERP attachment filename/path regression passed.
- Sample lifecycle date corrections and duplicate-event regression passed.
- Container build and frontend deployment succeeded. Cloud database read-only assertions passed; production traffic now uses the separately approved auth-stable-candidate exact-origin configuration, with the previous authentication image unchanged and no selection business release. The 21 online origin/CSRF checks passed. After the owner logged in as 86000, latest fixed-origin page save/refresh, database version 19, market save, sample report and Drive receipt were verified; see [actual fixed-origin evidence](fixed-origin-cloud-acceptance-20261210.md).

## Version and operating boundary

Initial workflow acceptance commit: `41db15193f3835bec56ade54f33ad6acb11087f8` on the existing candidate branch. Subsequent cloud-host acceptance moves the candidate API to a dedicated service and the isolated ERP/connector to a dedicated persistent VM. Current environment evidence and outstanding checks are tracked in [cloud acceptance architecture](../architecture/aione-cloud-acceptance.md). No main merge was performed; production business deployment remains pending approval.

The dedicated candidate credential is limited to the already approved runtime identity. Every connector request verifies candidate database, role and schema. Only existing queue claims, heartbeat, assets and receipts are allowed; general writes, employee synchronization and full snapshot replacement are denied.

## Outstanding / not represented as passed

- Production ERP rollout, formal parameter validation and production migration require separate review. No production ERP changes were made.
- A historical attribute-master version differs; the selected acceptance variants passed native validation, but all possible product attributes are not certified.
- WPS API integration is deferred by the owner because it is not a dependency of the confirmed selection workflow. Google Drive outbound was verified against remote content for two original objects (41 and 4 files); see [actual evidence](drive-outbound-cloud-evidence-20261210.md). Drive inbound intake, material generation and isolated ERP readback passed.
- Physical purchase, delivery and sample testing require real employee evidence; isolated fixture data cannot substitute for those facts.
- The isolated ERP connector now runs on the dedicated cloud acceptance VM. Actual host reboot recovery and an isolated ERP backup restore (936 tables, one template plus two variants) passed. Candidate PostgreSQL backup and disposable recovery passed both manual and scheduled execution. Alerting and version rollback still require final verification. Production recovery schedules were not modified.
- Employee phone testing, browser-store review and video tutorials remain separate work. No employee mailing, paid AI, purchase or publication was executed.

Rollback retains isolated records and restricted evidence. The candidate frontend and backend tag can be independently restored. Never merge acceptance records into the production catalogue.
