# 正式入口与完整 App Shell 修复

## 根因与范围

正式前端部署 dpl_EaDJcCK66SyRKrEFhGhx9dFGiXKm 对应 main 8757fd4c1025f31fd365018a697959b92f88f2d5。并非部署落后：正式启用选品运行时后，sidebar-registry 将商品之家覆盖为三个选品菜单，product-home-current 又无条件接管所有商品之家路由。此前直达验收没有发现统一入口缺失。

本次仅修复入口组合：保留 HOME_REGISTRY 的完整业务中心，在选品中心连接已存在的商品发现、选品池、选品录入、选品一览。商品中心与 SKU 路由继续由原实现处理。复用既有 discovery 与 persistent-selection 模块、API 和保存服务；弹窗从既有实现提取复用，不创建新业务页面。

正式唯一入口为 https://aione.miwa-happyhouse.com/ 。旧 workspace-v11 书签保留业务 hash，跳转至完整 index.html。原隔离环境保留自己的入口。账号权限、业务资料、数据库及 ERP 无变更。

## 检查

- test-formal-app-shell.mjs：正式标志与验收标志组合下完整导航、16 个商品中心、四个业务入口、原商品/SKU路由、独立邀请能力及旧书签跳转；纳入 CI。
- test-home-navigation-local-environment.mjs：12 之家、普通员工与经营者导航、离线与邀请授权。
- test-unified-work-home.mjs：工作之家和权限拒绝回归。
- runtime Type Check 与变更模块 Lint。
- 原 verify-product-home-current.mjs 含已过时的商品中心四标签断言；当前 main 的商品中心已有两标签，因此其失败不是本次引入，不据此改回旧产品设计。

## 发布门槛

CI 与前端构建通过后发布同一提交。正式会话逐项验证统一首页、商品之家完整导航、商品发现及渠道、选品池、选品录入表单、选品一览、原有记录与帮助入口；验证旧书签回到完整 Shell。

回滚基线为上述 main 提交及 Vercel 部署。此次无迁移，无业务写入；不需要数据库回滚。
