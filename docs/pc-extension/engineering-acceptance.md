# PC插件0.3.2候选工程检查

执行日：2026-12-09。范围：独立VM、本机独立无头Chrome及候选ZIP。未操作生产、未向真实账号写商品、未修改用户已安装扩展、未发布商店。不是实际业务验收报告。

执行命令：
```
node apps/systems/aione/backend/scripts/test-discovery-extension.mjs
node apps/systems/aione/backend/scripts/test-discovery-pc-browser.mjs
./apps/systems/aione/browser-extension/build-candidate.ps1
```

后台11组通过：
1. 仅自身扩展弹窗请求可用，本机存储限制TRUSTED_CONTEXTS。
2. 非正式域名授权跳转拒绝。
3. 重复授权只创建一个请求；等待/限频轮询；网页确认后取得授权；不把令牌返回弹窗。
4. 同商品重复点击只有一个在途发送；只调用原统一保存API；不传发现人。
5. 网络失败保留requestId，重试沿用原请求。
6. 保存0条不显示成功；服务端401立即清除本机令牌。
7. 查看入口指向原商品发现工作区。
8. 配对过期清理。
9. 20秒超时提示网络问题并保留重试请求。
10. 重新授权先停用旧本机身份，未确认新身份不能发送。
11. 原采购操作环境/参数保留；授权轮询不覆盖发送结果。

独立浏览器通过：未授权禁用发送；授权提示；确认后发送启用；重新加载弹窗后保留授权状态；发送成功经过下一轮轮询仍显示；查看按钮消息正确；无页面JS错误。截图`evidence/popup-success.png`为隔离mock验证截图。

原capture.js、opportunity-metadata.js、popup.css与来源逐字节一致。插件业务代码修改仅background.js、popup.js、popup.html、manifest.json（版本0.3.2）。主AIONE页面未修改。

候选包11个运行文件（含四种尺寸PNG品牌图标），个人凭证特征扫描通过，未含测试fixture。SHA256：`96a23a30f038f5b85ea9ca7fa2e2fb1d504ccc3ecf414b6ac6ab67c3e013e954`。

发布前仍须：商店账号/审核与真实安装链接；中国网络实测；真实员工PC授权并发送商品、原页面归属/去重核验；手机真实测试；经营者最终确认群发。不得用“ZIP已生成”替代员工自主安装验收。

## 真实扩展隔离验收（2026-12-09）

运行 `node apps/systems/aione/backend/scripts/test-discovery-pc-browser.mjs`：6项全部通过。加载真实插件并使用 Chromium Extensions.triggerAction 触发 action/activeTab；非替换 chrome API 的模拟。独立 HTTPS 域名解析只连接本机，真实 PostgreSQL 测试 schema，真实个人登录和设备授权，再发送、去重、原商品发现查看与删除/撤销/完成入库。未连接生产，未验证真人员工环境。

加 `--interactive` 可保留已加载插件的独立验收浏览器；无需经营者打开开发者模式或配置手机。数据均为测试数据，关闭该浏览器后清理服务与临时TLS文件。需要现有 Chromium、OpenSSL 及本机测试数据库；可通过 OPENSSL_PATH 指定 OpenSSL。测试不会导出生产密码或会话。

商品发现使用正式域名；折叠的其他采购操作仍使用原内部 Tailscale 环境，不属于中国员工通用云端验收范围。商店尚未发布；Chrome Web Store Unlisted 不等于访问控制，所有业务操作仍须本人授权。中国员工能否访问商店仍待真实网络验收。


