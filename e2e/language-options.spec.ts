import { test, expect } from '@playwright/test';
import { resetPersistentAppState } from './seedHelpers';

test('first-run language picker switches between English and Chinese', async ({ page }) => {
  await resetPersistentAppState(page);
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page.getByText('Capture the present, let experience guide you')).toBeVisible();
  await expect(page.getByTestId('cover-initialize')).toHaveText('Enter');
  await page.getByRole('button', { name: '中文', exact: true }).click();
  await expect(page.getByText('记录此刻，让经历创造方向')).toBeVisible();
  await expect(page.getByTestId('cover-initialize')).toHaveText('进入');
});
