# Product file synchronization — implementation checkpoint

Status: deployed; acceptance completed in the scopes below, with explicit remaining limitations. ERP 8081 remains the sole business backend.

## 2026-12-22统一ai目录增量规则

- 经营规则唯一依据：[选品CURRENT](product-freeze/selection-pool-v2.md#2026-12-22-经营者锁定统一正式商品身份与编号当前优先定义)，继承PR #275 `75c7fe765d68ec6e2df1d9f9b86e7ca6a3563006`；编号技术契约见[编号标准](product/selection/aione-selection-numbering-standard-v2.md)。历史真实货号及SKU永久不变。
- 现有ERP `custom_selection_directory_map` 为 `ai: ai`；本机 `D:\产品(Products)\ai` 对应容器 `/mnt/miwa-products/ai`。Google逻辑入口唯一为共享盘 `美和集团（全球）/06_商品之家/ai`，与选品中心、商品中心平级；不能把原Google“计算机”备份目录误作该共享入口。新商品交付结构为 `ai/实际ai货号/同货号.xlsx`、`SKU.xlsx`、`aione-manifest.json`及原合同图片/附件。
- 继续调用 `product-file-command.mjs`、`selection-file-contract.js` 和ERP `selection_product_files.prepare/acknowledge`；复用hash、版本、冲突保护和真实ERP SKU回填。
- Excel必须默认“禁止美工”“禁止上架”，不得因资料自动准备而打开任一授权。继续使用原单商品授权、队列和成品管理。
- 本轮真实业务仅zsq261212001，由经营者操作；付费范围/预算与乐天目标店铺/发布分别确认。没有实际回执不得记录完成。

### 员工完整上市SOP（沿用现有入口）
1. AIONE选品与录入打开已有选品，确认当前负责人；需要转交时用原分配操作，保留贡献历史。
2. 补齐真实规格、SKU、重量、售价及必要资料；保存后核对利润分析，不重复录入原有字段。
3. 确认选品，由ERP自动预留ai货号；提交ERP仅一次，失败先查现有任务与真实回执，不重新建档。
4. 核对ERP Item/SKU及商品资料交付状态；在既有商品根目录的ai目录核对同名Excel、SKU表及采购原图。
5. ERP美和自动化→美工自动化，输入真实货号，核对资料、模板和制作范围；取得独立费用授权后启动，成功图片复用，未知收费结果先核查。
6. 核对成品规格、文案与图片，按原流程确认采用；采用不代表发布授权。
7. 经营者确认乐天目标店铺、售价、库存/配送及正式发布范围后，使用既有上架流程。
8. 核对平台实际商品链接、外部ID、SKU和店铺关系，再检查AIONE商品一览回读。记录实际耗时和费用，未知项标为未核实。

## 2026-11-27既有能力及部署证据（版本号为历史快照）

以下保留成熟能力及历史验收证据。2026-12-22 ai目录规则优先；本节旧发布版本不代表当前生产版本。

- AIONE code commit `d87d137`, ERP commit `64e9a52`. Frontend production `dpl_5PL4Ycpp4myu8jJY6hZzx5p8B1wN` serves the existing `https://aione.miwa-happyhouse.com/` domain. Both changed public JavaScript files match the reviewed source SHA256. No unrelated authentication working-tree changes were deployed.
- Cloud Run `aione-backend-current-00311-qav` serves 100%, image `sha256:55b8e8cd883ccfa4a0277a593e8d0a03a5b0f4ece784e705620aaada0f4063b3`. Previous `00309-cam` and frontend `dpl_6PnSW7ygVErvs1NJcSDcrrHF3dSm` retained for rollback. No new database migration in this recognition/UI fix.
- ERP name module deployed through `deploy-existing.py` and `product-name-20261127.json`. Identification snapshot hash `1d9eacc16a9331ff0d9c8d4e3fb39c1674f735b0167d89906ac65318ae7305e1` is pinned in the formal backend. Cost functions/hashes unchanged.
- Name recognition now distinguishes blank values from manually confirmed names, preserves manual edits and prior valid names on failed identification, and displays the returned name immediately. ERP conservative product-family rules were extended, without hardcoding product IDs. Unknown/ambiguous titles still require review; this is not a claim of universal title recognition.
- Existing authenticated administrator 86000: real zsq116 title automatically returned `抹布`; saved as version 12 and persisted after reload. Two SKU reference images and supplier IDs remained visible; the extra image URL inputs were removed while their backing data/import mapping was retained. Real costs and ERP connected state were visible.
- Isolated ordinary-employee browser: recognition, manual-name protection, save/reload passed. API tests covered four product families, unknown-name review and cross-user access denial. ERP regression: 17 suites, 197 tests passed.
- zsq116 currently has two SKU rows but zero specification attributes. No confirmation, reservation, formal intake or fabricated attributes were performed for that record. zsq115 formal intake/file replay evidence below remains valid.

### WPS and Drive

- Existing WPS official bidirectional product-root mapping preserved. Cloud rename propagated to local. A new cloud-uploaded `MIWA_WPS云端新增验收_20261127.txt` automatically arrived in the real zsq115 directory; original and returned SHA256 both `7a1cd9416235abf2dc9af21d56213083ad056fff2f853e57b3018a1b97d652c8`. Existing six business files retained.
- Only Drive Desktop's product-root bidirectional mapping was disabled and saved. Other Drive settings/permissions and cloud files retained. A cloud-only acceptance file did not appear locally.
- Official rclone 1.76.0 uses the separately approved desktop OAuth client `MIWA Product Backup rclone`, owner info@miwa-happyhouse.com, existing product root `1XfPNNilejBCGOKG7pKDnuv3EK1dG_EJA`. Credentials remain outside Git in the private deployment directory.
- `copy-product-drive.ps1` implements local-to-Drive **copy**, never sync/delete/reverse download. Changed cloud copies are retained in `_MIWA_BACKUP_VERSIONS`; each run first makes an independent versioned local copy at `D:\MIWA-ERP\backups\product-files`. Two-minute minimum file age and temporary-file exclusions avoid recently changing/incomplete files. Mutex and IgnoreNew avoid parallel runs. Failures preserve receipts and retry on subsequent scheduled runs.
- Windows task `MIWA-Products-GoogleDrive-OneWay`: every five minutes plus current-user logon, limited privileges, hidden process. Requires the logged-in Windows session; unattended cold boot without login has NOT been verified.
- First actual copy exited 0, transferred 41 files / 28.437 MiB and retained 18 previous cloud versions. Independent local backup completed 20,264 files / 12.121 GiB outside both cloud roots. Subsequent scheduled run completed successfully. Seven zsq115 files matched remote checksums before the two later test files; their end-to-end result is recorded separately below when completed.
- Historical Unicode-equivalent duplicate filenames were reported by rclone (13 notices in one run). No historical names were deduplicated, deleted or renumbered. Script reports `copy-complete-with-warnings`; exit zero does not mean complete historical-tree parity.
- Google OAuth is now Production after saving the verified corporate privacy-policy URL and executing the explicitly authorized Publish action. Existing clients/domains unchanged. This is not Google scope/brand verification. A fresh same-scope Drive authorization is pending in a private configuration copy; active credentials have not been replaced. See cloud-recovery-acceptance-20261127.md and the unpublished legal draft.
- Scheduled run 21:13–21:16:47 JST completed with 20 historical duplicate notices across backup/copy logs. At 21:17:16, `rclone check --one-way` reports **9 matching files, 0 differences** for zsq115, including WPS-cloud-created and local-created acceptance files. The Drive-only file remains absent locally. This completes the real WPS → local → Drive flow without editing existing business file contents.
- Actual screenshots: `.local/formal-name-recognition-20261127.jpg`, `.local/formal-sku-no-url-20261127.jpg`, `.local/wps-cloud-zsq115-20261127.png`.

### Remaining acceptance / operational boundaries

- OAuth production publishing completed. Fresh production-issued Drive authorization callback remains pending; do not claim permanent-token acceptance before verifying it. AIONE-specific privacy supplement and service terms are drafted for administrator review.
- Ordinary employees' WPS cloud ACL/access and real Google logout/login were not re-verified in this run. Existing permissions were preserved, not broadened. An additional formal Google login tab remained loading; existing 86000 session worked.
- Network interruption and cold-boot recovery have not been physically tested. Retry configuration is present, but is not a substitute for those tests.
- No paid image generation, actual listing, outbound mail, purchase, 8080 change, historical SKU/code change, or cost-formula change.

### Current rollback

Stop `MIWA-Products-GoogleDrive-OneWay` before changing sync configuration. Keep independent `current`/`versions`, cloud versions and all business files. Do not reactivate Drive Desktop bidirectional product sync while rclone is active. Roll back AIONE release pointers to the retained frontend/backend, and ERP naming through the deployment plan's `--rollback` after validating its backup hash. Keep migration 0205, new business rows, generated files and connector receipts; never restore an old full database over new business data.

## Historical rollout evidence (superseded where CURRENT differs)

## Locked business contract

- Confirmation reserves the existing formal code and queues local materialization; draft does not create a folder. Formal ERP intake remains a separate action.
- One formal-code folder directly contains the existing product workbook, SKU workbook and reference files. No image subdirectories. No paid AI, listing or email authorization.
- Root and employee-prefix directory mapping are ERP-owned settings. User explicitly approved `zsq` → `86000占树全选品-zsq`; do not infer other mappings.
- WPS is the existing official bidirectional collaboration channel. Drive must become local-to-cloud copy only; no deletion propagation or reverse overwrites.

## Implementation

- `selection-product-files.js` reuses the leased ERP command queue, keyed by selection and content. Migration 0205 adds a command kind, without enqueuing historical selections.
- Connector requests ERP reservation/path validation before any folder write. It excludes market attachments, uses existing image fetch security checks, preserves supplier SKU IDs and persists SKU reference images.
- `product-file-store.mjs` publishes completed files exclusively, refuses source images with publish-ready filenames and retains differing existing files as conflicts.
- Immutable command cache outside cloud directories makes repeated XLSX generation safe across network retries.
- `miwa_ai.selection_product_files` owns configuration and verifies filesystem hashes through the read-only Docker product mount. Existing Item source-folder links may be filled only when empty and matching the same selection.
- The existing workbook renderer can populate the existing `快速数据录入.xlsx` layout, clears mapped sample values, preserves numeric zero, and explicitly forbids design/listing.

## Actual checks so far

- WPS 12.1.0.29690 has `D:\产品(Products)` configured for official bidirectional sync. Overview shows an error badge; details showed zero error files and recent successful files. New-product roundtrip is NOT yet verified.
- Drive 134.0.1.0 is logged in as info@miwa-happyhouse.com. Existing product root ID: `1XfPNNilejBCGOKG7pKDnuv3EK1dG_EJA`, under Computers. It currently propagates edits/removals. Existing client displayed 11 errors; not yet resolved.
- Added a shortcut to this same Drive folder in My Drive; no duplicate product tree was created. Windows exposes the shortcut as `.lnk`, not a writable directory, so it cannot yet implement the required one-way copy.
- Existing AIONE Google Drive API adapter exists, but this private product folder currently grants access only to its owner. A durable, root-scoped rclone/API configuration awaits the user's authorization choice.
- Three isolated test scripts pass: local write/concurrency/conflicts, complete flat bundle/retry cache, and PostgreSQL command queue/auth/lease/result/market-image isolation. These are NOT cloud or ordinary-employee formal acceptance.
- ERP shared intake regression: 17 suites, 196 tests pass with network disabled.
- ERP full backup: `20261127_192124-miwa-dev_localhost-*` (database, site config, public/private files).
- ERP configuration module installed. `zsq115` reservation validates against its approved folder. `zsq116` has no ERP reservation: no number or folder was invented.
- ERP native settings form verified in Chrome via global search `MIWA Folder Intake Settings`. Mapping and template fields display correctly; audit entry `0ktga8nb07` records the approved configuration. Screenshot: `.local/product-file-erp-settings.png`.
- Managed workbook updates now keep immutable prior bytes outside cloud directories and reject externally edited files; tests pass. ERP intake success schedules the formal-SKU refresh without another user step.
- Existing AutoDesign reader accepts the explicit ERP SKU column for manual rows without inventing supplier IDs. Targeted offline test and all 196 shared tests pass; deployed via the materials deployment plan.

## Production checkpoint — 2026-11-27 19:45 JST

- Cloud SQL backup `1795775449253`, description `product-files-before-f57a454`: SUCCESSFUL. Migration 0205 committed in a transaction with a 5-second lock timeout.
- Backend build `5c10c92b-2def-4377-9f35-baae88419192`: SUCCESS. Image digest `sha256:4f66d46306248d1a574f57784efded7c5e80b7438c687b8f706407cbe9b66026`. Candidate health verified database connected and migration 0205 before traffic promotion. Revision `aione-backend-current-00309-cam` now serves 100%; previous `00307-sas` retained.
- Immutable Windows connector release `connector-release-f57a454` is running through the existing production scheduled task. Private spool is `D:\MIWA-ERP\dev-secrets\miwa-erp-8081-production\product-file-state`. Previous task XML `product-files-task-before-f57a454.xml` and release `connector-release-b571be3` retained. Task remains logon-triggered; cold boot without interactive login is NOT verified.
- Only the explicitly authorized real record `xp261127014` / `zsq115` was enqueued for this acceptance. Command `7df7c4c1-ca51-495c-822f-3c7fd25b9b37` succeeded on attempt 1, state saved, ERP verified true.
- Actual folder `D:\产品(Products)\86000占树全选品-zsq\zsq115` contains six flat files: `zsq115.xlsx`, `SKU.xlsx`, three reference images, `aione-manifest.json`. ERP re-read SHA256 checks passed for every manifest asset. Item source folder is associated. No SKU or code changed.
- Existing AutoDesign material reader returned two actual formal SKUs with supplier IDs and no issues. Workbook explicitly says 禁止美工 / 禁止上架. No design or publication executed.
- Replayed the identical real file task using its immutable cache. All six files reported reused; no image fetch, regenerated code, duplicate directory or overwrite occurred.
- Google Drive browser shows all six files under existing employee tree, folder `1SO3svktHJLr70EmlBMCVUNtIxbnBcks2`. Sizes of the two workbooks and three images match local metadata. The connected metadata tool did not expose requested checksums, so cloud byte-for-byte verification is NOT claimed. Screenshot `.local/product-files-drive-zsq115.png`.
- Minimal existing-history status rendering commit `f31d8f5`: show verified local receipt, keep unverified cloud/automation statuses pending. Preview `dpl_GZLMaxmxAH5g4pQeBfbMTG4k3A39` READY; production `dpl_6PnSW7ygVErvs1NJcSDcrrHF3dSm` READY on existing domain. Reused all production source SHAs except this single file; previous frontend `dpl_F6NsZ7GGsj2p4tctnJccrZyuaBv9` retained.
- Formal AIONE browser login opened existing Google account chooser, but remains loading after account selection and one reload. Real signed-in status rendering remains pending; no auth changes were made. WPS web requires user login; desktop still shows its pre-existing sync error badge.

## Outstanding acceptance

- Configure and verify Drive one-way copy; stop only the old product-folder bidirectional mapping once replacement and rollback are ready.
- WPS actual upload/download roundtrip, authorized employee access, cloud checksums, offline/restart tests, independent versioned backup.
- AIONE status display and real administrator/ordinary employee browser regression.

## Rollback boundary

Do not restore entire databases over newly created business data. Roll back only release pointers/configuration and affected code. Keep generated files, cache and task receipts. ERP single-file deployment plan: `D:\MIWA-ERP\dev-secrets\miwa-erp-dev\deployments\product-files-20261127.json`.

Backend/connector and minimal status presentation are deployed. Cloud sync-direction configuration has NOT changed. Keep migration 0205 when rolling back code: removing its new command kind while receipts exist would be unsafe. Do not delete generated files or restore old databases over new business records.

