# 发布分支静态检查

在此目录执行 `npm ci`，随后执行 `node check.mjs`。依赖锁定，不自动修改文件。

`files.json` 是本轮相对 main 的 JavaScript 变更范围（含新增工作区偏好回归）。追加提交必须更新清单，不能把本轮清单当成全仓检查。

规则使用 ESLint recommended：Node/Web 标准 API 声明为只读；Chrome API 仅声明在扩展目录；浏览器测试通过 window 设置的合成 fixture 全局在对应测试文件中声明。允许捕获异常后的既有兼容回退、模板文字的全角空白以及常驻 worker 的显式 while(true)；未关闭未定义变量或未使用变量检查。

本检查不替代 TypeScript checkJs、镜像 Build、数据库迁移、真实浏览器和云端验收。历史项目并未全部迁移为严格 TypeScript，不能把局部 Type Check 称作全仓类型安全。

运行 `node node_modules/typescript/bin/tsc -p tsconfig.runtime.json` 检查新增前后端运行模式模块。该配置明确限定两个模块，不暗示历史全部 JavaScript 已通过严格类型检查。

## 标准治理检查（2026-12-17）

无需安装依赖，仓库根目录运行 `node --test tools/aione-release-checks/verify-governance.test.mjs` 和 `node tools/aione-release-checks/verify-governance.mjs`。测试快照使用固定起始main提交，CI checkout保留历史。仅检查正式索引、注册表及已确认冲突，不访问生产。详见[本批Review记录](../../docs/governance/unified-standards-v1-review-20261217.md)。既有发布清单及检查范围不变。
