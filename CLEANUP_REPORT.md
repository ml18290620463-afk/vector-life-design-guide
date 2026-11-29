# 架构减负与清理报告

工作分支：`codex/arch-pruning-20261128`。清理前工作树快照为 `9ac8562`；以下四批依次独立提交。未推送远端。用户的 `artifacts/vector-complete-local-2026-11-27.zip` 未纳入提交。

## 分批提交

| 批次 | Commit | 文件 | 新增 / 删除行 | 主要结果 |
| --- | --- | ---: | ---: | --- |
| 1 | `26ef72d` | 10 | 33 / 177 | 隔离 Argon2 PoC，精简 Future 仓库与退役兼容，构建信息动态化 |
| 2 | `eae6721` | 2 | 28 / 11 | 收紧 PWA 预缓存，按需加载大资源 |
| 3 | `cd923cc` | 16 | 10947 / 10964 | 拆分工作区样式的加载边界，主 CSS 收缩 |
| 4 | `f51eaf7` | 10 | 42 / 28 | 默认关闭计费与云同步入口，保留独立功能与测试；修复回归测试时序和弹窗交互 |

## 量化指标

| 指标 | 清理前 | 当前 | 核查方式 |
| --- | ---: | ---: | --- |
| `dist/` 文件总字节 | 未采集，无法可靠重建 | 69,431,620 | Python 遍历 `dist` 文件大小求和 |
| 主 `index-*.css` | 约 507 KB（任务提供的先前构建值） | 148,161 bytes | `wc -c dist/assets/index-*.css` |
| SW 预缓存 | 未采集，无法可靠重建 | 1,149,559 bytes，12 项 | `npm run audit:resources` 输出 |
| WASM | 2 份，约 36.5 MB（任务提供值） | 2 份，36,509,661 bytes | `find dist -name '*.wasm'` + `wc -c` |
| 手写 CSS 总行数 | 21,072 | 21,073 | `git ls-tree` / `find` 逐文件统计；本次主要是按需拆分而非显著删行 |
| `services/futureRepository.ts` | 1,052 行 | 1,033 行 | `git show 9ac8562:...` / `wc -l` |
| 卸载 npm 依赖 | — | 0 | `package.json`、源码引用核查 |
| 生产 JS sourcemap / Argon2 PoC chunk | 未采集 | 0 / 0 | `find dist -name '*.js.map'`、构建产物搜索 |

两份 ONNX Runtime WASM 分别约 23.6 MB（asyncify）与 12.9 MB（普通 threaded）。当前 Safari 分支与运行时兼容路径需要保留两种发行文件；它们均不在首页或 PWA 安装预缓存中。`p5` / `@types/p5` 未卸载：仍有 `public/valley-particle-landscape.html` 通过 CDN 引入 p5，该静态页面是否属于产品可达范围需人工确认，不在本次清理中强删。`LicenseSection` 有独立测试，暂保留。

## 实际验证

| 命令 | 结果 | 日志 |
| --- | --- | --- |
| `npm run typecheck` | 通过 | `/private/tmp/vector-batch4-typecheck-final.log` |
| `npm run lint` | 通过，零 warning | `/private/tmp/vector-batch4-lint-final.log` |
| `npm run lint:tokens` | 通过；扫描提示既有 83 处字面色值 | Batch 3 终检 |
| `npm run test -- --testTimeout=30000` | 211/211 文件，1559/1559 测试通过 | `/private/tmp/vector-batch4-vitest-final3.log` |
| `E2E_BROWSER_CHANNEL=chrome npm run test:e2e:core` | 13/13 通过 | `/private/tmp/vector-batch4-core-green.log` |
| `E2E_BROWSER_CHANNEL=chrome npm run test:e2e:experience` | 10/10 通过 | `/private/tmp/vector-batch4-experience.log` |
| `npm run build` | 通过 | `/private/tmp/vector-batch4-build-final.log` |
| `npm run audit:resources` | **未通过**：初始 CSS gzip 80,169 bytes，预算 80,000，超 169 bytes；其他预算项通过 | `/private/tmp/vector-batch4-audit-final.log` |

全量 Vitest 的默认 5 秒超时在 `services/vaultBackupFile.test.ts` 曾产生两条超时，因此最终采用 30 秒单用例预算重跑，未跳过测试。资源预算未调高；初始 CSS gzip 超限仍是待处理项。Batch 3 主 CSS 的未压缩体积满足 ≤150 KB 验收目标，但源 CSS 总行数没有明显下降，这一点未宣称达标。

## 保留与人工复核

- `public/valley-particle-landscape.html` 是可能的独立静态入口，具有 p5 CDN 动态引用；待确认页面可达性后再决定是否删除及卸载相关依赖。
- `LicenseSection` 当前无生产入口，但其独立测试与功能代码保留，以支持计费开关启用后的路径。
- ONNX Runtime 双份 WASM 属浏览器兼容分发文件；不能只凭当前 Chrome 的下载记录删除 asyncify 版本。
- 资源审计中初始 CSS gzip 超预算 169 bytes，后续应核实可证明的重复样式再删除，不能放宽预算掩盖回归。


## Batch 5 — 架构清理收尾（2026-11-29）

实现 Commit：`e804e0d9277da8cfc63a2a7340e1ed3e43016199`（`refactor: finish architecture pruning batch 5`）。本节以独立文档提交追加；未推送远端。

### 环境校验

动手前全部符合要求：

- `pwd`：`/Users/leeyto/Documents/T0 -vector（矢量人生经验进化系统）/.latest/vector-github`
- `git branch --show-current`：`codex/arch-pruning-20261128`
- `git rev-parse --short HEAD`：`8373be4`
- 根目录存在 `scripts/resource-budget.mjs` 和 `CLEANUP_REPORT.md`。
- 初始工作树仅有用户未跟踪的 `artifacts/vector-complete-local-2026-11-27.zip`；未修改或提交该文件。

### 初始 CSS：逐 chunk 与预算

统计沿用 `scripts/resource-budget.mjs` 原有算法：遍历全部 manifest 入口，以及 App、NowFlow 的静态 imports/CSS 闭包；动态页面不计入。脚本新增逐 CSS chunk 的原始/gzip 字节输出，未改变依赖闭包或压缩算法。`resource-budget.json` 完全未修改；本批另以 ≤60,000 B 验收。

| 阶段 | 初始 CSS chunk | 原始字节 | gzip 字节 |
| --- | --- | ---: | ---: |
| Batch 5 前 | `assets/index-CwQSTG1c.css` | 148,161 | 22,125 |
| Batch 5 前 | `assets/App-DM6bEQA4.css` | 364,220 | 58,044 |
| Batch 5 前合计 | 两个 chunk | 512,381 | 80,169 |
| Batch 5 后 | `assets/index-DvbMDLky.css` | 147,919 | 22,090 |
| Batch 5 后 | `assets/App-BysGudUa.css` | 168,245 | 29,233 |
| Batch 5 后合计 | 两个 chunk | 316,164 | **51,323** |

初始 CSS gzip 减少 **28,846 B（35.98%）**，比 60,000 B 目标低 8,677 B。以上两份就是最终计入初始 CSS 的全部 chunk。

从 `app-global.css`、`experiences.css` 和 `vector-silk-shell.css` 抽离非首屏选择器，新增 `styles/lazy/{past,avatar,future,lock,viewer,cover}.css`，由 PastRepository、AvatarChatPage、AvatarDataModelCenter（设置）、FuturePage、MasterLock、Viewer、CoverScreen 按对应组件边界导入。构建 manifest 已确认这些动态页面样式不在初始闭包中。抽取时保留媒体查询及各源文件的原有相对顺序；混合公共选择器仍留在公共样式。

删除历史退役命名空间下、在 git 跟踪的 TS/TSX/JS/JSX/HTML 源码中无类名及 BEM 基础名引用的 381 个选择器分支，包括旧 dashboard/filter/vault、mobile-future/insight、cover 和部分 archive-past 样式；仍有引用的 archive-past 样式保留。另删除无源码导入的 `CoverScreen.brush.css`（255 行）和 `CoverScreen.palette.css`（148 行）。移除未使用的 JetBrains Mono latin 500 字重，保留 Mono 400/700 及 Inter 400/500/600/700。

手写 CSS 最新总行数：**18,641 行 / 27 文件**，对比基线 `8373be4` 的 21,073 行减少 **2,432 行**。统计所有 git 跟踪的 `.css` 源文件（含 `design-preview/styles.css`），按换行符计数；不含 node_modules、dist 和测试产物，包含本批新增样式、排除本批删除文件。

最终资源审计：

| 指标 | 字节数 |
| --- | ---: |
| 初始 JS gzip | 238,430 |
| 初始 CSS gzip | 51,323 |
| SW 预缓存（12 项） | 953,554 |
| 按需模型 | 24,451,615 |
| 按需 ONNX Runtime（wasm/mjs 合计） | 36,581,230 |

### p5 与备份测试

全仓源码检索未发现对 npm `p5` 的 import/require。进一步检查基线和当前的 `package.json`、`package-lock.json`，两者均已不存在 `p5` / `@types/p5` 依赖或包条目，因此无需重复卸载，manifest/lockfile 未产生虚假改动。前文“因 CDN 页面而保留 npm 依赖”的解释不准确，以本节为准。`public/valley-particle-landscape.html` 的外部 CDN 引用与 npm 依赖独立，文件保持原样。

仅给 `services/vaultBackupFile.test.ts` 中两个此前缺少显式超时、执行 600,000 次 PBKDF2 的恢复备份/恢复演练用例增加 `{ timeout: 20000 }`。其他既有显式超时、全局默认 5 秒设置及其他测试文件均未修改。

### 最终验证

按以下顺序执行；所有最终命令退出码为 0，默认测试命令未增加参数：

| 命令 | 最终结果 | 本机日志 |
| --- | --- | --- |
| `npm run typecheck` | 通过 | `/private/tmp/vector-batch5-typecheck.log` |
| `npm run lint` | 通过，零 warning | `/private/tmp/vector-batch5-lint.log` |
| `npm run test` | 211/211 文件、1559/1559 测试通过，63.48 秒 | `/private/tmp/vector-batch5-test.log` |
| `npm run build` | 通过 | `/private/tmp/vector-batch5-build.log` |
| `npm run audit:resources` | 全预算项通过；CSS 同时满足本批 60,000 B 目标 | `/private/tmp/vector-batch5-audit.log` |
| `E2E_BROWSER_CHANNEL=chrome npm run test:e2e:experience` | 10/10 通过，48.8 秒 | `/private/tmp/vector-batch5-e2e.log` |

体验测试覆盖桌面/移动 Past、Now、Future、Avatar 与无障碍检查；另抽查移动 Past 筛选、桌面 Future 截图，布局正常。组件格式按仓库 Prettier 配置统一，最终验证在格式化之后执行。

验证过程说明：首次沙箱运行因禁止本地监听导致接口测试 `listen EPERM`，允许测试监听后通过。后续复跑在高负载下，未修改的 `avatarOntologyStore.test.ts` 曾有两轮默认 5 秒超时（分别 2、3 个用例）；等待后默认命令完整通过，未放宽这些用例或全局超时。失败日志保留于 `/private/tmp/vector-batch5-test-retry-timeouts.log` 与 `/private/tmp/vector-batch5-test-load-timeouts.log`，这些测试仍存在高负载下的偶发超时风险。临时日志不纳入 Git。
