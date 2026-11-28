import { expect, test } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';
for (const width of [390, 1440]) {
  test(`future consent preserves draft and saves ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await seedOnboardedApp(page);
    await page.getByRole('navigation', { name: '主页面导航' }).getByRole('button', { name: /^未来/ }).click();
    await page.getByRole('button', { name: '+ 新方向' }).click();
    const editor = page.getByRole('dialog', { name: '新建方向' });
    await editor.getByRole('textbox', { name: '我想推进什么？' }).fill('私密的未来计划');
    await editor.getByRole('button', { name: '确定' }).click();
    const consent = page.getByRole('dialog', { name: '是否允许 AI 可见？' });
    await expect(consent).toBeVisible();
    await consent.getByRole('button', { name: '返回编辑' }).click();
    await expect(editor.getByRole('textbox', { name: '我想推进什么？' })).toHaveValue('私密的未来计划');
    await editor.getByRole('button', { name: '确定' }).click();
    await consent.getByRole('button', { name: /仅自己可见/ }).click();
    await expect(editor).toHaveCount(0);
    await expect(page.getByText('私密的未来计划')).toBeVisible();
  });
}
