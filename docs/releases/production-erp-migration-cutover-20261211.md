> **已停止／仅历史追溯（2026-12-11）**：经营者决定暂不迁移ERP，不新增长期收费资源，结束迁移专项研究。下文预算、资源和切换步骤不再是当前开发计划或执行授权。以[正式ADR](../architecture/ADR-20261211-defer-production-erp-migration.md)为准。

# 正式 ERP 常驻迁移：资源、最小权限与切换申请草案

2026-12-11。仅方向获批；本文件不代表资源创建、生产数据搬迁或权限授予已经批准。

## 实测现状

- 正式 ERP / MariaDB / sites / 商品资料 / 连接器仍在 DESKTOP-2DF9R22。关闭 Codex 不影响独立任务，但关机、退出 Windows 登录或 Docker Desktop 停止会中断服务。
- 商品资料副本：21,487 文件、1,764 目录、13.260 GiB；sites 约 297 MiB。正式 ERP 容器当前瞬时内存合计约 1.8 GiB，不能作为峰值承诺。
- 当前 Google Cloud 项目仅查到 aione-acceptance（东京 e2-standard-2），没有可复用的 Cloud Router / NAT。不能把正式 ERP 搬入候选主机。
- 正式 AIONE 前端、Cloud Run API、Cloud SQL 继续复用；不重建第二套 AIONE 正式数据库。

## 建议资源与费用

东京 asia-northeast1-b；非 Spot、按需付费、不签长期承诺。新建独立生产主机 aione-erp-production，e2-standard-4（4 vCPU / 16 GiB），50 GiB 启动盘 + 200 GiB pd-balanced 数据盘，磁盘保留，不随主机删除。没有外部 IP，数据库/ERP容器端口不公开。

预算以每月 730 小时、美元未税估算，不包含现有 AIONE 费用。机器和磁盘地域价格来自公开价格索引，实际开通前须用公司 Billing 的东京 SKU 复核，不冒充锁价报价：

| 新增项目 | 计算 | 月估算 |
|---|---|---:|
| VM | 0.1719 USD/h × 730 | 125.49 USD |
| 两块 balanced 磁盘 | 250 GiB × 0.13 USD/GiB月 | 32.50 USD |
| 单 VM Cloud NAT + 1 地址 | (0.0014 + 0.005) × 730 | 4.67 USD |
| 固定部分小计 | 上述合计 | 162.66 USD |
| NAT流量 | 每GiB 0.045 USD，另计网络出站 | 按量 |
| 备份/快照、日志、密钥操作、网络 | 按保留量、变化量和实际流量计费 | 预留 20–40 USD |

建议初期新增预算 200–220 USD/月（非硬性封顶；预算告警不自动停机）。不把税、汇率或真实流量写成确定金额。若要求跨区双活/自动故障切换，则需另行容量及费用决策；当前方案是单机自动恢复与可验证备份，不是高可用集群。

价格参考：
- https://cloudcostdb.com/gcp/instances/e2-standard-4/
- https://gcloud-compute.com/asia-northeast1.html
- https://cloudcostdb.com/gcp/storage/block/pd-balanced/
- https://cloud.google.com/nat/pricing （NAT 0.0014/VM小时、地址0.005/小时、流量0.045/GiB）
- https://cloud.google.com/storage/pricing

## 最小访问申请边界

专用身份 aione-erp-production-runtime@miwa-aione.iam.gserviceaccount.com；不复用候选账号，不授予 Owner/Editor、不授予生产 Cloud SQL 访问。

- 仅正式 ERP 连接器认证、ERP站点配置/加密材料等逐项指定 Secret 的 Secret Accessor；不授予项目级全部密钥读取。不创建下载式服务账号密钥。
- 专用私有备份桶：运行身份 Object Creator；恢复身份按需 Object Viewer。运行身份不具有删除权限，不公开共享。生命周期删除由另行批准的桶策略管理，不能把“可创建备份”解释为无限删除授权。
- Artifact Registry Reader 仅承载正式镜像的指定仓库；Logging Writer、Monitoring Metric Writer 用于本机运行观测。
- 只允许已有授权运维人员经 IAP SSH + OS Login 管理指定主机；不授予员工 SSH，不开放公网SSH/数据库/ERP端口。
- 建立独立生产子网和 NAT，仅供指定主机出站；不打通候选到生产私网。ERP与连接器通过容器内部网络通信，连接器出站 HTTPS 访问既有正式 AIONE API。
- 如要保留原生 ERP 浏览器管理入口，单独列入身份保护入口方案，不能直接把 8081 暴露公网。
- 不授予商品上架、库存、订单、财务、邮件或额外员工权限。

## 常驻运行与切换

1. 固定当前正式 ERP 镜像、原生模块、站点配置与连接器版本；盘点所有宿主路径和 Windows 专用任务。区分选品/人员同步与既有上架等其他业务任务，后者未获授权不搬迁、不重复启动。
2. 在获批生产主机建立 systemd 管理的 ERP、MariaDB、Redis、后台队列、连接器；无需个人登录，失败自动重启。密钥通过身份读取至限制权限运行文件；日志隐藏凭证与员工敏感字段。
3. 备份数据库、sites 公私文件、商品资料和配置；先恢复到隔离目标，验证表结构、条数、业务编号、SKU及文件 SHA，不让恢复副本连接外部写入系统。
4. 独立测试 Linux 路径映射、中文文件名、模板、ZIP、安全标记、员工目录、权限回读和进程/主机重启恢复。未通过不进入正式切换。
5. 申请明确停写窗口（初步预留 60–90 分钟，先经恢复演练测时）。停新业务写入并排空租约，保存最终增量；核对数据库与资料摘要。
6. 停止旧消费者，先启用唯一新连接器，再核对员工同步、86000原页面保存/刷新/ERP回执。严禁双写。完成后开启获批范围，记录版本及恢复点。
7. 切换失败且新侧尚无业务写入：保持新侧停止，恢复旧侧。若新侧已有写入：先停写、对账与回迁增量，禁止简单恢复旧库覆盖新成果。
8. 每日备份、隔离恢复核验、磁盘/队列/备份失败告警、版本回滚记录。告警收件人及持续通知须沿用已批准范围或另行确认，不擅自发员工邮件。

## 尚须最终确认

具体资源与每月预算；上述逐资源身份授权；正式ERP数据备份迁移目标；停写时间；生产备份保留期及生命周期策略；原生ERP管理入口是否需要迁移。方向性同意不能替代这些确认。
