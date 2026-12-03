# 86009入职第一阶段｜实际实施结果

2026-12-03 JST。本阶段仅生产单人降权获授权；其余为只读、隔离验证及预览。之前调查报告保留其历史时点事实，本文件记录最新状态。

## 已执行生产操作

18:57:33，HR-EMP-00012 / 86009 洪芳芳：`AIONE-选品管理员` → `AIONE-无选品权限`。登录仍关闭。未修改组织身份、实际部门、岗位、上级、导师或个人资料。

变更前快照 `.local/erp-recovery/86009-permissions-before.json`，SHA256：`8a2de570552865bbfd11b849fa326aa1bc0360b6e19eff238e5277cae715f356`。包含原Profile、五项有效权限、全员权限/修改时间及全部共享角色/组合；个人档案其余字段用哈希核验，不将私密资料提交Repo。

事务内核对唯一Employee/member ID/姓名/Active状态与备份文档哈希，再使用原生Document.save保存。只允许Profile与正常modified/modified_by变化；其他字段哈希不一致则回滚。正常提交后留有ERP Info Comment，包含授权范围、原新Profile及备份哈希。未使用强制改库掩盖状态。

回滚基线：只恢复该Employee原Profile引用，保持登录关闭；回滚会恢复管理员权限，未经进一步确认不执行。不得恢复整库、覆盖后续员工资料或修改共享Profile。

## 验证结果

| 检查 | 结果 |
|---|---|
| ERP研究、收集、分配、管理全部、授权管理 | 已通过：全部false |
| AIONE人员快照 | 已通过：permissionsManaged=true、五项false、loginEnabled=false、cached=false |
| AIONE最终pool-grants | 已通过：86009五项均false，不只检查快照 |
| 其他员工ERP配置及有效权限 | 已通过：前后快照完全相同 |
| 全部共享Role和Role Profile定义 | 已通过：前后完全相同 |
| 86009其他员工字段 | 已通过：排除Profile及修改时间/操作人后哈希一致 |
| 角色叠加 | 已通过已核查路径：ERP User未关联；Profile为空角色；云端最终grants全部false；账号status仍无people行，无已存在普通账号可叠加授权 |
| 员工本人登录/真实业务请求 | 待人工验证：未激活、未代登录，不作为本阶段通过项 |

云端以Chrome既有管理员会话执行GET `/api/v1/selection-workspace/employees` 和 `/api/v1/selection-workspace/pool/bootstrap`，不创建员工会话。人员快照version=`3118066d9a5056b14607b2c90a903927fbc82857153ba85f739cfadd9b8b163f`；86009 updatedAt与ERP本次保存一致。证据：`.local/erp-recovery/86009-cloud-verification.json`。

19:02:24 JST复核：Connector最近成功19:01:37、连续失败0；云端账号status employees=[]。历史失败commands6+jobs1，未重放，未新增排队任务。AIONE有人员缓存不等于已有可登录people身份，两者已明确区分。

## 原生HR隔离验证

测试容器miwa-erp-test-backend-1/site frontend，与生产使用不同sites/logs/db；Frappe16.52.0、ERPNext16.51.1、HRMS16.52.0。合成名称AIONE-ISOLATED-*，只使用测试公司，不使用86009创建测试业务。事务从未commit，结束rollback，合成员工剩余0；不运行生产迁移/升级。

| 验证项 | 结果 |
|---|---|
| Skill＋Employee Skill Map手动保存 | 已通过（服务器端；岗位自动填充浏览器行为未验收） |
| Training Program＋Event提交 | 已通过 |
| Scheduled Event直接提交Result自动完成 | 未通过：参与者回到Open，event_status仍Scheduled |
| HR先将真实完成的Event设Completed，再提交Result | 已通过：参与者与活动均Completed，采用此原生顺序即可先开展业务 |
| Training Feedback | 已通过：标记Feedback Submitted |
| Project＋Task保存和完成 | 已通过 |
| Employee Onboarding Template保存 | 已通过 |
| 无Job Offer的Onboarding | 已通过负向检查：拒绝保存 |
| 有合成Job Offer及有效Holiday List Assignment的Onboarding | 已通过：关联已有合成员工，生成Project/Task，没有重复Employee |

9项场景：8项通过、1项自动状态缺陷。隔离结果不代表员工本人入职、培训或能力验收。日志：`.local/erp-recovery/hr-isolated-validation-result.json`。

版本前置补充：v16需要已提交Holiday List Assignment（Employee或Company），不能只看旧holiday_list字段。生产只读补核86009及所属公司Assignment为空。没有真实Job Offer时继续采用原生Project/Task/Training过渡，不伪造录用事实。

## 网页登记字段及预览（待负责人确认）

本机预览：<http://127.0.0.1:8896/>。只绑定127.0.0.1，未开放公网；静态字段/布局提案，不是已配置的生产Web Form，不创建邀请或保存输入，提交禁用，无表单提交网络通道。源文件 `.local/onboarding-preview/index.html`。

| 字段 | 规则 | 审核通过后的用途 |
|---|---|---|
| Employee绑定、员工编号/姓名 | 邀请服务端固定；页面只读 | 固定原Employee，不允许改绑或新建 |
| 本人常用邮箱 | 建议必填；输入不等于归属验证 | 审核后白名单personal_email；邮箱核验仍独立进行 |
| 联系电话 | 建议选填 | 白名单cell_number；空值默认不清除旧值，清除需明确申请 |
| 资料更正说明 | 选填 | 仅申请备注；姓名/部门/岗位等改动另行审核，不自动回写 |
| 本人资料确认 | 提交前确认 | 申请确认记录，不等于身份认证 |
| 邀请到期、审核人、保留期限 | 负责人确认后配置 | 不用虚构日期或审核人 |

初版不收身份证、银行、住址、出生日期或密码；不开放附件。管理员只见必要申请及差异。申请Doc Values固定Employee，Workflow审批；回写仅允许已批准字段，Employee.modified冲突暂停，申请幂等与Version审计。邮箱变更应遵循原生核验失效逻辑，不自动改User/登录账号或权限。

当前只完成字段与静态页面预览；申请DocType、正式Web Form/Request、Workflow、回写服务及Google Cloud统一安全入口均未部署，不将预览认定为真实登记验收。

## 账号准备方案（尚未激活）

1. 邮箱归属：复用现有ERP人工归属核验流程，员工从本人邮箱提供验证码证明，由管理员记录核验依据；本轮未发起核验或改邮箱字段。
2. ERP User：AIONE登录不依赖它；为原生任务分派/自助则按核验邮箱查重关联。是否新建及Employee/Employee Self Service角色须单独批准并验证本人范围，不能给HR/Projects User作为快捷方案。
3. 云端身份：经批准邮箱核验后，现有Connector才可为当前缺少people的86009建立身份；不能靠ERP User自动等同开通。保持无选品权限。
4. 自主设密：现有AIONE只有管理员临时密码＋首次改密，**不符合本次禁止代设/传递密码要求，因此不使用**。原生ERP User密码邮件也不能设置AIONE独立密码。
5. 最小待开发：基于现有认证服务的短时一次性自主激活邀请，绑定已核验身份，服务端只存token摘要，员工直接设置密码；管理员/ERP/Connector不接触密码。过期、撤销、一次消费、限流、TLS及审计必须验证。仅是方案，本轮未开发或生成令牌。
6. 自主设密通道与身份核验就绪、最小权限仍为false后，再单独申请loginEnabled开通；本人首次登录，验证个人资料/已确认教材入口和选品工作区拒绝访问。我的学习数据闭环尚未接入，不能承诺已可用。

## 下一步最小确认

- 确认预览字段（邮箱必填、电话选填、更正说明）、HR审核人、邀请有效期及资料保留要求。
- 指定真实导师与正式Wiki教材；部门/上级不变更，岗位仍未写入生产。
- 确认是否进入“一次性邀请、员工自主设密”最小实现及受限测试；之后再单独审批账号激活。本轮不申请管理员临时密码或密码重置。
- 如果要开始生产原生培训记录，另行批准实际参与人/计划/时间及Project/Task/Training配置；无Job Offer走过渡路径。

保留此前调查文档，Product Freeze和Architecture已更新授权边界及自主设密原则。本轮未推送、未合并main、未扩大其他员工权限、未创建生产邀请或公网入口。
