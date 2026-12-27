# 工作之家合并/发布门禁实施记录

日期：2026-12-28（Asia/Tokyo）。经营者明确授权实施门禁，未授权合并 main、批准构建或发布生产。原测试报告、隔离数据与手机副本保留；手机专项暂缓。

## 已实施

1. Cloud Build 项目 miwa-aione，global 触发器 aione-current-deploy（ebc950b5-1402-4a64-9d47-c3a2a8c869a5）：勾选“构建执行前需要获得批准”并保存。控制台提示已更新；重新进入该触发器后复核仍勾选。名称、^main$、构建配置路径均保持原值。未运行、批准、取消构建，未执行安装脚本。
2. 当前功能分支的 apps/systems/aione/vercel.json 添加 git.deploymentEnabled.main=false；只禁用 main 的 Git 自动部署，其他分支保持默认 Preview 行为。控制台只读确认 Root Directory=apps/systems/aione，当前无 Deployment Checks 配置；没有修改 Vercel 云端设置。
3. 安装脚本的 create/update 两条路径均改为 --require-approval，回读加入 approvalConfig，输出流程区分合并与单独发布授权。流水线迁移/部署实现本身没有改动。
4. CURRENT CI 增加 release-gates 检查：验证实际配置，拒绝 main 自动部署回归、误停全部 Preview，以及任一触发器安装路径移除审批。

## 关键生效边界

Cloud Build 云端审批已即时生效。Vercel 禁用 main 的规则仅存在本 PR 的最终提交；main 尚未合并，因此不能称当前 main 配置已经关闭自动部署。后续经明确授权合并含该规则的最终提交，Vercel 将按该提交配置跳过 main Git 部署；合并后仍须核查实际无新生产部署。

Git 分支开关不限制另行执行的 CLI/API/Promote；Cloud Build 有审批权限的人仍可批准。因此不运行/批准/发布的操作边界继续有效，不能把门禁视为撤销所有人的发布权限。

本次 PR 原有 P1 恢复、场景 A/B、权限与历史业务证据见 work-home-v11-recovery-20261227.md 等原报告；新提交的 CI 必须按 SHA 独立核对，最终结果登记在 PR，避免为记录 CI 循环产生新提交。

## 验证与后续

- 本机执行 release-gates 五项和现有治理检查，不执行云端脚本。新 CI 覆盖同样检查及原业务回归。
- 仅推送现有 feat/work-home-p0-20261227 分支，保持 PR Draft，生产正式域名仍应对应 d8d217b 基线。
- 合并前回读审批未被其他操作关闭，核实没有正在执行的相关部署，确认最终 SHA、CI 与生产前后端版本；请求经营者再次确认仅合并。
- 合并后只读检查 Cloud Build 保持 Pending Approval、Vercel 无该 SHA 新生产部署，前后端生产版本及数据库迁移版本不变。绝不为消除 Pending 而批准。
- 未来发布须单独确认 SHA 和回滚准备。移除 Vercel main:false 本身可能重新触发自动部署，不能在合并后擅自“恢复设置”。

依据：项目 V3.0、CURRENT 统一建设/运行基线、工作之家 P0 Freeze，以及本轮明确批准的合并/发布分离策略。无新增业务对象、API、数据库字段或 ERP 操作。
