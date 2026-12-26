import { expect, test } from '@playwright/test';
import { enterPrivateSpace } from './seedHelpers';

for (const lang of ['zh', 'en']) {
  for (const width of [320, 390, 1440]) {
    test(`workspace rhythm ${lang} ${width}`, async ({ page }, info) => {
      const zh = lang === 'zh';
      await page.setViewportSize({
        width,
        height: width === 320 ? 640 : width === 390 ? 844 : 900,
      });
      const capture = async (view: string) => {
        await page.screenshot({
          path: info.outputPath(`${lang}-${width}-${view}.png`),
          animations: 'disabled',
        });
        expect
          .soft(await page.evaluate(() => document.documentElement.scrollWidth), view)
          .toBeLessThanOrEqual(width);
      };
      await page.route('**/api/v1/avatar/model/status', (route) => route.fulfill({ status: 503 }));
      await page.goto('/');
      if (!zh) await page.getByRole('button', { name: 'EN', exact: true }).click();
      await page.getByTestId('cover-initialize').click();
      await enterPrivateSpace(page);
      await expect(page.locator('#now-record-text')).toBeVisible();
      const nav = page.getByRole('navigation', {
        name: zh ? '主页面导航' : 'Main page navigation',
      });
      await nav.getByRole('button', { name: /^(分身|Avatar)/ }).click();
      await expect(page.locator('.avatar-chat-textarea')).toBeVisible();
      await expect(
        page.getByRole('button', { name: zh ? '重试连接检查' : 'Retry connection check' }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: zh ? '分身模型设置' : 'Avatar model settings' }),
      ).toHaveCount(0);
      await expect(page.locator('.avatar-page-controls__left > .now-icon-button')).toHaveCount(0);
      await capture('chat');
      await page.getByRole('tab', { name: zh ? '理解' : 'Insights' }).click();
      const cards = page.locator('.avatar-library__dimension-card');
      await expect(cards).toHaveCount(7);
      await capture('archive');
      await expect(cards.last()).toBeInViewport({ ratio: 1 });
      const tools = page.locator('.avatar-library__tools');
      const firstHeading = page.locator('.avatar-library__group h2').first();
      expect(
        (await firstHeading.boundingBox())!.y - (await tools.boundingBox())!.y,
      ).toBeLessThanOrEqual(16);
      await page.locator('.avatar-gear').click();
      await expect(page.locator('.avatar-settings-row__copy').first()).toBeVisible();
      await capture('settings');
      await page.getByRole('button', { name: zh ? '返回分身' : 'Back to Avatar' }).click();
      await nav.getByRole('button', { name: /^(未来|Future)/ }).click();
      await page.getByRole('button', { name: zh ? '+ 新建定向' : '+ New Direction' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.locator('button[type=submit]')).toBeInViewport({ ratio: 1 });
      const save = dialog.locator('button[type=submit]');
      await expect(save).toBeDisabled();
      await expect(save).toHaveCSS('background-color', 'rgb(240, 245, 251)');
      await capture('direction');
      const field = dialog.getByRole('textbox').first();
      const before = (await field.boundingBox())!.y;
      const footer = dialog.locator('.future-editor-buttons');
      const fields = (await dialog.locator('fieldset').boundingBox())!;
      expect((await footer.boundingBox())!.y - fields.y - fields.height).toBeLessThanOrEqual(56);
      await field.fill('  ');
      await expect(save).toBeDisabled();
      await dialog
        .getByRole('textbox')
        .first()
        .fill(zh ? '散步' : 'Walk');
      await expect(dialog.locator('.future-discard-trigger')).toBeVisible();
      await expect(save).toBeEnabled();
      await capture('draft');
      expect(Math.abs((await field.boundingBox())!.y - before)).toBeLessThanOrEqual(1);
      await expect(dialog.locator('button[type=submit]')).toBeInViewport({ ratio: 1 });
      if (width === 320) await page.setViewportSize({ width, height: 360 });
      const discard = dialog.locator('.future-discard-trigger');
      await discard.click();
      const confirmation = dialog.locator('.future-discard');
      const cancel = confirmation.getByRole('button').first();
      await expect(cancel).toBeFocused();
      await capture('confirm');
      await expect.soft(dialog.getByRole('heading')).toBeInViewport({ ratio: 1, timeout: 1200 });
      expect
        .soft(
          await confirmation.locator('.future-danger').evaluate((button) => {
            const range = document.createRange();
            range.selectNodeContents(button);
            return range.getClientRects().length;
          }),
        )
        .toBe(1);
      await expect
        .soft(confirmation.locator('.future-danger'))
        .toBeInViewport({ ratio: 1, timeout: 1200 });
      await page.keyboard.press('Escape');
      await expect(discard).toBeFocused();
      await expect(field).toHaveValue(zh ? '散步' : 'Walk');
      await capture('cancel');
    });
  }
}
