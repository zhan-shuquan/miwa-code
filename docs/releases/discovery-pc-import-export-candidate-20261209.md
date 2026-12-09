# PC插件与商品发现导入导出候选验收

日期：2026-12-09，日本时间。基线：fa2da599b95c97cf72bf77d61d6fc60bc4d4c25b。状态：候选工程链路通过，尚未发布生产或Chrome商店；未合并main，未修改生产ERP，未向其他员工发送邮件。

## 可操作入口

本机原商品发现候选： http://127.0.0.1:18765/preview/workspace-v11/index.html#/product-home?view=discovery

专用隔离账号 `DISCOVERY-TEST`，密码 `Aione-Test-2026!`。只在当前验收电脑可用，不使用86000或真实员工凭证。保留两条合成测试记录。普通Chrome账号密码登录、Secure HttpOnly会话、刷新保持、真实文件选择和下载均验证通过。

样例：http://127.0.0.1:18765/acceptance-samples/discovery.csv 。点击原工具栏“导入”→选择文件→预览→确认；再次导入应显示重复，原发现人/时间/状态不变。按状态/发现人/渠道/搜索筛选后点击“导出”，文件内容与可见授权范围一致。样例中的1688编号为合成测试链接，不宣称实际商品存在。

PC另有已加载真实插件的独立浏览器窗口，标签前缀“隔离PC候选验收”。无需用户开启开发者模式或手动装包。该窗口的正式域名仅在其独立进程内映射本机TLS测试服务，普通浏览器和系统DNS不变。全部账号、数据及授权均为隔离测试。

复现：启动本机测试数据库后运行后端 `scripts/serve-discovery-acceptance.mjs`；PC运行 `scripts/test-discovery-pc-browser.mjs --interactive`。关闭独立PC验收浏览器会结束该测试服务并清理临时证书。导入导出服务独立运行，保留至停止。

## 实现

- PC 0.3.2：本人设备授权、重开弹窗、网络超时与重试、并发点击保护、撤销失效处理、成功提示不被轮询覆盖、原商品发现查看入口。令牌仅可信扩展本机存储，不进入安装包或同步。
- CSV/TXT/粘贴导入：最多500行、2MB，预览确认、逐行结果、失败重试。客户端不接受发现人、时间及完成状态覆盖。重试沿用原请求编号。
- 导出重新读取授权列表，按原页面当前筛选范围导出CSV，防公式注入。
- 手机、PC、手动和批量入口仍复用原 discovery 对象及 store.intake，未新增业务表或保存服务。原卡片、列表、Tab、完成/删除/撤销规则保留；只启用原共享工具栏的导入导出。
- 采购商品资料、SKU、图片、ERP均不在本次范围。插件折叠的其他采购动作仍保留既有内部环境，不宣传为中国员工公开网络可用。

## 实际执行证据

1. `test-discovery-transfer.mjs`：CSV边界、引号、多来源、只读人员字段、危险scheme、公式注入和外部字段限制通过。
2. `test-discovery-transfer-browser.mjs`：14组真实HTTP＋PostgreSQL＋独立Chrome检查通过。手机/PC/手动共用对象；导入去重；网络失败重试；401停止后续行；异步文件切换不覆盖；原新增/删除/撤销/完成及权限通过。
3. `test-discovery-extension.mjs`：11组授权来源、本机存储、并发、过期、网络重试、错误不误报成功、原采购保留检查通过；保留旧链接写入需主动确认的断言。
4. `test-discovery-pc-browser.mjs`：6项真实扩展检查通过。Chromium真正加载service worker和action/activeTab；实际授权网页登录确认；HTTPS网关与PostgreSQL保存；重复点击同对象；原页面本人可见；原删除/撤销/完成保持发现人及时间。不是mock chrome API。
5. `check-discovery-acceptance.mjs`：普通浏览器正常登录（无cookie/身份注入）→CSV实际文件导入2行→原页面可见→CSV实际下载，刷新及会话通过，ERP路径404。
6. 邮件/网页材料同源一致性检查通过，群发门禁保持 `BLOCKED_DRAFT_DO_NOT_SEND`。

工程证据分别由后端 `preview-evidence/local-acceptance/`、`preview-evidence/discovery-transfer/` 与仓库 `.aione/pc-extension-evidence/` 生成；不提交临时证书、浏览器profile、真实员工资料或个人凭证。

## 安装包及分发

候选包：`.aione/pc-extension-artifacts/AIONE-PC-0.3.2-candidate.zip`，11个白名单运行文件，含公司既有标志的PNG图标。

SHA256：`96a23a30f038f5b85ea9ca7fa2e2fb1d504ccc3ecf414b6ac6ab67c3e013e954`。

首选Chrome Web Store Unlisted，Chrome与Edge共用一套代码。详见 `docs/employee-installation/chrome-company-registration.md` 和 `docs/pc-extension/`。尚未开通发布账号、提交审核或取得商店安装URL。ZIP是候选提交物，不冒充普通员工一键安装链接。

## 尚未替代的验收

以上为真实程序和数据库的隔离验收，不是86001手机反馈、正式员工生产授权、商店安装或中国网络实际验收。隔离测试中的完成操作只验证AIONE状态规则，未向真实1688选品库写商品。正式分发、公司资料和隐私政策确认、商店审核、员工实际验收及经营者群发确认仍须分别完成。视频脚本已备好，未冒称真实视频已发布。
