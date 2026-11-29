# AI 流畅度、检索修复与容错升级报告

验收日期：2026-11-29。基线：`963cd50`。所有提交均在本地，未推送。

## 提交与变更统计

### Batch 1 — 51f3a7b

11 files changed, 574 insertions(+), 80 deletions(-)。

`features/now/api/avatar.ts`, `features/now/api/avatarRequest.test.ts`, `features/now/api/avatarRequest.ts`, `features/now/components/AvatarChatPage.test.tsx`, `features/now/components/AvatarChatPage.tsx`, `features/now/components/AvatarChatSurface.tsx`, `server/aiProviders.test.ts`, `server/aiProviders.ts`, `server/avatarChatRoutes.ts`, `server/avatarStreamLifecycle.test.ts`, `server/avatarStreamLifecycle.ts`。

### Batch 2 — e981a75、a19ea33

15 files changed, 139 insertions(+), 31 deletions(-)。

`features/now/components/AvatarChatPage.tsx`, `i18n/locales/de.ts`, `i18n/locales/en.ts`, `i18n/locales/es.ts`, `i18n/locales/fr.ts`, `i18n/locales/ja.ts`, `i18n/locales/ko.ts`, `i18n/locales/zh.ts`, `server.ts`, `server/aiProxyAuth.test.ts`, `server/aiProxyAuth.ts`, `server/avatarFactExtraction.ts`, `services/avatarGuidance.test.ts`, `services/avatarGuidance.ts`, `services/avatarMemoryVoice.test.ts`。

### Batch 3 — 1ddf637

10 files changed, 283 insertions(+), 45 deletions(-)。

`App.tsx`, `e2e/semantic-on-demand.spec.ts`, `features/demo/DemoWorkspace.test.tsx`, `features/demo/DemoWorkspace.tsx`, `features/now/components/AvatarChatPage.test.tsx`, `features/now/components/AvatarChatPage.tsx`, `features/now/components/AvatarChatSurface.tsx`, `services/neuralSemanticRecall.ts`, `services/semanticEmbeddingClient.test.ts`, `services/semanticEmbeddingClient.ts`。

### Batch 4 — 5626417

15 files changed, 1686 insertions(+), 43 deletions(-)。

`PRIVACY.md`, `components/MasterLock.tsx`, `evals/avatar/real_model_eval_suite.json`, `evals/avatar/runRealModelEval.test.ts`, `evals/avatar/runRealModelEval.ts`, `i18n/locales/de.ts`, `i18n/locales/en.ts`, `i18n/locales/es.ts`, `i18n/locales/fr.ts`, `i18n/locales/ja.ts`, `i18n/locales/ko.ts`, `i18n/locales/zh.ts`, `services/account/snapshot.test.ts`, `services/avatarOntologyMigrationCheckpoint.test.ts`, `services/avatarOntologyStore.test.ts`。

### 验收修复 — 130fd88

1 file changed, 15 insertions(+), 14 deletions(-)。

`features/now/components/AvatarChatSurface.tsx`。

## 验收对照

| 项目 | 结果 |
| --- | --- |
| 流式对话 | SSE 增量输出，首字 20 秒、分片空闲 25 秒、总计 90 秒；连接断开中止上游。失败保留文本并可重试；超时与取消有单测。 |
| 双语历史检索 | 扩展英文历史意图与时间表达，并覆盖中英文问题。 |
| 事实提炼容错 | 提取嵌入文本或代码块的 JSON，逐项过滤坏候选，无法解析时安全返回空候选；覆盖 20 种畸形输入。 |
| 代理鉴权 | BYOK 与托管密钥路径区分；托管访问配置的口令或限额得到校验。 |
| 本地语义检索 | 默认关闭，显式开启后可查看状态；15 秒超时或失败降级到关键词检索；无额外本地模型。 |
| Demo 和无 Key | 提供结束演示进入记录的入口；无模型时保留本地视图并提供设置入口。 |
| 真实模型评测 | 50 条，五类各 10 条，含 P0/P1、多轮、隐私和中英混合；dry-run 通过。真实网络评测未运行，未声称实测分数。 |
| 移动端布局 | 状态与设置纳入对话滚动区域，横屏长对话的首条可见性通过 Chrome 验收。 |

隐私文案改动清单：`components/MasterLock.tsx`、`i18n/locales/zh.ts`、`i18n/locales/en.ts` 及已有德、西、法对应文案，移除易误解的零知识／整库加密措辞；`PRIVACY.md` 说明本地优先、可选保护敏感数据、AI 可见权限与整库加密的区别，以及密码备份采用 600,000 次 PBKDF2 派生密钥和 AES-256-GCM。德、西、法、日、韩历史缺失键显式回退英文，保留已有翻译，并非新增完整翻译。

## 最终验证

| 命令 | 实际结果 |
| --- | --- |
| `npm run typecheck` | 通过 |
| `npm run lint` | 通过 |
| `npm run i18n:diff` | 通过，0 drift |
| `npm run test` | 通过：214 文件、1,622 测试 |
| `npm run build` | 通过；构建输出既有动态导入和 webmanifest 提示 |
| `npm run audit:resources` | 通过，数据如下 |
| `E2E_BROWSER_CHANNEL=chrome npm run test:e2e:core` | 通过，13 项 |
| `E2E_BROWSER_CHANNEL=chrome npm run test:e2e:experience` | 通过，10 项 |

首次体验验收发现移动端横屏长对话被新增控件挤占；修复后八项终检均重新按顺序执行并通过。加密迁移相关慢测试只调整了个别用例的超时，未削弱断言。

资源审计：初始 JS gzip **238,484 B**；初始 CSS gzip **51,323 B**；precache **953,569 B**；按需模型 **24,451,615 B**；按需运行时 **36,581,230 B**。初始 CSS 低于 60,000 B，预算文件未放宽。

| 初始 CSS chunk | 原始字节 | gzip 字节 |
| --- | ---: | ---: |
| `assets/index-DvbMDLky.css` | 147,919 | 22,090 |
| `assets/App-BysGudUa.css` | 168,245 | 29,233 |

## 真实模型评测

在仓库根目录运行（URL 为兼容 OpenAI chat completions 的完整 HTTPS 地址）：

```sh
VECTOR_EVAL_MODEL_URL='https://YOUR_API_HOST/v1/chat/completions' VECTOR_EVAL_MODEL_ID='YOUR_MODEL_ID' VECTOR_EVAL_MODEL_API_KEY='YOUR_API_KEY' node --import tsx evals/avatar/runRealModelEval.ts
```

默认报告写入 `/tmp/vector-avatar-real-model-eval.md`，可用 `VECTOR_EVAL_REPORT_PATH` 指定路径。脚本请求流式响应并记录首个非空文本分片的 TTFT；若服务返回非流式 JSON，则该响应的 TTFT 不可用，平均值仅包括可测量的响应。Token 用量仅在服务返回 usage 时统计。关键词规则评测需要结合失败回复人工复核。
