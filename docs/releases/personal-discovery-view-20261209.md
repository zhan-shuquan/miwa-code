# Personal discovery submissions — 2026-12-09

Status: production released and real signed-in browser verification passed.

Product: signed-in employees can open /product-discovery.html to see their own received product submissions, timestamp, original URL, submitted text, and canonical discovery record ID. This is a read-only personal view, not a new product catalog. Repeated submissions may reference the same record.

Contract: GET /api/v1/discovery/submissions?page=1. Canonical business session cookie required. Owner always comes from auth.session().person_id; caller-selected owners rejected. Thirty rows per page, newest first. API responses use no-store. No device token accepted for this view. Existing employee activation, disabled-account and revoked-session checks remain authoritative.

Data: discovery_submissions and existing discovery_records identifiers; no migration or data duplication. Installation and device authorization pages link to this view. No Shortcut reinstallation or credential change required.

Validation: isolated PostgreSQL + real employee auth/router tests cover anonymous rejection, owner isolation, caller owner injection, pagination/order, shared record identifiers, cache policy, and revoked session. Headless mobile browser tests cover 390px width, identity, receipt/details, inert hostile text/URL, and clearing stale rows on error. No production employee password used in automated tests.

Runtime candidate: commit 06c87e8715cf9c8a322fc988fa8036d53277a11e, Cloud Build 7dd497bb-3456-45ce-8e66-55af8da5f6e1, digest sha256:333bcd4933c16c9362b71f94630b8e07942aeaa30417d7dd0420429c0dfd1695. Built incrementally from the pinned verified employee-mobile image using infra/docker/employee-discovery.Dockerfile; full root Dockerfile also includes the source for subsequent builds.

Rollback: Cloud Run aione-backend-current-mobile-cb7760f; Vercel dpl_95wmidESqVjBF7vDjpVuwGKsAdqU. Preserve all submitted data.

Production verification: Vercel dpl_6ExZpmb7DJLdJDBxVMBGDua3sMFD READY; formal page/script/install/device links HTTP 200; formal anonymous submissions HTTP 401 no-store; existing device service ready. Browser at the formal product-discovery.html showed current identity 占树全（86000）, one received Rakuten balance-training submission, matching discovery_8577f114-cf5f-448f-8e51-11bd91e972a6 at 2026-12-09T09:58:02.157Z. Existing signed-in browser session used; no password read or new employee session created by the agent.

