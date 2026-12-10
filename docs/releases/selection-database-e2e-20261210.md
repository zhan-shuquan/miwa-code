# 选品录入数据库端到端验收 — 候选，2026-12-10

范围：沿用商品信息 V1、选品池 V2 及现有 SKU、利润、市场调研、样品测试设计。未新增业务页面、未重复开发导入导出。此次增加可重复的隔离数据库验收工具，不改变生产业务规则。

## 可操作入口

本机 http://127.0.0.1:18766/preview ，选择「研究员工甲（测试）」。进入商品之家 → 选品一览 / 选品录入。使用独立测试账号，无需经营者正式密码。仅当前电脑可访问。

样本记录及截图见 evidence/selection-database-e2e/。选品一览检索「数据库端到端验收」，打开记录可核对编号、负责人、采购链接、图片及建档回执。可新建草稿、保存、刷新验证；这里不连接真实 ERP，不会创建正式商品。

## 实测通过

- 真实 Chrome 操作原页面：输入字段、保存草稿、整页刷新、上传图片、确认选品、提交队列、返回原选品一览。
- 实际 PostgreSQL 对象 product_opportunities、附件、版本、编号任务、ERP任务持久化及页面回读；没有使用合成 HTTP adapter 替代保存服务。
- 原成本规则本机计算服务返回结果；历史参数仍标记待验证，不宣称为当前正式利润结论。
- 旧版本写入409；跨员工读写404；原始选品人与负责人分离、交接保持来源和编号。
- 选品池收集/认领/交接幂等、价格0保留、唯一待办及成果记录。
- SKU XLSX/XLS/CSV导入后保存回读、原文件哈希保持；现有资料包/导出12项回归通过。
- 模拟连接器租约领取和回执；完整业务对象凭据校验通过，缺少凭据返回409。
- testOnly演练任务不伪造正式ERP成功。为覆盖正式回执处理分支，仅在独立schema将合成任务标为formal并提交合成凭据；原页面正确显示「建档成功」。这不是生产ERP建档验收。

## 隔离及限制

数据库固定127.0.0.1:15432/aione_selection，schema=test_selection_e2e_20261210；预览仅绑定127.0.0.1:18766。迁移及查询限定该schema。未启动生产连接器，未修改生产ERP、人员、业务数据或main，未发布生产。

原页面index.html仍请求固定版本SheetJS CDN。浏览器验收拦截该外部脚本；录入、附件、保存等上述流程仍通过。导入导出另用原服务的真实数据库回归验证。不能据此宣称中国网络下所有客户端表格功能已通过；未为此增加新的依赖或更改页面设计。

## 复跑

backend目录：先从现有本地测试库提取erp配置为preview-evidence/selection-e2e-snapshot.json（不是生产快照更新）。设置AIONE_TEST_DB_PORT=15432、AIONE_SELECTION_TEST_SCHEMA=test_selection_e2e_20261210、AIONE_SELECTION_PREVIEW_PORT=18766、AIONE_TEST_SNAPSHOT_PATH为该文件绝对路径、AIONE_CONNECTOR_TOKEN=isolated-connector-test-only、ERP_COST_URL=http://127.0.0.1:8755，启动scripts/selection-preview-server.mjs。保留既有本机只读规则计算服务。

执行node scripts/test-selection-database-browser.mjs、node scripts/test-selection-database-regressions.mjs、node scripts/test-selection-owner-policy.mjs。测试只生成合成数据并保留供人工查看；不会清空已有测试库或正式数据。

业务入口与原设计保持。手机员工测试、插件商店审核独立等待，不阻塞本候选验收；不代表main合并或生产上线批准。
