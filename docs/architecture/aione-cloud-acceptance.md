# AIONE 统一云端开发验收环境

状态：验证中。适用于后续业务模块，不替代生产环境，不表示 Stage 03 已收口。

## 边界

保持既有 AIONE 页面、统一业务对象和服务。经营者通过原有账号登录，候选业务写入独立验收数据库。正式认证仍由既有认证服务负责；候选运行身份不得取得正式数据库凭证或正式 ERP 权限。

候选主机承载隔离 ERP、连接器及持久资料。复用托管数据库、Cloud Run、Secret Manager、现有网页入口等基础设施，不因单个业务模块重复建站或复制保存服务。当前选品候选数据库已有独立角色；后续模块使用同一环境治理规则，迁移必须明确目标库。

## 2026-12-10 已创建资源

| 资源 | 配置 |
| --- | --- |
| 区域/可用区 | Tokyo / asia-northeast1-b |
| 主机 | aione-acceptance，e2-standard-2，2 vCPU / 8 GiB |
| 系统盘 | Debian 12，20 GB pd-balanced |
| 持久数据盘 | aione-acceptance-data，60 GB pd-balanced，随主机删除时保留 |
| 数据根目录 | /srv/aione-acceptance |
| 网络 | 专用自定义 VPC/子网，Private Google Access |
| 入站 | 仅 IAP 地址段到 SSH；不开放数据库、ERP、连接器业务端口 |
| 运行身份 | 专用 acceptance-worker；日志/指标写入及单个候选连接器密钥读取 |
| 主机保护 | OS Login、拒绝项目 SSH 密钥、Shielded VM、删除保护、异常重启 |
| 磁盘快照 | 每日 18:00 UTC，保留 7 天，磁盘删除后保留已有自动快照 |

外部 IP 当前只用于拉取镜像及访问云 API。存在外部 IP 不代表开放业务端口。后续若增加 NAT，需比较固定成本后再调整，不为形式合规重复购买网络资源。

## 数据与密钥

不得复制恢复库、生产站点配置、生产 OAuth 配置、员工密码或正式业务附件来初始化 ERP。采用空站点、已审查的代码/表结构及隔离测试数据。原有验收数据保留，不能以重建环境为由删除。

应用密钥由 Secret Manager 按密钥授予读取权限，不发放服务账号 JSON 私钥。隔离 ERP 初始随机密码在候选主机本地生成，0600 文件，仅限隔离容器使用，不写入 Repo、聊天或日志。后续凭证轮换与恢复必须在验收环境验证。

ERP 数据库 network=none，应用及 Redis 共享其网络命名空间；不映射主机端口，不运行业务调度器，不安装生产外部平台凭证。连接器通过受认证的 AIONE API 领取任务，并在每轮执行前检查容器、数据库名称及目标环境。

## 部署、恢复与容量

使用已审查 commit 和镜像摘要，不使用浮动 latest 作为稳定验收基线。部署先执行目标环境检查，再健康检查，最后切换候选入口。失败保留日志和上一镜像，数据库只执行明确的候选迁移，不自动降级破坏数据。

容器使用重启策略；主机启动脚本挂载既有磁盘后启动 Docker。日志轮换为每容器 10 MB × 3，journal 上限 250 MB / 14 天。磁盘快照是灾难恢复基础，不等于数据库一致性备份；应用备份、恢复演练及告警验收通过前不得标记环境收口。

当前容量为初始配置，不是长期上限。持续观察内存、磁盘和任务队列；持久盘独立于主机，允许扩容或更换主机规格。禁止自动删除资料来释放空间。

## 费用口径

初始新增资源预算约 **80 美元/月**：730 小时 VM、80 GB balanced 磁盘及一个使用中的外部 IPv4。快照实际增量、网络外传、构建和日志等另计；复用的既有 Cloud SQL/Cloud Run 费用不计入该新增估算。这是预算估算，不是账单实测或费用上限。

核对依据：[Compute Engine 价格](https://cloud.google.com/compute/all-pricing)、[磁盘价格](https://cloud.google.com/compute/disks-image-pricing)、[网络价格](https://cloud.google.com/vpc/network-pricing)。资源使用 application=aione / environment=acceptance 标签供账单筛选。

## 尚待完成的验收门槛

- 已完成：空 ERP 安装、连接器云端常驻与 Secret Manager 注入。
- 已完成：候选 AIONE 使用专用运行身份及独立数据库凭证。
- 86000 原页面保存、刷新、确认、隔离 ERP 建档及资料回读。
- 断开本地进程后的持续处理；主机重启后的恢复。
- 数据库一致性备份与恢复演练，告警及版本回滚验证。
- 已完成：Google Drive 服务账号实际上传及 41/4 份文件内容核对；见 [出站证据](../releases/drive-outbound-cloud-evidence-20261210.md)。

## 外部接入范围（经营者 2026-12-10 确认）

本轮不开展 WPS / 金山文档 API 接入或开放平台申请。当前选品流程没有调用该 API；`product-cloud-status.mjs` 与 `selection-cloud-status.js` 仅保留 `manual_required` 状态，不作为业务提交、计算或隔离 ERP 建档的前置条件。Excel/ZIP 读写复用现有文件服务，不需要 WPS 在线接口。自动同步到 WPS 云端及其可靠回执属于后续待明确业务需求，不阻塞本轮验收，也不得报告为已经实现。

2026-12-10 部署进度：专用 `aione-acceptance-api` 在本轮最终修复前为 `00007-8mh`，镜像 `sha256:98e09a6c5cee80149baa40040d83c6d1d77a09c2097ea10e8fc8047a91f80b72`。后续构建与最终流量必须按发布证据核对，不以此历史节点推断最新版本。86000 已通过原页面保存、刷新、确认及提交，隔离 ERP 返回一个母商品、两个 SKU；资料清单与三个文件散列核对通过，API 回读 `erpStatus=succeeded`、`fileSync.status=succeeded`、`erpVerified=true`。最新后端上线后的原页面保存与刷新版本为 22。最新前端候选的完整云端会话复验仍单列待验，不以该结果替代。测试资料不代表正式选品决策或生产 ERP 建档。

主机于 06:23 UTC 实际重启，连接器自动恢复，在 06:25:36 UTC 完成资料任务重试并回传成功。该结果证明此次链路不依赖经营者电脑上的连接器进程；不代表所有外部资料同步均已完成。

以上未通过时，不得把“主机已启动”报告为“业务已完成”。不修改生产 ERP，不合并 main。

### 空库初始化与路径适配检查

ERPNext、HRMS 与既有 MIWA 应用已在隔离空站点安装。空库没有安装向导生成的分类根、Transit 仓库类型等基础配置，初始化脚本需显式补齐；售价价格表只建空定义，不复制价格记录。所有初始化写入均检查数据库 `restore_verify`、回环连接及零商品记录。

保留既有 ERP 的 Windows 路径 Contract，隔离站点配置专用虚拟根 `C:\AIONE-Candidate`。云端连接器只在该根与固定 Linux 验收资料根同时匹配时进行路径转换；不修改正式 ERP 模块，不允许任意宿主机路径。

候选 API 的工作负载身份调用 `/health` 已返回 200 / acceptance，未认证请求返回 403。候选连接器 systemd 已启用，每轮检查目标隔离条件。限定覆盖 ExcelJS 的 uuid 并通过兼容回归后剩余 7 项公告（5 moderate、2 high）；unzipper 升级导致流式读取回归，已撤销该试验。残余可达性及处置见发布审查，不得标记依赖告警已清零。

### 备份与业务规则执行

每日 17:30 UTC 运行逻辑备份，包含隔离 ERP SQL、站点持久资料、连接器状态及恢复必需的本地配置；凭证只进入受限候选备份，不进入 Repo。首次恢复在另一无网络容器内完成，恢复 936 张表、0 个商品（建档前基线）；第二次在独立无网络容器恢复 936 张表、3 条商品记录（母商品及两个 SKU），校验备份散列通过，恢复容器已停止且未覆盖运行中的 ERP。候选 PostgreSQL 备份恢复已另行通过，见下文；Drive 出站真实验收已通过；告警及版本回滚仍需完成最终核对。

隔离 ERP 原有成本计算依赖唯一已审核 Server Script。初始化及迁移先校验脚本名称与 SHA-256，再在回环连接、暂停调度的隔离站点启用；不启用未知脚本，不改变正式 ERP 配置。资料根位于持久 sites 卷，不能继续使用容器 /tmp 作为长期资料目录。

### 独立 PostgreSQL 备份恢复（已完成手动及定时触发验收）

当前实例版本为 PostgreSQL 18。专用备份镜像使用同主版本客户端，连接固定验收库及受限角色，导出只读一致性快照。目标为私有 `miwa-aione-acceptance-backups` 桶；使用唯一名称及 `ifGenerationMatch=0`，不覆盖既有备份。上传后按对象 generation 回读并核对 SHA-256，再恢复到任务内新建、不开 TCP 监听的临时数据库，对比快照内各表记录数。只有全部通过才写 COMPLETE 清单。

任务使用现有候选 API 运行身份和候选数据库密钥，不新增生产连接方式。经营者已批准并落实该私有桶 Object Creator / Object Viewer 及指定作业 Cloud Run Invoker 最小权限，部署脚本不自行扩大权限。手动作业 `aione-acceptance-postgres-backup-n5frb` 和定时器实际触发作业 `aione-acceptance-postgres-backup-6zv2r` 均成功；47,250,727 字节备份回读散列和临时恢复的 16 张表计数通过。每天日本时间 03:00 调度已启用，恢复不覆盖在线库。该结果仅属于独立验收库。详见 [实际证据](../releases/evidence/acceptance-backup-authorization-20261210.json)。Google Storage 写入条件依据：[Objects insert](https://docs.cloud.google.com/storage/docs/json_api/v1/objects/insert)。
