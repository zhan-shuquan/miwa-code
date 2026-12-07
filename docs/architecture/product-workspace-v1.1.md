> 技术详细附件：实施入口为[Phase 1 Technical Design V1.0](product-workspace-phase1-v1.0.md)。本文保留已确认导入、权限与贡献细则；阶段安排以该入口为准。本轮仍未启动正式开发。

# 商品发现真实记录与贡献统计契约｜CURRENT 2026-12-07

设计补充，尚未实现。优先于下文概括性的“对象+动作+业务版本唯一”：业务版本用于并发/审计，不能因为版本增加就重复计商品成果。本轮无数据库迁移、服务接入、计分或生产写入。

## 已有工程复用证据

| 来源 | 已有能力 | 适配限制 |
|---|---|---|
| `data-code/migrations/0020_work_time_money_result.sql` | work_items/参与关系、work_sessions、work_evidence；证据含 person_id、关联对象、action_code、result_code、happened_at、payload；时段含 active_seconds、来源与置信度 | 仓库定义不是线上部署证明；正式开发须只读核实部署版本及租户隔离 |
| `backend/src/services/selection-workflow.js::recordSelectionWork` | 选品事实写入共享 work_evidence，稳定证据ID和冲突处理 | 新发现动作需要契约适配，不能直接复用所有旧动作的计数含义 |
| `backend/src/routes/selection-workspace.js` | selection_workspace_events记录actor/version/detail；与工作证据关联 | 旧 source-found 在来源URL从空变为非空时产生，不证明主动找同款；历史记录须标记方式未知，禁止直接回填为找同款成果 |
| `js/pages/miwa-work-home.js` | 从既有工作接口读取工作事实、结果/证据/时间 | 本轮不修改工作之家；后续读取同一事实投影，不复制统计记录 |
| `docs/architecture/organization-talent-v1-current.md`、employee-master/employee-auth | ERP Employee、稳定member/person身份投影、现有权限键与业务授权 | 负责人、姓名、岗位标签不能替代真实actor；ERP User Permission并非自动同步生效 |

上表 backend/js 路径均相对 `apps/systems/aione/`。现有审计与工作证据职责分离：审计保留尝试，贡献只读有效业务事实。

## 统一事实契约（逻辑字段，不要求新表）

复用统一 Work Record/证据适配器；发现对象以 `SubjectRef(discoveryId, selectionId?, erpItemCode?)` 关联同一商品身份。进入选品后沿用关联，不复制一份发现贡献；无需为每个动作新建 Work Item。

- 身份：tenant/company边界、canonicalSubjectId、workItemId（已关联时）、actorPersonId（由已验证会话确定）、actorKind、discovererId（可空）、importerId、claimantId、actualFinderId（可空）、confirmerId、poolOperatorId，以及 ownerBefore/ownerAfter。角色字段是事件归属/投影，不是可被后一次操作覆盖的唯一贡献人字段。
- 事件：eventId、actionCode、requestKey/payloadHash、objectVersionBefore/After、occurredAt（服务端可信UTC）、recordedAt、businessTimeZone、stateBefore/After、resultCode、resultSummary、candidateId、evidenceRefs、sourceMethod、causedByEventId、correctsEventId/supersedesEventId、validity及contractVersion。业务日期按Asia/Tokyo生成；补录时间及依据另存，禁止静默回填。
- 候选：保留createdBy/createdAt，修订另存modifiedBy/modifiedAt和修订证据；sourceMethod为active_search / existing_source / unknown，actualFinderId基于真实操作/证据，不取当前owner。多人协作以多条贡献事实表达，不覆盖原作者。
- 事件类型至少表达 imported、claimed、assigned、transferred、search_result_recorded、candidate_created/revised、match_validated、source_confirmed、pool_linked、archived、corrected。search_result含 found/not_found及依据；match_validated明确exact/similar/not_same。来源确认可采用相似款，但相似款不是“成功同款”。
- 交互只增加必要信息：候选来源方式、查找结果/依据；其他actor、时间、前后状态自动采集。打开页面/外链不自动产生工作成功或工时证据。正式来源确认的操作者与候选实际查找人允许不同。

## 写入、幂等、归属与纠正

正式服务在同一事务内校验身份/租户/权限、锁定对象与版本、实施业务变更、写业务审计及共享工作证据。若既有 Work Record 存储跨服务，使用已有可靠事件投递机制和相同事实ID幂等消费；禁止双写半成功产生虚假成果。迁移前核实既有能力，不为统计另建权威数据库。

1. 请求层：租户+调用者+requestKey唯一，相同payload返回既有结果，不重复事实；同key不同payload拒绝。无变化重复确认是no-op，不能通过新requestKey或新objectVersion重复计件。
2. 对象层：导入复用规范化商品身份及导入幂等；短链/社交内容不确定时不强行合并。跨入口发现/选品关联共享canonicalSubjectId。确认重复商品后以受控合并/别名解析重算去重，保留原事实及人员贡献；疑似重复列待核验，不伪称已全量去重。
3. 候选层：同商品+规范化采购商品身份去重；URL跟踪参数变化、候选编辑不产生新候选成果。无法确定身份时标待核验。保留规范化规则版本，不能让单商品多个链接变成多个完成商品。
4. 里程碑层：source_confirmed、pool_linked、validated exact-match等商品成果使用稳定业务里程碑ID。重新确认同一内容只审计；真实更正或返工追加有因果关系的记录，默认商品指标仍按canonicalSubjectId去重。审计事件数不等于成果数。
5. 转交：仅更新当前责任并追加ownerBefore/After、转交人、接收人、原因与时间；原员工的候选、查找结果及处理事实保持归属。不能通过转交将全部历史成果转给新owner，也不能将管理者分配计入被分配员工的主动认领。
6. 更正：错误事实追加作废/更正引用及理由，不能删除审计；统计读取当前有效事实投影。未知历史身份、主动查找方式缺失、旧source-found仅有URL等情况均保留unknown，不倒推贡献。

## 只读统计契约与去重

正式统计查询输入：员工范围、业务日期区间、原始发现渠道、业务状态、stateBasis（event/asOf）、asOf、业务时区；服务端先限租户与授权对象/员工，再聚合。管理者身份标签不自行授予范围，普通员工不能篡改参数获得团队结果。贡献历史保留与当前详情访问权分离：转交不删除贡献，也不自动给原员工当前商品详情权限；只按既有授权返回可见事实或脱敏汇总。导出遵循同样权限。

返回：指标口径版本、时间/状态依据、数据更新时间、来源完整性、未知/待核验数量、商品去重总数、个人贡献明细及有权限的证据链接。未接通返回“未接通”，不能伪装为零。可选缓存/视图只可由事实重建，不能人工维护第二份统计账本。

- 认领、处理、未找到等期间指标：先过滤有效事件与时间，再按指标规定的canonicalSubjectId去重；个人维度加actor/actualFinder角色。跨日有真实新增工作可在不同期间体现参与，跨期间总数重新取并集，不累加每日去重数。重复重试/no-op从源头不进入有效事实。
- 候选数按canonicalSubjectId+canonicalCandidateId，归属首次有效创建者；后续实质修改可留处理证据，不冒充新增候选。
- 成功同款按有效match_validated且exact、sourceMethod=active_search、有真实actualFinder及证据筛选；归属实际查找人，不归属仅点击确认的人。直接确认现有来源只进入确认来源/处理指标；未知方式不进入主动找同款指标。
- 确认来源与入池按商品去重，并展示实际事件贡献人。多人真正参与时可各保留参与事实；管理者总计取商品并集，禁止把个人参与数之和标为完成商品总数。
- 未找到为有效查找结果，不等于当前无来源。后续找到保留早期真实结果；历史结果与当前状态分别展示。
- 处理中是asOf的状态/责任快照：未归档、已有负责人、尚未确认来源或入池且仍在查找/待确认；未找到结果不默认当作持续工作，明确恢复查找后才重新进入。历史截止查询须从状态/责任事实重建；不能拿现在owner计算过去存量。

实际耗时只读既有work_sessions的有效时段/经核验工时证据，记录来源、暂停/结束及重叠处理。按人消除重复/重叠，跨任务重叠不可双计；外部查找无时段证据显示未记录。`elapsed = resultAt - claimedAt`只能标“自然经过时间”，不能写入active_seconds或用来推算工资、积分。本轮不实现时间采集。

## Preview核对与正式验收门槛

当前 Preview 没有接通上述共享事实服务或统计查询。已有 `events[{action,actor,at}]`、候选actor及原始角色只能演示路径；缺少事件ID/幂等、状态快照、查找方式、不可变创建者及真实工时。统计入口也未实现。本轮仅记录缺口，不把演示事件迁入正式贡献。

正式开发须通过 `docs/acceptance/discovery-work-record-review-20261207.md` 中真实员工、重复提交、并发认领、跨人转交、多候选、直接来源及权限验收后，才能声称真实记录/统计可用。工作之家、人才之家、美和AI、工作积分仅为未来共享消费者，本轮不新增其功能。

# 商品发现交互补充｜CURRENT 2026-12-07

本轮仅 Preview 与共享组件可选能力，不迁入正式业务服务。

1. `universal-workspace.js` 新增 opt-in `toolbarMode: compact`，重组原控件节点到筛选/更多 disclosure，复用原筛选 state、视图、列数、排序、分页和状态渲染。默认模式不变。`level2-components.css` 承载精简控件和 opt-in `data-page-primary-header` 的移动吸顶规则。
2. `object-action-controls.js` 只渲染对象主操作/更多及上下文选择栏，不决定业务权限。`discovery-model.js` 统一计算可见 Scope、状态、单项操作和批量操作交集；卡片/行使用同一配置。`performDiscoveryAction` 执行前重新核对对象可见性、状态和角色。
3. 仍使用 `app.js` 的同一个 `mountList` 与同一 records 集合；只为发现提供字段、筛选及操作配置，无新数据库/API。先限可见范围，再筛选、统计、分页、导出。筛选变化时移除已不在结果内的勾选，避免隐藏选择误操作。
4. 分配只适用于未认领对象，转交只适用于已有负责人对象，分别记录操作。保留当前管理者权限，不因新菜单授予员工转交权。正式后端权限没有任何修改；Preview 执行检查不是生产授权验证。
5. 添加继续复用 `openImport`、`file-intake` 和原有解析/去重/草稿机制。商品发现详情继续复用 `renderProduct`、`sourcePanel`、`candidatePanel`、图片组件和工作记录；没有创建第二套工作台。
6. 进入无权限 ID 时先清空上下文再显示拒绝页，避免 Aside 泄露。导航不改变业务状态；明确的认领、分配、转交、确认来源、归档、入池才更新演示记录。
7. 手机只有一个主按钮，通过 opt-in 页面标题吸顶保持可触达；移动 overflow compatibility 只在存在该 opt-in 标记的页面启用，不修改 Shell 源码或底部导航。原生 dialog 位于顶层，避免按钮盖住弹窗。

验证：`check-discovery-interactions.mjs` 使用隔离浏览器会话内的明确演示对象；原发现全流程、图片/去重、五项导航/旧路由回归继续执行。没有将测试数据写入经营者浏览器会话。

# 统一商品工作台 Technical Design V1.1

状态：技术方案候选，等待整体产品Preview确认；不是已上线能力。基线及证据见Phase 0报告。Product Truth以`docs/product-freeze/product-workspace-v1.0.md`为唯一当前范围定义。

## 架构与对象

ERP Item / SKU继续是商品主数据权威。AIONE新增前置ProductDiscovery与ProcurementCandidate，关联既有product_opportunities；不新增第二套正式Product/SKU。

ProductDiscovery保存id、tenantId、version、原始URL、规范化URL、rawShare、channelId、discoveryMethod、title（可空）、发现人（可空/待确认）、导入人、importBatchId、ownerId、referenceAssetIds、archivedAt。claim状态、sourcing状态、poolSelectionId分开；展示状态由事实推导。未知发现人不得填导入人。

ProcurementCandidate保存discoveryId、采购URL、平台ID、供应商、价格/币种、MOQ、同款判断、创建人/时间、确认人/时间；confirmedCandidateId唯一指向被采用候选。进入选品后继续引用同一候选表。已有来源明确也执行一次确认，跳过搜索不等于跳过确认。

ImportBatch及ImportRow保存原文、字段映射、错误、排除原因、结果id。幂等键作用域为公司+操作者+requestKey，payloadHash不一致409；同平台确定商品身份有唯一约束。SNS同内容或短链接只能提示疑似，不能推定一个页面只有一个商品。

统一SubjectRef = {discoveryId?, selectionId?, erpItemCode?}，所有ID来自持久化关联。无正式货号时显示选品号或发现ID，禁止前端伪造ERP身份。图片识别图、原始资料、成品索引分开。

## 服务与API候选契约

| 接口 | 输入及约束 | 输出 |
|---|---|---|
| POST /api/v1/product-discoveries/imports/preview | paste/images/workbook + mapping + encoding；大小/行数/文件类型限制 | draftId、行状态、原文、规范化来源、重复依据 |
| POST /imports/:id/commit | version、requestKey、已修正及排除行、发现人证据 | batchId、各行成功/重复/失败及对象ID |
| GET /api/v1/product-discoveries | scope、q、filter、sort、cursor、limit | 经过公司及对象权限过滤的分页结果 |
| POST /:id/claim 或 /assign | version、requestKey；assign额外管理权限 | 最新owner、version、事件 |
| POST /:id/candidates | version、候选采购事实 | candidateId |
| POST /:id/source-confirmations | candidateId、version、requestKey | 被确认来源引用 |
| POST /:id/pool-link | confirmedCandidateId、version、requestKey | 既有selectionId或新建selectionId；重复请求同结果 |

错误沿用平台JSON错误格式，明确400字段错误、403无权限、409冲突、413体积超限、503依赖不可用；不将外部采集失败作为原始记录保存失败。上传采用已有File Service。导入解析复用selection-intake-contract，纯规则提取到共享层后两入口调用同一个实现。

pool-link在一事务内锁发现行、校验权限和确认来源、查既有关联、调用现有createOpportunity/编号服务、写关联和工作事件。不得前端先创建再另一次更新状态。重复采购身份返回冲突及可访问的既有对象，不能泄漏无权限商品信息。

## 外部URL与文件

保存原始资料不执行外部请求。需解析时使用统一受限抓取Adapter：HTTP(S)、禁凭据、DNS/IP公私网校验、逐跳重定向复核、拒绝回环/私网/link-local/metadata/IPv6本地地址、DNS重绑定防护、超时/字节/跳数限制。无白名单能力时只保存原始短链接。无法登录/验证码交给人工，不绕过。

xlsx复用ExcelJS；CSV先BOM/严格UTF-8，再允许人工CP932选择，解码失败保留可修正错误。URL、分享内容、图片至少一项。公式不执行；本地图片路径只提示补传。图片分组由员工明确选择，同草稿跨三入口持久保留。服务端重验预览结果，不信任客户端完成状态。

## Page Type与共享组件

保持五区职责，复用现有Shell、Header、Sidebar、Footer。发现=渠道目录View+统一对象列表View；找同款=对象工作台的采购来源模块；商品=businessWorkspaceHeader+四阶段路由+原有录入模块。阶段查看状态仅URL/UI状态，不写业务完成字段。

列表复用createUniversalWorkspace/选品池成熟操作；Tabs复用sw-workspace-tabs；媒体能力复用PR #232 artwork-images并补全关闭语义。不克隆商品表单、SKU/利润/市场/样品业务。正式Phase 1只移动已有DOM控件/共享组件，绑定、锁定和保存函数保持原契约。未保存数据通过原draft-save服务保留，离开对象时提示。

渠道唯一权威仍为ERP MIWA Selection Channel；扩展logoAssetId、domains、sort、enabled、允许无official_url、发现方法分类。迁移保留现有ID和未知有效渠道。Preview配置是V1.1目录展示提案，不用作正式字典或生产初始化脚本。

## 权限、工作记录与审计

所有服务端操作重新校验tenant、active employee、对象owner或管理能力；认领原子比较owner为空，转交版本冲突返回409。管理者和员工同一Page Type，仅Scope及操作不同。员工不能通过切换Tab获得管理权限。

WorkEvent明确actorId、discovererId、importerId、ownerId、reviewerId和occurredAt。商品发现贡献幂等及去重以本文顶部“真实记录与贡献统计契约”为准；业务版本仅用于并发及审计，不作为重复计件理由。审计记录保留尝试；scan事件不是制作贡献，历史导入不默认计件。图片确认需PR #232 generation/hash复读，不覆盖成品。当前不计算任何积分或佣金。

## 图片制作与Listing

#232按文件/能力增量整合，不整支覆盖main。优先source、scan、confirmation、transport、type契约；制作三Tab挂统一ProductWorkspace。所有模式共用正式索引；外部模板只是版本引用。自动做图只有ERP Connector能力确认后启用，并需独立费用授权。

Listing Service通过Platform Adapter使用已确认商品/SKU/图片/文案快照；按platformId+storeId独立记录。ready、授权、任务、发布结果分离，图片确认不赋予发布权。本轮只做预留结构，不接真实执行接口。

## 数据迁移、兼容及回滚

本轮不执行迁移。Phase 1发现持久化采用最小增量模型及可空关联字段，先dry-run盘点，再受控迁移；既有选品保持原ID和历史链接，未知发现人/采购确认不可推断补值。先兼容读取后切写入口，唯一索引建立前输出冲突清单。关闭新入口可回滚界面；已产生发现与关联须保留，禁删表丢审计。PR #232 0207/0208须核对实际迁移登记和当前序号冲突后再制定正式迁移包。

## 验收与发布门槛

本轮验证导航、共享组件、解析、草稿、关联和隔离。26项真实业务场景在独立Testing Standard逐项跟踪；UI演示不能标为真实业务验收。正式Phase顺序为1发现与录入→2图片制作→3商品上架，按各阶段真实验收推进。任何合并main、生产写入、权限变更、付费生图和真实发布均需经营者确认。


## 2026-12-07 五项导航修订（本轮CURRENT）

一级导航唯一配置：`js/config/product-workspace-navigation.js`。商品发现、选品录入、图片制作、商品上架、商品一览。旧六项定义被替代，正式运行开关仍只在隔离Preview启用。

第二层Tabs由同一配置提供。后四入口调用同一个renderList / mountList和createUniversalWorkspace；第三层统一renderProduct不按入口复制。scope写入URL，返回列表保留入口及scope。旧view=pool转entry&scope=pool，旧view=list转entry&scope=all；保留id与其他查询参数。历史entry?id仍定位资料录入。

`preview/workspace-v11/list-model.js`为只读投影：发现状态仅用于发现；图片状态pending/active/completed、上架状态pending/active/published独立；归档与生命周期筛选分离。图片本机预览、浏览Tab、填入文案均不会推导业务完成。无已核验数据不生成利润或销售数字。

商品一览包含同一records集合中的selectionId或明确erpItemCode关联对象，排除纯发现线索，支持未关联选品的ERP商品；正式接入后由统一服务投影ERP权威主数据，不新增第二套商品或SKU表。当前仅演示契约支持，未声称ERP实连。

权限先过滤再做Scope、统计、搜索、导出和分页；沿用Preview原有管理者/负责人可见规则，普通员工不因“全部”查看他人商品。直接输入无权限ID也拒绝工作台展示。原正式后端权限文件未修改。

新增选品池入口复用同一导入弹窗，直接创建演示选品关联；发现导入仍保持发现身份及原采购确认流程。原main成熟选品池、选品一览、编号、导入服务、权限API均保留，本轮不迁移正式业务或执行数据库变更。
