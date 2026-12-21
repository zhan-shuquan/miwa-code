# PR #272｜ERP正式商品读取与商品一览 P0 Review

依据：经营者锁定交接提交 `7328df63abae124ec73b8de163e7837c26acaad4`，特别是§5.1。基线 main `0e410e166dec67296f6d4c7793711303f54ac25a`。本文件为本次实现与证据，不是第二套 CURRENT。

## 范围及结论

仅在原 `#/product-home?view=products` 接入ERP正式商品只读投影，原App Shell/导航保留。卡片、列表、详情、SKU、图片及店铺Popover消费同一受权对象。没有新建可编辑商品主表，没有恢复旧product-entry写入，没有启动P1–P4。

生产开关 `AIONE_ERP_PRODUCT_READ_ENABLED` 默认关闭；后端和原连接器均须另行批准后显式启用。迁移0217仅在独立测试schema执行，生产未执行。未改main、正式配置/身份/权限/业务数据、ERP、Drive或云资源。

## KEEP / REUSE / IMPROVE / VERIFY / BUILD

|分类|实际复用及差异|
|---|---|
|KEEP|PR #271原五模块、选品集合、业务编号、任务、互动、计算、默认值；旧商品写入及P1门禁|
|REUSE|现有Windows连接器的Docker stdin/HTTPS/认证路径；PR #232 `067bf59`中的只读事务、员工投影、目录绑定、安全图片读取、分片、租约、权限时效及缓存隔离契约|
|REUSE|Universal Workspace、Object Presenter、Page Header、Batch Selection、列设置、Artwork Images、现有锚定Popover样式/焦点规则|
|IMPROVE|正式商品用显式只读Presenter配置；服务端分页总数；图片来源标签可选，原消费者默认行为不变|
|VERIFY|实际ERP Item/变体、MIWA Design Flow、Platform Product/Store/SKU、Bin及文件绑定；不按字段名称臆造业务事实|
|BUILD|原产品路由的P0消费适配、唯一正式商品只读Contract、两张短期技术传输表；原运行库没有PR #232未合并的缓存表，未盲合0207/0208|

PR #136（8414c64）、#206（bb8a71e）、#209（0ef58b5）仍为未合并Draft。已定向读取元数据和商品/SKU/设置补丁：它们依赖旧AIONE products/product_skus、manualEntry及共享设置，不能当作ERP正式主数据。继承稳定SKU、零值有效、价格与库存来源分离原则，不搬入旧写服务、默认库存或店铺启用规则。PR #232候选Freeze/只读桥已核对；P0只取读能力，不带入扫描确认、生成或发布执行。

## 字段、关系与访问规则

|对象/字段|真实来源与规则|
|---|---|
|正式商品|ERP Item.name/item_code/item_name；只投影未禁用的父商品/单品；variant_of明确归属，不按前缀猜测|
|SKU|Item.variant_of和has_variants；Item Variant Attribute；保留ERP编码，不生成SKU|
|分类/品牌/材质/单位|Item原字段及已存在custom_主要材质1；缺失未记录|
|负责人|custom_miwa_owner_employee→Employee会员编号；保留实际人员，非浏览者/原选品人替代|
|采购价CNY|custom_单个采购价；商品级仅全部SKU同一有效值才展示，不取第一项；0与未知分离|
|库存|Bin.actual_qty按同一stock_uom汇总；任一SKU缺失/单位不一致则未知；不是平台库存/计划库存|
|图片|原local_images.discover/product_paths稳定目录及gallery顺序；有界读取/文件hash，不泄露源路径|
|图片制作|MIWA Design Flow原始status只读展示；当前检查无同货号重复Flow，不从文件数推断完成|
|渠道|MIWA Platform Product→Store；一商品多平台/多店，同平台店铺去重；冲突待核实|
|平台SKU|MIWA Platform SKU→Item，外部SKU/merchant_sku单独保存只读映射，Sync+时间+商品核实证据标记可信；无映射不猜测|
|发布/销售|Succeeded且item_verified/inventory_verified/url/plan/last_synced_at完整才算已有核实发布记录；它不等于当前在售|
|在售价格|仅已核实在售回读、明确币种JPY且范围完整时聚合；实际ERP现有发布plan价格不是当前在售价，返回未知，不请求平台API|
|建档|ERP creation按ERP时区转UTC，显示JST；不使用同步时间替代|
|原选品|显式custom_miwa_selection_id，再核对AIONE对象访问权及精确ERP itemCode；不匹配/无权限不提供深链|

浏览器不直连ERP、数据库、Windows路径。所有请求由原AIONE身份控制，并逐次检查现有ERP员工投影（Active/loginEnabled/collect或research或manage、180秒时效）；管理范围与商品当前负责人规则同原工作空间，且与ERP allowedMembers求交。列表、详情、SKU、图片/缓存一致；图片等待后再次授权。不存在和无权限统一404，撤权403，过期/离线503。未变更任何实际员工权限。

## 技术缓存及最小回滚边界

`0217_erp_product_read_cache.sql`仅包含单行快照状态和有TTL的图片传输任务。不是商品业务表，不保存ERP密钥或个人凭证。快照≤5000商品、时效180秒、60秒刷新；连接器独立read lane，原员工撤权/建档/参数/文件回执循环不等待该lane。

图片队列≤128、总有效字节≤64MiB、单图≤20MiB、2个连接器并发、256KiB分片、90秒租约、10分钟缓存、失败15秒重试。浏览器缩略图3并发、每页24商品，先显示列表再读取图片；图片原图按需。不存在任意方法/路径/URL执行入口。

正式部署及缓存迁移未授权，未执行。未来获准启用需先部署同版后端/0217到授权环境，再启用连接器和读路由。回滚先关只读lane/读路由，再恢复前后端既有版本；这两张技术表可保留闲置直至单独批准清理，不回滚/覆盖业务数据。当前仅本机隔离Preview运行，不改生产开关。

## 真实ERP只读核验

2026-12-21 23:47 JST，现有8081后端容器/site，经 `START TRANSACTION READ ONLY` + finally rollback，执行当前适配器并与原生查询逐项比对：

- ERP Item原始总行数272；P0可读父商品/单品75；SKU身份213；其中56件多SKU。
- 54件有实际代表图；13件有显式选品UUID，62件无显式选品关联。
- 57条去重店铺关系；152条平台SKU映射。
- 全部75件货号/名称、全部213个SKU及规格与ERP原生读取一致。
- 一张实际代表图2,067,228字节，内容hash与索引一致、格式有效；未索引路径被拒绝。
- 本次完整快照/比对/图片读取12.420秒；不是页面响应时间，也不是性能改善百分比。
- FY-222不存在，未创建；没有采用历史报告71条数量代替当前证据。
- 原始商品快照和图像证据仅本机私有保存；Repo只记录汇总，不上传原始商业资料或凭证。

实际ERP输出通过同一Snapshot Contract（按实际捕获时刻核验，不把过期快照用于运行授权）。此证据证明只读源契约，不代表生产AIONE已启用或外部平台当前在售验收。

## 隔离工程验收

现有本机PostgreSQL独立schema与HTTP，80件明确合成商品/两个身份；不是模拟HTML或真实经营成果。

通过：分页唯一/总数、货号名称SKU搜索/分类、86000全80/86001本人40、跨范围404、离职403、写方法405、非法分页/排序、同店冲突、SKU父子冲突、危险链接、零与未知、未核实售价保护；撤权/过期/离线对缓存同样拒绝；连接器身份、重复/乱序快照；真实HTTP队列→claim→lease→图片衍生→分片→hash→读取；独立lane失败不传播到主循环。

本地必要检查：backend npm run check；既有runtime Type Check；相关Lint；15项Presenter/业务卡片/五模块保护测试；现有Release Boundary/Runtime/Connector Recovery；治理检查与22项治理单测。完整GitHub CI以PR最新SHA检查结果为准，尚未完成的检查不得写成通过。

## Preview与浏览器证据

- 86000合成管理者：http://127.0.0.1:8892/__preview/as/86000
- 86001合成员工：http://127.0.0.1:8893/__preview/as/86001

两个端口仅监听当前电脑127.0.0.1，不需要正式密码，不连接生产ERP。换电脑不能使用该localhost地址；公网Vercel页面未绑定本机隔离数据，不当成完整验收入口。

启动：在backend安装既有依赖后，使用现有隔离数据库运行 `node scripts/erp-product-read-preview.mjs`。脚本仅在非production允许运行，所有未启用API拒绝，不回退生产。故障场景`/__preview/scenario/offline`、`images-failed`仅当前本机该身份的fixture；`normal`恢复。

已实际浏览原App Shell中的四列、列表、SKU搜索、商品/SKU详情、店铺Popover、图片放大和列设置。1920×1080、1440×900、1280×800检查四列：Main无页面横向溢出；1280下卡片约218px，长标题两行截断且保留原完整标题，价格范围换行；这不是手机专项适配。6列仍可选，极窄卡片的信息密度较高，需经营者体验，不擅自改变全平台列数。

高清截图由真实浏览器渲染截取，合成标签保留；JPEG捕获转PNG仅格式转换，不重绘或替换页面。交付PNG及剩余异常/双身份检查见本PR最终说明。

## 尚未正式启用/待经营者验收

- 等待本PR真实代码Preview和CI最终Review；不合并、不发布。
- 生产读lane/缓存尚未启用；当前正式站点不会因为此PR获得新读取能力。
- 实际ERP有历史发布证据，但没有本轮可证明的当前平台在售/实时售价；界面明确待核实。未接入Amazon/TikTok不硬编码为已连接或已销售。
- P0不提供正式商品编辑、导入、任务分配、互动写入、图片制作、平台上架/运营操作；无成熟受权只读导出时不假装可导出。
- 图片、价格等变化依赖快照及传输周期，不称实时；本轮不新增云资源、不扩容。
