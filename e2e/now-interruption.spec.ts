import { expect, test } from '@playwright/test';
import { enterPrivateSpace } from './seedHelpers';

test('记录事务被中止后关闭页面，再次解锁恢复草稿并只保存一次', async ({ page, context }) => {
  test.setTimeout(60000);
  await page.goto('/now');
  await enterPrivateSpace(page);
  const text = '合成记录 · 事务中止后重试';
  const editor = page.locator('#now-record-text');
  await editor.fill(text);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      const request = original.call(this, value, ...(key === undefined ? [] : [key]));
      if (key === 'vector_master_vault_entries') {
        IDBObjectStore.prototype.put = original;
        this.transaction.addEventListener(
          'abort',
          () => (document.documentElement.dataset.testAborted = 'true'),
        );
        this.transaction.abort();
      }
      return request;
    };
  });
  await page.getByLabel('保存到过去').click();
  await expect(page.locator('html')).toHaveAttribute('data-test-aborted', 'true');
  await expect(editor).toHaveValue(text);
  const next = await context.newPage();
  await page.close({ runBeforeUnload: false });
  await next.goto('/now');
  await enterPrivateSpace(next);
  await expect(next.locator('#now-record-text')).toHaveValue(text);
  await next.getByLabel('保存到过去').click();
  const saved = next.locator('.past-record').filter({ hasText: text });
  await expect(saved).toHaveCount(1);
  await next.reload();
  await enterPrivateSpace(next);
  await expect(saved).toHaveCount(1);
});

test('手机可用高度收缩后仍可编辑、保存并返回原记录', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/now');
  await enterPrivateSpace(page);
  const field = page.locator('#now-record-text');
  await field.fill('一次短屏输入');
  await page.setViewportSize({ width: 390, height: 418 });
  await expect(field).toBeFocused();
  await expect(field).toBeInViewport();
  await field.press('End');
  await page.keyboard.insertText('，保留光标。');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel('保存到过去').click();
  await page.getByText('一次短屏输入，保留光标。', { exact: true }).click();
  const detail = page.getByRole('dialog', { name: '记录详情' });
  await detail.getByRole('button', { name: '补充', exact: true }).click();
  const editor = page.getByRole('dialog', { name: '补充经历' });
  const note = editor.getByRole('textbox');
  await note.fill('补充内容。'.repeat(45));
  await page.setViewportSize({ width: 390, height: 418 });
  await expect(note).toBeFocused();
  await expect(note).toBeInViewport();
  const save = editor.getByRole('button', { name: '保存', exact: true });
  await expect(save).toBeInViewport({ ratio: 1 });
  await save.click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(detail).toContainText('补充内容。');
  await expect(page.locator('.past-reading .past-supplement')).toBeInViewport();
});
