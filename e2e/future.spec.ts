import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// This is a browser integration harness, NOT an authentication bypass in the app.
// Playwright serves this document only in its disposable context. It mounts the
// production mobile shell/component and uses the real IndexedDB repository.
const harness = `<!doctype html><html lang="zh-CN" class="light vector-force-mobile">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Future browser integration</title><link rel="stylesheet" href="/index.css"><link rel="stylesheet" href="/styles/app-global.css"><link rel="stylesheet" href="/styles/theme-v1.css"><link rel="stylesheet" href="/styles/design-tokens.css"><link rel="stylesheet" href="/styles/refinement.css"><link rel="stylesheet" href="/styles/silk-palette.css"><link rel="stylesheet" href="/styles/vector-silk-tokens.css"><link rel="stylesheet" href="/styles/vector-silk-shell.css"><link rel="stylesheet" href="/styles/experiences.css"><link rel="stylesheet" href="/styles/global-type.css"></head>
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
  await expect(page.getByRole('tablist', { name: '未来' })).toBeVisible();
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
    await expect(page.locator('.future-page')).toHaveCSS('color', 'rgb(48, 61, 75)');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(238, 241, 247)');
    await page.getByRole('button', { name: '+ 新建定向' }).click();
    await page.getByRole('textbox', { name: '定向', exact: true }).fill('阅读计划');
    await page.getByRole('button', { name: '保存', exact: true }).click();
    const card = page.getByRole('article', { name: '阅读计划' });
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: '阅读计划', exact: true }).click();
    await page.getByRole('dialog').getByLabel('下一步行动').fill('读第一章');
    await page.getByRole('button', { name: '保存行动', exact: true }).click();
    await expect(page.getByRole('tab', { name: '推进', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByText(/设定行动 · 读第一章/)).toBeVisible();
    const progress = page.getByRole('article', { name: '推进：阅读计划' });
    await progress.getByRole('button', { name: '+ 卡点' }).click();
    await expect(progress.getByRole('textbox')).toHaveCount(1);
    await progress.getByRole('textbox').fill('今天感觉焦虑');
    await progress.getByRole('textbox').press('Enter');
    await expect(progress.getByRole('textbox')).toHaveCount(0);
    await expect
      .poll(async () => (await snapshot(page)).state.events.at(-1)?.blockerType)
      .toBe('emotion');
    await progress.getByRole('button', { name: '↻ 调整' }).click();
    await progress.getByRole('textbox').fill('读两页');
    await progress.getByRole('textbox').press('Enter');
    await expect(progress.getByRole('textbox')).toHaveCount(0);
    await expect(progress.getByText('读两页', { exact: true })).toBeVisible();
    await progress.getByRole('button', { name: '+ 进展' }).click();
    await progress.getByRole('textbox').press('Escape');
    await expect(progress.getByRole('textbox')).toHaveCount(0);
    await page.screenshot({ path: `/tmp/vector-direction-${width}.png`, fullPage: true });
    await progress.getByRole('button', { name: '✓ 完成' }).click();
    await expect(progress.getByRole('textbox')).toBeVisible();
    await progress.getByRole('textbox').press('Escape');
    await expect(progress).toHaveCount(0);
    await page.getByRole('tab', { name: '定向', exact: true }).click();
    await expect.poll(async () => (await snapshot(page)).state.events.at(-1)?.kind).toBe('advance');
    await card.locator('summary').click();
    await card.getByRole('button', { name: '放弃', exact: true }).click();
    await expect(card).toHaveCount(0);
    await page.getByRole('button', { name: '已归档' }).click();
    await expect(card).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const result = await new AxeBuilder({ page }).include('.future-page').analyze();
    expect(result.violations).toEqual([]);
  });
}
