# 正式入口一致性修复 2026-12-11

前一线上Commit fdf38fb64d09945057219adfe1a87139bcf307ac（PR254）确实与main一致，但错误恢复了九月旧Product Home；不是CDN未更新。

修复仅前端组合与治理：当前统一导航、首页商品发现、真实选品池/录入/一览及商品/SKU服务复用。旧实现删除见[CURRENT标准](../standards/unique-current-and-retirement.md)。不改数据库、权限、人员、ERP或邮件，不新增资源。

回滚点：fdf38fb64d09945057219adfe1a87139bcf307ac；仅前端回滚，无数据库逆迁移。回滚会恢复已知旧首页缺陷，只作为异常恢复节点。

发布门槛：Type Check、Lint、导航/路由/12之家/工作入口/旧书签检查、CI、Vercel生产构建。正式域名关联Commit与原页面实际核验另记交付证据，未实测项不宣称通过。
