# ERP自动美工只读桥接 V1

本文是已确认Product Freeze的最小实现设计，不替代ERP业务定义。

## 边界及实现

1. ERP端不安装应用、不迁移表。AIONE仓库的erp-artwork-read.py由连接器通过现有Docker stdin通道执行；只接受snapshot/image枚举，数据库START TRANSACTION READ ONLY，finally rollback。路径/图片字节读取复用ERP api.raw的任务绑定、路径约束与哈希检查。
2. 快照复用ERP library.product领域逻辑，选取cards中selected版本，保留order、imageType、subtype、filename、revision、current、approved、reviewStatus。商品名称只读真实Item，禁用历史示例名称回退。
3. 权限投影来自ERP employee_master.business_permissions及employee_auth.projection，Active且登录启用并有现有选品角色才进入授权。manage或Item负责人明确匹配Employee；不按前缀推断。浏览器看不到allowedMembers/ownerMemberId，后台再与最新员工角色相交，角色降级不继续沿用旧管理员名单。
4. 现有selection-workspace路由挂载只读浏览器入口与独立connector token入口。浏览器不接触ERP URL、文件路径、集成身份或Token。现有正式认证链不变。
5. 同一Windows连接器增加opt-in读取lane，至多2个并行图片任务；无任务等3秒，有任务完成后短暂让出事件循环再拉取；每60秒更新快照，不改变原业务循环。原图优先于预览及缩略图，不能阻塞业务身份撤销及建档处理。
6. AIONE migration0207只有artwork_read_state与artwork_read_transport技术表；不是ERP表或商品主数据。共享PostgreSQL使多个Cloud Run实例可领取/返回同一短期缓存。候选只在现有隔离DB的新schema应用，正式未迁移。
7. 技术限制：10分钟TTL、单图20MiB、总缓存64MiB、128个请求、256KiB回传/下载分片、90秒租约；幂等键为item+asset+source hash+variant+转换版本。已过期记录在周期任务及请求时清理；离线完全停止时可能等待服务恢复后清理，但过期数据不可读取。
8. 每次图片manifest/分片读取都验证员工启用、当前角色、商品关联、ERP快照和员工快照新鲜度（180秒，沿用现有employee-master缓存判断尺度）、连接健康及当前asset/hash。传输等待后再验一次。返回private,no-store；浏览器内Blob退出页面时撤销。已被人看到的内容不能追溯收回，不作虚假承诺。
9. 仅支持JPEG/PNG/WebP，读取端校验真实编码和像素上限；原图核对源hash，派生图核对内容hash。缩略图/预览复用selection-image-preview.imageDerivative，不修改现有调用方。

## 路由契约

浏览器前缀 `/api/v1/selection-workspace/artwork`：

- GET /products?q=&page=：授权范围搜索、24件分页、sync摘要。
- GET /products/:code：该商品当前分类图库。
- GET /products/:code/images/:asset?variant=thumbnail|preview|original：202待读取，200返回分片manifest。
- 同路径追加part=：受权读取一段base64，客户端核对总字节及SHA-256。
- 写方法及未定义业务操作：405。不提供任意ERP方法代理。

连接器前缀 `/api/v1/selection-workspace/connector/artwork`：snapshot、heartbeat、claim、results。仅现有connector token可访问；POST是缓存/传输协议，不是ERP业务写操作。输入字段白名单，租约绑定，拒绝过期/乱序快照及冲突分片。

## 实施开关与隔离Preview

候选路由及读取lane默认关闭，需 `AIONE_ARTWORK_READ_ENABLED=true` 才挂载/运行。当前正式配置与计划任务完全未变。未来若批准发布，启用方式必须单独审核，不能把当前Preview可用当成正式已接通。

artwork-read-preview.mjs绑定127.0.0.1:8876，仅使用现有15432隔离PostgreSQL的artwork_preview schema；不继承DATABASE_URL，不加载任何建档、付费或上架API。它调用与正式候选相同的读取模块，用本地测试会话检查86000/86006对应的真实ERP授权结果；这不是正式密码/Google身份认证验收。

GCS客户端已具备读取/条件上传能力，但本期不新建资源、不迁移永久图库、不写入GCS或现有正式资产表。临时缓存不足时应如实返回繁忙，不自动扩容或绕过上限。

## 回滚与稳定基线

本候选尚未发布；停止8876预览即可停止本轮读取，main不变。临时缓存可过期，ERP无变化。未来回滚使用既有main稳定制品并关闭只读lane，保留业务资料；技术表可留空，不需要破坏性清库。不得执行任何ERP migrate/install或改动自动上架开关。
# 历史说明

此文档保留V1只读桥设计；阶段二CURRENT定义见 `image-production-v2-current.md`。旧产品导航和只读页面定义已废止，权限/传输/缩略图能力作为V2基础复用。
