// 邮件、指南、安装页片段的唯一内容源。只生成本地草稿，不执行发送。
export const content={
  version:'2026-12-09-draft',
  subject:'【内部员工必装】AIONE 商品发现｜手机与电脑安装、本人授权和首次使用',
  links:{
    install:'https://aione.miwa-happyhouse.com/install/',
    phoneAuth:'https://aione.miwa-happyhouse.com/install/AIONE-device-auth.shortcut',
    phoneSend:'https://aione.miwa-happyhouse.com/install/AIONE-send-discovery.shortcut',
    discovery:'https://aione.miwa-happyhouse.com/preview/workspace-v11/index.html#/product-home?view=discovery',
    devices:'https://aione.miwa-happyhouse.com/device-authorization.html',
    pcChrome:null,phoneVideo:null,pcVideo:null,businessVideo:null
  },
  introduction:[
    '各位同事：',
    '请在本人使用的受支持手机及工作电脑上完成 AIONE 商品发现安装和个人账号授权，并发送一个商品核对结果。内部员工必须完成；外部合作人才按需选择安装。Android 等尚未提供安装方案的设备请向管理员登记，不安装 iPhone 快捷指令。',
    '已经完成正式版安装、本人授权并能正常发送的同事，无需重复安装或重新配置。'
  ],
  sections:[
    {title:'先准备本人账号',paragraphs:['已有 AIONE 账号和密码可直接安装。尚未开通的同事，请先打开公司单独发给本人的账号激活邮件，设置密码。没有收到或激活链接失效，请联系账号管理员；本封安装邮件不包含个人密码或激活凭证。','授权时确认是本人账号。请勿借用同事账号、共享授权文件或让他人代为登录。']},
    {title:'iPhone：安装两个指令，再运行一次授权',paragraphs:['请在 Safari（蓝色指南针图标）打开安装页面。若邮件链接打开了谷歌浏览器或微信，点安装页的「复制安装网址」，打开 Safari，长按地址栏「粘贴并前往」；无需修改默认浏览器。'],steps:[
      '打开苹果「文件」App →「浏览」→「我的 iPhone」。已有 AIONE 文件夹直接保留；没有时点右上角「…」→「新建文件夹」，命名 AIONE。',
      '在 Safari 安装页先点「① 安装授权指令」。如出现下载提示，下载后从 Safari 下载列表打开 AIONE-device-auth.shortcut。点「设置快捷指令」，选择「我的 iPhone → AIONE」文件夹，再点「添加快捷指令」。',
      '回安装页点「② 安装商品分享指令」，打开 AIONE-send-discovery.shortcut 并添加。每次询问文件夹都选同一个 AIONE；如连续问两次，两次都选它。选择文件夹，不选里面的「授权.txt」。',
      '打开「快捷指令」App，点一下 AIONE-device-auth 卡片运行，不进入编辑页。首次访问询问点「允许」。',
      '网页打开后确认域名为 aione.miwa-happyhouse.com，用本人 AIONE 账号登录并确认设备授权。然后切换回「快捷指令」App，让刚才的指令继续运行，不要重新点运行。如询问覆盖「授权.txt」，选择覆盖。',
      '看到「个人授权完成」通知，授权才算完成。以后无需每次运行授权指令。'
    ],notes:['保留两个快捷指令和 AIONE 文件夹。AIONE-device-auth 不改名；商品分享指令可以保持英文，已改为「发送至商品发现」也可照常使用。不需要编辑动作、填写令牌或安装 Tailscale。']},
    {title:'电脑：安装插件，再完成个人账号授权',paragraphs:['用工作电脑日常使用的 Chrome 或 Microsoft Edge 打开同一个 Chrome Web Store 安装链接。只需安装在实际使用的浏览器中。插件采用非公开链接（Unlisted）分发，不出现在公开搜索目录；知道链接的人仍能安装，业务访问由 AIONE 本人账号及设备授权控制。'],steps:[
      '在 Chrome Web Store 确认插件名称「发送至AIONE」及公司发布者。Chrome 点「添加至 Chrome」并确认添加；Edge 如提示，先允许来自其他商店的扩展，再点添加并确认。',
      '点击浏览器右上角拼图形状的「扩展」按钮，找到「发送至AIONE」并固定到工具栏。',
      '打开插件，点「个人账号授权」，在 aione.miwa-happyhouse.com 使用本人 AIONE 账号登录并确认设备授权。',
      '网页确认后，回到商品页面，再打开「发送至AIONE」插件；确认已授权后点「发送至商品发现」。看到「已发送至商品发现」，再点「查看我的商品发现」核对本人记录。'
    ],notes:['公司开发者账号已注册、审核中；正式商店链接尚待审核及获批发布；当前仅为内部材料草稿，不能据此宣布已经上架。Chrome 和 Edge 使用同一代码及安装链接，无需员工开启开发者模式、解压代码或填写服务器地址。中国员工仍须实际验证商店可达性，Edge 兼容不代表网络必然可达。']},
    {title:'第一次使用：发送一个商品并在 AIONE 核对',steps:[
      'iPhone：打开一个商品页面 →「分享」→ AIONE-send-discovery（或「发送至商品发现」）。第一次权限询问点「允许」。',
      '电脑：打开一个商品网页 → 打开 AIONE 插件 →「发送至商品发现」。',
      '看到「已发送至商品发现」后，打开下面的 AIONE 商品发现入口，用本人账号登录。发现人默认本人，核对发现人、渠道、发送时间和原商品链接。',
      '核对无误即完成安装验收。日常直接从商品页发送，不重复授权。同一商品链接再次发送会按系统去重规则处理，不必为了验证重复建档。'
    ],notes:['授权成功不等于商品已发送；发送成功还要能在 AIONE 看到本人记录。出现错误时保留错误画面和商品链接联系管理员，不反复删除、重装，也不使用他人账号。']},
    {title:'商品发现做什么',paragraphs:['商品发现只做两件事：添加商品机会；找同款并加入 1688 选品库。手机分享、PC 插件、手动添加和商品发现链接导入共用同一业务对象及保存服务。','非 1688 来源：打开原商品链接，在 1688 找到同款，实际加入 1688 官方采购助手选品库，再回 AIONE 点「已加1688选品库」。1688 来源可直接打开并加入选品库。必须实际处理完成后才能确认，不能把“发送成功”当作业务已完成。','AIONE 保留原发现人、原发现时间及实际参与记录。商品资料、SKU、成本及正式选品录入属于后续业务，不在商品发现中重复填写。']},
    {title:'积分与收益：发现价值，共享成果',paragraphs:['无论是在日常生活中发现好商品，还是参与找同款、商品开发及运营，每一次有价值的参与，都将通过 AIONE 得到真实记录。','内部员工以积分为主，外部合作人才以收益为主。让每一份贡献得到认可，让每一次有价值的发现都有机会创造收益。','积分与收益制度将在 AIONE 稳定运行及正式规则确认后实施。目前积分制度、收益制度均待正式发布，本邮件不承诺积分数额、收益比例或结算时间。']},
    {title:'换机或授权失效',paragraphs:['授权失效时按提示使用本人账号重新授权；换机后在新设备安装并授权。电脑插件可使用「重新授权 / 更换账号」重新连接，点「设备与其他采购操作」中的「管理设备授权」管理本人设备。旧设备不用时撤销其授权。不要复制旧设备的「授权.txt」给其他人。']}
  ]
};
export const releaseGate={
  status:'BLOCKED_DRAFT_DO_NOT_SEND',
  mobileEmployeeBusinessAcceptance:false,
  pcEmployeeBusinessAcceptance:false,
  chinaNetworkAcceptance:false,
  accountActivationAndRecipientAudit:false,
  pcStorePublished:false,
  realVideosPublished:false,
  ownerApprovedBulkSend:false,
  note:'经营者本机86000历史验收不替代本次员工手机和PC真实验收。86001已获单独授权发送的一封手机测试邮件仅为特定测试例外，不构成全员推广或其他邮件发送授权。所有项目及真实链接齐备后仍须经营者明确确认群发；不能自动发送。'
};
