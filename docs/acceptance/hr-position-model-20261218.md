# 职位岗位标准 V1.0｜2026-12-18 实际配置验收

## 范围与确认

经营者已确认九项规则，并于本轮另行批准MIWA Job Function、兼岗子表及Employee可空字段的最小结构扩展。规则唯一正文更新于原有组织与人才管理Product Freeze，不新建第二份CURRENT。
基线main：8ec68905（PR #266合并后）；本轮独立分支docs/hr-position-model-v1，仅文档及配置证据。经营者已授权最终Review通过后合并main；本次不部署AIONE、不分配员工、不启用薪资、不扩大权限。合并前必须确认不会触发自动生产部署。

## 实际配置

| 对象 | 编号或字段 | 实际结果 |
|---|---|---|
| 专业岗位目录 | MIWA Job Function / MIWA-JF-001 | 商品选品，关联商品经营专员及原有10项技能 |
| 兼岗能力子表 | MIWA Employee Job Capability.job_function | Link到同一目录；0条员工能力记录 |
| 主要岗位 | Employee.custom_miwa_primary_job_function | 可空Link；11名员工全空 |
| 兼岗能力 | Employee.custom_miwa_job_capabilities | 可空Table MultiSelect；未分配员工 |
| 正式职位 | Designation / 商品经营专员 | 澄清职位与专业岗位分工，原有10条技能保留 |
| 招聘模板 | 商品选品专员｜招聘标准 V1.0 | 补充首个标准岗位说明，未发布招聘 |
| 制度说明 | Note / b38sbnp466 | 在原记录补充九项规则和岗位模型，不新建重复制度记录 |

Grade、Salary Structure、Salary Component、Employee Skill Map、Appraisal及Onboarding原有配置复用，未重新创建。16套薪资仍是未启用草稿，6项薪资项目禁用；不启动工资及积分结算。

## 检查证据

通过原生应用层回读确认单一岗位、稳定编号及名称唯一、10项现有技能引用、员工可空字段和原生Link拒绝不存在职位。无新增工资单、员工薪资分配、Additional Salary或Payroll Entry。受保护Employee原字段、薪资及权限表执行前后摘要相同。
原生数据库备份：20261218_164359-miwa-dev_localhost-database.sql.gz；同前缀站点配置备份。运行站点miwa-dev.localhost、数据库miwa_erp_dev、8081。备份及私有审计不进入Git。
本轮审计目录private/hr-config-audit/job-model-v1-20261218，记录DDL分步进度、before/result/after/verification。DDL不是原子事务，不宣称整体SQL rollback可回收结构。此前审计子目录移至private/hr-config-audit，避免原生备份清理把子目录当成文件；原备份及审计全部保留，重新备份成功。

## 权限与尚未启用

新DocType的最小目录权限已获经营者明确授权：仅现有HR Manager角色read/write/create=1，delete/share/export/print/email/report/import/submit/cancel/amend=0。不修改任何User角色分配或其他DocType权限。刷新该账号权限缓存后，原生页面访问正常，无需重新登录。
AIONE未新增页面、字段投影或接口；ERP存在目录不等于AIONE已展示。主岗任命、兼岗能力认证、人员历史及机器校验、其他岗位、工作量定额、考试题及正式薪资均不在本轮实施范围。标准岗位模板在原Freeze中，后续仅补充岗位差异。

## 回退

先核对本轮字段/目录是否已有后续使用或编辑。有使用则停止，不删除员工引用。经确认后仅回退本轮原生记录与字段元数据；DDL物理列或表删除需另行批准，不强删。原描述按before.json且modified冲突检查恢复。不得用全库备份覆盖期间新增业务数据。

## 重复执行及治理检查

同一配置脚本第二次执行：created=[]、updated=[]，复用5项对象及记录；未产生重复配置。新对象与字段实际快照见[结构证据](hr-position-model-schema-20261218.json)。治理测试22项通过，verify-governance PASS，git diff --check通过。


## 最终经营者会话验收

在经营者现有info账号Chrome会话打开目录及MIWA-JF-001，显示正确职位、职责及10项技能。新建原生表单可打开，未保存测试岗位。实际在原岗位描述末尾补充正式标准引用，点击保存显示“已保存”，刷新后保留；数据库modified_by为经营者账号，原生Version为vb0dsm2b9n。目录仍仅1条，不使用合成员工冒充真人维护。

服务端权限核验read/write/create=true，delete/share/export=false。即使原生侧栏显示通用分享入口也不代表拥有分享权，本轮未执行分享。最终17类受保护对象摘要一致，主岗空、兼岗0行，16套薪资及6项禁用项目保留。备份和审计在既有本地私有备份目录留存。

直接目录：http://localhost:8081/desk/hr-setup/miwa-job-function
岗位记录：http://localhost:8081/desk/hr-setup/miwa-job-function/MIWA-JF-001
中文业务字段已可读；原生对象标题仍为MIWA Job Function，未追加菜单汉化开发。AIONE尚未展示本模型，正式员工任命、薪资及积分结算未启用。本轮授权的HR基础配置及统一验收完成。

## 最终文档Review（2026-12-18）

- 九项正式规则与经营者确认正文逐条一致；正式职位、主岗、兼岗能力、技能、等级及业务权限分离，唯一CURRENT仍为原组织人才Freeze。
- 本次差异仅5份文档/配置证据，不含运行代码、迁移、员工数据、密钥、数据库备份或CI变更。
- 最小岗位模型、原生字段及目录维护权限与实际回读、经营者页面保存证据一致；未启用项目与后续任命前校验明确保留。
- 相关治理测试22/22通过、verify-governance PASS、git diff --check通过；远端CI须在安全推送分支后核对，不以本地检查替代。
- 合并前生产基线：Vercel dpl_ArHytAx2sNjX2uRdAnh6k8nh87oq，Commit 8ec6890572610a56ae75062cea0f5def3570da83，正式域名aione.miwa-happyhouse.com。本轮不发布运行版本。
- GitHub Actions当前仅执行检查；仓库Cloud Build触发器定义的includedFiles不包含本轮docs路径。Vercel项目根目录apps/systems/aione，Ignored Build Step为Automatic，无Deploy Hook。已开启的Skip unaffected projects不能代替明确隔离：仓库不满足官方workspace要求。
- 拟临时仅跳过docs/hr-position-model-v1及带HR-DOCS-20261218-NO-DEPLOY标记的合并提交，其他提交保持构建；此前自动审批拒绝后，经营者已明确批准该最小发布隔离。本次仅修改Ignored Build Step，原值Automatic（null）已保存；浏览器回读确认命令仅跳过本分支及上述合并标记，其他提交exit 1仍构建。合并须以远端CI通过为条件；跳过的部署进入终态且无待执行队列后恢复原值，再核对原生产Deployment。最终PR记录合并SHA、CI及恢复证据，不追加运行代码。