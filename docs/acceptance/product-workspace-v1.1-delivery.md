> 后续导航修订已生效：本文保留首次交付/核查历史证据；当前五项导航见 `product-workspace-navigation-20261207.md`，原六项Preview结构已被替代。

# 商品上架闭环统一工作台 V1.1 设计交付

2026-12-07，Asia/Tokyo。阶段：Phase 0代码核查、正式产品文档与技术设计、可交互设计Preview。整体设计待经营者确认；尚未进入正式业务开发/真实验收。

## 访问与操作

本机地址：<http://127.0.0.1:8901/>，只适用于运行Preview的这台Windows电脑。未发布为公网站点，未绑定生产数据库。

建议顺序：商品发现 → 批量添加 → 粘贴链接或上传表格/图片 → 识别并修正 → 导入演示发现列表 → 认领 → 打开工作台 → 找同款 → 添加并确认候选采购来源 → 加入演示选品池 → 切换四阶段。

同一个浏览器标签页保留演示草稿。导入人使用演示身份，发现人默认未知，需明确选择。所有“演示入池/保存/记录”都不是正式业务写入。选择图片只读取员工主动选择的文件，不扫描本机目录。所有真实扫描、ERP自动做图、ERP建档/提交、店铺发布均未连接且不可执行。

## 已覆盖的设计范围

六个Sidebar入口；发现四Tab；32个渠道/发现方法及分类；23个线上品牌图标（含TikTok Shop）；三入口共享草稿；分享识别、单列/标准xlsx、CSV UTF-8/CP932、字段映射、导入预览、人工修正、图片归组及关联；发现列表搜索/筛选/卡片列表/批量操作；候选采购来源编辑、确认、演示入池；统一商品身份、四阶段与全部二级导航；商品信息布局；手动/自动/成品三Tab；上架预留结构；阶段上下文与未连接状态。

TikTok Shop保留应用内渠道，不把卖家后台伪称消费者发现入口。依据官方说明：<https://newsroom.tiktok.com/tiktok-shop-launch-japan?lang=ja-JP>。品牌图标下载与响应记录见 `apps/systems/aione/preview/workspace-v11/logos/verification.json`。Kalodata官网本次403，Logo来自公开品牌CDN；Temu官网响应没有可解析icon，Logo来自公开CDN元数据。没有绕过登录/验证码。HTTP 200与图片解码成功不等于渠道持续可用，应在正式启用时复核。

## 实际复用清单

| 本轮实际调用/引用 | 用途 |
|---|---|
| systemConfig.components + loadComponents | 原有Header、Sidebar、Footer及手机外壳模板 |
| initPrimaryNavigation + sidebar registry | 原Sidebar渲染，仅Preview开关扩展六项导航 |
| createUniversalWorkspace | 搜索、筛选、卡片/列表、分页 |
| businessWorkspaceHeader | 同一商品身份区 |
| sw-workspace-tabs与Design Token | 既有Tabs语义及平台颜色/边框/圆角 |
| arrangeProductInfo | 移动已有展示字段形成布局提案 |
| bindFileIntake | 上传、拖拽、剪贴板入口 |
| parseShareText / sourceIdentity | 现有分享解析及规范化规则 |
| ExcelJS既有依赖 | Preview表格适配（V1.1字段映射为演示扩展，尚未接入正式导入服务） |
| PR #232 artwork-images.js | 图片读取/大图，增补背景关闭；没有合并#232后端 |

**未宣称复用已完成**：正式createOpportunity事务、真实权限、ERP Connector、正式扫描/确认、完整SKU/利润/市场/样品组件迁移。目前对应入口显示待接入；商品信息是布局提案而非完整ERP表单。Phase 1须迁入成熟模块并回归，不以本Preview替代这些实现。

main实际全局aside-host被历史CSS隐藏；现有选品使用工作台内上下文分栏。本Preview沿用Main内分栏表达Aside职责，没有强行重设计全局Shell。该差异已加入正式技术设计核查。

## 本次实际测试结果

| 检查 | 结果与边界 |
|---|---|
| check-workspace-preview.mjs | 通过：混合分享、原URL保留、精确域名边界、口令/短链接、非自动采购确认、单图来源、单列xlsx、CSV路径提示、CP932、模板；生产API拒绝、后端文件隔离、跨站POST拒绝 |
| check-workspace-preview-browser.mjs | 通过：6入口/32渠道、导入→认领→候选确认→演示入池、采购继承、跨阶段草稿保持、发布禁用、390px手机无横向溢出、无页面异常和业务API请求 |
| check-workspace-preview-images.mjs | 通过：粘贴+图片共享草稿、单商品多来源归组、图片本身不关闭、Esc/×/背景关闭、确定商品重复排除、发现人与导入人分别记录 |
| 既有test-selection-pool-v2-import.mjs | 通过：原始1688表格列名、超链接、嵌入图、价格区间及跨平台保护 |
| 既有test-selection-workflow.mjs | 通过：阶段事实、工作证据幂等键、人工/系统操作者区别 |
| 既有test-selection-specifications.mjs | 通过：原有及统一规格确认规则 |
| 既有test-selection-owner-policy.mjs | 通过：6项负责人权限策略检查 |
| 语法、git diff --check | 通过；不等同完整生产镜像或真实业务验收 |

测试使用明确标记的合成输入，不计业务成果。真实26项验收仍按`product-workspace-v1.1-tests.md`待验证；本轮没有真实生产数据操作。

## 重要剩余事项

1. 经营者确认整体产品设计后，才进入Phase 1正式迁移；当前成熟业务二级页只保留入口与边界说明。
2. 发现对象及候选关联、生产导入幂等、数据库迁移/回滚、真实员工对象权限尚需Phase 2实现。
3. #232需与最新main按有效能力整合并重新检查，不能把旧head CI通过当整合后通过；正式新图保存目录、采购/样品附件联合权限两项验收仍未完成。
4. 本次未实测ERP实时心跳、正式本地目录权限、付费美工或真实上架能力。正式目录扫描和员工交付必须用授权环境及真实样本验收。
5. 未合并PR和原checkout未提交修改保留；未merge main、未改生产数据/权限、未付费生图、未发布商品。

## 重启与复验

在仓库根目录，先安装既有backend依赖，再运行：

```powershell
node apps/systems/aione/backend/scripts/product-workspace-preview.mjs
node apps/systems/aione/backend/scripts/check-workspace-preview.mjs
node apps/systems/aione/backend/scripts/check-workspace-preview-browser.mjs
node apps/systems/aione/backend/scripts/check-workspace-preview-images.mjs
```

浏览器检查默认使用本机Chrome；证据目录用`AIONE_PREVIEW_EVIDENCE`指定。Preview绑定127.0.0.1；禁止NODE_ENV=production。停止Preview只需结束该专用Node进程。
