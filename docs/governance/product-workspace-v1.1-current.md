商品发现交互标准修订（2026-12-07）：以 Product Freeze 与 Technical Design 顶部“商品发现”补充为 CURRENT；旧“批量添加”和平铺工具栏定义被替代。五项导航保持有效。交付见 `docs/acceptance/discovery-interactions-20261207.md`。

真实工作记录与贡献统计补充（2026-12-07）：Product Freeze与Technical Design顶部新增契约为CURRENT，细化此前工作事件定义；业务版本不作为重复计件理由。Preview能力核对见 `docs/acceptance/discovery-work-record-review-20261207.md`。真实实现及员工验收留待正式业务开发，本次未启用统计/积分或其他之家功能。

# 商品上架闭环 V1.1 定义治理

2026-12-07；本分支Product CURRENT：`docs/product-freeze/product-workspace-v1.1.md`。工程稳定基线仍为main；技术方案和Preview在验证中。

## 替代范围与Deprecated List

| 原定义 | 状态及保留范围 |
|---|---|
| selection-pool-v2.md中“来源入口与快速收集堆叠在选品池” | 在V1.1整合范围被替代；直接添加选品池快捷路径及有效权限/导入规则保留 |
| 仅三项商品Sidebar | V1.1导航修订替代为五项；main运行事实暂仍三项 |
| PR #232 image-production-v2-current独立制作工作台布局 | 布局产品定义被V1.1替代；扫描/确认/文件/权限工程证据保留，不删除PR |
| product-information-v1中的图片位置、采购URL/长标题分行 | 仅这两项被V1.1替代；其余字段顺序、物流、辅助信息、计算保留 |
| 旧治理文档要求直接main发布或旧指令V2.0 | 不适用于本轮；按V3.0+V1.1 Branch→检查→Preview→Review→经营者确认 |

引用旧文档须同时遵守本表；旧代码存在不使其产品定义恢复CURRENT。未合并文件不冒充main事实。后续正式Phase实施再将旧文件对应段落加定向替代标记，不做批量删除。

## ADR：统一工作台与渐进式复用

决定：ERP正式商品主数据不变；发现作为前置业务对象，候选与工作记录通过稳定关联共享；统一Workspace组合现有成熟业务能力。理由：避免按阶段复制商品与计算，兼容既有选品和图片工程成果。代价：需要迁移关联、拆分收集职责以及阶段状态/权限回归。拒绝一次性重写所有模块或直接合并#232覆盖当前main。

## 相关规范入口

- Architecture/Object Model/API Contract/Permission Model/Page Type/Shared Component Standard：`docs/architecture/product-workspace-v1.1.md`相应章节。
- Testing Standard：`docs/acceptance/product-workspace-v1.1-tests.md`。
- 核查：`docs/acceptance/product-workspace-phase0-20261207.md`。
- 变更：本分支增加Product Freeze、技术方案、治理索引和隔离设计Preview；没有宣告正式业务上线。


2026-12-07导航修订：此前本分支六项Sidebar（含独立选品池、选品一览）已被五项CURRENT替代。旧文档的历史测试数量仅表示当时版本，不作为当前导航标准。选品池及全部选品在选品录入内保留；商品一览使用跨阶段生命周期投影。
