# 商品发现与选品正式应用发布

经营者已批准合并 PR #243、发布正式前后端及 86000 原页面核验，异常按现有方案回滚。生产 ERP 写入、员工权限变更、邀请邮件明确不执行。

## ERP 写入暂停

发布检查发现 `AIONE_FORMAL_ITEM_INTAKE=0` 会走测试提交语义，不能用来表示生产暂停。因此新增 `AIONE_SELECTION_ERP_WRITES_ENABLED=false`：服务端拒绝 confirm/submit；连接器两个 claim 接口保留认证但返回空任务；停止正式编号及商品/报告资料任务入队；原有队列不删除、不标成功。运行配置同步禁止前端 finalization。参数缺省保持已有候选验收行为，不修改已确认业务定义。

正式发布必须同时配置 `AIONE_SELECTION_RELEASE_MODE=production` 与 `AIONE_SELECTION_ERP_WRITES_ENABLED=false`，保留原正式数据库、密钥、身份、认证来源及其余参数。禁止以候选参数替换正式配置，不执行通用数据库迁移。

## 本次增量检查

- `test-selection-erp-write-pause.mjs`：两类 claim 仍要求连接器身份，暂停时空返回；confirm/submit 返回 403，无业务写事务；编号/商品及报告文件不入队。
- 本地独立数据库运行原 `test-selection-release-business.mjs`，同时设置 ERP 暂停：原页面真实账号会话保存刷新、本人归属、跨账号拒绝及撤销后拒绝通过。测试中的越权错误是预期负向用例。
- 原 release runtime、部署隔离与 bridge 检查通过。

## 发布记录

待执行实际切流与 86000 正式原页面核验；本文件不提前声称发布成功。既有完整工程和业务证据见 final-launch-review-20261210.md。

回滚基线：正式 Vercel `dpl_HDFT1DJJnXxd6hUwpVb9voLzJvG7`；正式 Cloud Run 切换前再次读取实际流量，预计 `aione-backend-current-auth-stable-candidate`。不恢复数据库覆盖线上数据。ERP、权限、邮件待另行批准。
