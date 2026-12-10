# Selection entry isolated acceptance — 2026-12-10

Status: real 86000 original-page cloud draft create/save/refresh/list and independent database read-only verification PASSED. This is not full selection business acceptance or Stage 03 closure.

## Direct acceptance entry and actual result

[Original AIONE selection list](https://aione.miwa-happyhouse.com/preview/workspace-v11/index.html#/product-home?view=entry&scope=all).

Use the existing 86000 login. No environment configuration, phone changes, or new account is required. The page explicitly identifies isolated acceptance storage. Record `云端验收-86000-20261210-A`, selection number `zsq261210001`, was created by clicking New and Save draft in the original browser UI. A full refresh retained name and URL; returning to the list displayed the same record. Both original selector and owner displayed 占树全（86000）.

Independent read-only Cloud Run audit `aione-selection-acceptance-prepare-pb58c` queried only `aione_selection_candidate` as its restricted role. It found record `selection:8e507ed7-c8d9-439d-8f55-2b92e9cc5a2e`, version 2, created_by_person_id/owner_person_id both 86000, matching name and URL. ERP jobs = 0; credential/session tables absent. Evidence: `evidence/selection-candidate-cloud-20261210.json`.

## Implemented boundary

- Original workspace-v11 shell and shared selection-workspace UI; no new independent receipt page or design replacement.
- Canonical employee session validation; only person 86000 may use this candidate. Header spoofing cannot authenticate. Canonical session revocation blocks access.
- Separate database and restricted role `aione_selection_candidate`; no credential/session copying. Reviewed parameter snapshot is read from production using a read-only connection.
- Candidate route explicitly rejects ERP connectors, formal confirmation and ERP submission. Original production business API destinations remain unchanged.
- Cloud Run tagged revision uses no production traffic. Vercel candidate routing is fail-closed unless the exact tagged backend is configured.

## Local evidence

`backend/scripts/test-selection-candidate-auth.mjs` exercises real authentication implementation with synthetic 86000/86001 in disposable schemas. It opens the original page, clicks New and Save, queries PostgreSQL owner/content, reloads the page and verifies persistence. It also verifies anonymous 401, other-person 403, CSRF denial, disabled ERP submission, no copied credential tables, and revoked-session denial. Evidence: `evidence/selection-candidate-auth.json`.

Synthetic identity testing alone does not prove the operator's login; the separate cloud UI and database evidence above now verifies that identity and persistence path.

## Remaining business scope

- Candidate selection-pool navigation is not connected; UI identifies this explicitly.
- ERP submission and formal numbering are intentionally blocked under the no-production-ERP constraint; prior local simulated receipt tests do not constitute production ERP acceptance.
- Full market research, sample testing, image lifecycle and downstream business operations are not declared accepted by the draft-save test.
- No main merge, production ERP modification, employee mail, or browser extension publication is included.

## Cloud progress and rollback

- Deployed candidate commit: `d0899b53ed6958faa37be1db5cd52517c46f5b9a` (PR branch only).
- Cloud image build succeeded; isolated initialization `aione-selection-acceptance-prepare-d9z64` succeeded. Tagged backend `selection-acceptance` is ready with unchanged positive production traffic.
- Formal frontend deployment: `dpl_Da6qfqXLqNk3nR1x4zTu46TUxuYJ`, READY, alias `aione.miwa-happyhouse.com`. Only the candidate API is routed to the tagged backend; other API destinations remain canonical.
- Existing browser session verified through the formal auth session endpoint: business identity person 86000, canonical database, Google auth. No password or session token was read or copied.
- User-approved Secret Accessor grant applied only to the candidate secret. Initial postgres authentication failed; no password reset was attempted. Read-only capability diagnostic verified existing aione_app CREATEDB/CREATEROLE rights. Bootstrap then exposed Cloud SQL password complexity enforcement; hex-only generation was replaced with 45 random bytes in base64url plus required character classes. Only the unused candidate secret received a new version. Production passwords and privileges were not changed.
- Candidate role is non-superuser, cannot create databases/roles or replicate, and has no tested production business-table/credential-table privileges or production CREATE privilege. Bootstrap began with zero records. After setup, its one-shot job was changed to candidate-only read-only audit and the production DB_PASS binding removed.

Rollback: restore the existing formal frontend deployment `dpl_Eu5Z8FX5Hyr7it4xSQeXMH39WL53` if a later frontend release regresses. Canonical backend revision `aione-backend-current-canonical-e5593c` remains at 100% traffic. Candidate API can be disabled independently. Retain candidate records until acceptance evidence is archived; later remove test database, role and candidate secret under explicit cleanup authorization. Never merge candidate test records into production. A production rollout must apply the same canonical object schema/service through a separately reviewed migration; isolated test storage is temporary, not a second production catalogue.
