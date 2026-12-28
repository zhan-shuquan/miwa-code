# V1.1 发布阻断项修复与待授权执行计划

分支基线：main 090331e（PR #278），原验收记录不覆盖。手机端继续暂缓。

后续更新：候选连接正式数据库的原执行方案已由[独立候选方案](work-home-v11-isolated-candidate-20261228.md)取代。以下保留历史验收及生产发布/回滚约束；候选执行必须以新方案为准，不得照旧把候选部署到CURRENT。正式桶runtime两项权限已按经营者确认完成，权限回读通过，真实读写仍待执行。

## 已实现
- 服务端正式启用开关和默认“我的工作”入口；query/global不能开启服务端写入。
- 私有附件专桶配置脚本，缺省只输出计划；实际运行身份canary作为候选构建硬门禁。
- Cloud Build改为候选专用，无自动DDL、无切流量；安全回退与开启候选均0%流量。
- 独立切流量/回退执行器，精确SHA、不可变镜像、完整流量映射、前后端配套证据校验；包括HTTP200不健康回退。
- 回退保留新权限保护、停止私人工作写入，并同步回退candidate标签，防止候选前端继续写入。

## 本机证据
隔离PostgreSQL：原P0接口55项通过；新增开关、回退私有读取/下载、跨账号拒绝及重新启用通过。真实无头电脑浏览器：默认URL挂载V1.1；关闭后回到原页；伪造query/global无法重新启用。原V1.1浏览器与8组恢复故障通过。原测试中的手机尺寸模拟只是既有回归，不计实体手机通过。
实际bridge传输回归通过；模拟外部Google transport，不冒充真实OIDC云端验收。Python发布控制器故障测试11项通过，包含流量漂移、缺证据、错SHA、旧不安全binary、HTTP错误及语义健康失败。治理22项、发布门禁5项、Shell语法通过。最终CI结果按PR实际SHA更新。

## 仍需真实环境验证，禁止标记已完成
1. 2026-12-28 08:28:35 JST已在miwa-aione创建空桶miwa-aione-work-attachments：东京asia-northeast1、Standard、禁止公开访问、统一IAM、软删除7天已回读。没有上传业务文件，没有修改生产revision。运行账号的桶级Creator/Viewer权限尚待单独确认后提交；本机Google ADC缺失，已使用登录中的控制台完成空桶准备。正式环境变量由未来获批候选部署注入。
2. 新云候选、真实运行身份GCS canary、生产配置Vercel候选以及正式员工身份A/B/权限/原件验证均须候选执行授权后取得证据；不能由本机模拟替代。
3. 发布窗口数据库备份/PITR、schema版本和恢复演练证据，须在正式切换前完成；本次没有生产DB写入、恢复或迁移。
4. 原待审批构建442741e3属于旧090331e流水线，仍会自动切流量，**不得批准**。本PR合并不会改写旧构建快照。后续只能审查新SHA构建；旧构建拒绝/取消需明确操作授权。

## 发布步骤（仅方案，未执行）
1. Review本PR与CI；经营者另行确认才合并，维持审批及Vercel main:false。
2. 核实已建桶属于miwa-aione、私有/统一控制/软删除；确认并配置aione-runtime的桶级create/get权限后保存回读。SETUP_WORK_ATTACHMENT_STORAGE.sh用于可重复配置，默认plan-only。不将生产数据库备份桶或商品桶改作私人附件。
3. 单独授权新SHA候选构建（不能批准旧构建）。新流水线检查schema与repo一致，不执行迁移；read-only preflight、真实桶canary全部成功后生成0%安全revision与候选revision，输出release-manifest.json。保存manifest到受控发布记录。
4. 用同一SHA、正确Vercel team/project及production环境暂存前端，不分配正式域名。仅该deployment设置AIONE_RELEASE_CANDIDATE_SHA=<完整SHA>，保留Vercel认证保护；确认Vercel提供的commit SHA可用，否则fail closed，不伪造平台值。候选域名需明确允许的认证来源，任何权限扩大另行确认。
5. 完成桌面A/B、私人权限/撤权、附件字节/刷新/失败恢复、旧业务、同版本关闭功能的安全回退模式、备份恢复和schema检查。按控制器CHECKS填写checks=true及实际evidence引用，记录reviewedBy、前端deploymentId/SHA和两份revision。没有证据不能填true。
6. 经营者确认配套版本和切换窗口后执行cutover；再次核对流量未漂移和实际candidate/fallback健康。后端切流量成功后，单独推广同一暂存前端deployment并观察业务。Vercel的生产域名推广仍需授权，不由此脚本隐式执行。
7. 故障时使用同一manifest的rollback，经授权将默认流量和候选标签切至同版本功能关闭revision；旧前端可按保留的deploymentId回退，但不把旧后端重新开放。重新验证私人权限与原件，保留数据与未同步草稿。

执行器示意：
```text
python work-home-release.py cutover --sha <完整SHA> --manifest <已回读manifest> --evidence <真实验收记录>
# 上述默认只打印计划。实际执行另需 --execute --approved-sha <本次明确授权SHA>。
```

## 历史生产锚点
前端dpl_HzmfbApP9iSE1T1TJpMibvSo9QUr / d8d217b；后端aione-backend-current-00425-mom / 100%流量；镜像sha256:69520dc22144dfa608e4ead1ec0d62f17b0d8908026a543c17a78bb723bf1cee。它们是既有生产对照值，不是新私人工作数据产生后的无条件安全回退目标。

技术决策见ADR-20261228-work-home-staged-release.md。Google官方机制：[标签与流量更新](https://docs.cloud.google.com/sdk/gcloud/reference/run/services/update-traffic)、[公共访问防护](https://docs.cloud.google.com/storage/docs/using-public-access-prevention)、[软删除](https://docs.cloud.google.com/storage/docs/use-soft-delete)。
