# 平台业务列表标准 · CURRENT

沿用经营者确认的业务顺序：谁、在哪里、什么时候、做了什么、谁参与、完成时间、结果。按对象配置，不机械增加空字段，不复制状态/操作/结果三套表达。

商品发现字段：发现人｜发现渠道｜发现时间｜找同款｜加选品库｜完成时间｜结果。结果列原位由有效动作变为完成标记。人员及贡献时间分别保留，链接以渠道名称及图标展示。

列表与卡片共用同一对象、权限、筛选和保存服务。使用 universal-workspace、object-presenter、workspace-batch-selection 配置；列宽、密度和选择列占位稳定，结果列在右侧。完成项不可批量重复完成。批量删除需确认数量；单条/批量采用同一服务端权限及逻辑删除、短暂撤销。

搜索、工作范围、渠道筛选作用于同一授权集合；商品发现以登录身份计算我的认领、待认领、权限范围内已完成及全部，不提供重复员工或认领状态筛选，默认我的认领，不自动跳转。其他页面沿用其已确认筛选。切换视图不得改变归属、状态或贡献。空、加载、错误状态明确，不使用演示数据代替服务失败。辅助入口为操作指南、视频教程、积分与收益；未录制/未发布内容必须如实标注。

## Desktop工作驱动型工具栏（2026-12-17）
Universal Workspace的adaptive为可选模式，本批仅商品发现启用。顺序：搜索约20%（最小120px、最大260px）｜筛选｜排序｜导入｜导出｜卡片及列数｜列表｜批量｜更多。根据容器宽度压缩文字、收纳低频操作、恢复原位；不得按浏览器宽度假设Main宽度。保持单行、图标Tooltip、键盘操作、个人偏好。更多只显示省略图标，收纳重置等低频操作，同一导入控件仅移动、不复制。批量操作使用既有选择服务，在工具栏原位切换为全选、已选数量、允许动作及退出；不浮动遮挡对象。全选只针对当前显示且有权操作的对象，空选择禁用动作。卡片长行动说明通过字段wrap换行，adaptiveFields按卡片实际内容宽度切换一/双列，非该配置字段行为不变。

公共Flow的route模式配置步骤、辅助说明与责任分组，使用圆形序号、连接箭头、分组责任和最终绿色结果节点；仅呈现标准业务路线，不生成单对象处理状态或调用业务服务。现有调用者默认行为不变。

Related Object：先由已有受权接口按确切对象ID读取并核对关联编号，再由Object Presenter引用已有图片和业务链接；缺图、无权、失效或关联不明不展示图片。不得按名称/相似图猜测，不复制存储，不以页面可见代替后端授权。独占对象的认领/取消/他人锁定继续共用Object Action Controls和原服务，不新增认领引擎。

共享组件变更须回归商品发现卡片/列表、批量与选品相关模块。不得为了单页美工另建组件或修改已确认字段。

## 响应式业务工具栏使用规范（2026-12-23）
在现有 `mountAdaptiveWorkspaceToolbar` 中以 `responsiveToolbar:true` 可选启用实际测量模式，本批仅商品发现使用；其他调用者默认行为不变，不另建Toolbar或业务处理器。

- 搜索占实际内容宽度20%，限制120–260px；更多固定最右，归档/回收站/重置默认在其中。
- `toolbarActions` 以操作key配置 `order`（越小越靠前）、`priority`（越大越优先保留）、`permitted` 与 `enabled`（布尔或无副作用函数）、`placement:'auto'|'menu'`。内置key：filter/sort/import/export/card/list/batch/reset；业务moreActions沿用原key和onClick。
- 默认优先级：filter100、import90、card80、list70、batch60、sort30、export20；默认显示顺序不等同优先级。页面可按实际业务覆写，不能借展示配置扩大服务端权限。
- 调用示例：`{toolbarMode:'adaptive',responsiveToolbar:true,toolbarActions:{import:{permitted:canImport},export:{priority:20},archives:{placement:'menu'}}}`。权限变化后调用返回的 `workspace.adaptive.refresh()`；运行中配置变更使用 `setAction(key,changes)`。未授权操作不展示并阻止激活，禁用状态保留原业务控件的禁用条件；后台仍是授权权威。
- Flexbox固定单行，ResizeObserver测量容器内容宽度和原操作的实际宽度；不足时先图标化，再按低优先级移入原更多菜单；变宽后恢复原序。移动同一DOM节点及原事件，不克隆控件、不复制Action Handler、不重绘卡片。
- 以requestAnimationFrame合并布局更新，观察内容/启用状态及字体加载；自身布局过程暂停MutationObserver，稳定后不循环重排。销毁页面时断开观察器和事件。
- 原批量选择模式、资格和业务动作继续由workspace-batch-selection管理；本轮不改变批量业务规则。保持个人视图偏好、键盘焦点、Escape与外部关闭菜单。
- 必须验收真实Main宽度变化（Aside/窗口）、内容变长、顺序/优先级/权限/禁用切换、原节点/单次handler、恢复、稳定性及业务回归。验收代码：`backend/scripts/verify-responsive-toolbar.mjs`，由原最终商品发现浏览器测试及CI调用。
