import type { Page } from '@playwright/test';

/** Tests for protected-vault features use a fixture created through the real
 * storage API. First-run UX is tested separately without this fixture. */
export interface SeedOnboardedAppOptions {
  /** Master password for the new vault. Stable so re-seeding the
   *  same machine produces identical hashes. */
  password?: string;
}

/**
 * Start a flow from the real first-run surface.
 *
 * The application deliberately persists vault state in IndexedDB.  Clearing
 * only cookies or localStorage leaves a previous onboarding session intact,
 * which makes entry-flow tests depend on execution order. Use Chromium's
 * storage protocol before opening the app, so React reads a clean state.
 */
export const resetPersistentAppState = async (page: Page): Promise<void> => {
  // Clear storage before the app opens IndexedDB.  Clearing after `goto()`
  // can be blocked by the vault's already-open database connection, leaving
  // the test on a later onboarding step.
  const port = process.env.E2E_PORT ?? '3710';
  const origin = `http://127.0.0.1:${port}`;
  const client = await page.context().newCDPSession(page);
  try {
    await client.send('Storage.clearDataForOrigin', {
      origin,
      storageTypes: 'all',
    });
  } finally {
    await client.detach();
  }
  await page.goto('/', { waitUntil: 'domcontentloaded' });
};

export const seedOnboardedApp = async (
  page: Page,
  options: SeedOnboardedAppOptions = {},
): Promise<void> => {
  const password = options.password ?? 'VectorVisual123!';

  await resetPersistentAppState(page);

  await page.getByTestId('cover-initialize').click();
  await enterPrivateSpace(page, password);
  await page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('button', { name: /^过去/ })
    .click();
};

/** Isolated test profiles use the browser's download path. Never touch the OS clipboard. */
export async function saveTestKey(page: Page) {
  await page.getByTestId('space-key').waitFor({ state: 'visible' });
  await page.evaluate(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: undefined });
  });
  const saved = page.waitForEvent('download');
  await page.getByTestId('space-submit').click();
  await (await saved).delete();
}

export async function enterPrivateSpace(page: Page, password = 'VectorVisual123!') {
  const field = page.getByTestId('space-pass');
  await field.waitFor({ state: 'visible' });
  const create = await page.getByTestId('space-repeat').isVisible();
  await field.fill(password);
  if (create) await page.getByTestId('space-repeat').fill(password);
  await page.getByTestId('space-submit').click();
  if (create) await saveTestKey(page);
  await page.getByRole('navigation').first().waitFor({ state: 'visible' });
}
