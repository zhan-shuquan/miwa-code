> 后续导航修订已生效：本文保留首次交付/核查历史证据；当前五项导航见 `product-workspace-navigation-20261207.md`，原六项Preview结构已被替代。

# 商品上架闭环统一工作台 Phase 0 核查

核查日期：2026-12-07（Asia/Tokyo）。产品依据：Product Freeze V1.1。以下区分代码证据、历史验收记录与本次运行验证，历史记录不替代本次真实验收。

## 基线与开发现场

- GitHub main：`74e01a6305374cba6406a06d137f58ba7c86846a`，PR #239 合并提交。受保护，要求 CURRENT、backend、controlled-db 检查。
- 原本地 checkout：`feat/sample-report-v1-20261130` / `2444f9d`。两个认证文件未提交，另有5个未跟踪脚本；全部保留。
- 本任务独立工作树从上述 main SHA 创建，分支 `feat/product-workspace-v11-preview`。不从旧样品分支推定 main 实现。
- 已注册的其他工作树：图片制作平台、认证回归、统一平台之家；不覆盖其修改。

## 十三项现状核查

| 范围 | main / 分支中的实际证据 | 复用与缺口 |
|---|---|---|
| Sidebar及路由 | `js/config/sidebar-registry.js` 在选品模式提供选品池、选品录入、选品一览；统一 route/home registry 已有商品之家 | 复用 Shell/Sidebar renderer；配置扩展六入口，保留旧深链兼容 |
| 选品池母版 | `js/pages/selection-pool.js` 已有范围Tabs、卡片/列表、搜索、筛选、批量、分页；`universal-workspace.js` 提供平台列表能力 | 抽出收集与列表职责；发现与池之间不能复制正式商品 |
| 批量、表格、图片 | `selection-intake-contract.js` 有分享解析、URL规范化、ExcelJS xlsx/csv、字段映射与嵌入图；`file-intake.js` 支持拖拽/粘贴；上传服务及策略已存在 | 扩展V1.1字段、CP932、三入口共享草稿；图片路径失败必须可见 |
| 渠道字典 | `setup-erp-selection-channels.py` 定义ERP `MIWA Selection Channel`，Connector快照消费；现为20渠道、字符图标，official_url必填 | 复用ERP稳定代码；补天猫/数据平台/线下方法、真实Logo、无URL分类。不能用新前端常量取代正式主表 |
| 协作权限 | `selection-owner-policy.js`、`selection-pool.js`路由、`selection-pool-service.js`：负责人、认领/分配、权限、版本控制 | 发现域复用权限检查模式，普通员工全部发现范围须服务端过滤；Preview角色切换不算真实权限验收 |
| 商品/SKU/利润/市场/样品 | `selection-workspace.js`；共享specifications、profit、market-research、sample-testing组件及对应服务/测试 | 成熟功能保留；头部、阶段导航和媒体位置作组合层调整，不重写计算 |
| 商品图片及预览 | main有多处dialog实现，市场附件关闭文字按钮仍在；商品图已有上传、辅助图、锁定能力 | 存在重复预览。复用#232 `artwork-images.js`收口交互，补外部点击关闭 |
| 图片制作#232 | Draft / open / 未合并；head `067bf59de8ccd9341d53f85c47a306d53df9591c`；当前GitHub mergeable=false；40文件 | 有效后端、来源适配、模板引用、扫描、版本确认可复用；不能整支覆盖较新main或照搬旧独立布局 |
| ERP Connector与采集 | `local-erp-selection-connector.mjs`、`selection-erp-commands.js`、`selection-recognition.js`、1688集成已有 | 复用受限命令/回执。当前真实心跳、运行版本和采集授权未实时验证，不宣称在线 |
| 自动美工及上架 | main已有design服务、rakuten-canonical-publish-service、rakuten-first-live-publish；#232契约明确自动执行未接入、publicationAuthorization=false | 这些不等于本次ERP自动美工或多店铺Listing已接通。后续统一Adapter调查ERP实际API；本轮执行禁用 |
| 正式本地目录及扫描 | main有selection-product-files及ERP目录脚本；#232有erp-artwork-read.py、0207缓存、0208制作状态、hash/代次核验 | 保留原命名、稳定SKU关联和历史目录边界；实际目录可达、新图交付仍待授权样本验收 |
| 工作记录与审计 | `selection-workflow.js` 写work_evidence，以对象/动作/occurrence幂等；任务关联work_items；认领/转交按版本记历史 | 发现人/导入人/实际操作者须独立；历史图片不能变为新贡献。现createOpportunity actor兼任创建人，需兼容扩展 |
| 未合并PR与Preview | GitHub查询有18个open PR；#232记录127.0.0.1:8893历史Preview、Vercel状态成功 | 地址存在于历史说明不等于当前可用；本轮单独启动隔离Preview。其他PR不关闭、不删除、不自动合并 |

路径表中省略共同前缀 `apps/systems/aione/`；后端服务位于 `backend/src/`。

## PR #232 独立核对

GitHub当前head的14个check runs结论均success（含Vercel Preview Comments），Vercel commit status亦success。本次只确认远端结果，没有把检查重新运行。PR仍基于较旧基线，不能拿旧head CI证明与当前main整合后通过。

其最终报告明确未完成：①员工新图保存正式目录完整闭环；②正式选品采购/样品附件与当前员工权限联合验收。本轮继续保留这两项缺口。模板、扫描、确认的代码存在，不代表这两项已通过。

## 重构、缺失与重复治理

1. 收集入口目前直接创建product_opportunities并发选品号。V1.1需要前置发现身份；Technical Design采取独立发现对象、单次事务关联现有选品创建服务，正式商品仍由ERP权威管理。
2. sourceIdentity对1688标记purchase，createOpportunity直接填sourceUrl。新发现记录必须保留来源属性，但不能自动视为已确认采购；使用单独采购确认事实。
3. 现候选图片hash可参与去重，不能以相似图片推断同商品；SNS页面可能包含多商品，须人工决策，不能合并一切同链接。
4. 现rawShare字段与导入note混用，原始URL未稳定独立保存；扩展显式字段，历史值保留，不猜缺失来源。
5. 多处图片dialog、旧产品中心和新选品工作台并存；本轮只建立整合设计与Preview，正式去重分阶段做，禁用回流旧对象模型。
6. 旧CURRENT文档仍写旧运行边界/直接main发布，和V1.1治理存在冲突；本分支添加明确替代索引，生产事实需发布负责人核对，不能凭文档改生产。

## 未合并PR清单

232、209、207、206、145、143、136、125、124、121、103、44、16、15、12、5、4、2。与本轮关系最密切：232图片制作；209/206商品字段与成本；145图片上传；136/125/124/121旧产品中心与选品治理。全部保留，后续按有效差异选择复用。

## main与生产影响

本轮无DDL执行、ERP命令、员工授权修改或生产部署。Preview仅在本机隔离进程演示交互，用户输入保存在该浏览器会话；正式采集、入池、图片确认、发布都不能用演示结果冒充生产成功。未来风险集中在身份迁移、采购确认、员工范围过滤、图片确认版本、目录权限与贡献幂等；在业务启用前必须以隔离数据库和授权真实样本验证。

## 暂不实施

AI自动找同款、新自动美工引擎、完整自动上架、真实发布、积分/工资/奖励结算、其他之家新增功能。真实ERP状态和本地文件写入验收待后续授权环境开展。
