# 候选 Google 客户端配置补齐

依据：CURRENT统一建设标准与既有工作之家P0 Freeze；只修候选部署配置，不新增对象、API、页面或权限。

候选config新增必填googleClientId；Cloud Build通过_CANDIDATE_GOOGLE_CLIENT_ID显式传递，默认空值拒绝。格式校验在云调用前执行，拒绝空值、错误格式、逗号或换行注入。候选与安全回退revision都写入AIONE_GOOGLE_CLIENT_ID，实际revision回读必须与输入一致，manifest记录公开客户端标识。

复用原Google签名/audience/email_verified验证及既有subject/员工状态检查。不会修改正式Google客户端设置、员工职务、邮箱验证标记或IAM。

本地15项发布控制测试（含缺失/非法输入、实际回读缺失/错配拒绝）、22项治理测试和治理检查通过。云端登录未验收；前端准确origin需核对Google允许来源，WIF准确deployment_id仍待候选暂存生成。

候选个人身份沿用既有86000，只复制认证必要字段及已确认个人Google绑定，需独立确认；不复制公司邮箱绑定、正式密码/会话或业务授权。详细身份值保留受控回读记录，不重复公开。

旧b6db1d1镜像成功证据保留，本变更之后须锁定新SHA及对应镜像，执行新构建须按准确ID确认。US$40总预算与2027-01-04 10:37:37 JST截止不变；不合并main、不发布生产，手机暂缓。
