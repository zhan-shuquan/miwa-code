# ERP connector outage investigation

## Evidence and impact

The production connector scheduled task referenced a removed, versioned Codex
PowerShell executable. Windows returned 2147942402 (0x80070002, file not found).
Docker login recovery and product Drive synchronization had the same dependency.
The production ERP backend container was stopped (exit 255, not OOM); the available
logs do not establish why it stopped. Its existing restart policy is unless-stopped.

The UI's offline indicator is based on the last successful connector snapshot or
claim being older than three minutes. It is not a direct ERP HTTP health check.
Drafts can still be saved and cost calculations use the last synchronized snapshot.
Rates, catalog, personnel and other ERP facts may therefore be stale. Formal ERP
submission is deliberately blocked until the connection/catalog check is current;
queued connector commands cannot advance while the connector is stopped.
The separate historical-parameters warning is unconditional and does not mean the
backend health check failed; this repair does not falsely mark parameters verified.

## Recovery and remaining approval

Original task XML was backed up locally (not committed). Only the executable path
of the three affected tasks was changed to Windows PowerShell; identities,
credentials, triggers and task settings were retained. ERP backend was restarted
and is healthy; the local ERP ping returns pong.

Windows PowerShell's effective default policy is Restricted. The connector task
therefore still exits and is not yet restored. Direct connector startup was blocked
by automatic approval review because it may claim queued production operations.
The task-local RemoteSigned argument and production connector restart require
explicit approval before applying. Do not treat restored ERP HTTP health as proof
that AIONE synchronization has recovered.

## Repository fix and validation

Registration uses the stable Windows PowerShell path instead of PSHOME and applies
RemoteSigned only to that process. It still creates a disabled, limited interactive
task and refuses to overwrite an existing task. A mocked registration test verifies
those invariants without creating tasks or reading production secrets, and runs on
Windows CI. Local mocked test, script parsing and git diff --check passed.

After approved recovery, verify a successful connector cycle, fresh ERP snapshot,
the online UI indicator, and another cycle after more than three minutes. Do not
create production test products or submit a real product merely to test recovery.
