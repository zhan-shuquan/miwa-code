# PR #263｜SSE 发布中断及来源校验定向 Review

日期：2026-12-17（日本时间）。基线：`415974219357693bb5880b6e3f2a9b49e04cf61d`。
分支：`fix/discovery-sse-origin`。仅提交 Review；未合并、未部署生产。

## 依据与范围

遵循 AGENTS.md、[统一建设标准 V1.0](../standards/unified-construction-v1.md)、[商品发现 CURRENT](../product/discovery/current-closeout-20261212.md)。复用现有 Realtime Business Sync、原生 EventSource、Vercel bridge、PostgreSQL LISTEN/NOTIFY及隔离服务；不新增业务对象、API、数据迁移或资源，不改认领规则、UI、员工权限及ERP。

## 根因与此前判断纠正

Vercel 发布现场日志（以下为UTC，日本时间加9小时）：

- 06:00:25、06:00:59、06:01:17，页面 SSE 返回404；当时新前端已发布，后端仍为不包含SSE路由的旧版本。
- 06:03:59，新后端才切换流量。
- 06:05:33，403对应排查时直接新开标签访问SSE地址；不能以此替代原页面 EventSource 请求证据。该旧请求的完整来源头未保留，不声称已查清其具体拒绝头。

原生 EventSource 遇到404会进入CLOSED。旧客户端仅显示重连并重新读取状态，没有重建已关闭连接，因此后端就绪后页面仍无法恢复实时同步。旧代码真实Chrome测试在6500ms内不能恢复；同一测试应用本次修复后通过。

对保留的零流量正式候选修订进行了不带真实会话的只读检查：正式Origin＋same-origin返回401（来源检查通过，登录检查拒绝）；同Origin＋cross-site返回403（正确拒绝）。本次公网隔离链路也验证合法来源200及非法来源403。证据不支持“必须放宽正式来源白名单”的结论，生产认证和来源校验代码均保持不变。

## 最小修复

- 仅对原生 EventSource 的CLOSED状态以1秒起、上限30秒退避重建；CONNECTING继续使用浏览器原生重连。
- ready重置失败计数；卸载清理重建定时器；401/403状态读取失败或auth-required仍停止连接。
- 只同步读取状态，不执行认领命令，不产生业务事件或工作成果。
- 隔离验收配置额外允许本修复分支的一个固定Preview来源，严格绑定原有realtime262候选标签；生产不启用该验收路径，无生产回退。
- 现有CI增加真实浏览器404恢复回归，保留全部原检查。

## 实际验收

代码部署SHA：`65ad541a5d31179ceadb8f050933842b1fd49c91`。之后仅补充测试及本报告，不改变已验收运行代码。

- Vercel Preview：`dpl_2Jgcm7Ai9dmi9RLtw3oTES4Pphug`，固定分支来源 `https://miwa-aione-test-git-fix-discover-7c6463-info-64613987s-projects.vercel.app`。
- Cloud Run：`aione-acceptance-api-rt262-65ad541a5d31`；Cloud Build `b2e9f204-022d-4ba9-905c-9e702932b597` 成功。
- 实际后端连接库及角色均为 `aione_selection_candidate`，Schema `test_realtime_pr262`。连接池max=3,total=2,idle=1,waiting=0。
- 经真实Vercel代理：同源有效会话200；错误Origin、cross-site、null Origin均403；无会话401；响应均携带隔离标记与目标revision。
- 真实Chrome加载原App Shell商品发现路由，首个SSE请求注入404后，自动恢复真实公网隔离SSE至connected，不手动刷新。拦截记录中生产请求为0。
- 本地原生浏览器：404恢复、失效会话停止重建、卸载取消重建均通过。
- 实际bridge测试：两个获准Preview分支仅路由隔离服务；未许可API、缺失隔离标记均关闭失败；生产路由保持原样。
- 未重跑已通过的完整三会话并发、认领速度及业务写入测试；本轮没有创建商品或执行认领。

机器可读公网证据：[realtime-origin-public.json](evidence/pr263/realtime-origin-public.json)。

## 清理及数据保护

实例 `miwa-aione:asia-northeast1:aione-pg-dev` 内仅使用独立库 `aione_selection_candidate`，没有访问正式业务记录。

- 临时授权前确认候选角色数据库CREATE=false；仅Schema USAGE/CREATE=true。
- 清理前合成人员3、合成会话3、商品发现记录0、业务事件0。
- 先撤下realtime262标签，原候选 `aione-acceptance-api-security-c5c8e930` 100%流量及其他标签保留。
- REVOKE后USAGE=false、CREATE=false；随后仅DROP专用测试Schema。确认Schema不存在、数据库CREATE仍false。
- 前后其他Schema名称及ACL逐字比较一致。
- 已关闭本次127.0.0.1:15463临时数据库代理，删除本地原始合成会话文件及终端会话hash输入文件。证据不含会话token或数据库密码。
- 正式前后端、真实员工权限、数据库业务记录、ERP及正式域名均未修改。

## CI与Review边界

运行代码提交65ad541a：认证CI（含新增原生浏览器恢复测试）、导航、CURRENT、受控数据库检查等通过；后端Type Check、语法、实时同步Lint、bridge边界均通过。

后端CI run `49991154294` job `154094856547` 在原有 `test-excel-dependency-compatibility.mjs:38` 失败：实际单元格为“商品资料-599”，流式读取的表名成为“���品资料”，导致断言失败。该文件及依赖未被本PR修改；保留门禁及日志，不按通过处理、不扩大本轮至Excel业务修复。最新提交的CI状态以PR检查为准；若该门禁仍失败，属于合并阻断，不能宣布全部CI通过。

本次定向SSE修复和隔离公网验收通过，可进行技术Review；不等于生产发布验收。生产仍保留回滚版本（前端 `dpl_4eW47PFYKvtdM2effSrZ5kQPjuyA` / `16575dff39b7af2bb9ad825a384a76c17ae3299b`，后端 `aione-backend-current-00400-hap`）。后续如获准发布，应先使后端路由可用再切前端；本轮不执行生产发布。
