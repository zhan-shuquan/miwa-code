# 公司Chrome扩展发布准备

状态：2026-12-09候选；未注册、未付款、未提交审核、未发布。经营者确认后才执行发布。Chrome与Microsoft Edge使用同一份Manifest V3源代码及构建包。

## 公司账号注册（只需公司负责人办理一次）

1. 选择由公司长期控制的Google账号作为发布者；优先专用发布账号，不使用员工个人账号。启用两步验证，恢复方式由公司保管。开发者账号邮箱建立后不能直接修改，因此先确认归属。
2. 用该账号打开[Chrome Web Store开发者控制台](https://chrome.google.com/webstore/devconsole)。核对公司身份后阅读开发者协议、填写发布者联系邮箱，并由有权人员同意条款、支付一次性注册费；金额以控制台实际显示为准。
3. 按控制台完成邮箱及所要求的发布者验证。保存账号归属、付款凭据和恢复责任人。不要把密码、验证码、付款资料交给开发人员或写进代码。
4. 注册完成后由发布负责人保留控制台登录；开发交付ZIP、说明、图片、隐私材料和验收证据，不需要共享个人凭证。

依据：[Google注册说明](https://developer.chrome.com/docs/webstore/register/)。

## 分发方式

首选 **Unlisted（非公开链接）**：不在公开搜索目录展示，通过商店链接安装。知道链接的人仍然能安装，真正的业务访问由AIONE个人账号及设备授权控制。Unlisted仍需商店审核，不能绕过政策。

如果公司以后要求仅指定Google账号可安装，再评估Private/可信测试者或公司Workspace域；这与当前非公开链接方案不同，不擅自切换。

Chrome：打开最终商店链接，点击添加扩展。Edge：同一链接，按提示允许来自其他商店的扩展，再添加。无需维护第二套业务代码。

依据：[Google分发方式](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution)、[Microsoft Edge安装Chrome商店扩展](https://support.microsoft.com/en-us/edge/add-turn-off-or-remove-extensions-in-microsoft-edge)。中国员工网络对商店的实际访问仍需验证，Edge兼容不代表Chrome商店在其网络必然可达。

## 提交资料

- Manifest V3 ZIP、版本号、SHA256、代码及权限检查报告。
- 名称“发送至AIONE”、简述、完整业务介绍、单一用途说明。
- activeTab、scripting、storage及公司域名权限逐项用途；不得扩大权限以方便测试。
- 公司已有品牌图标PNG128及至少一张真实功能截图；不把模拟画面当实际业务证明。[Google图片要求](https://developer.chrome.com/docs/webstore/images)
- 隐私政策URL、真实支持联系渠道、数据用途及保留规则；未知期限不编造。
- 审核说明：独立审核账号/测试环境及最短授权、发送、查看路径。审核账号由公司正式管理，不提供经营者或真实员工密码。
- 分发设为Unlisted；核对地区、语言、隐私问卷及审核访问条件。
- 原采购辅助功能仍指向既有内部环境，不能宣传为已实现中国员工公开网络通用采购；本轮验收重点为正式商品发现发送。

## 发布门槛

插件代码与隔离实际浏览器链路通过，不等于商店已审核或员工安装通过。公司账号、隐私政策及支持资料确认后，经营者批准具体版本才提交；审核通过后仍核对真实安装、个人授权、业务归属及撤销。未经确认不点击发布，不群发员工邮件。
