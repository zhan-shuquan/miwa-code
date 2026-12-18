# 职位岗位标准 V1.0｜2026-12-18 实际配置验收

## 范围与确认

经营者已确认九项规则，并于本轮另行批准MIWA Job Function、兼岗子表及Employee可空字段的最小结构扩展。规则唯一正文更新于原有组织与人才管理Product Freeze，不新建第二份CURRENT。
基线main：8ec68905（PR #266合并后）；本轮独立分支docs/hr-position-model-v1，仅文档及配置证据，不合并main、不发布AIONE页面。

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

新DocType最初无角色授权，经营者现有HR Manager不能从页面访问；最小目录读取/创建/编辑权限另行申请，不改变用户或已有业务角色。
AIONE未新增页面、字段投影或接口；ERP存在目录不等于AIONE已展示。主岗任命、兼岗能力认证、人员历史及机器校验、其他岗位、工作量定额、考试题及正式薪资均不在本轮实施范围。标准岗位模板在原Freeze中，后续仅补充岗位差异。

## 回退

先核对本轮字段/目录是否已有后续使用或编辑。有使用则停止，不删除员工引用。经确认后仅回退本轮原生记录与字段元数据；DDL物理列或表删除需另行批准，不强删。原描述按before.json且modified冲突检查恢复。不得用全库备份覆盖期间新增业务数据。

## 重复执行及治理检查

同一配置脚本第二次执行：created=[]、updated=[]，复用5项对象及记录；未产生重复配置。新对象与字段实际快照见[结构证据](hr-position-model-schema-20261218.json)。治理测试22项通过，verify-governance PASS，git diff --check通过。

