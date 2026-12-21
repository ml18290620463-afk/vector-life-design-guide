import { entryDetails, chooseSupplement } from './pastEntryActions';
import { expect, test as base } from '@playwright/test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import express from 'express';
import { enterPrivateSpace } from './seedHelpers';

interface StaticSite {
  url: string;
  disconnect: () => Promise<void>;
  reconnect: () => Promise<void>;
}

// Playwright WebKit's offline flag rejects navigation before a worker can
// answer it. For local builds, stop the actual origin and reuse its port.
const test = base.extend<{ site: StaticSite }>({
  site: async ({ baseURL, context, browserName }, provideSite) => {
    const base = new URL(baseURL!);
    if (base.hostname !== '127.0.0.1' || browserName !== 'webkit') {
      await provideSite({
        url: base.href,
        disconnect: () => context.setOffline(true),
        reconnect: () => context.setOffline(false),
      });
      return;
    }
    const app = express();
    app.use(base.pathname, express.static('output/pages-build'));
    const server = createServer(app);
    const start = async (port = 0) => {
      server.listen(port, '127.0.0.1');
      await once(server, 'listening');
    };
    const stop = async () => {
      if (!server.listening) return;
      const done = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await done;
    };
    await start();
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('No test port');
      base.port = String(address.port);
      await provideSite({ url: base.href, disconnect: stop, reconnect: () => start(address.port) });
    } finally {
      await stop();
    }
  },
});

test('发布标识、安装范围和资源始终留在同一子目录', async ({ request, baseURL }) => {
  const base = new URL(baseURL!);
  const build = await request.get('./build-info.json?verify=' + Date.now());
  expect(build.ok()).toBe(true);
  const identity = await build.json();
  expect(identity.deployment).toBe('github-pages');
  if (process.env.VECTOR_EXPECT_REVISION) {
    expect(identity.revision).toBe(process.env.VECTOR_EXPECT_REVISION);
    expect(identity.modified).toBe(false);
  }
  const manifest = await (await request.get('./manifest.json')).json();
  expect(manifest.scope).toBe(base.pathname);
  expect(manifest.start_url).toBe(base.pathname);
  for (const icon of manifest.icons)
    expect(new URL(icon.src, base).href.startsWith(base.href)).toBe(true);
  const html = await (await request.get('./')).text();
  expect(html).toContain(
    'content="https://ml18290620463-afk.github.io/vector-life-design-guide/og-silk.png"',
  );
  expect(html).toContain("object-src 'none'; base-uri 'none'; form-action 'none'");
  expect(html).toContain(
    'connect-src https://ml18290620463-afk.github.io/vector-life-design-guide/ blob: data:;',
  );
  console.log('Pages revision', identity.revision, 'modified', identity.modified);
});

for (const width of [320, 390, 1440]) {
  test(
    '公开版首页、撤权、离线补充和重新解锁 ' + width,
    async ({ page, context, site, browserName }, info) => {
      const original = '今天沿河走了十五分钟。';
      const later = '第二天直接走到了桥边。';
      const issues: string[] = [];
      page.on('pageerror', (error) => issues.push(error.message));
      context.on('request', (request) => {
        if (request.method() === 'POST' || new URL(request.url()).pathname.startsWith('/api/')) {
          issues.push(request.method() + ' ' + new URL(request.url()).pathname);
        }
      });
      await page.setViewportSize({
        width,
        height: width === 320 ? 568 : width === 390 ? 844 : 900,
      });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const start = await page.goto(
        site.url + '?v=' + (process.env.VECTOR_EXPECT_REVISION?.slice(0, 7) ?? 'local'),
        { waitUntil: 'domcontentloaded' },
      );
      expect(start?.ok()).toBe(true);
      await expect(page).toHaveTitle('VECTOR · 矢量人生');
      const video = page.locator('.vector-silk-video video');
      const frame = () =>
        video.evaluate((v: HTMLVideoElement) => v.getVideoPlaybackQuality().totalVideoFrames);
      await expect.poll(frame, { timeout: 30000 }).toBeGreaterThan(0);
      const first = await frame();
      await expect.poll(frame).toBeGreaterThan(first + 2);
      await expect(video).toHaveAttribute(
        'src',
        width === 1440 ? /silk-flow-wide\./ : /silk-flow-mobile\./,
      );
      await page.screenshot({ path: info.outputPath('home.png') });
      await page.getByTestId('cover-initialize').click();
      await enterPrivateSpace(page);
      await expect(page.locator('#now-record-text')).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state), {
          timeout: 35000,
        })
        .toBe('activated');
      await page.locator('#now-record-text').fill(original);
      await page.getByLabel('保存到过去').click();
      const record = page.locator('.past-record');
      await expect(record).toContainText(original);
      const url = new URL(page.url());
      expect(url.pathname).toBe(new URL(site.url).pathname);
      expect(url.searchParams.get('page')).toBe('/past');
      const open = entryDetails(record);
      const dialog = page.getByRole('dialog', { name: '补充经历' });
      const toggle = dialog.locator('.supplement-access');
      const visible = record.getByRole('img', { name: 'AI 可见' });
      await open.click();
      await page.locator('.entry-access-menu summary').click();
      await page.getByRole('button', { name: '可见范围', exact: true }).click();
      const access = page.getByRole('dialog', { name: '可见范围' });
      await expect(access.getByRole('checkbox')).not.toBeChecked();
      await access.getByRole('checkbox').check();
      await access.getByRole('button', { name: '保存权限' }).click();
      const reader = page.getByRole('dialog', { name: '记录详情' });
      await expect(reader).toBeVisible();
      await expect(record.locator('.past-record__ai-badge')).toHaveCount(0);
      await expect(record.locator('.past-supplement')).toHaveCount(0);
      // A route handler can intercept navigations before the service worker on
      // WebKit/Firefox. Verify connectivity using a unique, uncached resource.
      const reachable = () =>
        page.evaluate(
          () =>
            new Promise<boolean>((resolve) => {
              const probe = new Image();
              probe.onload = () => resolve(true);
              probe.onerror = () => resolve(false);
              probe.src = './icon-192.png?probe=' + crypto.randomUUID();
            }),
        );
      expect(await reachable()).toBe(true);
      await site.disconnect();
      try {
        if (browserName !== 'webkit')
          expect(await page.evaluate(() => navigator.onLine)).toBe(false);
        expect(await reachable()).toBe(false);
        await reader.getByRole('button', { name: '补充', exact: true }).click();
        await expect(toggle).toHaveAttribute('aria-pressed', 'true');
        await toggle.click();
        await dialog.getByRole('textbox').fill(later);
        await page.screenshot({ path: info.outputPath('revoke.png'), animations: 'disabled' });
        await dialog.getByRole('button', { name: '保存', exact: true }).click();
        await expect(reader.locator('.past-supplement')).toContainText(later);
        await page.keyboard.press('Escape');
        await expect(visible).toHaveCount(0);
        await expect(record.locator('.past-supplement')).toContainText(later);
        const reload = await page.reload({ waitUntil: 'domcontentloaded' });
        if (browserName === 'chromium') expect(reload?.fromServiceWorker()).toBe(true);
        expect(await page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe(
          'activated',
        );
        expect(await reachable()).toBe(false);
        await enterPrivateSpace(page);
        await expect(record).toHaveCount(1);
        await expect(record.locator('.past-supplement')).toHaveCount(1);
        await expect(record).toContainText(later);
        await expect(visible).toHaveCount(0);
        await chooseSupplement(open);
        await expect(toggle).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
      } finally {
        await site.reconnect();
      }
      expect(await reachable()).toBe(true);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await enterPrivateSpace(page);
      await expect(record).toHaveCount(1);
      await expect(record.locator('.past-supplement')).toHaveCount(1);
      await expect(record).toContainText(later);
      await expect(visible).toHaveCount(0);
      await page.screenshot({ path: info.outputPath('restored.png'), animations: 'disabled' });
      expect(issues).toEqual([]);
    },
  );
}
