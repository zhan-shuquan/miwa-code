# Selection entry isolated acceptance — 2026-12-10

Status: local original-page integration verified; cloud deployment and real 86000 login verification pending. This is not final business acceptance or Stage 03 closure.

## Implemented boundary

- Original workspace-v11 shell and shared selection-workspace UI; no new independent receipt page or design replacement.
- Canonical employee session validation; only person 86000 may use this candidate. Header spoofing cannot authenticate. Canonical session revocation blocks access.
- Separate database and restricted role `aione_selection_candidate`; no credential/session copying. Reviewed parameter snapshot is read from production using a read-only connection.
- Candidate route explicitly rejects ERP connectors, formal confirmation and ERP submission. Original production business API destinations remain unchanged.
- Cloud Run tagged revision uses no production traffic. Vercel candidate routing is fail-closed unless the exact tagged backend is configured.

## Local evidence

`backend/scripts/test-selection-candidate-auth.mjs` exercises real authentication implementation with synthetic 86000/86001 in disposable schemas. It opens the original page, clicks New and Save, queries PostgreSQL owner/content, reloads the page and verifies persistence. It also verifies anonymous 401, other-person 403, CSRF denial, disabled ERP submission, no copied credential tables, and revoked-session denial. Evidence: `evidence/selection-candidate-auth.json`.

Synthetic identity testing does not prove the operator's production login. Cloud database bootstrap, tagged build health, existing formal login, and original-page save/reload with real 86000 must still be checked.

## Remaining business scope

- Candidate selection-pool navigation is not connected; UI identifies this explicitly.
- ERP submission and formal numbering are intentionally blocked under the no-production-ERP constraint; prior local simulated receipt tests do not constitute production ERP acceptance.
- Full market research, sample testing, image lifecycle and downstream business operations are not declared accepted by the draft-save test.
- No main merge, production ERP modification, employee mail, or browser extension publication is included.

## Cloud progress and rollback

- Candidate commit: `42ed6311be28c5997266dfab08ade4cd55aa9928` (PR branch only).
- Cloud Build: `157af777-bca1-4a82-b0df-ed4c23dc1989`; build succeeded before the bootstrap command ran.
- Vercel preview: `dpl_FvXK9EpfbTSKF6FSe1sFsN8LzGfR`, READY. Formal alias has not changed.
- Existing browser session verified through the formal auth session endpoint: business identity person 86000, canonical database, Google auth. No password or session token was read or copied.
- New candidate secret created, but bootstrap job deployment failed because runtime identity cannot access that secret. Database bootstrap did not run. Specific secret-scoped IAM approval requested; no production permission changes attempted.

Rollback: restore the existing formal frontend deployment `dpl_Eu5Z8FX5Hyr7it4xSQeXMH39WL53` if a later frontend release regresses. Canonical backend revision `aione-backend-current-canonical-e5593c` remains at 100% traffic. Candidate API can be disabled independently. Retain candidate records until acceptance evidence is archived; later remove test database, role and candidate secret under explicit cleanup authorization. Never merge candidate test records into production. A production rollout must apply the same canonical object schema/service through a separately reviewed migration; isolated test storage is temporary, not a second production catalogue.
