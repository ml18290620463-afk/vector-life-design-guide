import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import express from 'express';
import { enterPrivateSpace } from './seedHelpers';

test('首次缓存资源中断后自动恢复，不打断书写，断网重开后仍只有一份', async ({ page, baseURL }) => {
  const app = express();
  const path = new URL(baseURL!).pathname;
  let requests = 0;
  app.get(path + 'icon-512.png', (_, res, next) => {
    if (++requests === 1) {
      res.status(503).set('Cache-Control', 'no-store').end();
      return;
    }
    next();
  });
  app.use(path, express.static('output/pages-build'));
  const server = createServer(app);
  const stop = async () => {
    if (!server.listening) return;
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  };
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No test port');
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('http://127.0.0.1:' + address.port + path + '?page=%2Fnow');
    await enterPrivateSpace(page);
    const text = '走到桥边才想起，今天换了一条路。';
    const input = page.locator('#now-record-text');
    await input.fill(text);
    await expect.poll(() => requests, { timeout: 18000 }).toBeGreaterThan(1);
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
    await expect(page.getByLabel('版本更新')).toHaveCount(0);
    await expect(input).toHaveValue(text);
    await page.getByLabel('保存到过去').click();
    await expect(page.locator('.past-record')).toContainText(text);
    await stop();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await enterPrivateSpace(page);
    await expect(page.locator('.past-record')).toHaveCount(1);
    await expect(page.locator('.past-record')).toContainText(text);
  } finally {
    await stop();
  }
});

// Serve a real Pages bundle over a dedicated origin. Changing the worker's
// bytes exercises browser activation without publishing a fake release.
test('确认更新只重载本页，首次打开和其他窗口的书写均受保护', async ({ page, context, baseURL }) => {
  const app = express();
  const path = new URL(baseURL!).pathname;
  const script = await readFile('output/pages-build/sw.js', 'utf8');
  let version = 1;
  app.get(path + 'sw.js', (_, res) => {
    res
      .type('application/javascript')
      .set('Cache-Control', 'no-store')
      .send(script + '\n// rev ' + version);
  });
  app.use(path, express.static('output/pages-build'));
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No test port');
    const url = 'http://127.0.0.1:' + address.port + path + '?page=%2Fnow';
    await page.goto(url);
    await enterPrivateSpace(page);
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
    const other = await context.newPage();
    await other.goto(url);
    await enterPrivateSpace(other);
    const text = '写到一半，先留在这里。';
    await other.locator('#now-record-text').fill(text);
    const navigations: string[] = [];
    other.on('framenavigated', (frame) => {
      if (frame === other.mainFrame()) navigations.push(frame.url());
    });
    version++;
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update();
    });
    const ready = page.getByRole('button', { name: '保存好了，更新' });
    await expect(ready).toBeVisible({ timeout: 20000 });
    const later = other.getByRole('button', { name: '稍后', exact: true });
    if (await later.isVisible()) await later.click();
    await ready.click();
    await expect(page.locator('#now-record-text')).toBeVisible();
    await page.getByRole('button', { name: '确认重新载入' }).click();
    await expect(page.getByTestId('space-pass')).toBeVisible();
    await enterPrivateSpace(page);
    await expect(page.getByLabel('版本更新')).toHaveCount(0);
    await expect(other.locator('#now-record-text')).toHaveValue(text);
    expect(navigations).toEqual([]);
    await other.locator('#now-record-text').fill(text + '再多写一句。');
    await other.getByLabel('保存到过去').click();
    await expect(other.locator('.past-record')).toContainText(text + '再多写一句。');
  } finally {
    const done = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await done;
  }
});
