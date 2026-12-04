# File: package.json

{
  "name": "vector-life-design-guide",
  "private": true,
  "version": "1.1.0",
  "description": "Local-first VECTOR life design journal with explicit AI consent, optional protection for selected local data, and encrypted backups.",
  "license": "MIT",
  "author": "VECTOR Life Design Guide contributors",
  "repository": {
    "type": "git",
    "url": "git+https://github.com/ml18290620463-afk/vector-life-design-guide.git"
  },
  "homepage": "https://github.com/ml18290620463-afk/vector-life-design-guide#readme",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "build": "vite build",
    "preview": "vite preview",
    "lint": "eslint . --max-warnings=0",
    "lint:fix": "eslint . --fix",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:e2e": "playwright test",
    "test:coverage": "vitest run --coverage",
    "i18n:diff": "tsx scripts/i18n-diff.ts",
    "lint:tokens": "node scripts/lint-tokens.mjs",
    "bench:argon2": "tsx scripts/argon2-bench.ts",
    "bench:past-search": "tsx scripts/past-search-bench.ts",
    "audit:lighthouse": "node scripts/lighthouse-audit.mjs",
    "audit:lighthouse:soft": "node scripts/lighthouse-audit.mjs --no-fail",
    "license:mint": "node scripts/dev-mint-license.mjs",
    "billing:smoke-bootstrap": "node scripts/billing-smoke-bootstrap.mjs",
    "storybook": "storybook dev -p 6006",
    "build-storybook": "storybook build -o storybook-static",
    "prepare": "husky",
    "test:e2e:core": "playwright test e2e/now-functional.spec.ts e2e/past-functional.spec.ts e2e/future-functional.spec.ts --project=chromium --workers=1",
    "test:e2e:experience": "playwright test e2e/experience-layout.spec.ts e2e/a11y.spec.ts --project=chromium --workers=1",
    "preview:stable": "VECTOR_SERVE_BUILD=1 HOST=0.0.0.0 PORT=3009 tsx server.ts",
    "audit:resources": "node scripts/resource-budget.mjs"
  },
  "lint-staged": {
    "*.{ts,tsx,js,mjs}": [
      "eslint --fix --max-warnings=0 --no-warn-ignored",
      "prettier --write"
    ],
    "*.{md,json,yml,yaml,css,html,cjs}": [
      "prettier --write"
    ]
  },
  "engines": {
    "node": ">=20"
  },
  "dependencies": {
    "@fontsource/inter": "^5.2.8",
    "@fontsource/jetbrains-mono": "^5.2.8",
    "@google/genai": "^1.50.1",
    "@huggingface/transformers": "^4.2.0",
    "@noble/ed25519": "^3.1.0",
    "@noble/hashes": "^2.2.0",
    "@sentry/node": "^10.51.0",
    "@sentry/react": "^10.50.0",
    "@tailwindcss/vite": "^4.2.2",
    "@tanstack/react-virtual": "^3.13.24",
    "cmdk": "^1.1.1",
    "express": "^5.2.1",
    "express-rate-limit": "^8.4.1",
    "helmet": "^8.1.0",
    "https-proxy-agent": "^7.0.6",
    "idb-keyval": "^6.2.2",
    "lucide-react": "^1.7.0",
    "modern-screenshot": "^4.7.0",
    "motion": "^12.38.0",
    "qrcode-svg": "^1.1.0",
    "react": "^19.2.3",
    "react-dom": "^19.2.3",
    "react-markdown": "^10.1.0",
    "react-pdf": "^10.4.1",
    "stripe": "^22.1.0",
    "tailwindcss": "^4.2.2",
    "tsx": "^4.21.0",
    "web-vitals": "^4.2.4",
    "zustand": "^5.0.12"
  },
  "devDependencies": {
    "@axe-core/playwright": "^4.11.3",
    "@commitlint/cli": "^19.8.1",
    "@commitlint/config-conventional": "^19.8.1",
    "@eslint/js": "^9.39.4",
    "@playwright/test": "^1.59.1",
    "@storybook/addon-a11y": "^10.3.6",
    "@storybook/addon-themes": "^10.3.6",
    "@storybook/react-vite": "^10.3.6",
    "@testing-library/jest-dom": "^6.9.1",
    "@testing-library/react": "^16.3.2",
    "@types/node": "^22.14.0",
    "@types/qrcode-svg": "^1.1.5",
    "@types/react": "^19.2.14",
    "@types/react-dom": "^19.2.3",
    "@types/supertest": "^7.2.0",
    "@vitejs/plugin-react": "^5.0.0",
    "@vitest/coverage-v8": "^4.1.5",
    "chrome-launcher": "^1.2.1",
    "eslint": "^9.39.4",
    "eslint-config-prettier": "^9.1.2",
    "eslint-plugin-jsx-a11y": "^6.10.2",
    "eslint-plugin-react": "^7.37.5",
    "eslint-plugin-react-hooks": "^5.2.0",
    "eslint-plugin-unused-imports": "^4.4.1",
    "fake-indexeddb": "^6.2.5",
    "globals": "^15.15.0",
    "happy-dom": "^20.9.0",
    "hash-wasm": "^4.12.0",
    "husky": "^9.1.7",
    "lighthouse": "^13.2.0",
    "lint-staged": "^15.5.2",
    "prettier": "^3.8.3",
    "storybook": "^10.3.6",
    "supertest": "^7.2.2",
    "typescript": "~5.8.2",
    "typescript-eslint": "^8.59.1",
    "vite": "^6.2.0",
    "vite-plugin-pwa": "^1.2.0",
    "vitest": "^4.1.5",
    "workbox-window": "^7.4.0"
  }
}


# File: README.md

# VECTOR：矢量人生经验进化系统

> VECTOR 是一个本地优先的个人经验与成长 PWA。
>
> 当前产品主线已经收敛为：**现在记录 → 过去回看与沉淀 → 未来设计与践行 → 分身理解自己**。
>
> 所有日记、素材、原则、容器、主密码校验数据都优先保存在你的设备中。使用 AI 功能时，请求内容及必要上下文会发送给所配置的模型服务；本地存储与外部模型处理是不同的数据边界。

## 当前能力

- **Now**：统一的新建记录入口，支持快速记录、标签/事件整理、素材记录与分身对话入口。
- **Past**：响应式过去记录模块，在桌面与移动端统一承担读取、搜索、回顾、归档，以及用户手动维护原则。
- **Future**：设计愿景、目标与行动规划，在践行中记录行动的实际结果。
- **Avatar / 分身**：通过对话综合当下记录、过往经历、原则与未来目标，帮助用户理解处境、行为模式、困境的成因和长期影响。分身提出的模式须经用户在弹窗中确认、拒绝或修正。
- **连续性保障**：记录草稿与恢复、可选的局部数据保护和数据读写在底层保持可用，不占用日常操作入口。

已下线并从主代码路径移除的旧模块包括：旧 Editor、新建记录旧链路、启明星、心象、圆桌、信件模式、心象记忆管理、跨设备迁移向导、可信设备管理与高级签名备份。

## 环境要求

- Node.js 20+
- npm

## 本地运行

```bash
npm install
cp .env.example .env.local
npm run dev
```

默认地址：

```text
http://localhost:3000
```

## 服务端 AI 能力

当前服务端 AI 能力主要服务于分身摘要与模型列表等辅助能力。录音与语音转文字已从当前版本撤下，仅作为第二期候选计划。服务端支持以下 Provider/Key：

| Provider / 能力 | Env Key              | 用途                    |
| --------------- | -------------------- | ----------------------- |
| OpenRouter      | `OPENROUTER_API_KEY` | 可作为通用模型 Provider |
| Google Gemini   | `GEMINI_API_KEY`     | 可作为通用模型 Provider |

选择规则：`AI_PROVIDER=openrouter|gemini` 显式指定；未指定时按配置自动选择。

常用检查：

```bash
curl http://localhost:3000/api/health
curl http://localhost:3000/api/models
```

## 常用环境变量

```bash
AI_PROVIDER=
OPENROUTER_API_KEY=
OPENROUTER_MODEL=google/gemma-3-12b-it:free
OPENROUTER_REFERER=http://localhost:3000
OPENROUTER_TITLE=VECTOR Life Design Guide
OPENROUTER_TIMEOUT_MS=60000
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
SENTRY_DSN=
PORT=3000
HOST=127.0.0.1
AI_RATE_LIMIT_WINDOW_MS=60000
AI_RATE_LIMIT_MAX=5
AI_ALLOWED_ORIGINS=
AI_ACCESS_TOKEN=
VITE_DEV_PORT=3000
VITE_DEV_HOST=127.0.0.1
```

> 旧版 `MORNING_STAR_*` 环境变量仍在服务端作为兼容 fallback 读取，但新部署请使用 `AI_*` 命名。

## 常用命令

```bash
npm run typecheck
npm test
npm run build
npm run lint
```

## 安全须知

- `.env.local` 只在本机使用，不要提交、截图、打包或分享。
- 一旦 `OPENROUTER_API_KEY` / `GEMINI_API_KEY` 泄漏，请立即在对应平台吊销并重发。
- 服务端默认监听 `127.0.0.1`。如果要暴露到局域网或公网，请同时配置：
  1. `HOST=0.0.0.0`
  2. `AI_ALLOWED_ORIGINS=https://your-domain.example`
  3. `AI_ACCESS_TOKEN=一段足够长的随机 token`
- Markdown 渲染的链接、图片与内嵌媒体有协议白名单；未知 scheme 会被替换为提示文本。
- 主密码无法由服务端找回。忘记主密码意味着旧加密记录无法解开。

## 数据连续性

- 长文本记录会自动保存草稿；重新进入记录页时可恢复未完成内容。
- 本地数据优先存于设备；主密码仅保护指定数据及应用访问，普通记录、素材与记忆不因此自动整库加密。
- 使用密码保护的备份采用 AES-256-GCM，并通过 600,000 次 PBKDF2 迭代派生密钥。
- 数据迁移、导入与完整备份格式继续由底层兼容逻辑维护，不作为日常工作区入口。

## 部署

仓库包含容器化样例：

- [Dockerfile](./Dockerfile)
- [docker-compose.yml](./docker-compose.yml)
- [deploy/nginx.conf.example](./deploy/nginx.conf.example)

示例：

```bash
SENTRY_DSN=... docker compose build

cat > .env <<'EOF'
OPENROUTER_API_KEY=sk-or-v1-xxxx
AI_ALLOWED_ORIGINS=https://vector.example.com
AI_ACCESS_TOKEN=please-generate-a-long-random-string
EOF

docker compose up -d
```

非容器部署：

```bash
npm ci --omit=dev
NODE_ENV=production OPENROUTER_API_KEY=... HOST=127.0.0.1 npx tsx server.ts
```

生产环境建议用 nginx / Caddy / Traefik 终止 TLS，并用 systemd / pm2 / Docker supervisor 托管进程。

## 数据可靠性提示

- 单个附件 ≥ 5MB 会显示软提示；> 100MB 会被拒绝。
- entries 序列化过大时，IndexedDB 仍写入，但 localStorage 镜像会跳过；此时建议手动导出备份。
- IndexedDB 写入失败会显示同步错误，建议先复制原文再排查浏览器存储空间或权限问题。

## 当前交付与验证

当前版：**p0-p2-20261123**。无强制启动引导、无预置个人记录。

- [本轮实施与验收报告](docs/current/p0-p2-delivery.md)
- [存储、加密、AI 与同步边界](PRIVACY.md)
- [可选整库加密设计](docs/current/encryption-design.md)
- [模型、实机和 7 日试用协议](docs/current/validation-protocols.md)
- [付费前验收与尚存缺口](docs/billing-smoke-test.md)

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
npm run audit:resources
npx playwright install chromium
npm run test:e2e:core
npm run test:e2e:experience
npm run audit:lighthouse
```

完整本轮浏览器场景以 `.github/workflows/ci.yml` 为准；本机已安装 Chrome 时可使用 `E2E_BROWSER_CHANNEL=chrome`。真实模型对照、真实支付环境、整库迁移和真人试用仍需各自验收，不能以自动化测试代替。

本地优先不等于整库加密。无密码导出的备份是明文 JSON，有密码的备份才加密。最终 ZIP 仅含当前源码、资源、合成测试夹具和当前说明，不包含 Git 历史、个人记录、密钥或旧评测报告。


# File: PROJECT_OVERVIEW.md

# PROJECT_OVERVIEW — VECTOR 矢量人生经验进化系统

Snapshot: 2026-10-08.

This document describes the current project shape after the product cleanup pass. Older roadmap, changelog, and postmortem files may still mention retired experiments; treat those as historical records.

## 1 · Current pitch

VECTOR is a local-first personal experience and growth system.

The current product spine is:

```text
Now capture
  → Past review and principle distillation
  → Future design and practice
  → Avatar self-understanding: about me, patterns, changes
  → Settings: complete backup and reliable recovery
```

The project no longer presents Morning Star, Memoir, Echo Chamber, delayed letters, cross-device migration packages, trusted devices, or advanced signed backup as active product surfaces.

## 2 · Main surfaces

| Surface          | Purpose                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Now              | Primary creation path for new text, image, video, link, tag, and avatar-assisted records                                                          |
| Past             | Responsive record repository for timeline review, search, archive access, principle work, and record management                                   |
| Future           | Design visions, goals and action plans; record action outcomes in practice                                                                        |
| Avatar           | Conversation and self-understanding through About me / My patterns / My changes; references canonical records rather than duplicating their lists |
| Continuity layer | Local draft recovery, encryption, backup compatibility, and data transactions operate below the four daily workspaces.                            |
| Viewer           | Reading, sharing, archiving, deleting, container movement, and locked-entry access                                                                |
| Pricing          | Subscription/license surface with current product capabilities only                                                                               |
| Server           | Express backend for health, records API, avatar summary, model listing, and billing                                                               |

## 3 · Codebase map

```text
.
├── App.tsx                         # Top-level app composition and state routing
├── server.ts                       # Express server: health, records, avatar, models, billing
├── components/                     # Desktop UI, viewer, primary workspace framing
├── features/now/                   # Now flow, material capture, avatar chat rules
├── features/mobile/                # Mobile shell, Past repository, responsive navigation
├── hooks/                          # App boot, routing, storage and viewer hooks
├── services/                       # Storage, backup, import/export, security, license, checkout
├── lib/                            # Routing rules, markdown safety, pricing, entry/media helpers
├── i18n/locales/                   # Translation maps
├── e2e/                            # Playwright smoke and app specs
├── docs/                           # Historical docs and current supporting docs
├── deploy/                         # Nginx reference config
├── Dockerfile / docker-compose.yml
└── .github/workflows/ci.yml
```

## 4 · Active data model

Core active entities:

- `DiaryEntry`
- `Principle`
- `Container`
- `Attachment`
- `EntryMaterial`
- future visions, goals and action plans
- understandings, confirmed memory and source relationships
- license / install metadata

Retired entities were removed from the runtime model:

- custom personas
- memoirs
- long-term memoir memories
- pending letters
- echo-chamber entries
- trusted devices
- migration packages
- old Editor draft state

## 5 · Backup posture

Full vault backups use schema v3, preserving records, principles, actions, future plans, understandings, memory and their relationships. Readers retain v2 and legacy record-backup compatibility. See [data ownership and linkage](docs/data-linkage.md) for current rules.

AI requests may send the selected context to the configured model provider; local storage does not mean external AI processing stays on device.

## 6 · Server posture

Active server endpoints include:

- `GET /api/health`
- record APIs under `/api/v1/records`
- `POST /api/v1/avatar/summarize`
- `GET /api/models`
- billing / checkout / license routes when Stripe is configured

Server AI configuration now uses generic `AI_*` names. Old `MORNING_STAR_*` env names may still be read as compatibility fallback, but new deployments should use:

- `AI_ALLOWED_ORIGINS`
- `AI_ACCESS_TOKEN`
- `AI_RATE_LIMIT_WINDOW_MS`
- `AI_RATE_LIMIT_MAX`

## 7 · Validation checklist

Recommended checks before handoff:

```bash
npm run typecheck
npx vitest run services/appStateMachine.test.ts lib/appEntryRoutes.test.ts lib/appPathRules.test.ts features/mobile/mobileRoutes.test.ts
npx vitest run services/vaultBackupFile.test.ts services/vaultBackup.test.ts
npx vitest run services/sampleEntries.test.ts components/PastEntryPreview.test.tsx components/PastEntryText.test.tsx components/PastEntryMedia.test.tsx features/mobile/PastRepository.test.tsx components/ViewerReadingPanel.test.tsx components/ShareCard.test.tsx services/quotaService.test.ts
```

Use Playwright smoke tests when changing navigation, responsive layouts, or browser-only storage behavior.

## 8 · Historical archive

Historical roadmap, evaluation, postmortem, and product-vision documents are kept for project memory. They may describe retired experiments and should not override current code or current product docs.

Start here: [docs/archive/README.md](./docs/archive/README.md).


# File: ROADMAP.md

# VECTOR 当前范围与维护顺序

当前产品职责与数据规则以 [模块数据归属与联动](docs/data-linkage.md) 为准。历史构想不自动成为待办事项；新增功能须重新明确用户价值与数据归属。

| 模块 | 当前职责 | 展示边界 |
| --- | --- | --- |
| 现在 | 记录经历、想法与附件，选择 AI 可见权限后保存到过去 | 保持一个纯记录入口 |
| 过去 | 回看 / 沉淀 | 经历与原则的查看、维护 |
| 未来 | 设计 / 践行 | 愿景、目标、行动规划；行动的实践记录 |
| 分身 | 对话与理解自己 | 关于我 / 我的模式 / 我的变化；不复制经历、原则、规划列表 |
| 系统设置 | 安全、模型、备份与恢复 | 系统管理不混入成长内容 |

## 维护优先级

1. 数据可靠：同一事实一个规范来源，编辑、删除、确认和恢复不产生重复副本。
2. 操作清晰：页面显示结果，填写集中在编辑器；后台整理不变成用户的额外步骤。
3. 理解可信：推断与已确认事实区分，有来源、可修正；没有证据不制造成长结论。
4. 清理残留：新流程替代旧流程时检查路由、组件、样式、测试与文档，保留必要的历史数据读取能力。

## 历史资料

[历史路线图](docs/archive/roadmap-historical.md)仅供追溯，其中的阶段门槛和 Agent 开场指令不作为当前执行要求。其他旧规划见[历史索引](docs/archive/README.md)。


# File: docs/current/avatar-function-overview-2026-11-23.md

# VECTOR「分身」功能全景总结

> 版本范围：当前最新源码工作区 `.latest/vector-github`（GitHub 基线提交 `0b135be4f1fd21ad7fb472126ab30e8139254178` 及其工作区内已存在的改动）。本文是基于代码结构、界面与随附测试/交付记录的静态梳理，不代表真实模型效果或用户研究结论。本文只描述已能从当前实现确认的行为；未验证项单独列出。

## 1. 功能定位

分身是 VECTOR 内的个人对话与经验回看能力：用户可以记录当下、整理经历、检索过往、比较选择、复盘结果，并在明确审核后把稳定信息沉淀为可管理的记忆。它连接 NOW（日常记录）、Past（经历/原则/行动）与 Future（愿景/目标/行动），但生成的建议不会自动变成记录、长期记忆或未来承诺。

当前实现包含两种可见工作区：

- **上下文任务对话**：围绕某条经历、搜索结果、未来目标或行动复盘进入，按任务使用不同模式。
- **全局分身工作区**：通用聊天、记忆库、备份/恢复，以及模型接入设置。

## 2. 入口与六种模式

| 模式 | 主要目的 | 常见来源/动作 | 主要产物 |
|---|---|---|---|
| `capture` 帮我记录 | 把当下表达整理为可编辑记录 | NOW | 记录预览，用户可确认保存 |
| `distill` 帮我整理 | 梳理一段经历并形成理解候选 | NOW / Past | 理解候选，需用户审核 |
| `recall` 问问过去 | 检索相关过去记录并回答问题 | Past 详情 / 搜索 | 回答及可回看的来源 |
| `decide` 帮我分析 | 结合当下问题和相关资料比较选择 | NOW / Future | 对话分析/建议 |
| `review` 回顾结果 | 结合行动结果回看此前理解 | 行动复盘 | 对话分析/可能的更新候选 |
| `general` 通用分身 | 自由对话，连接过去、现在与未来 | 全局入口 | 聊天、记忆审核、备份等 |

启动上下文类型为 `AvatarLaunchContext`：模式、来源以及可选记录/行动 ID、查询和提示。来源枚举包括 NOW、Past 详情、Past 搜索、Future、行动复盘和全局入口。入口上下文用于限定任务与关联对象，并不自动授予对所有资料的访问权。

## 3. 用户流程

```mermaid
flowchart TD
    A[从 NOW / Past / Future / 行动复盘 / 全局进入] --> B[选择或获得任务模式]
    B --> C[用户输入]
    C --> D{本地是否能安全、确定地回答/检索?}
    D -- 是 --> E[本地规则/本地检索/证据对话]
    D -- 否 --> F[本地筛选可用资料并组装有限上下文]
    F --> G[模型对话]
    E --> H[显示回答、可用来源或记录预览]
    G --> H
    H --> I{是否要形成记录/理解/记忆?}
    I -- 否 --> J[保存本地会话并继续]
    I -- 是 --> K[生成可编辑候选]
    K --> L{用户确认/编辑/拒绝?}
    L -- 确认 --> M[写入记录、理解或记忆]
    L -- 编辑 --> K
    L -- 拒绝 --> J
```

**重要区别：**回答建议、候选记忆、已确认记忆、用户记录及未来行动是不同状态。对话中的“可以”“试试”等自然语言本身不等于确认写入。

## 4. 资料流与隐私边界

```mermaid
flowchart LR
    A[本地日记与补充] --> P[权限与来源核验]
    B[已确认理解/原则/行动] --> P
    C[未来愿景/目标/结果] --> P
    D[用户确认的分身记忆] --> P
    E[当前会话用户消息] --> P
    P --> Q[本地检索、时间范围与相关性筛选]
    Q --> R[最多 12 条 guidance 来源]
    R --> S[用户配置的模型服务]
    S --> T[回答与引用线索]
    T --> U[本地界面显示/会话保存]
    T --> V[记忆事实候选]
    V --> W[用户编辑、确认或拒绝]
    W --> D
```

代码层可确认的边界与限制：

- 私密、锁定、封存、加密或权限已撤销的记录不应作为可读上下文来源；依赖这些记录的派生内容（如理解、原则、行动或未来资料）会做来源可达性检查。
- 来源预览会根据当前原始记录、消息和权限重新核验；缓存的摘要/摘录本身不足以证明来源仍有效。某些旧资料删除后，若用户明确选择保留，可能保留为“删除来源后保留”的记忆，但可追溯性会因此减少。
- AI 权限 token 在请求前后复核；期间发生锁定、账号/会话变化或权限变化时中止并拒绝过时响应。中止请求**不能撤回已经传给模型服务商的数据**。
- 对话/会话、普通本地存储、模型密钥存储、加密备份属于不同边界。该功能不能据此宣称整个本地数据库都已静态加密。
- Guidance 来源在客户端本地组织和裁剪，最多发送 12 条；对话/抽取请求最多携带最近 120 条消息。每条长证据摘录最多 700 字符，供模型理解的问题相关片段优先。
- 分身记忆抽取 API 仅把用户发言作为事实证据；assistant 回复可用于处理用户确认、修正或拒绝的语境，不能作为用户事实来源。

## 5. 记忆与知识生命周期

### 两类主要记忆对象

1. **理解版本（Understanding）**：以“过去模式”为主，有 pending / confirmed / rejected / superseded 状态；可关联来源记录、前一版本、时间和模式维度。只有用户确认的理解才进入当前可信资料。
2. **原子记忆（Atomic memory）**：细粒度陈述，可按类别、维度/Facet、标签、场景、敏感级别、有效时间、来源和置信排序值管理。性质包括经历、明确表达、推断、承诺、状态；状态包括候选、确认、被替代、拒绝、保留。

关系类型还可表达支持、矛盾、更新、派生、约束、服务、验证、同场景等知识关联。它提供了更丰富的组织模型，但不能假定每条记忆都已有可靠或完整的关系网络。

### 候选审核链

```mermaid
stateDiagram-v2
    [*] --> 候选
    候选 --> 已确认: 用户审核确认
    候选 --> 已拒绝: 用户拒绝/关闭
    候选 --> 过期: 候选超过保留期限
    已确认 --> 被替代: 新版本经确认
    已确认 --> 保留: 用户选择来源删除后留存
    已确认 --> 已删除: 用户删除
```

- 模型候选最多三条，并需给出用户消息索引与原文证据片段；服务端校验索引指向 user 消息，且引文确实存在于对应原文中。
- 候选可以编辑、分类、加标签、设敏感度/AI 可见性；确认才写入。支持候选来源预览及已确认记忆版本比较。
- 推断型认知模式需要更高门槛：至少两个独立经历来源，或至少三个不同用户消息，并跨日期或跨独立会话，才进入确认准备状态。
- 候选有 24 小时 TTL；会话本地最多保留 18 个会话，每会话最多 600 条消息。实际模型提示另有 120 条上限。
- 记忆库 UI 目前作为全局分身工作区的一部分，支持浏览/复核，不代表已实现完整知识图谱可视化或自动的无误冲突解决。

## 6. 对话与检索策略

- 本地先判断部分确定性任务：如记录条数/证据问题、Past 检索、理解修正和备份/安全/草稿等可靠性任务；其余需要自然语言理解时才走模型请求。
- Recall 模式先用当前可访问的 Past 记录检索，并把匹配结果显示为来源；有来源关联的回答可以回到原记录。
- 通用上下文会组合可访问经历、确认理解、原则、行动、未来目标/愿景、用户确认记忆。会区分当前理解、历史事实、历史理解和限时状态，避免把过往资料直接说成用户现状。
- 行动的结果反馈也进入建议边界：已完成不等于有效，未完成/取消不证明原则无效；无结果描述时保留未知。
- 聊天提示协议要求自然对话、证据边界、时间区分、修正后停止重复推断。提示与规则只能降低风险，不能保证所有模型输出都遵守。

## 7. 形成记录、理解与未来方向

- **记录**：capture 流程提取可记录信息，生成可编辑的 NOW 预览；内容不足时会追问或要求补充具体事实。用户经界面确认后保存。
- **理解**：对话可生成结构化理解预览，关联证据记录；写入后仍需确认。修改旧理解会产生版本关系，而不是自动宣称真实成长。
- **记忆**：可通过聊天后的候选抽取或用户主动添加；确认前不应作为已知长期记忆使用。
- **未来方向**：growth preview 能基于用户明确提供的消息/证据生成信号和成长草稿；草稿不是现状事实，保存方向/目标需要用户操作。当前代码对于来源消息和选定经历做了边界校验。

## 8. 模型接入、会话及维护能力

- 支持应用内置模型 Provider 路径和用户配置的兼容模型服务；配置包括 Base URL、Key、模型名称以及 chat/responses 接口类型，并可测试连接/列出模型。
- Key 默认可记住在当前设备的本地存储偏好中，也可选择仅在会话存储；Key 的设备存储不是端到端加密承诺。用户应将服务商视作会收到实际发送内容的一方。
- 网络失败、超时、认证失败、权限、额度、模型不可用、格式错误等有可理解的诊断文案，失败消息/设置会保留以供重试。
- 会话在本地存储；通用模式可恢复旧版本中分散的会话消息。界面有聊天、记忆库、备份/恢复和模型设置入口。备份/恢复的加密强度取决于用户是否启用密码保护。
- 浏览器关闭/存储被清理、跨设备恢复和导入合并行为要按账号、浏览器存储及备份实际配置判断，不能将本地会话说成云端同步。

## 9. 主要实现模块地图

| 责任 | 关键文件 |
|---|---|
| 模式、启动来源、会话/记忆数据类型 | `features/avatar/types.ts` |
| 聊天页面流程、请求编排、证据呈现 | `features/now/components/AvatarChatPage.tsx` |
| 对话/记忆库/备份/模型设置界面 | `features/now/components/AvatarChatSurface.tsx` |
| 中英模式标签 | `features/now/components/avatarModeCopy.ts` |
| 聊天、摘要、抽取与增长预览客户端 API | `features/now/api/avatar.ts` |
| AI 请求权限 token、账号和锁定边界 | `features/now/api/avatarRequest.ts`、`services/aiPrivacy.ts` |
| 记忆抽取候选、编辑和确认链 | `features/now/hooks/useAvatarMemoryCapture.ts`、`server/avatarFactExtraction.ts` |
| 记忆浏览与复核 | `features/now/components/AvatarMemoryLibrary.tsx`、`AvatarMemoryConfirm.tsx` |
| 会话/记忆/来源持久化 | `services/avatarMemorySessions.ts`、`services/avatarMemoryAtoms.ts`、`services/avatarSourceEvidence.ts` |
| 授权资料构建、检索与裁剪 | `services/avatarGuidanceSources.ts`、`services/avatarGuidance.ts`、`services/guidanceResults.ts` |
| 服务端对话/模型调用及增长预览 | `server/avatarChatRoutes.ts`、`server/avatarGrowthRoutes.ts`、`server/aiProviders.ts` |
| 行为协议、回答边界 | `services/avatarWorkProtocol.ts`、`services/avatarBehaviorStandard.ts` |
| 模型配置、兼容接口和诊断 | `features/now/api/avatarModel.ts`、`features/now/components/AvatarModelSettings.tsx`、`server/avatarCustomModel.ts` |
| 确定性 Avatar 测试与评估语料 | `features/now/components/*Avatar*.test.tsx`、`services/*avatar*.test.ts`、`server/avatarChatRoutes.test.ts`、`evals/avatar/` |

## 10. 现有能力与证据强度

### 代码/工程层面可确认

- 六种任务模式及多个模块入口；本地会话持久化和通用聊天恢复。
- 来源组装、相关性检索、有限上下文、来源预览及权限撤销检查。
- 记忆候选审核、原文证据校验、推断模式的证据门槛、版本和来源管理。
- 模型配置/连通性诊断/重试、双语核心 UI、备份工作区。
- 存在对应单元、组件和端到端测试。当前 P0–P2 交付记录报告 Vitest 1,357 项通过，Playwright 35/36；桌面未来草稿刷新用例有 1 项失败。详见 `docs/current/p0-p2-delivery.md`。此数字是该交付记录的测试结果，不自动代表当前工作树再次运行的结果。

### 不能由当前代码/工程测试推断

- 不能据此证明真实模型在中文长期对话、复杂记忆冲突、心理支持、不同供应商之间的质量一致性。
- 确定性 holdout 覆盖代码规则，不等于真实模型盲测或用户研究。
- 来源定位与引用正确不等于语义总结正确、因果推断成立或幻觉为零。
- 客户端权限/撤权代码不等于第三方安全审计，也不能撤回已发送给服务商的数据。
- P0–P2 交付记录明确整库加密设计完成但实施未开始；付费授权生命周期、Stripe 沙箱、真实用户试用、实体设备/弱网验证与移动性能门槛仍有缺口。

## 11. 面向下一轮优化的判断与行动计划

| 优先级 | 问题/机会 | 建议动作 | 验收信号 |
|---|---|---|---|
| P0 | 用户难判断分身此刻引用了什么、覆盖了多少资料 | 在回答处提供可展开的来源/时间范围说明；空结果明确“搜索了哪些资料范围”；来源不可访问时不展示陈旧引用 | 权限矩阵测试 + 用户能分辨“自述/日记/推测/历史” |
| P0 | “候选、已确认、当前、历史”状态容易混淆 | 对话中统一候选、确认、替代、拒绝和保留的状态文案；记忆确认前明确 AI 可见性 | 状态迁移测试；确认前后上下文差异测试 |
| P0 | 撤权发生在发送之后不能收回内容 | 将发送前授权提示、服务商数据流告知和撤权时点写清；缩小默认上下文并减少敏感内容 | 浏览器请求断言 + 明确的用户可理解告知；不承诺撤回 |
| P1 | 六模式间任务边界与产物不够直观 | 在入口展示“这次会做什么/不会自动保存什么”，并让用户可切换任务 | 首次使用可完成率、误触发/返回率、模式选择访谈 |
| P1 | Past 检索质量和答案证据覆盖尚未实证 | 构建真实脱敏问题集，评估召回率、来源正确率、时间错置和遗漏反例 | 盲评 + 每类最低门槛；按中英文/数据量切片报告 |
| P1 | 记忆质量有误抽、重复、过时和敏感误收风险 | 评估抽取精确率、重复合并、冲突/替代、候选过期及撤销链；提供批量检查和删除后影响预览 | 人工标注集 + 记忆操作可追溯验收 |
| P1 | 模型服务商与本地 Key 的边界容易被误解 | 设置页解释发送内容、服务商责任及 Key 保存选项；测试错误恢复和 Key 清除 | 可用性测试 + 不同接口/Provider 故障矩阵 |
| P2 | 记忆关系模型丰富但用户理解成本高 | 先改善检索、标签与版本比较，再以用户任务验证关系图/模式视图 | 任务成功率与理解正确率优于简单列表后再扩展 |
| P2 | 当前状态需持续回归 | 建立小规模可重复真实模型评测与实体设备性能/隐私请求回归 | 记录模型、提示版本、语料、评分者及失败样本；与确定性测试分开 |

建议实施顺序：先做“证据与状态可见性 + 权限告知”（P0），然后用脱敏真实问题集验证检索与记忆质量（P1），最后再投入关系图或主动式能力。每阶段保留反例集，不能只按回答流畅度打分。

## 12. 一句话总结

当前分身已经从单轮聊天扩展成“多入口任务对话 + 本地证据检索 + 用户审核记忆 + 未来方向草稿”的个人经验工作流；它的优势在于来源与权限边界、记忆确认机制及可追溯的数据结构，核心待验证项是端到端可理解性、真实模型的证据正确率、跨时间推断质量和真实用户价值。


# File: docs/architecture/future-module-current-state-2026-11-28.md

# VECTOR「未来」模块：当前实现全貌

> 快照日期：2026-11-28。依据 `分身修改版` 分支的**本地工作区**源码整理；Future 极简重构尚有未提交文件，因此本文不是 GitHub 已发布版本的说明。范围仅限「未来」。本文记录现状，供下一轮架构分析和重设计使用；不代表新的产品决策。

## 1. 模块定位与用户路径

「未来」当前把方向的设计和行动的反馈放在同一模块，界面用「进行中／酝酿中／已归档」三态组织，而底层仍保留愿景、目标、行动、进展事件及不同来源的反馈记录。用户从主工作区进入未来，创建方向，填写最小一步，在方向卡上记录推进或阻力，进入详情查看按时间倒序合并的进展流，最终显式完成或停止目标。

当前主视图并非独立的「设计／反馈」双页。若要恢复或重建这两个功能分区，需要明确它们与现有三态导航的关系，并保留旧数据的可读性。

### 当前可见流程

1. 页首显示「未来」、`+ 新方向`，以及 `SilkSegmentedTabs` 三态切换。
2. 新建方向的首屏显示「我想推进什么」和「最小的第一步」；附加衡量标准和背景在折叠区。旧量化目标可回显。
3. 进行中方向的卡片展示标题、当前最小一步和进展节点；超过三项时显示低干扰提示。
4. 行动卡的「推进了一步」立即保存实践记录，之后可补一行体感；「遇到阻力」展开轻标签和拆小步骤入口。
5. 方向详情展示当前步骤、统一进展流、编辑、完成目标、归档／停止。终态操作由 `GrowthLoopCompletionDialog` 显式确认，发现文字可选。
6. 被保护的 Vault 不显示可写编辑器；写入前有 AI 可见性选择。页面通过 `useFuture()` 读取仓库快照并刷新。

### 三态的实际筛选规则

| 界面 | Goal | Vision | 未关联 Goal 的 Action |
| --- | --- | --- | --- |
| 进行中 | `active` | `active` | `pending`、`active` |
| 酝酿中 | `paused` | `paused` | 当前未展示 |
| 已归档 | `completed`、`ended` | `archived` | `completed`、`abandoned` |

## 2. 文件地图与调用入口

### 表现与交互

| 文件 | 当前职责 |
| --- | --- |
| `features/future/FuturePage.tsx` | 主视图、三态筛选、详情、编辑器与终态弹窗编排；调用仓库命令与 AI 可见性确认。 |
| `features/future/FutureEditor.tsx` | 愿景／目标／行动编辑弹窗，目标首屏双字段及折叠补充项，草稿恢复。 |
| `features/future/FutureActionCard.tsx` | 行动的内联推进、体感和阻力交互。 |
| `features/future/FutureSectionTabs.tsx` | `SilkSegmentedTabs` 三态适配。 |
| `features/future/FutureProgressStream.tsx` | 把三类历史记录合并为只读时间倒序列表；**不是新的持久化模型**。 |
| `features/future/GrowthLoopCompletionDialog.tsx` | 完成／停止目标时的显式终态确认。 |
| `features/future/useFutureFormDraft.ts` | 表单草稿自动保存与恢复。 |
| `features/future/future.css` | 当前未来模块样式；约 5KB，已从旧大样式表瘦身。 |

### 数据、服务与跨模块入口

| 文件 | 当前职责 |
| --- | --- |
| `types/future.ts` | Future 全部领域实体、命令输入、快照类型。 |
| `types/models.ts` | 共享的 `ActionItem`、日记记录及行动状态等。 |
| `services/futureDomain.ts` | 空状态、日期／计量校验、进度计算、旧状态规范化。 |
| `services/futureRepository.ts` | Vault 事务读写、修订校验、级联删除、反馈、进展、来源撤权、显式从记忆创建方向。 |
| `services/futureDraftRepository.ts` | 加密草稿读取与 revision 条件保存。 |
| `hooks/useFuture.ts` | 页面快照加载、错误／锁定态和刷新。 |
| `services/diaryStorage.ts` | 存储键定义：Future 为 `vector_future_state_v1`；Actions 为共享键。 |

旧的多层反馈组件（`GoalFeedbackFields`、`PracticeFeedbackFields`、`GoalFeedbackList`、`ActionFeedbackList`、`ActionFeedbackReading`、`FeedbackDetails`、`FeedbackEditor`、`AdditionalOutcomeTargets`、`FutureDesignResults`、`GoalExecutionResults`、`GoalReview`、`futureTextRules`）在当前工作区被删除；相关职能合并到现有页面、行动卡、编辑器、统一进展流和终态弹窗。不要据旧 Git HEAD 推断它们仍在运行。

## 3. 数据模型与关系

`FutureState.schemaVersion` 当前仍为 `1`。其数组包括 `visions`、`goals`、`items`、`events`、可选的 `practiceRecords` 和 `goalFeedbackRecords`、`revisions`、`closures`、`receipts`；另有可选 `archiveOrigins`。全局 `revision` 用于状态版本控制。行动 `ActionItem` **不在** `FutureState` 中，而在共享 `K.actions`；`readFutureSnapshot()` 将两者读成一个 UI 快照。

```mermaid
flowchart LR
  V[Vision 愿景] -->|visionId| G[Goal 方向/目标]
  G -->|goalId| A[ActionItem 最小步骤]
  G --> E[ProgressEvent 明确成果]
  G --> GF[GoalFeedbackRecord 方向反馈]
  A --> AP[ActionPracticeRecord 行动实践]
  G --> R[GoalRevision / GoalClosure]
  E --> RE[receipt 幂等凭据]
  M[记忆候选显式确认] --> AO[archiveOrigins 来源关系]
  AO --> V
  AO --> G
  AO --> A
```

| 实体 | 关键字段及语义 |
| --- | --- |
| `Vision` | 文本；`active / paused / archived`；对象 `revision`；AI 可见性。 |
| `Goal` | 标题、可选 `visionId`、叙事或数量型 `measurement`、起止日期、标签；`active / paused / completed / ended`；对象 `revision`。 |
| `ActionItem` | 共享行动记录；可选 `goalId`；`pending / active / completed / abandoned` 等状态及对象 `revision`。其完整字段以 `types/models.ts` 为准。 |
| `ProgressEvent` | 用户确认的目标成果；`operationId`、`semanticKey`、来源、`valid / revoked`、替代事件和当时目标版本。 |
| `ActionPracticeRecord` | 行动结果、体感、下一步、可选原则反馈及回存过去的关联；无需目标也可存在。 |
| `GoalFeedbackRecord` | 用户对方向的 `continue / adjust / pause / complete / end` 判断；保留当时标题和版本。 |
| `GoalRevision` / `GoalClosure` | 目标修订前后快照、终态快照及相关成果。 |
| `receipts` | 按操作 ID、内容摘要和事件 ID 保证成果写入幂等。 |
| `archiveOrigins` | 从记忆显式提升为愿景／目标／行动的来源引用及指纹。 |

统一进展流目前分别投影 `practiceRecords`、`goalFeedbackRecords`、仍有效的 `events`，以 `createdAt` 逆序显示日期、推进／阻力／调整及原有结构化字段的简短副文本。**重设计不能只迁移流的 UI 而丢弃原始三类记录或旧量化成果。**

## 4. 仓库命令、事务与安全边界

- `readFutureSnapshot()` 通过 Vault 事务读取 Future 与共享 Actions；锁定时返回空状态和 `protectedVault: true`，这不是可覆盖旧数据的真正空库。
- `saveVision`、`saveGoal`、`saveFutureAction` 写入时校验文本、关联关系及对象版本。新 Goal 从 `active` 开始；已有成果后不能随意改变计量规则。编辑旧目标会留下 `GoalRevision`。
- `setGoalStatus` 校验目标版本；终态前需处理关联的待办／活跃行动，并写入 `GoalClosure`。`recordGoalFeedback` 同样校验版本，按用户决策更新状态和反馈历史；即便调整后仍为 active，也推进版本以阻断并发覆盖。
- `recordActionPractice` 写入行动反馈，但**不会自动制造 Goal 成果事件**。一键推进就是实践记录；目标量化成果须走显式 `recordOutcome`。
- `recordOutcome` 校验 `operationId`、日期、目标版本、计量方式及来源记录访问权；同一操作重复提交且内容相同返回原事件 ID，内容改变则拒绝。
- `deleteVision` 级联删除所含目标及 Future 侧依赖；`deleteGoal`、`deleteFutureAction(s)` 分别删除关联反馈和成果。删除命令校验对象版本，部分还校验全局状态版本。单项反馈／成果有对应删除命令。
- `detachFutureSources` 在来源日记删除的同一事务里断开引用；根据 `retain` 决定仅标记来源已删还是撤销成果，并同步清理 Action 关联来源。
- `saveArchiveDirection` 只响应用户显式确认的记忆提升，来源指纹用于幂等和内容变更冲突检查。
- AI 可见性由页面提交和反馈前的 `useAIVisibilityChoice` 获取，实体可存 `private / allowed` 与授权时间。重构 UI 不得把私密数据默认送给模型，也不得在锁定态把空快照当真实数据写回。
- 表单草稿经 `futureDraftRepository.ts` 的 Vault 存储和 revision 条件写入；锁定态不可读取。重设计编辑器时须保留未提交草稿恢复。

`stateFrom()` 对既有 `schemaVersion: 1` 数据中的缺失 `practiceRecords`／`goalFeedbackRecords` 规范为空数组，并做基本关系验证。历史 `outcomeTargets`、不同反馈类型、量化成果和关联来源需要在读取／展示层兼容，不应通过 UI 重构静默丢弃。

## 5. 测试与验证入口

| 层级 | 当前相关文件 |
| --- | --- |
| 组件 | `features/future/FuturePage.test.tsx`、`FutureEditor.test.tsx`、`FutureProgressStream.test.tsx` |
| 仓库与保护 | `services/futureRepository.test.ts`、`futureDraftRepository.test.ts`、`futureProtection.test.ts`、`futurePrivacy.test.ts` |
| 端到端 | `e2e/future-functional.spec.ts`、`future-mobile-navigation.spec.ts`、`future-privacy.spec.ts`、`future-layout-data.spec.ts`、`future-session.spec.ts`、`future.spec.ts` |

旧 `e2e/future-feedback-hierarchy.spec.ts` 在当前工作区已删除，因为多层反馈页面被合并。本次只做资料归档，**未运行测试**；上表是测试入口，不是通过声明。

## 6. 当前架构张力与待决策问题

以下是基于源码的分析，**不是已经实施的方案**：

1. **设计与反馈的产品边界**：当前三态导航同时承载规划与反馈。若未来要让「设计」只负责编辑、「反馈」只记录行动推进，需要决定三态是二级筛选、详情状态，还是隐藏在列表组织中。
2. **表现层统一与持久层多源**：时间线虽然统一，底层仍区分目标成果、行动实践、方向反馈。这个区分保护了语义和历史兼容，不宜直接合成单表；可以设计稳定的只读投影接口。
3. **Goal 与 Action 双存储**：UI 看起来是一张方向卡，写入常跨 Future 和共享 Actions。保存目标与第一步涉及先后两个命令，架构改造应审视失败时的部分完成体验。
4. **状态与术语映射**：界面叫「方向」「进行中／酝酿中／已归档」，代码仍是 Vision、Goal、Action 及细分终态。需明确「完成」与「停止」在反馈页的语义和可见位置。
5. **旧数据回显**：轻量编辑器默认隐藏测量及附加项，旧量化目标与历史反馈必须仍能查看和编辑，不能因首屏简化而不可达。
6. **私密与锁定态**：任何新查询、进展投影或演示路径都须经 Vault 权限边界；不能绕过私密来源和请求前后的授权复核。

## 7. 给接手 Agent 的阅读顺序与工作约束

先读 `types/future.ts`、`types/models.ts` 的 `ActionItem`，再读 `services/futureDomain.ts` 和 `services/futureRepository.ts`；随后读 `FuturePage.tsx`、`FutureEditor.tsx`、`FutureActionCard.tsx`、`FutureProgressStream.tsx`、`future.css`，最后对照测试。改架构前检查当前 `git status`，因为这些文件包含尚未提交的本地改动。

必须保留：旧 Future 数据与结构化反馈的可读性；Vault 锁定和私密边界；对象及全局 revision 冲突校验；显式用户确认；来源撤权级联；草稿恢复；成果幂等。不要把「行动实践」自动等同于「目标达成」，也不要把统一进展流误认作统一数据库表。


# File: docs/aesthetic-audit-2026-10-25/README.md

# VECTOR 全局审美诊断 · 2026-10-25

## 结论

雾灰冰蓝方向适合 VECTOR。首页已有独特品牌表达；主要短板是内部模块尚未形成一致的阅读、导航和表面系统。优先统一与减法，无需再次换色卡。

本轮只安装技能、诊断并保存证据，没有修改产品代码或推送。评估基于 HEAD 1644f7b 加当前未提交修改，不能仅用该提交重现。

## 方法与覆盖

已安装 frontend-design（anthropics/skills）、web-design-guidelines（vercel-labs/agent-skills）、impeccable（pbakaus/impeccable，4.7.1）。独立视觉评估完成后才综合技术扫描结论。

桌面 1440×1000，手机 390×844。首页为实际入口；此刻、过去、未来、分身用现有 e2e fixture 渲染真实组件与主题 CSS。使用合成草稿、两条记录、600条聊天压力样本，未来为空状态。合成内容的重复不是产品缺陷。本轮不证明实际保存、模型回复或登录可用。

未视觉验证：密码/登录、设置、备份、记忆确认、原则编辑、未来有内容状态；未测动画帧率、完整可访问性、Windows字体、200%缩放。不得把本报告称为全状态验收。

## 独立审美基线 v1

0–4：明显妨碍阅读与操作；5–6：可用但不统一；7–8：方向成立、有明确细节缺口；9–10：跨页面与状态稳定精细。以下为设计判断，非仪器测量；小数只用于固定后续比较。与功能基线分开。

| 维度           | /10 | 理由                                   |
| -------------- | --: | -------------------------------------- |
| 品牌辨识与气质 | 8.0 | E与上升笔触、单入口成立                |
| 色彩与层次     | 7.5 | 主色克制，移动端仍有旧背景残留         |
| 字体与阅读     | 7.0 | 手机正文清楚，桌面行宽与视觉字重待统一 |
| 布局与空间     | 6.8 | 容器嵌套、不同页面内容起点漂移         |
| 跨模块一致性   | 6.3 | tabs、表面与操作形态差异明显           |
| 移动静态适配   | 7.0 | 本次尺寸无横向溢出，局部主题异常       |
| 光影与材质     | 7.6 | 首页笔触有表现力，内部渐变仍抢层次     |

等权均分约7.2/10，仅静态视觉基线。动效不评分。后续保持同尺寸、同fixture、同维度与权重，状态覆盖扩展另列。

## 各模块诊断

- 首页：当前最成熟的品牌表面。保留 E、箭头轮廓、单入口、公式；不继续放大 VECTOR。箭头起笔可减亮，让视线向上。截图没有底部进度条。
- 此刻：编辑空间充足，但手机外卡、编辑框、标签框多层包围。保留宽敞编辑区，约束内部文字行宽，减少一层无操作意义边框。
- 过去：记录与标签可扫读；手机回看选中项有局部蓝紫矩形和下划线叠加。桌面正文行过长，标题与正文的视觉差异不够。
- 未来：空状态三卡清楚但层级同权；手机卡片下方明显背景断层。先修背景，再用轻量层级关系辅助理解；已有内容未检查。
- 分身：桌面聊天阅读宽度较好；双侧导航与多层气泡边框增加分割感。手机长对话可见，但需补验长文段落、键盘与非空输入的发送主次；当前发送禁用，不能据此判定发送一直不显著。
- 沉淀：源码发现主题选择器未覆盖真实原则内容类，需补截图验证，暂不做页面审美评分。

## 三项优先修改及验收

### 1. P1：统一主题和导航

修复过去手机 tabs 蓝紫残留与未来背景断层；同层级 tabs 共用选中语义、间距和颜色。全屏底层统一#10171D，表面#19232C，冰蓝#9CCBDD用于当前状态。

原因：不一致比颜色本身更损害产品完整感。

验收：同一组内容在390px和1440px截图，无意外底块与断层；各模块背景/文字/选中态引用同一组语义变量；层级不同的导航允许不同布局。

### 2. P1：统一正文与容器层级

正文17px/1.8/400、标题500；正文默认字距0。阅读行宽560–680px，编辑外框继续宽敞。此刻减少套框；分身弱化非交互气泡边框，以留白分隔。

原因：VECTOR每天的价值在记录和理解，长时间阅读的舒适性优先于首页装饰。

验收：长中文、短笔记、含列表聊天均检查；computed style符合正文规范；手机无裁切，放大字体仍可操作。截图中“偏粗”只是视觉观察，不能在未测量前认定实际font-weight错误。

### 3. P2：固定品牌字标并精修光影

保留现有E和笔触，用完整SVG字标或受控字体避免平台字形变化。箭头静态银灰、冰蓝只用于上行光影；起笔降低亮度，尖端柔和收尾。已有减少动效支持应保留，考虑明确的关闭动效偏好。

原因：品牌一致性依赖字形、留白与动效节奏，继续增大字体或增加光效会扰乱阅读重心。

验收：macOS/Windows及移动端字标比例一致；实录至少两个动画周期观察接头；开启减少动态效果后保持完整静态画面。未实测前不宣称动画流畅或性能提升。

## 源码补充证据

- styles/theme-v1.css:167 使用 .principle-card**content，而 components/ArchivePrinciplesView.tsx:671 使用 .mobile-principle-card**content。需修正覆盖并消除旧段落样式竞争。
- styles/experiences.css:3068 起仍有原则衬线字体和旧排版规则。检查最终计算样式再更改。
- index.html:8、:64 与 manifest.json:6–7 的浏览器背景色和正式主题不一致；这是源码不一致，不代表已观察到闪屏。
- components/CoverScreen.brush.css:37及components/CoverScreen.tsx:27起，平台字体字母与固定SVG E组合存在跨平台比例风险。
- 首页无限动效已支持reduced-motion，不应重复报缺失。

## 工具结果与局限

Impeccable引擎0.1.17安装成功，detect components styles --json完成，退出码2表示发现问题。仅返回3条常见字体警告（Helvetica、Inter），这些是风格启发，不是客观缺陷；用户已明确选择Inter与系统中文字体，应保留，不能为消除告警更换字体。扫描范围不是完整仓库，不能据此宣称没有其他问题。

可访问性、性能与完整交互缺乏足够测量，本轮不编造技术分。完整技术证据见technical-audit.md，原始结果见detector.json。

## 页面证据

| 页面 | 桌面                   | 手机                      |
| ---- | ---------------------- | ------------------------- |
| 首页 | [截图](web-home.png)   | [截图](mobile-home.png)   |
| 此刻 | [截图](web-now.png)    | [截图](mobile-now.png)    |
| 过去 | [截图](web-past.png)   | [截图](mobile-past.png)   |
| 未来 | [截图](web-future.png) | [截图](mobile-future.png) |
| 分身 | [截图](web-avatar.png) | [截图](mobile-avatar.png) |


# File: docs/aesthetic-audit-2026-10-25/technical-audit.md

# VECTOR independent technical aesthetic audit (Assessment B)

Scope: read-only source review; no product code changes. Parent owns visual assessment. No browser performance, full accessibility compliance, or responsive pass asserted here.

## Installation / tool execution

- Read installed web-design-guidelines skill and fetched fresh upstream Vercel command.md successfully.
- Impeccable launcher initially failed because engine cache directory could not be created under sandbox. Fallback was explicitly communicated. Parent confirmed install authorization; reran with escalation and installed engine 0.1.17 successfully. CLI help and detector now work.
- Ran `impeccable detect components styles --json`; completed exit 2 (findings), not operational failure. Output: `/private/tmp/vector-aesthetic-detector.json`.
- Detector returns exactly 3 overused-font warnings: CoverScreen.brush.css:10 and :37 Helvetica, entrance-theme.css:6 Inter. These are style heuristics, NOT objective failures. Do not replace user's explicitly chosen Inter/system Chinese merely to satisfy detector. Cover glyph consistency deserves separate treatment below.
- No skill slug installation attempted in this subtask; parent installed the skills. No overlay command was run in this subtask. No overlay was injected; nothing to clean from app. Only temporary audit artifacts created. Engine installed outside repo as authorized.

## High-confidence findings

1. Typography theme selector misses actual principle content. `styles/theme-v1.css:167` targets `.principle-card__content`, while `components/ArchivePrinciplesView.tsx:671` uses `.mobile-principle-card__content`. Actual p at :678 carries text-sm/leading-relaxed/tracking-wide. Desktop legacy override `styles/experiences.css:3068–3074` sets serif, 17–19px, 450, tracking .01em, line1.7, so the agreed 17px/1.8 sans-serif standard does not reliably cover this module. Fix actual text selector and consolidate direct paragraph styles, validate mobile + desktop computed style. P1 consistency/readability.
2. Browser-shell colors disagree with chosen theme. `index.html:8` theme-color #050b14; `index.html:64` critical body background #030303. `manifest.json:6–7` background #030303/theme #0a0f1e. Actual theme page #10171d. Align browser chrome/PWA/critical background. P2. This confirms color mismatch, not an observed flash.
3. Brand wordmark combines platform-dependent Helvetica Neue/Arial letters with fixed SVG E. `components/CoverScreen.tsx:27–33`, `components/CoverScreen.brush.css:37,44–48`. E geometry stays fixed while glyph metrics and stroke change with font availability. Recommend one outlined SVG wordmark retaining E or a bundled brand font + verified E metrics. P2 cross-platform identity risk; Windows not visually tested.
4. Cover animation runs indefinitely with no explicit pause control: `components/CoverScreen.brush.css:139` 4s infinite, CoverScreen.tsx has no pause. Reduced-motion IS supported at CSS:212–224, so do not claim missing. Vercel rule for autoplay lasting >5sec suggests pause/stop/hide; preserve user-requested upward light but provide global motion choice or discreet pause if adopted. P2 improvement, not measured performance issue.
5. Cover image `components/CoverScreen.tsx:50` has no intrinsic width/height. It is absolutely positioned and hence normal-flow CLS impact limited. Add source intrinsic dimensions for reliable predecode art/mask geometry. P3; no measured layout shift claim.

## Existing strengths verified

- `styles/theme-v1.css:1–29` chosen palette and semantic aliases; :31–43 dark color-scheme.
- :160–176 explicit body writing 17px/1.8/400, :179 override now editor; :196–198 focus ring; :200–228 dark-text ice-blue primary actions; :240–243 reading width680px.
- `components/AppMotionConfig.tsx` and `hooks/useMotionPreference.ts` respect OS reduced motion; App.tsx wraps application.
- Cover native entry button and accessible VECTOR h1; decorative SVG hidden; viewport permits zoom.
- Existing cover has no progressbar. Do not repeat historic issue.

## Interpretation

The global design direction is coherent; the most useful technical improvement is consolidating real component selectors and removing overlapping legacy typography, rather than changing palette again. Detector's generic anti-font warnings should be overruled by product design intent. Performance/responsive scores require parent visual/browser evidence. Principles editor has many cascading rules (experiences.css ~2180–3800); inspect computed styles before asserting which heading rule wins.
