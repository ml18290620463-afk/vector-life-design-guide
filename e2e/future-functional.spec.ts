import { expect, test, type Page } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';

async function enterFuture(page: Page) {
  await page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('button', { name: /^未来/ })
    .click();
}
async function reloadAndUnlock(page: Page) {
  await page.reload();
  const password = page.getByPlaceholder('输入通行密令');
  await password.waitFor({ state: 'visible' });
  await password.fill('VectorVisual123!');
  await page
    .getByRole('button', { name: /进入|解锁/ })
    .last()
    .click();
  await enterFuture(page);
}
async function createDirection(page: Page, title: string, step: string) {
  await page.getByRole('button', { name: '+ 新方向' }).click();
  const editor = page.getByRole('dialog', { name: '新建方向' });
  await editor.getByRole('textbox', { name: '我想推进什么？' }).fill(title);
  await editor.getByRole('button', { name: '保存', exact: true }).click();
  await expect(editor).toHaveCount(0);
  const card = page.getByRole('article', { name: title });
  await card.getByRole('button', { name: '设置下一步' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill(step);
  await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).click();
}

for (const width of [390, 1440]) {
  test(`未来方向、轻反馈与终态在刷新后保持 ${width}px`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 900 });
    await seedOnboardedApp(page);
    await enterFuture(page);
    await createDirection(page, '完成阅读计划', '阅读第一章');
    const direction = page.locator('.future-direction').filter({ hasText: '完成阅读计划' });
    await expect(direction.getByText('阅读第一章', { exact: true })).toBeVisible();
    await direction.getByRole('button', { name: '✓ 完成' }).click();
    await expect(direction.getByRole('button', { name: '✓ 完成' })).toHaveCount(0);
    await direction.getByLabel('状态').selectOption('completed');
    await page.getByRole('tab', { name: '已归档' }).click();
    await expect(page.getByText('完成阅读计划')).toBeVisible();
    await reloadAndUnlock(page);
    await page.getByRole('tab', { name: '已归档' }).click();
    await expect(page.getByText('完成阅读计划')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

for (const width of [390, 1440]) {
  test(`未来极简草稿刷新恢复 ${width}px`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 900 });
    await seedOnboardedApp(page);
    await enterFuture(page);
    await page.getByRole('button', { name: '+ 新方向' }).click();
    await page.getByRole('textbox', { name: '我想推进什么？' }).fill('刷新后继续的规划草稿');
    await expect(
      page.getByRole('status').filter({ hasText: '草稿已加密保存在本机' }),
    ).toBeVisible();
    await reloadAndUnlock(page);
    await page.getByRole('button', { name: '+ 新方向' }).click();
    await expect(page.getByRole('textbox', { name: '我想推进什么？' })).toHaveValue(
      '刷新后继续的规划草稿',
    );
    await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByText('刷新后继续的规划草稿')).toBeVisible();
  });
}
