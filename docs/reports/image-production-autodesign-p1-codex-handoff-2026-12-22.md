# AIONE｜P1 图片制作与 ERP AutoDesign · Codex 开发交接指令

经营者确认：2026-12-22 JST。三个工作台设计锁定；P0最终Preview获经营者验收，PR #272 已合并。此文件是本轮执行交接，不另立CURRENT产品规范。
稳定基线：main `e8f90e216312d393055b7dfda4f33dee3d27efa7`（合并PR #272）；P0验收候选 `142333c86f2dd2b7e2cfc09be8cf6a62259548ff` 的12项Actions及Vercel候选构建均成功。正式发布、生产读lane与缓存启用仍未授权。
分支：`feat/image-production-autodesign-p1`。仅P1。执行顺序 P1-A（手动做图及统一成品）→ 经营者阶段验收 → P1-B（既有ERP AutoDesign衔接）→ P1最终Preview/Review。不得启动P2，不合并、不正式发布。

## 1. 经营目的及权威依据

打开商品 → 查看资料 → 选择手动或自动制作 → 统一成品确认 → 回填图片制作状态，形成可供未来上架消费的交付契约。两套生产流程、一个统一成品交付流程；不重新设计图片制作系统。

- [PR #232](https://github.com/zhan-shuquan/miwa-code/pull/232)，已确认候选 `067bf59de8ccd9341d53f85c47a306d53df9591c`，保留原历史证据。
- [图片制作V2 Product Freeze](https://github.com/zhan-shuquan/miwa-code/blob/067bf59de8ccd9341d53f85c47a306d53df9591c/docs/product-freeze/image-production-v2-current.md)
- [V2技术定义](https://github.com/zhan-shuquan/miwa-code/blob/067bf59de8ccd9341d53f85c47a306d53df9591c/docs/architecture/image-production-v2-current.md)
- [阶段二最终Review](https://github.com/zhan-shuquan/miwa-code/blob/067bf59de8ccd9341d53f85c47a306d53df9591c/docs/acceptance/image-production-v2-final-review-20261203.md)
- [ERP只读桥历史技术依据](https://github.com/zhan-shuquan/miwa-code/blob/067bf59de8ccd9341d53f85c47a306d53df9591c/docs/architecture/artwork-read-bridge-v1.md)
- [P0最终开发交接](./erp-product-catalog-p0-codex-handoff-2026-12-21.md)、[P0实际Review](./erp-product-catalog-p0-review-2026-12-21.md)、[统一建设路线图](../standards/unified-construction-v1.md)及main当前正式规则。

PR #232历史CI/隔离端到端与真实只读已有证据；尚未合并/正式发布，自动执行明确未接通；人工真实文件闭环及正式选品资料联合验收仍缺。历史71件商品、当前P0验收75件/213 SKU等数字是当时证据，不冒充P1当前结果。ERP AutoDesign本地实际最新接口/已批准模板与当前运行能力先做最小定向核对，不以历史代码推断已上线。

## 2. 开发起点与复用约束

读取实际最新main及本PR，核对旧PR #232有效提交、针对性diff与现行导航/规则。旧分支曾落后main 162提交，不能整体盲合、不能基于旧main重开工作台。按KEEP/REUSE/IMPROVE/VERIFY/BUILD最小差异清单执行；保留P0稳定成果。仅在确认不存在适用能力后建设最小适配。

| 能力 | 原有资产（相对 apps/systems/aione） | 处理 |
| --- | --- | --- |
| 商品/SKU/选品身份与读契约 | P0 backend/scripts/erp-product-read.py、erp-product-read-connector.mjs、src/services/erp-product-read-contract.js、src/routes/erp-product-read.js | KEEP/REUSE，唯一正式商品读取投影 |
| 原材料来源 | #232 backend/src/services/image-production-source.js、js/components/image-production-source.js | REUSE，真实已授权资料与精确selection关系 |
| 工作台与手动/成品 | #232 js/pages/image-production.js、backend/src/routes/image-production.js、src/services/image-production.js、image-production-types.d.ts及测试 | REUSE，适配最新统一Shell |
| 图片与传输 | P0 artwork-images.js、既有读连接器；#232 erp-artwork-read.py、artwork-read-connector.mjs、artwork-read-contract.js | 收敛复用，不再建平行快照、图片缓存、传输lane或目录解析器 |
| 现有共享前端 | Universal Workspace、Object Presenter、Business Workspace Header、Main/Aside、Assessment Modules、组件注册、Design Token、Popup/图片Lightbox | REUSE，配置消费，不复制渲染器 |
| 目录/命名/版本 | ERP miwa_ai local_images、product_paths、AutoDesign既有交付清单；正式 AIONE_PRODUCT_IMAGE_NAMING_CURRENT.md | KEEP，不重新定义 |
| 员工/工作协作 | 既有员工权限、对象服务、工作事项及实际任务责任 | KEEP/REUSE，不另建工作或权限体系 |
| 技术存储 | P0 0217只读缓存；#232候选0207/0208扫描/状态/审计 | 核对当前schema、合并重叠技术职责；不得直接套用旧迁移，生产迁移另批 |
| 生成执行 | ERP AutoDesign已有 Design Flow/Design Task/Design Call、批准模板与本机执行器 | VERIFY/最小适配，禁止引入第二套生成引擎 |

现有主入口「商品之家 → 图片制作」及正式导航顺序不改；在既有受权路由接入三个View，不新增平行中心。旧链接兼容。仅该业务入口逐步开放隔离候选；不得解除现行ERP模式的旧product-entry/design/design-center/rakuten等全局门禁，不开启视频制作、商品上架、运营。

## 3. 三个工作台（经营者12-22最终预览锁定）

保留PR #232已确认的原模块、顺序、业务含义及统一组件。采用当前AIONE电脑端实际Shell，固定/共享Header按现有规则，横向Tabs、Main/Aside、全部展开/折叠；折叠仅保存界面偏好。列表复用商品身份、搜索、筛选、分页/图像按需加载、既有状态及范围；手动、自动、成品只是同一对象的View/Scope，不复制商品、SKU或任务。浏览视图不自动选择制作方式，不启动任务。商品一览四模块及已锁定紧凑卡片、列表、销售渠道摘要、人员责任、利润、互动和权限保持不变，只接入其真实图片制作查看入口/状态投影。

Header：代表图、商品名称、正式货号/未分配（允许按原冻结规则前期准备）、选品编号、实际制作人员、SKU数、制作进度；选品历史贡献与制作责任明确分离。原选品人不自动成为美工，不以ERP owner替代制作责任。采用现有任务和明确分工读取；未知如实标记，授权边界不因字段展示改变。

| 手动做图 | 自动做图 | 成品图片 |
| --- | --- | --- |
| 制作方式 | 制作方式 | 商品基础信息 |
| 商品原始资料 | 商品原始资料 | 成品图片摘要 |
| 图片制作要求 | 图片制作模板 | 分类及预览 |
| 本地保存位置 | 制作任务设置 | 图片就绪检查 |
| 成品图片检查 | 自动做图任务 | 图片确认 |
| 修改记录 | 成品图片检查 | 修改记录 |
| — | 修改记录及任务记录 | — |

Aside继承原各视图：方式、实际进度/任务、人员（真实关联）、Connector/目录及时效、成品数、确认、就绪及必要异常；不添加独立新业务。设计示例值、模板、文件名、人员、图像与状态仅隔离合成，不硬编码成真实经营事实。

## 4. P1-A：手动做图及统一成品（先完成）

1. 同一ERP稳定Item/SKU→AIONE商品一览→图片制作工作区。原未建档选品准备遵循冻结定义，正式归档/交付需正式货号与唯一绑定，冲突拒绝，不能据货号前缀猜身份。
2. 原资料按既有受权来源引用（采购图片/链接、SKU、商品事实、卖点、调研、实拍/样品附件），不再次录入/上传。非必要缺资料不阻断。
3. 员工明确选择制作方式，未选不预选。切换不删除图片、历史、确认，不取消已有任务，不产生成本；版本锁与审计沿用#232。
4. 读取已有确定目录和命名/格式/规则版本，提供安全复制路径；员工使用现有工具保存图片，无安全打开能力不伪装打开。不能猜路径、创建猜测目录或强制自动监听。
5. 按原规则扫描真实文件，原子更新索引、hash、绑定、稳定SKU与分类（非实时监听，异常/离线/过期明确）。文件字节仍在原有本地/历史ERP交付目录，技术索引可重建，不建第二图库。图片操作按权限、分页和限量读取，禁止任意路径。
6. 统一成品白底/主图/SKU/详情分类，实际文件名、尺寸、顺序、来源、确认与异常。未知/未映射保留异常，不把c01当作第一SKU。员工手工新图遵循 _NN/_cNN；历史 _ma/_a/_d/_sku、ERP明确清单、旧私有交付保留只读兼容；不自动改名、删除、覆盖、搬迁，不硬编码一律9/15张或每SKU必有图。
7. 整组/单图采用、取消采用复用#232。确认携带scan generation、binding、assetId、SHA256、分类/SKU映射，服务端再次只读扫描并校验当前权限、文件版本和冲突。变化仅使受影响确认/依赖就绪失效，其他有效确认保留；取消采用不删文件。确认不调用library.adopt或任何发布授权/上传/发布入口。
8. 通用图片就绪与楽天图片条件分别复用现有规则/纯函数，必需条件与建议分开；其他平台规则未配置如实标明。不可由客户端写ready；离线旧状态不得当作当前有效ready。回填商品一览实际图片制作状态及可核实制作责任，不改P0其他字段/计算。
9. 原工作之家共用任务与记录：实际有既有任务关联才回填，不为外部手工工具创建虚假执行任务，不重复分派或扩大员工权限；已有对象互动服务不回归。

### A阶段出口（必须先完成）

复用#232已有测试，并对P0新基线进行回归。隔离schema、受控测试目录及86000/86001合成员工验证保存新增文件→扫描→分类/SKU→预览→版本复核→确认→状态回填，涵盖增改删、重复、错误格式、目录冲突、撤权、过期、离线。旧图和发布授权不变。
#232遗留两项人工业务验收：①员工真实新增图片到正式绑定目录的完整闭环；②正式选品采购/样品附件与SKU/卖点等真实资料关联及真实员工权限联合验证。按明确授权使用指定商品/文件/员工，保留现有图，不得擅自写正式目录或生产数据。无授权则标待人工验收，不用合成通过冒充真实验收。
交付P1-A同一PR实际代码Preview、手动/成品截图、CI及证据，请经营者阶段验收。**P1-A验收通过后进入P1-B；不要在A未收口前启动自动执行。** 不另建平行PR或重复做图页面。

## 5. P1-B：ERP AutoDesign衔接（A验收后）

- 首先在既有安全授权内定向读取本机ERP的真实AutoDesign接口、当前Approved模板、任务状态/执行回执、图片交付路径及可用费用/限额能力，记录真实DocType/接口/字段/权限/版本，复用现有成熟实现。未核实标明缺口，不猜接口或自行另建引擎。
- 直接读取ERP已批准模板ID/版本/hash、适用品类、范围、预览（可用才显示）、必要输入；禁止新模板中心/提示词编辑/模型配置体系。
- 自动工作台引用同一原始资产、商品/SKU及版本；允许全部适用/缺失/指定图片范围，全部/选定SKU；默认不覆盖已确认成品，替换需独立明确授权、旧hash及备份。模板必要输入不足仅阻断相应范围，不因可选测样缺失阻断。
- 启动前确定性预检、可审阅输入/模板/范围/覆盖/费用grant/调用上限，报价可靠才显示，否则明确无法估算；不得浏览界面自动创建或付费。仅用现有ERP执行器，建立最小受限命令适配及幂等关联（requestId、ERP task、call/attempt、slot），身份和范围二次校验。无当前费用授权不真实执行。
- 回填实际queued/running/succeeded/failed/unknown_outcome；cancelled仅真实执行器支持，保留ERP原始状态及映射版本。只有真实阶段/张数，未知不伪造百分比；明确失败且安全才单图重试，未知结果先核实，不重跑已成功或可能已计费slot。实际费用/回执关联既有任务；不创建第二任务中心。
- 新自动输出通过同一受限本地交付适配器进入正式商品目录与统一成品索引。先核对既有ERP自动发布联动，独立交付路径不得触发library.adopt、adopt_publish.authorize、handoff_transfer、publishing等发布能力；不更改现有自动发布设置、不激活旧设计入口。生成完成再次真实扫描/版本核验/确认及就绪；允许手工补齐，历史私有交付仅只读兼容。
- P1-B先隔离执行契约、实际ERP只读/无费用接口核验、模拟执行回执明确标示；真实生成/调用付费API或正式目录写入需另行明确授权，不能据路线图视为批准。若安全接口不具备或业务未授权，如实保留不可用状态与最小待办，不能编造成功。

## 6. 统一状态、身份与权限边界

沿用#232冻结状态模型：mode unset/manual/automatic；progress pending/in_progress/awaiting_confirmation/completed；genericReadiness/targetReadiness独立；任务状态独立，freshness/errors独立。生成成功≠成品确认≠图片就绪≠发布授权。成品契约保留正式身份、selection关联、generation/binding/hash、SKU分类、确认、规则版本、通用/平台就绪；publicationAuthorization:false、executionAllowed:false（对发布执行）不覆盖ERP既有授权事实。未来上架另行验证文件及渠道授权，本轮仅交付只读消费契约，绝不实际上传或上架。

ERP为正式商品及AutoDesign事实源；AIONE做业务操作/协作/确认。统一身份及字段访问权保持P0和既有选品约束，display选品人/制作人员不替代owner访问判断。每次读取、扫描、确认、命令受理与回执检查角色/对象/快照时效，权限撤销fail closed；浏览器不直连ERP/数据库/任意目录；现有连接器独立有界lane不得阻塞员工撤权、建档、参数、原工作任务。有限并发、超时、幂等、审计、失败恢复沿用成熟能力；生产开关默认关闭，不增加收费资源。

## 7. 完整验收与交付

- P1-A/P1-B阶段性证据分开。真实ERP只读、隔离业务操作、受权真实生成/正式目录验证、生产上线分别记录；未发生事项标待核实。
- 源数据：商品身份/SKU/目录/选品关联精确，原P0读、搜索、筛选、详情、图片、利润、销售渠道、互动与原选品五模块、三子流程、商品发现和工作之家回归通过。
- 工作台：按已锁定三套模块顺序及真实App Shell，1920×1080、1440×900、1280×800；列表、Header、Tabs、全折叠、Aside、空/错/无权限、图片放大、扫描、确认、自动任务禁用/实际回填及失败恢复。仅合成示例不冒充真实数据。真实截图不是独立静态HTML。
- 数据与安全：双合成身份、真实既有授权规则、重复请求、状态冲突、撤权、路径越界、价格与费用证据、目录/版本变化、旧文件保护、P2发布门禁、无额外生产变更。保护原连接器任务及正式权限。
- 技术验收：全部适用CI和原守卫、后端Type/Lint/Build、现有#232与P0回归及新增必要契约/集成测试；最新SHA结果，不能用旧CI绿灯替代。
- 同一PR提供最新提交、复用差异清单、真实可打开隔离Preview（86000/86001，明确入口和可访问范围）、三个工作台完整高清实渲染PNG及关键交互/异常截图、实际验证结果、剩余人工验收/授权限制、最小回滚。更新已有Product Freeze/Technical Design中确需的P1增量与正式Review证据，不设第二CURRENT。
- 完成后保持Draft/Review，等待经营者确认。不合并、不正式发布、不修改main（本P1分支以外）、不运行生产迁移、不执行正式自动生成/目录写入/修改权限或采购/库存/财务/店铺写入；不启动P2/P3/P4或视频制作。严禁重复开发商品、SKU、图片存储、模板、生成、任务及权限体系。

**本交接只授权P1分支开发与隔离Preview；P1-A验收为P1-B启动门槛。正式启用、付费生成、生产变更、P1合并均另行审批。**
