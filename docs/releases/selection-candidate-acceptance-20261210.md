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
