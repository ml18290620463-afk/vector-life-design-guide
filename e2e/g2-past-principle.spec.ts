import { expect, test } from '@playwright/test';
import { enterPrivateSpace } from './seedHelpers';
for (const width of [320, 390, 1440]) {
  test('提炼后在原记录详情定位，关闭后清除 ' + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await page.goto('/now');
    await enterPrivateSpace(page);
    // Record a synthetic entry in Now
    const entryText = 'G2 合成测试记录：拆小第一步后顺利启动。';
    const principleText = 'G2 合成原则：阻力大时先缩成十分钟动作。';

    await page.locator('#now-record-text').fill(entryText);
    await page.getByLabel('保存到过去').click();

    // Open Past -> entry detail dialog

    await page.getByText(entryText).click();
    const detailDialog = page.getByRole('dialog', { name: '记录详情' });
    await expect(detailDialog).toBeVisible();

    const add = detailDialog.getByRole('button', { name: '补充', exact: true });
    await add.click();
    await page.getByLabel('补充内容').fill('这是一段未提交的补充');
    await page.keyboard.press('Escape');
    await expect(add).toBeFocused();
    await expect(add).toHaveAccessibleDescription('有补充草稿');
    await expect(add.locator('.past-reading__draft-dot')).toBeVisible();
    const more = detailDialog.getByText('···', { exact: true });
    await more.click();
    await detailDialog.getByRole('button', { name: '可见范围' }).click();
    await page
      .getByRole('dialog', { name: '可见范围' })
      .getByRole('button', { name: '关闭' })
      .click();
    await expect(more).toBeFocused();
    await add.click();
    await expect(page.getByLabel('补充内容')).toHaveValue('这是一段未提交的补充');
    await page.keyboard.press('Escape');
    await expect(add).toBeFocused();

    // Extract and save principle
    const extract = detailDialog.getByRole('button', { name: '提炼原则' });
    await extract.click();
    await page
      .getByRole('dialog', { name: '书写原则' })
      .getByRole('button', { name: '返回' })
      .click();
    await expect(extract).toBeFocused({ timeout: 2500 });
    await extract.click();
    await page.getByRole('textbox', { name: '写下原则' }).fill(principleText);
    await page.getByRole('button', { name: '保存', exact: true }).click();

    // Result must appear inside the reopened detail dialog, NOT behind it on the timeline
    await expect(detailDialog).toBeVisible();
    const savedInDialog = detailDialog.getByTestId('past-saved-principle');
    await expect(savedInDialog).toBeVisible();
    await expect(savedInDialog).toContainText(principleText);
    await expect(savedInDialog).toBeFocused();
    await expect(
      page.locator('.mobile-past-timeline__list [data-testid="past-saved-principle"]'),
    ).toHaveCount(0);

    // Closing the dialog clears the inline saved-principle highlight
    await expect(savedInDialog).toBeInViewport();
    await page.screenshot({ path: info.outputPath('saved.png') });
    const view = savedInDialog.getByRole('button', { name: '查看原则' });
    // Read the layout box without fractional transforms from the modal transition.
    expect(
      await view.evaluate((el: HTMLElement) => Math.min(el.offsetHeight, el.offsetWidth)),
    ).toBeGreaterThanOrEqual(44);
    if (width === 1440) {
      await view.click();
      await expect(page.getByRole('dialog')).toContainText(principleText);
      await expect(savedInDialog).toHaveCount(0);
      return;
    }
    await page.keyboard.press('Escape');
    await expect(detailDialog).toBeHidden();
    await expect(page.getByTestId('past-saved-principle')).toHaveCount(0);

    // Reopening the same detail dialog should NOT re-show the ephemeral saved result
    await page.getByText(entryText).click();
    await expect(detailDialog).toBeVisible();
    await expect(detailDialog.getByTestId('past-saved-principle')).toHaveCount(0);
  });
}
