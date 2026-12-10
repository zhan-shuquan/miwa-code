# 正式数据与回滚审查

状态：上线准备，未授权执行生产切换。此文件不是验收通过证明。

## 核实的技术基线

- GitHub `refs/heads/main` 只读远端核对为 `74e01a6305374cba6406a06d137f58ba7c86846a`。
- 本地 `main` 仍为更早的 `fbddca9188fa71471056337a743ff47b28520146`，不能用于本次差异或回滚基线；未修改该本地引用。
- 候选 `f26520aa8b80f22f686052ef995e0717aa66ca87` 相对远端稳定基线领先 50 个提交、落后 0；完整差异 209 个文件、10677 行增加、559 行删除，`git diff --check` 通过。
- Vercel 正式域名别名核对归属 `dpl_HDFT1DJJnXxd6hUwpVb9voLzJvG7`，提交 `afad2836520bd3bbdeccfd524dd2aeea1d6a2a4b`；不是最新候选提交。
- 2026-12-10 认证补丁发布前实际 100% 流量为 `aione-backend-current-canonical-e5593c`。`aione-backend-current-00379-jab` 只是 latestReadyRevision，不能当作正式流量基线。
- 经经营者单独批准，本次仅认证来源补丁已切换到 `aione-backend-current-auth-origin-188c3c`；镜像 `sha256:8157cc4f501995ff179993fecd338586b0ec47a456914ed1cbe917160369d2bc`。以实际在线镜像为基底，配置断言确认除镜像及精确 AIONE_AUTH_ORIGINS 外，实际运行参数、密钥引用和服务账号一致。未执行业务发布、迁移或 ERP 修改。

## 数据保护与迁移判断

目前 API 只读盘点为未归档 63、归档 11 条选品记录。该计数是原接口范围，不代表每条资料质量已经核验。既有发现记录、选品编号、发现人、原始选品人、负责人、SKU、附件、事件及 ERP 回执全部保留。

本次默认不迁移业务记录：正式库已有对象继续原地使用。独立验收库中的合成记录、合成员工及隔离 ERP 编号禁止进入生产。若发现其他历史有效数据来源，必须另列来源 ID、目标映射、冲突与幂等规则，不以整库复制代替审查。

相对稳定 main 只有 `0210_product_discovery.sql`、`0214_device_authorization.sql` 两个新增迁移。前者依赖 `product_opportunities`，后者依赖 `people`、`aione_activation_invitations`。正式手机链路已经运行不能代替迁移账本核对。先只读读取 `schema_migrations` 和目标表结构，存在但缺账本的表须比较结构，不能直接补记为已迁移。

禁止直接运行通用 `scripts/migrate.js` 作本次生产升级：它会遍历所有未登记迁移，范围可能超过这两个文件。最终申请必须列出实际需要执行的文件、前置结构、执行顺序及事务边界。

## 应用回滚步骤（待经营者批准执行）

1. 在任何发布前保存正式 Vercel deployment、Cloud Run 全部流量分配、镜像摘要及不含密钥值的配置差异。变更期间停止新的选品确认入口；不得删除待处理 ERP 任务或擅自停改生产 ERP。
2. 前端恢复已核实的 `dpl_HDFT1DJJnXxd6hUwpVb9voLzJvG7`。通过现有 Vercel 项目的回滚操作恢复别名，不重新构建旧源码，不更改认证保护。
3. 若发布前流量快照确认为单修订 100%，后端可使用下面命令恢复；若为多修订分流，必须按快照恢复完整权重，不能直接套用命令。

```sh
gcloud run services update-traffic aione-backend-current \
  --project=miwa-aione --region=asia-northeast1 \
  --to-revisions=aione-backend-current-auth-origin-188c3c=100
```

4. 用正式账号只读确认原页面、对象归属、编号、SKU、附件和既有业务记录仍可访问，核对新提交是否保留。待经营者批准恢复写入后再做正式保存检查。
5. 数据库不执行破坏性 down migration，不删除新增表，不恢复旧快照覆盖线上。发现数据问题先限制相关写入，在新隔离目标恢复备份，形成差异清单后申请修复。

若回滚的对象是本次认证补丁自身，则恢复 `aione-backend-current-canonical-e5593c=100`，同时候选登录将再次被旧来源策略拒绝。不得恢复 00379 或使用 latest 指代稳定基线。

## 尚未满足的证据

- 正式迁移账本、结构及关系完整性实际只读核对。
- 正式库自身的备份可用性与恢复演练；独立验收库的两次成功恢复不能替代。
- 最新候选前端的 86000 云端完整业务复验。
- Drive 出站真实复制、远端哈希和原页面回显；代码回归已通过不等于云端通过。
- 正式连接器仍依赖既有 Windows 任务；候选云端常驻不代表生产已经迁云。正式 ERP 目标及运行安排须单列审批。

只有这些证据明确后，才能提出完整上线申请；未合并 main、未修改生产 ERP、未群发邮件。
