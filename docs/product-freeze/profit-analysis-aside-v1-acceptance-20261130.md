# 利润分析与共享 Aside V1 — 技术验收记录

日期：2026-11-30（日本时间）。状态：候选版本，等待人工 Preview；不得直接合并。
分支：feat/profit-aside-v1-20261130。基线：868ff96 / stable-20261130-product-info-v1。
Product Freeze：[profit-analysis-aside-v1-20261130.md](profit-analysis-aside-v1-20261130.md)。

## 实施与复用

- selection-workspace.js：挂接共享利润组件、单一临时试算状态；五标签保留同一 Aside；采用通过现有正式字段 input/save 流程。
- selection-profit-workspace.js：移动原动态表单节点，组织四成本列、运营、定价、利润；显示共享摘要、圆环及判断。
- selection-profit-scenario.js：原成本取值汇总抽离、输入验证、请求序号、只读结果分类；不包含 ERP 成本/费率/利润公式。
- selection-profit-workspace.css：工作台范围内组件样式；selection-workspace.css 仅引入组件样式。
- test-profit-scenario.mjs 与现有 CI：加入状态隔离、异常与引擎等价回归。

正式字段仍为 custom_实际售价、salesPlatform、custom_主要材质1，运营字段仍来自 selection-operating-fields.js。无新增数据库字段、迁移、主数据或权限配置。
ERP材质真实单值契约继续复用上一轮规则：合法值提交、人工原文保留，未知/空不阻断。此轮未修改材质代码。
现有 Google 认证两个本地改动及临时脚本属于此前工作，排除于本次提交。

## 已执行检查

- npm run check：通过（现有 Node 语法与合同/导入/工作流检查）。Repo 未配置独立 TypeScript typecheck / ESLint 命令，不宣称执行。
- test-profit-scenario.mjs：无效/空/零/负/小数，真实零与缺值、圆环合计/亏损、判断、乱序响应、错误、重置、重新挂载、参数传递；通过。
- AIONE_PROFIT_API_TEST=1：同价正式/试算相等（仅忽略计算时间戳）、无优惠/百分比/固定额/组合运营费、亏损、空价、套装3、小数价、保存重开及试算不落库；通过。
- 内存副本 ERP 参数测试：同一规则下平台费率/关税变化正确联动，缺重量为 incomplete，无可达目标时 ERP 返回 0，展示层转为待计算；通过。未写 ERP 参数。
- test-product-info-v1.mjs（API开关）：材质自动/人工/空/未知、售价空草稿与确认必填、策略/备注回显；通过。
- test-product-info-auxiliary.mjs：图片角色隔离、跨员工拒绝、资料保留、模拟确认→货号回执→文件任务→ERP结果；通过，零真实 ERP 建档。
- test-selection-sku-isolated.mjs：xlsx/xls/csv SKU关联、保存重开、404越权、409并发；通过。
- test-selection-coupon.mjs：三种优惠券、成交金额平台费、目标和保本价反算；通过。
- test-post-intake-operations.mjs：已建档运营保存、正式货号和SKU不可变、其他员工拒绝、归档拒绝、无新ERP/文件任务；通过。
- test-product-files-queue.mjs：默认测试端口55432未运行；以脚本支持的 AIONE_ISOLATED_TEST_PORT=15432 重跑通过。覆盖幂等/锁重试/回执认证/版本保护/WPS诚实状态，不改同步配置。
- git diff --check：通过。本次 JS 语法检查通过。
- 代码提交 f1e7633：10项 GitHub Actions 工作流全部成功；Backend Check 46364287060 中语法、共享场景、材质合同、Docker镜像依赖闭包构建、受控数据库预检均成功，lockfile drift 步骤成功。
- Vercel Preview dpl_EDaeogQowoQdGJYaQ56uxxPP9pfp：READY，Git SHA f1e7633，target 非 production。正式部署仍为 dpl_B7i2jKUXkAMLQPg3ax2NZP5GnrDY / 868ff96。

## 统一引擎对照（隔离参数快照，非新正式配置）

采购5 CNY、100g、1件、售价5980 JPY，其他参数取既有 ERP 快照：

| 场景 | 销售总成本 | 运营后利润 | 正式/试算同价 |
|---|---:|---:|---|
| 无优惠 | 997 | 4983 | 一致 |
| 50%券 | 3688 | 2292 | 一致 |
| 固定2990券 | 3688 | 2292 | 一致 |
| 20%券+积分1%+广告2%+其他3% | 2432 | 3548 | 一致 |
| 售价100 | 409 | -309 | 一致 |
| 套装3 | 1372 | 4608 | 一致 |
| 售价5980.125 | 997 | 4983.125 | 一致 |

原ERP规则 SHA256 de9b3f839877bf0528f99fbbc44236400d2de32e47b91a8351446c521239ccf1 未改变。
迁移前隔离样本售价5980：到日本188、日本配送211、平台598、运营0、总997、利润4983；迁移后相同。
零售价/空售价不用于盈利判断。无可达目标不是0日元建议售价；不变更公式，仅正确显示不可计算。

## 浏览器实测

Chrome隔离环境：localhost8765 + 测试库15432 + 只读规则宿主8758。
测试商品 qat261130002：试算2980不修改正式6980；采用后未保存提示，保存后重新打开为2980，试算清空。
五标签切换保留试算，Main保持正式结果；重置、空正式价有效试算、负数拒绝、手机采用均通过。
试算5980、正式2980、50%优惠：Main平台费149；Aside利润2292，图例188+211+3289+2292=5980。
手机390宽：成本和定价两列，document横向宽度不超过viewport；1366/1440/1920桌面成本四列无横向溢出。
不以过小字体或隐藏明细强行一屏；现有Shell/工作台头部较高，768/900高度需要正常纵向滚动。
截图与原始日志保存在工作区 output/profit-aside-v1-20261130；交付附具体链接。

## 限制和待处理

- 必须等待人工 Preview 验收。仅候选分支；未合并main、未部署正式、未写真实商品。
- 既有隔离 ERP 快照只有乐天可选。平台参数变更使用内存副本/状态传递测试，未虚构第二个正式销售平台；未来启用其他平台应按真实配置补充业务验收。
- AI定价服务未启用，本轮明确待分析，不发起模型调用，不冒充市场判断。
- 图表只对有效且一致的引擎结果绘制；异常时不以旧结果填充。正式ERP确认/提交仍用原服务端校验。
- 无新业务模型或重复公式；组件沿用既有DOM表单契约，未来动态表单结构调整须保留本轮回归。
- 云端 Vercel 分支页面默认继承现有后端连接，不作为可写隔离业务验收入口；人工测试使用下方本机隔离 Preview。

## Preview 与回退

本机隔离入口：http://127.0.0.1:8765/preview ，选择“研究员工甲（测试）”。
工作台样本：/#/product-home?view=entry&id=selection%3A6d248206-dd37-4705-bf98-f8ce2e30d94d。
草稿PR：https://github.com/zhan-shuquan/miwa-code/pull/224 。技术检查通过，人工Preview尚未验收，当前不具备直接合并条件。
云端分支构建：https://miwa-aione-test-gzsqt1255-info-64613987s-projects.vercel.app （仅构建审查；业务写入验收使用本机隔离入口）。
无需回滚生产：生产未改动。候选回退通过回退本分支提交/回到 stable-20261130-product-info-v1；不恢复数据库、不删除资料、不改同步参数。
不得使用 git reset/clean 覆盖其他未提交工作。后续合并后如需回退，使用本轮提交的 git revert 生成审核PR，再部署原前端稳定产物；此轮无后端/ERP升级及数据库迁移。

## 2026-11-30 最终布局增量验收

- 仅三份前端源文件变化：selection-profit-workspace.js、selection-profit-workspace.css、selection-workspace.js（平台费率显示绑定）。无引擎/ERP参数/权限/同步修改。
- npm run check、node --check、test-profit-scenario.mjs（含API）、test-post-intake-operations.mjs及diff空白检查通过。8组计算案例与前一轮结果逐项完全一致。
- 浏览器：5980、50%优惠和固定2990优惠均平台费299、利润2292；试算不写正式价，主动采用标记未保存，重新加载恢复已保存值。
- 四运营框同一水平线且均36px；四价格与四利润指标均68px高、20px/600金额；正式价和运营后结果浅绿。策略单行36px；专用隔离样本qat261130012未编辑直接保存后，原多行策略逐字保留。
- 计算依据可展开，固定导航不遮挡定价/利润目标区域。Chrome Ctrl+0恢复100%；390px窄屏document宽375，无横向溢出；已恢复默认桌面宽度。
- 截图及日志：output/profit-layout-final-20261130。人工预览为qat261130002；未保存测试值已丢弃，原保存售价2980/版本4保留。
- 回退检查点：preview-profit-aside-before-layout-20261130（fe4bb1b6adb0dbbc8aab15e660ae61621153fef6）。若拒绝本轮布局，在独立分支revert本次布局提交并重新运行检查；不重置数据库、不删除资料。正式稳定版本stable-20261130-product-info-v1不变。
- 当前仍等待管理员人工验收；不合并main、不部署正式。既有两个认证文件未提交修改与本轮无关，保留并排除出提交。

## 成本卡片增量（2026-11-30，待人工验收）

按管理员新要求，仅将四个成本列增加统一浅边框、6px圆角、共享浅色背景及6px/10px内边距；复用原有四图标，汇总主题绿600字重，明细正常400字重及右对齐金额。减少明细和标题原间距抵消卡片内边距，不新增内容或固定高度。其他区域CSS、JS和所有业务参数不变。

Chrome100%隔离样本qat261130002：四卡宽约246.18px、高147.5px；四类188/211/298/0，总697，明细与汇总一致。截图output/profit-layout-final-20261130/cost-cards-100percent.png。diff空白检查通过；纯CSS展示变更，未重新执行产生数据的业务测试。回退本次CSS提交即可恢复ef72c65布局，无数据库操作。尚未合并main或部署正式。
