import { expect, test } from '@playwright/test';
import { resetPersistentAppState } from './seedHelpers';

test('demo enters the real recording flow without downloading a semantic model', async ({ page }) => {
  const modelRequests: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/models/') || /\.wasm(?:\?|$)/.test(request.url())) modelRequests.push(request.url());
  });
  await resetPersistentAppState(page);
  await page.getByRole('button', { name: '体验演示数据' }).click();
  await page.getByRole('button', { name: '结束演示，开始记录我自己的第一条' }).click();
  await expect(page).toHaveURL(/\/now/);
  await expect(page.getByRole('textbox', { name: '此刻发生了什么？' })).toBeVisible();
  expect(modelRequests).toEqual([]);
});

test('default navigation and local avatar do not download models', async ({ page }) => {
  const modelRequests: string[] = [];
  const pageErrors: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/models/') || /\.wasm(?:\?|$)/.test(request.url())) modelRequests.push(request.url());
  });
  page.on('pageerror', error => pageErrors.push(error.message));
  await resetPersistentAppState(page);
  await page.getByTestId('cover-initialize').click();
  const nav = page.getByRole('navigation', { name: '主页面导航' });
  await nav.getByRole('button', { name: /^过去/ }).click();
  await page.getByRole('textbox', { name: '搜索记录' }).fill('关键词');
  await nav.getByRole('button', { name: /^分身/ }).click();
  await expect(page.getByText(/本机尚未连接模型/)).toBeVisible();
  await expect(page.getByRole('button', { name: '分身模型设置' })).toBeVisible();
  expect(pageErrors).toEqual([]);
  expect(modelRequests).toEqual([]);
});

test('failed model download falls back to keyword recall', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/models/**', route => route.fulfill({ status: 500, body: 'unavailable' }));
  await resetPersistentAppState(page);
  await page.getByTestId('cover-initialize').click();
  const nav = page.getByRole('navigation', { name: '主页面导航' });
  await nav.getByRole('button', { name: /^现在/ }).click();
  await page.getByLabel('此刻发生了什么？').fill('去年工作中我先确认需求，避免了返工。');
  await page.getByLabel('保存到过去').click();
  await page.getByRole('dialog', { name: '是否允许 AI 可见？' }).getByRole('button', { name: /^允许 AI 可见/ }).click();
  await nav.getByRole('button', { name: /^分身/ }).click();
  await page.getByText('本地语义检索', { exact: true }).click();
  await page.getByRole('checkbox', { name: /启用本地语义检索/ }).check();
  await page.getByRole('textbox', { name: '对话内容' }).fill('回顾我的工作经历，你有什么建议？');
  await page.getByRole('button', { name: /^发送$/ }).click();
  await expect(page.getByText('语义检索暂不可用，已改用关键词检索。')).toBeVisible({ timeout: 16000 });
  expect(pageErrors).toEqual([]);
});
