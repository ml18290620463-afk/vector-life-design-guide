import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Run the same checks against a local production build or the public static
// site. Each test gets a new, isolated browser profile with synthetic data.
const live = process.env.VECTOR_PAGES_LIVE === '1';
const engine = process.env.VECTOR_PAGES_ENGINE;
const browser =
  engine === 'webkit' || engine === 'firefox'
    ? ({ use: { browserName: engine } } as const)
    : base.projects![0];
const host = new URL(base.use!.baseURL!);
const site = new URL(
  '/vector-life-design-guide/',
  live ? 'https://ml18290620463-afk.github.io' : host,
);

export default defineConfig({
  ...base,
  projects: [{ ...browser, name: 'github-pages' }],
  use: { ...base.use, baseURL: site.href, trace: 'off' },
  testMatch: [
    '**/pages.pwa.ts',
    '**/pages-lookup.pwa.ts',
    '**/principle-continuity.spec.ts',
    '**/supplement-concurrency.spec.ts',
    ...(!live ? ['**/worker-update.pwa.ts'] : []),
  ],
  timeout: 120_000,
  workers: 2,
  webServer: live
    ? undefined
    : {
        command: `node node_modules/vite/bin/vite.js preview --mode pages --host 127.0.0.1 --port ${host.port} --strictPort`,
        url: site.href + 'build-info.json',
        reuseExistingServer: false,
      },
});
