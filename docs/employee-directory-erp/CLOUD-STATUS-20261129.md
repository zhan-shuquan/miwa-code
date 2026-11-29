# 商品双云核验回执

范围：仅补齐资料状态，不更改复制方向、目录、同步配置、权限、ERP建档或商品内容。

## 证据与定义

WPS现有链路未提供可用的逐文件云端完成回执。本地只发现内部缓存、图标状态和账户数据，不读取凭据、不逆向账户缓存，不以本地文件或进程运行证明云端完成。本期WPS状态限定为manual_required（待人工核验），后台拒绝verified。此前人工验收不冒充实时自动状态。

Drive使用既有copy-config.json与rclone配置，仅运行lsjson --files-only --hash。以最近成功资料任务中的manifest SHA256定位资料版本，读取manifest列出的全部文件及manifest本身，验证本地SHA256，再逐一比较Drive唯一同名文件的MD5与大小，最后再次验证本地文件未变。缺文件、重名、未知哈希、网络错误或本地修改均不得成功。额外文件不删除、不归入本次清单。

## 回执机制

复用原连接器鉴权及出站HTTPS，增加commands/cloud-status/pending与commands/cloud-status/:id。只核验最新成功资料任务；回执generation绑定任务ID、保存文件清单及目录，拒绝过时任务/清单。回执存入现有selection_workspace.fileSync.cloudStatus，无数据库迁移。新资料任务使旧云端核验失效。状态变化记录系统审计，不记员工工作成果。

每批最多5个商品，按最久未核验优先，每个商品间隔至少10分钟。独立异步执行，不卡住ERP业务轮询。本地独立任务缓存保存回执，网络失败自动重试；重复回执幂等，旧版本409丢弃后重新获取当前版本。运行时间不等于云端成功时间，页面展示核验时间，只表示该时间点该清单一致。

## 测试

test-product-cloud-status.mjs覆盖内容相同、缺失、重复名、无哈希、网络错误、路径越界、本地及并发修改、WPS虚报拦截和持久回执重试。test-product-files-queue.mjs覆盖真实隔离Postgres的鉴权、保存、幂等审计、版本变化和原资料任务回归。生产仅对现有zjl296只读核验。

## 回滚

基线：stable-20261129-employee-directory / main 143c72b，后端aione-backend-current-directory17599e2。
云端流量切回基线revision；连接器恢复本次备份的local-erp-selection-connector.mjs；前端恢复基线部署。无需回滚数据库：新增cloudStatus可保留，旧页面忽略。不要还原整库或删除资料，不改同步配置。
