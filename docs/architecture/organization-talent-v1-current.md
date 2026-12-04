# 组织与人才管理 V1.0｜Architecture CURRENT

> 2026-12-04 CURRENT 更新：账号开通以[公司邀请流程](../product-freeze/employee-company-invitation-current.md)为准。下文 2026-12-03 的先降权、人工核验后邀请及待授权限制为历史阶段记录，不再作为 86009 本次开通前置条件。

2026-12-03。CURRENT 为正式架构约束；下列待开发适配尚未实施。产品原则见 [Product Freeze](../product-freeze/organization-talent-v1-current.md)。

## 复用映射

| 逻辑对象 | 正式来源/既有实现 | 缺口与最小处理 |
|---|---|---|
| Employee | ERP Employee；稳定 member ID；AIONE people 是身份投影 | 不另建员工主档，不按姓名改绑 |
| Organization Role | Department、reports_to 及批准的责任记录 | 没有已部署的四级身份字段；先人工认定，必要时 ERP Customize Form 字段，不建角色引擎 |
| Position | Designation、Employee.designation | 主岗位单值；无原生停用字段；多职能先由技能和任务体现 |
| Capability | Skill、Employee Skill Map、Employee Skill | 动态目录可配置；阶段和证据必要时扩展原生记录，不另建数据库 |
| Permission | Role、Role Profile、DocPerm/Custom DocPerm | AIONE 目前只解释五个选品权限键，需最小扩展才可精确区分提交/审核等 |
| Scope | ERP User Permission；AIONE 现有负责人/公共池规则 | User Permission 未被现有 Connector 同步；必须服务端适配，不能声称 ERP 配置自动作用 AIONE |
| Work Record | 原生 Project/Task/ToDo、Training Event/Result；现有选品事件 | 只关联原对象与业务证据 |
| Performance | 原生 Appraisal/Goal 可用；业务成果引用 | 本阶段不建立考核系统，不自动计分 |

## 身份与授权流

Employee → 现有 miwa_ai.employee_master 白名单投影 → 出站 Connector → AIONE erp-employees 缓存 → people / 登录邮箱关联与现有业务授权执行。

Employee.custom_miwa_aione_role_profile 与 User.role_profile_name 用途不同。前者被现有五键映射消费；后者是 Frappe 用户角色组合。只配置 User Role Profile 不会自动配置 AIONE 业务权限。

ERP User 不是 AIONE 登录必备条件，但原生 Task 分派、员工自助门户需要有效 User 关联。原生 Employee.create_user 会追加 Employee 角色；必须审核该角色实际权限及 User Type，不能承诺它天然等于只读最小用户。

现有五键：research、collect、assign、manage、manageGrants。管理身份、岗位、技能不参与自动映射。新增 Role 的名字若未纳入适配不会在 AIONE 自动生效；ERP 中增加 Role Permission 也不会自动限制云端自有 API。

现有权限撤销依赖下一次有效同步；离线不得声称即时撤权。未接管历史员工存在兼容授权；已接管员工清空 Profile 撤销而非恢复旧授权。修改某员工应只改其 Profile 引用，不编辑多人共用 Profile 定义。

## 入职、学习与能力

Employee Onboarding Template → Employee Onboarding 提交 → 原生 Project/Task → 按 user/role 分派 ToDo。当前 Job Offer 必填，employee 只读并按 Job Offer 找档案；需真实录用记录及 Holiday List。既有员工不得调用 make_employee。

无真实 Job Offer 的既有员工，优先复用 Project/Task/Training 做过渡，不伪造 Job Offer，不绕过校验；是否使用受控既有员工适配另行批准。模板 role 会分派给所有该角色的启用用户，不能填通用 Employee 以免广播；首例优先指定实际负责人 User。

岗位差异可配置不同 Onboarding Template；Training Program 没有 Designation 字段，自动岗位分配尚不存在。先由 HR 按岗位选择 Program/Event 并加入员工。Training Result 记录时间、成绩、意见；Employee Skill Map 由负责人据真实结果更新，不自动变更权限。

Wiki 是教材来源，ERP 是培训/技能事实源。AIONE 如需个人学习清单，应读取/呈现原 Task、参与的 Event、本人 Result、授权范围内的 Skill Map，不新建课程、进度或证书事实表。不得把整场培训的其他员工成绩返回本人。

## 网页资料补充

原生 Web Form + Web Form Request + 一个最小资料补充申请 DocType + Workflow。该申请是待审资料，不是第二员工主档。Doc Values 固定 Employee Link；访客不得选择 employee、user_id、member ID、role、department 或 login flags。

批准后自动回写需一个最小受控 ERP 服务：固定现有 Employee、字段白名单、验证申请状态及审核人、Employee.modified 乐观锁、唯一申请处理标识、事务和审计；冲突转人工，不重复创建、不覆盖未授权字段。无本阶段开发授权前由 HR 人工核对回写只能算过渡，不能标记自动回写完成。

公开入口只映射表单与必要资源/方法，通过主动出站隧道接入本地；不是通用 ERP 代理。拒绝 Desk、登录注册、通用资源API；校验表单标识、密钥、有效期、请求大小、Origin/CSRF。不泄漏密钥到日志，不开放全局 Guest Employee 读写。

## 最小开发边界与验收

必要增量：批准后资料白名单回写；员工统一入口对原生任务/培训记录的受限读取和反馈适配；如需真实本人草稿实践，现有权限投影增加相应独立动作/范围检查。三项都扩展现有服务，不开发 HR/LMS/RBAC 引擎。

当前仅有五键权限不足以保证“只实践不正式建档”；不得用隐藏按钮、空货号前缀或员工承诺替代服务端拒绝。新增适配须保持既有员工授权，未知动作默认拒绝，逐路由校验，单测覆盖越权、撤销、离线、旧快照、重复请求。发布仍需专项授权。

本轮仅批准86009单人过渡降权，不迁移、升级、激活账号或执行本人登录。完成标准为真实员工自助登记、审批、账号首次登录、学习记录、真实案例与负责人确认的证据链；隔离测试只证明技术行为。

## 第一阶段验证补充（2026-12-03）

降权已执行并通过云端最终grants只读核对；见[实施记录](../acceptance/86009-onboarding-phase1-execution-20261203.md)。无选品Profile只作过渡，不作为新基础角色模型。

本机HRMS16实际按Holiday List Assignment确定已有员工有效假日表；仅填写旧Employee.holiday_list不足。86009及所属公司没有已提交Assignment，仍待配置。隔离验证补齐真实对象结构后，Onboarding能绑定既有合成Employee并生成Project/Task，不需重建Employee。

Training Result在Scheduled活动下自动完成状态失败已复现。配置优先方案：HR核实真实活动已结束，将Event设Completed，再提交Result；该原生顺序隔离验证通过。本轮不修核心HRMS或升级。

原有AIONE首次设密依赖管理员临时密码，不符合新要求。现已在独立分支完成最小替代及隔离测试：复用现有认证服务，绑定已核验Employee的单用途、短时、一次性激活邀请；服务端保存token摘要，员工直接设置密码，不把密码经过ERP、Connector、管理员或聊天。事务校验loginEnabled、本人身份、过期/撤销/重复消费；权限保持原ERP快照，不通过激活扩大权限。生产TLS、邮件投递基础设施、身份核验与正式上线需另行确认，生产功能未启用。原生Frappe重置User密码不能用于设置AIONE独立凭证。见[激活验收记录](../acceptance/employee-self-activation-preview-20261203.md)。
