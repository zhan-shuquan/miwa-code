# 市场调研统一优化｜Preview 交付

日期：2026-12-02（日本时间）。基线：origin/main d7d985f。
分支：feat/market-research-unified-20261202。
状态：实现及隔离验证完成，待负责人验收；未合并 main，未部署生产，未推送远端。

## 修改与共享组件

新增调研目标，说明位于标题下、单选项上。无需调研时仅显示目标与修改记录；需要调研显示七个原业务模块，原顺序、字段、附件、竞品及报告功能保留。

assessment-modules.js 从样品测试提取共享容器、标题/图标/状态、折叠存储、全部展开/折叠及目标单选。两页面真实调用同一实现，沿用原样式与 Token。折叠仅改变 DOM open 属性。修改记录复用原节点，切换其他页面恢复原位置。Aside 复用现有区域；无需调研隐藏缺失提示，需要调研沿用原结论及摘要。

## 数据、API 与历史兼容

新增 assessments.market.required 布尔字段，保存于原 product_opportunities.selection_workspace JSONB。继续使用 PUT /records/:id/assessments、版本冲突保护及审计；无需数据库迁移，不改变 ERP Contract。

新建草稿和选品池记录直接保存 false，未保存新页面也采用明确 false；自带参考链接的新商品不会被历史逻辑误判。
旧记录缺少布尔目标时，根据调研字段、竞品、附件、历史参考链接、选品依据识别；空默认框架不算调研。明确 true/false 始终优先。首次保存将推断值写实，不被 no-op 跳过。旧客户端缺少目标字段时保留已存目标。切换不清空资料，部分目标更新保留原字段。空调研资料可保存，非法链接、数值及附件归属校验保留。

## 业务测试

通过 test-market-goal.mjs：默认、历史证据、明确值优先、旧客户端、空资料保存、数据保留及URL安全。
通过隔离数据库/API：自带参考链接的新记录仍为false；目标落库、保存重读、切换保留、历史补写、幂等、过期版本拒绝；商品/SKU所属data、样品及ERP任务不变。
通过桌面1440px及手机390px浏览器：说明顺序、可见模块、全体/单独折叠、保存刷新、修改记录节点唯一及还原、样品七模块复用、无横向溢出、无JS错误。UI脚本自行创建隔离夹具。
通过现有回归：selection-assessment、product-info-v1、profit-scenario、sample-lifecycle、sample-final-increment、market-report、market-report-archive、market-report-queue。
样品最终增量完整API（含报告生成）通过，隔离记录qat261202011。

首次UI测试有初始化等待竞态，已改为等待模块挂载并通过。报告队列首次连默认旧端口失败，改用15432隔离库后通过。样品报告曾因旧隔离成本服务规则指纹不匹配返回422；核对后使用匹配的既有8758服务通过，没有放宽业务规则。

## Type Check

仓库为JavaScript，未配置tsconfig或独立Type Check命令；本项未标记通过。修改模块语法及实际浏览器加载通过。

## Lint

仓库未配置ESLint或独立Lint命令；本项未标记通过。git diff --check与现有npm run check通过，不将它们冒充完整Lint。

## Build

原Dockerfile本地镜像aione-market-unified-preview:20261202构建成功，镜像内server.js实际导入链检查通过。未推送镜像、未部署。现有CI工作流已增加目标契约及共享模块语法检查；远端CI尚未运行。

## Preview与证据

本机入口：http://127.0.0.1:8772/preview
先选择研究员工甲（测试），再打开：
http://127.0.0.1:8772/#/product-home?view=entry&id=selection%3A8639c868-ddbb-4896-9561-297f50f0652e
进入市场调研标签。所有新数据均为隔离演示。

工作树.local保留：market-goal-api-final.log、market-goal-ui-final.log、market-ui-result.json、backend-check-final.log、market-build-final.log、sample-final-api.json，以及market-skip/expanded/mobile和sample-regression截图。
复现启动：AIONE_TEST_DB_PORT=15432、AIONE_SELECTION_PREVIEW_PORT=8772、ERP_COST_URL=http://127.0.0.1:8758、AIONE_TEST_SNAPSHOT_PATH指向已审阅本地快照，运行backend/scripts/selection-preview-server.mjs。仅监听127.0.0.1，默认端口仍为8765。
API测试设置AIONE_MARKET_GOAL_API_TEST=1；UI可用CHROME_BIN指定浏览器。两测试可用AIONE_MARKET_GOAL_PREVIEW_URL指定本机服务。

## 待确认

负责人最终视觉/业务验收；独立Type Check/Lint未配置的验收缺口；远端推送授权。
自动审批审查拒绝GitHub推送，理由为未建立仓库信任归属及明确推送授权，可能公开私有代码/验收材料。没有绕过此拒绝。
无数据迁移；不采用候选可直接不用该分支，不删除调研数据。
