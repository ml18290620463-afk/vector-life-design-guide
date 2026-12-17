import { test, expect } from '@playwright/test';
import { resetPersistentAppState } from './seedHelpers';

test('first-run language picker switches between English and Chinese', async ({ page }) => {
  await resetPersistentAppState(page);
  const caption = page.getByTestId('vector-home').getByRole('paragraph');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(caption).toHaveText('Record ‖ Past · Present ⇌ Future');
  await expect(page.getByTestId('cover-initialize')).toHaveText('Enter');
  await page.getByRole('button', { name: '中文', exact: true }).click();
  await expect(caption).toHaveText('记录 ‖ 过去·此刻 ⇌ 未来');
  await expect(page.getByTestId('cover-initialize')).toHaveText('进入');
});
