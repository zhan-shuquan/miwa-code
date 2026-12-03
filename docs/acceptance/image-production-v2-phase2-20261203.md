# 图片制作 V2 阶段二验收记录

日期：2026-12-03（Asia/Tokyo）。状态：独立分支开发验收，未获合并或生产部署授权。

基线：main `a8f6e346e284184358ff77cf3bf042f2cc139b7b`。分支：`feat/image-production-v2-manual`。复用阶段一只读候选实现后按 V2 冻结定义完成手动流程。

## 页面与共享能力

商品之家增加「图片制作」，手动做图 / 自动做图 / 成品图片共用商品身份、列表、工作区。浏览导航不写制作方式；自动页明确尚未接入，无生成/发布执行按钮。

复用 level2 母版、App Shell、businessWorkspaceHeader、createUniversalWorkspace、createAssessmentModules、selection workspace Main/Aside 和配置中的布局比例。列表组件只增加服务端分页更新方法。图库/lightbox 抽成 artwork-images 共享组件，原选品图片读取继续使用 aioneImageBlobInfo 与既有 records/assets API。采购、样品、调研附件分组引用，无新上传要求。

手动工作区展示来源、要求、目录、扫描及审计；成品页展示原始文件名、真实格式/尺寸、ERP 分类顺序、稳定 SKU 身份、缩略图/原图、单图/整组确认及取消采用。取消采用保留文件和历史，文件版本变化后重新检查受影响确认。

## 数据与 API

新增 0207 临时读取缓存/租约、0208 图片流程状态/读取请求/追加审计迁移。没有第二套商品、SKU、成品文件仓库；索引引用原 ERP Item/选品身份，文件保留原目录。未分配货号商品可选择方式；分配后沿用方式与原审计，不重复建档。

接口、状态维度、权限、消费者契约、启用开关见 [Technical Design CURRENT](../architecture/image-production-v2-current.md)。四项负责人冻结决定见 [Product Freeze CURRENT](../product-freeze/image-production-v2-current.md)。旧只读版本产品定义已标记 DEPRECATED；传输协议兼容说明保留。

默认不开启 V2 后端/Connector。实际部署需另行批准，执行迁移并同时配置功能开关。确认仅写 AIONE 图片决策，不调用 ERP library.adopt、adopt_publish、handoff 或 publishing。

## 真实 ERP 非破坏性验证

使用 localhost 隔离 Preview、真实 ERP 只读事务/真实文件、独立 PostgreSQL schema。确认与制作方式写入隔离数据库，不能等同正式环境验收。

| 场景 | 证据与结果 |
|---|---|
| zjl275 多 SKU、本地成品 | 13 个实际文件、4 个稳定 SKU；_01 主图、_02…08 详情、_c01…04 SKU、_ma 白底；真实缩略图及原图可读 |
| 实际确认链路 | UI 整组确认排入只读核验，再次读实际文件后 13/13 确认、通用图片已就绪；重启 Preview、重新登录和重新扫描仍保留确认 |
| zjl296 缺少必要图片 | 真实目录、2 个 SKU、0 个成品；正确未就绪、缺主图，没有创建测试文件 |
| zsq105 历史 ERP 交付 | 19 张、4 个 SKU；尊重 ERP 历史清单分类，不能按简单后缀重分类；原私有交付目录保留，不伪称 V2 本地交付已就绪 |
| 发布授权隔离 | 确认前后 ERP Design Flow 10、Design Task 179、Design Call 207、Listing Task 43 的状态/计划摘要 SHA256 完全一致，无新增生成/发布任务 |
| 折叠与导航 | 全部折叠仅剩标题和摘要；全部展开、自动页导航不改变手动方式；自动页显示尚未接入，无模拟成功 |
| 文件版本变化 | 实际临时目录文件改字节、SKU 关联、绑定变化通过自动测试；未覆盖正式图片做试验 |
| 离线/权限异常 | 隔离 Preview 停止只读消费后，UI 保留 13/13 历史确认并显示“上次已就绪”，扫描和确认禁用、图片不读取；未停止生产 ERP。HTTP 集成覆盖员工过期/撤权、失败扫描保留最后完整索引 |

2026-12-03 12:06 JST 生产连接检查：原正式 Connector 计划任务 Running；参数快照 12:05:33、成功心跳 12:05:37、连续失败 0；26 成功/6 失败命令，9 成功/1 失败任务，无 pending/processing。启动前核对稳定正式脚本与已审核版本一致、队列无可执行任务，按此前恢复授权仅恢复原任务，未部署本分支代码。失败任务保持原状，没有重复执行或强改状态。

原始只读证据留在本机 `.local/image-production-v2/` 与 `.local/erp-recovery/`；不提交个人目录映射、原图或敏感快照。

## 工程检查

- Type Check：V2 domain service、routes、Connector（JSDoc/TypeScript noEmit）通过；不声称把旧仓库全部 JS 转为严格 TS。
- Lint：新增运行时代码、共享读取服务、前端页面/图库组件通过，max-warnings=0。
- Unit：9 个 V2 业务测试 + 既有图片命名/签名校验通过。
- Integration/API Contract：11 个流程/权限/持久化测试 + 12 个 PostgreSQL/HTTP 图片传输测试通过。
- Python 实际临时文件系统：4 个 Pillow 解码/历史目录/SKU/版本变化测试通过；测试不访问正式业务数据库和目录。
- 既有后端 npm check、市场目标、调研、利润场景、样品生命周期、Connector 恢复回归通过。
- 完整静态前端构建含 124 个 Shell/route 依赖解析；完整根 Dockerfile 后端镜像构建及启动依赖闭包通过（不启动服务、不部署）。
- 远端全部检查以 Draft PR 最新提交的 Actions/状态为准，最终链接和结果在交付时补充。

## Preview 与仍需完成的业务验收

受限验收入口：<http://127.0.0.1:8893/preview>，仅当前主机可访问，需本地预览进程和 ERP 容器运行。页面持续提示隔离环境；短期验收 Cookie 不是正式员工登录。

尚未把「员工新做一张图 → 保存正式目录」当作真实生产验收通过：本阶段禁止修改正式目录/覆盖正式图片，已验证现有实际文件闭环和隔离临时文件变化。最终业务验收需负责人选择员工新制作的合法成品，保存后再次扫描并检查真实来源关联。Preview 没有复制正式 AIONE 选品库，因此真实选品采购/样品附件分组的完整业务数据验证仍需受限预发布环境，当前实现复用原 API。

历史目录仅兼容读取，不迁移；没有原负责人字段的历史商品不猜测归属，只由现有 ERP 管理权限查看。文件刷新采用显式扫描/确认前复读，超出 3 分钟显示历史结果、effective usable=false；没有宣称实时文件系统监听。目标平台只验证已核实的 ERP 图片条件，不代替完整商品上架预检。

## 下一阶段

负责人验收手动闭环后，接 ERP Approved 模板版本、冻结输入 hash、明确费用与覆盖 grant、幂等任务/slot、未知结果核实及旧图保护。自动输出通过同一扫描/确认/就绪契约；正式发布仍需独立授权与执行前复核，不复用旧整组采用的自动授权副作用。
