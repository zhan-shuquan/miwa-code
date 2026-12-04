# 统一12之家与通用工作之家｜Preview验收

日期：2026-12-04（日本时间）。状态：分支实现，等待人工验收；禁止本轮合并与生产发布。

## 范围与基线

- 分支：`fix/unified-platform-homes-preview`，基于main `b46ebd459da59695d26a22c5d113cc89e039c2bd`。
- 复用HOME_REGISTRY、ROUTE_REGISTRY、App Shell、现有工作母版及`GET /api/v1/work-home`。
- 无生产后端业务逻辑、数据库迁移、ERP角色、员工授权、邀请或登录凭据变更。
- Preview：`http://127.0.0.1:8765/preview`，仅绑定本机；固定隔离数据库`aione_selection`（15432）。四个档案是角色模拟夹具，不是员工本人生产会话。

## 已实现

1. `js/config/selection-navigation.js`：12之家及已登记子路由不再取决于选品池manage；邀请管理仍独立读取能力接口，失败时关闭管理能力。
2. `js/miwa-system.js`：移除工作根路由的selection-work-home接管；工作页复用既有母版；等待商品页异步加载，拒绝访问时替换旧页面并提供返回入口。
3. `index.html`：停止加载`miwa-work-home-v3-bridge.js`。该旧脚本的MutationObserver会二次改写侧栏，并将“我的工作”换成本地选品草稿页。保留旧文件及本地草稿数据，不做删除或迁移。
4. `js/config/sidebar-registry.js`：移除选品专用工作台侧栏覆盖。未接入独立工作管理授权的批量安排入口保持关闭，不能通过新导航取得此操作权。
5. `js/pages/miwa-work-home.js`：工作首页显示本人相关工作，手册保留在显式section链接；读取失败显示错误，不再回退本地示例工作。
6. 新增导航与工作页CI。补齐隔离认证测试的metadata字段，并让两项回归脚本接受已有安全测试端口/快照参数。

## 四类身份验证

| 隔离档案 | 12之家导航 | 通用工作首页及本人记录 | 选品业务边界 | 邀请管理夹具 |
|---|---|---|---|---|
| 86000角色 | 通过 | 通过 | 保留管理授权 | 有 |
| 86004角色 | 通过 | 通过 | 保留当前管理授权 | 无 |
| 86009角色 | 通过 | 通过 | 保留研究/收集，无管理授权 | 无 |
| 无选品权限员工 | 通过 | 通过 | 选品API返回403，页面明确提示，可返回工作之家 | 无 |

- 四类档案经现有密码校验和ERP资格检查生成隔离会话，不伪造认证来源；均验证私有工作不跨员工泄露。
- 浏览器实际检查四类工作首页、86009“我的工作”、86000/86004商品入口、无选品权限拒绝提示和返回工作。财务之家为现有“内容待建设”入口，不代表已有财务功能或数据授权。
- 邀请管理Preview返回值是角色夹具；本轮没有再次操作正式ERP权限或发送邀请。

## 已通过自动回归

- 导航：12之家、四类身份、子路由、未知路由、能力请求延迟/失败、邀请管理独立判断。
- 工作母版：统一装载、本人范围、无样例回退、403替换残留内容、过期路由错误不覆盖新页。
- `test-platform-preview.mjs`：45项HTTP断言，四类身份与私有工作隔离。
- `test-platform-selection-flow.mjs`：草稿、主图、确认、编号回执、提交建档、重复提交幂等、结果回执；确认发布/邮件均关闭。编号和建档回执由隔离Connector模拟，无真实ERP写入。
- `test-selection-pool.mjs`：51项，真实工作簿解析、去重、认领并发冲突、隔离与权限。
- `test-selection-pool-v2-integration.mjs`：收集/认领/交接重试、原始资料、单一待办及阶段统计。
- `test-workspace-v2.mjs`、`test-launch-final-api.mjs`：默认值、手工货号与简称、备注与辅助信息保存、零值、未验证货号提交阻断。
- `test-selection-sku-isolated.mjs`：xlsx/xls/csv导入保存回读、跨员工读写404、旧版本409。
- `test-sku-unified-confirmation.mjs`、`test-selection-specifications.mjs`：统一SKU确认与排除项保留。
- `test-selection-files.mjs`：12项文件与导出检查；`test-image-intake.mjs`：原图哈希、传输恢复、失败保留、权限隔离、SSRF阻断。
- `test-selection-provenance-api.mjs`、`test-selection-provenance.mjs`：原始选品人/负责人、20并发编号、8重复请求、东京日期边界。
- `test-selection-defaults.mjs`、`test-selection-assessment.mjs`、`test-profit-scenario.mjs`：默认值、判断、利润试算与数据保留。
- `test-numbering-unassigned.mjs`：手工/自动货号、原始选品人、失败修复、回执和文件任务幂等。
- `test-post-intake-operations.mjs`：建档后运营字段、身份/SKU锁定、无额外ERP任务、越权与版本冲突。
- `test-employee-auth-business.mjs`：密码会话、记录/附件隔离、伪造身份拒绝、提权拒绝、撤销会话。
- `test-selection-owner-policy.mjs`、`test-connector-recovery.mjs`、`npm run check`、语法检查、`git diff --check`。

## 限制与待验收

- 旧`test-selection-workspace.mjs`尝试运行后在test-employee缺少ERP编号档案处停止；该旧脚本还直接由草稿提交，早于当前确认/编号流程。未将其记为通过；现行链路由新增完整隔离流程及上述已有专项覆盖。
- 本轮没有在正式ERP建档、写入正式Drive、发送邮件或发布乐天商品；这些不能标记为生产端到端验收通过。
- 12之家统一的是平台定义和入口；现有未建设之家仍显示待建设，未新增业务功能。工作收藏/学习等原有未完成能力不作为本轮已实现成果。
- 待用户确认：四类角色的导航/工作页是否符合统一平台要求，以及大促后的合并与发布窗口。生产账号验收仍需在获准发布后完成。

## 复现

使用已存在的本机隔离Postgres；设置`AIONE_TEST_DB_PORT=15432`、`AIONE_PLATFORM_PREVIEW=1`、`AIONE_CONNECTOR_TOKEN=isolated-connector-test-only`及`AIONE_TEST_SNAPSHOT_PATH`为经过审核的本地ERP参数快照，再运行`backend/scripts/selection-preview-server.mjs`。

利润/识别测试复用`backend/src/services/erp-cost-runner.py`，测试时仅绑定127.0.0.1:8755，并按快照固定规则哈希。不要启动正式ERP Connector。测试数据、快照和密码不进入Repo；四类档案随机测试密码仅存于隔离进程/数据库。
