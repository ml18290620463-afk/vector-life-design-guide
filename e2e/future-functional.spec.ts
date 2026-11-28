import { expect, test, type Page } from '@playwright/test';
import { seedOnboardedApp, choosePrivateVisibility } from './seedHelpers';

async function enterFuture(page: Page) {
  await page.getByRole('navigation', { name: '主页面导航' }).getByRole('button', { name: /^未来/ }).click();
}
async function reloadAndUnlock(page: Page) {
  await page.reload();
  const password = page.getByPlaceholder('输入通行密令');
  await password.waitFor({ state: 'visible' });
  await password.fill('VectorVisual123!');
  await page.getByRole('button', { name: /进入|解锁/ }).last().click();
  await enterFuture(page);
}
async function createDirection(page: Page, title: string, step: string) {
  await page.getByRole('button', { name: '+ 新方向' }).click();
  const editor = page.getByRole('dialog', { name: '新建方向' });
  await editor.getByRole('textbox', { name: '我想推进什么？' }).fill(title);
  await editor.getByRole('textbox', { name: '最小的第一步是什么？' }).fill(step);
  await editor.getByRole('button', { name: '确定' }).click();
  await choosePrivateVisibility(page);
  await expect(editor).toHaveCount(0);
}

for (const width of [390, 1440]) {
  test(`未来方向、轻反馈与终态在刷新后保持 ${width}px`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 900 });
    await seedOnboardedApp(page);
    await enterFuture(page);
    await createDirection(page, '完成阅读计划', '阅读第一章');
    const direction = page.locator('.future-direction').filter({ hasText: '完成阅读计划' });
    await expect(direction.getByText('阅读第一章')).toBeVisible();
    await direction.getByRole('button', { name: '推进了一步' }).click();
    await choosePrivateVisibility(page);
    await expect(direction.getByRole('textbox', { name: '体感' })).toBeVisible();
    await direction.getByRole('textbox', { name: '体感' }).fill('读完并记下重点');
    await direction.getByRole('textbox', { name: '体感' }).press('Enter');
    await direction.getByRole('button', { name: /查看进展/ }).click();
    const detail = page.getByRole('region', { name: '方向详情' });
    await expect(detail.getByText('读完并记下重点')).toBeVisible();
    await detail.getByRole('button', { name: '完成这一步' }).click();
    await choosePrivateVisibility(page);
    await expect(detail.getByRole('button', { name: '完成这一步' })).toHaveCount(0);
    await detail.getByRole('button', { name: '完成目标' }).click();
    const completion = page.getByRole('dialog');
    await expect(completion).toBeVisible();
    await completion.getByRole('button', { name: /确认|完成/ }).last().click();
    await choosePrivateVisibility(page);
    await page.getByRole('tab', { name: '已归档' }).click();
    await expect(page.getByText('完成阅读计划')).toBeVisible();
    await reloadAndUnlock(page);
    await page.getByRole('tab', { name: '已归档' }).click();
    await expect(page.getByText('完成阅读计划')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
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
    await expect(page.getByRole('status').filter({ hasText: '草稿已加密保存在本机' })).toBeVisible();
    await reloadAndUnlock(page);
    await page.getByRole('button', { name: '+ 新方向' }).click();
    await expect(page.getByRole('textbox', { name: '我想推进什么？' })).toHaveValue('刷新后继续的规划草稿');
    await page.getByRole('dialog').getByRole('button', { name: '确定' }).click();
    await choosePrivateVisibility(page);
    await expect(page.getByText('刷新后继续的规划草稿')).toBeVisible();
  });
}
