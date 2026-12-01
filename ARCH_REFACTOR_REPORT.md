# 架构归位与模块解耦报告

## 本地提交

| 批次 | Commit | 变更统计 |
| --- | --- | --- |
| Batch 1 | `899ed9112df10526b8042add1b5cedeaebc2edbe` | 14 文件，+7 / -2936 |
| Batch 2 | `30b17f35794c86c86b51aa471bb89a79343e2d84` | 14 文件，+289 / -99 |
| Batch 3 | `4f2d3ed85c8b39ab62e67cc1564b751aacc00397` | 93 文件，+520 / -511 |
| Batch 4 | `2def41ada6e24ce9b959260f0964b96b867cc1fa` | 22 文件，+2927 / -2606 |

## 目录体量和依赖

以 Batch 1 前的 `00704113093cf93d209891dd0266a7261f1474d4` 和 Batch 4 提交为比较点。统计 Git 跟踪的全部文件；行数为文本文件的物理行数（包括测试、样式和空行），二进制文件不计行数。

| 目录 | 改造前文件数 | 改造前行数 | 改造后文件数 | 改造后行数 |
| --- | ---: | ---: | ---: | ---: |
| features/now | 74 | 15782 | 24 | 4062 |
| features/past | 0 | 0 | 8 | 2589 |
| features/future | 11 | 944 | 11 | 944 |
| features/avatar | 4 | 510 | 61 | 11988 |
| features/mobile | 16 | 2208 | 14 | 1360 |

使用 TypeScript 语法树扫描 `features/` 下非测试 `.ts` / `.tsx` 文件的相对静态 import、export、字符串动态 import 和 require，归并到四个业务目录后，直接跨目录依赖为 `past → now`、`avatar → now`，未发现四目录间环。此检查不解析经其他目录间接转发的依赖或非相对路径别名。

## 拆分与冻结

| 主入口 | 拆分前行数 | 拆分后行数 |
| --- | ---: | ---: |
| hooks/useDiaryData.ts | 942 | 301 |
| AvatarChatPage.tsx | 1064 | 58 |
| ArchivePrinciplesView.tsx | 940 | 62 |

分别拆出日记加载、记录、权限和原则职责；分身对话状态、发送、操作及状态/记忆面板；原则编辑、列表、头部及操作状态。外部调用入口保留。

`git diff 0070411..2def41a -- features/future/ services/futureRepository.ts` 输出为空，整个四批期间这两个冻结路径均无文件差异。`git diff 4f2d3ed..2def41a -- resource-budget.json` 亦为空。

## Batch 4 串行终检

以下命令按列出顺序执行，均退出码 0：

1. `npm run typecheck`：通过。
2. `npm run lint`：通过。
3. `npm run i18n:diff`：通过。
4. `npm run test`：214 个文件、1622 项通过；`services/avatarOntologyStore.test.ts` 单独运行 42 项通过，未放宽超时。
5. `npm run build`：通过；构建报告已有 chunk 和 PWA glob 警告。
6. `npm run audit:resources`：通过。
7. `E2E_BROWSER_CHANNEL=chrome npm run test:e2e:core`：13 项通过。
8. `E2E_BROWSER_CHANNEL=chrome npm run test:e2e:experience`：10 项通过。
9. `E2E_BROWSER_CHANNEL=chrome npx playwright test e2e/semantic-on-demand.spec.ts e2e/ai-request-boundary.spec.ts e2e/language-options.spec.ts e2e/avatar-functional.spec.ts --project=chromium --workers=1`：11 项通过。

资源审计：初始 JS gzip **236,780 B**，初始 CSS gzip **51,323 B**，SW 预缓存 **949,387 B**。初始 CSS 由 `assets/index-DvbMDLky.css`（原始 147,919 B，gzip 22,090 B）和 `assets/App-BysGudUa.css`（原始 168,245 B，gzip 29,233 B）组成，低于额外要求的 60,000 B。

早期 Chrome 检查曾因系统负载和测试选择器落后于当前界面失败；更新语言及语义搜索测试后，以上九项已重新完整串行通过。
