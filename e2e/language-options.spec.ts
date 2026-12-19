import { test, expect } from '@playwright/test';
import { resetPersistentAppState } from './seedHelpers';

test('first-run language picker switches between English and Chinese', async ({ page }) => {
  await resetPersistentAppState(page);
  const caption = page.getByTestId('vector-home').getByRole('paragraph');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(caption).toHaveText('Record ‖ Past · Present ⇌ Future');
  await expect(page.getByTestId('cover-initialize')).toHaveText('Enter');
  await page.getByTestId('cover-initialize').click();
  await page.getByRole('button', { name: 'Restore backup' }).click();
  await expect(page.getByRole('heading', { name: 'Restore from backup' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^(中文|EN|Try demo)$/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Create private space' })).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: '中文', exact: true }).click();
  await expect(caption).toHaveText('记录 ‖ 过去·此刻 ⇌ 未来');
  await expect(page.getByTestId('cover-initialize')).toHaveText('进入');
  await page.getByTestId('cover-initialize').click();
  await expect(page.getByRole('button', { name: '体验演示数据' })).toBeVisible();
});
