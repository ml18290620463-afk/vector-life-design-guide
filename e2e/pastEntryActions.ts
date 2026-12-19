import type { Locator } from '@playwright/test';

export const entryDetails = (row: Locator) =>
  row.getByRole('button', { name: /^(记录详情|Entry details)$/ });

export async function chooseSupplement(trigger: Locator) {
  await trigger.click();
  await trigger
    .page()
    .getByRole('dialog', { name: /^(记录详情|Entry details)$/ })
    .getByRole('button', { name: /^(补充|Add supplement)$/ })
    .click();
}
