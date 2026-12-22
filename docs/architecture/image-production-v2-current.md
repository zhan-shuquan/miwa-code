# 图片制作 V2.0｜CURRENT 技术定义

2026-12-22 P1-A候选适配；继承2026-12-03已确认Product Freeze。产品规范见 `docs/product-freeze/image-production-v2-current.md`。阶段二只实现手动与统一成品；自动生成保留明确“尚未接入”结构，发布执行能力恒为false。

## 对象和事实源

引用既有 `product_opportunities.selection_workspace`、ERP Item及变体。未取得货号的选品使用 `selection:<id>` 准备，取得货号后从唯一关联继承方式。ERP商品以已有itemCode定位，重复AIONE关联拒绝写入；不创建第二个Product或SKU主档。

正式图片字节仍在本地/历史ERP交付目录。`image_production_state.scan` 是可重建文件索引，不是新的可编辑正式图库；`erp_product_read_transport` 是有TTL和大小上限的传输缓存。没有生成、上传正式成品、移动或删除图片的API。

沿用P0迁移0217的唯一商品快照及分片传输。候选迁移0218新增每商品业务状态/索引、不可覆盖审计事件及只读扫描请求。mode、progress、确认、readiness、publication分离；progress和ready服务端推导，不接受浏览器提交。版本锁避免并发保存覆盖。

## 命名、目录及SKU兼容

复用ERP `local_images.discover`、`product_paths`、已验证交付清单的来源选择及顺序。使用 `allow_main_override=True` 仅让缺主图商品仍可扫描其他文件；图片ready仍要求主图。新手动文件遵循AIONE `_NN/_cNN`。历史 `_ma/_a/_d/_sku` 和ERP清单保留，清单分类优先。未来自动生成适配同一契约，不在本阶段修改引擎命名。

已配置 Windows 根路径用于员工复制；内部读取仍使用受控容器映射。历史私有交付标记legacy，仅兼容读取，不伪称已纳入V2本地交付。多目录、重复文件、损坏文件、超过资源上限、符号链接越界按既有解析器拒绝。

SKU关联仅使用ERP交付明确sku或Item已保存 `custom_miwa_local_image_stem`，一个图可关联多个稳定变体；不将c01当作第一行SKU。无法映射的SKU图片标记必要异常，不修改正式SKU来消除警告。

## 扫描与确认

扫描请求绑定当前员工、既有商品、随机requestKey；租约90秒、请求有效期10分钟，每商品只允许一个活动核验。重投相同requestKey返回原请求，内容不一致409。Connector仍是现有单进程中的受限只读lane；每次最多一个扫描和两个图片读取，目录列表60秒更新。不得使用新分支代码替换正式运行目录，部署仍需负责人批准。

扫描对完整文件集合做真实编码检查、读取前后stat及SHA256比对；稳定路径生成assetId，内容hash标版本，bindingId标目录。完整快照原子替换；失败保留历史索引并标不可用于当前就绪。缺失只由完整扫描认定，审核事件保留。

确认请求携带generation和明确files[{id,sha256,key}]。服务器先校验当前快照，再排入**只读重扫**；回执再次检查员工/商品权限，确认key包含绑定、assetId、sha256、SKU关联和分类。任一受选文件改变即拒绝此次确认，原有未变图片确认仍有效；回执不直接相信前端ready。取消采用只撤销AIONE确认记录，不删文件。

本阶段按需扫描检测变化，不承诺实时文件监听。当前扫描超过3分钟或连接/员工权限不可核验时不显示可用于当前业务的ready；原图访问和确认失败关闭。过期信息只能作为历史查看。

## API与权限

沿用 `/api/v1/selection-workspace/artwork` 路由：

| 接口 | 行为 |
|---|---|
| GET /workspace?scope=&q=&filter=&page= | 授权商品列表，三视图只改scope |
| GET /workspace/:id | 继承原资料、SKU索引、状态、最近请求和审计 |
| PUT /workspace/:id/mode | 明确选择制作方式，校验version，不启动任务 |
| POST /workspace/:id/scans | 幂等排入只读扫描 |
| POST /workspace/:id/confirmations | 排入真实文件再次核验，通过后保存确认 |
| DELETE /workspace/:id/confirmations/:asset | 撤销采用，校验version，保留文件和审计 |
| GET /workspace/:id/contract | 两来源共用下游数据契约，无发布执行授权 |
| GET /../catalogue/products/:code/images/:asset | 复用分片/哈希校验、thumbnail/preview/original |

Connector使用原token鉴权的 `/connector/catalogue/snapshot|heartbeat|claim|results/:id`；阶段二追加 `/connector/artwork/scans/claim` 和 `/connector/artwork/scans/:id`。只调用 `erp-product-read.py` allowlist动作；数据库READ ONLY，finally rollback。没有任意路径、SQL、方法代理。

每次请求按当前员工投影、登录启用、管理权限或ERP当前负责人进行对象校验。缓存命中不绕过授权。选品资料同时检查AIONE负责人/管理权限；旧ERP没有owner的记录仅ERP管理权限可查看。未关联不会通过货号前缀猜负责人。

## 图片就绪与发布授权隔离

通用条件：完整扫描、本地绑定、主图、可解释分类、已有SKU图稳定关联及全部当前采用版本确认。没有固定9/15张，不强制所有SKU必须有图。ERP楽天图片条件在同组文件上独立检查既有主图最多20张及发布转换后的文件名约束（小写英数/横线/下划线，jpg扩展含名称最多20字符）。这是现有ERP图片条件，不代表商品资料、店铺、最新供应商规范认证或完整上架预检已通过。

新V2确认完全不调用ERP `library.adopt` / `adopt_publish.authorize` / handoff_transfer / publishing。这是新路径的真实解耦，不改旧ERP入口及其既有设置。合同 `publicationAuthorization:false` 意为图片流程**未授予**发布权限，不能覆盖ERP已有授权事实；消费者还必须独立取正式渠道授权。

```json
{
  "schemaVersion": 1,
  "subject": {"selectionId": "existing-selection-id", "erpItemCode": "existing-code"},
  "mode": "manual",
  "progress": "completed",
  "scan": {"generation": "manifest-hash", "bindingId": "binding-hash", "checkedAt": "ISO8601", "assets": []},
  "readiness": {"generic": {"ready": true, "usable": true}, "rakuten": {"scope": "erp_image_conditions_only"}},
  "publicationAuthorization": false,
  "executionAllowed": false
}
```

示例省略文件明细，不代表空图库可以ready。后续发布消费者必须冻结generation/hash，出队再核验真实文件、商品资料、店铺与发布授权，不依据UI状态直接上传。

## 共享能力与开关

前端复用level2母版/App Shell、businessWorkspaceHeader、createUniversalWorkspace、createAssessmentModules、现有sw-split/Aside样式和Design Token。原只读图库图片传输与lightbox抽为 `artwork-images.js`，旧artwork路由转发到V2，不保留平行实现。列表组件仅增加服务端分页结果更新方法，不改变其他页面行为。

后端与Connector须同时配置 `AIONE_IMAGE_PRODUCTION_ENABLED=true` 才启用阶段二。默认关闭；同时须已有 `AIONE_ERP_PRODUCT_READ_ENABLED=true`；无开关时不访问新增表。阶段二不设置正式环境变量，不触发生产迁移。受限Preview使用独立schema、localhost绑定、独立端口合成员工身份及受控临时图片文件，页面身份不能当作正式员工登录验收。

## 下一阶段

最终审阅补充：ERP `selection:<uuid>` 引用规范为 selectionId，既有选品事实在 source 服务只读投影；身份冲突在统一就绪服务失效，员工投影过期也不可有效就绪。普通平铺图片的 ERP 默认分类不作为清单权威分类；单图读取复用 metadata discovery 并校验目标，历史清单完整性仍按 ERP 原规则验证。详见最终 Review 验收报告。

ERP Approved模板按版本/hash引用；输入资产版本冻结；明确费用grant、调用上限和覆盖授权；requestId/ERP task/call对应关系；结果未知先核实、不重跑成功slot；纯本地交付与发布隔离；增量补图及旧图备份。阶段二人工闭环及负责人验收通过后才能进入真实付费联动，不复用AIONE另一个生成引擎。

## P1-A与当前P0唯一读链

P0 `erp-product-read.py`仅新增受控scan动作，复用ERP的local_images/product_paths；现有连接器每轮至多1扫描及2图片请求，扫描错误不污染原读取心跳。所有ERP数据库调用仍在READ ONLY事务内回滚，文件只读。

新扫描是同一对象当前文件身份的权威索引；图片继续走P0缓存与分片服务。新增或修改图片按scan hash读取，删除的文件不得从旧商品快照复活。权限、扫描时效每次核验，缓存命中同样受限。不存在第二快照/图库/传输lane。

沿用全部原确认与审计；前端确认不写ERP。没有可验证的AIONE既有图片任务关联时，不创建虚假任务、不将ERP设计任务标为完成。该实际关联及两项正式人工业务闭环仍需指定商品/员工授权核验。
