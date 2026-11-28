# VECTOR 当前仓库只读审计素材

- 取证日期：2026-11-28；工作树：`/Users/leeyto/Documents/T0 -vector（矢量人生经验进化系统）/.latest/vector-github`。
- 当前分支：`分身修改版`；HEAD：`002dad385fbfb3cb84facf970b2dc2a1ec3b8a11`；Git porcelain 项数：45。本报告依据未提交改动在内的本地工作树，不等同于远端版本。
- 取证方法：文件路径与一基行号直接对应当前工作树。文档陈述仅代表当时文档主张；运行时代码与当前构建优先。未执行在线模型评测与端到端压测，不能据静态证据声称实测通过。
- 范围：排除 `dist/`、`node_modules/`、截图与二进制内容的代码引用；构建产物单独统计。下列摘录保持原行号，截取长度受控，读者可在对应文件继续核查。

# PART 2：工程、安全、商业化与迁移

## 0. 仓库目录与构建配置

一级/二级目录统计：代码行数仅计 `.ts/.tsx/.js/.mjs/.css/.json/.html`；排除构建、依赖、截图和设计源目录。

|目录|文件数|代码行数|字节数|
|---|---:|---:|---:|
|`(root)`|37|34014|1579579|
|`components/cover`|5|806|25986|
|`components/onboarding`|3|236|6957|
|`components/silk`|8|106|7955|
|`docs/aesthetic-audit-2026-10-25`|13|34|1284315|
|`docs/architecture`|2|0|31837|
|`docs/archive`|2|0|110733|
|`docs/current`|4|0|30674|
|`docs/testing`|26|0|1051720|
|`e2e/visual.spec.ts-snapshots`|4|0|1268182|
|`evals/avatar`|6|745|32420|
|`features/avatar`|4|510|16610|
|`features/demo`|5|175|24597|
|`features/future`|11|571|47412|
|`features/mobile`|16|2204|84817|
|`features/now`|74|15360|561755|
|`i18n/locales`|7|2753|125668|
|`public/assets`|4|0|2530896|
|`public/models`|6|21323|24451615|
|`services/account`|14|1918|78851|
|`supabase/migrations`|2|0|5627|

### `package.json`（129 行；4561 B）

```text
package.json:1: {
package.json:2:   "name": "vector-life-design-guide",
package.json:3:   "private": true,
package.json:4:   "version": "1.1.0",
package.json:5:   "description": "Local-first VECTOR life design journal with explicit AI consent, optional protection for selected local data, and encrypted backups.",
package.json:6:   "license": "MIT",
package.json:7:   "author": "VECTOR Life Design Guide contributors",
package.json:8:   "repository": {
package.json:9:     "type": "git",
package.json:10:     "url": "git+https://github.com/ml18290620463-afk/vector-life-design-guide.git"
package.json:11:   },
package.json:12:   "homepage": "https://github.com/ml18290620463-afk/vector-life-design-guide#readme",
package.json:13:   "type": "module",
package.json:14:   "scripts": {
package.json:15:     "dev": "tsx server.ts",
package.json:16:     "build": "vite build",
package.json:17:     "preview": "vite preview",
package.json:18:     "lint": "eslint . --max-warnings=0",
package.json:19:     "lint:fix": "eslint . --fix",
package.json:20:     "format": "prettier --write .",
package.json:21:     "format:check": "prettier --check .",
package.json:22:     "typecheck": "tsc --noEmit",
package.json:23:     "test": "vitest run",
package.json:24:     "test:e2e": "playwright test",
package.json:25:     "test:coverage": "vitest run --coverage",
package.json:26:     "i18n:diff": "tsx scripts/i18n-diff.ts",
package.json:27:     "lint:tokens": "node scripts/lint-tokens.mjs",
package.json:28:     "bench:argon2": "tsx scripts/argon2-bench.ts",
package.json:29:     "bench:past-search": "tsx scripts/past-search-bench.ts",
package.json:30:     "audit:lighthouse": "node scripts/lighthouse-audit.mjs",
package.json:31:     "audit:lighthouse:soft": "node scripts/lighthouse-audit.mjs --no-fail",
package.json:32:     "license:mint": "node scripts/dev-mint-license.mjs",
package.json:33:     "billing:smoke-bootstrap": "node scripts/billing-smoke-bootstrap.mjs",
package.json:34:     "storybook": "storybook dev -p 6006",
package.json:35:     "build-storybook": "storybook build -o storybook-static",
package.json:36:     "prepare": "husky",
package.json:37:     "test:e2e:core": "playwright test e2e/now-functional.spec.ts e2e/past-functional.spec.ts e2e/future-functional.spec.ts --project=chromium --workers=1",
package.json:38:     "test:e2e:experience": "playwright test e2e/experience-layout.spec.ts e2e/a11y.spec.ts --project=chromium --workers=1",
package.json:39:     "preview:stable": "VECTOR_SERVE_BUILD=1 HOST=0.0.0.0 PORT=3009 tsx server.ts",
package.json:40:     "audit:resources": "node scripts/resource-budget.mjs"
package.json:41:   },
package.json:42:   "lint-staged": {
package.json:43:     "*.{ts,tsx,js,mjs}": [
package.json:44:       "eslint --fix --max-warnings=0 --no-warn-ignored",
package.json:45:       "prettier --write"
package.json:46:     ],
package.json:47:     "*.{md,json,yml,yaml,css,html,cjs}": [
package.json:48:       "prettier --write"
package.json:49:     ]
package.json:50:   },
package.json:51:   "engines": {
package.json:52:     "node": ">=20"
package.json:53:   },
package.json:54:   "dependencies": {
package.json:55:     "@fontsource/inter": "^5.2.8",
package.json:56:     "@fontsource/jetbrains-mono": "^5.2.8",
package.json:57:     "@google/genai": "^1.50.1",
package.json:58:     "@huggingface/transformers": "^4.2.0",
package.json:59:     "@noble/ed25519": "^3.1.0",
package.json:60:     "@noble/hashes": "^2.2.0",
package.json:61:     "@sentry/node": "^10.51.0",
package.json:62:     "@sentry/react": "^10.50.0",
package.json:63:     "@tailwindcss/vite": "^4.2.2",
package.json:64:     "@tanstack/react-virtual": "^3.13.24",
package.json:65:     "cmdk": "^1.1.1",
package.json:66:     "express": "^5.2.1",
package.json:67:     "express-rate-limit": "^8.4.1",
package.json:68:     "helmet": "^8.1.0",
package.json:69:     "https-proxy-agent": "^7.0.6",
package.json:70:     "idb-keyval": "^6.2.2",
package.json:71:     "lucide-react": "^1.7.0",
package.json:72:     "modern-screenshot": "^4.7.0",
package.json:73:     "motion": "^12.38.0",
package.json:74:     "p5": "^2.3.0",
package.json:75:     "qrcode-svg": "^1.1.0",
package.json:76:     "react": "^19.2.3",
package.json:77:     "react-dom": "^19.2.3",
package.json:78:     "react-markdown": "^10.1.0",
package.json:79:     "react-pdf": "^10.4.1",
package.json:80:     "stripe": "^22.1.0",
package.json:81:     "tailwindcss": "^4.2.2",
package.json:82:     "tsx": "^4.21.0",
package.json:83:     "web-vitals": "^4.2.4",
package.json:84:     "zustand": "^5.0.12"
package.json:85:   },
package.json:86:   "devDependencies": {
package.json:87:     "@axe-core/playwright": "^4.11.3",
package.json:88:     "@commitlint/cli": "^19.8.1",
package.json:89:     "@commitlint/config-conventional": "^19.8.1",
package.json:90:     "@eslint/js": "^9.39.4",
package.json:91:     "@playwright/test": "^1.59.1",
package.json:92:     "@storybook/addon-a11y": "^10.3.6",
package.json:93:     "@storybook/addon-themes": "^10.3.6",
package.json:94:     "@storybook/react-vite": "^10.3.6",
package.json:95:     "@testing-library/jest-dom": "^6.9.1",
package.json:96:     "@testing-library/react": "^16.3.2",
package.json:97:     "@types/node": "^22.14.0",
package.json:98:     "@types/p5": "^1.7.7",
package.json:99:     "@types/qrcode-svg": "^1.1.5",
package.json:100:     "@types/react": "^19.2.14",
package.json:101:     "@types/react-dom": "^19.2.3",
package.json:102:     "@types/supertest": "^7.2.0",
package.json:103:     "@vitejs/plugin-react": "^5.0.0",
package.json:104:     "@vitest/coverage-v8": "^4.1.5",
package.json:105:     "chrome-launcher": "^1.2.1",
package.json:106:     "eslint": "^9.39.4",
package.json:107:     "eslint-config-prettier": "^9.1.2",
package.json:108:     "eslint-plugin-jsx-a11y": "^6.10.2",
package.json:109:     "eslint-plugin-react": "^7.37.5",
package.json:110:     "eslint-plugin-react-hooks": "^5.2.0",
package.json:111:     "eslint-plugin-unused-imports": "^4.4.1",
package.json:112:     "fake-indexeddb": "^6.2.5",
package.json:113:     "globals": "^15.15.0",
package.json:114:     "happy-dom": "^20.9.0",
package.json:115:     "hash-wasm": "^4.12.0",
package.json:116:     "husky": "^9.1.7",
package.json:117:     "lighthouse": "^13.2.0",
package.json:118:     "lint-staged": "^15.5.2",
package.json:119:     "prettier": "^3.8.3",
package.json:120:     "storybook": "^10.3.6",
package.json:121:     "supertest": "^7.2.2",
package.json:122:     "typescript": "~5.8.2",
package.json:123:     "typescript-eslint": "^8.59.1",
package.json:124:     "vite": "^6.2.0",
package.json:125:     "vite-plugin-pwa": "^1.2.0",
package.json:126:     "vitest": "^4.1.5",
package.json:127:     "workbox-window": "^7.4.0"
package.json:128:   }
package.json:129: }
```

### `vite.config.ts`（237 行；9372 B）

```text
vite.config.ts:1: import path from 'path';
vite.config.ts:2: import { realpathSync } from 'node:fs';
vite.config.ts:3: import { fileURLToPath } from 'node:url';
vite.config.ts:4: import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite';
vite.config.ts:5: import react from '@vitejs/plugin-react';
vite.config.ts:6: import tailwindcss from '@tailwindcss/vite';
vite.config.ts:7: import { VitePWA } from 'vite-plugin-pwa';
vite.config.ts:8: 
vite.config.ts:9: const __dirname = path.dirname(fileURLToPath(import.meta.url));
vite.config.ts:10: 
vite.config.ts:11: export default defineConfig(({ mode }) => {
vite.config.ts:12:   const buildInfo = {
vite.config.ts:13:     revision: '0b135be4f1fd21ad7fb472126ab30e8139254178',
vite.config.ts:14:     branch: 'main + local final changes',
vite.config.ts:15:     builtAt: new Date().toISOString(),
vite.config.ts:16:     modified: true,
vite.config.ts:17:     edition: 'p0-p2-20261123',
vite.config.ts:18:   };
vite.config.ts:19:   const env = loadEnv(mode, '.', '');
vite.config.ts:20:   const devPort = Number(env.VITE_DEV_PORT || env.PORT || 3000);
vite.config.ts:21:   const hmrPort = Number(env.VITE_HMR_PORT || 24678);
vite.config.ts:22:   return {
vite.config.ts:23:     server: {
vite.config.ts:24:       // Worktrees may share dependencies through a node_modules symlink.
vite.config.ts:25:       fs: {
vite.config.ts:26:         allow: [searchForWorkspaceRoot(process.cwd()), realpathSync('node_modules')],
vite.config.ts:27:       },
vite.config.ts:28:       port: Number.isFinite(devPort) ? devPort : 3000,
vite.config.ts:29:       host: env.VITE_DEV_HOST || '127.0.0.1',
vite.config.ts:30:       hmr: {
vite.config.ts:31:         port: Number.isFinite(hmrPort) ? hmrPort : 24678,
vite.config.ts:32:       },
vite.config.ts:33:     },
vite.config.ts:34:     build: {
vite.config.ts:35:       manifest: true,
vite.config.ts:36:       // Production assets omit source maps to keep the downloadable bundle small.
vite.config.ts:37:       sourcemap: false,
vite.config.ts:38:       rollupOptions: {
vite.config.ts:39:         output: {
vite.config.ts:40:           manualChunks(id) {
vite.config.ts:41:             if (!id.includes('node_modules')) return;
vite.config.ts:42: 
vite.config.ts:43:             if (id.includes('react-pdf') || id.includes('pdfjs-dist')) {
vite.config.ts:44:               return 'pdf';
vite.config.ts:45:             }
vite.config.ts:46: 
vite.config.ts:47:             if (id.includes('motion')) {
vite.config.ts:48:               return 'motion';
vite.config.ts:49:             }
vite.config.ts:50: 
vite.config.ts:51:             if (id.includes('lucide-react')) {
vite.config.ts:52:               return 'icons';
vite.config.ts:53:             }
vite.config.ts:54: 
vite.config.ts:55:             if (id.includes('zustand') || id.includes('@tanstack/react-virtual')) {
vite.config.ts:56:               return 'data';
vite.config.ts:57:             }
vite.config.ts:58: 
vite.config.ts:59:             if (
vite.config.ts:60:               id.includes('/react/') ||
vite.config.ts:61:               id.includes('/react-dom/') ||
vite.config.ts:62:               id.includes('/scheduler/')
vite.config.ts:63:             ) {
vite.config.ts:64:               return 'react';
vite.config.ts:65:             }
vite.config.ts:66:           },
vite.config.ts:67:         },
vite.config.ts:68:       },
vite.config.ts:69:     },
vite.config.ts:70:     plugins: [
vite.config.ts:71:       {
vite.config.ts:72:         name: 'vector-build-identity',
vite.config.ts:73:         generateBundle() {
vite.config.ts:74:           this.emitFile({
vite.config.ts:75:             type: 'asset',
vite.config.ts:76:             fileName: 'build-info.json',
vite.config.ts:77:             source: JSON.stringify(buildInfo, null, 2),
vite.config.ts:78:           });
vite.config.ts:79:         },
vite.config.ts:80:       },
vite.config.ts:81:       react(),
vite.config.ts:82:       tailwindcss(),
vite.config.ts:83:       // Phase 4.5 §D — hoist the bundled `<link rel="stylesheet">`
vite.config.ts:84:       // to ABOVE the `<script type="module">` tag in <head>. Vite
vite.config.ts:85:       // default emits the stylesheet AFTER the entry script +
vite.config.ts:86:       // every `<link rel="modulepreload">`, which can push the
vite.config.ts:87:       // render-blocking CSS dispatch past the FCP critical path
vite.config.ts:88:       // on slow networks. Moving the stylesheet up lets the
vite.config.ts:89:       // browser's preload scanner see it first and prioritise
vite.config.ts:90:       // the request.
vite.config.ts:91:       //
vite.config.ts:92:       // Behaviour: no-op when no production `<link rel="stylesheet">`
vite.config.ts:93:       // is present (e.g. the dev server, where HMR injects CSS
vite.config.ts:94:       // via JS).
vite.config.ts:95:       {
vite.config.ts:96:         name: 'vector-hoist-stylesheet',
vite.config.ts:97:         enforce: 'post',
vite.config.ts:98:         transformIndexHtml(html) {
vite.config.ts:99:           const styleLinkRe = /<link rel="stylesheet"[^>]*>/;
vite.config.ts:100:           const styleLinkMatch = html.match(styleLinkRe);
vite.config.ts:101:           if (!styleLinkMatch) return html;
vite.config.ts:102:           const styleLink = styleLinkMatch[0];
vite.config.ts:103:           // Remove the original occurrence (and a trailing newline
vite.config.ts:104:           // if any) and re-insert directly before the entry script.
vite.config.ts:105:           const withoutOriginal = html.replace(
vite.config.ts:106:             new RegExp(`\\n?\\s*${styleLink.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
vite.config.ts:107:             '',
vite.config.ts:108:           );
vite.config.ts:109:           return withoutOriginal.replace(
vite.config.ts:110:             /(<script type="module"[^>]*><\/script>)/,
vite.config.ts:111:             `${styleLink}\n    $1`,
vite.config.ts:112:           );
vite.config.ts:113:         },
vite.config.ts:114:       },
vite.config.ts:115:       // Phase 4 §W3.2 — PWA service worker via Workbox.
vite.config.ts:116:       //
vite.config.ts:117:       // Strategy: precache the app shell (every hashed JS/CSS asset
vite.config.ts:118:       // emitted by Vite + the icons + manifest) and runtime-cache the
vite.config.ts:119:       // OpenRouter / Gemini upstream responses with a network-first
vite.config.ts:120:       // policy. The buffered + streaming Morning Star endpoints stay
vite.config.ts:121:       // network-first because:
vite.config.ts:122:       //   - The output is JSON the user reasonably expects to be fresh
vite.config.ts:123:       //   - SSE responses must NOT be cached (would reread stale tokens)
vite.config.ts:124:       //
vite.config.ts:125:       // `registerType: 'prompt'` opens the door for an "update available"
vite.config.ts:126:       // banner later without forcing every user to reload silently the
vite.config.ts:127:       // moment a new build ships. We don't render that banner yet —
vite.config.ts:128:       // Workbox calls `useRegisterSW` from the existing PWA install
vite.config.ts:129:       // banner hook so adding the prompt is a one-liner when we're
vite.config.ts:130:       // ready.
vite.config.ts:131:       VitePWA({
vite.config.ts:132:         registerType: 'prompt',
vite.config.ts:133:         injectRegister: 'auto',
vite.config.ts:134:         // We already have a hand-crafted manifest.json checked in
vite.config.ts:135:         // alongside richer iconography; keep it as the source of truth
vite.config.ts:136:         // so the plugin doesn't generate a competing one.
vite.config.ts:137:         manifest: false,
vite.config.ts:138:         workbox: {
vite.config.ts:139:           importScripts: ['/sw-cache-cleanup.js'],
vite.config.ts:140:           globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff,woff2}'],
vite.config.ts:141:           // Don't precache .map files (we already strip them post-build
vite.config.ts:142:           // for production but local dev shouldn't pre-cache them either).
vite.config.ts:143:           globIgnores: [
vite.config.ts:144:             '**/*.map',
vite.config.ts:145:             '**/RibbonFabric-*.js',
vite.config.ts:146:             '**/RibbonCurrent-*.js',
vite.config.ts:147:             '**/SpaceTimeBackground-*.js',
vite.config.ts:148:           ],
vite.config.ts:149:           // Default 2 MiB is too small for the pdf.js + react chunks.
vite.config.ts:150:           // Bump to 4 MiB so warmstart actually works without warnings.
vite.config.ts:151:           maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
vite.config.ts:152:           // SPA fallback: serve index.html for any in-app navigation
vite.config.ts:153:           // request the SW intercepts (so the app shell renders even
vite.config.ts:154:           // when offline + the user clicks a deep link).
vite.config.ts:155:           navigateFallback: '/index.html',
vite.config.ts:156:           // Don't try to fallback to the SPA shell for /api/* requests
vite.config.ts:157:           // — those need to fail fast so the React layer can surface
vite.config.ts:158:           // an offline state instead of getting a fake 200.
vite.config.ts:159:           navigateFallbackDenylist: [/^\/api\//],
vite.config.ts:160:           runtimeCaching: [
vite.config.ts:161:             // Account and API responses must never persist in a runtime cache.
vite.config.ts:162:             {
vite.config.ts:163:               urlPattern: /\/api\//,
vite.config.ts:164:               handler: 'NetworkOnly',
vite.config.ts:165:             },
vite.config.ts:166: 
vite.config.ts:167:             // The local semantic model is intentionally lazy: it must not
vite.config.ts:168:             // inflate first-install precache, but once used it should remain
vite.config.ts:169:             // available offline without contacting a third-party CDN.
vite.config.ts:170:             {
vite.config.ts:171:               urlPattern: /(?:\/models\/|\/assets\/ort-wasm-simd-threaded[^/]*\.(?:mjs|wasm)$)/,
vite.config.ts:172:               handler: 'CacheFirst',
vite.config.ts:173:               options: {
vite.config.ts:174:                 cacheName: 'vector-local-semantic-model',
vite.config.ts:175:                 expiration: {
vite.config.ts:176:                   maxEntries: 16,
vite.config.ts:177:                   maxAgeSeconds: 60 * 60 * 24 * 365,
vite.config.ts:178:                 },
vite.config.ts:179:               },
vite.config.ts:180:             },
vite.config.ts:181:             // Same-origin static assets the dev server / SSR might
vite.config.ts:182:             // produce (the precache covers most production assets).
vite.config.ts:183:             {
vite.config.ts:184:               urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|ico|woff2?)$/i,
vite.config.ts:185:               handler: 'CacheFirst',
vite.config.ts:186:               options: {
vite.config.ts:187:                 cacheName: 'vector-static-assets',
vite.config.ts:188:                 expiration: {
vite.config.ts:189:                   maxEntries: 64,
vite.config.ts:190:                   maxAgeSeconds: 60 * 60 * 24 * 30,
vite.config.ts:191:                 },
vite.config.ts:192:               },
vite.config.ts:193:             },
vite.config.ts:194:             // OpenRouter + Gemini are NEVER cached — fresh tokens.
vite.config.ts:195:             // Listed explicitly so any future runtime-cache regression
vite.config.ts:196:             // doesn't accidentally start serving stale AI responses.
vite.config.ts:197:             {
vite.config.ts:198:               urlPattern: ({ url }) =>
vite.config.ts:199:                 url.hostname.endsWith('openrouter.ai') || url.hostname.endsWith('googleapis.com'),
vite.config.ts:200:               handler: 'NetworkOnly',
vite.config.ts:201:               options: { cacheName: 'vector-ai-no-cache' },
vite.config.ts:202:             },
vite.config.ts:203:           ],
vite.config.ts:204:         },
vite.config.ts:205:         devOptions: {
vite.config.ts:206:           // Disabled by default — registering a SW in dev confuses HMR
vite.config.ts:207:           // and causes hard-to-debug stale-asset warnings. Set
vite.config.ts:208:           // `VITE_PWA_DEV=1` to opt in for manual offline testing.
vite.config.ts:209:           enabled: process.env.VITE_PWA_DEV === '1',
vite.config.ts:210:           type: 'module',
vite.config.ts:211:         },
vite.config.ts:212:       }),
vite.config.ts:213:     ],
vite.config.ts:214:     define: {
vite.config.ts:215:       __VECTOR_BUILD__: JSON.stringify(buildInfo),
vite.config.ts:216:       'process.env.API_KEY': 'undefined',
vite.config.ts:217:       'process.env.GEMINI_API_KEY': 'undefined',
vite.config.ts:218:       'process.env.SENTRY_DSN': JSON.stringify(env.SENTRY_DSN || ''),
vite.config.ts:219:       // Phase 4 §W1.5 — surface the Sentry release tag (typically the
vite.config.ts:220:       // commit SHA injected by CI) so the runtime SDK can match
vite.config.ts:221:       // exceptions to the sourcemaps the CI step uploaded.
vite.config.ts:222:       // Reads from process.env (NOT vite's loadEnv) because CI sets
vite.config.ts:223:       // these as workflow `env:` vars, not via .env files.
vite.config.ts:224:       'process.env.SENTRY_RELEASE': JSON.stringify(
vite.config.ts:225:         process.env.SENTRY_RELEASE || process.env.GITHUB_SHA || process.env.COMMIT_SHA || '',
vite.config.ts:226:       ),
vite.config.ts:227:       'process.env.SENTRY_ENV': JSON.stringify(
vite.config.ts:228:         process.env.SENTRY_ENV || (mode === 'production' ? 'production' : 'development'),
vite.config.ts:229:       ),
vite.config.ts:230:     },
vite.config.ts:231:     resolve: {
vite.config.ts:232:       alias: {
vite.config.ts:233:         '@': path.resolve(__dirname, '.'),
vite.config.ts:234:       },
vite.config.ts:235:     },
vite.config.ts:236:   };
vite.config.ts:237: });
```

### 当前 `dist/` 文件事实

- `dist/` 存在：True；总字节数：69446302。
- `*.js.map`：0 个。
- `*.onnx`：1 个；`dist/models/Xenova/bge-small-zh-v1.5/onnx/model_quantized.onnx` 24010842 B。
- `*.wasm`：2 个；`dist/assets/ort-wasm-simd-threaded.asyncify-DMmc6YqF.wasm` 23567050 B；`dist/assets/ort-wasm-simd-threaded-DG5OvNve.wasm` 12942611 B。
- `index-*.css`：1 个；`dist/assets/index-dq2O6OtX.css` 507256 B。

## 0.1 资源打包与 CSS 来源

### `index.css`（11055 行；279058 B）

```text
index.css:1: @import 'tailwindcss';
index.css:2: 
index.css:40:  */
index.css:41: @import '@fontsource/inter/latin-400.css';
index.css:42: @import '@fontsource/inter/latin-500.css';
index.css:43: @import '@fontsource/inter/latin-600.css';
index.css:44: @import '@fontsource/inter/latin-700.css';
index.css:45: @import '@fontsource/jetbrains-mono/latin-400.css';
index.css:46: @import '@fontsource/jetbrains-mono/latin-500.css';
index.css:47: @import '@fontsource/jetbrains-mono/latin-700.css';
index.css:48: 
index.css:192: .now-avatar-understanding__head span {
index.css:193:   font-size: 0.7rem;
index.css:194:   letter-spacing: 0.08em;
[本文件摘录限长；请按所列行号核对原文件。]
```

### `styles/experiences.css`（4012 行；116807 B）

```text
styles/experiences.css:46:   color: var(--experience-accent);
styles/experiences.css:47:   font-size: 28px;
styles/experiences.css:48:   font-weight: 300;
styles/experiences.css:50: .desktop-main-nav__brand span {
styles/experiences.css:51:   font-size: 13px;
styles/experiences.css:52:   letter-spacing: 3px;
styles/experiences.css:69:   gap: 5px;
styles/experiences.css:70:   font-size: 15px;
styles/experiences.css:71: }
styles/experiences.css:72: .desktop-main-nav__item small {
styles/experiences.css:73:   font-size: 11px;
styles/experiences.css:74:   line-height: 1.5;
styles/experiences.css:131: .desktop-workspace .future-design-summary-header h2 {
[本文件摘录限长；请按所列行号核对原文件。]
```

### `features/future/future.css`（2 行；4889 B）

```text
features/future/future.css:1: .future-page{width:min(980px,100%);margin:0 auto;padding:clamp(24px,4vw,56px) 24px 96px;color:var(--ink-1,#182236)}
[本文件摘录限长；请按所列行号核对原文件。]
```

### `components/cover/cover.css`（288 行；6821 B）

```text
components/cover/cover.css:50:   color: var(--vector-brand-ink, #103967);
components/cover/cover.css:51:   font-size: clamp(12px, 1.15vw, 22px);
components/cover/cover.css:52:   letter-spacing: 0.08em;
components/cover/cover.css:80:   font-family: 'Songti SC', 'Noto Serif CJK SC', 'Noto Serif SC', 'Source Han Serif SC', 'STSong', 'SimSun', serif;
components/cover/cover.css:81:   font-size: clamp(19px, 1.75vw, 34px);
components/cover/cover.css:82:   font-weight: 400;
components/cover/cover.css:108:   font: inherit;
components/cover/cover.css:109:   font-size: clamp(16px, 1.2vw, 23px);
components/cover/cover.css:110:   letter-spacing: 0.12em;
[本文件摘录限长；请按所列行号核对原文件。]
```

### `services/semanticEmbedding.worker.ts`（92 行；2785 B）

```text
services/semanticEmbedding.worker.ts:1: import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
services/semanticEmbedding.worker.ts:2: 
services/semanticEmbedding.worker.ts:3: const MODEL_ID = 'Xenova/bge-small-zh-v1.5';
services/semanticEmbedding.worker.ts:4: 
services/semanticEmbedding.worker.ts:21: 
services/semanticEmbedding.worker.ts:22: env.allowRemoteModels = false;
services/semanticEmbedding.worker.ts:23: env.allowLocalModels = true;
services/semanticEmbedding.worker.ts:24: env.localModelPath = '/models/';
services/semanticEmbedding.worker.ts:25: const isSafari =
[本文件摘录限长；请按所列行号核对原文件。]
```

### `services/semanticEmbeddingClient.ts`（77 行；2490 B）

指定主题未检出；需结合调用处核对。

### `scripts/resource-budget.mjs`（58 行；2788 B）

```text
scripts/resource-budget.mjs:1: import { readFileSync, readdirSync, statSync } from 'node:fs';
scripts/resource-budget.mjs:2: import { join } from 'node:path';
scripts/resource-budget.mjs:3: import { gzipSync } from 'node:zlib';
scripts/resource-budget.mjs:4: 
scripts/resource-budget.mjs:6: const manifest = JSON.parse(readFileSync(join(root, '.vite/manifest.json'), 'utf8'));
scripts/resource-budget.mjs:7: const budget = JSON.parse(readFileSync('resource-budget.json', 'utf8'));
scripts/resource-budget.mjs:8: const initial = new Set();
scripts/resource-budget.mjs:19: for (const [key, item] of Object.entries(manifest)) if (item.isEntry) visit(key);
[本文件摘录限长；请按所列行号核对原文件。]
```

### 源码文件体量前十（排除测试、文档、构建）

|路径|字节|行数|
|---|---:|---:|
|`index.css`|279058|11055|
|`styles/experiences.css`|116807|4012|
|`components/ArchivePrinciplesView.tsx`|41781|940|
|`services/futureRepository.ts`|41173|1052|
|`features/now/components/AvatarChatPage.tsx`|38934|1011|
|`features/now/components/avatarGuidance.css`|38887|1633|
|`hooks/useDiaryData.ts`|31408|942|
|`services/avatarOntologyStore.ts`|25975|642|
|`services/vaultBackup.ts`|25391|644|
|`features/now/components/AvatarModelSettings.tsx`|24147|596|

## 4. 架构、状态与测试边界

### `docs/phase-5-architecture.md`（409 行；21695 B）

```text
docs/phase-5-architecture.md:1: # Phase 5 — Architecture decision document
docs/phase-5-architecture.md:2: 
docs/phase-5-architecture.md:24: 
docs/phase-5-architecture.md:25: ## 1 · The five locked-in decisions
docs/phase-5-architecture.md:26: 
docs/phase-5-architecture.md:34: 
docs/phase-5-architecture.md:35: ### 1.1 · Why Stripe
docs/phase-5-architecture.md:36: 
docs/phase-5-architecture.md:57: 
docs/phase-5-architecture.md:58: ### 1.2 · Why 3 tiers
docs/phase-5-architecture.md:59: 
docs/phase-5-architecture.md:82: 
docs/phase-5-architecture.md:83: ### 1.3 · Why monthly quota (vs feature-gate / credits)
docs/phase-5-architecture.md:84: 
docs/phase-5-architecture.md:100: Why a 30-day rolling window vs calendar month: rolling window
[本文件摘录限长；请按所列行号核对原文件。]
```

### `stores/appStore.ts`（84 行；3268 B）

```text
stores/appStore.ts:4: import { AppState, DiaryEntry, Language, Theme } from '../types';
stores/appStore.ts:5: import { AppStorageKeys } from '../services/appSettings';
stores/appStore.ts:6: import { getStoredString, setStoredString } from '../services/browserStorage';
stores/appStore.ts:7: import { canTransitionAppState } from '../services/appStateMachine';
stores/appStore.ts:9: 
stores/appStore.ts:10: interface AppStore {
stores/appStore.ts:11:   appState: AppState;
stores/appStore.ts:33:   const revision = 'cold-white-v1';
stores/appStore.ts:34:   const migrated = getStoredString(AppStorageKeys.themeRevision) === revision;
stores/appStore.ts:35:   const theme: Theme =
stores/appStore.ts:36:     migrated && getStoredString(AppStorageKeys.theme) === 'dark' ? 'dark' : 'light';
[本文件摘录限长；请按所列行号核对原文件。]
```

### `server.ts`（634 行；23996 B）

```text
server.ts:8: import path from 'path';
server.ts:9: import { existsSync, readFileSync } from 'node:fs';
server.ts:10: import { randomUUID } from 'node:crypto';
server.ts:11: import { createAiProxyAuth } from './server/aiProxyAuth';
server.ts:12: import { registerStripeRoutes } from './server/stripeRoutes';
server.ts:13: import { createMinter } from './server/licenseMinter';
server.ts:15: import { initServerObservability } from './server/observability';
server.ts:16: import { registerAvatarChatRoutes } from './server/avatarChatRoutes';
server.ts:17: import { registerAvatarGrowthRoutes } from './server/avatarGrowthRoutes';
server.ts:18: import {
server.ts:19:   chooseProvider,
server.ts:20:   fetchOpenRouterFreeModels,
server.ts:21:   resolveProviderModel,
[本文件摘录限长；请按所列行号核对原文件。]
```

### `server/aiProviders.ts`（340 行；10961 B）

```text
server/aiProviders.ts:1: /**
server/aiProviders.ts:2:  * Server-side AI provider adapters (OpenRouter + Google Gemini).
server/aiProviders.ts:3:  *
server/aiProviders.ts:4:  * Pulled out of `server.ts` as part of Phase 4 §W2.3 so:
server/aiProviders.ts:5:  *   1. The route handlers in `server.ts` stay thin and read as a flat
server/aiProviders.ts:6:  *      composition of "auth → rate-limit → call provider → respond".
server/aiProviders.ts:7:  *   2. The upcoming §W2.4 SSE streaming refactor has a single seam to
server/aiProviders.ts:8:  *      modify per provider (`callOpenRouterStream` / `callGeminiStream`)
server/aiProviders.ts:9:  *      without bloating the route file.
server/aiProviders.ts:10:  *   3. Provider helpers can be unit-tested in isolation by passing a
[本文件摘录限长；请按所列行号核对原文件。]
```

### `services/account/sync.ts`（96 行；3776 B）

```text
services/account/sync.ts:1: import { withAvatarSession } from '../avatarOntologySessionGuard';
services/account/sync.ts:2: import { isSyncPaused, pauseSync } from './syncPause';
services/account/sync.ts:3: import { useAppStore } from '../../stores/appStore';
services/account/sync.ts:4: import { accountSessionGeneration } from './auth';
services/account/sync.ts:5: import {
services/account/sync.ts:7:   fingerprint,
services/account/sync.ts:8:   readSyncBase,
services/account/sync.ts:9:   saveSyncBase,
services/account/sync.ts:10:   sealSnapshot,
services/account/sync.ts:16:   eraseCloudRevision,
services/account/sync.ts:17:   SyncConflictError,
services/account/sync.ts:18: } from './cloud';
[本文件摘录限长；请按所列行号核对原文件。]
```

### `services/avatarOntologyStore.ts`（642 行；25975 B）

```text
services/avatarOntologyStore.ts:11:   hasLegacyAvatarData,
services/avatarOntologyStore.ts:12:   migrateAvatarStoreV1ToV2,
services/avatarOntologyStore.ts:13:   readLegacyAvatarSessionsForMigration,
services/avatarOntologyStore.ts:16: import { withAvatarSession } from './avatarOntologySessionGuard';
services/avatarOntologyStore.ts:17: import { useAppStore } from '../stores/appStore';
services/avatarOntologyStore.ts:18: import { DiaryStorageKeys as K } from './diaryStorage';
services/avatarOntologyStore.ts:19: 
services/avatarOntologyStore.ts:26: 
services/avatarOntologyStore.ts:27: /** One serialized graph. Revision trajectories are always projections, never stored rows. */
services/avatarOntologyStore.ts:28: export interface AvatarOntologySnapshot {
[本文件摘录限长；请按所列行号核对原文件。]
```

### `services/semanticEmbeddingStore.ts`（87 行；2979 B）

```text
services/semanticEmbeddingStore.ts:2: import type { DiaryEntry } from '../types';
services/semanticEmbeddingStore.ts:3: import { DiaryStorageKeys } from './diaryStorage';
services/semanticEmbeddingStore.ts:4: 
services/semanticEmbeddingStore.ts:56: 
services/semanticEmbeddingStore.ts:57: export const loadSemanticEmbeddingRecords = async (): Promise<SemanticEmbeddingRecord[]> => {
services/semanticEmbeddingStore.ts:58:   const stored = await get<unknown>(DiaryStorageKeys.semanticEmbeddings);
services/semanticEmbeddingStore.ts:59:   if (!stored || typeof stored !== 'object') return [];
services/semanticEmbeddingStore.ts:60:   const envelope = stored as Partial<SemanticEmbeddingEnvelope>;
services/semanticEmbeddingStore.ts:61:   if (
services/semanticEmbeddingStore.ts:69: 
[本文件摘录限长；请按所列行号核对原文件。]
```

### `components/ArchivePrinciplesView.tsx`（940 行；41781 B）

```text
components/ArchivePrinciplesView.tsx:174:   }, [dirty, busy]);
components/ArchivePrinciplesView.tsx:175:   const runMutation = async (
components/ArchivePrinciplesView.tsx:176:     action: () => void | false | Promise<void | false>,
components/ArchivePrinciplesView.tsx:200:   useEffect(() => {
components/ArchivePrinciplesView.tsx:201:     const shouldRestoreFocus = displayFirst && wasManagementOpenRef.current && !managementOpen;
components/ArchivePrinciplesView.tsx:202:     wasManagementOpenRef.current = managementOpen;
components/ArchivePrinciplesView.tsx:203:     if (!shouldRestoreFocus) return;
components/ArchivePrinciplesView.tsx:204:     const frame = requestAnimationFrame(() => managementButtonRef.current?.focus());
[本文件摘录限长；请按所列行号核对原文件。]
```

### `playwright.config.ts`（55 行；2021 B）

```text
playwright.config.ts:1: import { defineConfig, devices } from '@playwright/test';
playwright.config.ts:2: 
playwright.config.ts:4: 
playwright.config.ts:5: // Keep automated tests separate from the user-facing dev server (3010).
playwright.config.ts:6: // Parallel CI jobs can opt into their own port with E2E_PORT; a stable default
playwright.config.ts:18: export default defineConfig({
playwright.config.ts:19:   testDir: './e2e',
playwright.config.ts:20:   timeout: 30_000,
playwright.config.ts:25:     // macOS / Linux CI doesn't trip the suite while still catching
playwright.config.ts:26:     // any layout / colour regression. Per-test overrides
playwright.config.ts:27:     // (`maxDiffPixelRatio: 0.05` etc.) are still allowed.
[本文件摘录限长；请按所列行号核对原文件。]
```

### `vitest.config.ts`（75 行；2893 B）

```text
vitest.config.ts:1: import { defineConfig } from 'vitest/config';
vitest.config.ts:2: import path from 'path';
vitest.config.ts:8:   // `node_modules` is shared by the managed worktree and is not always
vitest.config.ts:9:   // writable. Keep Vitest's transformed-module cache inside this checkout.
vitest.config.ts:10:   cacheDir: path.resolve(rootDir, '.vitest-cache'),
vitest.config.ts:11:   resolve: {
vitest.config.ts:13:       // The vite-plugin-pwa virtual module is only available when the
vitest.config.ts:14:       // pwa plugin is loaded in vite.config.ts; vitest doesn't load
vitest.config.ts:15:       // that plugin, so we stub it here so `import('virtual:pwa-register')`
vitest.config.ts:19:   },
vitest.config.ts:20:   test: {
vitest.config.ts:21:     globals: true,
[本文件摘录限长；请按所列行号核对原文件。]
```

### 测试文件静态计数

- `*.test.ts/tsx`：211 个；`e2e/*.spec.ts`：38 个。此处是文件数，不是测试用例数。
- 本轮未运行 `npm run test` 或 Playwright；最近通过率只能引用历史日志，不代表当前未提交工作树。

## 5. 加密、隐私与请求边界

### `docs/current/encryption-design.md`（39 行；4344 B）

```text
docs/current/encryption-design.md:1: # 可选整库加密：设计与验收约束
docs/current/encryption-design.md:2: 
docs/current/encryption-design.md:3: 版本：p0-p2-20261123。状态：**设计完成；整库迁移未实现、未验收**。当前实现以 PRIVACY.md 为准。
docs/current/encryption-design.md:4: 
docs/current/encryption-design.md:5: ## 产品边界
docs/current/encryption-design.md:6: 
docs/current/encryption-design.md:8: 
docs/current/encryption-design.md:9: ## 覆盖范围与密钥
docs/current/encryption-design.md:10: 
docs/current/encryption-design.md:11: 在 PRIVACY.md 的存储矩阵上逐项登记记录正文/标题/标签/补充、素材及内嵌二进制、原则、记忆、对话、未来、行动、草稿、恢复日志、镜像和向量缓存。普通 UI 偏好可明文；敏感索引不能以便于搜索为由默认明文。向量缓存清除后重建，不迁移旧明文。
docs/current/encryption-design.md:12: 
[本文件摘录限长；请按所列行号核对原文件。]
```

### `docs/ai-privacy-2026-11-10.md`（49 行；5374 B）

```text
docs/ai-privacy-2026-11-10.md:1: # VECTOR 记录的 AI 可见权限
docs/ai-privacy-2026-11-10.md:2: 
docs/ai-privacy-2026-11-10.md:3: ## 本次实现
docs/ai-privacy-2026-11-10.md:4: 
docs/ai-privacy-2026-11-10.md:11: 
docs/ai-privacy-2026-11-10.md:12: ## AI 使用边界
docs/ai-privacy-2026-11-10.md:13: 
docs/ai-privacy-2026-11-10.md:19: 
docs/ai-privacy-2026-11-10.md:20: ## 范围和限制
docs/ai-privacy-2026-11-10.md:21: 
docs/ai-privacy-2026-11-10.md:26: 
docs/ai-privacy-2026-11-10.md:27: ## 验证入口
docs/ai-privacy-2026-11-10.md:28: 
docs/ai-privacy-2026-11-10.md:29: - 单元/集成：`services/aiPrivacy.test.ts`、`services/entryIntegrity.test.ts`、`features/now/NowFlow.test.tsx`、`components/PastSupplements.test.tsx`、`features/now/hooks/useAvatarMemoryCapture.test.tsx`。
docs/ai-privacy-2026-11-10.md:30: - 浏览器：`e2e/ai-privacy.spec.ts` 在 1440×900 与 390×844 验证取消、未选择不提交、私密保存、授权变更、补充再次询问、撤回及布局溢出。
[本文件摘录限长；请按所列行号核对原文件。]
```

### `docs/backup-signature.md`（363 行；18695 B）

```text
docs/backup-signature.md:1: # Backup integrity (Ed25519 signed migration packages)
docs/backup-signature.md:2: 
docs/backup-signature.md:5: 
docs/backup-signature.md:6: > Phase 4 §4.b-3. Companion design note for `services/deviceKeypair.ts`,
docs/backup-signature.md:7: > `services/backupSignature.ts`, `services/trustedDevices.ts`, and the
docs/backup-signature.md:8: > Phase 4.5 §E migration wizard's verify-trust phase. Privacy framing
docs/backup-signature.md:9: > in [`PRIVACY.md`](../PRIVACY.md) §3e and [`TERMS.md`](../TERMS.md) §3e.
docs/backup-signature.md:10: 
docs/backup-signature.md:11: ## Why a signature
docs/backup-signature.md:12: 
docs/backup-signature.md:22: 
docs/backup-signature.md:23: §4.b-3 closes that gap. Each device gets its own Ed25519 keypair
docs/backup-signature.md:24: the first time the user sets a master password. The migration export
[本文件摘录限长；请按所列行号核对原文件。]
```

### `services/aiPrivacy.ts`（180 行；7075 B）

```text
services/aiPrivacy.ts:6: import { avatarOntologyTransaction, readFreshAvatarSnapshot } from './avatarOntologyTransaction';
services/aiPrivacy.ts:7: import { AVATAR_ONTOLOGY_KEY } from './avatarOntologyKey';
services/aiPrivacy.ts:8: import { VaultConflictError } from './vaultTransaction';
services/aiPrivacy.ts:13: import type { ChatMessage } from '../features/now/types/now';
services/aiPrivacy.ts:14: import { DiaryStorageKeys } from './diaryStorage';
services/aiPrivacy.ts:15: 
services/aiPrivacy.ts:16: export type AIVisibility = 'private' | 'allowed';
services/aiPrivacy.ts:17: export { canAIReadEntry } from './aiEntryAccess';
services/aiPrivacy.ts:21: // conversation context. Keep the transcript locally, never silently re-authorize it.
services/aiPrivacy.ts:22: export const aiPrivacyToken = (
services/aiPrivacy.ts:23:   entries: DiaryEntry[],
[本文件摘录限长；请按所列行号核对原文件。]
```

### `services/vaultBackup.ts`（644 行；25391 B）

```text
services/vaultBackup.ts:9: import {
services/vaultBackup.ts:10:   avatarBackupKeys,
services/vaultBackup.ts:11:   exportAvatarCheckpoint,
services/vaultBackup.ts:16: import { withAvatarSession } from './avatarOntologySessionGuard';
services/vaultBackup.ts:17: import { AVATAR_ONTOLOGY_KEY } from './avatarOntologyKey';
services/vaultBackup.ts:18: import type { AvatarOntologySnapshot } from './avatarOntologyStore';
services/vaultBackup.ts:37: } from './futureDraftRepository';
services/vaultBackup.ts:38: import { PAST_PROCESSING_KEY } from './pastProcessingCache';
services/vaultBackup.ts:39: import { PRIVATE_DRAFT_KEY, FUTURE_DRAFT_KEY } from './privateDraftKey';
services/vaultBackup.ts:40: import { normalizeNowDraft, loadNowDraft, type DraftSnapshot } from './nowDraftRepository';
services/vaultBackup.ts:44: import {
services/vaultBackup.ts:45:   DiaryStorageKeys as K,
[本文件摘录限长；请按所列行号核对原文件。]
```

### `services/vaultBackupFile.ts`（118 行；3524 B）

```text
services/vaultBackupFile.ts:1: /** Portable format: parameters travel with the file; no local credentials or plaintext metadata. */
services/vaultBackupFile.ts:2: export interface EncryptedVaultBackup {
services/vaultBackupFile.ts:3:   type: 'vector-encrypted-vault-backup';
services/vaultBackupFile.ts:4:   schemaVersion: 1;
services/vaultBackupFile.ts:5:   cipher: 'AES-256-GCM';
services/vaultBackupFile.ts:6:   kdf: 'PBKDF2-SHA256';
services/vaultBackupFile.ts:7:   iterations: number;
services/vaultBackupFile.ts:8:   salt: string;
services/vaultBackupFile.ts:9:   iv: string;
services/vaultBackupFile.ts:19: const bytes = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
services/vaultBackupFile.ts:20: const header = (file: EncryptedVaultBackup) =>
services/vaultBackupFile.ts:21:   encoder.encode(
services/vaultBackupFile.ts:26:       kdf: file.kdf,
[本文件摘录限长；请按所列行号核对原文件。]
```

### `services/vaultBackupNormalization.ts`（111 行；4361 B）

```text
services/vaultBackupNormalization.ts:6: export const canonical = (value: unknown): string => {
services/vaultBackupNormalization.ts:7:   if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
services/vaultBackupNormalization.ts:8:   if (value && typeof value === 'object')
services/vaultBackupNormalization.ts:11:       .sort(([a], [b]) => a.localeCompare(b))
services/vaultBackupNormalization.ts:12:       .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
services/vaultBackupNormalization.ts:13:       .join(',')}}`;
services/vaultBackupNormalization.ts:15: };
services/vaultBackupNormalization.ts:16: export type Row = { id: string; [key: string]: unknown };
services/vaultBackupNormalization.ts:17: export function rows(value: unknown, key = 'id'): asserts value is Row[] {
services/vaultBackupNormalization.ts:18:   if (
[本文件摘录限长；请按所列行号核对原文件。]
```

### `services/avatarOntologyStore.ts`（642 行；25975 B）

```text
services/avatarOntologyStore.ts:1: import { validateAvatarOntology } from './avatarOntologyValidation';
services/avatarOntologyStore.ts:2: import { ontologyPrivacyToken } from './aiPrivacy';
services/avatarOntologyStore.ts:3: import type { ActionItem, Principle } from '../types';
services/avatarOntologyStore.ts:6: import type { DiaryEntry } from '../types';
services/avatarOntologyStore.ts:7: import { AVATAR_ONTOLOGY_KEY } from './avatarOntologyKey';
services/avatarOntologyStore.ts:8: import { VaultLockedError } from './vaultTransaction';
services/avatarOntologyStore.ts:11:   hasLegacyAvatarData,
services/avatarOntologyStore.ts:12:   migrateAvatarStoreV1ToV2,
services/avatarOntologyStore.ts:13:   readLegacyAvatarSessionsForMigration,
services/avatarOntologyStore.ts:17: import { useAppStore } from '../stores/appStore';
[本文件摘录限长；请按所列行号核对原文件。]
```

### `server/avatarChatRoutes.ts`（280 行；14341 B）

```text
server/avatarChatRoutes.ts:43:     EXTRACTION_MEMORY_STATUSES.has(memory.status) &&
server/avatarChatRoutes.ts:44:     (memory.patternKey === undefined ||
server/avatarChatRoutes.ts:45:       (typeof memory.patternKey === 'string' &&
server/avatarChatRoutes.ts:46:         memory.patternKey.trim().length >= 2 &&
server/avatarChatRoutes.ts:47:         memory.patternKey.length <= 32 &&
server/avatarChatRoutes.ts:48:         !/[\r\n]/.test(memory.patternKey))) &&
server/avatarChatRoutes.ts:49:     (memory.category === undefined ||
server/avatarChatRoutes.ts:74:     const controller = new AbortController();
server/avatarChatRoutes.ts:75:     const timer = setTimeout(() => controller.abort(), 20000);
server/avatarChatRoutes.ts:76:     try {
server/avatarChatRoutes.ts:85:     } finally {
server/avatarChatRoutes.ts:86:       clearTimeout(timer);
server/avatarChatRoutes.ts:87:     }
[本文件摘录限长；请按所列行号核对原文件。]
```

### `server/aiProxyAuth.ts`（52 行；1780 B）

```text
server/aiProxyAuth.ts:3: export interface AiProxyAuthOptions {
server/aiProxyAuth.ts:4:   /** Browser Origins that may call the proxy without a token (same-origin). */
server/aiProxyAuth.ts:5:   allowedOrigins: ReadonlySet<string>;
server/aiProxyAuth.ts:6:   /** Optional shared bearer token for non-browser / cross-origin clients. */
server/aiProxyAuth.ts:7:   accessToken: string;
server/aiProxyAuth.ts:8: }
server/aiProxyAuth.ts:9: 
server/aiProxyAuth.ts:10: const hasValidAccessToken = (req: Request, accessToken: string): boolean => {
server/aiProxyAuth.ts:11:   if (!accessToken) return false;
server/aiProxyAuth.ts:12:   const header = req.get('authorization') || '';
server/aiProxyAuth.ts:13:   const match = /^Bearer\s+(.+)$/i.exec(header.trim());
server/aiProxyAuth.ts:14:   return Boolean(match && match[1] === accessToken);
server/aiProxyAuth.ts:15: };
server/aiProxyAuth.ts:17: /**
[本文件摘录限长；请按所列行号核对原文件。]
```

### `e2e/ai-request-boundary.spec.ts`（149 行；5854 B）

```text
e2e/ai-request-boundary.spec.ts:3: 
e2e/ai-request-boundary.spec.ts:4: test('real browser request excludes private, sealed, deleted and revoked references', async ({
e2e/ai-request-boundary.spec.ts:5:   page,
e2e/ai-request-boundary.spec.ts:19:   await page.evaluate(async () => {
e2e/ai-request-boundary.spec.ts:20:     const privacyPath = '/services/aiPrivacy.ts';
e2e/ai-request-boundary.spec.ts:21:     const apiPath = '/features/now/api/avatar.ts';
e2e/ai-request-boundary.spec.ts:22:     const vaultPath = '/services/vaultTransaction.ts';
e2e/ai-request-boundary.spec.ts:23:     const keysPath = '/services/diaryStorage.ts';
e2e/ai-request-boundary.spec.ts:24:     const { readAIPrivacy } = await import(/* @vite-ignore */ privacyPath);
e2e/ai-request-boundary.spec.ts:25:     const { chatWithAvatar } = await import(/* @vite-ignore */ apiPath);
[本文件摘录限长；请按所列行号核对原文件。]
```

### `Dockerfile`（51 行；1617 B）

```text
Dockerfile:1: # syntax=docker/dockerfile:1.7
Dockerfile:2: 
Dockerfile:3: # Multi-stage build: deps -> build -> runtime
Dockerfile:4: # Image goal: small, deterministic, runs `npm run build` then serves via the
Dockerfile:5: # bundled Express server (which switches to static-file mode when
Dockerfile:6: # NODE_ENV=production).
Dockerfile:7: 
Dockerfile:9: 
Dockerfile:10: # ---------- deps stage ----------
Dockerfile:11: FROM node:${NODE_VERSION} AS deps
Dockerfile:16: 
Dockerfile:17: # ---------- build stage ----------
Dockerfile:18: FROM node:${NODE_VERSION} AS build
Dockerfile:21: COPY . .
Dockerfile:22: # Build-time env passthroughs (only inject what the client legitimately needs).
Dockerfile:23: ARG SENTRY_DSN
Dockerfile:26: 
Dockerfile:27: # ---------- runtime stage ----------
Dockerfile:28: FROM node:${NODE_VERSION} AS runtime
Dockerfile:33: 
[本文件摘录限长；请按所列行号核对原文件。]
```

### `deploy/nginx.conf.example`（63 行；2120 B）

```text
deploy/nginx.conf.example:1: # Example nginx reverse proxy in front of the VECTOR Express server.
deploy/nginx.conf.example:2: # Copy to deploy/nginx.conf, fill in your hostname / certificate paths,
deploy/nginx.conf.example:3: # then enable the `nginx` service in docker-compose.yml.
deploy/nginx.conf.example:4: 
deploy/nginx.conf.example:10:   sendfile      on;
deploy/nginx.conf.example:11:   keepalive_timeout 65;
deploy/nginx.conf.example:12: 
deploy/nginx.conf.example:13:   # Trust the Docker network so client IPs survive into express-rate-limit.
deploy/nginx.conf.example:14:   set_real_ip_from 0.0.0.0/0;
deploy/nginx.conf.example:39:     ssl_certificate     /etc/nginx/certs/fullchain.pem;
deploy/nginx.conf.example:40:     ssl_certificate_key /etc/nginx/certs/privkey.pem;
deploy/nginx.conf.example:41:     ssl_protocols TLSv1.2 TLSv1.3;
deploy/nginx.conf.example:43: 
[本文件摘录限长；请按所列行号核对原文件。]
```

## 6. 定价、授权、支付与推理模式

### `docs/billing.md`（406 行；17675 B）

```text
docs/billing.md:1: # Billing & licensing (Phase 5)
docs/billing.md:2: 
docs/billing.md:4: >
docs/billing.md:5: > - `services/licenseToken.ts` — wire format + Ed25519 verifier
docs/billing.md:6: > - `services/licenseStore.ts` — IDB persistence
docs/billing.md:7: > - `hooks/useLicense.ts` — React state
docs/billing.md:8: > - `lib/pricing.ts` — USD pricing single source of truth
docs/billing.md:9: > - `lib/licenseKeyring.ts` — embedded master public keys
docs/billing.md:10: > - `components/LicenseSection.tsx` — Settings UI
docs/billing.md:11: > - `scripts/dev-mint-license.mjs` — local dev minter
docs/billing.md:12: 
docs/billing.md:13: ## Phase 5 phasing
docs/billing.md:14: 
docs/billing.md:19: | ------- | ------------------------------------------------------ | -------- |
docs/billing.md:20: | **5.1** | License token data layer (no Stripe)                   | **Done** |
[本文件摘录限长；请按所列行号核对原文件。]
```

### `components/PricingPage.tsx`（313 行；12034 B）

```text
components/PricingPage.tsx:9:   annualSavingsPercent,
components/PricingPage.tsx:10:   formatUsdPrice,
components/PricingPage.tsx:11:   type BillingPeriod,
components/PricingPage.tsx:12:   type PriceSku,
components/PricingPage.tsx:13: } from '../lib/pricing';
components/PricingPage.tsx:14: import type { LicenseTier } from '../services/licenseToken';
components/PricingPage.tsx:15: import { startCheckout, type StartCheckoutFailure } from '../services/checkoutService';
components/PricingPage.tsx:19:  *
components/PricingPage.tsx:20:  * Public USD-pricing landing surface. Reachable from:
components/PricingPage.tsx:21:  *
components/PricingPage.tsx:22:  *   - Settings → "Plans (USD)" → "Upgrade" CTA (Q6).
components/PricingPage.tsx:23:  *   - Direct URL `/?pricing=1` for marketing links.
components/PricingPage.tsx:26:  *
components/PricingPage.tsx:27:  * Every price renders via `formatUsdPrice` (`$X.XX USD`). The
[本文件摘录限长；请按所列行号核对原文件。]
```

### `components/LicenseSection.tsx`（308 行；12036 B）

```text
components/LicenseSection.tsx:1: import React, { useId, useState } from 'react';
components/LicenseSection.tsx:2: import { Check, Crown, KeyRound, Sparkles, Star, Trash2 } from 'lucide-react';
components/LicenseSection.tsx:3: import type { Theme } from '../types';
components/LicenseSection.tsx:4: import type { TranslationDictionary } from '../i18n/translations';
components/LicenseSection.tsx:5: import type { CurrentTier } from '../hooks/useLicense';
components/LicenseSection.tsx:6: import type { LicensePayload } from '../services/licenseToken';
components/LicenseSection.tsx:7: import type { LoadLicenseFailure } from '../services/licenseStore';
components/LicenseSection.tsx:8: import { CyberButton } from './CyberButton';
components/LicenseSection.tsx:9: import { PRICING, formatUsdPrice } from '../lib/pricing';
components/LicenseSection.tsx:10: 
components/LicenseSection.tsx:11: /**
[本文件摘录限长；请按所列行号核对原文件。]
```

### `server/stripeRoutes.ts`（330 行；13571 B）

```text
server/stripeRoutes.ts:3: import { randomUUID } from 'crypto';
server/stripeRoutes.ts:4: import Stripe from 'stripe';
server/stripeRoutes.ts:5: import { resolveSku } from '../services/stripeIds';
server/stripeRoutes.ts:6: import type { LicenseTier } from '../services/licenseToken';
server/stripeRoutes.ts:7: import type { BillingPeriod } from '../lib/pricing';
server/stripeRoutes.ts:8: import { ttlSecondsForPeriod, type Minter } from './licenseMinter';
server/stripeRoutes.ts:9: 
server/stripeRoutes.ts:10: /**
server/stripeRoutes.ts:11:  * Phase 5.2 — `server/stripeRoutes.ts`
server/stripeRoutes.ts:12:  *
server/stripeRoutes.ts:15:  *   - `POST /api/checkout/create-session` — accepts
server/stripeRoutes.ts:16:  *     `{ tier, period, installId }` and returns the Stripe
server/stripeRoutes.ts:17:  *     Checkout Session URL the client redirects to.
server/stripeRoutes.ts:18:  *
[本文件摘录限长；请按所列行号核对原文件。]
```

### `server/aiProviders.ts`（340 行；10961 B）

```text
server/aiProviders.ts:1: /**
server/aiProviders.ts:2:  * Server-side AI provider adapters (OpenRouter + Google Gemini).
server/aiProviders.ts:3:  *
server/aiProviders.ts:5:  *   1. The route handlers in `server.ts` stay thin and read as a flat
server/aiProviders.ts:6:  *      composition of "auth → rate-limit → call provider → respond".
server/aiProviders.ts:7:  *   2. The upcoming §W2.4 SSE streaming refactor has a single seam to
server/aiProviders.ts:8:  *      modify per provider (`callOpenRouterStream` / `callGeminiStream`)
server/aiProviders.ts:9:  *      without bloating the route file.
server/aiProviders.ts:10:  *   3. Provider helpers can be unit-tested in isolation by passing a
server/aiProviders.ts:11:  *      `ProviderConfig` literal — `server.ts` still owns env parsing.
server/aiProviders.ts:12:  *
server/aiProviders.ts:13:  * Contract: every helper takes the user's already-validated prompt
[本文件摘录限长；请按所列行号核对原文件。]
```

### `server/avatarModelProxy.ts`（168 行；5937 B）

```text
server/avatarModelProxy.ts:4: 
server/avatarModelProxy.ts:5: // Only trusted local proxies and fixed provider hosts may bypass local DNS.
server/avatarModelProxy.ts:6: // Arbitrary user endpoints still use the public-IP validation and pinning path.
server/avatarModelProxy.ts:7: const providerHosts = new Set([
server/avatarModelProxy.ts:8:   'generativelanguage.googleapis.com',
server/avatarModelProxy.ts:16: function configuredProxyUrl() {
server/avatarModelProxy.ts:17:   // VECTOR_MODEL_PROXY_URL is the explicit deployment setting. The standard
server/avatarModelProxy.ts:18:   // variables make a locally running Clash work without a second app setting.
server/avatarModelProxy.ts:19:   // Ignore a corporate/CI proxy here: the model connector only trusts a local
server/avatarModelProxy.ts:20:   // proxy and an explicit invalid VECTOR setting should still surface clearly.
[本文件摘录限长；请按所列行号核对原文件。]
```

### `features/now/api/avatarModel.ts`（153 行；8069 B）

```text
features/now/api/avatarModel.ts:1: import { accountLocalStorage, accountSessionStorage } from '../../../services/accountScope';
features/now/api/avatarModel.ts:2: export type AvatarModelEndpoint = 'chat' | 'responses';
features/now/api/avatarModel.ts:3: export interface AvatarModelConfig {
features/now/api/avatarModel.ts:4:   baseUrl: string;
features/now/api/avatarModel.ts:5:   apiKey: string;
features/now/api/avatarModel.ts:6:   model: string;
features/now/api/avatarModel.ts:7:   endpoint?: AvatarModelEndpoint;
features/now/api/avatarModel.ts:8: }
features/now/api/avatarModel.ts:9: export type AvatarModelPreference = Omit<AvatarModelConfig, 'apiKey'>;
features/now/api/avatarModel.ts:10: type StoredAvatarModelPreference = AvatarModelPreference & { rememberKey?: boolean };
features/now/api/avatarModel.ts:11: const SESSION_KEY = 'vector.avatar.model.session.v1';
[本文件摘录限长；请按所列行号核对原文件。]
```

### `docs/avatar-api-setup.md`（60 行；4221 B）

```text
docs/avatar-api-setup.md:1: # 分身模型接入说明
docs/avatar-api-setup.md:2: 
docs/avatar-api-setup.md:4: 
docs/avatar-api-setup.md:5: ## 三步完成
docs/avatar-api-setup.md:6: 
docs/avatar-api-setup.md:7: 1. 在「分身设置」选择服务商。
docs/avatar-api-setup.md:8: 2. 点击「获取 Key」，在对应平台创建 API Key 并粘贴。
docs/avatar-api-setup.md:9: 3. 点击「识别可用模型」，选定模型后点击「验证并保存」。
docs/avatar-api-setup.md:12: 
docs/avatar-api-setup.md:13: ## Gemini 用户
docs/avatar-api-setup.md:14: 
docs/avatar-api-setup.md:15: Gemini App 或 Gemini Pro 订阅并不等同于 Gemini API Key，也不等同于 API 调用额度。请在 [Google AI Studio](https://aistudio.google.com/apikey) 创建 API Key，然后粘贴到本工具。
docs/avatar-api-setup.md:16: 
docs/avatar-api-setup.md:17: 如果界面提示需要额度或结算，请在 Google 账户的 API 设置中完成额度或结算设置后重试。Gemini App 的登录状态不能代替 API Key。
docs/avatar-api-setup.md:18: 
docs/avatar-api-setup.md:19: ## 常见问题
docs/avatar-api-setup.md:20: 
[本文件摘录限长；请按所列行号核对原文件。]
```

## 9. 指标、模型与迁移

### `docs/METRICS.md`（130 行；5364 B）

```text
docs/METRICS.md:1: # Quantitative snapshot — 2026-05-03 15:42 CST · v1.1.0
docs/METRICS.md:2: 
docs/METRICS.md:5: 
docs/METRICS.md:6: ## Source size
docs/METRICS.md:7: 
docs/METRICS.md:16: 
docs/METRICS.md:17: ## Tests
docs/METRICS.md:18: 
docs/METRICS.md:21: vitest test files:   104   (was 97  at Phase 3 close — Δ +7)
docs/METRICS.md:22: playwright specs:    5 files (api / app / a11y / backup / visual)
docs/METRICS.md:23: 
docs/METRICS.md:27: Phase 4 test additions (94 cases, 7 files):
docs/METRICS.md:28:   server/aiProviders.test.ts          +23  (W2.3 + W2.4 streaming)
docs/METRICS.md:29:   services/securityService.test.ts    + 9  (W2.1 minter quadrants)
docs/METRICS.md:38: 
docs/METRICS.md:39: ## Big-component reduction (Phase 2 §2.g–§2.l, unchanged through Phase 4)
docs/METRICS.md:40: 
docs/METRICS.md:55: Phase 4 added one new "shrink": server.ts dropped to 362 LOC after
[本文件摘录限长；请按所列行号核对原文件。]
```

### `docs/avatar-api-setup.md`（60 行；4221 B）

```text
docs/avatar-api-setup.md:1: # 分身模型接入说明
docs/avatar-api-setup.md:2: 
docs/avatar-api-setup.md:4: 
docs/avatar-api-setup.md:5: ## 三步完成
docs/avatar-api-setup.md:6: 
docs/avatar-api-setup.md:12: 
docs/avatar-api-setup.md:13: ## Gemini 用户
docs/avatar-api-setup.md:14: 
docs/avatar-api-setup.md:18: 
docs/avatar-api-setup.md:19: ## 常见问题
docs/avatar-api-setup.md:20: 
docs/avatar-api-setup.md:27: 
docs/avatar-api-setup.md:28: ## Key 的保存方式
docs/avatar-api-setup.md:29: 
docs/avatar-api-setup.md:33: 
docs/avatar-api-setup.md:34: ## 创建 Key 的入口
docs/avatar-api-setup.md:35: 
docs/avatar-api-setup.md:44: 
docs/avatar-api-setup.md:45: ## 维护与回归约束
docs/avatar-api-setup.md:46: 
docs/avatar-api-setup.md:56: ```sh
docs/avatar-api-setup.md:57: npx vitest run features/now/components/AvatarModelSettings.test.tsx server/avatarModelProxy.test.ts server/avatarCustomModel.test.ts server/avatarChatRoutes.test.ts
[本文件摘录限长；请按所列行号核对原文件。]
```

### `features/now/components/avatarModelPresets.ts`（90 行；3270 B）

```text
features/now/components/avatarModelPresets.ts:1: import type { AvatarModelConfig } from '../api/avatarModel';
features/now/components/avatarModelPresets.ts:2: 
features/now/components/avatarModelPresets.ts:3: type ModelEndpoint = NonNullable<AvatarModelConfig['endpoint']>;
features/now/components/avatarModelPresets.ts:4: type ModelOption = { id: string; label: string; endpoint?: ModelEndpoint };
features/now/components/avatarModelPresets.ts:5: type ProviderPreset = {
features/now/components/avatarModelPresets.ts:6:   name: string;
features/now/components/avatarModelPresets.ts:7:   baseUrl: string;
features/now/components/avatarModelPresets.ts:8:   model: string;
features/now/components/avatarModelPresets.ts:9:   endpoint?: ModelEndpoint;
features/now/components/avatarModelPresets.ts:10:   models: ModelOption[];
features/now/components/avatarModelPresets.ts:11:   keyUrl?: string;
[本文件摘录限长；请按所列行号核对原文件。]
```

### `features/now/api/avatarModel.ts`（153 行；8069 B）

```text
features/now/api/avatarModel.ts:1: import { accountLocalStorage, accountSessionStorage } from '../../../services/accountScope';
features/now/api/avatarModel.ts:2: export type AvatarModelEndpoint = 'chat' | 'responses';
features/now/api/avatarModel.ts:3: export interface AvatarModelConfig {
features/now/api/avatarModel.ts:4:   baseUrl: string;
features/now/api/avatarModel.ts:5:   apiKey: string;
features/now/api/avatarModel.ts:6:   model: string;
features/now/api/avatarModel.ts:7:   endpoint?: AvatarModelEndpoint;
features/now/api/avatarModel.ts:8: }
features/now/api/avatarModel.ts:9: export type AvatarModelPreference = Omit<AvatarModelConfig, 'apiKey'>;
features/now/api/avatarModel.ts:10: type StoredAvatarModelPreference = AvatarModelPreference & { rememberKey?: boolean };
features/now/api/avatarModel.ts:11: const SESSION_KEY = 'vector.avatar.model.session.v1';
[本文件摘录限长；请按所列行号核对原文件。]
```

### `VERSION_MAP.md`（21 行；707 B）

```text
VERSION_MAP.md:1: # VERSION MAP
VERSION_MAP.md:2: 
VERSION_MAP.md:3: ## Overall Goal
VERSION_MAP.md:4: 
VERSION_MAP.md:5: Keep the active project version unambiguous. Historical snapshots should live
VERSION_MAP.md:6: outside the app source tree so lint, tests, and builds only inspect the current
VERSION_MAP.md:8: 
VERSION_MAP.md:9: ## Current Version
VERSION_MAP.md:10: 
VERSION_MAP.md:12: - Location: project root, this directory.
VERSION_MAP.md:13: - Meaning: current product baseline; the version matches `package.json` and the in-product label.
VERSION_MAP.md:14: - Use: active development version.
VERSION_MAP.md:15: 
VERSION_MAP.md:16: ## Historical Snapshots
VERSION_MAP.md:17: 
VERSION_MAP.md:18: - `versions/V0-original/` was removed from the app tree because it duplicated
VERSION_MAP.md:19:   the full project and polluted lint/test runs.
```

### `docs/migration-wizard.md`（228 行；11635 B）

```text
docs/migration-wizard.md:1: # Cross-device migration wizard
docs/migration-wizard.md:2: 
docs/migration-wizard.md:3: > [!IMPORTANT]
docs/migration-wizard.md:4: > Historical document. This file is kept for project memory and link stability. It may describe retired features such as Morning Star / 启明星, Memoir / 心象, Echo Chamber / 圆桌, letter mode, cross-device migration, trusted devices, or advanced signed backup. For current product truth, read [README.md](../README.md), [PROJECT_OVERVIEW.md](../PROJECT_OVERVIEW.md), and [docs/archive/README.md](./archive/README.md).
docs/migration-wizard.md:5: 
docs/migration-wizard.md:6: > Phase 4.5 §E — 跨设备迁移向导. Companion design note for `services/migrationPackage.ts`,
docs/migration-wizard.md:7: > `hooks/useMigrationWizard.ts`, `components/MigrationExportModal.tsx`, and
[本文件摘录限长；请按所列行号核对原文件。]
```

### `docs/ACCOUNT_ROLLOUT.md`（56 行；5745 B）

```text
docs/ACCOUNT_ROLLOUT.md:1: # VECTOR 账号隔离与加密同步接入记录
docs/ACCOUNT_ROLLOUT.md:2: 
docs/ACCOUNT_ROLLOUT.md:4: 
docs/ACCOUNT_ROLLOUT.md:5: ## 身份与资料
docs/ACCOUNT_ROLLOUT.md:6: 
docs/ACCOUNT_ROLLOUT.md:12: 
docs/ACCOUNT_ROLLOUT.md:13: ## 接入配置
docs/ACCOUNT_ROLLOUT.md:14: 
docs/ACCOUNT_ROLLOUT.md:15: 1. 确认 Supabase 项目和 VECTOR 部署地址，核查项目现有表，避免与已有业务冲突。
docs/ACCOUNT_ROLLOUT.md:16: 2. 在项目执行 `supabase/migrations/202611120001_account_vaults.sql`。此迁移创建新表与 RPC，不应重复执行。
docs/ACCOUNT_ROLLOUT.md:17: 3. 启用邮箱认证，邮件验证码模板包含 `{{ .Token }}`，生产环境配置可用邮件发送服务并核查频率限制。
docs/ACCOUNT_ROLLOUT.md:21: 
docs/ACCOUNT_ROLLOUT.md:22: ## 必须完成的真实服务验收
docs/ACCOUNT_ROLLOUT.md:23: 
docs/ACCOUNT_ROLLOUT.md:30: 
docs/ACCOUNT_ROLLOUT.md:31: ## 当前行为与限制
docs/ACCOUNT_ROLLOUT.md:32: 
docs/ACCOUNT_ROLLOUT.md:40: 
docs/ACCOUNT_ROLLOUT.md:41: ## 已有验证（2026-11-12）
docs/ACCOUNT_ROLLOUT.md:42: 
docs/ACCOUNT_ROLLOUT.md:52: 
[本文件摘录限长；请按所列行号核对原文件。]
```

### `services/vaultBackupNormalization.ts`（111 行；4361 B）

```text
services/vaultBackupNormalization.ts:30:   ['guidingStars', 'selectedStars', 'user_custom_anchors'].includes(name);
services/vaultBackupNormalization.ts:31: /** Legacy standalone attachments had no ID. Normalize local data only; imports
services/vaultBackupNormalization.ts:32:  * still undergo strict validation. Content + occurrence keeps duplicate files
services/vaultBackupNormalization.ts:45:     if (row.id !== undefined && row.id !== null && row.id !== '') return row;
services/vaultBackupNormalization.ts:46:     const { id: _legacyId, ...content } = row;
services/vaultBackupNormalization.ts:47:     const digest = bytesToHex(sha256(new TextEncoder().encode(canonical(content))));
services/vaultBackupNormalization.ts:48:     let occurrence = 1;
services/vaultBackupNormalization.ts:49:     let id = `legacy-material-${digest}-${occurrence}`;
[本文件摘录限长；请按所列行号核对原文件。]
```

### `services/avatarOntologyMigration.ts`（390 行；16436 B）

```text
services/avatarOntologyMigration.ts:1: import { convertAvatarV1Snapshot } from './avatarOntologyMigrationConversion';
services/avatarOntologyMigration.ts:2: export { convertAvatarV1Snapshot } from './avatarOntologyMigrationConversion';
services/avatarOntologyMigration.ts:3: import { AVATAR_V1_KEYS } from './avatarLegacyTypes';
services/avatarOntologyMigration.ts:4: import type { RawStore, AvatarMigrationResult, Snapshot } from './avatarLegacyTypes';
services/avatarOntologyMigration.ts:5: export { AVATAR_V1_KEYS } from './avatarLegacyTypes';
services/avatarOntologyMigration.ts:6: export type {
services/avatarOntologyMigration.ts:7:   RawStore,
services/avatarOntologyMigration.ts:8:   MigrationDiagnostic,
services/avatarOntologyMigration.ts:9:   AvatarMigrationResult,
services/avatarOntologyMigration.ts:10:   Snapshot,
services/avatarOntologyMigration.ts:11: } from './avatarLegacyTypes';
[本文件摘录限长；请按所列行号核对原文件。]
```

### `services/account/sync.ts`（96 行；3776 B）

```text
services/account/sync.ts:43:   if (hash === base.fingerprint) return 'current';
services/account/sync.ts:44:   const encrypted = await sealSnapshot(local, password);
services/account/sync.ts:45:   assertCurrent();
services/account/sync.ts:46:   assertSession(password, generation);
services/account/sync.ts:47:   const revision = await writeCloudRevision(base.revision, encrypted);
services/account/sync.ts:48:   assertCurrent();
```

### 服务器、API、核心服务路径索引

- `server/aiProviders.ts`：340 行；10961 B。
- `server/avatarChatRoutes.ts`：280 行；14341 B。
- `server/avatarFactExtraction.ts`：190 行；13370 B。
- `services/account/sync.ts`：96 行；3776 B。
- `stores/appStore.ts`：84 行；3268 B。

### 证据使用限制

- 文档中的历史测试成绩与当下工作树不是同一次运行；本轮没有更改业务代码，也没有在线实测。
- `dist/` 的总字节数是本地现有构建快照；其时间不等于当前工作树的重新构建时间。
- CSS 入口来源可据 import 链定位，精确的单文件打包贡献需要构建可视化分析；仅凭产物大小无法反推每个 CSS 文件的贡献。

## 工程结论与审计限制

- `vite.config.ts:34-38` 设置生产 `sourcemap: false`。现存 `dist/` 仅为本地旧构建快照，不代表未提交工作树的重新构建结果；其 CSS 组成不能从单个压缩文件准确反推。`vite.config.ts:117-182` 同时定义 PWA 预缓存和运行时缓存规则，应分别核查首访与后续访问的资源开销。
- `services/vaultBackupFile.ts:6-7,27-38,61-62,90-91` 明确备份文件使用 `PBKDF2-SHA256` 和 600000 次迭代；`services/argon2idPoc.ts:4-14,78-83` 是可延迟加载的 Argon2id 实验封装。账户密码验证、备份加密与对象密钥封装不可混称同一个算法。
- `evals/avatar/runRealModelEval.ts:8-11` 依赖外部模型 URL、ID、Key；本次未提供在线 API 凭证、未运行在线评测。测试文件静态数量与通过率是两种不同指标。本轮没有执行 Typecheck、Lint、Vitest、Playwright 或生产构建，因此不提供虚构的通过率。
- 仓库本轮最初已有 43 项 Git porcelain 变更，含删除与新增；本报告不应被理解为对这些改动的验收。安全结论仅限所列代码行与静态路径，真实部署的 TLS、反向代理、密钥配置和跨设备同步仍需按部署环境核验。
