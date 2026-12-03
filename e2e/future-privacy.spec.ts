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
    await expect(editor.getByRole('switch', { name: '仅自己可见' })).toBeChecked();
    await editor.getByRole('button', { name: '保存', exact: true }).click();
    await expect(editor).toHaveCount(0);
    const card = page.getByRole('article', { name: '私密的未来计划', exact: true });
    await card.locator('summary').click();
    await card.getByRole('button', { name: '编辑定向' }).click();
    const edit = page.getByRole('dialog', { name: '编辑定向' });
    await expect(edit.getByRole('switch', { name: '仅自己可见' })).toBeChecked();
    await edit.getByRole('switch', { name: '仅自己可见' }).uncheck();
    await edit.getByRole('button', { name: '保存', exact: true }).click();
    await expect(edit).toHaveCount(0);
    if (!(await card.locator('details').evaluate((el) => el.hasAttribute('open'))))
      await card.locator('summary').click();
    await card.getByRole('button', { name: '编辑定向' }).click();
    await expect(page.getByRole('switch', { name: '仅自己可见' })).not.toBeChecked();
  });
}
