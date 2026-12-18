# 组织与人才管理 V1.0｜Architecture CURRENT

> 2026-12-04 CURRENT 更新：账号开通以[公司邀请流程](../product-freeze/employee-company-invitation-current.md)为准。下文 2026-12-03 的先降权、人工核验后邀请及待授权限制为历史阶段记录，不再作为 86009 本次开通前置条件。

2026-12-03。CURRENT 为正式架构约束；下列待开发适配尚未实施。产品原则见 [Product Freeze](../product-freeze/organization-talent-v1-current.md)。

## 复用映射

| 逻辑对象 | 正式来源/既有实现 | 缺口与最小处理 |
|---|---|---|
| Employee | ERP Employee；稳定 member ID；AIONE people 是身份投影 | 不另建员工主档，不按姓名改绑 |
| Organization Role | Department、reports_to 及批准的责任记录 | 没有已部署的四级身份字段；先人工认定，必要时 ERP Customize Form 字段，不建角色引擎 |
| 正式职位 | Designation、Employee.designation | 少而稳定的职业分类；不等于专业主岗 |
| 专业岗位 / 主岗 / 兼岗能力 | 已授权最小自定义目录MIWA Job Function、兼岗子表及Employee字段 | 主岗Link单值；兼岗Table MultiSelect引用同一目录；未给任何员工赋值 |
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

## 2026-12-18 职位岗位标准映射与集成边界

九项规则及复用模板仅定义在[现有组织人才Freeze](../product-freeze/organization-talent-v1-current.md)，本节只记录技术映射。

| 业务含义 | 现有ERP对象字段 | 当前实际标识 / AIONE关系 |
|---|---|---|
| 正式职位 | Designation.name / designation_name；Employee.designation | 商品经营专员；AIONE未来按稳定ERP引用读取，不由招聘标题反推 |
| 专业技能 | Skill.name；Designation.skills → Designation Skill.skill | 10项已建具体技能，保留历史记录 |
| 员工实际技能 | Employee Skill Map.employee；employee_skills → Employee Skill.skill/proficiency/evaluation_date | 未给员工写入技能，Rating不冒充认证状态 |
| 岗位等级 | Employee Grade.name；Employee.grade | P1/P2/P3/M1，不改变现有员工 |
| 招聘模板 | Job Opening Template.designation/description | 商品选品专员｜招聘标准 V1.0；描述是模型说明，不是机器可用主岗引用 |
| 培养模板 | Employee Onboarding Template.designation/activities | HR-EMP-ONT-00001，未创建Employee Onboarding |
| 薪资 | Salary Structure、Salary Structure Assignment | 16套CNY月薪草稿inactive；无员工分配 |
| 评价 | Appraisal Template.goals/rating_criteria | 美和七维人才评价 V1.0（未启用）；无员工Appraisal |
| 业务权限 | Employee.custom_miwa_aione_role_profile | 保留现有独立业务授权，不因岗位/技能自动更改 |
| 平台敏感权限 | Employee.custom_miwa_aione_platform_role_profile、原生User/Role/Profile | 保留独立边界，本轮不变 |
| 员工关联 | Employee.name + custom_miwa_member_id | 一个员工主档；会员号不能直接冒充ERP文档name |

未来AIONE投影须显式增加经批准的岗位字段白名单及Contract，按ERP稳定ID关联；本轮不修改Connector/API/页面。ERP有记录不代表云端已能展示或自动同步。跨岗成果引用既有业务对象与事件唯一键，保留参与人、工作类型、时间及结果，不依据当前职位批量重算历史贡献。

2026-12-18经营者批准最小结构扩展后，已通过Frappe原生DocType/Custom Field API实施：

- `MIWA Job Function`：custom=1、module=HR、autoname=field:job_function_code。`job_function_code`及`job_function_name`均唯一；`designation` Link→Designation；`description` Text Editor；`skills` Table→现有Designation Skill。
- 唯一岗位：`MIWA-JF-001`，job_function_name=商品选品，designation=商品经营专员，关联原有10项Skill。
- `MIWA Employee Job Capability`：原生自定义子表，唯一业务字段`job_function` Link→MIWA Job Function。
- `Employee.custom_miwa_primary_job_function`：可空Link→MIWA Job Function，位于designation后。
- `Employee.custom_miwa_job_capabilities`：可空Table MultiSelect→MIWA Employee Job Capability；复用原生多选交互，不新增权限引擎。
- 11份现有Employee原有字段逐表摘要不变；主岗均空、兼岗子表0行。Grade、Skill Map、薪资、业务角色、用户权限不变。
- 本轮新目录最初无角色权限；经营者另行明确批准后，仅给现有HR Manager角色授予read/write/create，delete/share/export及其他标志均为0。经营者现有账号已通过原生页面保存及刷新回读验收。不新增用户角色，不给普通员工开放HR数据。

原生Link校验已验证；编号及名称唯一、主岗字段单值通过元数据验证。Table MultiSelect为原生UI能力，本轮没有对真实员工执行任命，也未实现兼岗认证历史或跨岗资格审批。主岗与兼岗重复、职位不相符等未来员工维护规则仍需在实际任命前确定并验证，不把目录配置等同于完整任命流程。
