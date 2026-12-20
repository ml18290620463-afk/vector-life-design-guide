import { enterPrivateSpace } from './seedHelpers';
import { expect, test } from '@playwright/test';
import { resetPersistentAppState } from './seedHelpers';

test('demo enters the real recording flow without downloading a semantic model', async ({
  page,
}) => {
  const modelRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/models/') || /\.wasm(?:\?|$)/.test(request.url()))
      modelRequests.push(request.url());
  });
  await resetPersistentAppState(page);
  await page.getByTestId('cover-initialize').click();
  await page.getByRole('button', { name: '体验演示数据' }).click();
  await page.getByRole('button', { name: '结束演示，开始记录我自己的第一条' }).click();
  await expect(page).toHaveURL(/\/now/);
  await enterPrivateSpace(page);
  await expect(page.getByRole('textbox', { name: '此刻发生了什么？' })).toBeVisible();
  expect(modelRequests).toEqual([]);
});

test('default navigation and local avatar do not download models', async ({ page }) => {
  const modelRequests: string[] = [];
  const pageErrors: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/models/') || /\.wasm(?:\?|$)/.test(request.url()))
      modelRequests.push(request.url());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await resetPersistentAppState(page);
  await page.getByTestId('cover-initialize').click();
  await enterPrivateSpace(page);
  const nav = page.getByRole('navigation', { name: '主页面导航' });
  await nav.getByRole('button', { name: /^过去/ }).click();
  await page.getByRole('textbox', { name: '搜索记录' }).fill('关键词');
  await nav.getByRole('button', { name: /^分身/ }).click();
  await expect(page.getByText('从另一个角度，看见自己。')).toBeVisible();
  await expect(page.getByRole('button', { name: '分身模型设置' })).toBeVisible();
  expect(pageErrors).toEqual([]);
  expect(modelRequests).toEqual([]);
});

test('settings omits local semantic toggles and chat expands fuzzy queries without downloading local models', async ({
  page,
}) => {
  const modelRequests: string[] = [];
  const pageErrors: string[] = [];
  let expandBody: Record<string, unknown> | null = null;
  let chatMemoriesText = '';
  page.on('request', (request) => {
    if (request.url().includes('/models/') || /\.wasm(?:\?|$)/.test(request.url()))
      modelRequests.push(request.url());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.route('**/api/v1/avatar/recall/expand', (route) => {
    expandBody = route.request().postDataJSON();
    return route.fulfill({ json: { terms: ['临时加需求', '僵住'] } });
  });
  await page.route('**/api/v1/avatar/chat', (route) => {
    const body = route.request().postDataJSON() as { memories?: unknown };
    chatMemoriesText = JSON.stringify(body.memories ?? []);
    return route.fulfill({ json: { reply: '你上次在周会被临时加需求时感到失控。' } });
  });
  await resetPersistentAppState(page);
  await page.getByTestId('cover-initialize').click();
  await enterPrivateSpace(page);
  const nav = page.getByRole('navigation', { name: '主页面导航' });
  await nav.getByRole('button', { name: /^现在/ }).click();
  await page.getByLabel('此刻发生了什么？').fill('周会时被临时加需求，整个人僵住了。');
  await page.getByLabel('允许 AI 可见').click();
  await page.getByLabel('保存到过去').click();
  await expect(page.getByTestId('past-page')).toBeVisible();
  await nav.getByRole('button', { name: /^分身/ }).click();
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(page.getByRole('button', { name: /本机检索/ })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: /启用本地语义检索/ })).toHaveCount(0);
  await expect(page.getByText(/37 MB/)).toHaveCount(0);
  await page.getByRole('button', { name: '返回分身' }).click();
  await page.getByRole('textbox', { name: '对话内容' }).fill('我在职场什么时候容易失去掌控感？');
  await page.getByRole('button', { name: /^发送$/ }).click();
  await expect(page.getByText('你上次在周会被临时加需求时感到失控。')).toBeVisible();
  expect(expandBody).toEqual(
    expect.objectContaining({ question: '我在职场什么时候容易失去掌控感？' }),
  );
  expect(JSON.stringify(expandBody)).not.toContain('临时加需求');
  expect(chatMemoriesText).toContain('临时加需求');
  expect(modelRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});
