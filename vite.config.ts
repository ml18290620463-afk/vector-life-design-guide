import path from 'path';
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pagesBase = '/vector-life-design-guide/';
const pagesSite = 'https://ml18290620463-afk.github.io' + pagesBase;

export default defineConfig(({ mode }) => {
  const pages = mode === 'pages';
  const git = (args: string[]): string | null => {
    try {
      return execFileSync('git', args, {
        cwd: __dirname,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    } catch {
      return null;
    }
  };
  const buildInfo = {
    revision: git(['rev-parse', 'HEAD']) ?? 'unknown',
    branch: git(['branch', '--show-current']) || 'detached-or-unknown',
    builtAt: new Date().toISOString(),
    modified: Boolean(git(['status', '--porcelain', '--', '.', ':(exclude)artifacts/'])),
    ...(pages ? { deployment: 'github-pages' } : {}),
    edition: 'vector',
  };
  const env = loadEnv(mode, '.', '');
  const devPort = Number(env.VITE_DEV_PORT || env.PORT || 3000);
  const hmrPort = Number(env.VITE_HMR_PORT || 24678);
  return {
    base: pages ? pagesBase : '/',
    // Scanning generated Storybook and review pages can reload an in-progress setup.
    optimizeDeps: { entries: ['index.html'] },
    server: {
      // Worktrees may share dependencies through a node_modules symlink.
      fs: {
        allow: [searchForWorkspaceRoot(process.cwd()), realpathSync('node_modules')],
      },
      port: Number.isFinite(devPort) ? devPort : 3000,
      host: env.VITE_DEV_HOST || '127.0.0.1',
      // Test artifacts and review screenshots must not reload a running preview.
      watch:
        env.E2E_PORT && env.E2E_PORT === env.VITE_DEV_PORT
          ? null
          : { ignored: /(?:^|[\\/])(?:output|test-results|playwright-report)(?:[\\/]|$)/ },
      hmr: {
        port: Number.isFinite(hmrPort) ? hmrPort : 24678,
      },
    },
    build: {
      outDir: pages ? 'output/pages-build' : 'dist',
      manifest: !pages,
      // Production assets omit source maps to keep the downloadable bundle small.
      sourcemap: false,
      rollupOptions: {
        output: {
          // The hand-authored install manifest refers to the icon by its public URL.
          assetFileNames({ names }) {
            if (names.includes('manifest.json')) return 'manifest.json';
            if (names.includes('vector-icon.svg')) return 'assets/vector-icon.svg';
            return 'assets/[name]-[hash][extname]';
          },
          manualChunks(id) {
            if (!id.includes('node_modules')) return;

            if (id.includes('react-pdf') || id.includes('pdfjs-dist')) {
              return 'pdf';
            }

            if (id.includes('motion')) {
              return 'motion';
            }

            if (id.includes('lucide-react')) {
              return 'icons';
            }

            if (id.includes('zustand') || id.includes('@tanstack/react-virtual')) {
              return 'data';
            }

            if (
              id.includes('/react/') ||
              id.includes('/react-dom/') ||
              id.includes('/scheduler/')
            ) {
              return 'react';
            }
          },
        },
      },
    },
    plugins: [
      pages && {
        name: 'vector-static-pages',
        enforce: 'post',
        transformIndexHtml(html) {
          // Pages has no API host. Do not send queries to adjacent sites or providers.
          return html
            .replaceAll('VECTOR // 矢量空间设计指南', 'VECTOR · 矢量人生')
            .replaceAll(`content="${pagesBase}og-silk.png"`, `content="${pagesSite}og-silk.png"`)
            .replace(
              '<meta charset="UTF-8" />',
              `$&\n    <meta http-equiv="Content-Security-Policy" content="connect-src ${pagesSite} blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'" />`,
            );
        },
        generateBundle(_, bundle) {
          const manifest = bundle['manifest.json'];
          if (!manifest || manifest.type !== 'asset') throw new Error('Missing Pages manifest');
          const data = JSON.parse(Buffer.from(manifest.source).toString());
          data.name = 'VECTOR · 矢量人生';
          data.scope = data.start_url = pagesBase;
          for (const icon of data.icons) icon.src = pagesBase + icon.src.replace(/^\//, '');
          manifest.source = JSON.stringify(data);
          this.emitFile({ type: 'asset', fileName: '.nojekyll', source: '' });
        },
      },
      {
        name: 'vector-build-identity',
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'build-info.json',
            source: JSON.stringify(buildInfo, null, 2),
          });
        },
      },
      react(),
      tailwindcss(),
      // Phase 4.5 §D — hoist the bundled `<link rel="stylesheet">`
      // to ABOVE the `<script type="module">` tag in <head>. Vite
      // default emits the stylesheet AFTER the entry script +
      // every `<link rel="modulepreload">`, which can push the
      // render-blocking CSS dispatch past the FCP critical path
      // on slow networks. Moving the stylesheet up lets the
      // browser's preload scanner see it first and prioritise
      // the request.
      //
      // Behaviour: no-op when no production `<link rel="stylesheet">`
      // is present (e.g. the dev server, where HMR injects CSS
      // via JS).
      {
        name: 'vector-hoist-stylesheet',
        enforce: 'post',
        transformIndexHtml(html) {
          const styleLinkRe = /<link rel="stylesheet"[^>]*>/;
          const styleLinkMatch = html.match(styleLinkRe);
          if (!styleLinkMatch) return html;
          const styleLink = styleLinkMatch[0];
          // Remove the original occurrence (and a trailing newline
          // if any) and re-insert directly before the entry script.
          const withoutOriginal = html.replace(
            new RegExp(`\\n?\\s*${styleLink.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
            '',
          );
          return withoutOriginal.replace(
            /(<script type="module"[^>]*><\/script>)/,
            `${styleLink}\n    $1`,
          );
        },
      },
      // Cache a version-consistent offline workspace, including dynamic route imports.
      // Never cache journals, remote provider traffic or arbitrary user files.
      VitePWA({
        registerType: 'prompt',
        // lib/pwaRegister owns registration and the per-tab reload decision.
        injectRegister: false,
        // We already have a hand-crafted manifest.json checked in
        // alongside richer iconography; keep it as the source of truth
        // so the plugin doesn't generate a competing one.
        manifest: false,
        workbox: {
          importScripts: pages ? [] : ['/sw-cache-cleanup.js'],
          clientsClaim: true,
          globPatterns: [
            'index.html',
            'manifest.json',
            'assets/vector-icon.svg',
            'icon-192.png',
            'icon-512.png',
            'assets/*.{js,css,woff2}',
            'assets/vector-home/silk-flow-*.webp',
          ],
          globIgnores: [
            '**/*.map',
            '**/pdf-*.js',
            '**/pdf.worker*.mjs',
            '**/*.wasm',
            '**/ort-*.js',
          ],
          maximumFileSizeToCacheInBytes: 1 * 1024 * 1024,
          // SPA fallback: serve index.html for any in-app navigation
          // request the SW intercepts (so the app shell renders even
          // when offline + the user clicks a deep link).
          navigateFallback: pages ? pagesBase + 'index.html' : '/index.html',
          // Don't try to fallback to the SPA shell for /api/* requests
          // — those need to fail fast so the React layer can surface
          // an offline state instead of getting a fake 200.
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            // Account and API responses must never persist in a runtime cache.
            {
              urlPattern: /\/api\//,
              handler: 'NetworkOnly',
            },

            // The local semantic model is intentionally lazy: it must not
            // inflate first-install precache, but once used it should remain
            // available offline without contacting a third-party CDN.
            {
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin &&
                /^(?:\/models\/|\/assets\/ort-wasm-simd-threaded[^/]*\.(?:mjs|wasm)$)/.test(
                  url.pathname,
                ),
              handler: 'CacheFirst',
              options: {
                cacheName: 'vector-local-semantic-model',
                expiration: {
                  maxEntries: 16,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
              },
            },
            // OpenRouter + Gemini are NEVER cached — fresh tokens.
            // Listed explicitly so any future runtime-cache regression
            // doesn't accidentally start serving stale AI responses.
            {
              urlPattern: ({ url }) =>
                url.hostname.endsWith('openrouter.ai') || url.hostname.endsWith('googleapis.com'),
              handler: 'NetworkOnly',
              options: { cacheName: 'vector-ai-no-cache' },
            },
          ],
        },
        devOptions: {
          // Disabled by default — registering a SW in dev confuses HMR
          // and causes hard-to-debug stale-asset warnings. Set
          // `VITE_PWA_DEV=1` to opt in for manual offline testing.
          enabled: process.env.VITE_PWA_DEV === '1',
          type: 'module',
        },
      }),
    ],
    define: {
      __VECTOR_BUILD__: JSON.stringify(buildInfo),
      'process.env.API_KEY': 'undefined',
      'process.env.GEMINI_API_KEY': 'undefined',
      'process.env.SENTRY_DSN': JSON.stringify(pages ? '' : env.SENTRY_DSN || ''),
      // Phase 4 §W1.5 — surface the Sentry release tag (typically the
      // commit SHA injected by CI) so the runtime SDK can match
      // exceptions to the sourcemaps the CI step uploaded.
      // Reads from process.env (NOT vite's loadEnv) because CI sets
      // these as workflow `env:` vars, not via .env files.
      'process.env.SENTRY_RELEASE': JSON.stringify(
        process.env.SENTRY_RELEASE || process.env.GITHUB_SHA || process.env.COMMIT_SHA || '',
      ),
      'process.env.SENTRY_ENV': JSON.stringify(
        process.env.SENTRY_ENV || (mode === 'production' ? 'production' : 'development'),
      ),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});
