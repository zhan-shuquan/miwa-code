# 上线依赖安全修复

当前修复：ExcelJS 保持 4.4.0，限定其 unzipper 为 0.12.5。干净 `npm ci` 后 `npm audit --omit=dev --audit-level=high` 成功：critical=0、high=0，剩余5项 moderate 为 glob 及依赖链传播，不冒称所有告警清零。

两项 high 是同一 [unzipper 路径穿越漏洞](https://github.com/advisories/GHSA-2756-j7rr-9464)在 unzipper 和 ExcelJS 上的直接/传递报告。没有降级 ExcelJS、删除导入能力或屏蔽审计。

## 兼容根因与有限补丁

官方 0.12.4 和 0.12.5 均复现：Parse 在 writable finish 时主动发出 readable end/close，ExcelJS 的迭代器在后续工作簿条目解析前结束，最终 model.sheets 不存在。只移除这两个提前事件，保留中央目录完成后的 push(null) 和原错误机制。

`scripts/patch-unzipper-stream.mjs` 在安装时校验精确版本与原始 parser SHA256，未知版本/文件内容直接失败；可重复执行。补丁不修改 Extract、Open/directory 或路径验证逻辑。Docker 在 npm ci 前复制补丁脚本，CI 执行安装后的兼容与安全回归。后续上游修复应移除此有限兼容补丁，不长期维护第二套解压库。

## 已执行的干净安装回归

- XLSX 缓冲写入/读取、条件格式 UUID、流式读取。
- 两工作表各600行，整包单块及97字节分块，最后一行与工作表名完整。
- 恶意 ZIP 的同前缀兄弟目录穿越及反斜线穿越，Extract 与 Open.extract 均未写出目标目录；合法文件正常提取，畸形输入拒绝。
- 原始1688列名、超链接、嵌入图、价格区间、平台ID及跨平台保护通过。
- 现有原页面与独立PostgreSQL：86001保存刷新归属正确；86000不能伪造身份读取他人的私有记录；会话撤销立即拒绝。此项是隔离正式接口形态测试，不是员工真人测试。
- 122个发布文件语法/Lint与现有两个运行边界模块Type Check通过。

旧辅助回归脚本曾引用不在当前分支的 discovery-transfer / pc-browser 测试；本轮不据此声称当前分支13组业务测试全过，也不恢复已不属于当前定义的功能。现有插件测试与当前插件实现存在差异，按经营者要求独立跟进，不以旧测试副本代替当前源码。最终业务回归只报告实际运行的当前分支用例；GitHub的13条工作流与“13组业务测试”不是同一计数。

## 残余范围

[glob moderate 公告](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g)涉及绝对ignore模式与带花括号目录。应用当前XLSX入口不调用glob文件发现；保留传递告警及后续兼容升级任务，不用跨主版本强制覆盖破坏归档API。候选云端镜像及原页面回归须在部署后单独记录，以上不能代替线上结果。
