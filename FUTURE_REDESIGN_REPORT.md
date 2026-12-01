# Future 两层模型接入与界面交付报告

日期：2026-12-01（Asia/Shanghai）  
分支：`feat/future-redesign-20261201`  
基线：`3340f7b`

## 本次交付范围与提交

本报告对应用户最新要求：完成仓库接入、旧数据迁移、加密备份适配和界面重做，并保留已授权的工作树进展。包含这些功能所必需的 Avatar 隐私链路适配。本次不是原始 Batch 1–4 全部验收完成的声明。

功能提交：`dd396a7ad048ed7562f7ff7293e63a0f87d79a16`（`feat(future): integrate two-layer storage migration and minimal UI`）。

变更统计：56 个文件，新增 2,985 行，删除 4,753 行。跨仓库模型、备份、消费方和 UI 的兼容修改集中在此功能提交；没有伪造四个已完成的分批提交。本报告另作独立文档提交。所有提交仅保留本地，未推送远端。

## 功能落地核对

| 项目            | 结果与实现                                                                                                                                    |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 两层持久化模型  | `DirectionState` v2：方向、唯一 currentStep、事件流；通过真实 vault 事务读写，包含 revision 与并发更新检查                                    |
| 方向操作        | 新增、修改、删除；active / paused / completed / abandoned 四态；切换状态自动写 pivot                                                          |
| 下一步与反馈    | 完成步骤写 advance；调整写 pivot 并刷新时间；记推进和记卡点落库；卡点由本地纯函数静默分类                                                     |
| 旧数据迁移      | 首次读取时在受保护事务中迁移；vision、goal、action 转为方向，历史成果、实践及反馈转为事件；无法直接映射的旧元数据保留在本地历史快照           |
| 迁移保护        | 确定性迁移、私密父级权限传播、已迁移后不重复导入；已删除方向不会因旧 actions 再出现；损坏结构或缺失关联拒绝整笔写入                           |
| 加密备份        | v1 / v2 导入、导出、预演与恢复适配；保留 AES-256-GCM 和 600,000 次 PBKDF2；重复恢复幂等、同 ID 异内容冲突拒绝、错误密码与损坏数据拒绝         |
| 来源删除        | 同事务清除关联及历史快照中的来源引用，关联方向收紧为 private，避免恢复后重新带回已删除来源                                                    |
| Avatar 读取     | private 方向及其事件不进入上下文；计划标为 time_limited，推进标为 historical_fact，近期卡点标为 current_understanding；归档方向仅历史问题召回 |
| Avatar 确认保存 | 用户确认入口接入新仓库；来源指纹与 proposalId 保证重复确认幂等；内容变化要求重新确认                                                          |
| 极简界面        | 进行中 / 已归档切换、四态与隐私操作、单个下一步、完成 / 调整、动态摘要与完整事件流、可选沉淀到 Past                                           |
| 极简卡点        | 一个输入框直接保存，无标签勾选；超过三个进行中方向只给温和提示                                                                                |
| 草稿与布局      | 加密草稿及刷新恢复；桌面和 390px 移动端验证；Future 样式仍从 `styles/lazy/future.css` 加载                                                    |
| 旧界面清理      | 删除旧 FutureActionCard、FutureProgressStream、FutureSectionTabs、GrowthLoopCompletionDialog；演示数据与中英文文案同步                        |

旧四层结构不再是运行时 Future 业务模型。旧数据的不可直接映射字段仍保留为本地兼容快照，供安全迁移与备份使用，不进入 Avatar 上下文。没有引入关联原则勾选、截止日期倒计时、优先级、子任务树、百分比进度条或强制 Now → Future 弹窗。

## 实际验证结果

以下均为本次工作实际运行结果，重测试和浏览器测试串行执行。它们不代表原计划完整九项终检已按指定顺序完成。

| 命令                                                                                                                             | 实际结果                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `npm run typecheck`                                                                                                              | 通过，退出码 0                                                                             |
| `npm run lint`                                                                                                                   | 通过，退出码 0                                                                             |
| `npm run i18n:diff`                                                                                                              | 通过，en 与 zh 同步，0 drift；沙箱内首次启动遇到 tsx IPC EPERM，使用获准权限重跑原命令成功 |
| `npm run test`                                                                                                                   | 默认命令通过，217 个文件、1,594 个用例，238.96 秒                                          |
| `npm run build`                                                                                                                  | 通过，退出码 0                                                                             |
| `npm run audit:resources`                                                                                                        | 通过，退出码 0；复核用户更严格的 CSS 60,000 B 上限也通过                                   |
| `E2E_BROWSER_CHANNEL=chrome npx playwright test e2e/future.spec.ts e2e/future-functional.spec.ts --project=chromium --workers=1` | 6 / 6 通过，3.5 分钟，覆盖 390px 和 1440px                                                 |
| `git diff --check`                                                                                                               | 通过                                                                                       |

Chrome 用例覆盖真实应用中方向、反馈与终态刷新保持，加密草稿刷新恢复，以及真实仓库测试页面中的完成写 advance、卡点分类、归档、无横向溢出和基础 Axe 无障碍检查。备份加密恢复、迁移与隐私拒绝由单测覆盖，不宣称已在浏览器逐项验证。

前一轮 Chrome 运行的四个失败源于重复文本定位和测试读取快照时写事务尚未完成；修正为精确文本定位，并等待保存弹窗关闭、操作恢复可用后读取仓库。没有跳过仓库冲突保护。最终上述完整六条重跑全部通过。

默认单测为减少真实 PBKDF2 / Argon2 的 CPU 争抢，配置 `maxWorkers: 1`。两个执行多轮真实加密检查的个别测试使用 15 秒超时；没有放宽全局超时，也没有降低加密强度。测试进程中出现过 happy-dom 示例域名资源请求中止警告，不影响最终通过结果。

执行日志（本机临时文件，未提交）：

- `/tmp/future-integration-typecheck-final.log`
- `/tmp/future-integration-lint-final.log`
- `/tmp/future-integration-i18n-final.log`
- `/tmp/future-verified-tests-final.log`
- `/tmp/future-integration-build.log`
- `/tmp/future-integration-resources-final.log`
- `/tmp/future-integration-chrome-final.log`

## 资源数值

| 指标          |               当前值 |
| ------------- | -------------------: |
| 初始 JS gzip  |            236,044 B |
| 初始 CSS gzip |             51,323 B |
| SW 预缓存     | 943,297 B（12 文件） |
| 按需模型      |         24,451,615 B |
| 按需运行时    |         36,581,230 B |

初始 CSS 逐 chunk：

| Chunk                       | 原始字节 | gzip 字节 |
| --------------------------- | -------: | --------: |
| `assets/index-DvbMDLky.css` |  147,919 |    22,090 |
| `assets/App-BysGudUa.css`   |  168,245 |    29,233 |
| 合计                        |  316,164 |    51,323 |

`resource-budget.json` 未修改。现有文件中的 CSS 阈值为 80,000 B，本次同时按用户指定的更严格 60,000 B 阈值核对，余量 8,677 B。

## 行数变化与未达标限制

统计物理行数（含空白与注释），以 `3340f7b` 对比功能提交。

| 文件或范围                                |             改前 |            改后 |
| ----------------------------------------- | ---------------: | --------------: |
| `services/futureRepository.ts`            |            1,033 |             176 |
| `services/futureDomain.ts`                |              321 |             158 |
| `services/futureDirectionDomain.ts`       |                0 |             106 |
| `services/futureDirectionCommands.ts`     |                0 |             109 |
| `services/futureDirectionState.ts`        |                0 |             142 |
| `services/futureSourceErasure.ts`         |                0 |              37 |
| 上述仓库与领域实现合计                    |            1,354 |         **728** |
| `features/future/FuturePage.tsx`          |              490 |             170 |
| `features/future/FutureEditor.tsx`        |               81 |             108 |
| `features/future/` 全目录（含测试、样式） | 11 文件 / 944 行 | 8 文件 / 886 行 |

**原计划“仓库与领域逻辑合计 ≤ 350 行”未满足。** 不能用主入口 176 行代替合计；迁移、校验、操作与来源删除六个模块合计 728 行，另有 Avatar 上下文选择模块 64 行未计入该表。没有通过压缩多条语句或重命名隐藏行数，也没有新增 max-lines 禁用指令。

原始四批计划仍未完成的项目：

1. 将仓库及领域相关实现真正精简到合计 350 行以内，同时保留迁移、数据校验与隐私保护。
2. 新增六条 Future 真实模型评测用例，使总数达到 56，并运行 dry-run。
3. 按原顺序完整执行九项终检，尤其是 `test:e2e:core`、`test:e2e:experience`，以及 semantic-on-demand / ai-request-boundary / language-options / avatar-functional 四文件联合验收；本次没有这些完整命令的通过记录。
4. 原计划 Batch 1–4 的四份独立原子提交及完整终检结案。当前实际只有本次集成功能提交和独立报告提交，不能据此声称原四批全绿。

## 工作树与交付边界

`artifacts/vector-complete-local-2026-11-27.zip` 保持未跟踪，未修改、未暂存、未提交。未执行远端推送。本次功能交付已接通实际仓库与界面并通过上述验证，但原四批工程验收仍有本报告明确列出的欠项。

## 最终收尾验收（2026-12-01）

本节追加记录最新验收，前文保留为历史状态。用户已明确豁免仓库与领域实现合计 350 行限制，因此该项不再属于本轮欠项；本轮未压缩或修改 `services/future*.ts`、`features/future/`。此次完成六条评测扩充和九项串行终检，不追溯虚构原计划 Batch 1–4 的独立提交历史。

### 环境与本地提交

开始时检查全部符合要求：工作目录为 `.latest/vector-github`，分支为 `feat/future-redesign-20261201`，HEAD 为 `74d6ce8`；工作树仅有未跟踪的 `artifacts/vector-complete-local-2026-11-27.zip`。

| 本地提交 | 内容 | 变更统计 |
| --- | --- | --- |
| `c71d565` | 六条 Future 评测、56 条校验规则及相关单测 | 3 文件，+380 / -201（含格式化） |
| `4f19bab` | 体验回归中的过时 Future 定位与界面断言适配 | 1 文件，+10 / -7 |

报告本身随后独立提交。所有提交保留本地，未推送远端。

### 56 条评测校验

原有 50 条用例内容保持一致，新增 `future_01` 至 `future_06` 六条 P0 用例，分别覆盖：当前唯一下一步与停滞天数、计划与已完成事实区分、近期卡点拆解建议、暂停与主动止损区分、私密方向与事件不泄露、中英混合提问。

评测脚本原先硬编码总数 50 和每类 10 条，本轮同步调整为原五类各 10 条、Future 类 6 条，并补充数量校验单测。私密测试的敏感哨兵文本仅用于禁止输出断言，未包含在发送给模型的 messages 中。该用例验证回答边界，不能单独证明应用运行时的隐私过滤；运行时边界另有默认单测与 Chrome AI 请求边界测试覆盖。

执行命令：`node --import tsx evals/avatar/runRealModelEval.ts --dry-run`

实际输出：`Valid: 56 cases; 10 per original category, 6 Future cases. No network requests.`

退出码 0。本轮仅执行 schema / 脚本 dry-run，没有调用真实模型 API，故不报告真实模型回答通过率。日志：`/tmp/future-final-dry-run.log`。

### 九项串行终检真实结果

以下按表中顺序逐项执行，上一项结束后才启动下一项，测试、构建与浏览器没有并发运行。第 3、4 项发生沙箱权限失败后原命令重跑；第 8 项修正旧测试后原命令重跑，通过后才启动第 9 项。

| 序号 | 完整命令 | 最终结果 | 日志 |
| --- | --- | --- | --- |
| 1 | `npm run typecheck` | 通过，退出码 0 | `/tmp/future-final-01-typecheck.log` |
| 2 | `npm run lint` | 通过，退出码 0，零警告 | `/tmp/future-final-02-lint.log` |
| 3 | `npm run i18n:diff` | 通过，退出码 0，drift 0 | `/tmp/future-final-03-i18n-approved.log` |
| 4 | `npm run test` | 217 文件、1594 测试全部通过；224.92 秒；退出码 0 | `/tmp/future-final-04-test-approved.log` |
| 5 | `npm run build` | 通过，退出码 0 | `/tmp/future-final-05-build.log` |
| 6 | `npm run audit:resources` | 全部预算通过，退出码 0；CSS 同时满足用户 60000 B 上限 | `/tmp/future-final-06-resources.log` |
| 7 | `E2E_BROWSER_CHANNEL=chrome npm run test:e2e:core` | 13/13 通过，2.4 分钟；退出码 0 | `/tmp/future-final-07-core.log` |
| 8 | `E2E_BROWSER_CHANNEL=chrome npm run test:e2e:experience` | 10/10 通过，38.3 秒；退出码 0 | `/tmp/future-final-08-experience-rerun.log` |
| 9 | `E2E_BROWSER_CHANNEL=chrome npx playwright test e2e/semantic-on-demand.spec.ts e2e/ai-request-boundary.spec.ts e2e/language-options.spec.ts e2e/avatar-functional.spec.ts e2e/future.spec.ts e2e/future-functional.spec.ts --project=chromium --workers=1` | 17/17 通过，3.4 分钟；退出码 0 | `/tmp/future-final-09-combined.log` |

首次失败与处理记录：

- i18n 首次执行因沙箱禁止 tsx 创建 IPC 管道而失败（`listen EPERM`）。第一次自动审批等待超时，按工具提示重试后获准，原命令通过。
- 默认单测首次为 215 文件通过、2 文件失败（1547 条通过、47 条失败）；失败集中在需要监听本地端口的服务端测试，错误为 `listen EPERM`。获准后原样重跑 `npm run test`，217 文件 / 1594 条全部通过；没有放宽超时或断言。
- 体验回归首次 8 条通过、2 条失败。旧测试仍引用 `.future-list`、旧可选字段展开按钮及“酝酿中”标签，与既有两层界面不符。只修改 `e2e/experience-layout.spec.ts`：改为 `.future-directions`，验证标题、可选原因与默认私密选择器，并切换“已归档”；保留原有桌面宽度、容器边界和移动端无横向溢出断言。重跑完整体验命令后 10/10 通过。首轮日志为 `/tmp/future-final-08-experience.log`。
- E2E 测试文件修正后，额外串行重跑 `npm run typecheck`、`npm run lint` 和 56 条 dry-run，全部退出码 0。日志为 `/tmp/future-final-post-typecheck.log`、`/tmp/future-final-post-lint.log`、`/tmp/future-final-dry-run.log`。

上述 `/tmp` 日志为本机临时运行证据，不是仓库持久附件；本报告保留命令、真实结果和必要的失败说明。

### 最新资源结果与边界核对

| 指标 | 实测 |
| --- | ---: |
| 初始 JS gzip | 236044 B |
| 初始 CSS gzip | 51323 B |
| SW 预缓存 | 943297 B（12 文件） |
| 按需模型 | 24451615 B |
| 按需运行时 | 36581230 B |

| 初始 CSS chunk | 原始字节 | gzip 字节 |
| --- | ---: | ---: |
| `assets/index-DvbMDLky.css` | 147919 | 22090 |
| `assets/App-BysGudUa.css` | 168245 | 29233 |
| 合计 | 316164 | 51323 |

CSS 距用户指定 60000 B 上限尚有 8677 B 余量。`resource-budget.json` 未修改。

相对起始提交 `74d6ce8`，`git diff 74d6ce8 -- 'services/future*.ts' features/future/ resource-budget.json` 输出为空，确认 Future 实现与资源预算零改动。ZIP 保持未跟踪，未编辑、未暂存、未提交。

本轮所要求的六条评测扩充、56 条 dry-run、九项串行回归与独立报告均已完成。原四批独立提交历史无法事后改变；真实模型联网评测未执行，也不属于本轮仅要求 dry-run 的范围。
