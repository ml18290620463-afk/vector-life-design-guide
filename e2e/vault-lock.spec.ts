import { entryDetails, chooseSupplement } from './pastEntryActions';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';

const unlock = async (page: Page, password: string) => {
  const input = page.locator('#master-password-input');
  await input.fill(password);
  await input.press('Enter');
};

async function expectLocked(page: Page) {
  await expect(page.locator('#master-password-input')).toBeVisible();
  await expect(page.getByRole('navigation', { name: '主页面导航' })).toHaveCount(0);
  await expect(
    page.locator('#now-record-text,.past-record,.future-page,.avatar-session'),
  ).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await expect(page.getByTestId('command-palette')).toHaveCount(0);
  expect(
    await page.evaluate(async () => {
      const storePath = '/stores/appStore.ts';
      const { useAppStore } = await import(/* @vite-ignore */ storePath);
      const session = useAppStore.getState();
      return (
        !session.isUnlocked &&
        session.masterPassword === null &&
        session.selectedEntry === null &&
        session.avatarLaunchContext === null
      );
    }),
  ).toBe(true);
}

test('manual lock unmounts the editor, saves the latest draft and guards history navigation', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const password = randomUUID();
  await seedOnboardedApp(page, { password });
  await page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('button', { name: /^现在/ })
    .click();
  const sample = '即时锁定的测试草稿';
  const editor = page.locator('#now-record-text');
  await editor.fill(sample);
  await page.keyboard.press('Control+k');
  await page.getByText('锁定保险库', { exact: true }).click();
  await expectLocked(page);
  await unlock(page, 'wrong-test-passphrase');
  await expect(page.locator('.master-unlock-message')).toBeVisible();
  await expectLocked(page);
  await unlock(page, password);
  await expect(editor).toHaveValue(sample);
  await expect(page.getByTestId('command-palette')).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await page.getByText('锁定保险库', { exact: true }).click();
  await expectLocked(page);
  await page.goBack();
  await expectLocked(page);
  await unlock(page, password);
  await expect(page.getByTestId('past-page')).toBeVisible();
});

test('touch lock in settings also closes other unlocked tabs without sharing the password', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const password = randomUUID();
  await seedOnboardedApp(page, { password });
  await page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('button', { name: /^分身/ })
    .click();
  await page.getByRole('button', { name: '设置', exact: true }).click();
  const lock = page.getByRole('button', { name: '立即锁定' });
  await expect(lock).toBeInViewport();
  const second = await page.context().newPage();
  await second.goto('/now');
  await expectLocked(second);
  await unlock(second, password);
  await second.locator('#now-record-text').fill('另一标签页的测试草稿');
  await lock.click();
  await expectLocked(page);
  await expectLocked(second);
  await unlock(page, password);
  await expect(lock).toBeVisible();
  await expectLocked(second);
  await unlock(second, password);
  await expect(second.locator('#now-record-text')).toHaveValue('另一标签页的测试草稿');
});

test('a lock in another tab saves a pending supplement without changing AI visibility', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const password = randomUUID();
  await seedOnboardedApp(page, { password });
  await page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('button', { name: /^现在/ })
    .click();
  await page.locator('#now-record-text').fill('需要补充的测试记录');
  await page.locator('.now-visibility-choice input').check();
  await page.getByLabel('保存到过去').click();
  const detailsTrigger = entryDetails(page.locator('.past-record'));
  await chooseSupplement(detailsTrigger);
  const second = await page.context().newPage();
  await second.goto('/past');
  await unlock(second, password);
  await expect(second.getByTestId('past-page')).toBeVisible();
  await second.keyboard.press('Control+k');
  const lock = second.getByText('锁定保险库', { exact: true });
  await expect(lock).toBeVisible();
  const permission = page.locator('.supplement-access');
  await expect(permission).toHaveAttribute('aria-pressed', 'true');
  await permission.click();
  const supplement = page.getByLabel('补充内容');
  const text = '点击锁定前刚输入的补充草稿';
  await supplement.fill(text);
  await lock.click();
  await expectLocked(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(/部分修改可能未保存/)).toBeVisible();
  await unlock(page, password);
  await chooseSupplement(detailsTrigger);
  await expect(supplement).toHaveValue(text);
  await expect(permission).toHaveAttribute('aria-pressed', 'true');
  await expectLocked(second);
});

for (const mode of ['web', 'mobile']) {
  test(`${mode} preview, direct links and demo exit respect protection`, async ({ page }) => {
    test.setTimeout(60_000);
    if (mode === 'mobile') await page.setViewportSize({ width: 390, height: 844 });
    const password = randomUUID();
    await seedOnboardedApp(page, { password });
    await page.goto('/?preview=' + mode + '&screen=future');
    await expectLocked(page);
    await unlock(page, password);
    await expect(page.locator('.future-page')).toBeVisible();
    await page.goto('/past?preview=' + mode);
    await expectLocked(page);
    await page.getByRole('button', { name: '体验演示数据' }).click();
    await expect(page.getByTestId('demo-workspace')).toBeVisible();
    await page.getByRole('button', { name: /开始记录/ }).click();
    await expectLocked(page);
    await unlock(page, password);
    await expect(page.locator('#now-record-text')).toBeVisible();
  });
}

test('锁定后恢复未提交的原则文字，授权仍需重新选择', async ({ page, context }) => {
  test.setTimeout(60000);
  const password = randomUUID();
  await seedOnboardedApp(page, { password });
  const write = async () => {
    await page.getByRole('tab', { name: '沉淀' }).click();
    await page.getByRole('button', { name: '写原则' }).click();
  };
  await write();
  const text = page.locator('#archive-principle-text');
  const second = await context.newPage();
  await second.goto('/past');
  await unlock(second, password);
  await expect(second.getByTestId('past-page')).toBeVisible();
  await second.keyboard.press('Control+k');
  await page.locator('.principle-access summary').click();
  await page.getByRole('checkbox', { name: '允许分身参考' }).check();
  await text.fill('决定前留出片刻');
  await second.getByText('锁定保险库', { exact: true }).click();
  await expectLocked(page);
  await unlock(page, password);
  await write();
  await expect(text).toHaveValue('决定前留出片刻');
  await page.locator('.principle-access summary').click();
  await expect(page.getByRole('checkbox', { name: '允许分身参考' })).not.toBeChecked();
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(text).toHaveCount(0);
  await write();
  await expect(text).toHaveValue('');
});
