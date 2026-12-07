# 功能复用、能力分级与PR #232整合
2026-12-07。代码基线：main 74e01a6305374cba6406a06d137f58ba7c86846a；Preview收尾前497d7f5。路径均相对apps/systems/aione。代码存在不等于线上已部署；本轮不访问生产或运行真实队列。

## 能力分级与复用清单
| 能力 | 已有工程证据/复用入口 | 本轮Preview与正式缺口 |
|---|---|---|
| App Shell/五区框架 | js/config/sidebar-registry.js及既有Shell renderer | 五项导航仅Preview开关；不重写Shell |
| 五项导航/旧深链 | js/config/product-workspace-navigation.js | Preview已实现；正式路由切换和历史链接回归待Phase 1 |
| 列表母版 | js/components/universal-workspace.js；object-action-controls.js | Preview使用同一mountList，compact仅发现启用；生产范围必须后端计算 |
| 选品池/协作 | js/pages/selection-pool.js；backend/src/services/selection-pool-service.js；selection-owner-policy.js | 现有业务复用；前置发现持久化与选品单次关联待开发 |
| 导入/文件 | js/components/file-intake.js；backend/src/services/selection-intake-contract.js；既有上传服务 | Preview规则解析与会话去重可演示；数据库幂等、批次恢复待开发 |
| 渠道 | ERP频道快照契约；Preview channels.js共32渠道 | 正式字典继续ERP权威；32渠道是目录设计，不是已完成ERP扩展 |
| 统一头部 | js/components/business-workspace-header.js | Preview身份区、四阶段定位；成熟表单正式组合待Phase 1 |
| 商品信息/SKU/利润 | js/pages/selection-workspace.js与既有specifications/profit模块 | 已有工程及既有回归；Preview字段示意不能冒充完整计算/提交 |
| 市场/样品 | 既有market-research/sample-testing及对应服务 | 保留金样、锁定、附件与默认规则，不重建 |
| 图片预览 | js/components/artwork-images.js，源于#232有效组件 | Preview已复用；正式图片访问权及生产文件验收留待整合 |
| Work Record/Audit | backend/src/services/selection-workflow.js、work_evidence/work_sessions、selection_workspace_events | 已有基础；发现全角色、结果、去重统计、纠正投影未实现 |
| ERP Connector | backend/scripts/local-erp-selection-connector.mjs；routes/selection-erp-commands.js | 复用现有传输/租约/回执；本轮Preview完全不接ERP |
| 图片制作 | PR #232服务、扫描、模板、确认和传输 | 分支工程/历史限定只读验证，非已上线完整能力 |
| 上架 | backend/src/services/rakuten-canonical-publish-service.js及现有ERP契约 | 既有能力作Phase 3基础；统一多平台Listing未接通 |
| 经营数据 | ERP权威主数据与后续销售来源 | 实际销售/经营利润未接通；Preview不得虚构 |

验证证据分级：当前代码检查、本轮本机交互、历史报告、正式真实验收分别标记。既有正式选品功能不代表新“发现→候选→入池”已经上线；员工角色切换不是真实后端授权测试。

## PR #232整合计划
[PR #232](https://github.com/zhan-shuquan/miwa-code/pull/232)本轮GitHub核查：open、Draft、未合并、mergeable=false；head 067bf59de8ccd9341d53f85c47a306d53df9591c，base a8f6e346e284184358ff77cf3bf042f2cc139b7b。main已为74e01a6，旧head历史CI通过不能证明未来整合通过。本轮不触发重跑、不更改PR状态。

有效成果：商品/选品来源适配、手动做图资料、模板引用、正式目录只读扫描、类型及SKU映射、hash/generation确认、共享传输与发布隔离。已有artwork-images复用保留。旧独立制作工作台布局被统一工作台定义替代；不删除有效后端或整支覆盖main。

Phase 2按依赖顺序整合：
1. 重新盘点届时main、schema登记及0207/0208编号冲突；先核对契约与迁移，不直接套用旧DDL。
2. 选择来源适配、扫描/索引、版本确认、文件传输、类型字典及对应测试的有效差异；和现有File Service、员工权限、Work Record共用。
3. 仅把手动做图/自动做图/成品图片挂入同一个ProductWorkspace，统一SubjectRef和ERP正式货号，不迁入旧独立Shell/工作台。
4. 保留模板可选、外部成品可用、命名规则、目录边界、已确认图片不覆盖、历史扫描不计新贡献。
5. 自动做图接既有ERP能力，费用、执行权限、结果确认独立；不得以图片确认授予上架权限。
6. 执行类型/静态检查、单元、HTTP/DB、临时文件解码、旧选品/市场/利润/样品/Connector回归及完整构建；在新整合head重新跑CI。
7. 真实员工验收两项历史缺口：员工新图保存正式目录闭环；正式采购/样品附件与当前员工权限联合验收。再补自动美工真实授权调用、失联恢复与贡献去重场景。

不宣称PR历史报告中的目录样本已在本轮重验，不复制任何ERP本地源码、人员资料、商品附件、秘密或备份到本仓库。
