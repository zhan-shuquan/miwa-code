# 商品发现增量操作 Review｜2026-12-23

状态：独立分支；等待经营者Preview验收；禁止合并/生产发布。
基线：e8f90e216312d393055b7dfda4f33dee3d27efa7。
CURRENT：docs/product/discovery/current-closeout-20261212.md（增量条款及原指南已同步）。

## 实际修改与复用
- 复用原App Shell、固定公共头部、Flow、Universal Workspace、对象卡片/列表/更多菜单：固定标题/标签/工具栏；滚动收起流程和目录，手动展开优先；独立派生流程筛选及紧凑搜索。
- 卡片和列表直接使用openWorkbookIntake。原collector新增可选discoveryId上下文，事务内重验认领人、精确1688商品ID及有效关联；错表整次拒绝，重复提交沿用原幂等。
- 归档/取消归档复用原discovery_records JSON及事件；无迁移，无第二套对象。只限原认领人。删除仍禁止下游关联，撤销/回收站恢复仅限原删除人。归档与回收站放工具栏更多，无新一级导航。
- 实时数据回读保留未保存同款输入、已展开对象菜单；相同快照不重复重绘。
- 原选择工作台五模块、ERP、编号、正式权限、Drive配置及ai000001未修改。PR273/P1继续暂停。

## 已执行检查
- Type Check：原tsconfig.runtime.json通过。
- ESLint：全部本轮修改JS/MJS通过。
- npm run check、check:selection-release通过；静态前端无独立bundle构建，使用实际App Shell模块加载及既有发布边界检查。
- governance 22项及治理入口通过。
- 原商品发现closeout：编号、并发认领、历史贡献、长商品ID、入池/重复、删除恢复通过。
- 原Shell、loading、导入导出及扩展安全回归通过。
- test-discovery-actions.mjs：既有本地隔离PostgreSQL临时Schema中测试错表零写入、认领人隔离、真实collector导入/回填、重复提交、归档恢复、已入池删除阻断通过。
- test-discovery-actions-browser.mjs：真实页面上传CSV→预检→导入→选品深链，1440及1180px单行工具栏、6列、折叠/手动展开、列表与86001范围通过。
- test-discovery-actions-collaboration.mjs：两个独立浏览器会话、真实PostgreSQL LISTEN/NOTIFY+SSE认领刷新、归档取消归档、回收站恢复、点击深链进入原五模块通过。
- 云端CI状态以当前PR最新checks为准，未以本地通过替代远端CI。

## 可操作Preview
在经营者当前Windows电脑运行，绑定127.0.0.1，不公开、不接生产：
- 86000合成测试身份：http://127.0.0.1:19430/__preview/as/86000
- 86001合成测试身份：http://127.0.0.1:19431/__preview/as/86001
- 服务进程关闭后需重新运行 node apps/systems/aione/backend/scripts/discovery-actions-preview.mjs；复用既有15432隔离PostgreSQL，禁止连接生产DB。
- 实际截图：preflight-output/discovery-actions/（本地证据，不包含正式记录）。

建议先检查：我的认领→业务流程「待提交资料」→导入商品资料；更多→归档/回收站；向下滚动及手动展开；另一身份查看实时认领。

## 尚未完成的真实验收及限制
- FX261222016及1688-global-selection-1797989771262未读写、未导入。隔离成功不等于此真实商品已完成。
- 当前Preview仅含合成业务数据，不能用于正式商品操作。真实商品Preview需要对应后端受控部署/数据边界方案；不得将本地合成身份接到正式数据库，也不得在未Review时偷发生产。
- Drive自动扫描继续暂停，个人文件夹映射和后台接收配置未更改；本轮未执行真实Drive上传。
- 「本次导入失败」来自当前页面真实失败会话，刷新后不保留，不声称持久后台扫描异常状态。
- 管理者不能越过他人的认领锁删除；无永久删除、跨系统级联或历史测试数据自动识别。
- 不承诺素材/图片齐全，仅沿用实际有权访问的既有图片。

## 最终定向回归补充
- 原Aside浏览器测试：1100/1280/1440/1920px展开收起、批量模式单行无溢出；关联选品读取拒绝时不显示入口，通过。
- 原实时浏览器测试：三隔离会话认领、取消、并发唯一、断线与连接轮换、会话撤销、未保存输入保护通过；本机实测62ms/230ms，不作为公网性能承诺。
- 新增选品入口复用原对象操作组件，等待原关联对象读取授权，禁止绕过原访问边界。
- 经营者确认先验收隔离Preview，Review后另行安排真实商品操作；本轮不部署生产。
