import { expect, test, type Locator } from '@playwright/test';

async function expectType(target: Locator, size: number, weight: 400 | 500) {
  await expect(target).toBeVisible();
  await expect(target).toHaveCSS('font-size', `${size}px`);
  await expect(target).toHaveCSS('font-weight', String(weight));
}

for (const width of [390, 1280]) {
  test(`手机内页、浮层和设置使用相同字号 · ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const preview = width === 390 ? '' : '?preview=mobile';
    await page.goto('/now' + preview);
    const editor = page.getByLabel('此刻发生了什么？');
    await expectType(editor, 14, 400);
    await expectType(page.locator('.now-time'), 12, 400);
    await editor.fill('沿着河岸走了十分钟。');
    const consent = page.getByRole('checkbox', { name: '允许 AI 可见' });
    const send = page.getByLabel('保存到过去');
    const sendTop = (await send.boundingBox())!.y;
    await consent.check();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveCount(0);
    const note = page.getByText(/保存后分身可参考本条/);
    await expectType(note, 12, 400);
    await expect(consent).toHaveAccessibleDescription(/已发送内容无法撤回/);
    expect(Math.abs((await send.boundingBox())!.y - sendTop)).toBeLessThanOrEqual(1);
    await consent.uncheck();
    await expect(note).toBeHidden();
    await send.click();
    await page.getByRole('button', { name: '补充', exact: true }).click();
    await expectType(dialog.getByRole('heading'), 16, 500);
    await expectType(dialog.getByLabel('补充内容'), 14, 400);
    await expectType(dialog.locator('time'), 12, 400);
    const save = dialog.getByRole('button', { name: '保存', exact: true });
    await expectType(save, 13, 500);
    expect((await save.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const field = dialog.getByLabel('补充内容');
    const initial = (await field.boundingBox())!;
    const access = dialog.getByRole('checkbox', { name: '允许 AI 可见' });
    await expect(access).toHaveAccessibleDescription(/原文和全部补充仅自己可见/);
    await expectType(dialog.locator('.past-entry-editor__visibility-choice'), 13, 500);
    await field.fill('回程看到了晚霞。');
    expect(Math.abs((await field.boundingBox())!.y - initial.y)).toBeLessThanOrEqual(1);
    await access.click();
    await expect(access).toHaveAccessibleDescription(/原文和全部补充.*无法撤回/);
    await expect(dialog.getByText(/原文和全部补充/)).toBeHidden();
    await expect(dialog.getByRole('button', { name: '保存并允许 AI 可见' })).toBeEnabled();
    await dialog.getByRole('button', { name: '关闭', exact: true }).click();

    const navigation = page.getByRole('navigation', { name: '主页面导航' });
    await navigation.getByRole('button', { name: /^未来/ }).click();
    await page.getByRole('button', { name: '+ 新建定向' }).click();
    await expectType(dialog.getByRole('heading'), 16, 500);
    await page.keyboard.press('Escape');
    await navigation.getByRole('button', { name: /^分身/ }).click();
    await page.getByRole('tab', { name: '设置与备份' }).click();
    await expectType(page.getByRole('heading', { name: '设置与备份' }), 16, 500);
    const backup = page.getByRole('button', { name: '备份与恢复' });
    await backup.click();
    await expect(
      page.getByRole('button', { name: '生成备份', exact: true }),
    ).toHaveAccessibleDescription(/导出文件未加密/);
    const recovery = page.locator('.avatar-reliability-card__recovery summary');
    await expect(recovery).toBeVisible();
    expect((await recovery.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await recovery.click();
    await expect(page.getByRole('button', { name: '生成可抢救备份' })).toHaveAccessibleDescription(
      /导出文件未加密/,
    );
    await backup.click();
    await page.getByRole('button', { name: '配置模型' }).click();
    await expectType(dialog.getByRole('heading', { name: '模型连接' }), 16, 500);
    await expect(dialog.getByText(/模型服务商按其政策/)).toHaveCount(0);
    for (const name of ['服务商', '模型']) {
      const select = dialog.getByRole('combobox', { name, exact: true });
      await expect(select).toBeVisible();
      expect((await select.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expectType(dialog.getByRole('button', { name: '验证并保存' }), 13, 500);
    await expect(dialog.getByRole('button', { name: '识别可用模型' })).toBeHidden();
    await dialog.getByLabel('API Key', { exact: true }).fill('local-placeholder');
    await expect(dialog.getByRole('button', { name: '识别可用模型' })).toBeVisible();
  });
}

test('小屏演示保留两级标题，页头和退出按钮不超出实际视口', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: '体验演示数据' }).click();
  const demo = page.getByTestId('demo-workspace');
  await expectType(demo.locator('h1'), 16, 500);
  await expectType(demo.locator('h2').first(), 14, 500);
  await expectType(demo.locator('.demo-row p').first(), 14, 400);
  await expectType(demo.locator('time').first(), 12, 400);
  const exit = demo.getByRole('button', { name: '退出演示' });
  await expectType(exit, 13, 500);
  await expect(exit).toBeInViewport({ ratio: 1 });
  expect((await demo.boundingBox())!.width).toBeLessThanOrEqual(320);
  expect((await demo.locator('h2').first().boundingBox())!.y).toBeLessThan(160);
  await expect(demo.getByRole('searchbox')).toBeHidden();
  const search = demo.getByRole('button', { name: '搜索记录' });
  await search.click();
  const query = demo.getByRole('searchbox');
  await expect(query).toBeFocused();
  await query.fill('离开熟悉的岗位');
  await expect(demo.getByRole('article')).toHaveCount(1);
  await demo.getByRole('button', { name: '取消搜索' }).click();
  await expect(search).toBeFocused();
  await demo.getByRole('article').last().scrollIntoViewIfNeeded();
  await expect(demo.getByRole('article').last()).toBeInViewport({ ratio: 1 });
  await expect(demo.getByRole('navigation')).toBeInViewport({ ratio: 1 });
  await exit.click();
  await expect(page.getByTestId('cover-initialize')).toBeVisible();
});

test('电脑预览手机演示可以切换栏目并进入正式记录', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto('/?preview=mobile');
  await page.getByRole('button', { name: '体验演示数据' }).click();
  const demo = page.getByTestId('demo-workspace');
  await expect(demo).toBeVisible();
  expect((await demo.boundingBox())!.width).toBeLessThanOrEqual(440);
  await demo.getByRole('button', { name: '原则', exact: true }).click();
  await expect(demo.getByRole('heading', { name: '沉淀下来的原则' })).toBeVisible();
  await demo.getByRole('button', { name: '开始记录', exact: true }).click();
  await expect(page.getByLabel('此刻发生了什么？')).toBeEmpty();
  await expect(demo).toHaveCount(0);
});
