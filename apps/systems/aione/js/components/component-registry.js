/* AIONE Component Registry｜唯一UI登记；元数据不代表上线验收。 */
export const COMPONENT_REGISTRY=Object.freeze({
  "workHomeEditor": {
    "id":"work-home-editor", "category":"business",
    "responsibility":"现有Work Item的人工创建、步骤编辑与未同步草稿反馈",
    "source":"apps/systems/aione/js/components/work-home-editor.js",
    "contract":"复用工作详情、HOME_REGISTRY和aioneApi；服务器确认后显示已保存；按人员及工作隔离本地草稿，同一失败请求幂等重试；非通用任务引擎、不存第二份正式数据",
    "dependencies":["apps/systems/aione/js/services/aione-api-client.js","apps/systems/aione/js/config/home-registry.js"],
    "usage":["apps/systems/aione/js/pages/miwa-work-home.js"],
    "reuse":"IMPROVE", "implementationStatus":"ISOLATED_VALIDATION_ONLY",
    "acceptance":"backend/scripts/test-work-home-p0.mjs与test-work-home-p0-browser.mjs；真实账号、实体手机及生产验收待完成"
  },
  "operationFeedback": {
    "id":"action-toast", "category":"shared",
    "responsibility":"统一业务提交结果与可恢复操作反馈",
    "source":"apps/systems/aione/js/components/action-toast.js",
    "contract":"showActionToast保留撤销契约并支持可选操作；showOperationFeedback消费既有服务逐条saved/duplicate/error/id结果，分别统计新增重复失败；id仅由业务服务按权限提供，查看时仍重新校验；重试及幂等由业务适配器管理，不推断业务成功",
    "dependencies":[], "usage":["apps/systems/aione/preview/workspace-v11/intake-client.js","apps/systems/aione/preview/workspace-v11/discovery-workspace.js"],
    "reuse":"REUSE", "implementationStatus":"SOURCE_PRESENT",
    "acceptance":"test-discovery-feedback-browser.mjs验证真实隔离提交结果、重复数量、批量混合结果、权限入口及幂等重试；原删除撤销由test-discovery-final-browser.mjs保护。"
  },
  "memberAssignment": {
    "id":"member-assignment-dialog", "category":"shared",
    "responsibility":"业务对象快速选择负责人及可选要求",
    "source":"apps/systems/aione/js/components/member-assignment-dialog.js",
    "contract":"接收anchor、已授权people、records、personId、onAssign；304px锚定选择器；最近成员仅个人偏好；业务事务和权限由调用服务负责",
    "dependencies":[],
    "usage":["apps/systems/aione/js/pages/selection-pool.js"],
    "reuse":"REUSE", "implementationStatus":"SOURCE_PRESENT",
    "acceptance":"独立隔离Preview验证单条和批量选择，其他业务尚未接入；不引入新任务引擎。"
  },
  "objectInteractions": {
    "id":"object-interactions","category":"shared",
    "responsibility":"统一点赞、关注、收藏、评论、回复、提醒、分享与复制链接",
    "source":"apps/systems/aione/js/components/object-interactions.js",
    "contract":"业务适配器提供api、已授权object、personId与href；compactList将评论/分享/@收纳，directCommunication直接展示，均复用同一持久化API；unifiedMenu复用同一对象更多菜单分组收纳分享/复制，直接互动不重复展示；复用object_reactions，公共object_messages持久化会话，通知复用原入口，不增加任务或权限",
    "dependencies":["apps/systems/aione/preview/workspace-v11/dialog.js"],
    "usage":["apps/systems/aione/js/pages/selection-pool.js","apps/systems/aione/js/pages/erp-product-catalog.js"],
    "reuse":"REUSE","implementationStatus":"SOURCE_PRESENT",
    "acceptance":"独立PostgreSQL及双身份浏览器验证；选品及ERP正式商品隔离接入；正式商品使用erp_item+ERP货号，不复用选品ID或扩大权限。"
  },
  "selectionFieldInput": {
    "id":"selection-field-input", "category":"business",
    "responsibility":"选品字段契约对应的原有输入控件",
    "source":"apps/systems/aione/js/components/selection-field-input.js",
    "contract":"复用原单条录入fieldInput，由字段定义和当前值生成输入；不保存业务数据",
    "dependencies":[],
    "usage":["apps/systems/aione/js/pages/selection-workspace.js","apps/systems/aione/js/pages/selection-pool.js"],
    "reuse":"REUSE", "implementationStatus":"SOURCE_PRESENT",
    "acceptance":"原渲染函数提取复用，单条工作台与批量编辑共用。"
  },
  "pageHeader": {
    "id": "page-header",
    "requiredBy": [
      "standard-business",
      "content"
    ],
    "category": "shared",
    "responsibility": "页标题与帮助操作",
    "source": "apps/systems/aione/js/components/page-header.js",
    "contract": "只渲染标题/图标/操作，不拥有业务保存",
    "dependencies": [
      "apps/systems/aione/js/config/semantic-icons.js"
    ],
    "usage": ["apps/systems/aione/js/pages/erp-product-catalog.js", "apps/systems/aione/js/pages/business-page-template.js", "apps/systems/aione/js/pages/content-page-template.js", "apps/systems/aione/js/pages/product-home-current.js", "apps/systems/aione/preview/workspace-v11/discovery-workspace.js"],
    "reuse": "REUSE",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "horizontalRail": {
    "id": "horizontal-rail",
    "category": "shared",
    "responsibility": "横向滚动轨道",
    "source": "apps/systems/aione/js/components/horizontal-rail.js",
    "contract": "滚动与绑定已有轨道，不改变导航定义",
    "dependencies": [],
    "usage": ["apps/systems/aione/js/pages/business-page-template.js", "apps/systems/aione/js/pages/content-page-template.js", "apps/systems/aione/js/pages/notifications.js"],
    "reuse": "REUSE",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "typeRail": {
    "id": "type-rail",
    "category": "shared",
    "responsibility": "类型轨道",
    "source": "apps/systems/aione/js/components/type-rail.js",
    "contract": "按items/options渲染，状态由调用方提供",
    "dependencies": [],
    "usage": ["apps/systems/aione/js/pages/business-page-template.js"],
    "reuse": "REUSE",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "flow": {
    "id": "flow",
    "category": "shared",
    "responsibility": "流程展示",
    "source": "apps/systems/aione/js/components/flow-component.js",
    "contract": "renderFlow展示声明节点；navigation为语义图标导航变体，使用既有真实状态映射，不新增状态；variant=chevron为连续箭头标准变体，主子层等宽对齐、以颜色高度区分且始终显示，保留高亮/数量/筛选；默认变体及route保持原样；renderBusinessProgress复用同一渲染支持children、展开记忆回调、阶段筛选及sequence/parallel/conditional/dependencies元数据，不执行状态迁移；route说明整体路线而非单对象实时进度",
    "dependencies": ["apps/systems/aione/js/config/semantic-icons.js"],
    "usage": ["apps/systems/aione/js/pages/business-page-template.js", "apps/systems/aione/preview/workspace-v11/discovery-workspace.js"],
    "reuse": "REUSE",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "coreMetrics": {
    "id": "core-metrics",
    "category": "shared",
    "responsibility": "核心指标展示",
    "source": "apps/systems/aione/js/components/core-metrics.js",
    "contract": "展示传入指标，不生成业务事实",
    "dependencies": [],
    "usage": ["apps/systems/aione/js/pages/business-page-template.js", "apps/systems/aione/js/pages/content-page-template.js"],
    "reuse": "REUSE",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "universalWorkspace": {
    "id": "universal-workspace",
    "requiredBy": [
      "standard-business",
      "content"
    ],
    "category": "shared",
    "responsibility": "搜索筛选排序批量及视图容器",
    "source": "apps/systems/aione/js/components/universal-workspace.js",
    "contract": "保留createUniversalWorkspace参数与回调，保存由业务服务负责；对象action卡片变体与列表共用操作，分组菜单及300ms悬停说明可选启用；toolbarMode adaptive按Main实宽单行收纳同一控件，可选responsiveToolbar实测Flex容器和原控件宽度，toolbarActions配置order/priority/permitted/enabled/placement，同节点收纳恢复；primaryFilterKey/compactSearch保留兼容；setRemoteCount接收受权服务分页总数，不在浏览器复制商品全集",
    "dependencies": [
      "apps/systems/aione/js/components/object-presenter.js",
      "apps/systems/aione/js/components/view-registry.js",
      "apps/systems/aione/js/components/workspace-batch-selection.js",
      "apps/systems/aione/js/components/adaptive-workspace-toolbar.js"
    ],
    "usage": ["apps/systems/aione/js/pages/erp-product-catalog.js", "apps/systems/aione/js/pages/business-page-template.js", "apps/systems/aione/js/pages/content-page-template.js", "apps/systems/aione/js/pages/selection-workbench.js", "apps/systems/aione/preview/workspace-v11/discovery-workspace.js"],
    "reuse": "REUSE",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "objectPresenter": {
    "id": "object-presenter",
    "category": "shared",
    "responsibility": "同一对象卡片与列表呈现",
    "source": "apps/systems/aione/js/components/object-presenter.js",
    "contract": "保留renderObjectCards/renderObjectList，字段与动作由调用者提供；adaptiveFields按对象宽度排版；可选business配置提供身份、责任关系、模块深链、指标和时间，不推测完成条件；mountRelatedObject仅引用调用方已核对受权关联图片，不匹配或存储；正式商品可选readOnly/subtitle/channelsHtml/relatedHref/mediaAction/metricsColumns/layout media-aside与objectChannelSummaryHtml固定高度摘要及module.action单行说明按钮，默认选品消费者不变",
    "dependencies": [
      "apps/systems/aione/js/config/semantic-icons.js"
    ],
    "usage": ["apps/systems/aione/js/pages/erp-product-catalog.js", "apps/systems/aione/js/components/universal-workspace.js", "apps/systems/aione/js/pages/business-page-template.js", "apps/systems/aione/js/pages/content-page-template.js", "apps/systems/aione/js/pages/selection-workbench.js"],
    "reuse": "REUSE",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "miwaNineElements": {
    "id": "miwa-nine-elements",
    "requiredBy": [
      "standard-business",
      "content"
    ],
    fixedOrder:["目标","人","物","事","平台","时间","钱","信息","结果"],
    "category": "shared",
    "responsibility": "九要素及知识入口",
    "source": "apps/systems/aione/js/components/miwa-nine-elements.js",
    "contract": "固定目标人其他要素顺序不变，不改知识路由",
    "dependencies": [
      "apps/systems/aione/js/config/miwa-nine-elements.js"
    ],
    "usage": ["apps/systems/aione/js/pages/business-page-template.js", "apps/systems/aione/js/pages/content-page-template.js", "apps/systems/aione/js/pages/notification-detail.js", "apps/systems/aione/js/pages/notifications.js"],
    "reuse": "REUSE",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "contextualAside": {
    "id": "contextual-aside",
    "platform": true,
    "category": "platform",
    "responsibility": "平台上下文侧栏",
    "source": "apps/systems/aione/js/shell/aside.js",
    "contract": "通过mountAsideContent显式挂载Desktop内容，按人员记忆展开/收起；旧三态Contract仍VERIFY，不宣称完整实现",
    "dependencies": [],
    "usage": ["apps/systems/aione/js/miwa-system.js", "apps/systems/aione/preview/workspace-v11/intake-client.js"],
    "reuse": "VERIFY",
    "implementationStatus": "DESKTOP_OPT_IN_CONTENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "appShell": {
    "id": "app-shell",
    "category": "platform",
    "responsibility": "五区装配及路由",
    "source": "apps/systems/aione/js/miwa-system.js",
    "contract": "保留现有Shell、12之家及导航注册，不作为单页补丁入口",
    "dependencies": [
      "apps/systems/aione/js/auth/preview-activity.js",
      "apps/systems/aione/js/auth/preview-auth.js",
      "apps/systems/aione/js/config/business-navigation.js",
      "apps/systems/aione/js/config/route-registry.js",
      "apps/systems/aione/js/config/system-config.js",
      "apps/systems/aione/js/core/component-loader.js",
      "apps/systems/aione/js/data/collaboration-store.js",
      "apps/systems/aione/js/data/notification-store.js",
      "apps/systems/aione/js/pages/business-page-template.js",
      "apps/systems/aione/js/pages/content-page-template.js",
      "apps/systems/aione/js/pages/miwa-calendar.js",
      "apps/systems/aione/js/pages/notification-detail.js",
      "apps/systems/aione/js/pages/notifications.js",
      "apps/systems/aione/js/pages/product-home-current.js",
      "apps/systems/aione/js/pages/sampling-workbench.js",
      "apps/systems/aione/js/shell/aside.js",
      "apps/systems/aione/js/shell/footer.js",
      "apps/systems/aione/js/shell/header.js",
      "apps/systems/aione/js/shell/local-environment.js",
      "apps/systems/aione/js/shell/platform-context.js",
      "apps/systems/aione/js/shell/system-settings.js"
    ],
    "usage": ["apps/systems/aione/index.html"],
    "reuse": "KEEP",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "level2Template": {
    "id": "level2-template",
    "category": "template",
    "responsibility": "二级页面共享挂载母版",
    "source": "apps/systems/aione/js/templates/level2-empty-base.js",
    "contract": "mountLevel2EmptyBase返回既有slots/context，不内置业务保存",
    "dependencies": [],
    "usage": ["apps/systems/aione/js/pages/business-page-template.js", "apps/systems/aione/js/pages/content-page-template.js", "apps/systems/aione/js/pages/miwa-company-home.js", "apps/systems/aione/js/pages/selection-workbench.js"],
    "reuse": "REUSE",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "objectActionControls": {
    "id": "object-action-controls",
    "category": "shared",
    "responsibility": "对象按钮与批量动作条",
    "source": "apps/systems/aione/js/components/object-action-controls.js",
    "contract": "调用方和后端仍须校验权限及状态，组件不授予权限",
    "dependencies": [],
    "usage": ["apps/systems/aione/js/components/object-presenter.js"],
    "reuse": "REUSE",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。 卡片与列表共用objectActionHtml；groups为可选分组菜单Contract，未使用groups的原消费者输出保持不变；禁用反馈无可执行动作，不拥有认领服务。"
  },
  "productInfoForm": {
    "id": "product-info-form",
    "category": "business",
    "responsibility": "现有商品资料表单布局",
    "source": "apps/systems/aione/js/components/product-info-layout.js",
    "contract": "arrangeProductInfo整理现有表单，不是通用表单引擎",
    "dependencies": [],
    "usage": ["apps/systems/aione/js/pages/selection-workspace.js"],
    "reuse": "VERIFY",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "selectionSpecifications": {
    "id": "selection-specifications",
    "category": "business",
    "responsibility": "规格与SKU编辑",
    "source": "apps/systems/aione/js/components/selection-specifications.js",
    "contract": "mountSpecifications依赖现有getData/api/guarded，草稿行键不是ERP正式SKU号",
    "dependencies": [
      "apps/systems/aione/js/services/selection-specification-fill.js"
    ],
    "usage": ["apps/systems/aione/js/pages/selection-workspace.js"],
    "reuse": "REUSE",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "fileIntake": {
    "id": "file-intake",
    "category": "shared",
    "responsibility": "文件选择及拖放入口",
    "source": "apps/systems/aione/js/components/file-intake.js",
    "contract": "bindFileIntake回调onFiles；业务解析/落库仍由导入服务执行",
    "dependencies": [],
    "usage": ["apps/systems/aione/js/components/market-research-workspace.js", "apps/systems/aione/js/components/selection-assessment-workspace.js", "apps/systems/aione/js/pages/selection-pool.js", "apps/systems/aione/js/pages/selection-workspace.js"],
    "reuse": "REUSE",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  },
  "semanticIcons": {
    "id": "semantic-icons",
    "category": "basic",
    "responsibility": "语义图标映射及渲染",
    "source": "apps/systems/aione/js/config/semantic-icons.js",
    "contract": "renderSemanticIcons使用已有图标定义，不新增视觉Token",
    "dependencies": [],
    "usage": ["apps/systems/aione/js/components/object-presenter.js", "apps/systems/aione/js/components/page-header.js", "apps/systems/aione/js/pages/category-center-preview.js", "apps/systems/aione/js/pages/miwa-business-home-book.js"],
    "reuse": "REUSE",
    "implementationStatus": "SOURCE_PRESENT",
    "acceptance": "源码与引用可定位；沿用已有导出及调用Contract。本批仅验证登记兼容性，不声称重新完成浏览器业务验收。"
  }
});
export function getComponentDefinition(id){return Object.values(COMPONENT_REGISTRY).find((item)=>item.id===id)||null}
