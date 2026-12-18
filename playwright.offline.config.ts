import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Exercise the service worker and production compression on a separate
// ephemeral origin. Development-mode workspaces intentionally lack a worker.
const server = base.webServer;
if (!server || Array.isArray(server)) throw new Error('Expected a single preview server');
export default defineConfig({
  ...base,
  webServer: { ...server, env: { VECTOR_SERVE_BUILD: '1' } },
  testMatch: '**/offline.pwa.ts',
  timeout: 100_000,
  repeatEach: 3,
  workers: 2,
});
