import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// This is a browser integration harness, NOT an authentication bypass in the app.
// Playwright serves this document only in its disposable context. It mounts the
// production mobile shell/component and uses the real IndexedDB repository.
const harness = `<!doctype html><html lang="zh-CN" class="vector-force-mobile">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Future browser integration</title><link rel="stylesheet" href="/index.css"><link rel="stylesheet" href="/styles/app-global.css"></head>
<body><main id="future-test-root" style="width:100%"></main><script type="module">
import RefreshRuntime from '/@react-refresh';
RefreshRuntime.injectIntoGlobalHook(window);
window.$RefreshReg$ = () => {};
window.$RefreshSig$ = () => (type) => type;
window.__vite_plugin_react_preamble_installed__ = true;
const { default: React } = await import('/node_modules/.vite/deps/react.js');
const { default: ReactDOM } = await import('/node_modules/.vite/deps/react-dom_client.js');
const { createElement } = React;
const { createRoot } = ReactDOM;
const { FuturePage } = await import('/features/future/FuturePage.tsx');
const { MobileShell } = await import('/features/mobile/MobileShell.tsx');
createRoot(document.getElementById('future-test-root')).render(
  createElement(MobileShell, {activeTab:'future',language:'zh',onTabChange:()=>{}},
    createElement(FuturePage, {entries:[],onSelectEntry:()=>{}})));
</script></body></html>`;

async function mount(page: Page) {
  await page.route('**/__future-spec', (route) =>
    route.fulfill({ contentType: 'text/html', body: harness }),
  );
  await page.goto('/__future-spec');
  await expect(page.getByRole('tablist', { name: '未来方向' })).toBeVisible();
}

async function snapshot(page: Page) {
  return page.evaluate(async () => {
    const path = '/services/futureRepository.ts';
    const repo = (await import(path)) as typeof import('../services/futureRepository');
    return repo.readFutureSnapshot();
  });
}

for (const width of [390, 1440]) {
  test(`two-layer Future lifecycle and accessibility ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mount(page);
    await page.getByRole('button', { name: '+ 新方向' }).click();
    await page.getByLabel('我想推进什么？').fill('阅读计划');
    await page.getByRole('button', { name: '保存', exact: true }).click();
    const card = page.getByRole('article', { name: '阅读计划' });
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: '设置下一步' }).click();
    await page.getByRole('dialog').getByRole('textbox').fill('读第一章');
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await card.getByRole('button', { name: '✓ 完成' }).click();
    await expect(card.getByRole('button', { name: '✓ 完成' })).toHaveCount(0);
    await expect(card.getByRole('button', { name: '+ 记卡点' })).toBeEnabled();
    await expect
      .poll(async () =>
        (await snapshot(page)).state.events.some(
          (e) => e.kind === 'advance' && e.content === '读第一章',
        ),
      )
      .toBe(true);
    await card.getByRole('button', { name: '+ 记卡点' }).click();
    await expect(page.getByRole('dialog').getByRole('textbox')).toHaveCount(1);
    await expect(page.getByRole('dialog').getByRole('checkbox')).toHaveCount(0);
    await page.getByRole('dialog').getByRole('textbox').fill('今天感觉焦虑');
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect
      .poll(async () => (await snapshot(page)).state.events.at(-1)?.blockerType)
      .toBe('emotion');
    await card.getByLabel('状态').selectOption('abandoned');
    await page.getByRole('tab', { name: '已归档' }).click();
    await expect(card).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const result = await new AxeBuilder({ page }).include('.future-page').analyze();
    expect(result.violations).toEqual([]);
  });
}
