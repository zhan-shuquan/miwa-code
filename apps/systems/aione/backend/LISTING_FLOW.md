# 商品上市工作台：启用与边界

入口：工作之家 V1.1 →「商品上市」（`#/work?listing=<选品记录ID>` 可直接打开一个商品）。

## 分工
- AIONE：发现、选品、利润、建档沿用现有选品流程；保存操作记录、图片预览缓存和工作成果。
- ERP：商品主数据、AI美工（MIWA AutoDesign）、日文资料、预检、楽天发布与回读核实，全部由现有程序执行。
- 连接：员工PC上的现有选品连接器增加一条通道，通过 `erp-listing-flow.py` 调用ERP现有函数。ERP代码不需要修改。

## 启用
1. 执行迁移 `0219_listing_flow.sql`（只新增三张表）。
2. AIONE后端设置 `AIONE_LISTING_FLOW_ENABLED=true`。
3. 选品连接器设置 `AIONE_LISTING_FLOW_ENABLED=true` 后重启。

任何一侧关闭该变量即停用，原有选品功能不受影响。`AIONE_SELECTION_ERP_WRITES_ENABLED=false` 会同时暂停新操作。

## 异常处理
- 「确认整套成果」只生成资料并预检，不发布；只有「一键上架」会授权楽天发布。
- 同一操作重复点击只执行一次；ERP回复丢失时标为「未知」，不自动重发，避免重复生图或重复上架。
- 发布结果未核实的商品保持锁定，须在ERP核对原任务。
- 图片、售价、文案提交时校验版本；ERP已有更新则拒绝并提示刷新。

## 本地预览
`node scripts/listing-flow-fixture.mjs --preview`（需要隔离测试库 `aione_selection_candidate`，端口15432），打开 `http://127.0.0.1:8790/#/work?listing=`。预览使用合成商品和ERP替身，不连接ERP、AI或楽天。
