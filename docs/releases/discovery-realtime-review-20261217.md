# 商品发现实时认领 P0｜Review 与隔离 Preview 验收

基线：01159ae13c5740fba62fe1cc968a6b716b9a60f2。分支：fix/discovery-realtime-claim。
状态：待 Review；未合并、未发布。仅 Desktop Web；未改生产数据、员工权限、ERP、账号密码或资源配置。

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

## Preview 与发布边界、剩余风险

本报告的 Preview 是真实原页面 + 实际隔离数据库的浏览器验收，不是公网正式环境验收。现有 Vercel Preview 的 discovery 路由仍转发正式后端，专用候选后端目前只支持 selection-candidate；不能把该地址用于本次三员工写入验收，否则违反不改生产数据要求。没有擅自部署新后端或增加候选权限。
上线 Review 前仍须在获准隔离云端运行同一测试，实测 Vercel/Cloud Run 链路缓冲、正常公网 <1秒目标及负载；本地结果不能替代该项。仅前端 Preview 不能验证新后端 LISTEN/SSE。尚未满足生产发布验收条件，禁止直接合并或发布。
SSE 使用现有服务，会占用活动请求、每实例一条 PostgreSQL 连接并产生按量调用，未新增固定付费资源；需根据实际在线人数观察连接池余量/成本。先保持现有架构，不预配容量。
前端不能替代后端唯一认领检查；离线或重连期间显示状态延迟提示，竞争失败仍以服务器结果为准。
货号重复预校验及中文异常提示归入后续统一表单优化，本批不处理 hsj261217001、不启动其他业务。

参考：[PostgreSQL LISTEN](https://www.postgresql.org/docs/18/sql-listen.html)、[NOTIFY](https://www.postgresql.org/docs/18/sql-notify.html)、[Vercel streaming](https://vercel.com/docs/functions/streaming-functions)。


## 公网隔离验收准备补充（2026-12-17，尚未通过公网验收）

现有候选服务 aione-acceptance-api 当前 100% 指向 security-c5c8e930 修订版。控制台显示 1 vCPU / 1 GiB、并发 80、超时 300 秒、最大实例 2；本轮未改变这些设置。候选数据库凭证引用 aione-selection-candidate-password:2。尚未成功通过 Cloud Shell 读取配置快照，不能把控制台观察替代部署前机器校验。

已补充但尚未部署的隔离链路：PR262 固定 Preview 分支 → Vercel bridge → 现有候选服务 realtime262 零默认流量 tag → aione_selection_candidate 库与同名受限角色 → test_realtime_pr262 schema。仅允许 discovery workspace 与 auth session/logout；其他 API、编码绕过及缺少隔离响应标识一律拒绝，没有生产回退。生产模式及其他候选分支原路由保持不变。

候选夹具复用正式认证/商品发现服务及迁移，在独立 schema 中建立三个合成身份，使用最多 8 小时的随机会话。只传会话 SHA256，原 Cookie 不提交 Repo、不写日志；没有账号密码、对外登录或会话签发接口。撤销会话不会在实例重启时恢复。该修订版不挂载选品/ERP接口；原候选修订版保持原流量与功能。生产数据库、真实人员和商品不参与。

连接池复用原有 max=3，没有增加池或提高连接数。SSE LISTEN 占一条连接；发现事务内身份复核另申请连接可能造成并发饥饿，已改为复用同一事务连接，全部会话/员工状态校验保留。三会话、两后端实例在 max=3 下通过认领、取消认领、唯一赢家、幂等、断线重连、45秒轮换和失效会话检查。本地两次测量 67/52ms、70/51ms（认领/取消），不是公网结果。

未保存同款链接及输入焦点在其他员工认领触发重绘时保留，已增加真实浏览器断言。原商品发现闭环、手机/PC/手动统一接收、认证服务及 HTTP 安全回归通过。候选真实 schema/三身份/注销/重启不恢复会话测试、真实代理隔离测试、Type Check、相关 Lint、22项治理检查通过。

新增验收命令：

~~~sh
node scripts/test-realtime-acceptance.mjs
node --experimental-vm-modules scripts/test-selection-bridge-boundary.mjs
# 仅使用私有临时合成会话文件，固定隔离 Preview；不允许正式员工凭证。
AIONE_REALTIME_SESSION_FILE=/private/synthetic-sessions.json node scripts/test-realtime-public.mjs
~~~

公网脚本记录五次认领/取消耗时、三个独立 BrowserContext、卡片/列表/待认领数量/批量资格、并发唯一事件与工作记录、未保存输入、两次 SSE 轮换、断线及注销恢复、隔离标识、运行修订版和池余量；结果与截图写入 preflight-output。没有实际运行前不得填写公网耗时或通过结论。

部署脚本 infra/gcp/acceptance/deploy-realtime-review.sh 只更新既有候选服务、保留默认流量并设置专用 tag；执行前后核对资源/SA/连接/流量，绝不创建 IAM、服务或扩容。脚本尚未执行。当前 Cloud Shell 已两次报告没有有效身份凭证；重连及刷新后仍需 Google 终端授权。已向经营者说明，不能绕过身份认证。

**最终 Review 暂不通过**：公网端到端、<1秒实测、云端连接余量/稳定性和按量费用仍待验证。当前只完成本地与隔离路径准备，PR 继续 Draft，禁止 merge main / 生产发布。恢复终端授权后继续现有任务，不启动下一批业务。
