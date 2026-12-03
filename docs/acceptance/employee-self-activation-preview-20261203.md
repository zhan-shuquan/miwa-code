# 员工自主激活｜最小实现与隔离验收

2026-12-03 JST。独立分支 `feat/employee-self-activation`，基于main/a8f6e34。未激活86009、未部署、未运行生产迁移、未开ERP公网、未改其他员工权限、未创建付费云资源。

## 现有认证复用调查

| 能力 | 实际状态 | 本轮处理 |
|---|---|---|
| 员工与云端唯一身份 | ERP Employee→people/登录邮箱映射已实现 | 不建第二员工库，不创建真实人员 |
| AIONE密码、会话及审计 | 现有employee-auth-service、scrypt、credentials/sessions/audit | 全部复用；不建立独立认证引擎 |
| 邮箱核验 | ERP已有人工邮箱归属核验与verified标识 | 原样复用；登记填写邮箱不等于核验通过 |
| 原生邀请/自行设密链接 | 当前AIONE无此接口，只有管理员临时密码及首次改密 | 增加邀请能力，不再使用管理员临时密码开通本案例 |
| Google登录 | 已有Google ID token签名/audience/email_verified验证＋不可变sub关联 | 保持既有实现，不因邮箱相同自动绑定 |
| Google绑定 | 已有员工登录后使用ERP批准的一次性绑定票据 | 继续复用，无Workspace购买要求 |
| Google原生邮件设密API | Identity Platform/Firebase有能力，但当前代码/依赖未接入该凭证体系 | 不新引入并行身份库或迁移现有密码；不将外部产品存在当成已配置 |

核对源码：`employee-auth-service.js`、`employee-auth.js`、`employee-auth-admin.js`、`erp-employee-identities.js`、ERP employee_auth.py；未发现Firebase/Identity Toolkit密码管理接入。

官方能力对照：[Google Identity认证](https://developers.google.com/identity/authentication)、[Identity Platform REST](https://docs.cloud.google.com/identity-platform/docs/use-rest-api)、[Firebase邮件操作链接](https://firebase.google.com/docs/auth/admin/email-action-links)。原生Google链接管理的是其自身认证账户，不能直接设置AIONE现有scrypt凭证。

## 实现范围

- 复用existing people与aione_auth_credentials，只新增邀请表`aione_activation_invitations`，外键指向既有person。迁移0207仅在独立测试数据库执行。
- 邀请绑定person_id、ERP employee_id、核验邮箱、auth_epoch、授权人及request_id。256-bit随机令牌，数据库仅存摘要；默认24小时，可配置1–72小时。
- 重发生成新邀请并在同一事务撤销旧邀请；重试同一request_id只返回原邀请状态，不泄露或重复生成令牌。丢失投递响应应使用新request_id重发，旧链接自动失效。
- 已设密码或已激活账号不能走首次激活覆盖凭证；账号恢复仍是另外的受控流程。
- 首次设置密码、消费邀请、撤销旧会话与成功审计同事务。并发消费只成功一次；数据库错误回滚，邀请可在修复后重试。
- 账号必须Active、登录已另行批准开启、邮箱已核验、唯一ERP身份关联一致、权限已ERP接管；人员快照和Connector最近成功须在3分钟以内，权限快照必须与最终pool-grants一致。过期、失败或缺失同步拒绝激活。
- 激活不修改Employee、loginEnabled、Role Profile、pool-grants或Google绑定；不自动签发登录会话。完成后员工用既有登录界面重新登录。
- GET页面不消费邀请。令牌放URL fragment，页面读取后移除地址栏fragment，POST提交；不写localStorage，不加载第三方脚本/统计。密码不经过ERP、Connector或管理员。
- 复用来源校验、限流和无敏感信息审计。生产开关`AIONE_EMPLOYEE_ACTIVATION_ENABLED`默认关闭，管理员接口仍使用既有Connector管理身份边界。

## API与使用流程

管理员服务端接口（不得把Connector密钥交给浏览器）：

- POST `/api/v1/employee-auth-admin/activation/issue`：personId、已核验email、actor、唯一requestId、expiresHours。首次返回id/token/expiresAt；用于生成`/employee-activation.html#invite=...`。它**不代表已经发信**。
- POST `/api/v1/employee-auth-admin/activation/revoke`：personId、id、actor。幂等撤销未使用邀请，停用员工也可以撤销。
- POST `/api/v1/auth/activation/info`：持有效token查看编号、掩码邮箱、到期时间；限流、不消费。
- POST `/api/v1/auth/activation/complete`：token、memberId、email、newPassword。校验身份和实时状态后设置首次密码，不增权。

员工：收到属于本人的邀请→核对编号及邮箱提示→填写本人已核验邮箱→自己输入两次密码→成功→回现有登录页登录。管理员不设置、查看或传递密码。

异常恢复：链接过期/撤销/重发后旧链接无效；网络响应丢失时先尝试用刚设置的密码登录，不能重复覆盖；后台按审计核对已消费/未消费。尚未消费且确需重发时生成新request_id；已成功激活不再发首次激活邀请。

## 受限Preview

[本机隔离预览](http://127.0.0.1:8897/)，只监听127.0.0.1。每次启动产生独立合成员工，不是86009，不发送真实邮件、不访问生产ERP。预览入口显示合成编号和example.invalid测试邮箱，进入实际激活页面使用真实隔离后端与PostgreSQL。

前端复用现有认证CSS和登录页面组件，新增激活HTML/JS。浏览器已核验页面、只读员工编号、掩码提示、密码重复输入、限制说明及fragment移除。未用浏览器代员工输入密码；设置密码/登录完整链路由隔离HTTP测试完成。真实员工本人操作仍待人工验收。

本机重启命令：在backend目录运行`node scripts/employee-activation-preview.mjs`。预览heartbeat只更新合成权限快照；它不是生产Connector在线证据。测试与预览共用专用测试数据库时应先停预览再执行测试。

## 实际测试结果

新增12组集成/安全场景全部通过，使用本机`aione_activation_test`独立数据库：

1. 首次设置密码、既有账号登录、people无重复、credential只有一份、不自动会话、不增权；无选品权限被实际employee-master业务准入拒绝。
2. 邀请过期、重发旧链接失效、request_id重试不重复生成。
3. 主动撤销。
4. 未核验邮箱禁止发邀请；弱密码不消耗邀请；核验邮箱变化拒绝旧邀请。
5. 员工编号/邮箱不匹配。
6. ERP身份变化、权限缺失/不一致、Connector失败、过期人员快照均拒绝。
7. 停用/离职员工拒绝，auth_epoch撤销后仍失效。
8. 两个并发消费请求仅一次成功。
9. 在密码更新后注入事务错误，密码和邀请均回滚，恢复后可安全重试。
10. HTTP来源/CSRF、管理接口鉴权、默认功能关闭、超大请求拒绝、成功不设置会话Cookie、重复提交拒绝。
11. 审计/邀请持久化不含密码和明文token。
12. 邀请查询限流及people/ERP身份投影不一致拒绝。

已通过既有回归：password-credentials、employee-auth-service、employee-auth-http、employee-auth-envelope、employee-permissions（9项）、connector proxy headers（12项）、employee-auth-business（真实业务路由/附件范围/管理员/撤销隔离）。Google验证使用现有隔离身份桩/绑定数据，只证明本地契约，不代表真实Google账号联调验收。

`npm run check`通过（含既有后端语法、选品及相关合约检查），新增页面/preview脚本语法通过，`git diff --check`通过。本仓无本次JS变更对应的全仓TypeScript工程，不将语法检查描述为Type Check。远端CI新增了隔离激活测试步骤，但本轮未推送/创建PR，远端CI未运行。

## 本轮明确未实施

- 真实邮件投递、发信域名、供应商配置与真实邮箱核验：待确认。管理API支持生成/重发/撤销链接，不冒充邮件已经发送。
- 86009身份建立、登录开启、实际激活：未执行。
- ERP登记字段正式配置、正式邀请与Workflow/回写部署：未执行；以后字段由ERP Web Form动态维护，不在AIONE硬编码。本次激活字段是认证输入，不是员工登记资料表。
- ERP公网入口、Google身份基础设施迁移、新付费资源、生产迁移/部署/main合并：未执行。
- HR培训核心代码：未改；继续采用先确认活动实际完成再提交培训结果的原生流程。

## 正式启用86009前最少确认

1. 负责人确认86009本人邮箱并安排归属核验、唯一云端身份同步；HR核验不等同于员工登记填写。
2. 确认邀请有效期及受控投递方式/发信渠道、邀请管理员；不得在群聊或日志公开令牌，不传递密码。
3. 单独批准迁移0207、代码发布及功能开关；完成生产只读前置检查后，再批准86009 loginEnabled开启，业务Profile继续为无选品权限。
4. 安排员工本人完成激活/首次登录验收。HR审核人、教材和导师待确认不阻止技术隔离测试，但不能据此标记完整入职通过。

产品与架构仍遵循[组织人才Freeze](../product-freeze/organization-talent-v1-current.md)、[Architecture](../architecture/organization-talent-v1-current.md)。
