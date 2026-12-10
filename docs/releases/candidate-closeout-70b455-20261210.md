# 候选 70b455 云端部署与复验

状态：候选后端已部署；最新前端完整会话复验待固定来源授权。不得据此宣称正式上线或全部验收通过。

## 版本与检查

- 代码：`70b455a6d560ebb2060cd80e78145ec41e64b737`，候选分支 `fix/selection-injection-contract-20261209`，已推送。
- 相对稳定 main `74e01a6305374cba6406a06d137f58ba7c86846a`：领先 55、落后 0，完整差异 `git diff --check` 通过。未合并 main。
- 117 个发布文件语法与 ESLint 通过；现有两个运行边界模块 Type Check 通过，不代表整个历史 JavaScript 仓库有完整类型覆盖。
- 新样品 SKU 回归通过：表单和报告共享标签，关联键不变；历史缺失和重复键不猜测关联。
- Cloud Build `460484f9-b593-4dcf-8da2-971dc10049a3` 成功。
- 候选修订 `aione-acceptance-api-closeout-70b455` 当前 100% 候选流量。
- Vercel `dpl_GUYvWBjAMdBHefDfeEtU87YawBV5` READY，同一代码提交。

## 部署保护及实际验证

以候选专用服务为目标，发布前断言旧流量为 00007、运行身份和候选密钥引用正确。新版本先保持零流量，并逐项比较运行 spec：只变更镜像，不变更数据库、密钥、来源校验或资源配置。

零流量且无标签时，Cloud Run 将修订标为 Retired，服务 latestReady 仍指向旧修订；不能据此认定镜像启动失败或自动切换流量。添加仅候选使用、仍受原 Cloud Run IAM 保护的 closeout70 标签后，以获准 Cloud 身份调用 `/health`，返回 HTTP 200、`ok=true`、`environment=acceptance`，随后才切换候选流量。

86000 既有会话在原选品页面整页刷新：`zsq261210002`、版本 18、负责人/原选品人 86000、货号 zsq021、已确认、隔离 ERP 建档成功及 2 SKU 保留。利润区显示原保存售价与计算结果。通过原“预览报告”按钮生成样品报告，关联 SKU 显示保存的规格标签 `1`，不再显示内部 `draft_...` 键；样品测试 7/7 及原保存内容保留。这是隔离构造资料，不是实物质量结论。

这次原页面使用已登录的旧前端部署，证明新后端兼容和报告修复实际生效；不冒充最新 Vercel 前端的完整云端会话复验。

## 固定候选来源待批准

原认证配置仅允许旧版本网址。已准备并核对最小配置，只增加固定分支来源：

`https://miwa-aione-test-git-fix-selectio-dee4a1-info-64613987s-projects.vercel.app`

已由 Vercel 元数据确认该别名对应上述 READY 部署。正式认证配置变更等待经营者确认，未执行。没有开放通配域名、改写 Origin、关闭 CSRF 或更改员工密码。候选业务来源也需显式加入同一地址后再做完整页面测试。

## 正式运行只读核对

实际正式修订 `aione-backend-current-auth-origin-188c3c`：员工认证与选品服务为 true，`AIONE_FORMAL_ITEM_INTAKE=1`，嵌入成本服务 true，`ERP_COST_URL=http://127.0.0.1:8755`，`AIONE_SELECTION_RELEASE_MODE` 未设置。没有在本轮改写这些开关；不能套用候选配置或把未设置运行模式当成已完成正式选品切换。

正式 ERP、main 和群发邮件均未变更。正式发布需后续完整上线清单审批。
