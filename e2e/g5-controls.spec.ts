import { enterPrivateSpace } from './seedHelpers';
import { expect, test } from '@playwright/test';

const WIDTHS = [320, 390, 1440] as const;

test.describe('G5 controls', () => {
  for (const lang of ['zh', 'en'] as const) {
    for (const width of WIDTHS) {
      test(`${lang} @ ${width}px: entry controls`, async ({ page }, info) => {
        const height = width >= 1024 ? 900 : 844;
        await page.setViewportSize({ width, height });
        const zh = lang === 'zh';
        const detailTitle = zh ? '记录详情' : 'Entry details';
        await page.goto('/');
        if (lang === 'en') await page.getByRole('button', { name: 'EN', exact: true }).click();
        await page.getByTestId('cover-initialize').click();
        await enterPrivateSpace(page);

        const add = page.locator('.now-tool-button--add');
        await expect(add).toBeVisible();
        const size = (await add.boundingBox())!;
        expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
        const common = (
          lang === 'zh'
            ? '这一段文字是为了验证相同开头的记录能否区分。'
            : 'These entries have a common introduction. '
        ).repeat(24);
        for (const end of ['Alpha', 'Beta']) {
          await page.locator('#now-record-text').fill(common + end);
          await page.getByLabel(lang === 'zh' ? '保存到过去' : 'Save to Past').click();
          await expect(page.locator('.past-record').first()).toBeVisible();
          if (end === 'Alpha')
            await page
              .getByRole('navigation', { name: /主页面导航|Main page navigation/ })
              .getByRole('button', { name: /^(现在|Now)/ })
              .click();
        }
        const measure = async (selector: string, name: string) => {
          const target = page.locator(selector);
          await expect(target).toBeDisabled();
          await page.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' });
          await expect(target).toHaveCSS('color', 'rgb(89, 99, 111)');
          await expect(target).toHaveCSS('background-color', 'rgb(240, 245, 251)');
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(width);
        };
        await page.getByRole('button', { name: /^(选择|Select)$/ }).click();
        await measure('.past-bulk-editor-screen__footer button', 'bulk');
        const panel = page.locator('.past-bulk-editor-screen');
        const fold = panel.locator('.mobile-past-timeline__fold').first();
        const paragraph = panel.locator('.mobile-past-timeline__content p').first();
        await fold.click();
        await expect
          .poll(() => paragraph.evaluate((el) => el.scrollHeight - el.clientHeight))
          .toBeLessThanOrEqual(1);
        await expect(panel.getByRole('checkbox').first()).not.toBeChecked();
        await fold.click();
        for (const checkbox of await panel.getByRole('checkbox').all()) await checkbox.click();
        await expect(panel.locator('footer button')).toBeEnabled();
        await expect(panel.locator('footer button')).toContainText('2');
        await panel.locator('header button').first().click();
        await page
          .locator('.past-record')
          .first()
          .getByRole('button', { name: detailTitle })
          .click();
        await page
          .getByRole('dialog', { name: detailTitle })
          .getByRole('button', { name: zh ? '提炼原则' : 'Extract principle' })
          .click();
        await measure('.principle-writing__save', 'save');
      });
    }
  }
});

for (const lang of ['zh', 'en']) {
  test('direction in reduced viewport ' + lang, async ({ page }, info) => {
    const zh = lang === 'zh';
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    if (!zh) await page.getByRole('button', { name: 'EN', exact: true }).click();
    await page.getByTestId('cover-initialize').click();
    await enterPrivateSpace(page);
    await page
      .getByRole('navigation', { name: /主页面导航|Main page navigation/ })
      .getByRole('button', { name: /^(未来|Future)/ })
      .click();
    await page.getByRole('tab').nth(1).click();
    const dialog = page.getByRole('dialog');
    const save = dialog.locator('button[type=submit]');
    for (const n of [1, 2]) {
      await page
        .getByRole('button', { name: zh ? '新建推进' : 'New progress', exact: true })
        .click();
      await expect(save).toBeDisabled();
      await dialog.locator('[name=text]').fill('Review the walking route and train timetable ' + n);
      await save.click();
      await expect(dialog).toBeHidden();
    }
    await page.getByRole('tab').first().click();
    await page.getByRole('button', { name: zh ? '+ 新建定向' : '+ New Direction' }).click();
    const title = 'Walk a new route every month';
    await dialog.locator('[name=text]').fill(title);
    await dialog.locator('[name=why]').fill('Explore new places on foot. '.repeat(8));
    await page.setViewportSize({ width: 320, height: 360 });
    await dialog.locator('summary').click();
    for (const n of [0, 1]) await dialog.getByRole('checkbox').nth(n).check();
    await dialog.locator('.future-editor-buttons button').first().click({ trial: true });
    await save.click({ trial: true });
    await page.screenshot({ path: info.outputPath('reduced.png'), animations: 'disabled' });
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await save.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: title, exact: true })).toBeVisible();
  });
}
