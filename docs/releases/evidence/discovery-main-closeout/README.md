# 合并前证据

被检查运行候选：555731216fe1b8b6025b9d047bfdabf577718235。

results.json为首轮13项隔离回归；之后清理旧发现备用渲染，增强原浏览器测试并通过14组，同时重新通过14组导入导出浏览器回归及准确迁移重放。TypeScript checkJs诊断不等同265个已证实运行故障，但也不能当作Type Check通过。

ESLint检查no-undef、重复参数/键、不可达代码、typeof、构造器super；未建立视觉格式化门槛。未以any覆盖或关闭检查来制造通过结果。

类型诊断分布：

- apps\systems\aione\preview\workspace-v11\app.js: 72
- apps\systems\aione\js\components\universal-workspace.js: 51
- apps\systems\aione\browser-extension\background.js: 23
- apps\systems\aione\preview\workspace-v11\material-import.js: 23
- apps\systems\aione\browser-extension\popup.js: 15
- apps\systems\aione\backend\src\services\content-intake-service.mjs: 14
- apps\systems\aione\js\auth\employee-activation.js: 12
- apps\systems\aione\preview\workspace-v11\mature-bridge.js: 7
- apps\systems\aione\js\auth\device-authorization.js: 6
- apps\systems\aione\backend\src\services\selection-intake-contract.js: 5
- apps\systems\aione\preview\workspace-v11\channels.js: 4
- apps\systems\aione\preview\workspace-v11\discovery-model.js: 4
- apps\systems\aione\preview\workspace-v11\intake-client.js: 4
- apps\systems\aione\backend\server.js: 3
- apps\systems\aione\js\config\semantic-icons.js: 3
- apps\systems\aione\preview\workspace-v11\mature-adapter.js: 3
- apps\systems\aione\js\components\artwork-images.js: 2
- apps\systems\aione\js\components\workspace-batch-selection.js: 2
- apps\systems\aione\js\config\sidebar-registry.js: 2
- apps\systems\aione\preview\cooperation\view.js: 2
- apps\systems\aione\preview\workspace-v11\persistent-selection.js: 2
- apps\systems\aione\backend\src\auth\device-authorization.js: 1
- apps\systems\aione\backend\src\services\discovery-selection-service.mjs: 1
- apps\systems\aione\browser-extension\capture.js: 1
- apps\systems\aione\browser-extension\opportunity-metadata.js: 1
- apps\systems\aione\install\check.js: 1
- apps\systems\aione\preview\workspace-v11\discovery-channels.js: 1

类型检查同时暴露未并入的选品第三参数契约，相关修复在PR243，与本商品发现独立收口分开。
