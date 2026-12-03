# 员工自主激活：独立审查与远端验收（2026-12-03）

范围：`feat/employee-self-activation`，Draft PR [#233](https://github.com/zhan-shuquan/miwa-code/pull/233)。仅激活功能审查、修复及远端验证，不包含图片制作或其他模块。

## 独立审查

独立审阅代理检查实际 main 差异、Product Freeze、Architecture、迁移、认证服务、HTTP、页面与测试。首轮 Critical 0、High 0、Medium 2；没有将隔离结果当作真实员工验收。

| 问题 | 修复及验证 |
| --- | --- |
| Medium：测试自行采用8 KiB，但真实服务继承图片请求上限 | 提取实际解析器安装函数，server、Preview及测试共用；仅两组 activation 路径限8 KiB，在通用解析器前执行；验证员工端及管理员端413，普通图片请求解析不变。 |
| Medium：只有本地Preview阻止iframe，部署页没有等效响应头 | Vercel激活页路由增加frame-ancestors、X-Frame-Options、no-store、no-referrer；覆盖.html、无扩展名及尾斜线路径，并加入配置契约测试。 |

身份绑定、令牌摘要保存、过期/撤销/重发、事务单次消费、失败回滚、已有密码防覆盖及授权隔离经过独立检查。独立复审通过，两项Medium均关闭，当前审查范围内剩余Critical/High/Medium/Low均为0。审阅代理独立运行了无数据库HTTP探针，确认超限拒绝及既有路径不回归。最新远端CI结果记录在PR正文，避免把旧提交检查冒充新提交检查。

## 员工号登录核验：已通过（代码与隔离测试）

既有 `components/auth/employee-login.html` 提供“员工编号或邮箱”及密码。`employee-auth-service.js` 的 login 按ERP快照的唯一memberId匹配员工号，邮箱登录要求已核验；使用同一people与凭证记录。ERP同步通过metadata.erpEmployeeId约束Employee关联。无需新增身份数据库或登录引擎。

实际86009首次登录仍待验收；本次未开启该员工登录或改变权限。

## 本地验证：已通过

- 13组激活测试：部署安全头、唯一身份、最小权限、过期、重发、幂等重试、撤销、身份不匹配、同步失败、停用/离职、并发、事务恢复、HTTP边界及敏感信息审计检查。
- `npm run check`（后端及既有业务合约检查）；`git diff --check`。
- 所有数据库写入仅使用固定本机隔离数据库，未对生产运行迁移。

## 远端与生产边界

首轮提交ed428e1的11项GitHub Actions全部成功；安全修复提交须重新完成同一组远端检查，以PR最新SHA为准。Actions工作流为测试/静态检查，生产Cloud Build触发脚本仅匹配main。分支Vercel构建为Preview，不能视为生产后端激活功能已部署或真实业务通过。

此次没有合并main、生产部署、真实邮件发送、生产迁移、正式激活邀请或员工授权变更。

## 正式启用前：待验收/待批准

1. 确认86009本人邮箱归属，复核唯一ERP Employee与云端身份关联，以及无选品权限的同步结果。
2. 确认授权邀请管理员、有效期及受控投递渠道；真实邮件收取及旧邀请重发失效需实际验收。
3. 单独批准代码发布、0207迁移、功能开关及86009登录开启。本轮均未执行。
4. 员工本人设置密码、员工号首次登录、基础访问范围及真实Google登录分别验收；Google隔离绑定测试不代表真实Google登录通过。

登记资料审核、HR培训与正式岗位权限不属于本轮完成结论。
