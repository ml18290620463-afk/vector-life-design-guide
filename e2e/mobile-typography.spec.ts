import { entryDetails, chooseSupplement } from './pastEntryActions';
import { enterPrivateSpace } from './seedHelpers';
import { expect, test, type Locator } from '@playwright/test';

async function expectType(target: Locator, size: number, weight: 400 | 500) {
  await expect(target).toBeVisible();
  await expect(target).toHaveCSS('font-size', `${size}px`);
  await expect(target).toHaveCSS('font-weight', String(weight));
}

for (const width of [320, 390, 430, 1440]) {
  test(`以写下此刻和回看为基准，四个模块区分阅读、标题、操作和说明 · ${width}`, async ({
    page,
  }) => {
    const mobile = width < 860;
    const reading = mobile ? 14 : 15;
    const heading = mobile ? 15 : 18;
    const action = mobile ? 13 : 14;
    await page.setViewportSize({ width, height: 844 });
    await page.route('**/api/v1/avatar/model/status', (route) =>
      route.fulfill({ json: { configured: false } }),
    );
    await page.goto('/now?preview=' + (mobile ? 'mobile' : 'web'));
    if (mobile) {
      await expectType(page.locator('.space-heading h1'), 17, 500);
      await expectType(page.locator('.space-length-trigger .space-loop-label'), 12, 500);
    }
    await enterPrivateSpace(page);
    const nav = page.getByRole('navigation', { name: '主页面导航' });
    const editor = page.locator('#now-record-text');
    await expect(editor).toHaveAttribute('placeholder', '此刻，正在成为过去。');
    await editor.focus();
    await expect(editor).toHaveAttribute('placeholder', '写下此刻');
    await expectType(editor, reading, 400);
    await expectType(
      nav
        .locator(
          mobile
            ? '.mobile-main-nav__item--active .mobile-main-nav__label'
            : '.desktop-main-nav__item--active span',
        )
        .first(),
      reading,
      500,
    );
    expect(
      await editor.evaluate((el) => {
        const style = getComputedStyle(el, '::placeholder');
        return [style.fontSize, style.fontWeight];
      }),
    ).toEqual([`${reading}px`, '400']);
    await expectType(page.locator('.now-time'), 12, 400);
    await expectType(page.locator('.now-anchor-point__summary'), 12, 400);
    const consent = page.getByRole('checkbox', { name: '允许分身参考' });
    await consent.check();
    await expect(page.locator('.now-bottom-bar')).toHaveText('保存');
    await consent.uncheck();
    await editor.fill('沿河走了十分钟。');
    await expectType(editor, reading, 400);
    await page.getByLabel('保存到过去').click();
    const record = page.locator('.mobile-past-timeline__content p').first();
    await expectType(record, reading, 400);
    await page.getByRole('tab', { name: '沉淀' }).click();
    await expectType(page.locator('.past-start p'), mobile ? 14 : 18, mobile ? 400 : 500);
    await page.getByRole('tab', { name: '回看' }).click();
    await expectType(page.getByRole('tab', { name: '回看' }), reading, 500);
    await expectType(page.getByRole('textbox', { name: '搜索记录' }), reading, 400);
    await record.click();
    await expectType(page.locator('.past-reading__text'), reading, 400);
    await page.getByRole('button', { name: '补充', exact: true }).click();
    const supplement = page.getByLabel('补充内容');
    await expectType(supplement, reading, 400);
    await supplement.fill('在桥头看见了白鹭。');
    await expectType(supplement, reading, 400);
    await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.locator('.past-reading .past-supplement')).toBeInViewport();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(record).toHaveCSS('line-height', `${reading * 1.75}px`);
    await nav.getByRole('button', { name: /^未来/ }).click();
    await expectType(page.locator('.future-empty h2'), mobile ? 14 : 18, mobile ? 400 : 500);
    await page.getByRole('button', { name: '+ 新建定向' }).click();
    const dialog = page.getByRole('dialog');
    await expectType(dialog.getByRole('heading'), heading, 500);
    await expect(dialog.getByLabel('初衷（选填）')).not.toHaveAttribute('placeholder');
    await expectType(dialog.getByLabel('初衷（选填）'), reading, 400);
    await expectType(dialog.getByLabel('定向', { exact: true }), reading, 400);
    await page.keyboard.press('Escape');
    await nav.getByRole('button', { name: /^分身/ }).click();
    await expectType(page.locator('.avatar-local-records p').first(), reading, 400);
    await expectType(page.getByRole('tab', { name: '对话' }), reading, 500);
    await expectType(page.locator('.avatar-chat-textarea'), reading, 400);
    await page.getByRole('tab', { name: '理解' }).click();
    await expect(page.getByText(/确认后才会保存/)).toHaveCount(0);
    const category = page.locator('.avatar-library__dimension-card-title').first();
    await expectType(category, reading, 400);
    await expectType(
      page.getByRole('heading', { name: '关于我', exact: true }),
      mobile ? 12 : 13,
      500,
    );
    await category.click();
    await expectType(page.locator('.avatar-library__detail-heading h2'), reading, 500);
    await expectType(page.locator('.avatar-library__empty'), mobile ? 12 : 13, 400);
    await page.getByRole('button', { name: '设置', exact: true }).click();
    await expectType(page.getByRole('heading', { name: '设置', exact: true }), heading, 500);
    await expectType(page.locator('.avatar-settings-row__copy strong').first(), reading, 400);
    await page.getByRole('button', { name: '隐私与数据' }).click();
    for (const name of ['安全', '数据', '备份与恢复']) {
      await expectType(page.getByRole('heading', { name, exact: true }), reading, 500);
    }
    await expectType(page.getByRole('button', { name: '更换口令' }), reading, 400);
    await expectType(page.getByRole('button', { name: '恢复备份', exact: true }), action, 400);
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    await page.getByRole('button', { name: '配置模型' }).click();
    await expectType(dialog.getByRole('heading'), heading, 500);
    await expectType(dialog.locator('.avatar-model-required-hint').first(), mobile ? 12 : 13, 400);
    await expectType(dialog.getByRole('button', { name: '验证并保存' }), action, 500);
  });
}

for (const width of [390, 1280]) {
  test(`手机内页、浮层和设置使用相同字号 · ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const preview = width === 390 ? '' : '?preview=mobile';
    await page.goto('/now' + preview);
    await enterPrivateSpace(page);
    const editor = page.getByLabel('此刻发生了什么？');
    await expectType(editor, 14, 400);
    await expectType(page.locator('.now-time'), 12, 400);
    await editor.fill('沿着河岸走了十分钟。');
    const consent = page.getByRole('checkbox', { name: '允许分身参考' });
    const send = page.getByLabel('保存到过去');
    const sendTop = (await send.boundingBox())!.y;
    await consent.check();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.now-bottom-bar')).toHaveText('保存');
    expect(Math.abs((await send.boundingBox())!.y - sendTop)).toBeLessThanOrEqual(1);
    await consent.uncheck();
    await expect(page.locator('.now-bottom-bar')).toHaveText('保存');
    await send.click();
    await chooseSupplement(entryDetails(page.locator('.past-record')));
    await expectType(dialog.getByRole('heading'), 15, 500);
    await expectType(dialog.getByLabel('补充内容'), 14, 400);
    await expectType(dialog.locator('time'), 12, 400);
    const save = dialog.getByRole('button', { name: '保存', exact: true });
    await expectType(save, 13, 500);
    expect((await save.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const field = dialog.getByLabel('补充内容');
    const initial = (await field.boundingBox())!;
    const access = dialog.getByRole('checkbox', { name: '允许分身参考' });
    await expect(access).toHaveCount(0);
    await expect(dialog.locator('.supplement-access')).toHaveCount(0);
    await field.fill('回程看到了晚霞。');
    expect(Math.abs((await field.boundingBox())!.y - initial.y)).toBeLessThanOrEqual(1);
    await expect(dialog.getByRole('button', { name: '保存' })).toBeEnabled();
    await dialog.getByRole('button', { name: '关闭', exact: true }).click();
    await expect(page.locator('.past-reading')).toBeVisible();
    await page.keyboard.press('Escape');

    const navigation = page.getByRole('navigation', { name: '主页面导航' });
    await navigation.getByRole('button', { name: /^未来/ }).click();
    await page.getByRole('button', { name: '+ 新建定向' }).click();
    await expectType(dialog.getByRole('heading'), 15, 500);
    await page.keyboard.press('Escape');
    await navigation.getByRole('button', { name: /^分身/ }).click();
    await page.getByRole('button', { name: '设置', exact: true }).click();
    await expectType(page.getByRole('heading', { name: '设置', exact: true }), 15, 500);
    const backup = page.getByRole('button', { name: '隐私与数据' });
    await backup.click();
    await expect(
      page.getByRole('button', { name: '生成备份', exact: true }),
    ).toHaveAccessibleDescription(/加密备份/);

    await expect(page.getByText(/备份工具|抢救备份|核验下载文件|备份可读取的内容/)).toHaveCount(0);
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    await page.getByRole('button', { name: '配置模型' }).click();
    await expectType(dialog.getByRole('heading', { name: '模型连接' }), 15, 500);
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
  await page.getByTestId('cover-initialize').click();
  await page.getByRole('button', { name: '体验演示数据' }).click();
  const demo = page.getByTestId('demo-workspace');
  await expectType(demo.locator('h1'), 15, 500);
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
  await page.getByTestId('cover-initialize').click();
  await page.getByRole('button', { name: '体验演示数据' }).click();
  const demo = page.getByTestId('demo-workspace');
  await expect(demo).toBeVisible();
  expect((await demo.boundingBox())!.width).toBeLessThanOrEqual(440);
  await demo.getByRole('button', { name: '沉淀', exact: true }).click();
  await expect(demo.getByRole('heading', { name: '先做小一步，再用真实反馈调整。' })).toBeVisible();
  await demo.getByRole('button', { name: '开始记录', exact: true }).click();
  await enterPrivateSpace(page);
  await expect(page.getByLabel('此刻发生了什么？')).toBeEmpty();
  await expect(demo).toHaveCount(0);
});
