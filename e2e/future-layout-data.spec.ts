import { expect, test } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';

const longVision =
  '在持续学习、稳定关系与自由探索之间，建立一条能够长期行走、也能照顾好自己的生活路径';
const longGoal = '在今年十二月前完成十二次有准备的山野行走，并形成一份属于自己的路线笔记';
const longAction = '在十月前完成黄山路线、装备与同行安排，留出天气变化时可以调整的余地';

test('未来设计：真实长规划在手机与宽屏中保持可读', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seedOnboardedApp(page);
  await page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('button', { name: /^未来/ })
    .click();

  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('+ 新建定向').click();
  await page.getByRole('textbox', { name: '定向' }).fill(longVision);
  await page.getByLabel('初衷（选填）').fill(longGoal);
  await button('保存').click();
  await page.getByRole('tab', { name: '推进', exact: true }).click();
  await button('新建推进').click();
  await page.getByLabel('推进名称').fill(longAction);
  await page.getByRole('dialog').locator('summary').click();
  await page.getByRole('checkbox', { name: longVision }).check();
  await button('保存').click();
  await button(longAction).click();
  const update = '今天核对了三条路线，还需要确认返程时间。'.repeat(8);
  await page.getByRole('textbox', { name: '更新进展' }).fill(update);
  await button('更新进展').click();
  await expect(page.locator('.future-trail p').filter({ hasText: update })).toBeVisible();
  await button('返回').click();
  const card = page.getByRole('article', { name: longAction });
  await expect(card).toContainText(update);
  await expect(card).not.toContainText(longVision);
  for (const width of [320, 390, 430, 1280, 1440, 2048]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(card).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const box = (await card.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.height).toBeLessThan(240);
    if (width === 390 || width === 1440)
      await page.screenshot({ path: test.info().outputPath('future-long-' + width + '.png') });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await card.getByRole('button').click();
  await expect(page.locator('.future-trail p').filter({ hasText: update })).toBeVisible();
  await button(longVision).click();
  await expect(page.getByText(longGoal)).toBeVisible();
});
