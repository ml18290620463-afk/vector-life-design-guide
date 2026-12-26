import { expect, test } from '@playwright/test';
import { enterPrivateSpace } from './seedHelpers';

for (const width of [390, 1440]) {
  test.describe(String(width), () => {
    test.use({ hasTouch: width === 390 });
    test('选中原句后引用补充，不覆盖原文或已有草稿 ' + width, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/now');
      await enterPrivateSpace(page);
      const original = '周二下午三点开会，带上草图。';
      await page.locator('#now-record-text').fill(original);
      await page.getByLabel('保存到过去').click();
      await page.getByText(original, { exact: true }).click();
      const detail = page.getByRole('dialog', { name: '记录详情' });
      const select = async () => {
        await detail.locator('.past-reading__text').evaluate((el) => {
          const node = el.firstChild!;
          window.getSelection()!.setBaseAndExtent(node, 0, node, 6);
        });
        const button = detail.getByRole('button', { name: '引用补充' });
        if (width === 390) await button.tap();
        else await button.click();
      };
      const editor = page.getByRole('dialog', { name: '补充经历' });
      const field = editor.getByRole('textbox');
      const save = editor.getByRole('button', { name: '保存', exact: true });
      await select();
      await expect(field).toHaveValue('「周二下午三点」\n');
      await expect(save).toBeDisabled();
      await editor.getByRole('button', { name: '关闭' }).click();
      await detail.getByRole('button', { name: '补充', exact: true }).click();
      await expect(field).toHaveValue('');
      await editor.getByRole('button', { name: '关闭' }).click();
      await select();
      await expect(field).toBeFocused();
      await page.keyboard.insertText('更正为周三。');
      await expect(field).toHaveValue('「周二下午三点」\n更正为周三。');
      await editor.getByRole('button', { name: '关闭' }).click();
      await select();
      await expect(field).toHaveValue('「周二下午三点」\n更正为周三。');
      await save.click();
      await expect(detail.locator('.past-reading__text')).toHaveText(original);
      await expect(detail.locator('.past-supplement')).toHaveCount(1);
      await expect(detail.locator('.past-supplement')).toContainText('更正为周三。');
      await page.screenshot({ path: info.outputPath('correction.png'), animations: 'disabled' });
    });
  });
}
