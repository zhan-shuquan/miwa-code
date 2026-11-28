# 十二之家导航与当地地区修复（2026-11-28）

## 锁定范围
仅恢复 HOME_REGISTRY 定义的原有十二之家入口及页面，并修正 Header 当地地理显示。无后台、员工档案、权限、业务日期、商品、成本或同步变更。

## 发布前稳定基线
main 7350b767823c9949ccd66882363fa5052553ab7d；标签 aione-employee-auth-technical-stable-20261128。
生产前端 dpl_EsUaLsHHgvpzZWcJJr3PSZy9jp1b（Vercel 项目 miwa-aione-test，域名 aione.miwa-happyhouse.com）。
后端 aione-backend-current-auth93b-ready 保持不变。

## 实现
- 原有12之家名称、图标、顺序和模板未改；从唯一 HOME_REGISTRY 取得可恢复的一级路由。
- 使用现有 pool/bootstrap 返回的 ERP manage 权限控制完整导航；普通员工保持原有白名单。权限获取失败时不开放新入口。所有 API 仍使用原有后端校验。
- country 不再回退为日本；东京/千叶、福建/上海显示匹配国家及当地时区。无地区信息显示地区未确认。
- 东京默认天气坐标仅适用于东京，不再继承到福建等其他地区。缺少可靠坐标显示天气暂不可用，不请求员工精确位置。
- 后台日本业务时间不变。

## 已执行测试
- test-home-navigation-local-environment.mjs：通过，12之家、管理/普通/离线权限、四地区与UTC偏移、未知地区、空/非法坐标及东京默认坐标隔离。
- 前端修改模块语法检查通过。
- test-employee-auth-business.mjs：通过，实际业务路由的记录和附件隔离、直链、伪造身份拒绝、越权拒绝、撤销会话拒绝。
- test-selection-workflow.mjs：通过。
- test-selection-pool-v2-import.mjs：通过。
- 隔离浏览器使用真实 Header/导航代码：管理员完整12之家，普通员工维持原范围，中国福建UTC+8，日本千叶UTC+9；截图保存在项目 output/navigation-region。

## 既存测试限制
verify-home-registry.mjs 仍断言商品之家 management.enabled=true，但 main 已为 false；相关测试与注册表均未被本次修改。该旧测试不能作为本次通过证据。
test-selection-coupon.mjs 依赖127.0.0.1:8765，未启动此独立预览服务，连接被拒绝；本次没有修改优惠券代码，也未执行正式商品写入来替代此测试。

## 回滚
本次仅前端静态模块：在 Vercel 项目 miwa-aione-test 的 Deployments 中选择 dpl_EsUaLsHHgvpzZWcJJr3PSZy9jp1b，执行 Rollback 并确认正式域名恢复；无需数据库、ERP或云同步回滚。
代码回滚应从 main 新建 revert 分支撤销本次合并，经CI后合并，不使用强制重置或清理本地未提交工作。回滚后保留旧的自动部署暂停状态，需再次 Promote 才恢复自动域名指派。

正式发布版本、CI和正式浏览器验收证据待发布后补齐。
