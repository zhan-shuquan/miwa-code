# 已安装HR原生对象字段与权限附录

2026-12-03只读导出有效Frappe Meta；不是新数据库定义。包含字段名、类型、关系及权限，不含员工资料。后台路径为 /app/ 加对象英文名的小写连字符形式；子表通过父表维护。通用API复用鉴权后的 /api/resource/<DocType>，本轮未调用写入API。

## Employee Onboarding

现有记录：0；可提交：1；子表：0。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| job_offer | Link | Job Offer | 1 | 0 |
| job_applicant | Link | Job Applicant | 0 | 0 |
| employee_onboarding_template | Link | Employee Onboarding Template | 0 | 0 |
| company | Link | Company | 1 | 0 |
| boarding_status | Select | Pending / In Process / Completed | 0 | 1 |
| project | Link | Project | 0 | 1 |
| employee | Link | Employee | 0 | 1 |
| employee_name | Data |  | 1 | 0 |
| department | Link | Department | 0 | 0 |
| designation | Link | Designation | 0 | 0 |
| employee_grade | Link | Employee Grade | 0 | 0 |
| holiday_list | Link | Holiday List | 0 | 0 |
| date_of_joining | Date |  | 1 | 0 |
| boarding_begins_on | Date |  | 1 | 0 |
| activities | Table | Employee Boarding Activity | 0 | 0 |
| notify_users_by_email | Check |  | 0 | 0 |
| amended_from | Link | Employee Onboarding | 0 | 1 |

| Role | 权限级别 | 读 | 建 | 改 | 提交 | 取消 | 删除 | 分享 | 仅本人创建 |
|---|---|---|---|---|---|---|---|---|---|
| System Manager | 0 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 0 |
| HR Manager | 0 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 0 |
| HR User | 0 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |

## Employee Onboarding Template

现有记录：0；可提交：0；子表：0。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| title | Data |  | 1 | 0 |
| company | Link | Company | 0 | 0 |
| department | Link | Department | 0 | 0 |
| designation | Link | Designation | 0 | 0 |
| employee_grade | Link | Employee Grade | 0 | 0 |
| activities | Table | Employee Boarding Activity | 0 | 0 |

| Role | 权限级别 | 读 | 建 | 改 | 提交 | 取消 | 删除 | 分享 | 仅本人创建 |
|---|---|---|---|---|---|---|---|---|---|
| System Manager | 0 | 1 | 1 | 1 | 0 | 0 | 1 | 1 | 0 |
| HR User | 0 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| HR Manager | 0 | 1 | 1 | 1 | 0 | 0 | 1 | 0 | 0 |

## Employee Boarding Activity

现有记录：0；可提交：0；子表：1。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| activity_name | Data |  | 1 | 0 |
| user | Link | User | 0 | 0 |
| role | Link | Role | 0 | 0 |
| begin_on | Int |  | 0 | 0 |
| duration | Int |  | 0 | 0 |
| task | Link | Task | 0 | 1 |
| task_weight | Float |  | 0 | 0 |
| required_for_employee_creation | Check |  | 0 | 0 |
| description | Text Editor |  | 0 | 0 |

## Employee Skill Map

现有记录：0；可提交：0；子表：0。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| employee | Link | Employee | 0 | 0 |
| employee_name | Read Only |  | 0 | 0 |
| designation | Read Only |  | 0 | 0 |
| employee_skills | Table | Employee Skill | 0 | 0 |
| trainings | Table | Employee Training | 0 | 0 |

| Role | 权限级别 | 读 | 建 | 改 | 提交 | 取消 | 删除 | 分享 | 仅本人创建 |
|---|---|---|---|---|---|---|---|---|---|
| System Manager | 0 | 1 | 1 | 1 | 0 | 0 | 1 | 1 | 0 |
| HR User | 0 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| HR Manager | 0 | 1 | 1 | 1 | 0 | 0 | 1 | 0 | 0 |

## Employee Skill

现有记录：0；可提交：0；子表：1。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| skill | Link | Skill | 1 | 0 |
| proficiency | Rating |  | 1 | 0 |
| evaluation_date | Date |  | 0 | 0 |

## Employee Training

现有记录：0；可提交：0；子表：1。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| training | Link | Training Event | 0 | 0 |
| training_date | Date |  | 0 | 0 |

## Skill

现有记录：0；可提交：0；子表：0。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| skill_name | Data |  | 0 | 0 |
| description | Text |  | 0 | 0 |

| Role | 权限级别 | 读 | 建 | 改 | 提交 | 取消 | 删除 | 分享 | 仅本人创建 |
|---|---|---|---|---|---|---|---|---|---|
| System Manager | 0 | 1 | 1 | 1 | 0 | 0 | 1 | 1 | 0 |
| HR Manager | 0 | 1 | 1 | 1 | 0 | 0 | 1 | 1 | 0 |
| HR User | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

## Training Program

现有记录：0；可提交：0；子表：0。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| training_program | Data |  | 1 | 0 |
| status | Select | Scheduled / Completed / Cancelled | 0 | 0 |
| company | Link | Company | 1 | 0 |
| trainer_name | Data |  | 0 | 0 |
| trainer_email | Data |  | 0 | 0 |
| supplier | Link | Supplier | 0 | 0 |
| contact_number | Data |  | 0 | 0 |
| description | Text Editor |  | 1 | 0 |
| amended_from | Link | Training Program | 0 | 1 |

| Role | 权限级别 | 读 | 建 | 改 | 提交 | 取消 | 删除 | 分享 | 仅本人创建 |
|---|---|---|---|---|---|---|---|---|---|
| HR Manager | 0 | 1 | 1 | 1 | 0 | 0 | 1 | 1 | 0 |
| HR User | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| Employee Self Service | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 | 0 |

## Training Event

现有记录：0；可提交：1；子表：0。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| event_name | Data |  | 1 | 0 |
| training_program | Link | Training Program | 0 | 0 |
| event_status | Select | Scheduled / Completed / Cancelled | 1 | 0 |
| has_certificate | Check |  | 0 | 0 |
| type | Select | Seminar / Theory / Workshop / Conference / Exam / Internet / Self-Study | 1 | 0 |
| level | Select |  / Beginner / Intermediate / Advance | 0 | 0 |
| company | Link | Company | 0 | 0 |
| trainer_name | Data |  | 0 | 0 |
| trainer_email | Data |  | 0 | 0 |
| supplier | Link | Supplier | 0 | 0 |
| contact_number | Data |  | 0 | 0 |
| course | Data |  | 0 | 0 |
| location | Data |  | 1 | 0 |
| start_time | Datetime |  | 1 | 0 |
| end_time | Datetime |  | 1 | 0 |
| introduction | Text Editor |  | 1 | 0 |
| employees | Table | Training Event Employee | 0 | 0 |
| amended_from | Link | Training Event | 0 | 1 |
| employee_emails | Small Text | Email | 0 | 0 |

| Role | 权限级别 | 读 | 建 | 改 | 提交 | 取消 | 删除 | 分享 | 仅本人创建 |
|---|---|---|---|---|---|---|---|---|---|
| HR User | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| HR Manager | 0 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 0 |
| Employee Self Service | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

## Training Event Employee

现有记录：0；可提交：0；子表：1。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| employee | Link | Employee | 0 | 0 |
| employee_name | Read Only |  | 0 | 0 |
| department | Link | Department | 0 | 1 |
| status | Select | Open / Invited / Completed / Feedback Submitted | 0 | 0 |
| attendance | Select | Present / Absent | 0 | 0 |
| is_mandatory | Check |  | 0 | 0 |

## Training Result

现有记录：0；可提交：1；子表：0。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| training_event | Link | Training Event | 1 | 0 |
| employees | Table | Training Result Employee | 0 | 0 |
| amended_from | Link | Training Result | 0 | 1 |
| employee_emails | Small Text | Email | 0 | 0 |

| Role | 权限级别 | 读 | 建 | 改 | 提交 | 取消 | 删除 | 分享 | 仅本人创建 |
|---|---|---|---|---|---|---|---|---|---|
| HR Manager | 0 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 0 |
| HR User | 0 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |

## Training Result Employee

现有记录：0；可提交：0；子表：1。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| employee | Link | Employee | 0 | 0 |
| employee_name | Read Only |  | 0 | 0 |
| department | Link | Department | 0 | 1 |
| hours | Float |  | 0 | 0 |
| grade | Data |  | 0 | 0 |
| comments | Text |  | 0 | 0 |

## Training Feedback

现有记录：0；可提交：1；子表：0。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| employee | Link | Employee | 1 | 0 |
| employee_name | Read Only |  | 0 | 0 |
| department | Link | Department | 0 | 1 |
| course | Data |  | 0 | 1 |
| training_event | Link | Training Event | 1 | 0 |
| event_name | Data |  | 0 | 1 |
| trainer_name | Data |  | 0 | 1 |
| feedback | Text |  | 1 | 0 |
| amended_from | Link | Training Feedback | 0 | 1 |

| Role | 权限级别 | 读 | 建 | 改 | 提交 | 取消 | 删除 | 分享 | 仅本人创建 |
|---|---|---|---|---|---|---|---|---|---|
| HR Manager | 0 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 0 |
| HR User | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| Employee | 0 | 1 | 1 | 1 | 1 | 0 | 0 | 1 | 0 |
| Employee Self Service | 0 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 0 |

## Designation

现有记录：33；可提交：0；子表：0。

| 字段 | 类型 | 关系/选项 | 必填 | 只读 |
|---|---|---|---|---|
| designation_name | Data |  | 1 | 0 |
| description | Text |  | 0 | 0 |
| appraisal_template | Link | Appraisal Template | 0 | 0 |
| skills | Table | Designation Skill | 0 | 0 |

| Role | 权限级别 | 读 | 建 | 改 | 提交 | 取消 | 删除 | 分享 | 仅本人创建 |
|---|---|---|---|---|---|---|---|---|---|
| HR User | 0 | 1 | 1 | 1 | 0 | 0 | 0 | 1 | 0 |
| Sales User | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| HR Manager | 0 | 1 | 1 | 1 | 0 | 0 | 1 | 1 | 0 |
| Employee Self Service | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
