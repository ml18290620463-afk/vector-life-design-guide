import { expect, test, type Page } from '@playwright/test';

// This mounts the real future module inside the mobile shell. Keep the test
// focused on the Direction / Progress sections and the compact direction editor.
const harness = `<!doctype html><html lang="zh-CN" class="vector-force-mobile mobile-product-active">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Future browser integration</title><link rel="stylesheet" href="/index.css"><link rel="stylesheet" href="/styles/app-global.css"></head>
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

for (const width of [320, 393, 768, 1280]) {
  test(`future directions stay usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await mount(page);
    const tabs = page.getByRole('tablist', { name: '未来' });
    await expect(tabs.getByRole('tab')).toHaveCount(2);
    await expect(tabs.getByRole('tab', { name: '定向' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('button', { name: '+ 新建定向' })).toBeVisible();
    await page.getByRole('button', { name: '+ 新建定向' }).click();
    const editor = page.getByRole('dialog', { name: '新建定向' });
    await expect(editor.getByRole('textbox', { name: '定向' })).toBeVisible();
    await expect(editor.getByRole('textbox', { name: '下一步行动' })).toBeVisible();
    await expect(editor.getByRole('textbox')).toHaveCount(2);
    await editor.getByRole('button', { name: '返回' }).click();
    await page.getByRole('button', { name: '已归档' }).click();
    await expect(page.getByText('还没有归档的定向')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}
