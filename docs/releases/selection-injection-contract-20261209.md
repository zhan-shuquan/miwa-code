# 选品录入接口契约修复（候选）

原容器向共享选品组件传入 api、fetch、query、onReady 等配置，但组件只接受两个参数，导致隔离容器配置未生效。本次补齐已有调用契约，保留原两参数调用及既有导入导出功能，不调整已确认页面设计。

修改仅涉及 selection-workspace.js、selection-specifications.js 及精准浏览器回归。注入接口时禁止回退默认文件传输；allowFinalization=false 时同时禁用按钮与确认/提交请求；支持原容器路由、控制器和 SKU 导入回调。

真实 Chrome 与本机合成 HTTP adapter 验证通过：保存后重新挂载回读、query、onReady/dispose、路由保留、禁止确认提交、SKU 回调、列表操作限制；拦截监测未出现默认 API 或外站请求。既有规格测试通过。

验收边界：这是组件与传输契约验收，不是完整数据库业务验收，也不是生产验收。未发布生产、未修改 ERP、未合并 main。后续完整选品业务验收仍须在隔离服务与数据库中完成。

## 2026-12-10 选品池调用边界

同类问题也存在于 initSelectionPool：容器传入 api/imageUrl/download/importMaterials/initialScope 被忽略。本次接入原调用配置，补充多图片保存的 workspaceApi 接口，并在使用隔离 api 但缺少文件传输时明确拒绝回退默认接口。原单参数调用和原页面设计保留。

新增 test-selection-pool-injection-browser.mjs：独立Chrome及本机合成HTTP验证列表范围、导出回调、原导入回调和缺少传输时拒绝回退；监测到的默认/生产请求为零。原选品池导入解析回归通过。此项仍为候选契约验收，不代表完整数据库或员工真人验收。
