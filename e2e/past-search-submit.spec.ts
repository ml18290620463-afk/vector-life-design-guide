import { expect, test } from '@playwright/test';
import { enterPrivateSpace } from './seedHelpers';

for (const width of [320, 390, 1440]) {
  test('回看搜索确认直接定位首条结果并保留筛选 ' + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await page.goto('/now');
    await enterPrivateSpace(page);
    await page.locator('#now-record-text').fill('海边散步，经过一座白色灯塔。');
    await page.getByLabel('保存到过去').click();
    const search = page.getByRole('textbox', { name: '搜索记录' });
    const filters = page.locator('.past-search-filters');
    await filters.locator('summary').click();
    await filters.getByLabel('素材类型').selectOption('text');
    await search.fill('灯塔');
    await expect(page.getByText('找到 1 条记录')).toBeVisible();
    await page.screenshot({ path: info.outputPath('filters.png'), animations: 'disabled' });
    await search.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
    await expect(search).toBeFocused();
    await search.press('Enter');
    const result = page.locator('.past-record').getByRole('button', { name: '记录详情' });
    await expect(result).toHaveCSS('outline-style', 'none');
    await expect(result.locator('time')).toHaveCSS('text-decoration-line', 'underline');
    await page.screenshot({ path: info.outputPath('submitted.png'), animations: 'disabled' });
    await expect(result).toBeFocused({ timeout: 1800 });
    await expect(result).toBeInViewport();
    await expect(page.locator('.past-record mark')).toHaveText('灯塔');
    await expect(page.locator('.past-search-match')).toHaveCount(0);
    await expect(filters).toHaveJSProperty('open', false);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: '记录详情' })).toContainText('白色灯塔');
    await page.keyboard.press('Escape');
    await expect(result).toBeFocused();
    await expect(search).toHaveValue('灯塔');
    await expect(filters.getByLabel('素材类型')).toHaveValue('text');
    await filters.locator('summary').click();
    const start = filters.getByLabel('开始日期');
    const end = filters.getByLabel('结束日期');
    await start.fill('2026-12-25');
    await end.fill('2026-12-24');
    await filters.locator('summary').click();
    await search.press('Enter');
    await expect(start).toBeFocused({ timeout: 2000 });
    await expect(start).toBeInViewport();
    for (const field of [start, end]) {
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(field).toHaveAccessibleDescription('开始日期不能晚于结束日期。');
    }
    await start.fill('2026-12-24');
    await expect(filters.getByRole('alert')).toHaveCount(0);
    await expect(end).not.toHaveAttribute('aria-invalid', 'true');
    await filters.getByRole('button', { name: '清除筛选' }).click();
    await search.fill('不存在');
    await search.press('Enter');
    await expect(search).not.toBeFocused();
    await expect(page.locator('.past-record')).toHaveCount(0);
    await page.getByRole('button', { name: '清除搜索' }).click();
    await expect(search).toBeFocused();
    await expect(page.locator('.past-record')).toHaveCount(1);
  });
}
