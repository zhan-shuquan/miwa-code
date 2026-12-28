# PR #279 确认 A 执行记录

日期：2026-12-28（JST）。本文件追加记录，不覆盖原验收记录。

## 授权边界

经营者已确认独立候选资源准备、7 天保留、税前增量预算 US$40，创建前东京预测不超过 US$30；仅合成数据、最小权限，到期允许停用但不删除。构建、服务 bootstrap、前端暂存、候选执行分别待确认。未授权合并 main、批准 Cloud Build 或发布生产。

## 代码与验证

2f059e1 补齐两个 Job 与候选服务的 Direct VPC 网络参数及 CPU/内存/并发/实例数上限，校验 SQL 禁用公网、专用网络及 Private Google Access，并检查实际数据库和用户。该提交 13 项 GitHub CI 全部 success；本机 14 项发布控制测试通过。

追加复核发现：Cloud Run 内置 Unix socket 不能作为已证明的私网连接。本分支改用 Google 官方 `@google-cloud/cloud-sql-connector@1.13.2`，固定候选实例、`ipType: PRIVATE`、连接池上限 2；失败直接拒绝，不回退公网或正式数据库。清除 Cloud Run socket 挂载，拒绝 DB_HOST/DB_PORT/DATABASE_URL/INSTANCE_UNIX_SOCKET 覆盖。原生产和本机非候选连接方式不变。已增加私网选项、错误实例、连接失败无回退及连接器关闭测试；必须以追加提交的最新 CI 为准，不能沿用 2f059e1 结果。

官方依据：[Cloud Run 与 Cloud SQL 连接](https://docs.cloud.google.com/sql/docs/postgres/connect-run)、[Google Node.js Connector](https://github.com/GoogleCloudPlatform/cloud-sql-nodejs-connector)。

## 东京报价

控制台选择 PostgreSQL 16 / Enterprise / 东京 / 单区 / 1 vCPU / 3.75 GiB / 10 GiB SSD / 禁止自动扩容；未提交 SQL 创建。

- vCPU：页面显示 US$0.054/vCPU·小时；内存 US$0.009/GiB·小时；SSD US$0.22/GiB·月。
- 总价显示约 US$0.09/小时，168 小时约 US$15.12；属于界面四舍五入估价，不是账单固定价。
- 保留原清单其他分项上限合计 US$10，再预留 US$2 数据库备份，7 天工作预测约 US$27.12，低于 US$30。B/C/D 预留不代表已获执行授权，不使用免费额度保证。
- 东京 Standard 桶页面显示 US$0.023/GB·月；文件总量、操作、日志、传输及执行次数按原清单限量控制。
- 停机仍有磁盘、备份等费用；US$40 不是平台硬封顶。

## 已创建并回读

| 资源 | 实际配置 |
|---|---|
| aione-work-candidate-vpc | 自定义子网、区域路由、MTU 1460；网络列表防火墙规则数 0，没有新增 ICMP/SSH/RDP 入站放行 |
| aione-work-candidate-subnet | 东京、IPv4 10.81.0.0/26、Private Google Access 开启；未创建 NAT 或付费连接器 |
| miwa-aione-work-candidate-attachments | 东京 Standard、统一 IAM、禁止公开访问、软删除显式 7 天；无版本控制、复制或生命周期删除；空桶 |

创建前已盘点全部 43 个现有子网，原 aione-acceptance 为 10.80.0.0/24，其余 default 为 10.128.0.0/9 内自动子网；新 10.81.0.0/26 无冲突。不修改原 VPC、子网和规则。

桶创建时间为 2026-12-28 10:37:37 JST。为避免延长保留期，保守以此作为候选资源 T0，截止 2027-01-04 10:37:37 JST；以后创建的资源不延长此截止。当前 SQL 未创建、桶无对象，未开始数据库计算计费。到期停用已获授权，但尚未配置自动执行器，不宣称自动停机已生效；不得删除原记录或资源。

## 剩余 A 工作

- Cloud Shell 最初无凭证；重新登录提交曾被自动审批阻止，经营者随后明确允许本次账号登录。Google 当前要求 info@miwa-happyhouse.com 密码身份验证，需本人在 Google 页面完成，密码不进入聊天或 Repo。
- PSA 地址预留与连接、SQL/DB/user、schema 和最小合成身份尚未创建/安装。
- 两个候选 SA、两个 secret、候选桶 Creator/Viewer、secretAccessor、实例限定的 Cloud SQL Client、候选 WIF 等尚未配置；未冒用正式桶的既有授权。
- Cloud SQL 官方支持以 `resource.name == 'projects/miwa-aione/instances/aione-work-candidate'` 及资源服务约束实例连接权限，并可加截止时间。实际授权和拒绝正式实例的验证尚未执行，不能称最小 IAM 已通过。[官方 IAM Conditions](https://docs.cloud.google.com/sql/docs/postgres/iam-conditions)
- 私网实际数据库连接、真实附件字节探针及候选 A/B 均未执行；它们需要后续获批镜像、bootstrap 和候选执行。自动分支 Preview 不等于受保护的云端候选。

本轮没有合并 main、批准/执行 Cloud Build、部署候选服务或生产、切正式流量、上传业务数据。手机继续暂缓。
