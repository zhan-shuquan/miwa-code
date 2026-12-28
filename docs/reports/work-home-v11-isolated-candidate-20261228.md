# V1.1 独立候选数据库与访问保护

状态：VALIDATING；PR #279。本记录补充并取代此前候选连接正式数据库的执行方案，保留所有原验收记录。手机端暂缓。

## 确认A后的技术补充
经营者已确认资源准备：7天保留、税前增量预算US$40、创建前东京估价不超过US$30、仅合成数据/最小权限、到期停用但不删除。构建、前端暂存和候选执行仍需另行确认。

候选service及两个job现在显式绑定aione-work-candidate-vpc/aione-work-candidate-subnet，Direct VPC仅private-ranges-only；SQL必须关闭公网并绑定候选VPC，子网必须启用Private Google Access，否则在部署前停止。service固定1CPU/512MiB、min0/max1、revision max1、concurrency4、60秒、按请求计费且无CPU boost；job固定1CPU/512MiB、tasks/parallelism1、重试0。preflight和health还校验实际连接的current_database/current_user，拒绝配置看似正确但实际连错库。私网与参数变更必须通过新CI后才能开始资源创建。

## 实现边界

候选服务固定为 `aione-work-candidate`，独立 SQL 实例同名、数据库和用户 `aione_work_candidate`、运行账号 `aione-work-candidate@miwa-aione.iam.gserviceaccount.com`、桶 `miwa-aione-work-candidate-attachments`。不复用 CURRENT 服务、正式 SQL/密码、正式运行账号或正式附件桶。部署使用完整 set-env-vars/set-secrets，避免继承旧连接或外部集成密钥。

启动时校验候选服务/作业身份、数据库名/用户/Unix socket、附件桶、员工认证和禁止合成actor开关；DATABASE_URL、DB_HOST、正式connector等覆盖项导致启动失败。候选API仅开放工作与员工登录相关路由，ERP、外部集成、邀请、管理、AI及其他候选路由拒绝。仍执行已有员工认证和对象权限；不以临时访问凭证替代业务登录。候选使用独立合成员工账号，正式身份验收保持待办，不能把合成身份通过冒充正式员工通过。

前端全路径Routing Middleware与bridge均检查限时Basic凭证、候选标志和完整SHA，缺配置/到期拒绝。用户名称固定candidate，随机凭证至少32字符，只存受控Secret Manager和deployment专用敏感环境变量，不写URL、源码、报告或日志。浏览器使用凭证后仍需独立候选员工登录。中间件覆盖静态资源和直接API，bridge独立复验防绕过；不会把Basic头传给员工认证服务。后端还要求专用访问头及有效期，Cloud Run IAM保持私有。

桥只连接独立服务的同SHA候选标签，OIDC audience使用独立服务地址；响应缺work-candidate-v1隔离标记即失败，不回退正式服务。普通生产未配置候选变量时不启用此门禁，原Preview写入保护保留。

## 候选执行和证明

1. 先完成下表单独获批的资源准备。候选服务须预建为私有、功能关闭且使用完整隔离配置，实际URL必须与受审固定URL一致，否则停止；不猜测替代地址。独立SQL仅安装受审schema和最小合成身份/业务数据，不恢复生产数据。本流水线不创建SQL、执行迁移或播种。
2. 前端先暂存同SHA，设置AIONE_WORK_CANDIDATE=true、AIONE_RELEASE_CANDIDATE_SHA、独立访问凭证和AIONE_CANDIDATE_ACCESS_EXPIRES；不得设置为项目全局生产变量。令牌与后端Secret Manager一致。未创建后端时业务接口应失败，绝不连回CURRENT。
3. 记录实际受保护deployment origin，连同UTC到期时间（执行时未来24小时内）传入新构建的 `_CANDIDATE_ORIGIN` / `_CANDIDATE_EXPIRES`。默认空值拒绝执行。该来源只用于候选登录/同源策略；不修改正式登录来源。
4. 获批新SHA构建后先只读检查SQL与私有服务IAM，部署执行独立preflight和storage-probe两个作业，再部署同digest的功能关闭/开启两份候选服务0%revision；默认正式流量前后回读不变。独立服务预建初始revision只承载其自己的默认地址，不是生产业务流量。
5. 每份revision回读镜像、运行账号、数据库/socket/密码secret引用、health中的SHA/隔离标记/实际revision/schema。任一不符停止。manifest.kind=isolated-acceptance-only；cutover和rollback均拒绝该manifest。
6. 先用无凭证、错误、到期凭证检查首页、静态JS、API；再验证正确凭证仍需员工登录。运行A/B、附件字节/刷新/失败恢复、跨账号拒绝、safe模式只读。对独立桶保存小型合成探针原件及日志，记录实际执行ID/版本/哈希；不得把本机模拟标为云端通过。
7. 候选结果不能直接推广到生产：候选环境变量/数据/运行账号绝不复制到正式部署。正式数据库附件探针、正式身份、备份恢复和生产版本准备需要另行受审步骤及授权；原生产回滚执行器只接受经过真实生产revision验证的manifest。

## 待确认的云端变更清单（未执行）

| 变更 | 精确范围与确认事项 |
|---|---|
| 独立SQL | 东京新实例aione-work-candidate；独立DB/user；私网连接方案、规格、费用上限和保留期确认后创建。schema安装/合成身份播种单独记录；不复制正式数据或会话。 |
| 独立身份/密钥 | 新运行账号仅访问候选SQL和候选密码/access两个secret；不授予正式secret读取。新的候选bridge身份/WIF约束仅绑定指定Vercel项目/environment及候选服务调用；不能默认扩大现有生产身份。所需actAs、Cloud Run Job调用、私有health调用等逐项回读后申请最小授权。 |
| 独立私桶 | miwa-aione-work-candidate-attachments，东京、PAP、统一IAM、7天软删除；新运行账号仅Creator/Viewer。此前已获批正式桶的runtime授权不自动扩展到此新账号。 |
| 私有候选服务 | 预建aione-work-candidate，功能关闭、独立SQL/账号/secret、无生产connector；不授予allUsers或allAuthenticatedUsers。随后获批构建可创建两份候选revision及两个候选job，不改CURRENT流量。 |
| 前端暂存/凭证 | 同SHA production-target暂存但不分配正式域名、不promote；独立WIF配置、临时凭证和最多24小时窗口，只交给指定验收人员。会新增production-target记录，不能称“没有新增deployment”；不等于生产业务发布。 |
| 构建门禁 | 保持人工审批；更新云触发器包含cloudbuild/**过滤项需单独确认。仅按实际新SHA及build ID批准；旧442741e3自动切流量快照仍不可批准。 |
| 备份恢复 | 正式备份恢复到另一隔离目标涉及真实数据复制、费用和权限，仍须单独确认，不复用纯合成候选库进行未授权恢复。 |

以上是可审查清单，不是本次操作授权。禁止合并main、批准Cloud Build或生产发布。新增Vercel官方依赖@vercel/functions用于平台中间件，无新业务对象、表或业务API；复用原员工认证、对象权限、GCS客户端及工作UI。

官方依据：[Routing Middleware全路径及缓存前执行](https://vercel.com/docs/routing-middleware)。云端平台集成和资源能力仍以实际获批部署后的证据为准。
