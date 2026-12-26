import { expect, test } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';
import { entryDetails } from './pastEntryActions';

for (const width of [320, 390, 1280]) {
  test('主导航只在模块首页显示，逐层返回后恢复 ' + width, async ({ page }, info) => {
    test.setTimeout(75000);
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await seedOnboardedApp(page);
    const nav = page.locator('.mobile-main-nav, .desktop-nav-region');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const enter = async (name: string) => {
      await expect(nav).toBeVisible();
      await nav.getByRole('button', { name, exact: true }).click();
    };
    const detail = async (name: string) => {
      await expect(nav).toBeHidden();
      await expect(page.getByRole('navigation', { name: '主页面导航' })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' });
    };

    await enter('现在');
    const text = page.getByLabel('此刻发生了什么？');
    await text.fill('周六去看海');
    await page.getByLabel('心情与事件').click();
    await expect(button('返回')).toBeInViewport();
    await detail('tags');
    await button('返回').click();
    await expect(text).toHaveValue('周六去看海');
    await expect(nav).toBeVisible();
    await page.getByLabel('保存到过去').click();
    const row = page.locator('.past-record').filter({ hasText: '周六去看海' });
    await entryDetails(row).click();
    await expect(page.getByRole('dialog', { name: '记录详情' })).toBeVisible();
    await detail('record');
    await button('补充').click();
    await expect(page.getByLabel('补充内容')).toBeVisible();
    await expect(nav).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: '记录详情' })).toBeVisible();
    await expect(nav).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(nav).toBeVisible();
    await enter('未来');
    await page.getByRole('tab', { name: '推进', exact: true }).click();
    await expect(nav).toBeVisible();
    await button('新建推进').click();
    await page.getByLabel('推进名称').fill('周末步行路线');
    await expect(nav).toBeHidden();
    await button('保存').click();
    await button('周末步行路线').click();
    await expect(button('返回')).toBeInViewport();
    await detail('progress');
    if (width < 768) {
      const composer = page.locator('.future-compose');
      await expect(composer).toBeInViewport({ ratio: 0.99 });
      expect(
        await composer.evaluate((el) => innerHeight - el.getBoundingClientRect().bottom),
      ).toBeLessThan(40);
    } else {
      const stage = await page.locator('.v-stage').boundingBox();
      expect(Math.abs(stage!.x * 2 + stage!.width - width)).toBeLessThan(2);
    }
    await expect(page.getByRole('textbox', { name: '更新进展' })).toBeInViewport();
    await button('返回').click();
    await expect(button('周末步行路线')).toBeFocused();
    await enter('分身');
    await button('设置').click();
    await expect(button('返回分身')).toBeInViewport();
    await detail('settings');
    await page.getByRole('button', { name: '隐私与数据' }).click();
    await expect(nav).toBeHidden();
    await button('返回设置').click();
    await expect(nav).toBeHidden();
    await button('返回分身').click();
    await expect(nav).toBeVisible();
    await expect(nav.locator('[aria-current=page]')).toHaveAccessibleName('分身');
  });
}
