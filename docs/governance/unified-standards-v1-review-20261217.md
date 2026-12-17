# 统一建设标准 V1.0｜Review 验收记录

日期：2026-12-17。范围：A01–A07；仅分支/PR交付，等待Review，不合并、不部署。

## 起始基线与边界

- main起始及提交前复核：`16575dff39b7af2bb9ad825a384a76c17ae3299b`。
- Branch：`feat/aione-unified-standards-v1`。最终提交SHA及PR以Git/PR记录为准，不在正文制造自引用版本。
- 独立worktree；其他开发分支、未提交成果及项目sources未修改。
- 未访问生产数据库、未执行ERP写入、未改Schema/环境变量/密钥/权限/云资源，无新费用。未启动业务开发。

## 交付文件与结果

|文件|作用|
|---|---|
|`docs/standards/unified-construction-v1.md`|五部分正式标准及路线图，具体业务Freeze优先|
|`docs/standards/standards-index.json`|唯一索引，范围/状态/版本/路径/替代/验收依据/实施状态独立登记|
|`docs/standards/component-reuse.md`|登记说明、服务源码引用和真实能力边界，不是第二份UI注册表|
|`AGENTS.md`、`README.md`|最小开发入口及七项开发前置声明|
|`docs/governance/AIONE_CURRENT_RUNTIME_BASELINE_V1.0.md`|V1.2定向替代错误数据库与清理条款；保护aione-pg-dev|
|`docs/governance/discovery-deprecated-current.md`|直接引用12月12日CURRENT，恢复认领/1688关联/自动完成的定义地位|
|`apps/systems/aione/js/components/component-registry.js`|兼容补全16项已有源码登记；保留9项旧Contract|
|`tools/aione-release-checks/verify-governance.mjs`|路径、CURRENT范围、已知错误定义、元数据及兼容检查|
|`tools/aione-release-checks/verify-governance.test.mjs`|22项正负例及起始main Contract快照核对|
|`tools/aione-release-checks/fixtures/component-registry-legacy.json`|9项旧Contract测试快照，不是生产注册表|
|`.github/workflows/aione-current-baseline-guard.yml`|仅增加Node检查；取完整Git历史供固定基线快照校验，所有原检查保留|
|`tools/aione-release-checks/README.md`|继承现有检查入口，补充本批无依赖治理命令|
|本文件|结果、限制、下一批准备|

## 实际检查

- PASS：`node --test tools/aione-release-checks/verify-governance.test.mjs`，22/22，包括错路径、重复CURRENT、缺元数据、旧ID/requiredBy/顺序/platform变更、正式库误退役、认领误退役等拒绝案例。
- PASS：`node tools/aione-release-checks/verify-governance.mjs`。
- PASS：`node --check apps/systems/aione/js/components/component-registry.js`。
- PASS：使用现有锁定ESLint 9.39.1及现有recommended配置检查本批3个JS/MJS文件；未安装或升级业务依赖。
- PASS：`git diff --check`；新文档链接存在；原Baseline Guard从首个原检查起正文完整保留。
- PASS：旧注册表fixture与起始main实际对象完全一致；查询函数仍返回同一登记对象，未知ID返回null，顶层freeze保留。
- 已有失败：`node apps/systems/aione/tests/verify-level2-foundation-v1.4.mjs`，`Contextual Aside缺hidden`。起始main的该测试、Aside JS及CSS均与本分支逐字一致；失败不由本批造成。原测试未删改，原CI也没有该调用。本批不恢复已移除的旧Aside，不将此项记为PASS。
- 未执行：生产页面、数据库、ERP、云端发布验收（本批明确禁止）；全站Build/全仓Type Check（没有业务实现或构建配置变更，不声称全仓类型安全）。Docker镜像与原Baseline Guard完整执行结果由PR CI记录。

## 业务影响与未决事项

没有改业务页面、数据字段、执行逻辑、导航或视觉Token。注册表只扩充元数据和已有能力登记；调用Contract保持兼容。使用位置按精确相对import解析，排除后台同名服务造成的误登记。没有将本次标准变更部署到正式环境。

索引覆盖本批核验标准及直接依赖，不冒充全Repo标准审计。相邻scope语义重叠、正文与源码业务语义仍需Review，检查器不作AI推断。

Contextual Aside仅兼容占位，已登记VERIFY；Object Action Controls存在源码但未检出直接调用，已登记VERIFY；商品表单布局不是通用表单引擎。任务、通知、互动、AI、知识服务只提供现有引用及待核验边界，不宣称平台闭环已完成。

旧基础母版测试与Aside现状不一致，作为Review待确认项；本批不修改UI或删除测试。是否调整该历史验收约束，需要对应Page Type/Platform Freeze依据，不在本批扩展处理。

## 下一批必要准备（未启动）

样品采购专项：读取有效样品/选品Freeze及现有任务、SKU参考价、草稿保存服务；明确采购、到样、测样、确认选品的人员、状态、必填条件、回填证据及隔离Preview验收，保护已登记实际价格和历史贡献。

ERPNext商品一览专项：先锁定只读接口/字段、真实主数据映射、分页搜索和详情Contract、现有权限及失败处理；复用列表/对象母版，不开生产写入、不把规划当完成。

只有Review通过并获得相应批次授权后才推进后续业务。当前PR等待经营者及总工程师Review。


## PR #261 最终Review补充（2026-12-17）

### 终端范围与本次最小变更

现有统一建设标准的Design System及Development Roadmap已归档经营者本次确认的Desktop Web优先约束：手机网页、平板专项适配、PWA及独立APP暂缓；保留现有响应式，不新增/删除手机专用实现；对象、API、权限、规则和公共组件契约终端无关；手机专项另行确认。

本次追加只修改本报告、统一建设标准、原索引的验收依据引用和组件复用说明这4份文档/索引。未增加标准副本，未修改UI、注册表源码、测试、CI、业务逻辑或生产配置。

### Contextual Aside证据与判定

|层级|读取依据|核验结果|
|---|---|---|
|Platform Freeze层|[正式Sidebar / Aside锁定标准V1.0](../../apps/systems/aione/docs/AIONE_SIDEBAR_ASIDE_LOCK_V1.0.md)，2026-08-24，正式锁定，第2、4节|允许hidden/light/standard；不要求常显或填满；替代必须记录原内容、新内容、原因、影响及生效状态|
|既有废弃定义|[Sidebar / Aside废弃标准](../../apps/systems/aione/docs/DEPRECATED_SIDEBAR_ASIDE_STANDARDS.md)|废弃AI常驻、第二Main、必须常显等，不废弃三态本身|
|Page Type Freeze层历史依据|[二级母版V1.1候选](../../apps/systems/aione/docs/BASELINE_V1.1.0_LEVEL2_TEMPLATE_SYSTEM_UPGRADE.md)、[V1.4候选](../../apps/systems/aione/docs/BASELINE_V1.4.0_FIRST_THREE_STAGES_CANDIDATE.md)、[V1.9.5锁定候选](../../apps/systems/aione/docs/BASELINE_V1.9.5_SIDEBAR_ASIDE_LOCK_CANDIDATE.md)|存在候选/阶段性文件，不能将其升级成已确认的新Page Type Freeze。V1.9.5继续列三态；未找到正式批准取消三态的新Page Type Freeze|
|当前具体业务Freeze|[利润分析与共享Aside V1](../product-freeze/profit-analysis-aside-v1-20261130.md)|复用workspace内部sw-split/sw-profit，明确不修改全局Shell Aside；不能作为全局三态的替代依据|
|CURRENT退出机制|[唯一CURRENT及退出标准](../standards/unique-current-and-retirement.md)|明确处理商品之家旧入口等，不包含正式取消全局Aside三态的条款；本轮也禁止据此删除历史测试|
|实际实现|[aside.js](../../apps/systems/aione/js/shell/aside.js)、[aside.css](../../apps/systems/aione/css/shell/aside.css)、[Template Registry](../../apps/systems/aione/js/templates/template-registry.js)|Aside隐藏、清空内容并保留空兼容方法；源码说Context Drawer仍待Product Freeze；企业出版Recipe仍列contextual-aside，不能声称无依赖|
|Git历史|`b7adfe48e44764cd62ace45de6a70ed05fbd7ea2`、`41e2263e760b7e2c070ecebd9399a4a4a6e5767e`，2026-09-05|分别重置JS及移除固定Aside CSS，只证明Implementation Truth变化；提交说明不能替代经营者确认的Product Truth|
|历史测试|[verify-level2-foundation-v1.4.mjs](../../apps/systems/aione/tests/verify-level2-foundation-v1.4.mjs)|仍断言三种data-aside-state选择器，实际报Contextual Aside缺hidden；保留原文件、断言和失败记录|

**正式判定：缺少足够的正式替代依据，不能宣称三态要求已经被正式废止。** 保持VERIFY；不将“main已经隐藏Aside”等同于“产品已批准永久取消三态”。有效Platform职责和具体业务Freeze仍分别适用，本次不创建新Freeze覆盖它们。

风险：未来开发者可能误以为全局上下文侧栏已完整实现；仍依赖它的页面可能只有兼容空方法。该缺口既存，本PR未引入或改变运行行为，也不代表所有业务页面已重验。

后续建议：在经营者授权涉及Aside的批次中，先明确全局上下文辅助的当前Page Type/Platform Freeze及与页面内业务Aside的边界，盘点真实调用，再通过独立Review决定实现和相应验收断言。确认前保留三态历史要求和测试，不恢复旧UI、不删测试、不降低CI门禁。本次不启动该后续任务。

### 最终检查与合并条件

- 正式标准五部分、索引路径/状态/范围、验收依据及终端约束重新核验；不新建第二套标准或组件登记。
- 原9项key/id/requiredBy/fixedOrder/platform/getter Contract保留；16项已有能力源码登记保持，服务单独引用；VERIFY不冒充完整实现。
- Runtime仍指向受保护的aione-pg-dev；商品发现废弃清单仍直接引用2026-12-12定义；没有修改正式连接配置或业务流程。
- 原Baseline Guard步骤与起始main比对，保留完整；新增治理检查继续执行，无修改历史测试以换取通过。
- 本次执行命令与最终Head的GitHub CI结果记入PR正文；历史基础母版失败单独披露，不与CI通过混为一谈。

**合并判定：在最新提交的相关检查及现有CI通过后，具备本批标准治理PR的Merge main条件。Aside差异属于已披露的既有定义/实现缺口，不是本批新增或扩大后的合并阻断项；但阻止宣称全局Aside已完整交付，也是在未来改动Aside前必须解决的前置条件。** 本批不依赖该功能执行，登记VERIFY及风险符合本次Review要求。若最新检查失败或发现运行Contract回归，则须先修复再作可合并结论。

仅提交Review结论，不等于本次已经获准执行合并、部署或下一批开发。生产环境、数据、ERP、权限、费用和现有响应式/手机实现均未改动。
