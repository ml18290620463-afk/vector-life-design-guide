import { expect, test } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';

test('one login allows future editing and all module navigation without another password', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seedOnboardedApp(page, { password: 'VectorSession123!' });
  const navigation = page.getByRole('navigation', { name: '主页面导航' });
  await expect(navigation).toBeVisible();
  await navigation.getByRole('button', { name: /未来/ }).click();
  const tabs = page.getByRole('tablist', { name: '未来' });
  await expect(tabs.getByRole('tab', { name: '定向' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: '+ 新建定向' }).click();
  const editor = page.getByRole('dialog', { name: '新建定向' });
  await editor.getByRole('textbox', { name: '定向' }).fill('保持探索的生活');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('保存').click();
  await button('保持探索的生活').click();
  await button('管理定向').click();
  await button('编辑定向').click();
  const edit = page.getByRole('dialog', { name: '编辑定向' });
  await edit.getByRole('textbox', { name: '定向' }).fill('保持探索、亲近自然的生活');
  await edit.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('保持探索、亲近自然的生活', { exact: true })).toBeVisible();
  await button('返回').click();
  await tabs.getByRole('tab', { name: '推进' }).click();
  await button('新建推进').click();
  await page.getByLabel('推进名称').fill('规划周末步行路线');
  await button('保存').click();
  await expect(button('规划周末步行路线')).toBeVisible();
  // Existing encrypted vault: refresh must show unified login, not a fatal
  // action-read error that makes authentication impossible.
  await page.reload();
  const password = page.locator('input[type="password"]:visible');
  await expect(password).toHaveCount(1);
  await expect(page.getByText('暂时无法打开资料库', { exact: true })).toHaveCount(0);
  await password.fill('VectorSession123!');
  await password.press('Enter');
  await expect(navigation).toBeVisible();
  const progress = tabs.getByRole('tab', { name: '推进' });
  await expect(progress).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('规划周末步行路线', { exact: true })).toBeVisible();
  for (const module of ['现在', '过去', '分身', '未来']) {
    await navigation.getByRole('button', { name: new RegExp(module) }).click();
    await expect(navigation).toBeVisible();
    await expect(page.locator('input[type="password"]:visible')).toHaveCount(0);
    await expect(page.getByText('资料库已锁定', { exact: true })).toHaveCount(0);
  }
  await expect(progress).toHaveAttribute('aria-selected', 'true');
  await tabs.getByRole('tab', { name: '定向' }).click();
  await expect(page.getByText('保持探索、亲近自然的生活', { exact: true })).toBeVisible();
});
