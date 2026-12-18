import { test, expect, type Page } from '@playwright/test';

async function savedEntries(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('keyval-store');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<
        Array<{ content: string; aiVisibility?: string; supplements?: Array<{ content: string }> }>
      >((resolve, reject) => {
        const request = db
          .transaction('keyval')
          .objectStore('keyval')
          .get('vector_master_vault_entries');
        request.onsuccess = () => resolve(request.result ?? []);
        request.onerror = () => reject(request.error);
      });
    } finally {
      db.close();
    }
  });
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`补充沿用原记录权限，保存时可直接撤回 AI 访问 ${viewport.width}`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByTestId('cover-initialize').click();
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
    const append = record.getByRole('button', { name: '补充', exact: true });
    const editor = page.getByRole('dialog', { name: '补充经历', exact: true });
    const toggle = page.getByRole('checkbox', { name: '允许 AI 可见' });
    const saved = async () => (await savedEntries(page)).find((e) => e.content === content);
    await expect.poll(async () => (await saved())?.aiVisibility).toBe('private');
    await expect(record.getByRole('img', { name: 'AI 可见' })).toHaveCount(0);
    await append.click();
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    await page.keyboard.press('Escape');
    await expect(append).toBeFocused();
    expect((await saved())?.aiVisibility).toBe('private');
    await append.click();
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    await page.screenshot({ path: testInfo.outputPath('privacy-choice.png') });
    await editor.getByRole('button', { name: '保存并允许 AI 可见' }).click();
    await expect.poll(async () => (await saved())?.aiVisibility).toBe('allowed');

    await expect(record.getByRole('img', { name: 'AI 可见' })).toBeVisible();
    await append.click();
    const input = editor.getByRole('textbox', { name: '补充内容' });
    await expect(input).toBeFocused();
    await expect(toggle).toBeChecked();
    await expect(toggle).toHaveAccessibleDescription(/原文和全部补充.*无法撤回/);
    await expect(editor.getByText(/原文和全部补充/)).toBeHidden();
    await expect(editor.getByRole('button', { name: '保存并允许 AI 可见' })).toBeDisabled();
    const initial = (await input.boundingBox())!.height;
    await input.fill(supplement.repeat(60));
    expect((await input.boundingBox())!.height).toBeGreaterThan(initial);
    await input.fill(supplement);
    expect((await input.boundingBox())!.height).toBeLessThanOrEqual(initial + 1);
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await expect(toggle).toHaveAccessibleDescription(/无法撤回/);
    expect(await editor.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('supplement-consent.png') });
    expect((await saved())?.aiVisibility).toBe('allowed');
    expect((await saved())?.supplements ?? []).toHaveLength(0);
    await editor.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(append).toBeFocused();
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
