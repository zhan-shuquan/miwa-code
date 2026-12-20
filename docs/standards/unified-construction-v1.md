# 美和AIONE一体化工作平台｜统一建设标准 V1.0

状态：CURRENT（正式定义）；经营者确认：2026-12-17。
实施状态：本批仅归档与治理。标准锁定不代表所有能力已完成或已上线。
适用范围：平台统一建设原则；不覆盖更加具体且有效的 CURRENT 业务定义。

正式索引见 [standards-index.json](standards-index.json)。索引只记录定位、状态、替代关系和验收依据，不复制正文。历史版本通过 Git 保留。

## Business System

- ERPNext 是正式业务主数据权威；AIONE 承担业务操作、过程数据、员工协作、可视化及 AI 辅助。不得因页面不同复制主数据或绕过正式写入授权。
- 统一业务对象、唯一身份、业务编号及数据关系；同一对象采用不同 View / Scope。编号遵循具体业务 Freeze，不在本标准重新定义。
- 区分业务状态、工作任务、业务事件、工作成果及历史记录；主子业务进度由真实状态及验收条件驱动，不能以保存草稿冒充业务完成。
- 业务事件驱动任务、通知、提醒及后续操作；工作成果关联实际人员和事件，避免重复计算。实际人员、开始/完成时间、历时、对象、结果遵循[工作记录标准](business-work-record-current.md)，系统等待不得冒充人工工时。
- AI 通过统一服务接入对象；确定性问题优先规则、函数、API。AI 建议不替代人类业务责任，不虚构事实或自动扩大权限。
- 商品发现详见[当前业务闭环](../product/discovery/current-closeout-20261212.md)，其他业务读取对应有效 Product Freeze，不重复维护正文。

## Design System

- 继承现有 Header / Sidebar / Main / Aside / Footer 五区职责、12之家及已确认导航，不从临时页面反推平台定义。
- 统一页面类型与共享母版、Design Token、语义图标、表单、字段、明细编辑和基础操作。
- 默认区分查看与编辑；快速录入可直接编辑。按已有 Page Type 使用全页、抽屉、弹窗或行内编辑，不为一个动作增加页面。
- 保存与业务提交分别定义；具备校验、未保存提醒、防重复提交和并发保护。尚未具备的能力标记缺口，不能因本标准声明而算作已实现。
- 搜索、筛选、排序、批量操作及状态反馈复用现有能力；列表遵循[平台列表标准](../design-system/business-list-standard-current.md)，导入导出遵循[现有标准](discovery-import-export-current.md)。
- 2026-12-18商品发现验证公共模式：分组责任业务路线、Main实宽单行工具栏、原位批量选择、统一导入步骤、独占认领反馈及受权关联对象引用。具体Contract继续归属以上标准和Component Registry；其他页面不自动迁移，不复制图片或业务保存服务。
- 本批不修改页面、导航、视觉 Token 或业务交互。

### 当前终端开发与验收约束（2026-12-17经营者确认）

- 当前以 **Desktop Web（电脑端网页）** 为主要开发及验收目标。
- **Mobile Web（手机端网页）、平板端专项适配、PWA及独立APP暂缓建设**，不作为本阶段新增开发范围。
- 保留现有响应式能力；不因本约束新增或删除手机端专用实现，不改现有UI。
- 业务对象、API、权限、业务规则及公共组件契约保持终端无关，不把电脑端展示假设写入公共业务契约。
- 手机端专项建设须由经营者另行确认。暂缓专项建设不等于废弃现有手机业务或取消已经有效的兼容性约束。

## Component System

- [现有 Component Registry](../../apps/systems/aione/js/components/component-registry.js) 是 UI 组件唯一登记处；分为平台框架、页面母版、共享组件、业务组件、基础元素。
- 优先复用 Universal Workspace、Object Presenter、Flow、Object Action Controls；新增页面采用母版＋共享组件＋业务配置＋数据＋规则。
- 每项登记职责、源码、Contract、依赖、使用位置、验收标准和真实实施状态。KEEP 保留；REUSE 优先复用；IMPROVE 在原能力完善；VERIFY 定向核验；BUILD 仅在证明无适用能力并完成 Review 后采用。
- 任务、通知、互动、AI、知识及草稿保存服务见[能力引用与边界](component-reuse.md)，不强塞入 UI 运行时注册表。
- 新组件必须说明现有能力不能满足的原因；成熟技术与 Google 生态优先，但不盲目加依赖。不能把业务组件宣称为已经完成的通用表单平台。

## Engineering System

- 同一适用范围只有一个 CURRENT；正式定义状态 DRAFT / VALIDATING / CURRENT / SUPERSEDED / DEPRECATED 与工程实施状态独立。
- 新标准说明替代关系；更加具体的有效 Freeze 优先。Platform Freeze 管平台职责和公共边界，Page Type Freeze 管母版结构与交互 Contract，Business Freeze 管对象、字段、状态、规则及验收条件。冲突提交 Review，不能让总体标准静默覆盖业务定义。
- 开发前读取索引、具体 Freeze、源码复用能力和真实数据保护边界；采用 Branch → 自动检查 → Preview → Review → main。
- main 是唯一稳定技术基线；本批标准生效不等于授权合并或部署。权限、生产数据、云资源、ERP 写入和费用遵循各自明确授权。
- 继承现有 CI/CD；[治理检查](../../tools/aione-release-checks/verify-governance.mjs)只检查确定性路径、状态、退役定义和注册 Contract。业务语义及跨范围冲突由 Review 判定；不进行全 Repo 重构或审计。
- 运行资源以[当前运行基线](../governance/AIONE_CURRENT_RUNTIME_BASELINE_V1.0.md)及[2026-12-11 ADR](../architecture/ADR-20261211-defer-production-erp-migration.md)为准；aione-pg-dev 是受保护正式库，不按名称清理。

## Development Roadmap

各阶段当前均以Desktop Web电脑端网页为主要开发及验收目标，遵循上文终端约束。Mobile Web、平板专项适配、PWA及独立APP暂缓，经营者另行确认后再纳入路线图；不影响现有响应式能力及终端无关公共契约。

1. 本批：标准归档、CURRENT 冲突修正、公共组件登记及治理门禁。
2. 下一批：样品采购、到货、测样、选品确认真实闭环；并行专项为 ERPNext 真实商品读取、商品一览、搜索与详情。
3. 商品资料、合规、ERP 建档、图片视频与正式上架。
4. 商品运营、采购库存、订单、物流与售后。
5. 经营管理、工作成果、企业知识及 AI 优化。

路线图是顺序而非本批开发授权。下一批先核对现有能力及具体 Freeze、数据读写边界、人员责任和 Preview 验收条件；ERPNext 商品读取须明确只读字段/API、权限及主数据映射。当前批不启动以上业务开发。


## Preview Fidelity / Design Regression

2026-12-20增量：Object Presenter业务卡片采用配置式责任关系、模块状态与指标区，公共渲染器不推测业务事实；字段可作为原业务深链。Business Workspace Header可按消费者选择固定并测量实际高度，不能复制App Shell。归档维度与业务状态独立；真实操作人员与当前责任人分别保留。模块完成状态必须来自既有验证结果，人工工时缺失不得使用业务历时代替。采购任务复用work_items及work_evidence，不新建平行任务体系。适用范围仅本轮选品消费者；其他页面不批量迁移，Preview通过前不宣称跨业务完成验证。

已验收界面以当前正式Product Freeze、稳定实现及经营者确认截图为基线。Preview必须运行本次真实代码，复用正式App Shell、公共组件、权限及保存服务；不得交付独立简化原型替代业务页面。沿用已有完整卡片、列表和工作台，任何设计改变必须有本轮授权。

涉及写入的Preview使用明确标记的隔离资料与合成员工。视觉数据应包含图片、名称、价格、人员、时间及不同业务阶段；不得以缺少主要字段的纯文字空卡片替代最终验收。交付完整页面和关键交互截图，说明真实业务、隔离端到端及尚未验证事项的边界。影响共享组件时记录原消费者回归范围，不为截图改写生产数据。
