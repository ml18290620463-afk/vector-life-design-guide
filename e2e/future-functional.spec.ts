import { enterPrivateSpace } from './seedHelpers';
import { expect, test, type Page } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';

async function enterFuture(page: Page) {
  await page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('button', { name: /^未来/ })
    .click();
}
// Check persistence itself, so a silent save cannot make this test pass too early.
async function storedDirectionDraft(page: Page) {
  return page.evaluate(async () => {
    const path = '/services/futureDraftRepository.ts';
    const { loadFutureDrafts } = (await import(
      path
    )) as typeof import('../services/futureDraftRepository');
    const vaultPath = '/services/vaultTransaction.ts';
    const { VaultConflictError } = (await import(
      vaultPath
    )) as typeof import('../services/vaultTransaction');
    try {
      const row = await loadFutureDrafts();
      return { encrypted: row.encrypted, fields: row.drafts['v2:direction:new']?.fields };
    } catch (error) {
      // A newer keystroke may commit between the snapshot and its read check.
      if (error instanceof VaultConflictError) return null;
      throw error;
    }
  });
}

async function reloadAndUnlock(page: Page) {
  await page.reload();
  const password = page.getByTestId('space-pass');
  await password.waitFor({ state: 'visible' });
  await password.fill('VectorVisual123!');
  await page
    .getByRole('button', { name: /进入|解锁/ })
    .last()
    .click();
  await enterFuture(page);
}
async function createDirection(page: Page, title: string, step: string) {
  await page.getByRole('button', { name: '+ 新建定向' }).click();
  const editor = page.getByRole('dialog', { name: '新建定向' });
  await editor.getByRole('textbox', { name: '定向' }).fill(title);
  await editor.getByRole('button', { name: '保存', exact: true }).click();
  await page.getByRole('button', { name: title, exact: true }).click();
  await page.getByRole('button', { name: '关联推进' }).click();
  await page.getByRole('dialog').getByLabel('新建推进').fill(step);
  await page.getByRole('dialog').getByRole('button', { name: '保存' }).click();
  await expect(page.getByRole('button', { name: step })).toBeVisible();
  await page.getByRole('button', { name: '返回', exact: true }).click();
  await page.getByRole('tab', { name: '推进' }).click();
}

for (const width of [390, 1440]) {
  test(`未来方向、轻反馈与终态在刷新后保持 ${width}px`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 900 });
    await seedOnboardedApp(page);
    await enterFuture(page);
    await createDirection(page, '完成阅读计划', '阅读第一章');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    async function finishAndOpenHistory() {
      await button('阅读第一章').click();
      await button('管理推进').click();
      await button('结束推进').click();
      await button('行动历史').click();
      await page.getByRole('article', { name: '阅读第一章' }).getByRole('button').click();
    }
    await finishAndOpenHistory();
    await button('管理推进').click();
    await button('恢复推进').click();
    await button('阅读第一章').click();
    const input = page.getByRole('textbox', { name: '更新进展' });
    await input.fill('读完后想再做一次练习');
    await input.press('Enter');
    await expect(page.locator('.future-trail p').getByText('读完后想再做一次练习')).toBeVisible();
    await button('返回').click();
    await finishAndOpenHistory();
    await expect(page.getByText('读完后想再做一次练习')).toBeVisible();
    await reloadAndUnlock(page);
    await page.getByRole('tab', { name: '推进' }).click();
    await button('行动历史').click();
    await page.getByRole('article', { name: '阅读第一章' }).getByRole('button').click();
    await expect(page.getByText(/已结束/)).toBeVisible();
    await expect(page.getByText('读完后想再做一次练习')).toBeVisible();
    await button('返回').click();
    await button('返回').click();
    await page.getByRole('tab', { name: '定向' }).click();
    const completed = button('完成阅读计划');
    const tag = page.getByRole('combobox', { name: '完成阅读计划 · 状态' });
    await tag.selectOption('completed');
    await expect(tag).toHaveValue('completed');
    await expect(tag).toHaveAttribute('aria-disabled', 'false');
    await reloadAndUnlock(page);
    await expect(tag).toHaveValue('completed');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await completed.click();
    await button('管理定向').click();
    await button('删除定向').click();
    await page
      .getByRole('dialog', { name: '彻底删除' })
      .getByRole('button', { name: '彻底删除' })
      .click();
    const empty = page.getByRole('heading', { name: '选择，赋予时间方向。' });
    await expect(empty).toBeVisible();
    await reloadAndUnlock(page);
    await expect(empty).toBeVisible();
    await expect(page.getByText('完成阅读计划')).toHaveCount(0);
    await page.getByRole('tab', { name: '推进' }).click();
    await button('行动历史').click();
    await button('阅读第一章').click();
    await expect(page.getByText('读完后想再做一次练习')).toBeVisible();
  });
}

for (const width of [390, 1440]) {
  test(`未来极简草稿刷新恢复 ${width}px`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 900 });
    await seedOnboardedApp(page);
    await enterFuture(page);
    await page.getByRole('button', { name: '+ 新建定向' }).click();
    await page.getByRole('textbox', { name: '定向' }).fill('刷新后继续的规划草稿');
    await expect
      .poll(() => storedDirectionDraft(page))
      .toMatchObject({
        encrypted: true,
        fields: { text: '刷新后继续的规划草稿' },
      });
    await expect(page.getByRole('dialog').getByRole('status')).toHaveCount(0);
    await reloadAndUnlock(page);
    await page.getByRole('button', { name: '+ 新建定向' }).click();
    await expect(page.getByRole('textbox', { name: '定向' })).toHaveValue('刷新后继续的规划草稿');
    await expect(page.getByRole('dialog').getByRole('status')).toHaveText('已恢复草稿');
    await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByText('刷新后继续的规划草稿')).toBeVisible();
  });
}

for (const width of [390, 1440]) {
  test(`本机加密定向草稿逐字输入、组合输入与刷新恢复 ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.getByTestId('cover-initialize').click();
    await enterPrivateSpace(page);
    await enterFuture(page);
    const create = page.getByRole('button', { name: '+ 新建定向' });
    await create.click();
    const editor = page.getByRole('dialog', { name: '新建定向' });
    const title = editor.getByLabel('定向', { exact: true });
    const step = editor.getByLabel('初衷（选填）');
    const status = editor.getByRole('status');
    const text = '让跑步成为生活的一部分';
    await expect(title).toBeFocused();
    await title.fill(text);
    await expect.poll(async () => (await storedDirectionDraft(page))?.encrypted).toBe(true);
    await expect(editor.getByText('本机草稿未加密')).toHaveCount(0);
    await step.click();
    await page.keyboard.type('ABC', { delay: 220 });
    await expect(step).toHaveValue('ABC');
    await expect(step).toBeFocused();
    await expect(title).toHaveValue(text);
    await page.keyboard.press('Shift+Tab');
    await expect(title).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(step).toBeFocused();
    // Tab can select the field contents. Collapse that selection before composing.
    await page.keyboard.press('ArrowRight');
    await expect(step).toHaveJSProperty('selectionStart', 3);
    await expect(step).toHaveJSProperty('selectionEnd', 3);
    const client = await page.context().newCDPSession(page);
    await client.send('Input.imeSetComposition', {
      text: 'pao',
      selectionStart: 3,
      selectionEnd: 3,
    });
    await expect(step).toHaveValue('ABCpao');
    await expect
      .poll(() => storedDirectionDraft(page))
      .toMatchObject({
        encrypted: true,
        fields: { text, why: 'ABCpao' },
      });
    await expect(status).toHaveCount(0);
    await client.send('Input.insertText', { text: '跑步' });
    await client.detach();
    await expect(step).toHaveValue('ABC跑步');
    await page.context().grantPermissions(['clipboard-write']);
    await page.evaluate(() => navigator.clipboard.writeText('一公里'));
    await page.keyboard.press('ControlOrMeta+v');
    await expect(step).toHaveValue('ABC跑步一公里');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(step).toHaveValue('ABC跑步');
    await expect
      .poll(() => storedDirectionDraft(page))
      .toMatchObject({
        encrypted: true,
        fields: { text, why: 'ABC跑步' },
      });
    await expect(status).toHaveCount(0);
    await expect(title).toHaveValue(text);
    await page.reload();
    await enterPrivateSpace(page);
    await enterFuture(page);
    await create.click();
    await expect(status).toHaveText('已恢复草稿');
    await expect(title).toHaveValue(text);
    await expect(step).toHaveValue('ABC跑步');
    await page.keyboard.press('Escape');
    await expect(create).toBeFocused();
  });
}
