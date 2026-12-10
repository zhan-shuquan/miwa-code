# Candidate selection file synchronization — readiness

Status: historical pre-migration checkpoint. Current cloud runtime and evidence are recorded in `../architecture/aione-cloud-acceptance.md` and `selection-candidate-acceptance-20261210.md`. The dedicated host, isolated ERP and connector have since been deployed and restart recovery verified. Drive outbound copy/readback has since passed for 41 and 4 files; see `drive-outbound-cloud-evidence-20261210.md`. WPS API integration is explicitly deferred by the owner and is not a prerequisite for the approved selection business loop. This document is not a production release approval.

## Confirmed business contract

- Reuse the selection object, ERP command queue, product-file executor and cloud-receipt service.
- WPS remains bidirectional collaboration. Drive remains a one-way copy; never reverse-sync or propagate deletion.
- A saved local bundle is not evidence of WPS or Drive completion.
- Preserve the original workspace, product discovery, personnel and historical files. No main merge or production ERP writes.

## Changes in this checkpoint

- The dedicated candidate connector now exposes the existing cloud-status pending query and receipt endpoint, behind its dedicated credential and database/role/schema checks.
- The existing cloud verifier accepts explicit isolated configuration. Candidate verification requires the separate `aione-selection-candidate:` remote and cannot select the production remote.
- Existing production callers retain their configuration path and remote.
- Receipts verify every manifest file by size and MD5, bind to the current manifest generation, and persist through transient failures. Stale receipts cannot mark newer files complete.
- WPS remains `manual_required`; no unsupported automatic verification claim was added.

## Formal parameters

A read-only configuration audit compared current formal settings with the previously inspected cloud candidate snapshot. Settings, defaults, fields, exchange parameters, categories, brands, attributes, platforms, platform policies, units, price lists, calculation rules and identification definitions matched. Private evidence retains the audit hashes; business configuration values are not published here.

The restored isolated ERP contains older/synthetic attribute fixtures. Those fixtures do not certify formal attribute values. Technical consistency also does not replace business approval of commercial rates.

## Actual local verification

- Candidate credential, operation allowlist and production-database rejection: passed.
- Full manifest verification, missing/duplicate files, hash errors, concurrent changes, unavailable remote, generation checks and durable receipt retry: passed.
- Explicit candidate configuration and production-remote rejection: passed.
- Real isolated PostgreSQL transaction: receipt persistence, authorization, audit idempotency and new-generation invalidation passed; rolled back after test.
- Portable native adapter: real isolated ERP profile read succeeded; production and mixed-container targets rejected.

## Required deployment boundary

The ERP runtime, product directory and connector must migrate together. Moving only the queue worker would retain dependence on the current computer. Prepare a dedicated persistent candidate host with an isolated ERP database and product volume, restart-managed worker, no public business ports and candidate-only credentials. Do not upload the restored database, site credentials or production files.

New cloud resources require operator authorization. WPS cloud access requires confirmation of the supported company account/application authorization method. Neither dependency is treated as satisfied by code tests.

## Remaining acceptance

1. Bootstrap a clean isolated ERP using approved configuration and candidate fixtures only.
2. Deploy the worker and isolated file storage to the dedicated host; verify restart recovery and operation with the current computer disconnected.
3. Configure a separate candidate Drive destination, perform actual copy and remote hash readback, and show the receipt in the original workspace.
4. WPS API work is deferred; preserve existing mappings and do not read desktop account caches. Do not block the approved selection loop on a new WPS integration.
5. Re-run the original-page workflow and provide one entry point with actual results.

Rollback keeps files and receipts; stop only the candidate worker and restore the previous candidate revision/configuration. Do not roll back entire databases or delete cloud files.
