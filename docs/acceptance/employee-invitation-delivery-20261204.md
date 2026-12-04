# AIONE一键员工邀请｜2026-12-04

## 已实现

人才之家 → 员工账号邀请。服务端读取ERP登录邮箱，复用原issueActivation/activate及ERP回写；24小时邀请由Gmail API发送。显式管理员person_id与员工范围，不依赖选品管理权限。浏览器不接触邀请令牌。发送收据记录Gmail message id，幂等、并发互斥、明确重发；超时标记待核实，不自动重复投递。

## 已验证

隔离PostgreSQL发送流程7组、公司邀请9组、原自主激活13组全部通过；密码、身份服务、HTTP/CSRF、ERP权限9项、代理12项及npm run check通过。Chrome本机预览真实点击发送，正确切换已发送/重发。预览只使用合成员工和模拟邮件，不构成真实投递证据。

## 待完成

Google发信邮箱一次性授权、CI、合并、生产0209迁移、配置发布、86004真实邀请投递及本人设密登录。main尚未改变。没有给任何真实员工发送本功能的邮件，没有更改员工权限。

## 发布配置

- AIONE_EMPLOYEE_INVITATION_ADMIN_IDS=86000
- AIONE_EMPLOYEE_INVITATION_MEMBER_IDS=86009,86004（保留86009原流程）
- AIONE_INVITATION_MAIL_FROM=info@miwa-happyhouse.com
- AIONE_INVITATION_GMAIL_CREDENTIALS：Secret Manager注入JSON，包含client_id、client_secret、refresh_token。不得写入仓库或日志。
- 已有AIONE_EMPLOYEE_AUTH_ENABLED与AIONE_EMPLOYEE_ACTIVATION_ENABLED保持启用。

管理员角色仅允许发送已批准范围内员工的邀请，不提供更改邮箱、权限或其他员工操作。已有密码/已激活员工不能被邀请重置密码。

## 一次性发信连接

在MIWA AIONE项目创建专用Desktop OAuth客户端，下载JSON到现有私密配置目录；启用Gmail API。运行backend/scripts/connect-invitation-gmail.mjs PRIVATE_CLIENT_JSON PRIVATE_OUTPUT_JSON，使用info邮箱在Google完成授权。仅请求openid、email和gmail.send；工具验证返回邮箱和scope，回调仅监听127.0.0.1:8941，私密输出文件已存在则拒绝覆盖。输出作为Secret Manager版本注入Cloud Run，不改变已有登录客户端或员工Google绑定。

Google发送规范：https://developers.google.com/workspace/gmail/api/guides/sending

回滚：恢复上一Cloud Run revision流量及上一Vercel生产部署；0209是新增收据表，可以保留，不删除历史记录。
