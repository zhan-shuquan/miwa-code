# iPhone 操作按钮采集｜验证候选
日期：2026-12-09 JST。状态：验证中，非 CURRENT 替换。
基线：PR #240 head fa2da599b95c97cf72bf77d61d6fc60bc4d4c25b；不合并 main，不部署。

## 已核验
- 旧 iCloud 分享入口已失效（Not Found）；正式域名 /install/ 已显示安装服务已连接，提供签名的 AIONE-device-auth 和 AIONE-send-discovery。
- 正式商品发现入口 POST /api/v1/discovery/sources，设备 Bearer 由本人授权产生；请求字段仅 text、requestId。服务端返回 ok、saved、results（saved、duplicate、id 等）或 error。事务幂等、来源去重和本人身份校验已存在。不新增 API、权限、存储。
- 现有 .shortcut 为 Apple 签名 AEA1 容器，当前 Linux 环境无 Apple Shortcuts 编辑/签名能力；不得伪造、覆盖或宣称已发布新版。
- Apple 原生支持无输入时 Get Clipboard 以及将快捷指令绑定操作按钮：
  https://support.apple.com/en-euro/guide/shortcuts/apd8195f96d6/ios
  https://support.apple.com/guide/shortcuts/run-shortcuts-with-the-action-button-apdfea15680b/ios

## 设备内最小升级
编辑已有 AIONE-send-discovery（或用户改名的发送至商品发现），保留原生分享菜单、原有授权文件、现有请求与反馈动作。顶部输入动作的无输入行为选择获取剪贴板。分享有输入时不得读剪贴板。输入设为 URL、文本及现有已验证的网页类型。
在任何网络请求之前，对快捷指令输入执行 Get URLs from Input；若 URL 列表为空，通知「请先复制商品链接」并停止；仅接受 HTTP/HTTPS，若提取多个链接须避免静默选择非商品链接，可停止提示仅复制一个商品链接。不得上传其他剪贴板文字、密码或图片；将提取出的 URL 传入原有 text，不发送原始剪贴板。保留现有请求编号生成和认证，成功以服务端 ok=true、saved>=1 为准；duplicate=true 提示「已收录」，其它错误提示「采集失败」或原安全错误。不要在授权失败后默认为成功。
保持接口现有语义（服务端仍支持分享口令），不修改全局文本解析行为。
设备设置 → 操作按钮 → 快捷指令 → 选择原指令。无操作按钮设备保留分享入口。

## 签名发布门禁
在受控 Apple 设备编辑现有正式包，核对首动作、变量绑定、分支、授权与反馈；导出无个人凭证的通用签名文件。核对授权文件夹安装问题、指令名与原授权指令调用一致。通过真机验收后才能替换 /install/AIONE-send-discovery.shortcut；保留上一个签名包回退。不得发布含个人授权令牌的 iCloud 链接。

## 验收（未执行）
1. 抖音复制带文案的短链接，长按操作按钮；通知并在本人商品发现看到对应链接。
2. Instagram/Safari/楽天直接分享，确保分享输入优先且剪贴板未被读取。
3. 同一链接重复提交只存在一个商品发现对象；短链接与不同跳转 URL 不承诺跨 URL 去重。
4. 空剪贴板/无 URL/图片/内部或不安全 URL：不得创建商品发现；错误不能冒充成功。
5. 授权撤销、失效与断网：明确失败，无其他身份回退；恢复后重试去重。
6. 真机确认首次剪贴板权限及长按触发时延，记录 10 次成功率及耗时；目标不额外打开 AIONE，仅作验证目标。
7. 原授权链、员工身份、正式安装页面不受影响；由经营者验收后再发布。
