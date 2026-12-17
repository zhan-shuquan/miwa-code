# AIONE CURRENT Runtime Baseline V1.2

状态：CURRENT / GOVERNANCE
修订日期：2026-12-17（定向修正文档；未操作生产环境）
适用项目：美和AIONE一体化工作平台

## 唯一 CURRENT

```text
Repository     zhan-shuquan/miwa-code
Code Branch    main
Domain         https://aione.miwa-happyhouse.com
Frontend       Vercel production
API Binding    same-origin /api/*
Cloud Run      aione-backend-current
Cloud SQL      aione-pg-dev
Database       aione
Runtime SA     aione-runtime@miwa-aione.iam.gserviceaccount.com
DB Baseline    data-code/current/0001_aione_current_baseline.sql
```

以上为 AIONE 唯一正式技术事实。任何代码、自动化、文档或聊天结论不得创建第二套 CURRENT。

## 数据库原则

AIONE 从 2026-09-09 起采用新的 V1 clean baseline：

```text
0001_aione_current_baseline.sql
→ 0002
→ 0003
→ ...
```

旧 0069/0070/0071/0072、旧 0091 链及其他历史 migration 不再作为 CURRENT 迁移链。

## Frontend / API

正式入口只有：

```text
https://aione.miwa-happyhouse.com
```

浏览器统一通过 same-origin `/api/*` 访问后端。Vercel bridge 只允许绑定唯一 CURRENT Backend：`aione-backend-current`。

`aione-test.miwa-happyhouse.com`、Preview 环境和 Preview 专属路由不再拥有 CURRENT 定义权。

## Runtime

唯一 CURRENT Cloud Run Service：

```text
aione-backend-current
```

唯一 CURRENT Cloud SQL：

```text
aione-pg-dev
Database: aione
Runtime user: aione_app
```

## Deprecated / Cleanup

以下名称一律视为历史或临时资源，不允许参与新开发：

```text
aione-backend
aione-backend-dev
aione-backend-pgdev-check
aione-backend-v190
旧 v1.9.x runtime
旧 Preview runtime
旧数据库 migration chain
```

以上仅标识退役运行定义，不构成资源删除授权。历史资源必须核对有效依赖、数据与备份并获得单独确认后才可清理。aione-pg-dev 是受保护正式数据库，禁止列为待清理资源；现有验收环境也不能据此停机或删除。

## 开发与运维方式

当前阶段坚持简单、一体化：

```text
main Push
→ CI / Build
→ Deploy aione-backend-current
→ 必要时执行 Cloud Run Job
→ Verify CURRENT
```

Cloud Shell 只作为 bootstrap、break-glass 和故障排查入口。重复技术动作必须进入 Repo Script / Cloud Build / Cloud Run Job / Cloud Scheduler / AIONE 系统管理能力。

临时分支如确有必要：创建 → 验证 → 合并 main → 立即删除，不长期保留。

## 业务定义边界

本文件仅定义运行基线，不另建业务路线图。业务流程以[正式标准索引](../standards/standards-index.json)指向的具体有效 Product Freeze 为准。原有“AI筛选→AI设计→上架”的阶段性描述不代表当前已实现功能或本批开发授权。

## Governance Gate

只有本文件定义的这一套 Runtime 可以被称为 CURRENT。拓扑发生正式变化时，必须先更新本文件，再更新自动化与代码；禁止先创建第二套运行定义后再补文档。

## V1.2 替代关系与证据

依据 [2026-12-11 已确认 ADR](../architecture/ADR-20261211-defer-production-erp-migration.md)、[既有 Cloud SQL 基线](AIONE_CLOUD_SQL_INSTANCE_BASELINE_V1.0.md)及 [CURRENT Baseline Guard](../../.github/workflows/aione-current-baseline-guard.yml)，替代 V1.1 中 Cloud SQL=aione-postgres 及将 aione-pg-dev 列入 Deprecated 的错误条款。旧正文由 Git 保留。

本文件不替代上述 ADR 的 ERP 保留、费用及授权边界，也不重做云端验收。历史 Cloud SQL 文档中的数量、迁移版本和 NOT YET PROVEN 是当时的检查快照，不是当前生产数据盘点。拓扑变更仍需明确授权、证据及同步文档。
