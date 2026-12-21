import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// This is a browser integration harness, NOT an authentication bypass in the app.
// Playwright serves this document only in its disposable context. It mounts the
// production mobile shell/component and uses the real IndexedDB repository.
const harness = `<!doctype html><html lang="zh-CN" class="light vector-force-mobile">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Future browser integration</title><link rel="stylesheet" href="/index.css"><link rel="stylesheet" href="/styles/app-global.css"><link rel="stylesheet" href="/styles/design-tokens.css"><link rel="stylesheet" href="/styles/refinement.css"><link rel="stylesheet" href="/styles/silk-palette.css"><link rel="stylesheet" href="/styles/vector-silk-tokens.css"><link rel="stylesheet" href="/styles/vector-silk-shell.css"><link rel="stylesheet" href="/styles/experiences.css"><link rel="stylesheet" href="/styles/global-type.css"></head>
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

test.beforeEach(async ({ context, baseURL }) => {
  await context.grantPermissions(['local-network-access'], { origin: baseURL! });
});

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

for (const width of [320, 390, 1440]) {
  test(`two-layer Future lifecycle and accessibility ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mount(page);
    await expect(page.locator('.future-page')).toHaveCSS('color', 'rgb(48, 61, 75)');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(238, 241, 247)');
    const directionTab = page.getByRole('tab', { name: '定向', exact: true });
    await expect(page.getByRole('button', { name: '已归档' })).toHaveCount(0);
    await directionTab.press('ArrowRight');
    await expect(page.getByRole('tab', { name: '推进', exact: true })).toBeFocused();
    await page.keyboard.press('Home');
    await expect(directionTab).toBeFocused();
    await page.getByRole('button', { name: '+ 新建定向' }).click();
    await page.getByRole('textbox', { name: '定向', exact: true }).fill('阅读计划');
    await page.getByRole('button', { name: '保存', exact: true }).click();
    const btn = (name: string) => page.getByRole('button', { name, exact: true });
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveCount(0);
    await page.getByRole('tab', { name: '推进' }).click();
    await btn('新建推进').click();
    await dialog.getByLabel('推进名称').fill('读第一章');
    await dialog.locator('summary').click();
    await dialog.getByRole('checkbox', { name: '阅读计划' }).check();
    await page.screenshot({
      path: test.info().outputPath('vector-create-' + width + '.png'),
      animations: 'disabled',
    });
    await dialog.locator('summary').click();
    await expect(dialog.locator('summary')).toContainText('阅读计划');
    await btn('保存').click();
    const row = page.getByRole('article', { name: '读第一章' });
    await expect(row).toContainText('读第一章');
    await row.getByRole('button').click();
    const input = page.getByRole('textbox', { name: '更新进展' });
    await input.fill('今天感觉焦虑');
    await input.press('Enter');
    await expect(page.locator('.future-trail p').filter({ hasText: '今天感觉焦虑' })).toBeVisible();
    await expect
      .poll(async () => (await snapshot(page)).state.progress?.[0].notes[0]?.blockerType)
      .toBe('emotion');
    await input.fill('改成读两页');
    await input.press('Enter');
    await expect(page.locator('.future-trail p').filter({ hasText: '改成读两页' })).toBeVisible();
    const state = (await snapshot(page)).state;
    expect(state.progress?.[0].notes[0]?.kind).toBe('pivot');
    expect(state.progress?.[0].directionIds).toEqual([state.directions[0].id]);
    await page.screenshot({
      path: test.info().outputPath('vector-progress-input-' + width + '.png'),
      animations: 'disabled',
    });
    for (const action of [btn('管理推进'), btn('更新进展'), btn('进展操作').first()]) {
      const bounds = await action.boundingBox();
      expect(bounds?.height).toBeGreaterThanOrEqual(44);
      expect(bounds?.width).toBeGreaterThanOrEqual(44);
    }
    await btn('管理推进').click();
    const options = page.getByRole('group', { name: '管理推进' });
    await expect(options).toHaveAccessibleDescription('读第一章');
    expect(
      (await options.locator('label.future-privacy').boundingBox())!.height,
    ).toBeGreaterThanOrEqual(44);
    await expect(options.getByRole('button')).toHaveText(['修改推进名称', '结束推进', '删除推进']);
    await options.getByRole('button', { name: '删除推进' }).click();
    await dialog.getByRole('button', { name: '取消' }).click();
    await expect(btn('管理推进')).toBeFocused();
    await btn('管理推进').click();
    await options.getByRole('button', { name: '修改推进名称' }).click();
    await expect(dialog.getByRole('checkbox')).toHaveCount(0);
    await dialog.getByRole('textbox').fill('读两页');
    await dialog.getByRole('button', { name: '保存' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(btn('管理推进')).toBeFocused();
    await expect(btn('阅读计划')).toBeVisible();
    await btn('返回').click();
    const changed = page.getByRole('article', { name: '读两页' });
    await expect(changed).toContainText('改成读两页');
    await expect(changed).not.toContainText('今天感觉焦虑');
    await expect(changed.getByRole('button')).toBeFocused();
    await page.screenshot({
      path: test.info().outputPath('vector-progress-' + width + '.png'),
      animations: 'disabled',
    });
    await changed.getByRole('button').click();
    await btn('管理推进').click();
    await btn('结束推进').click();
    await expect(changed).toHaveCount(0);
    await btn('行动历史').click();
    await expect(changed).toBeVisible();
    await btn('返回').click();
    await directionTab.click();
    const card = page.getByRole('article', { name: '阅读计划' });
    await expect(card.locator('time')).toHaveText(/^\d{4}\.\d{2}\.\d{2}$/);
    await card.getByRole('button').click();
    await expect(input).toHaveCount(0);
    await btn('管理定向').click();
    await page.keyboard.press('Escape');
    await expect(btn('管理定向')).toBeFocused();
    await btn('返回').click();
    await expect(card.getByRole('button')).toBeFocused();
    const status = card.getByRole('combobox');
    await status.focus();
    await status.selectOption('completed');
    await expect(status).toHaveValue('completed');
    await expect(status).toBeFocused();
    const filter = page.getByRole('combobox', { name: '按状态筛选' });
    await filter.selectOption('paused');
    await expect(card).toHaveCount(0);
    await expect(btn('显示全部定向')).toBeVisible();
    await filter.selectOption('completed');
    await expect(card).toBeVisible();
    await filter.selectOption('all');
    await expect(status).toHaveValue('completed');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const result = await new AxeBuilder({ page }).include('.future-page').analyze();
    expect(result.violations).toEqual([]);
  });
}

test('从行动开始，之后关联多个定向、修改和解除关联', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mount(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const tabs = (name: string) => page.getByRole('tab', { name, exact: true });
  const editor = page.getByRole('dialog');
  const save = async () => {
    await editor.getByRole('button', { name: '保存', exact: true }).click();
    await expect(editor).toHaveCount(0);
  };
  await tabs('推进').click();
  await page.screenshot({
    path: test.info().outputPath('vector-empty.png'),
    animations: 'disabled',
  });
  for (const [name, note] of [
    ['准备第一次半马', '周日沿江跑了 6 公里，后半程膝盖有点紧。'],
    ['整理家里的老照片', ''],
    ['做一本旅行手记', '把这次在大理拍的照片洗出来了。挑了十二张，准备周末和朋友一起排版。'],
  ]) {
    await button('新建推进').click();
    await editor.getByLabel('推进名称').fill(name);
    if (note) await editor.locator('textarea').fill(note);
    await save();
  }
  await page.screenshot({
    path: test.info().outputPath('vector-list.png'),
    animations: 'disabled',
  });
  const title = page.locator('.future-progress-action strong').first();
  const excerpt = page.locator('.future-excerpt').first();
  await expect(title).toHaveCSS('font-size', '14px');
  await expect(title).toHaveCSS('font-weight', '500');
  await expect(excerpt).toHaveCSS('font-size', '13px');
  await expect(excerpt).toHaveCSS('font-weight', '400');
  expect((await new AxeBuilder({ page }).include('.future-page').analyze()).violations).toEqual([]);
  await tabs('定向').click();
  await button('+ 新建定向').click();
  await editor.getByLabel('定向', { exact: true }).fill('让运动成为生活的一部分');
  await editor.getByLabel('初衷（选填）').fill('希望工作再忙，也能给身体留一点时间。');
  await editor.locator('summary').click();
  await editor.getByRole('checkbox', { name: '准备第一次半马' }).check();
  await save();
  await button('让运动成为生活的一部分').click();
  await expect(button('准备第一次半马')).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('vector-related.png'),
    animations: 'disabled',
  });
  await button('准备第一次半马').click();
  await button('管理推进').click();
  await page.screenshot({
    path: test.info().outputPath('vector-more.png'),
    animations: 'disabled',
  });
  await expect(page.getByRole('group', { name: '管理推进' })).not.toContainText('关联定向');
  await page.keyboard.press('Escape');
  await button('关联定向').click();
  await expect(editor.getByRole('checkbox')).toBeChecked();
  await expect(editor.getByRole('textbox')).toHaveCount(0);
  await editor.getByRole('button', { name: '新建定向' }).click();
  await expect(editor.getByLabel('新建定向')).toBeFocused();
  await editor.getByLabel('新建定向').fill('多认识一些跑步的朋友');
  await save();
  await expect(button('多认识一些跑步的朋友')).toBeVisible();
  await expect(button('让运动成为生活的一部分')).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('vector-links.png'),
    animations: 'disabled',
  });
  await button('让运动成为生活的一部分').click();
  await button('准备第一次半马').click();
  await button('关联定向').click();
  await editor.getByRole('checkbox', { name: '让运动成为生活的一部分' }).uncheck();
  await save();
  await expect(button('让运动成为生活的一部分')).toHaveCount(0);
  await expect(button('多认识一些跑步的朋友')).toBeVisible();
  await button('返回').click();
  await expect(button('准备第一次半马')).toHaveCount(0);
  await button('返回').click();
  await tabs('推进').click();
  await expect(page.getByText(/周日沿江/)).toBeVisible();
});
