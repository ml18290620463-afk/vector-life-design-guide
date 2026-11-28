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
