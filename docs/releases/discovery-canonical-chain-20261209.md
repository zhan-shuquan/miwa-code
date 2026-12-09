# 商品发现原业务链路修复 · 验收记录

状态：手机既有真实提交 → 正式统一保存对象 → 86000原商品发现页面查询闭环通过。原业务写操作在隔离合成记录上通过；未将真实商品伪标完成。

## 范围与根因

以 `docs/product-freeze/product-discovery-closeout-current-20261209.md` 为当前产品事实。
手机已通过原 `createIntakeStore.intake` 写入正式 `discovery_records`，保存服务与已确认工作区服务SHA256相同。断点在部署与查询连接：原工作区使用隔离数据库的 `/__intake`，正式网关只有设备提交接口，缺原页面列表、详情及处理命令适配。独立回执页只查询 `discovery_submissions`，未提供原业务闭环，已废止。

候选 `e5593c63f9ffb40b2eda9a45df7b9a039a5986f3` 在既有release分支；main未合并。

## 实现边界

- 手机及PC扩展：`POST /api/v1/discovery/sources` → 统一设备身份 → 原 `store.intake`。
- 原页面手动添加：`POST /api/v1/discovery/workspace/sources` → 统一员工会话 → 同一 `store.intake`。
- 原页面列表、详情、删除/撤销、完成：同一 `store.list/detail/command`，同一数据库与权限规则。
- 原 `discovery-workspace.js`、`preview.css` 与已确认工作树逐字节一致；只修改环境连接、登录身份和错误处理。
- 不新增业务对象/表、不迁移/复制旧隔离数据、不改生产ERP、不改手机包。
- 旧回执页面、CSS、JS、独立查询服务及对应接口删除；旧URL跳转原页面。
- 原PC扩展仅商品发现及设备授权切到正式网关，其他采购操作保留原确认流程和环境。

## 已完成工程验证

独立schema + PostgreSQL +真实HTTP +无头Chrome：

- 手机、PC、手动同链接同记录；发现人来自认证身份；去重、重试有效。
- 原页面默认本人、全部/待处理/已完成、卡片/列表及冻结字段。
- 页面手动添加、本人删除及撤销、完成、完成后拒删和拒绝重复完成。
- 发现人/原发现时间在完成后保持不变；其他人不能删除；匿名、设备读权限、CSRF及身份注入拒绝。
- 当前发现接口不开放ERP入池或其他业务命令。
- 扩展仅接受自身弹窗消息、正式来源、令牌本地保存、撤销失效；一键发送不另开确认页面。
- Vercel候选READY，原页面200，旧回执URL跳转原页面。

## 真实数据保护基线

正式Cloud SQL只读任务 `aione-discovery-chain-audit-hfwcx`：

- 记录 `discovery_8577f114-cf5f-448f-8e51-11bd91e972a6`
- 发现人 `86000` / 占树全；时间 `2026-12-09T09:58:02.149Z`（日本18:58:02）
- 渠道 `rakuten`；链接 `https://item.rakuten.co.jp/cubsoft/y-phq/?scid=wi_ich_iphoneapp_item_share`
- 状态pending；记录总数1；完整记录指纹 `9755ba44a9e3774c3e079594dc8e6d16`

原隔离环境只读：23条发现，指纹 `64e873c4322260f7d5fd8a2ba6de6eef`。
受保护选品 `qmt261208001` 指纹 `64da8296bbcd7e88f5be442fcfaaca1b`；`qmt261208002` 指纹 `33323fb5130179925430ff3eb6e01479`。
本次没有对该隔离环境写入。所有操作验收使用单独合成测试记录，未将真实商品误标为已加入1688选品库。

## 正式验收结果

- 使用浏览器现有真实员工登录会话，`/api/v1/discovery/workspace/me` 返回 `personId=86000,name=占树全,role=manager,canonical=true`。没有重置密码或伪造员工身份。
- 原页面卡片/列表均显示本人提交1条，待处理1条、已完成0条；发现人占树全，时间12/09 18:58。原渠道字典显示“楽天ランキング”，底层channelId为rakuten。
- 实际点击原商品链接，打开Cubsoft乐天y-phq平衡球商品，URL包含手机分享参数，与正式保存记录一致。
- 原页面“已完成”筛选显示空状态，返回本人商品可见。未点击真实商品的完成或删除按钮。新增、删除/撤销、完成及权限限制已在同代码、同原服务、独立PostgreSQL合成记录上实际浏览器验收。
- 刷新验收发现旧`base href=/`会使原工作区history归一化到根首页，刷新误进旧选品页。修正资源绝对地址和入口路径，新增刷新回归。正式浏览器重新从旧入口跳转，再刷新后仍在原商品发现页面，记录持续可见。
- 独立回执页面及独立查询实现已移除；旧`/product-discovery.html`只做307跳转。
- 正式数据复核执行 `aione-discovery-chain-audit-nct7x` 成功退出0：记录数仍为1，指纹仍为`9755ba44a9e3774c3e079594dc8e6d16`，与发布前一致。

## 发布证据及边界

- 后端修订：`aione-backend-current-canonical-e5593c`，正式流量100%。镜像`sha256:0408c675fe8442e8ad8bbb68a75b15bb465210306957043eaf567d94fa494d22`，Cloud Build `e787ab8f-268c-4db0-942d-bcc07b063793`。
- 前端代码：`2f2e4a62ea2ebfd39da21564263d703b48b2c061`；Vercel正式部署`dpl_FXognavqyh487b8iZ1zNVFTNXHXM` READY，域名aione.miwa-happyhouse.com。
- 入口：`https://aione.miwa-happyhouse.com/preview/workspace-v11/index.html#/product-home?view=discovery`。保留原已确认页面路径，不新建页面设计。
- 手机包未改；未要求经营者重新发送或配置。此次使用已存在的真实手机提交进行正式验收。
- 手机、PC设备、手动添加的同对象/去重/同保存服务通过真实HTTP+PostgreSQL测试。PC扩展代码协议测试通过，但未声称本轮更新或重新操作了员工已安装的扩展。
- 未修改生产ERP，未迁移/删除业务数据，未合并main。最终只读观察origin/main为`74e01a6305374cba6406a06d137f58ba7c86846a`；本次提交均在release分支。
- 原业务渲染文件与样式保持原确认版本；修复仅限认证、查询/命令接入、入口与资源路径。

本地证据：`device-auth-work/evidence/production-86000-original-refreshed.png`、`production-86000-session.json`、`production-protected-after.png`。
