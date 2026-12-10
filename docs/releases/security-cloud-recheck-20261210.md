# 安全修复后的实际云端复验

日期：2026-12-10（日本时间）。范围仅为候选部署、原页面复验和获准候选通知；没有合并 main、修改生产 ERP 或群发员工邮件。

## 精确部署

- 业务提交：`c5c8e930f83dcc05be8915a03e7a8dd31f44b218`。
- Cloud Build：`910eaacc-5d74-48b1-9305-34d7da79a106`，SUCCESS。
- 镜像：`asia-northeast1-docker.pkg.dev/miwa-aione/aione/aione-backend@sha256:13f95161248f7527fcd01e1f2cd76a101d87573b24b9d896533ee6364e59abc2`。
- 候选修订：`aione-acceptance-api-security-c5c8e930`，100%；旧 `aione-acceptance-api-stable-origin-70b455` 保留为回滚点。
- 发布时逐项比较修订 spec，只允许镜像和系统生成名称不同；独立数据库、秘密引用、运行账号和其他配置未改变。先检查新标签健康，再切流量，再检查主地址健康，均使用候选 VM 原有工作负载身份，结果为 acceptance。
- Vercel：`dpl_26U6CWavRXVgCutQ7BxMj9p2TDyG`，READY，git SHA 与上述提交相同，固定候选别名不变。
- 此提交的13条 GitHub CI 工作流全部成功；完整 main 差异检查无空白错误。

## 原页面到数据库

86000 原有会话在最新固定候选入口刷新后，打开 `selection:de20b865-7ba2-488b-879a-9237f6434bbc`。原“保存运营设置”返回成功，版本20变为21；整页刷新仍为21。

独立数据库 READ ONLY 查询确认：编号 zsq261210002，版本21，owner_employee_id 和 selector_employee_id 均 HR-EMP-00001（86000）；正式测试货号 zsq021，zsq021_c01 / zsq021_c02 两个 SKU，ERP 原回执 item_created 保留。没有重新建档或产生新编号。市场及样品资料仍在同一对象。

资料回执 fileSync=succeeded，Google Drive verified、41个文件，远端清单 SHA256 `f1b7e1d30caf6db12df568bb443af8393a20a80e5f25e6141a8a312c3ccca598`。WPS manual_required，不宣称 API 自动同步。

正式域名既有86000会话打开原商品发现，23个基础渠道、原辅助入口和卡片/列表/批量操作可见，页面当时显示18条发现（早先数据库快照为14条，是不同时点的观察，不能覆盖当前数量）。只读查看，没有删除或更改真实发现。此项不是代输密码的新登录。

## 当前 Git 源码回归与证据纠正

在干净 Git 导出并安装修复依赖的目录运行：

- 原商品发现服务与真实浏览器、员工设备网关、员工邀请、商品资料、利润、选品评估、市场报告、样品生命周期，共9组既有测试通过。
- `test-selection-candidate-business.mjs` 通过：原页面创建、保存、刷新、原始1688表格导入、选品池认领、人员和编号继承、SKU及成本、调研、样品、报告、CSV/XLSX导出、批量归档/恢复及撤销会话。测试库与正式库隔离；用例中的旧 runtime 404 是兼容回退路径，不能代替云端 runtime 检查。
- `test-selection-release-business.mjs` 的正式接口形态隔离测试通过：86001页面保存、刷新、数据库归属及越权拒绝。不是86001本人手机验收。
- `test-launch-final.mjs` 通过：基于ID的SKU回填、工作簿保留、幂等/冲突、手工补录、变体及禁止编造资料。
- 122个发布JS文件语法/Lint、两个已有运行边界模块 Type Check、完整 npm check、安全与桥接隔离回归通过。未宣称全仓JS都做了Type Check。

此前辅助脚本的“13组业务全部通过”包含不在当前 Git 分支的旧测试副本，不能作为当前发布证据，现撤回该概括。三个 discovery-transfer / pc-browser 测试在当前分支不存在；现有扩展测试与扩展实现不一致。插件作为独立后续项，在对齐代码和实际验收前不得分发；不是仅等待商店审核。没有因此恢复旧功能或新建第二套导入导出。

## 剩余边界

两项 high 已消除（critical=0/high=0）；5项 glob 链路 moderate 尚在，调用范围和有限兼容补丁见[依赖修复](dependency-security-closeout-20261210.md)。正式部署、正式ERP写入、员工权限和通知仍需按最终清单批准；候选成功不是正式开通完成。
