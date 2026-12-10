# 独立验收告警实际送达

2026-12-10，经营者批准仅候选告警及一次送达测试。已完成创建和真实邮件核验；不是员工安装邮件，不涉及生产ERP或新增IAM。

- 唯一收件人：info@miwa-happyhouse.com。
- 渠道：projects/miwa-aione/notificationChannels/14116716064474674971，email，enabled=true。
- 策略：projects/miwa-aione/alertPolicies/7617162698583767292，enabled=true。匹配候选API、指定验收备份作业错误和明确标识的测试日志；30分钟最多一次通知，1小时无新数据自动关闭。
- 策略创建时间19:51:31 JST；首次测试日志19:52:11进入Logging且匹配过滤器，但未生成告警事件，邮箱及通知失败日志均未找到相应投递。没有将这次记为成功。
- 策略生效后，对同一probeId `b7a66e2f-5f94-4c62-b775-b22b8ba3ae9a` 做一次技术重试（attempt=2），未扩大收件人或缩短限频。20:01:50 JST触发事件 `0.og1m0l97vmy0`，20:01:51邮箱收件确认。
- 已通过Gmail读取实际邮件，发件人为alerting-noreply@google.com，To为唯一批准地址，正文的policy ID与本策略一致，环境标签acceptance。仅含测试及运维说明，无商品、人员业务记录或凭证。

送达结论：通过。首次未触发的证据与重试结果均保留，不把日志写入等同于邮件送达。没有再次触发其他测试。正式服务监控仍需随正式上线资源清单另批；本策略不代表生产告警或候选VM所有故障都已覆盖。

配置模板见 `infra/gcp/acceptance/alert-policy.json`，notificationChannels留空以避免在其他环境误绑定；部署时须明确绑定已批准渠道，不直接应用空渠道模板。

排查参考：[日志告警排查](https://docs.cloud.google.com/logging/docs/alerting/troubleshooting)、[通知投递排查](https://docs.cloud.google.com/monitoring/alerts/troubleshoot-missing-notifications)。
