# 正式 AIONE 数据隔离恢复验证 — 2026-12-10

状态：实际通过。此结果不是正式部署批准，也不代表全部业务验收完成。

经营者批准只读导出正式 AIONE 数据，在候选虚拟机独立恢复，仅核对结构、数量、关联。未访问生产 ERP，未覆盖任何现用数据库，未新增生产权限。

## 来源及方法

- 来源：Cloud SQL `aione-pg-dev` 的 `aione` 数据库；现有获准身份。
- 使用只读、可重复读事务导出一致性快照；同一快照记录逐表数量及结构。
- PostgreSQL 18 官方镜像固定摘要：`sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35`。
- 导出文件 34,651,573 bytes；SHA-256 `7a7384ab6ae08ea503dc44a262e0e894ce36036e40da30a57c7df3058a851be0`。
- 候选 VM 独立容器 `aione-formal-restore-review-20261210-r2`，网络模式 `none`，无端口映射。
- 使用全新数据目录与数据库 `aione_restore_check`，不挂载现有数据库目录。候选应用没有连接配置或访问入口。

## 实际结果

终端返回 `FORMAL_ISOLATED_RESTORE_PASS`：

- 84 张 public 表：逐表记录数量完全一致。
- 1,078 个字段：名称、类型、可空性完全一致。
- 1,092 项约束：定义及验证状态完全一致。
- 商品发现与选品关联断链数量：0。
- `sourceWrites=false`、`publicPorts=false`、`productionERPTouched=false`。
- 检查完成后已停止恢复容器。私有导出和结果保存在 VM 的 root 专用目录，未上传 Repo。

首次演练因 PostgreSQL 18 在降权后无法创建挂载目录内的数据路径而失败。修正为从固定镜像解析 postgres UID/GID，仅调整全新恢复数据目录的属主；外层导出目录保持 root/0700。第二次用新容器、新目录完成验证，未复用失败数据目录。

## 边界

这是当前正式数据的逻辑导出恢复测试；不是对 Cloud SQL 托管备份或时间点恢复的实操验证。已有托管成功备份和 7 天 PITR 配置另有只读核验记录。

脚本：`infra/gcp/acceptance/export-approved-formal-restore.py`、`infra/gcp/acceptance/verify-approved-formal-restore.py`。脚本为本次授权的特定目标设置防误操作断言，不作为任意生产数据库迁移工具。
