import { expect, test, type Page } from '@playwright/test';
import { enterPrivateSpace } from './seedHelpers';

test('两页编辑同一份补充，一页保存不覆盖另一页的草稿', async ({ page, context }, info) => {
  test.setTimeout(90_000);
  const pages = info.project.name === 'github-pages';
  const visit = async (p: Page, where: 'now' | 'past') => {
    await p.goto(pages ? './?page=%2F' + where : '/' + where);
    await enterPrivateSpace(p);
  };
  const open = (p: Page) =>
    p.locator('.past-record').getByRole('button', { name: '补充', exact: true }).click();
  const input = (p: Page) => p.getByRole('textbox', { name: '补充内容' });
  const save = async (p: Page, close = false) => {
    const dialog = p.getByRole('dialog');
    await dialog.getByRole('button', { name: close ? '关闭' : '保存', exact: true }).click();
    await expect(dialog).toHaveCount(0);
  };
  const base = '又回到了那条小路。';
  const first = base + '先听见了鸟鸣。';
  const second = base + '还遇到了老朋友。';
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page, 'now');
  await page.locator('#now-record-text').fill('散步时的发现');
  await page.getByLabel('保存到过去').click();
  await open(page);
  await input(page).fill(base);
  await save(page, true);
  await open(page);
  await expect(input(page)).toHaveValue(base);
  const other = await context.newPage();
  await visit(other, 'past');
  await open(other);
  await expect(input(other)).toHaveValue(base);
  await input(other).fill(second);
  await save(other, true);
  await page.bringToFront();
  await input(page).fill(first);
  await expect(page.getByRole('alert')).toContainText('其他页面已更新草稿');
  await expect(input(page)).toHaveValue(first);
  await save(page);
  await expect(page.locator('.past-supplement')).toHaveCount(1);
  await visit(page, 'past');
  await open(page);
  await expect(input(page)).toHaveValue(second);
  await save(page);
  await visit(page, 'past');
  const saved = page.locator('.past-supplement');
  await expect(saved).toHaveCount(2);
  await expect(saved.filter({ hasText: first })).toHaveCount(1);
  await expect(saved.filter({ hasText: second })).toHaveCount(1);
  await open(page);
  await expect(input(page)).toBeEditable();
  await expect(input(page)).toHaveValue('');
});
