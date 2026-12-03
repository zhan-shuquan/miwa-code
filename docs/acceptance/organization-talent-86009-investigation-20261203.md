# 86009 入职闭环｜现状差异与最小实施方案

后续实施见[第一阶段实际结果](86009-onboarding-phase1-execution-20261203.md)。本文件保留调查时点事实；其中管理员临时密码方案已被负责人“员工自主设密、管理员不得代设/传递”要求取代，不再执行。86009已完成单人降权，当前生产状态以实施记录为准。

调查日期：2026-12-03 JST。结论基于已安装 ERP 的元数据与源码、生产云端只读接口及当前 Repo 代码；未修改生产配置、权限、密码、员工数据或网络。当前 Repo 为 feat/image-production-v2-manual / 067bf59；本轮仅新增治理文档，未推送或混入 PR #232。

分类：**已实现**＝实际安装/代码与证据支持；**配置即可实现**＝原生能力存在但未配置/未验收；**需要开发**＝现有能力缺少该衔接；**待人工确认**＝需要业务决定或本人真实验收。原生存在不等于 86009 已完成。

## 1. 结论及优先级

1. 不需要先开发新 HR/LMS。原生入职、技能、培训对象均已安装，但相关业务记录全为0。
2. 86009 唯一匹配 HR-EMP-00012 洪芳芳，Active；不得重新创建。当前是选品管理员，但登录未开通、邮箱未核验，云端状态接口没有对应 people 记录。
3. 先经批准只调整该员工的 Profile 引用，保留登录关闭；再完成邮箱核验、同步、账号激活。不编辑共享管理员 Profile。
4. “普通选品员工”不等于“仅草稿实践”：五键模型没有独立确认/提交权限，不能以此承诺禁止正式建档。学习阶段先无选品权限；真实受限实践需要最小动作授权适配，或先由导师执行操作、员工观察并提交分析，后者不能冒充本人独立实践。
5. 原生 Onboarding 要求真实 Job Offer 和假日表；86009 目前缺失。优先补核真实记录；若不存在，先采用原生 Project/Task/Training 过渡，不虚构历史。

## 2. 实际环境及组织现状

- Frappe 16.52.0、ERPNext 16.51.1、HRMS 16.52.0、miwa_ai 0.1.0；站点 miwa-dev.localhost（名称含 dev，实际按生产对待）。
- Employee 10条，其中9条 Active；Designation 33条，包括 Accountant、Designer、Product Manager、店长、会长兼社长等。六项新岗位尚未建立。
- Department 43条（含根节点），主要为 MET、美和、美和中国的功能部门，另有美和跨境/跨境事业部/跨境电商事业部；现有树基本直接挂 All Departments。目录存在不证明负责人关系已配置。
- Role 57条、Role Profile 9条。AIONE 角色5条：选品研究、选品收集、选品分配、选品管理全部、选品授权管理，均启用且 desk_access=0；未查到它们对应的 DocPerm/Custom DocPerm 行，它们是现有 AIONE 适配识别的业务标签，不直接授权 ERP DocType。
- AIONE Profile 3条：普通选品员工（研究、收集）、选品管理员（全部5项）、无选品权限（空）。User Permission=0、Workflow=0。
- 未发现此前废止的五个同名技术角色。本次废止是产品定义变化，不删除任何角色。

## 3. 原生人才管理完整清单

所有字段和权限以本次读取的有效 Meta 为准，详细字段与原生权限见同目录 native-hr-inventory-20261203.md。下面列关键业务关系。

| 对象/后台路径 | 实际字段与关系 | 现有配置 | 可复用流程与限制 |
|---|---|---|---|
| Employee Onboarding `/app/employee-onboarding` | 必填 job_offer/company/employee_name/date_of_joining/boarding_begins_on；template、activities、只读 employee/project/boarding_status | 0 | 提交自动建 Project/Task；employee 按 Job Offer 关联，既有员工不得走 Create Employee |
| Employee Onboarding Template `/app/employee-onboarding-template` | title、company、department、designation、employee_grade、activities | 0 | 配不同岗位模板，选模板时复制活动；不是自动按岗位注册培训 |
| Employee Boarding Activity（子表） | activity_name、user、role、begin_on、duration、description、task_weight、required_for_employee_creation、task | 0 | 原生生成任务及分派；role分派全部该角色用户，首例应指定负责人User |
| Skill `/app/skill` | 动态技能目录 | 0 | 配12项能力，不需新技能库 |
| Employee Skill Map `/app/employee-skill-map` | Employee唯一关联；自动取姓名/岗位；employee_skills、trainings | 0 | 一员工一技能档案；HR记录能力与培训引用，不自动认证或授权 |
| Employee Skill（子表） | skill、proficiency Rating、evaluation_date | 0 | 评分和评价日期；没有已冻结的五段成长状态或独立业务成果字段 |
| Employee Training（子表） | training Link Training Event、training_date | 0 | 关联原培训事件，不复制课程 |
| Training Program `/app/training-program` | training_program、status、company、trainer、supplier、description | 0 | HR建立企业基础/商品经营/选品计划；原生无Designation直接字段 |
| Training Event `/app/training-event` | program、type、level、course、location、start/end、introduction、employees、event_status | 0 | 配真实培训时间及员工；参与行有attendance/status/is_mandatory；可提交 |
| Training Result `/app/training-result` | training_event、employees；每人hours/grade/comments | 0 | 仅引用已提交Event，提交更新参与者完成状态；不更新Skill Map或Role Profile |
| Training Feedback `/app/training-feedback` | employee、training_event、feedback | 0 | 必须属于参与名单且非Absent；提交标记反馈已提交，不是能力认证 |
| Project / Task / ToDo | 项目、任务、期限、责任人与分派 | Project 1、Task 12（全站） | 复用工作记录，不将全站记录当86009入职事项；任务完成≠培训通过≠正式授权 |
| Employee / User / Designation / Department | 正式员工、账号、主岗位、部门 | 已使用 | AIONE身份与ERP User分别管理；无需复制员工 |
| Role / Role Profile / User Permission / Workflow | 原生操作权限、组合、记录范围、审批转换 | 前两者已有；后两者0 | Workflow可审批，不会自动把培训通过变成云端业务授权 |
| Appraisal / Goal | 原生考核与目标对象 | 均0 | 保留扩展能力，本阶段不实施绩效系统 |

### 实际权限

- Onboarding：HR User 可读建改，HR Manager/System Manager 可提交取消；Template、Skill、Skill Map 由HR/System Manager维护。
- Training Program：HR Manager 可建改，HR User 可读改但不能建，Employee Self Service 可读。
- Training Event：HR Manager 可建改提交；HR User 可读改但不能建/提交；Employee Self Service 有select类权限但没有read权限，不能把它当参与者明细阅读授权。
- Training Result：HR Manager/HR User 角色可见，具体创建/提交按权限附录；不向普通员工开放整场成绩。
- Training Feedback：Employee、Employee Self Service 有读建改提交权限；仍须配置并验证本人Employee范围，不能因为角色叫Employee就认定已隔离。
- Task：Employee/Employee Self Service 没有通用read/write；不可为看本人任务直接授予 Projects User。优先原生定向分派/分享并实测，或AIONE受限读取本人被分派任务。
- User Permission 只作用Frappe权限体系，当前未同步为AIONE通用Scope。

### 原生API（本次仅读源码，未执行写入接口）

各 DocType 均可复用鉴权后的 `/api/resource/<DocType>` 资源接口；服务端仍执行原生读写权限。子表通过父对象维护，不公开通用接口给访客。

- `hrms.controllers.employee_boarding_controller.get_onboarding_details`：读取模板活动，检查模板读权限。
- `hrms.hr.doctype.employee_onboarding.employee_onboarding.make_employee`：生成新Employee映射，86009禁止调用。
- Onboarding 文档方法 `mark_onboarding_as_completed`：有写权限即可将关联Task/Project标完成；不能用它作为员工逐项真实完成证明。
- `hrms.hr.doctype.training_result.training_result.get_employees`：从有读权限的Event取参与人。
- `erpnext.setup.doctype.employee.employee.create_user`：要求Employee写权限，创建关联User并追加Employee角色；可创建本人Employee及Company的User Permission。未经批准不调用。
- 通用Workflow动作及资源保存可复用；没有发现培训结果→技能认证→Role Profile授权的一键原生链路。

### 原生实现注意项，需隔离验收

1. Employee Skill Map.js 仍引用 `designation.skills`，但当前有效Designation元数据只有名称和描述，没有skills字段。不能承诺自动按岗位填技能；先验收HR手动维护路径，必要时提出最小上游兼容修复，不新建技能服务。
2. Training Result.on_submit 写 `training_event.status`，而本机Event正式字段是 `event_status`；同时会更新匹配参与者status。不能仅凭Result提交认定Event总状态已正确完成，需隔离实测后决定是否修复。
3. Onboarding取消会删除关联Task/Project；既有业务流程的撤回不应直接用取消代替保留证据。
4. 技能Rating原生默认值/客户端赋值不是能力验证结果；负责人应按证据维护，不将初值解释为已掌握。

## 4. 需求对应与分类

| 需求 | 分类 | 实施方式 |
|---|---|---|
| 模板生成入职事项 | 配置即可实现 | 补齐真实Job Offer/假日表，模板→提交Onboarding→Task；86009前置缺失 |
| 按岗位不同课程 | 配置即可实现 | 不同岗位模板＋HR选择Program/Event；自动选课需开发，不是本轮必需 |
| 动态技能目录 | 配置即可实现 | Skill；Skill Map记录个人能力 |
| 学习/培训/验证结果记录 | 配置即可实现 | Task、Event、Result、Feedback；课程版本与真实案例链接放说明/评价及附件 |
| 实践成果更新技能 | 配置即可实现 | 负责人核验后手动更新Skill Map并附原案例；自动消费业务事件需开发 |
| Workflow审批授权 | 配置即可实现 | 审批记录＋授权管理员人工调整Profile；自动执行授权需最小受控开发 |
| 原生员工档案/角色同步/账号管理 | 已实现 | 现有miwa_ai与Connector，86009尚未完成配置 |
| 八类操作独立授权与Scope | 需要开发 | 扩展现有ERP角色投影和AIONE执行，不能靠新增Role名字自动生效 |
| 统一个人学习入口 | 需要开发 | 复用现有页面读取原生本人任务/培训/反馈，不造LMS；后台HR登记可先跑 |
| 网页邀请及有效期 | 已实现 | Web Form Request/Key Required；业务表单仍需配置 |
| 审核后自动回写既有Employee | 需要开发 | 最小受控白名单回写；原生Workflow本身不搬运资料 |
| 专用外网表单入口 | 配置即可实现（基础设施） | 受限网关＋出站隧道，精确接口约束可能需少量网关配置/适配，须另行批准 |
| 正式教材与本人首次登录/独立实践 | 待人工确认 | Wiki正式版本、员工参加、导师和验收证据 |

## 5. 86009真实状态与最小权限调整方案（待批准）

| 检查 | 实际结果 |
|---|---|
| Employee | HR-EMP-00012；86009；洪芳芳；唯一匹配；Active |
| 当前部门/岗位/上级 | 跨境电商事业部 - 美和中国；Designation空；reports_to空 |
| ERP User | 未关联，不代表必须新建；先按已核验邮箱查重 |
| AIONE Profile | AIONE-选品管理员；research/collect/assign/manage/manageGrants均true |
| 登录 | loginEnabled=false；已有首选个人邮箱，但未核验；未披露邮箱内容 |
| 账号管理 | 无账号命令记录；ERP云端状态缓存空 |
| 云端 | 18:43 JST生产status查询employees=[]；该接口以people为起点，表示当前未找到86009身份行，不能误写成已有账号仅未设密码 |
| 原生入职前置 | 有入职日期；无Job Offer；员工/公司默认Holiday List均空；无Onboarding或Skill Map |

### 分阶段最小矩阵

| 阶段 | AIONE业务Profile | 允许 | 明确不授予 |
|---|---|---|---|
| 待核验 | 经批准将86009引用改为现有AIONE-无选品权限；登录保持关闭 | HR配置与资料核验 | 任何本人业务登录/操作 |
| 入职学习 | 同上，邮箱核验及账号激活后允许登录 | 个人资料及经验证可访问的教材入口；HR记录培训 | 选品工作区、分配、管理全部、授权管理；不存在的个人学习读写不能承诺已可用 |
| 受控实践 | 待服务端动作控制就绪后，ERP配置最小实践组合 | 本人范围查看、创建/编辑草稿；是否可见公共未认领池另定 | 确认选品、申请正式货号、提交ERP、审核、发布、管理权限 |
| 能力确认后 | 负责人明确批准后选择普通选品员工或更细Profile | 仅批准的业务动作和范围 | 默认仍不分配、不管理全部、不授权管理；高风险另批 |

“员工基础身份”不要求新造名为AIONE-员工的Role：稳定Employee/member ID＋AIONE person身份即可。需要ERP自助时复用Employee/Employee Self Service，经实际权限审计选择组合；两者不是都必须给，不授HR User、HR Manager、System Manager或Projects User作为基础角色。

解除过度授权只修改HR-EMP-00012的custom_miwa_aione_role_profile引用，不修改共享Profile内容、不停用共用Role。操作前备份该员工相关字段和现有组合定义，操作后核对86009投影及其他员工Profile/权限不变；既有失败队列不重放。

现有普通选品员工可研究、收集，并可能访问公共待认领选品池；已有工作区按owner或manage检查，confirm/submit分支无独立动作授权。缺少货号前缀、隐藏按钮不是安全控制。负责人如只批准草稿实践，在适配完成前不得直接开普通Profile。

### 邮箱、ERP User、云端与首次登录顺序

1. 确认权限方案后先改该员工Profile并验证撤除管理权限；登录暂关。
2. 用Employee现有AIONE账号菜单发起邮箱核验，员工从该邮箱发送验证码，管理员核验发件来源和证据后确认。该功能是人工所有权核验，不是已实现的自动发信验证。
3. 等现有Connector同步。新people不存在且没有verified loginEmails时，代码跳过创建；邮箱核验后才具备新身份建立条件。核对唯一86009与原Employee关联，无重复。
4. ERP User按已核验邮箱查重；有现成User则核验后关联，没有才按批准范围创建并限制角色/User Type。原生创建会追加Employee角色并可能发送欢迎邮件，必须纳入批准范围。开启本人Employee/User Permission后验证Training Feedback等，不能给通用HR权限。
5. ERP User不是AIONE登录前置，也不与AIONE共享密码；为原生分派需建立关联。当前云端身份缺失不能靠创建ERP User单独解决。
6. 经授权通过已有账号管理启用登录、生成一次性临时密码命令；等待云端Succeeded，私密交付本人。该命令实现叫reset-password，即使首次设置也属于本次明确禁止范围，未经确认不执行。
7. 本人使用86009或已核验邮箱首次登录，24小时临时凭证要求修改密码，再重新登录。记录激活/首次登录与本人业务检查；不代员工提交密码，不将技术status当本人验收。
8. 当前登录阻断可由login关闭及云端身份缺失解释；本次未获得此前逐次登录时间/审计证据，历史所有异常原因仍待核对，不能认定均已修复。

## 6. 86009网页登记至正式上岗实际流程

### 网页登记最小方案

配置一个“员工资料补充申请”DocType，复用Web Form、Web Form Request和Workflow；仅保存待审补充资料，Employee仍唯一主档。管理员创建专属Request，Doc Values固定HR-EMP-00012；Key Required开、Login Required关、显式到期、禁止多次新建/提交后编辑、无列表。员工不可修改employee/member ID/User/角色/部门/岗位等管理字段。

先交付表单字段白名单与必填清单供HR确认，尽量不收身份证/银行等非本阶段必需资料。链接为持有者凭证，转发不等于本人身份；邀请送达渠道、到期时长及审核人待确认。

提交→Workflow审核→批准后受控回写原Employee。回写包含申请幂等标识、审核人、原Employee版本检查、字段白名单、原生校验、事务及Version/操作记录。并发修改则暂停人工处理，不覆盖；拒绝申请不改变Employee。不触发账号或角色自动开通。

### 原生入职与学习流程

1. 核对档案、真实录用材料、公司假日表、部门与负责人。
2. 有真实历史Job Offer：审核后补关联现有Employee（job_offer只读，需另行批准的受控关联处理）；采用岗位Onboarding Template；不创建新Employee。
3. 没有真实Job Offer：批准使用现有Project/Task组织此次“既有员工入职补全”，同时用Training对象记录学习；保留模板作为后续正规入职复用，不把过渡方式标成Onboarding已跑通。
4. 模板/任务按顺序列：资料核验、账号本人登录、企业知识、信息安全、商品经营、选品方法、导师示范、首个本人选品案例、负责人评价、正式授权。描述链接正式教材版本，指定员工/导师/HR，不分派给所有Employee角色。
5. 建立基础知识与商品选品Training Program；建立真实Training Event，添加86009、时间及课程链接，提交后维护出勤。
6. 记录Training Result.hours/grade/comments，链接真实作业/业务案例；本人提交Training Feedback。不能只点“一键全部完成”。
7. 导师核实真实选品产物，由HR/授权负责人更新原生Skill Map（至少商品选品），记录评价日期、证据及评价者；AI只辅助。
8. 负责人单独批准业务权限→管理员设置ERP Profile→验证AIONE实际范围→本人开展工作。培训成绩不自动提权。
9. 保存该员工任务、培训、资料申请、评价与授权记录索引，固化SOP供下一位员工复用。

## 7. 后台配置清单（全部未执行）

- `/app/designation`：新增已确认商品经营专员等目录，不调整其他员工；停用机制/多职能必要时最小Customize Form方案另审。
- `/app/employee/HR-EMP-00012`：实际部门、主岗位、上级由负责人确认；先调整单人Profile；核验邮箱；User关联及原生范围控制。
- `/app/role-profile`、`/app/permission-manager`、`/app/user-permission`：审核基础ERP自助组合与本人范围，保留现有共享组合。
- `/app/holiday-list`：核实公司真实日历；原生Onboarding要求有效假日表。
- `/app/employee-onboarding-template`：按岗位配置上述事项和实际负责人；是否走Job Offer正式路径先确认。
- `/app/training-program`、`/app/training-event`、`/app/training-result`、`/app/training-feedback`：配置计划、参加人、记录与反馈。
- `/app/skill`、`/app/employee-skill-map`：动态技能目录及单人档案；先隔离验证已发现的岗位取技能兼容风险。
- `/app/web-form`、`/app/web-form-request`、`/app/workflow`：资料补充与审批；没有现成申请对象时经确认添加最小DocType。
- MIWA Wiki：负责人确认教材链接、版本、员工访问权限及导师。不新建LMS。

## 8. AIONE必须新增开发的最小范围

1. **精确实践授权适配**：在现有ERP角色投影与后端校验中分开草稿编辑、确认、正式货号/ERP提交等；Scope独立表达。保持其他员工原授权，逐接口拒绝越权，不仅隐藏按钮。现有五键硬编码集中于employee_master.py、employee-master.js、selection-pool.js、selection-workspace.js及前端selection-pool.js。
2. **审核回写服务**：ERP端小范围白名单/幂等/版本保护；不另建表单系统。
3. **统一学习入口适配**：AIONE现有我的学习页面读取ERP原生任务/培训和本人反馈所需字段，复用现有出站Connector、身份映射、日志与防重复任务；不复制课程/成绩/技能数据库，不给浏览器ERP管理密钥。

如先由HR后台记录、员工从现有知识入口学习，第3项可后置；这能先形成有人工参与的业务记录，但不能宣称AIONE自助学习闭环完成。自动按岗位排课、自动认证提权、晋级及绩效均不在最小范围。

## 9. 安全远程入口与连接现状

ERP本机网关为127.0.0.1:8081，host_name是localhost；现有Connector仅主动轮询，同步程序不是通用HTTP代理。未来采用AIONE入口→专用HTTPS表单网关→主动出站隧道→本地原生表单；不开放ERP Desk、通用API或登录注册。精确允许表单及提交方法/表单标识，校验密钥、到期、CSRF、大小，禁止密钥入日志。不使用访客Employee通用读写。

2026-12-03 18:43 JST：生产连接lastSeen 18:41:55，lastSuccess 18:41:55，最近周期started、连续失败0；参数接收18:41:50。没有排队/处理中任务；历史失败仍为commands6+jobs1。本次只查询，未认领或重放。此证据是总体同步健康，不证明86009每个权限值已在云端逐字段核对；当前只读status接口未返回人员权限投影，该项应在授权配置验收时补验。

未全面审计DNS/路由器/所有外部代理；没有开放公网或配置隧道。远程受限入口仍是待批准方案。

## 10. 知识与学习资料现状

Repo已存在美和之家企业手册（miwa-company-home-book.js / miwa-company-content.js）及商品之家学习手册（product-home-current.js），其中部分内容标为构想/验证中，不能全部当正式岗位教材。

“我的学习”miwa-work-home-v3.js明确写着后续接入真实数据，当前无已交付个人学习记录闭环。ERP未安装Wiki Page/Wiki Space/LMS Course，不代表外部MIWA Wiki不存在。

已通过连接的Drive检索定位候选资料：

- [美和个人云盘文件夹结构与使用说明 V1.0](https://docs.google.com/document/d/1X33RmbI-7q4QUV6XISMUYm3zfmG6a_lhobJ61dyIas4/edit)
- [美和AI人才体系｜基础原理与工作流程 V1.0](https://docs.google.com/document/d/1TT8GbL2viGccZpkij4L9YghGB1QFY_WxmdpmruAbSWM/edit)
- [美和常用系统、事业与网站入口清单 v0.2](https://docs.google.com/spreadsheets/d/1-oMXNJR5UFOnbQeEpIN1VrHuLfVY29jM/edit)

以上只验证可检索到文件元数据，未认证教材现行有效、Wiki已发布、86009可访问或已学习。正式Wiki入口、教材版本与课程清单由知识负责人确认，不能拿文件存在替代培训验收。

## 11. 今日可完成事项、阻断与确认清单

已完成：生产只读版本/配置/源码调查、86009档案核验、云端账号状态查询、最小方案及冻结原则落Repo。尚未完成：任何生产配置、员工本人登记/登录/学习/独立实践。

今天在本次只读边界内可以完成：负责人审阅以下决定；员工/HR核对邮箱归属及真实录用材料；确认教材、导师、假日表；安排本人验收时段。未授权前不能“顺手”修改Profile、发正式邀请或重置密码。

批准后可按前置条件完成的真实检查：单人降权及其他员工不变、邮箱核验与云端唯一身份、本人首次登录、员工实际阅读一份已确认教材、HR记录一次真实培训。不能保证今天完成公网登记、批准自动回写或本人受限实践，因为对应入口/服务端适配尚未交付。

需要负责人确认：

1. 86009先改为AIONE-无选品权限，账号建立后仅学习；不直接开放普通选品Profile。
2. 保留/调整的实际部门、商品经营专员岗位、上级、HR审核人、导师及权限批准人。
3. 真实Job Offer是否存在、能否合法补关联；没有则采用原生Project/Task/Training过渡。实际假日表。
4. ERP User是否用于内部任务分派/自助，采用何种最小角色与访问方式；邮箱由本人核验。
5. 登记字段白名单、邀请送达方式/到期、资料审批回写方案与远程入口基础设施。
6. 是否批准最小实践动作权限适配；公共选品池可见性、确认/建档及发布仍独立批准。
7. 正式Wiki教材与员工参加验收时间；账号启用/初始临时凭证操作另需明确授权。

## 12. 验证范围与证据

未运行生产登录尝试、未调用提交/创建/审批API，未用Mock冒充验收。版本、元数据、已部署HRMS源码及云端status/audit为只读实查；所列原生潜在兼容问题属于源码发现，未在生产写入重现。

本轮没有应用代码变更、无需全仓Build来证明文档；进行了文档差异/链接检查。证据快照保存在本地忽略目录 `.local/erp-recovery/org-talent-readonly.json`、`hr-native-readonly.json`、`org-cloud-readonly.json`，不提交密码、邮箱值、密钥或员工敏感资料。

相关正式定义：[Product Freeze](../product-freeze/organization-talent-v1-current.md)、[Architecture](../architecture/organization-talent-v1-current.md)。本报告是实施前方案，不是生产实施授权或入职验收通过证明。
