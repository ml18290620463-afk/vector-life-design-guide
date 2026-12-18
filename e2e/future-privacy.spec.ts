import { expect, test } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';
for (const width of [390, 1440]) {
  test(`direction privacy persists explicit choice ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await seedOnboardedApp(page);
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /^未来/ })
      .click();
    await page.getByRole('button', { name: '+ 新建定向' }).click();
    const editor = page.getByRole('dialog', { name: '新建定向' });
    await editor.getByRole('textbox', { name: '定向' }).fill('私密的未来计划');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await expect(editor.getByRole('switch')).toHaveCount(0);
    await button('保存').click();
    await button('私密的未来计划').click();
    const checkbox = page.getByRole('checkbox', { name: '允许 AI 可见' });
    await expect(checkbox).not.toBeChecked();
    await checkbox.click();
    await expect(checkbox).toBeChecked();
    await button('管理定向').click();
    await button('编辑定向').click();
    await page.getByRole('textbox', { name: '定向' }).fill('新的计划');
    await button('保存').click();
    await expect(page.getByRole('heading', { name: '新的计划' })).toBeVisible();
    await expect(checkbox).toBeChecked();
    await checkbox.click();
    await expect(checkbox).not.toBeChecked();
  });
}
