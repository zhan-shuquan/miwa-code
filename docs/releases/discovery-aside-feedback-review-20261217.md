# 商品发现Desktop轻量优化 Review｜2026-12-17

基线：main `1e0b4b328efe0fc2207848c8fdf0131655b734d2`。经营者已确认实时认领实际可用；本批仅两项展示优化，待Review确认，不合并、不生产发布。

## CURRENT及复用边界

依据统一建设标准V1.0、商品发现CURRENT及本次经营者明确的Desktop展示指令。渠道由同一个DOM模块移动至原Shell `aside-host`，没有增加第二个Aside；300px展开、40px收起，Main随Grid自动适应。按personId及内容key记忆本浏览器偏好。路由离开、登录失效时释放内容；小屏将原节点归还原Main位置，未新增或删除手机专用实现。

现有Aside此前为隐藏兼容占位，本次只补显式内容挂载与展开/收起，不改变其他页面默认状态，不恢复hidden/light/standard历史三态UI。旧全局三态定义及历史测试继续VERIFY、原样保留；本批具体业务授权不冒充全平台Aside验收。

公共Object Presenter原动作渲染函数移入已登记Object Action Controls，卡片/列表继续消费同一action配置；新增不可点击的禁用反馈（灰色锁图标＋已被认领）。页面仅传状态可见条件，未新增认领服务/引擎。保留原认领、取消、删除、完成及外部身份条件。

## 必要验收

本地原App Shell，1440×1000与1280×900 Desktop，合成身份和内存业务对象；所有非本地请求拦截。不是生产业务操作或新一轮公网并发测试。

- 原渠道目录、分类、链接及原图标完整保留；单一300px Shell Aside独立滚动。
- 收起Main增加260px，刷新记忆状态；切换两个人员偏好不串用。
- 卡片/列表待认领、本人认领、他人认领均正确；禁用反馈没有data-object-action，无法触发业务命令。
- 通过既有SSE前端消费者的ready/invalidate消息切换显示，未保存同款链接保留；没有修改SSE、API、数据库、权限或并发保护。
- 原手动添加保存回显通过（仅合成内存数据）；工具栏未修改。
- 1280px无整页横向溢出；小屏保留原Main渠道；离开商品发现后无侧栏残留。
- 无浏览器页面异常；治理22项、现有导航/正式Shell/加载回归通过；新增测试仅验证本次展示契约。

截图及机器结果见 [evidence/discovery-aside](evidence/discovery-aside)。测试：`node apps/systems/aione/backend/scripts/test-discovery-aside-ui.mjs`（本机Chrome；其他环境设置CHROME_PATH）。

## 影响及发布边界

没有后端运行代码、API、数据库迁移、对象工具栏、SSE、权限、ERP或生产配置变更；没有新增依赖或资源。共享动作渲染原有输出保留，新增禁用反馈只由商品发现显式使用。未合并main、未发布生产。Preview使用合成资料，不可作为真实业务入口；生产仍使用已发布main。
