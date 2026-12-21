import { entryDetails, chooseSupplement } from './pastEntryActions';
import { enterPrivateSpace } from './seedHelpers';
import { test, expect, type Page } from '@playwright/test';

async function savedEntries(page: Page) {
  return page.evaluate(async () => {
    const path = '/services/accountIdb.ts';
    const { get } = await import(path);
    return ((await get('vector_master_vault_entries')) ?? []) as Array<{
      content: string;
      aiVisibility?: string;
      supplements?: Array<{ content: string }>;
    }>;
  });
}

async function openAccess(p: Page) {
  await entryDetails(p.locator('.past-record')).click();
  await p.locator('.entry-access-menu summary').click();
  await p.getByRole('button', { name: '可见范围', exact: true }).click();
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`补充沿用原记录权限，保存时可直接撤回 AI 访问 ${viewport.width}`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    page.setDefaultTimeout(10000);
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByTestId('cover-initialize').click();
    await enterPrivateSpace(page);
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /^现在/ })
      .click();
    const content = `今天整理了自己的想法。`;
    const supplement = '后来把计划整理成了一页。';
    await page.getByLabel('此刻发生了什么？').fill(content);
    await page.getByLabel('保存到过去').click();
    await expect(page.getByTestId('past-page')).toBeVisible();
    const record = page.locator('.past-record').filter({ hasText: content });
    const time = await record.locator('.past-record__date').getAttribute('datetime');
    const detailsTrigger = entryDetails(record);
    const editor = page.getByRole('dialog', { name: '补充经历', exact: true });
    const toggle = page.getByRole('checkbox', { name: '允许分身参考' });
    const saved = async () => (await savedEntries(page)).find((e) => e.content === content);
    await expect.poll(async () => (await saved())?.aiVisibility).toBe('private');
    await expect(record.getByRole('img', { name: 'AI 可见' })).toHaveCount(0);
    await chooseSupplement(detailsTrigger);
    await expect(editor.getByRole('checkbox')).toHaveCount(0);
    await expect(editor.getByRole('textbox')).toBeEditable();
    await expect(editor.locator('.supplement-access')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.past-reading')).toBeVisible();
    await page.keyboard.press('Escape');
    await openAccess(page);
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.past-reading')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(detailsTrigger).toBeFocused();
    expect((await saved())?.aiVisibility).toBe('private');
    await openAccess(page);
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    await expect(toggle).toHaveAccessibleDescription(/原文和全部补充.*无法撤回/);
    const accessPanel = page.getByRole('dialog', { name: '可见范围' });
    expect((await accessPanel.boundingBox())!.height).toBeLessThan(viewport.height * 0.65);
    await page.screenshot({ path: testInfo.outputPath('privacy-choice.png') });
    await page.getByRole('button', { name: '保存权限' }).click();
    await expect.poll(async () => (await saved())?.aiVisibility).toBe('allowed');
    await expect(record.locator('.past-record__ai-badge')).toHaveCount(0);
    await page.locator('.past-reading').getByRole('button', { name: '补充', exact: true }).click();
    const input = editor.getByRole('textbox', { name: '补充内容' });
    await expect(input).toBeFocused();
    const badge = editor.locator('.supplement-access');
    await expect(badge).toHaveText('允许分身参考');
    await expect(editor.getByRole('checkbox')).toHaveCount(0);
    await expect(editor.getByRole('button', { name: '保存', exact: true })).toBeDisabled();
    const initial = (await input.boundingBox())!.height;
    await input.fill(supplement.repeat(60));
    expect((await input.boundingBox())!.height).toBeGreaterThan(initial);
    await input.fill(supplement);
    expect((await input.boundingBox())!.height).toBeLessThanOrEqual(initial + 1);
    await badge.click();
    await expect(badge).toHaveAttribute('aria-pressed', 'false');
    expect(await editor.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('supplement-consent.png') });
    expect((await saved())?.aiVisibility).toBe('allowed');
    expect((await saved())?.supplements ?? []).toHaveLength(0);
    await editor.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.locator('.past-reading')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(detailsTrigger).toBeFocused();
    await expect(record.getByRole('img', { name: 'AI 可见' })).toHaveCount(0);
    await expect(record.locator('.past-record__date')).toHaveAttribute('datetime', time!);
    await expect
      .poll(async () => {
        const entry = (await savedEntries(page)).find((e) => e.content === content);
        return {
          visibility: entry?.aiVisibility,
          supplementCount: entry?.supplements?.length,
        };
      })
      .toEqual({ visibility: 'private', supplementCount: 1 });
    await expect(page.getByText(supplement, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: testInfo.outputPath('private-supplement-saved.png'),
      fullPage: true,
    });
  });
}

for (const mode of ['撤权后补充', '新增私密内容后仅改权限']) {
  test('漏收跨页通知不能重新授权 · ' + mode, async ({ page, context }) => {
    test.setTimeout(60000);
    const appending = mode === '撤权后补充';
    const open = (p: Page) => chooseSupplement(entryDetails(p.locator('.past-record')));
    const toggle = (p: Page) => p.getByRole('dialog').getByRole('checkbox');
    const submit = (p: Page, text: boolean) =>
      p
        .getByRole('dialog')
        .getByRole('button', { name: text ? '保存' : '保存权限', exact: true })
        .click();
    const input = (p: Page) => p.getByRole('textbox', { name: '补充内容' });
    const source = '迟到的权限更新';
    const addition = '只有写字的人能看。';
    await page.goto('/now');
    await enterPrivateSpace(page);
    await page.locator('#now-record-text').fill(source);
    if (appending) await page.locator('.now-visibility-choice input').check();
    await page.getByLabel('保存到过去').click();
    if (appending) await open(page);
    else {
      await openAccess(page);
      await toggle(page).check();
    }
    const expectGrant = async () =>
      appending
        ? expect(page.locator('.supplement-access')).toHaveAttribute('aria-pressed', 'true')
        : expect(toggle(page)).toBeChecked();
    await expectGrant();

    // An inactive page may miss an update. The transaction must still
    // compare against the version shown when the user made the choice.
    const other = await context.newPage();
    await other.addInitScript(() => {
      const post = BroadcastChannel.prototype.postMessage;
      BroadcastChannel.prototype.postMessage = function (message) {
        if (message !== 'committed') post.call(this, message);
      };
    });
    await other.goto('/past');
    await enterPrivateSpace(other);
    if (appending) await openAccess(other);
    else await open(other);
    if (appending) await toggle(other).uncheck();
    else await input(other).fill(addition);
    await submit(other, !appending);
    await expect(other.locator('.past-reading')).toBeVisible();
    await expect.poll(async () => (await savedEntries(other))[0].aiVisibility).toBe('private');
    await page.bringToFront();
    await expectGrant();
    if (appending) await input(page).fill(addition);
    await submit(page, appending);
    await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible({ timeout: 3000 });
    const result = (await savedEntries(other))[0];
    expect(result.aiVisibility).toBe('private');
    expect(result.supplements ?? []).toHaveLength(appending ? 0 : 1);
    if (appending) await expect(input(page)).toHaveValue(addition);
    if (!appending) {
      await expect(toggle(page)).not.toBeChecked();
      await expect(toggle(page)).toBeFocused();
    } else await expect(page.locator('.supplement-access')).toHaveCount(0);
    if (!appending) {
      await expect(page.locator('.past-record')).toContainText(addition);
      await toggle(page).check();
    }
    await submit(page, appending);
    await expect(page.locator('.past-reading')).toBeVisible();
    const confirmed = (await savedEntries(other))[0];
    expect(confirmed.aiVisibility).toBe(appending ? 'private' : 'allowed');
    expect(confirmed.supplements).toHaveLength(1);
    expect(confirmed.supplements![0].content).toBe(addition);
  });
}
