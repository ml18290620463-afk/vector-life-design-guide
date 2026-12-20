import { expect, test } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';

const password = 'VectorVisual123!';

async function openAvatar(page: import('@playwright/test').Page) {
  await page.waitForLoadState('load');
  await page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('button', { name: /^分身/ })
    .click();
  await expect(page.getByTestId('avatar-assist-page')).toBeVisible();
}

async function openModelCenter(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(page.getByTestId('avatar-data-model-center')).toBeVisible();
  await page.getByRole('button', { name: '配置模型' }).click();
}

async function unlockAfterRefresh(page: import('@playwright/test').Page) {
  const passwordInput = page.locator('input[type="password"]:visible');
  await expect(passwordInput).toHaveCount(1);
  await passwordInput.fill(password);
  await passwordInput.press('Enter');
  await expect(page.getByRole('navigation', { name: '主页面导航' })).toBeVisible();
}

/**
 * Extraction is intentionally unavailable until the person has selected a
 * provider, model, and key. Seed a harmless in-session configuration for the
 * tests that exercise the confirmed-memory flow; network calls are still
 * intercepted below, so this never contacts an external service.
 */
async function seedAvatarModel(page: import('@playwright/test').Page) {
  await page.evaluate(async () => {
    const path = '/services/accountScope.ts';
    const { accountSessionStorage } = await import(/* @vite-ignore */ path);
    accountSessionStorage.setItem(
      'vector.avatar.model.session.v1',
      JSON.stringify({
        baseUrl: 'https://api.example.test/v1',
        apiKey: 'test-key',
        model: 'test-model',
        endpoint: 'chat',
      }),
    );
  });
}

test('分身模型设置会校验、保留服务商草稿并在解锁后恢复已记住配置', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/v1/avatar/model/list', (route) =>
    route.fulfill({ json: { models: ['gpt-4.1', 'deepseek-chat'] } }),
  );
  await page.route('**/api/v1/avatar/model/test', async (route) => {
    const body = route.request().postDataJSON() as { modelConfig?: { apiKey?: string } };
    if (body.modelConfig?.apiKey === 'invalid-replacement-key') {
      await route.fulfill({ status: 401, json: { error: 'model_auth_failed' } });
      return;
    }
    await route.fulfill({ json: { ok: true } });
  });
  await seedOnboardedApp(page);
  await openAvatar(page);

  await openModelCenter(page);
  await page.getByRole('button', { name: '验证并保存', exact: true }).click();
  await expect(page.getByText('请填写 API Key。', { exact: true })).toBeVisible();
  await expect(page.getByLabel('API Key', { exact: true })).toHaveAttribute('aria-invalid', 'true');

  await page.getByLabel('API Key', { exact: true }).fill('test-openai-key');
  const remember = page.getByLabel('在此浏览器记住 API Key', { exact: true });
  await expect(remember).not.toBeChecked();
  await remember.check();
  await page.getByLabel('服务商', { exact: true }).selectOption('1');
  await page.getByLabel('API Key', { exact: true }).fill('test-deepseek-key');
  await page.getByRole('button', { name: '手动输入', exact: true }).click();
  await page.getByLabel('模型名称', { exact: true }).fill('my-account-model');
  await page.getByLabel('服务商', { exact: true }).selectOption('0');
  await expect(page.getByLabel('API Key', { exact: true })).toHaveValue('test-openai-key');
  await page.getByLabel('服务商', { exact: true }).selectOption('1');
  await expect(page.getByLabel('API Key', { exact: true })).toHaveValue('test-deepseek-key');
  await expect(page.getByLabel('模型', { exact: true })).toHaveValue('my-account-model');
  await page.screenshot({ path: testInfo.outputPath('model-settings-mobile.png'), fullPage: true });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);

  await page.getByRole('button', { name: '验证并保存', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // A failed replacement must remain only a form draft: it must never overwrite
  // the previously verified, remembered configuration.
  await page.getByRole('button', { name: '配置模型' }).click();
  await page.getByRole('button', { name: '高级设置（可选）', exact: true }).click();
  await page.getByLabel('API Key', { exact: true }).fill('invalid-replacement-key');
  await page.getByRole('button', { name: '验证并保存', exact: true }).click();
  await expect(page.locator('.avatar-model-alert')).toHaveText(
    'API Key 无效、已过期，或未被该服务商接受。请在服务商控制台重新创建或检查该 Key。',
  );
  await expect(page.getByRole('dialog', { name: '模型连接', exact: true })).toBeVisible();
  await page
    .getByRole('dialog', { name: '模型连接', exact: true })
    .getByRole('button', { name: '返回设置', exact: true })
    .click();
  await page.getByRole('button', { name: '放弃修改', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await unlockAfterRefresh(page);
  await openAvatar(page);
  await openModelCenter(page);
  await page.getByRole('button', { name: '高级设置（可选）', exact: true }).click();
  await expect(page.getByLabel('服务商', { exact: true })).toHaveValue('1');
  await expect(page.getByLabel('API Key', { exact: true })).toHaveValue('test-deepseek-key');
  await expect(page.getByLabel('模型', { exact: true })).toHaveValue('my-account-model');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

async function openPendingMemory(page: import('@playwright/test').Page, category = /^偏好与边界/) {
  await page.getByRole('button', { name: '整理本段记忆', exact: true }).click();
  await expect(page.getByTestId('avatar-pending-dot')).toBeVisible();
  await page.getByRole('button', { name: '稍后处理' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('tab', { name: '理解', exact: true }).click();
  await page.getByRole('button', { name: category }).click();
  await expect(page.getByText('暂无内容', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回', exact: true }).click();
  await page.getByRole('button', { name: '待确认 · 1', exact: true }).click();
  const proposal = page.getByRole('region', { name: '待确认整理建议' });
  const visibility = proposal.getByRole('checkbox', { name: '允许 AI 可见', exact: true });
  await expect(visibility).toHaveCount(0);
  await expect(page.getByRole('dialog')).toContainText('24 小时');

  const source = proposal.locator('blockquote');
  const toggle = proposal.getByText('出处摘录', { exact: true });
  await expect(source).toBeHidden();
  await toggle.click();
  await expect(source).toBeVisible();
  expect(await source.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await toggle.press('Enter');
  await expect(source).toBeHidden();

  await page.screenshot({ path: test.info().outputPath('proposal.png') });
  const save = proposal.getByRole('button', { name: '让分身记住', exact: true });
  await page.mouse.move(0, 0);
  await expect(save).toHaveCSS('background-color', 'rgb(213, 230, 246)');
  await expect(save).toHaveCSS('color', 'rgb(48, 78, 107)');
  await expect(save).toHaveCSS('background-image', 'none');
  await expect(save).toHaveCSS('box-shadow', 'none');
  expect((await save.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  return proposal;
}

test('分身只在确认后保存记忆，档案支持修改、取消停用、暂不采用与刷新恢复', async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(8000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route('**/api/v1/avatar/chat', (route) =>
    route.fulfill({ json: { reply: '安静的环境似乎能帮助你进入更专注的思考状态。' } }),
  );
  let extractionRequests = 0;
  await page.route(/\/api\/v1\/avatar\/memory\/extract(?:\?.*)?$/, (route) => {
    extractionRequests += 1;
    const { messages } = route.request().postDataJSON() as {
      messages: { role: string; content: string }[];
    };
    const index = messages.findLastIndex((message) => message.role === 'user');
    return route.fulfill({
      json: {
        candidate: {
          statement:
            extractionRequests === 1 ? '我更喜欢在安静的环境中思考。' : messages[index].content,
          kind: 'preference',
          sourceIndexes: [index],
          evidences: [messages[index].content],
        },
      },
    });
  });
  await seedOnboardedApp(page);
  await seedAvatarModel(page);
  await openAvatar(page);
  const chat = '我更喜欢在安静的地方思考，嘈杂环境会让我很难集中。';
  await page.getByLabel('对话内容', { exact: true }).fill(chat);
  await page.getByRole('button', { name: '发送', exact: true }).click();
  await expect(page.getByText('安静的环境似乎能帮助你进入更专注的思考状态。')).toBeVisible();
  const proposal = await openPendingMemory(page);
  await expect(proposal.getByText('我更喜欢在安静的环境中思考。', { exact: true })).toBeVisible();
  await expect(proposal).toContainText(chat);
  expect(extractionRequests).toBe(1);
  await proposal.getByRole('button', { name: '让分身记住', exact: true }).click();
  await expect(page.getByTestId('avatar-pending-dot')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: /^偏好与边界/ }).click();
  const saved = page.getByRole('button', { name: /我更喜欢在安静的环境中思考/ });
  await expect(saved).not.toContainText('仅自己可见');
  await page.screenshot({ path: testInfo.outputPath('archive-desktop.png'), fullPage: true });
  await saved.click();
  const detail = page.getByRole('dialog', { name: '记忆详情' });
  await expect(detail.locator('.avatar-memory-detail__statement')).toHaveCSS('font-size', '15px');
  await expect(detail.locator('.avatar-memory-detail__status')).toHaveCSS('font-size', '12px');
  const guardrail = detail.locator('.avatar-memory-detail__guardrail');
  await expect(guardrail.getByRole('checkbox')).toHaveCSS('width', '16px');
  expect((await guardrail.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole('button', { name: '调整表述', exact: true }).click();
  await page.getByLabel('记忆内容', { exact: true }).fill('我在安静环境中更容易进入深度思考。');
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  const revised = page.getByLabel('提炼的信息', { exact: true });
  await expect(revised).toHaveValue('我在安静环境中更容易进入深度思考。');
  await expect(page.locator('#avatar-memory-confirm-title')).toHaveCSS('font-size', '18px');
  await expect(page.locator('label[for="avatar-memory-candidate"]')).toHaveCSS('font-size', '15px');
  await expect(
    page.locator('.avatar-memory-dialog__artifact .unified-artifact-card__status'),
  ).toHaveCSS('font-size', '12px');
  await expect(revised).toHaveCSS('font-size', '15px');
  await expect(revised).toHaveCSS('font-weight', '400');
  expect(extractionRequests).toBe(2);
  await revised.fill('我在安静环境中更容易专注思考。');
  await expect(revised).toHaveCSS('font-size', '15px');
  const confirm = page.getByRole('button', { name: '确认更新', exact: true });
  await confirm.click();
  await expect.poll(() => extractionRequests).toBe(3);
  await expect(confirm).toBeEnabled();
  await expect(revised).toHaveValue('我在安静环境中更容易专注思考。');
  await expect(page.getByRole('dialog', { name: '是否允许 AI 可见？' })).toHaveCount(0);
  await confirm.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const updated = page.getByRole('button', { name: /我在安静环境中更容易专注思考/ });
  await expect(updated).not.toContainText('仅自己可见');
  await expect(saved).toHaveCount(0);
  await updated.click();
  await page.getByRole('button', { name: '暂不采用', exact: true }).click();
  await expect(page.getByRole('heading', { name: '暂不采用这条理解？' })).toBeVisible();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page.getByRole('heading', { name: '记忆详情' })).toBeVisible();
  await page.getByRole('button', { name: '暂不采用', exact: true }).click();
  await page.getByRole('button', { name: '暂不采用', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(updated).toHaveCount(0);
  await expect(page.getByText('暂无内容', { exact: true })).toBeVisible();

  await page.reload();
  await unlockAfterRefresh(page);
  await openAvatar(page);
  await page.getByRole('tab', { name: '理解', exact: true }).click();
  await page.getByRole('button', { name: /^偏好与边界/ }).click();
  await expect(updated).toHaveCount(0);
  await expect(page.getByText('暂无内容', { exact: true })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});

test('分身取消提炼和各层返回不会写入记忆，窄屏仍可继续对话', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(8000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/v1/avatar/chat', (route) =>
    route.fulfill({ json: { reply: '我记住了这段交流。' } }),
  );
  await page.route(/\/api\/v1\/avatar\/memory\/extract(?:\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        candidate: {
          statement: '我偏好在清晨处理需要专注的工作。',
          kind: 'preference',
          sourceIndexes: [0],
          evidences: ['我喜欢清晨安静地完成重要工作。'],
        },
      },
    }),
  );
  await seedOnboardedApp(page);
  await seedAvatarModel(page);
  await openAvatar(page);

  await page.getByLabel('对话内容', { exact: true }).fill('我喜欢清晨安静地完成重要工作。');
  await page.getByRole('button', { name: '发送', exact: true }).click();
  await expect(page.getByText('我记住了这段交流。', { exact: true })).toBeVisible();
  // Leaving without organizing does not create a suggestion. The current flow
  // also lets people leave a suggestion pending without committing it.
  await page.getByRole('tab', { name: '理解', exact: true }).click();
  await expect(page.getByRole('button', { name: /待确认 ·/ })).toHaveCount(0);
  await expect(page.getByTestId('avatar-pending-dot')).toHaveCount(0);
  await page.getByLabel('返回聊天', { exact: true }).click();
  const proposal = await openPendingMemory(page);
  await expect(proposal).toContainText('我偏好在清晨处理需要专注的工作。');
  await expect(proposal.locator('.avatar-library__candidate-statement')).toHaveCSS(
    'font-size',
    '14px',
  );
  await page.getByRole('button', { name: '稍后处理', exact: true }).click();
  await expect(proposal).toBeHidden();
  await expect(page.getByTestId('avatar-pending-dot')).toBeVisible();
  await page.getByRole('button', { name: '待确认 · 1', exact: true }).click();
  await proposal.getByRole('button', { name: '不用', exact: true }).click();
  await expect(page.getByTestId('avatar-pending-dot')).toHaveCount(0);
  await page.getByRole('button', { name: /^偏好与边界/ }).click();
  await expect(page.getByText('暂无内容', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '返回', exact: true }).click();
  await expect(page.getByRole('button', { name: /^偏好与边界/ })).toBeVisible();
  await page.getByLabel('返回聊天', { exact: true }).click();
  await page.getByLabel('对话内容', { exact: true }).fill('取消后我仍然可以继续聊天。');
  await expect(page.getByRole('button', { name: '发送', exact: true })).toBeEnabled();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.screenshot({ path: testInfo.outputPath('avatar-cancel-mobile.png'), fullPage: true });
});

test('记忆删除确认按 Escape 会返回详情而非关闭整个窗口', async ({ page }) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(8000);
  await page.route('**/api/v1/avatar/chat', (route) =>
    route.fulfill({ json: { reply: '好的。' } }),
  );
  await page.route(/\/api\/v1\/avatar\/memory\/extract(?:\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        candidate: {
          statement: '我喜欢先写下想法再讨论。',
          kind: 'habit',
          sourceIndexes: [0],
          evidences: ['我习惯先写下想法再讨论。'],
        },
      },
    }),
  );
  await seedOnboardedApp(page);
  await seedAvatarModel(page);
  await openAvatar(page);
  await page.getByLabel('对话内容', { exact: true }).fill('我习惯先写下想法再讨论。');
  await page.getByRole('button', { name: '发送', exact: true }).click();
  const proposal = await openPendingMemory(page, /^基础与处境/);
  await proposal.getByRole('button', { name: '让分身记住', exact: true }).click();
  await expect(page.getByTestId('avatar-pending-dot')).toHaveCount(0);
  await page.getByRole('button', { name: /^基础与处境/ }).click();
  await page.getByRole('button', { name: /我喜欢先写下想法再讨论/ }).click();
  await page.getByRole('button', { name: '暂不采用', exact: true }).click();
  await expect(page.getByRole('heading', { name: '暂不采用这条理解？' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: '记忆详情' })).toBeVisible();
  await expect(
    page.getByLabel('记忆详情').getByText('我喜欢先写下想法再讨论。', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: '调整表述', exact: true }).click();
  const draft = page.getByLabel('记忆内容', { exact: true });
  await draft.fill('我希望先整理想法，再展开讨论。');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '继续编辑', exact: true }).click();
  await expect(draft).toHaveValue('我希望先整理想法，再展开讨论。');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '放弃修改', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /我喜欢先写下想法再讨论/ })).toBeVisible();
});

test('分身对话失败后重试只补充回复，不重复写入用户消息', async ({ page }) => {
  test.setTimeout(120_000);
  let attempts = 0;
  await page.route('**/api/v1/avatar/chat', (route) => {
    attempts += 1;
    return attempts === 1
      ? route.fulfill({ status: 429, json: { error: 'model_rate_limited' } })
      : route.fulfill({ json: { reply: '这次回复已经顺利抵达。' } });
  });
  await page.route('**/api/v1/avatar/memory/extract', (route) =>
    route.fulfill({ json: { candidate: null } }),
  );
  await seedOnboardedApp(page);
  await seedAvatarModel(page);
  await openAvatar(page);
  const message = '请帮我看看这一步该怎么安排。';
  await page.getByLabel('对话内容', { exact: true }).fill(message);
  await page.getByRole('button', { name: '发送', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    '服务商拒绝了请求：额度不足、配额已用尽或请求过于频繁',
  );
  await expect(page.getByText(message, { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: '重试回复', exact: true }).click();
  await expect(page.getByText('这次回复已经顺利抵达。', { exact: true })).toBeVisible();
  await expect(page.getByText(message, { exact: true })).toHaveCount(1);
  expect(attempts).toBe(2);
});
