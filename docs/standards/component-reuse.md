# 组件与服务复用依据

状态：CURRENT；版本：1.0；范围：登记规则及服务引用，不是另一份组件注册表。
UI登记只维护在[现有源码](../../apps/systems/aione/js/components/component-registry.js)。元数据不改变运行Contract；SOURCE_PRESENT仅证明源码存在，VERIFY说明需要定向核验，不代表未实现或已经验收。

## 服务引用（非 UI 注册项）

工作记录统计（2026-12-18，待Review）：`js/components/work-statistics-view.js` 提供共享日期范围、统计展示及请求状态保护；工作之家原记录入口调用。`backend/src/services/work-statistics.js` 负责纯统计口径，`work-statistics-reader.js` 负责复用现有对象权限及只读查询。没有新增对象、通知服务或第二套统计存储，不修改原9项运行Contract。其他岗位接入时复用既有业务事实与本服务，不能复制页面统计函数。

|能力|现有源码|复用判断与边界|
|---|---|---|
|草稿保存|[selection-draft-save](../../apps/systems/aione/js/services/selection-draft-save.js)|REUSE：串行保存、保留请求期间编辑、rebase冲突；不是自动保存开关，不修改既有价格|
|文件解析及导入|[selection-import-service](../../apps/systems/aione/backend/src/services/selection-import-service.js)|REUSE：沿用导入服务；本批不测试生产数据、不改变Drive任务|
|工作任务|[selection-work-home](../../apps/systems/aione/js/pages/selection-work-home.js)、[selection-workflow](../../apps/systems/aione/backend/src/services/selection-workflow.js)|VERIFY：已有选品工作能力，不宣称全平台事件驱动任务已统一完成；后续核对采购、到样、测样、确认选品的实际状态/责任及回填|
|通知|[notification-store](../../apps/systems/aione/js/data/notification-store.js)|VERIFY：已有通知数据能力，交付/持久化/全平台事件覆盖需定向检查；不等于已具备正式邮件发送|
|互动|[platform-capability-registry](../../apps/systems/aione/js/config/platform-capability-registry.js)|VERIFY：能力定义不能代替评论、点赞等完整服务的实现证据，不据此新增第二套互动服务|
|AI|[AI capability registry](../../apps/systems/aione/js/ai/ai-capability-registry.js)|VERIFY：先复用现有登记，再核对具体后端服务/权限/日志；不宣称每项能力已经生产可用|
|知识|[content-page-template](../../apps/systems/aione/js/pages/content-page-template.js)、[Nine Elements](../../apps/systems/aione/js/components/miwa-nine-elements.js)|VERIFY：已有内容母版与知识入口，不等于完整知识治理系统已交付|

## 兼容性与验收

保留旧9项key/id、requiredBy、fixedOrder、platform及getComponentDefinition行为；额外字段仅为登记元数据。新增登记指向已有源码，不创建组件实现。KEEP / REUSE / IMPROVE / VERIFY / BUILD 表示复用决策，不是定义状态或上线状态。

检查器验证源码、依赖及使用路径存在；不推断使用率、不替代浏览器验收。现有基础母版检查继续执行，不删测试。没有通用表单引擎或其他能力的充分证据时，只登记现有业务布局并标记VERIFY，不能填写BUILD后直接开发。

已核对的历史偏差：`verify-level2-foundation-v1.4.mjs`要求Aside三态CSS，而起始main中的`js/shell/aside.js`与`css/shell/aside.css`已是隐藏占位。该旧测试当前失败，不是本批回归；未删除、修改或绕过既有测试。Contextual Aside登记为COMPATIBILITY_STUB / VERIFY，不在本批恢复旧UI。Object Action Controls源码存在，但未检出直接调用，同样标记VERIFY。


最终Review补充（2026-12-17）：[正式Shell锁定标准](../../apps/systems/aione/docs/AIONE_SIDEBAR_ASIDE_LOCK_V1.0.md)仍列出三态；9月5日代码提交只证明实现改变，未找到满足原标准变更纪律的正式替代依据。**不能认定三态要求已正式废止**。Contextual Aside维持VERIFY / COMPATIBILITY_STUB，保留历史测试；证据、风险及后续处理见[最终Review记录](../governance/unified-standards-v1-review-20261217.md)。此结论不影响已有选品页面内的业务Aside，也不授权恢复全局旧UI。

## Realtime Business Sync（2026-12-17，待 Review）
最小公共传输能力：[后端事务通知](../../apps/systems/aione/backend/src/services/realtime-business-sync.js)、[会话订阅](../../apps/systems/aione/backend/src/http/realtime-business-sync.js)、[浏览器订阅](../../apps/systems/aione/js/services/realtime-business-sync.js)。仅接入商品发现认领/取消认领，复用既有业务事件及 sources 查询，不替代通知中心、不新增工作成果对象。使用和验收限制见[Review](../releases/discovery-realtime-review-20261217.md)。UI Registry 及原运行 Contract 不变。
