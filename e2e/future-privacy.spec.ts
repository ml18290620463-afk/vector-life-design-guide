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
    const checkbox = page.getByRole('checkbox', { name: '允许分身参考' });
    await expect(checkbox).toHaveCount(0);
    await button('管理定向').click();
    await expect(checkbox).not.toBeChecked();
    await checkbox.click();
    await expect(checkbox).toBeChecked();
    await button('编辑定向').click();
    await page.getByRole('textbox', { name: '定向' }).fill('新的计划');
    await button('保存').click();
    await expect(page.getByRole('heading', { name: '新的计划' })).toBeVisible();
    await button('管理定向').click();
    await expect(checkbox).toBeChecked();
    await checkbox.click();
    await expect(checkbox).not.toBeChecked();
  });
}

test('推进授权后仅输入时提示，撤回不丢进展草稿', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedOnboardedApp(page);
  await page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('button', { name: /^未来/ })
    .click();
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('tab', { name: '推进', exact: true }).click();
  await press('新建推进');
  await page.getByLabel('推进名称').fill('准备出发');
  await press('保存');
  await press('准备出发');
  const access = page.getByRole('checkbox', { name: '允许分身参考' });
  const input = page.getByRole('textbox', { name: '更新进展' });
  const hint = page.locator('.future-compose-access');
  await input.fill('已查好车次');
  await expect(hint).toHaveCount(0);
  await press('管理推进');
  await access.click();
  await expect(access).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(hint).toHaveText('允许分身参考');
  await input.fill('');
  await expect(hint).toHaveCount(0);
  await input.fill('已定好车次');
  await hint.click();
  await expect(access).toBeChecked();
  await access.click();
  await expect(access).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(hint).toHaveCount(0);
  await expect(input).toHaveValue('已定好车次');
});
