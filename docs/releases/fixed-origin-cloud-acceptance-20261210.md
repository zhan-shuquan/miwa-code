# 固定入口云端业务复验

2026-12-10，日本时间约 19:15–19:25。应用代码 70b455a6d560ebb2060cd80e78145ec41e64b737。本记录仅描述实际执行结果，不表示正式上线已获批准。

## 部署与来源

- 前端 READY 部署 dpl_GUYvWBjAMdBHefDfeEtU87YawBV5，固定分支入口 `https://miwa-aione-test-git-fix-selectio-dee4a1-info-64613987s-projects.vercel.app/preview/workspace-v11/index.html`。
- 正式认证 aione-backend-current-auth-stable-candidate，100%；沿用此前镜像和所有非来源运行参数，仅追加获准的固定精确来源，旧来源保留。
- 候选 API aione-acceptance-api-stable-origin-70b455，100%；镜像、独立数据库与密钥引用不变。
- 正式站、旧候选、固定候选的 21 项来源/CSRF/匿名会话检查通过。允许来源的无效票据返回 401，非法/缺失/null/其他 Vercel 来源及缺失请求标记返回 403，不创建 Cookie，响应禁止缓存。

## 原页面、数据库与报告

1. 经营者本人使用 86000 登录固定入口成功。原页面显示占树全；没有代输密码或复制会话。
2. 打开同一隔离记录 `selection:de20b865-7ba2-488b-879a-9237f6434bbc`，编号 zsq261210002，货号 zsq021。原始选品人与负责人均显示 86000。
3. 点击原“保存运营设置”，版本 18 → 19，提示保存成功且 ERP 建档状态保留。整页刷新仍为版本 19、原编号、原人员、原采购链接 `https://detail.1688.com/offer/855305580969.html`。
4. SKU 原页签显示两条记录和 zsq021_c01 / zsq021_c02。售价 1980 JPY、预计成本 497 JPY、预计利润 1483 JPY、利润率 74.90% 保留。页面明确标记历史参数待验证，这些数值不是正式商业费率批准。
5. 市场调研原页签显示先前保存的隔离关键词、目标客户和模拟竞品。点击“保存调研／样品资料”成功，选品和 ERP 状态不变。
6. 样品原页签显示已有七项测试结果及处理完成。原“预览报告”生成新报告，报告版本 19、生成者占树全、对应 SKU 标签 `1`，不再显示内部 draft 键。测试资料为隔离 fixture，不证明真实实物质量。
7. 独立数据库只读查询确认 record_version=19、owner_employee_id 与 selector_employee_id 均为 HR-EMP-00001，ERP origin 人员编号均为 86000，status=submitted，母商品 zsq021、两条 SKU、fileSync=succeeded。未新增 ERP 建档、未重编号。
8. 同一数据库与原页面均显示 Drive verified；方法 rclone-md5-manifest、41 个文件、清单 SHA256 `f1b7e1d30caf6db12df568bb443af8393a20a80e5f25e6141a8a312c3ccca598`，本次观察回执 `10a4a5be-9570-4da0-a27d-fe0008953334`。WPS 仍为 manual_required，不冒充已同步。
9. 正式域名已有 86000 会话整页刷新成功，原页面及人员正常显示。此项验证已有会话兼容，不冒充再次输入密码的新登录测试。
10. 固定入口原商品发现页面正常显示本人范围、23 个基础渠道、渠道入口、卡片/列表切换、批量操作、删除及操作指南/视频教程/积分收益入口。此次仅查看，不删除真实发现数据；具体变更操作的隔离回归见既有测试证据。

## 边界

候选应用实际回滚演练：100% 切换到 aione-acceptance-api-00007-8mh，工作负载身份 health=acceptance；随后 100% 恢复 aione-acceptance-api-stable-origin-70b455，health=acceptance。恢复后独立数据库再次只读核对：版本 19、人员、编号、双 SKU 和 Drive 回执均保持一致。只切换候选流量，不覆盖数据库。第一次 Cloud Shell 探针使用过期票据失败，已查明并改用候选虚拟机原有身份的短期票据重跑通过，不关闭 IAM。

运维限制：Monitoring 只读查询未找到名称含 AIONE / acceptance / candidate 的告警策略（无下一页）；这不是自动告警送达通过的证据。已有日志、重启恢复和备份恢复证据不能替代外部告警通知验收，后续须明确维护接收人及告警渠道。

本次没有重跑全部历史业务用例；与已有四入口、认领、确认、隔离 ERP 原生建档及数据库回归共同组成证据。没有生产 ERP 写入、main 合并或员工群发。视频完成度、86001 手机真人测试、商店审核不能从按钮存在推断通过。
