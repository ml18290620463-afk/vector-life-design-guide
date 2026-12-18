import { expect, test, type Page } from '@playwright/test';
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
  await p.goto('/' + route, { waitUntil: 'domcontentloaded' });
  await enterPrivateSpace(p);
  await expect(p.locator(modules[route]).first()).toBeVisible();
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
        await context.setOffline(true);
        expect(
          await page.evaluate(async () => {
            try {
              await fetch('/api/health?offline=1', { cache: 'no-store' });
              return false;
            } catch {
              return !navigator.onLine;
            }
          }),
        ).toBe(true);
        const text = '离线步行记录·' + testInfo.repeatEachIndex;
        await page.locator(modules.now).fill(text);
        await page.getByLabel('保存到过去').click();
        await expect(page.locator('.past-record')).toHaveCount(1);
        await expect(page.locator('.past-record')).toContainText(text);
        for (const route of routes) {
          const next = await context.newPage();
          await next.setViewportSize(page.viewportSize()!);
          await visit(next, route);
          expect(
            await next.evaluate(() => !navigator.onLine && !!navigator.serviceWorker.controller),
          ).toBe(true);
          if (route === 'past') await expect(next.locator('.past-record')).toContainText(text);
          await next.close();
        }
        await context.setOffline(false);
        await visit(page, 'past');
        await expect(page.locator('.past-record')).toHaveCount(1);
        await expect(page.locator('.past-record')).toContainText(text);
        expect(problems).toEqual([]);
      },
    );
  }
}
