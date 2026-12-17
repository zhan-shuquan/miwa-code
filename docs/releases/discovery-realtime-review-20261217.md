# 商品发现实时认领 P0｜Review 与隔离 Preview 验收

基线：01159ae13c5740fba62fe1cc968a6b716b9a60f2。分支：fix/discovery-realtime-claim。
状态：公网隔离验收通过，待最终 Review；未合并、未发布生产。仅 Desktop Web；未改生产数据、员工权限、ERP、账号密码或正式资源配置。

## 实际根因与复用

原 intake-client 只在进入页面和本人命令后读取 sources，没有跨员工状态同步。notification-store 是本地通知存储，不能广播不同员工会话。
原 content-intake-service 的 discovery-write PostgreSQL 事务 advisory lock、owner 检查及幂等请求已经提供唯一认领保护。本次保留这些逻辑；旧按钮可点击不等于数据库允许第二人成功认领。未对真实 FX261217009 执行命令。
沿用 CURRENT 商品发现对象、操作记录和 workSessions；卡片与列表继续由同一 workspace 生成。批量组件增加可选 canConfirm，默认仍等于 canSelect，其他使用方不变。

## 最小技术方案

1. 认领/取消认领原事务内调用 pg_notify；只有 COMMIT 后才送出，失败/回滚与幂等重放不会新增通知或工作记录。
2. 每个后端实例/连接池共用一个 LISTEN 连接，支持多实例；首次并发订阅必须等待 LISTEN 完成。
3. GET /api/v1/discovery/workspace/events 使用现有 HttpOnly 员工会话。仅内部 employee/manager，拒绝匿名、外部与手机提交凭证；保留 Origin/Fetch Metadata 检查。通知仅表示 discovery.claim 状态需重取，不传商品或人员资料。
4. 浏览器使用 SSE，收到 ready/invalidate 后串行合并获取已有 sources API，统一刷新卡片、列表、认领时间、待认领数量和批量资格；无定时业务轮询。未保存同款链接保留。
5. 先 LISTEN 再 ready，再取权威快照，覆盖首次订阅及断线缺口。不重放业务命令，无第二套事件/工作成果。
6. SSE 45 秒主动轮换（现有 Vercel 上限 60 秒）；heartbeat 10 秒并重验身份，每次业务推送也重验。断线用 EventSource 重连；状态加载暂时失败仅重试该次同步。失效会话关闭并清除页面数据及添加操作。
7. Vercel bridge 透传 SSE，禁止缓存/转换，flushHeaders 并 await pipeline，客户端断开会终止上游流消费。

新增公共能力：后端 services/realtime-business-sync、http/realtime-business-sync；前端 js/services/realtime-business-sync。本批只接入 discovery.claim。不新增表、迁移、消息中间件、收费资源或生产权限。
LISTEN/NOTIFY 不是持久事件队列；历史与成果继续以原数据库为事实源。失联期间靠重新取快照恢复，不把传输通知作为绩效事件。

## 实际验收与可复现方式

使用现有本地隔离 PostgreSQL、随机 test_realtime schema、3 个独立 Chromium BrowserContext、合成 86000/86001/86009 员工身份及两个后端实例。加载现有完整 index.html App Shell 的商品发现路由，不构建第二套页面。与正式员工会话和真实商品完全隔离。

- 三会话卡片/列表认领与取消认领自动同步，测量从发起点击到全部三会话 DOM 更新。本地一次结果 71ms / 41ms；不作为公网或生产网络性能结论。
- 三身份同时请求只一人成功；他人处理权被拒绝；认领/取消/重认领历史保留。
- 全部待认领数量同步；其他人已选批量资格自动移除。
- 断网后变更状态，再连网自动回显；45秒流轮换后继续自动同步；无手动刷新。
- 幂等重试不增加业务事件或工作会话；匿名/跨站拒绝，注销会话断开且清除旧数据。
- 事务 COMMIT 前及 ROLLBACK 后不推送；并发首次订阅无 ready 竞态；专用测试 LISTEN 连接故障后恢复。
- 真实代理函数逐块转发 SSE、先发首块后结束，完成前保持处理函数存活；后端 npm run check 通过。
- 原商品发现编号、并发保护、同款关联、导入完成、软删除/撤销及工作历史测试通过；原手机/PC/手动接收共享链路回归通过。
- Type Check、改动文件 Lint、22 项治理测试及标准校验通过。保留全部现有 CI、Aside VERIFY 与历史测试。

命令（backend 工作目录）：
~~~sh
node scripts/test-realtime-business-sync.mjs
CHROME_PATH=/path/to/chrome node scripts/test-discovery-realtime-browser.mjs
node scripts/test-discovery-closeout.mjs
node scripts/test-discovery-workspace-integration.mjs
node --experimental-vm-modules scripts/test-selection-bridge-boundary.mjs
~~~
浏览器验收 JSON 与三会话截图写入 preflight-output，CI 作为独立 artifact 保留。测试清理仅随机测试 schema。Windows 默认使用已安装 Chrome；CI 使用 google-chrome。

## 公网隔离验收结果（2026-12-17，日本时间）

**本批公网验收通过，具备提交最终 Review 的条件；仍未获准合并或生产发布。**

实际测试代码：`2587da261ffc32da134e959c3ed124885a7b7469`。其后仅补充失败取证和本报告，不改变运行功能。
- Vercel Preview：`dpl_EuA262wLs2a7XgsVqdtztMbnoPJZ`，Git SHA 如上，READY，函数区域 iad1。
- Cloud Build：`433f4fcf-1d41-418b-b1f1-9e1144a1f5f9`，SUCCESS，2分52秒。
- 候选修订版：`aione-acceptance-api-rt262-2587da261ffc`，区域 asia-northeast1。
- 镜像 digest：`sha256:6579f14076912f4b5e5d856518636748deee3fee272a97d5e4a9a40f4f427ab0`。
- 链路：固定 PR262 Preview → Vercel WIF bridge → 候选服务 realtime262 tag → `aione_selection_candidate` 数据库/同名受限角色 → `test_realtime_pr262`。
- 正式数据库 `aione` 与候选库共用已有 `miwa-aione:asia-northeast1:aione-pg-dev` 实例，属于数据库/角色隔离，不宣称独立物理实例。没有正式数据访问或生产连接回退。

三个独立 Chromium BrowserContext 使用合成 86000/86001/86009、短期随机 Cookie 和正式认证服务；进入现有 index.html App Shell 商品发现路由。不是实际员工登录，也不是三张共用会话的标签页。原始 Cookie 从未提交 Git 或日志，测试后销毁。浏览器拦截器禁止正式域名/正式后端请求；实际生产请求数为0，业务响应均携带专用 schema 标识。

### 同步实测

测量口径：点击操作开始，到全部三个会话的页面状态更新完成，包含公网命令及状态重取；不是仅测数据库 NOTIFY，也没有扣除网络耗时。

| 轮次 | 认领 | 取消认领 |
|---|---:|---:|
| 1 | 850 ms | 851 ms |
| 2 | 867 ms | 950 ms |
| 3 | 850 ms | 850 ms |
| 4 | 867 ms | 833 ms |
| 5 | 883 ms | 850 ms |

10次均低于1000ms；最大950ms。该样本证明本次正常公网条件达标，不承诺所有地区/网络均小于1秒；距离阈值余量50ms，后续实际负载需观察。本次不扩大部署区域或资源。

完整运行102秒，通过：
1. 认领/取消实时更新卡片、列表、认领人及时间、待认领数和批量资格。
2. 三会话同时认领仅一个成功；业务事件及工作会话只新增一份。
3. 断网期间状态变化，恢复网络后自动获取权威状态，无需刷新。
4. 两次45秒 SSE 连接轮换后继续收取更新。
5. 幂等重试不重复生成工作记录/事件。
6. 其他员工操作后，未保存1688同款链接及输入焦点保留。
7. 合成员工注销后会话失效，SSE关闭，页面清除旧业务内容。
8. 身份和诊断响应全部来自隔离库/schema；无生产请求及页面 JavaScript 异常。

原始结果：[JSON](evidence/pr262/realtime-public.json)；截图：[86000](evidence/pr262/public-realtime-86000.png)、[86001列表](evidence/pr262/public-realtime-86001.png)、[86009批量](evidence/pr262/public-realtime-86009.png)。

### 连接与按量资源影响

保持已有1 vCPU/1 GiB、并发80、超时300秒、最大实例2、无最低常驻实例配置，未扩容。复用原 max=3 连接池：开始 total=2/idle=1/waiting=0，结束 total=3/idle=2/waiting=0；一条 LISTEN，另两条可供业务请求。没有增加第二个连接池。并发事务身份复核复用当前事务连接，避免再借连接造成饥饿。

本次102秒及两轮连接轮换属于短时稳定性验证，不冒充全天或大规模负载验收。没有新增固定收费资源；既有 Cloud Build、镜像存储、Cloud Run 活动请求、Vercel 函数和网络仍可能产生按量费用，本次未取得账单归因，不能宣称测试零费用。
SSE保持活动请求；45秒轮换约80次连接/员工小时，另有心跳及状态读取。Cloud Run按实例活跃CPU/内存计量，Vercel还涉及函数内存时长/调用，不能简单把员工人数乘成本。参考：[Cloud Run计费](https://cloud.google.com/run/pricing)、[Vercel Functions计费](https://vercel.com/docs/functions/usage-and-pricing)。当前不提前扩容。

### 最小授权与已完成回收

第一次候选启动因候选角色无数据库 CREATE 而失败，未写入其他业务表。修正为运行时只检查预置 schema，禁止自行创建 schema。经营者随后明确授权专用 schema 的 USAGE/CREATE。
执行前验证：实例、数据库、数据库所有者为 aione_app、候选角色非超级用户/无建库建角色复制权限、候选和正式数据库 CREATE 均为false。只在候选库新建专用 schema；其他 schema ACL 全量比较保持不变。

测试后已完成：
- 移除 realtime262 tag，保留原候选默认流量100%指向 `aione-acceptance-api-security-c5c8e930`；closeout70/stable70原标记保留。
- 保存专用表数量证据后，撤销 USAGE/CREATE 并断言均false，再删除本次专用 schema及测试数据。
- 清理前专用 schema有3个合成人员、3个会话、2条发现、21条业务事件、21条幂等请求、0条选品。均为本次合成资料。
- 在同一清理事务中比较 schema外对象清单和全部其他 schema ACL，均未改变；候选数据库 CREATE仍false。
- 原始临时会话文件已删除。测试镜像/零流量修订版保留为技术证据，不新增常驻实例。
- 撤下后Preview诊断为502 `aione_bridge_upstream_failed`，证明继续fail-closed；不是正式业务故障。测试入口现已关闭，报告不把该入口作为可供员工使用的链接。

### 工程检查、限制及 Review

被测2587da26的11项GitHub CI全部SUCCESS；Type Check、相关Lint、真实隔离schema测试、代理隔离/安全测试、本地双后端三会话、原发现闭环及认证回归已通过。保留所有现有CI、Aside VERIFY及历史测试。
构建尚未就绪时第一次浏览器运行未进入页面、无业务写入；就绪后完整重跑通过，保留这一事实，不计入成功样本。

**最终结论：本批隔离公网功能及1秒目标通过，可供Review；不自动合并。** 仍需经营者/Review批准才可部署生产。短时样本不代表长期容量承诺；50ms时延余量及真实员工网络差异为后续上线观测事项，不通过新增资源或扩大范围预处理。当前未修改正式域名/运行配置/员工权限/真实数据/ERP，未新增收费资源，未启动下一批业务。
