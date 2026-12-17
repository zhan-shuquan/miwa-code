# AIONE 开发入口

从 [正式标准索引](docs/standards/standards-index.json) 和 [统一建设标准 V1.0](docs/standards/unified-construction-v1.md) 开始，再读取具体有效 Product Freeze。索引不是第二份产品正文；更加具体的有效 CURRENT 定义优先。

后续开发在 PR 中明确：
1. 依据的 CURRENT 标准及适用范围。
2. 对应 Product Freeze。
3. 已有组件与服务的复用关系（先查现有 Component Registry）。
4. 是否新增对象、字段、API及必要性。
5. 权限、真实数据及 ERP 边界。
6. 影响范围和回归测试。
7. Preview 验收标准、实际证据及未完成事项。

沿用 Branch / 检查 / Review / main；不得用归档标准代替业务验收或生产授权。保留真实数据及已有功能，不为满足文档扩大开发。治理命令：`node --test tools/aione-release-checks/verify-governance.test.mjs`，`node tools/aione-release-checks/verify-governance.mjs`。
