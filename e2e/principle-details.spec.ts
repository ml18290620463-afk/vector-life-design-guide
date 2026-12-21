import { test, expect } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';
for (const width of [320, 390, 430, 600, 1440]) {
  test(`principle optional details ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await seedOnboardedApp(page);
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /^现在/ })
      .click();
    await page.locator('.now-editor textarea').waitFor();
    const nowFontSize = await page
      .locator('.now-editor textarea')
      .evaluate((el) => getComputedStyle(el).fontSize);
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /^过去/ })
      .click();
    await page.getByRole('tab', { name: '沉淀', exact: true }).click();
    await page.getByRole('button', { name: '写原则', exact: true }).click();
    await page.getByRole('textbox', { name: '写下原则' }).fill('先澄清目标再行动');
    await expect(page.getByRole('textbox', { name: '写下原则' })).toHaveCSS(
      'font-size',
      nowFontSize,
    );
    const field = page.getByRole('textbox', { name: '写下原则' });
    const paper = page.locator('.principle-writing');
    await expect(paper.locator('h2')).toHaveCSS('font-size', width === 1440 ? '18px' : '15px');
    if (width === 1440) {
      await expect(paper).toHaveCSS('width', '800px');
      expect((await field.boundingBox())!.width).toBeGreaterThanOrEqual(680);
    } else {
      await expect(field).toHaveCSS('font-size', '14px');
      await expect(paper.locator('.principle-writing__save')).toHaveCSS('font-size', '13px');
      await expect(paper.locator('.principle-writing__visibility')).toHaveCSS('font-size', '13px');
    }
    const short = (await field.boundingBox())!.height;
    expect(short).toBeLessThan(110);
    await expect(field).toBeFocused();
    await expect(field).toHaveCSS('outline-style', 'none');
    await expect(field).toHaveCSS('box-shadow', 'none');
    await field.fill('先确定边界。\n'.repeat(7));
    expect((await field.boundingBox())!.height).toBeGreaterThan(short);
    await field.fill('先澄清目标再行动');
    expect((await field.boundingBox())!.height).toBe(short);
    const access = page.getByRole('checkbox', { name: '允许分身参考', exact: true });
    await expect(access).toBeHidden();
    await page.locator('.principle-access summary').click();
    await expect(access).toBeVisible();
    await expect(access).not.toBeChecked();
    if (width <= 600) {
      const canvas = await page.locator('.principle-editor-canvas').boundingBox();
      expect(canvas!.x).toBe(0);
      expect(canvas!.width).toBe(width);
      await expect(page.locator('.principle-editor-canvas')).toHaveCSS('padding-left', '16px');
    }
    await expect(page.getByLabel('适用时刻', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: /补充说明/ }).click();
    await expect(page.getByLabel('适用时刻', { exact: true })).not.toHaveAttribute('placeholder');
    await page.getByLabel('适用时刻', { exact: true }).fill('开始新项目时');
    await expect(page.locator('#principle-notes textarea')).toHaveCount(1);
    await page.getByRole('button', { name: '具体做法', exact: true }).click();
    const how = page.getByRole('textbox', { name: '具体做法', exact: true });
    await expect(how).toBeFocused();
    await expect(how).not.toHaveAttribute('placeholder');
    await how.fill('写下预期结果');
    await page.getByRole('button', { name: '例外情况', exact: true }).click();
    await expect(page.getByLabel('例外情况', { exact: true })).not.toHaveAttribute('placeholder');
    await page.getByRole('textbox', { name: '例外情况', exact: true }).fill('需要立刻响应');
    await page.getByRole('button', { name: /适用时刻/ }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: '书写原则', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /补充说明/ })).toBeFocused();
    await page.getByRole('button', { name: /补充说明/ }).click();
    await expect(page.getByLabel('适用时刻', { exact: true })).toHaveValue('开始新项目时');
    await expect(page.getByRole('dialog')).toHaveCount(1);
    const bounds = await page.locator('#principle-notes').boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(bounds!.height).toBeLessThan(240);
    await page.screenshot({ path: `/private/tmp/principle-details-${width}.png` });
    await page.getByRole('button', { name: /补充说明/ }).click();
    await page.screenshot({ path: `/private/tmp/principle-writing-${width}.png` });
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const text = page.getByText('先澄清目标再行动', { exact: true }).first();
    await expect(text).toBeVisible();
    const measure = (await text.boundingBox())!.width;
    if (width >= 390) expect(measure).toBeGreaterThanOrEqual(300);
    expect(measure).toBeLessThanOrEqual(704);
    await text.click();
    const details = page.getByRole('dialog', { name: '原则详情' });
    for (const value of ['开始新项目时', '写下预期结果', '需要立刻响应']) {
      await expect(details.getByText(value, { exact: true })).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: '带到未来', exact: true })).toHaveCount(0);
    await page.screenshot({ path: `/private/tmp/principle-library-${width}.png` });
    const more = page.getByRole('button', { name: /原则详情：先澄清目标再行动/ });
    await more.click();
    await expect(page.getByRole('button', { name: '编辑原则：先澄清目标再行动' })).toBeVisible();
    await page.locator('.principle-more summary').click();
    await expect(page.getByRole('button', { name: '带到未来：先澄清目标再行动' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(more).toBeFocused();
  });
}
