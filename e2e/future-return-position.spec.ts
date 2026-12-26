import { test, expect } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';

for (const width of [320, 390, 1440]) {
  test('推进长列表返回定位 · ' + width, async ({ page }, info) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: width === 320 ? 568 : width === 390 ? 760 : 900 });
    await seedOnboardedApp(page);
    const title = '海边步道计划';
    const direction = '每周一次远行';
    await page.evaluate(
      async ({ title, direction }) => {
        const path = '/services/futureRepository.ts';
        const { createProgress } = (await import(
          path
        )) as typeof import('../services/futureRepository');
        await createProgress(title, [], '确认集合时间', direction);
        for (let i = 1; i <= 17; i++)
          await createProgress('行程 ' + i, [], '整理这次的路线与所需物品');
      },
      { title, direction },
    );
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /^未来/ })
      .click();
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const middle = button('行程 8');
    await middle.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(middle).toBeInViewport({ ratio: 0.99 });
    // Locator.click can scroll the row to the top before dispatching the click.
    const { x, y: middleY, width: w, height: h } = (await middle.boundingBox())!;
    await page.mouse.click(x + w / 2, middleY + h / 2);
    await expect(button('返回')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(middle).toBeFocused();
    await expect
      .poll(async () => Math.abs((await middle.boundingBox())!.y - middleY))
      .toBeLessThanOrEqual(2);
    await page.mouse.click(x + w / 2, middleY + h / 2);
    await button('管理推进').click();
    await button('结束推进').click();
    const neighbor = button('行程 7');
    await expect(middle).toHaveCount(0);
    await expect(neighbor).toBeInViewport({ ratio: 0.95, timeout: 2000 });
    await expect(neighbor).toBeFocused({ timeout: 2000 });
    await expect
      .poll(async () => Math.abs((await neighbor.boundingBox())!.y - middleY))
      .toBeLessThanOrEqual(2);
    const target = button(title);
    await expect(target).toBeVisible();
    await target.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(target).toBeInViewport();
    const y = async () => Math.round((await target.boundingBox())!.y);
    const before = await y();
    await target.click();
    await button(direction).click();
    await button('返回').click();
    await expect(button(direction)).toBeFocused();
    await button('返回').click();
    await expect(target).toBeFocused();
    await expect.poll(async () => Math.abs((await y()) - before)).toBeLessThanOrEqual(2);
    await target.click();
    const note = '确定周六七点出发';
    await page.getByRole('textbox', { name: '更新进展' }).fill(note);
    await button('更新进展').click();
    await expect(page.locator('.future-trail')).toContainText(note);
    await button('返回').click();
    await expect(target).toBeFocused();
    await expect(page.locator('.future-progress-action').first()).toContainText(title);
    await page.screenshot({ path: info.outputPath('updated.png'), animations: 'disabled' });
    await expect(target).toBeInViewport({ ratio: 0.95, timeout: 2000 });

    await button('行程 1').click();
    await button('管理推进').click();
    await button('结束推进').click();
    await expect(button('行程 2')).toBeFocused();
    await expect(button('行程 2')).toBeInViewport({ ratio: 0.95 });
  });
}
