import { defineConfig, devices } from '@playwright/test';

process.env.NO_PROXY = [process.env.NO_PROXY, '127.0.0.1', 'localhost'].filter(Boolean).join(',');

// Keep automated tests separate from the user-facing dev server (3010).
// Parallel CI jobs can opt into their own port with E2E_PORT; a stable default
// makes local runs repeatable and avoids attaching to a stale server.
const requestedPort = process.env.E2E_PORT;
const port = requestedPort ? Number(requestedPort) : 3710;

if (!Number.isInteger(port) || port < 1024 || port > 64_535) {
  throw new Error(
    `E2E_PORT must be an integer from 1024 to 64535 (reserving the HMR port); received: ${requestedPort}`,
  );
}
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: {
    timeout: 10_000,
    // Phase 3 §3.f visual regression baselines. We pin the diff
    // tolerance to 2 % pixels so subpixel font rendering between
    // macOS / Linux CI doesn't trip the suite while still catching
    // any layout / colour regression. Per-test overrides
    // (`maxDiffPixelRatio: 0.05` etc.) are still allowed.
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.02,
    },
  },
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  webServer: {
    // Run TypeScript through Node's loader rather than the `tsx` CLI. In a
    // linked worktree the CLI tries to allocate its IPC socket beside the
    // dependency tree, which can belong to another checkout and make E2E
    // startup fail before the app is even served.
    command: `E2E_PORT=${port} PORT=${port} HOST=127.0.0.1 VITE_DEV_PORT=${port} VITE_DEV_HOST=127.0.0.1 VITE_HMR_PORT=${port + 1000} node --import tsx server.ts`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(process.env.E2E_BROWSER_CHANNEL ? { channel: process.env.E2E_BROWSER_CHANNEL } : {}),
      },
    },
  ],
});
