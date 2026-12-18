import { expect, test, type Page, type Route } from '@playwright/test';
import { enterPrivateSpace } from './seedHelpers';

const modules = {
  now: '#now-record-text',
  past: 'input[aria-label="搜索记录"]',
  future: '.future-page',
  avatar: '.avatar-page-controls',
};
type Workspace = keyof typeof modules;
const routes: Workspace[] = ['past', 'future', 'avatar', 'now'];
async function visit(p: Page, route: Workspace) {
  const response = await p.goto('/' + route, { waitUntil: 'domcontentloaded' });
  await enterPrivateSpace(p);
  await expect(p.locator(modules[route]).first()).toBeVisible();
  return response;
}
// Probe the network as well as the browser's online indicator.
async function networkReachable(page: Page) {
  return page.evaluate(async () => {
    try {
      const res = await fetch('/api/health?probe=' + crypto.randomUUID(), { cache: 'no-store' });
      return res.ok && (await res.json()).status === 'ok';
    } catch {
      return false;
    }
  });
}
for (const width of [390, 1440]) {
  for (const warm of [false, true]) {
    test(
      '离线保存和恢复联网只保留一份 · ' + width + ' · ' + (warm ? '访问过四个模块' : '仅访问现在'),
      async ({ page, context }, testInfo) => {
        const problems: string[] = [];
        const observe = (p: Page) => {
          p.on('pageerror', (error) => problems.push(error.message));
          p.on('requestfailed', (request) => {
            if (['document', 'script', 'stylesheet'].includes(request.resourceType()))
              problems.push(request.resourceType() + ' ' + new URL(request.url()).pathname);
          });
        };
        observe(page);
        context.on('page', observe);
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        await page.goto('/');
        await page.getByTestId('cover-initialize').click();
        await enterPrivateSpace(page);
        await expect(page.locator(modules.now)).toBeVisible();
        await expect
          .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state), {
            timeout: 20_000,
          })
          .toBe('activated');
        if (warm) for (const route of routes) await visit(page, route);
        expect(await networkReachable(page)).toBe(true);
        // Headless Shell 147 can restore connectivity in fresh tabs.
        // Block all outbound network requests, including the worker's own
        // requests, while allowing local responses from its precache.
        const disconnect = (route: Route) => route.abort('internetdisconnected');
        await context.route('**/*', disconnect);
        await context.setOffline(true);
        expect(await networkReachable(page)).toBe(false);
        expect(await page.evaluate(() => navigator.onLine)).toBe(false);
        const text = '离线步行记录·' + testInfo.repeatEachIndex;
        await page.locator(modules.now).fill(text);
        await page.getByLabel('保存到过去').click();
        await expect(page.locator('.past-record')).toHaveCount(1);
        await expect(page.locator('.past-record')).toContainText(text);
        for (const route of routes) {
          const next = await context.newPage();
          await next.setViewportSize(page.viewportSize()!);
          const response = await visit(next, route);
          expect(response?.fromServiceWorker()).toBe(true);
          expect(await next.evaluate(() => navigator.serviceWorker.controller?.state)).toBe(
            'activated',
          );
          expect(await networkReachable(next)).toBe(false);
          if (route === 'past') await expect(next.locator('.past-record')).toContainText(text);
          await next.close();
        }
        await context.unroute('**/*', disconnect);
        await context.setOffline(false);
        expect(await networkReachable(page)).toBe(true);
        await visit(page, 'past');
        await expect(page.locator('.past-record')).toHaveCount(1);
        await expect(page.locator('.past-record')).toContainText(text);
        expect(problems).toEqual([]);
      },
    );
  }
}
