# 选品编号与商品溯源 V2

状态：已确认产品规则；工程验收中（2026-11-27）。取代V1对新增选品的xp规则，历史编号永久保留。

- 新编号：ERP原始选品员工前缀 + 东京创建日期YYMMDD + 001–999个人日流水。
- 前缀缺失时拒绝新增，提示管理员补齐。禁止推测或使用测试前缀。
- 原始来源用ERP Employee ID关联；会员号用于登录业务标识，姓名/前缀不充当稳定外键。
- 编号分配历史独立保存，不随选品删除、放弃、分配或转交而删除。
- 同一员工/日期及前缀/日期事务锁防并发冲突；选品UUID保证重试复用。
- 新增入口统一调用selection-number-service；历史选品无编号不在启动时擅自补号。
- Drive后台导入必须明确指定已核实的AIONE_IMPORT_MEMBER_ID；缺失时不创建无来源选品。不从目录名称推测员工。
- 选品编号保持本节规则；正式商品货号采用下方2026-12-22确认的统一ai规则。已有xp、员工货号及SKU永久保留。

## 字段与路径

|含义|AIONE|ERP|
|---|---|---|
|选品UUID|product_opportunities.id|Item.custom_miwa_selection_id（复用）|
|选品编号|selection_no|Item.custom_miwa_selection_no|
|选品日期|selection_date|Item.custom_miwa_selection_date|
|原始员工|selector_employee_id|Item.custom_miwa_selector_employee → Employee|
|当前负责人|owner_employee_id|Item.custom_miwa_owner_employee → Employee|
|登录会员关联|created_by_person_id / owner_person_id|Employee.custom_miwa_member_id（复用）|
|正式货号|workspace.data.item_code|Item.item_code（复用）|
|SKU归属|ERP建档回执|Item.variant_of（复用）|
|平台SKU映射|不新建|MIWA Platform SKU.item（复用）|

平台订单→已有平台SKU映射→ERP Item SKU→variant_of主商品→custom_miwa_selection_id及原始Employee。
不新增订单接口、绩效计算或权限系统。

## 发布与回退要求

先数据库备份、增量迁移0204及ERP增量字段，再候选后端和前端验收后切换。新字段与分配账本保留，回退代码不得覆盖数据库或删除期间新业务。正式发布和实际浏览器结果另记验收记录。

## 正式商品统一编号技术契约（2026-12-22）

经营规则唯一依据为[选品CURRENT](../../product-freeze/selection-pool-v2.md#2026-12-22-经营者锁定统一正式商品身份与编号当前优先定义)，本节记录编号服务契约，不另立CURRENT。

- 所有新正式商品通过现有ERP `miwa_ai.selection_numbering` 申请 `ai` + 六位流水，从 `ai000001` 起；编号不是员工身份，也不是AI制作或上架完成标志。
- 沿用现有编号锁、Series和`MIWA Item Code Reservation`，同一选品复用有效预留；同源已存在商品沿用既有查重关联，不重新建档。六位容量耗尽明确报错，不循环覆盖、不回收历史号码。
- 保留所有历史员工货号、前缀、目录、SKU、人员贡献及业务关联，不迁移或重编号。正式商品号一经建档不随负责人或制作方式改变。
- 新商品无需员工填写货号，不新增员工/AI编号选择按钮。未预留的手填新货号不能绕过自动分配；已有有效预留优先保留。
- 取消此前未采用的mai、mhai及员工编号选择临时方案，统一依上述Product Freeze执行；选品编号、发现编号及会员号规则不变。
- 实际责任、原始发现、同款匹配、录入、采购、制作、发布、运营人员继续使用原业务关联，不能从ai前缀推断或虚构员工。
- 目录、Excel、SKU、原图及成品继续复用[资料交付合同](../../product-file-sync-20261127.md)。建档与文件交付均不构成付费或上架授权。
- 历史商品仅按需选择ai目录映射；其目录别名与新正式商品共用现有ai流水、预留及唯一约束，不能独立发号或重复占用。真实Item、SKU、外部平台编号不变。映射尚未启用时保持旧路径，不允许仅凭目录名推断或建立新Item。
- 实施/验收状态及尚未完成的历史映射见[现有执行报告](../../reports/unified-ai-product-number-live-pilot-2026-12-22.md#pr-276执行核验续记2026-12-22-jst)；制度锁定不代表真实商品已上市。
