# 商品发现工作驱动型页面 V1.0｜Preview Review

基线：main `f5af19af6184db7406f887d570daa0eee18c9fa5`。分支：`feat/discovery-action-workspace`。本批不合并、不部署正式环境。

PR：[265](https://github.com/zhan-shuquan/miwa-code/pull/265)。[卡片截图](evidence/discovery-action-workspace/cards.png)、[列表截图](evidence/discovery-action-workspace/list.png)、[浏览器结果](evidence/discovery-action-workspace/result.json)。本机隔离Preview：`http://127.0.0.1:19364/preview-as?member=86000`，86001将参数换为86001；两者为合成会话，无需密码，只供当前电脑体验。

## 实现

- 更新现有商品发现CURRENT和平台业务列表标准，无第二份产品CURRENT。
- 复用Flow呈现六步员工/系统路线；四工作标签和真实授权集合计数；移除重复人员筛选及待处理数量条。
- Universal Workspace可选adaptive模式，通过ResizeObserver读取工具栏实宽，保留同一控件及事件，展开/收起Aside后单行变化。其他调用者维持原模式。
- 卡片与列表继续共用对象和操作渲染、已有SSE及批量资格；下一步说明可换行。单条删除增加确认，取消确认不发请求。
- `/discovery/workspace/me`只返回已认证员工本人的目录，无personId请求参数。链接与接收共用Folder ID绑定；增加经营者提供且已验证分享的86001目录。未配置或外部身份返回null，不打开他人目录；不改任何Google共享权限。
- 商品表导入对话框复用现有选品池`/pool/preflight`、`/pool/collect`，运行模式通过既有selection-runtime确定；不复制解析、认领、保存或关联服务。原商品链接导入在更多中保留。

## 验收证据和边界

`backend/scripts/test-discovery-aside-ui.mjs`从原App Shell导航加载，HTTP/SSE仅本机合成数据，外部网络拦截；86000/86001只是合成会话编号，不使用实际员工凭证。

已验：六步路线、双身份本人范围和正确目录、未知/外部身份无目录、四标签及数量、完成后数量更新、无本人认领时初次默认待认领、无重复人员筛选、认领/取消/他人锁定、未保存链接在其他人更新后保留、批量资格、单条删除取消不写入、卡片/列表一致、原手动添加、原渠道链接图标、Aside300px和独立滚动、个人偏好、路由退出释放。

在1920/1440/1280/1100px逐一展开/收起Aside：工具栏保持单行、无横向溢出。导入UI通过运行模式请求现有隔离接口并显示结果；该项为合成传输测试，不冒称重新完成真实Drive或数据库入库验收。

必要检查：128文件语法/ESLint、已有两个runtime模块Type Check、22项标准治理测试、原正式Shell/商品发现加载测试、CSV链接导入安全与导出测试。原CI保留，新增相关展示和目录Contract的Lint；ReadableStream补为标准Web全局声明，未关闭no-undef规则。

## 资料接收复用核对

手动`selection-pool`路由与Drive receiver均调用`createSelectionCollector`；解析、商品ID识别、资料校验、重复判断、保存和`recordDiscoveryIntake`回填服务保留。区别是手动使用当前登录人员，Drive使用固定目录/既有分组识别提交人；Drive另有文件收据和每10分钟扫描。这些差异符合两种提交方式，不重写服务。

## 未扩展及需要Review注意

1. 当前发现对象未提供逐条上传回执/处理中/异常遥测。因此有1688链接时提示“待提交资料／等待接收”，并说明已上传者等待；不虚构正在处理或新增数据库状态。导入异常显示现有逐行结果。
2. “已完成”按认领人归属显示其入池完成工作；发现人、同款人员及导入人员贡献记录不改。不是新的绩效汇总。
3. 86001链接按经营者已验证地址绑定，本批未再次上传真实文件、变更共享权限或部署接收服务。正式生效仍需本PR Review后按前后端匹配流程发布。
4. 视频保留待录制状态；手机专项、AI、ERP、权限和收费资源不在本批范围。

交付Preview只用于本批页面体验。等待经营者实际体验和Review，不自动合并或正式发布。
