import { expect, test, type Locator, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const top = (locator: Locator) =>
  locator.evaluate((element) => element.getBoundingClientRect().top);
const goTo = async (page: Page, name: string) => {
  await page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('button', { name, exact: true })
    .click();
};

for (const viewport of [
  { width: 320, height: 640, firstLine: 180 },
  { width: 390, height: 844, firstLine: 200 },
  { width: 1440, height: 900, firstLine: 245 },
]) {
  const { width, height, firstLine } = viewport;
  const mobile = width < 860;
  const preview = '?preview=' + (mobile ? 'mobile' : 'web');

  test.describe('正式内页 ' + width, () => {
    test.use({
      viewport: { width, height },
      hasTouch: mobile,
      contextOptions: { reducedMotion: 'reduce' },
    });

    test('添加素材保留书写状态，链接错误在原处恢复', async ({ page }) => {
      await page.goto('/now' + preview);
      const editor = page.getByLabel('此刻发生了什么？');
      const trigger = button(page, '添加素材');
      await editor.fill('沿着河岸跑步。');
      const consent = page.getByRole('checkbox', { name: '允许 AI 可见' });
      await expect(consent).not.toBeChecked();
      const label = consent.locator('..');
      expect(Math.abs((await top(trigger)) - (await top(label)))).toBeLessThan(4);
      await trigger.click();
      const tools = page.locator('.now-material-popover button');
      await expect(tools).toHaveCount(3);
      const lines = await tools.evaluateAll((buttons) =>
        buttons.map((b) => {
          const text = b.querySelector('span')!;
          return (
            text.getBoundingClientRect().height / parseFloat(getComputedStyle(text).lineHeight)
          );
        }),
      );
      expect(lines.every((count) => count < 1.2)).toBe(true);
      await button(page, '链接').click();
      const dialog = page.getByRole('dialog', { name: '添加链接' });
      const link = dialog.getByRole('textbox', { name: '网页链接' });
      await expect(link).toBeFocused();
      expect(
        await dialog.evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft)),
      ).toBeGreaterThanOrEqual(20);
      await link.fill('https://bad host');
      await link.press('Enter');
      await expect(dialog.getByRole('alert')).toContainText('有效的网页链接');
      await expect(link).toBeFocused();
      await link.fill('https://example.test/walk');
      await expect(dialog.getByRole('alert')).toHaveCount(0);
      await link.press('Escape');
      await expect(trigger).toBeFocused();
      await expect(editor).toHaveValue('沿着河岸跑步。');
      await expect(consent).not.toBeChecked();
    });

    test('先读短文，切换范围时正文和输入区不跳动', async ({ page }) => {
      await page.goto('/past' + preview);
      const start = button(page, '去记录此刻');
      const search = page.getByRole('textbox', { name: '搜索记录' });
      await expect(start).toBeInViewport({ ratio: 1 });
      await search.fill('没有相关记录');
      await expect(page.getByText('没有找到相关记录。')).toBeVisible();
      await expect(start).toHaveCount(0);
      await search.press('Escape');
      await start.click();
      const note = '沿着河岸跑了五公里，比上周轻松了些。';
      await page.getByLabel('此刻发生了什么？').fill(note);
      await page.getByLabel('保存到过去').click();
      const row = page.locator('.past-record').filter({ hasText: note });
      await expect(row).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const content = row.locator('.mobile-past-timeline__content p').first();
      await expect.poll(() => top(content)).toBeLessThanOrEqual(firstLine + 1);
      const originalTop = await top(content);
      await row.getByRole('button', { name: '补充', exact: true }).click();
      const field = page.getByLabel('补充内容');
      await expect(field).toBeEditable();
      const emptyTop = await top(field);
      await field.fill('到桥头时风已经停了。');
      expect(Math.abs((await top(field)) - emptyTop)).toBeLessThanOrEqual(2);
      const permission = page.getByRole('checkbox', { name: '允许 AI 可见' });
      await expect(permission).not.toBeChecked();
      const before = await top(field);
      await permission.click();
      await expect(page.getByRole('dialog')).toContainText('原文和全部补充');
      await expect(button(page, '保存并允许 AI 可见')).toBeInViewport({ ratio: 1 });
      expect(Math.abs((await top(field)) - before)).toBeLessThanOrEqual(4);
      await permission.click();
      expect(Math.abs((await top(field)) - before)).toBeLessThanOrEqual(4);
      await expect(field).toHaveValue('到桥头时风已经停了。');
      await page.keyboard.press('Escape');
      await expect(row.getByRole('button', { name: '补充', exact: true })).toBeFocused();
      expect(Math.abs((await top(content)) - originalTop)).toBeLessThanOrEqual(1);
    });

    test('先有推进，首条和长列表都不移动输入框，取消放弃返回原草稿', async ({ page }) => {
      await page.goto('/future' + preview);
      await page.getByRole('tab', { name: '推进', exact: true }).click();
      await button(page, '新建推进').click();
      const title = '准备第一次半马';
      await page.getByLabel('推进名称').fill(title);
      await button(page, '保存').click();
      await button(page, title).click();
      const input = page.getByRole('textbox', { name: '更新进展' });
      await expect(input).toBeInViewport({ ratio: 1 });
      const before = await top(input);
      for (let i = 0; i < 4; i++) {
        if (i === 3)
          await page
            .locator('.future-trail li')
            .last()
            .evaluate((element) => element.scrollIntoView({ block: 'start' }));
        const content =
          '第' + (i + 1) + '次练习。' + '先跑一小段，再回头看看身体的状态。'.repeat(i ? 12 : 1);
        await input.fill(content);
        await input.press('Enter');
        await expect(page.locator('.future-trail p').first()).toHaveText(content);
        await expect(input).toHaveValue('');
        await expect(button(page, '更多')).toBeInViewport({ ratio: 1 });
        await expect(page.locator('.future-trail li time').first()).toBeInViewport({ ratio: 1 });
        await expect.poll(async () => Math.abs((await top(input)) - before)).toBeLessThanOrEqual(2);
      }
      const first = button(page, '进展操作').first();
      await first.click();
      const menu = page.getByRole('dialog', { name: '进展操作' });
      await expect(menu).toContainText('第4次练习');
      await expect(menu.getByRole('button', { name: '彻底删除' })).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(first).toBeFocused();
      const manage = button(page, '更多');
      await manage.click();
      await expect(page.getByRole('dialog', { name: '管理推进' })).toContainText(title);
      await button(page, '修改名称').click();
      const rename = page.getByRole('dialog').getByRole('textbox');
      await rename.fill('准备周末的比赛');
      await button(page, '放弃修改').click();
      await expect(button(page, '取消')).toBeFocused();
      await expect(button(page, '保存')).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(button(page, '放弃修改')).toBeFocused();
      await expect(rename).toHaveValue('准备周末的比赛');
    });

    test('分身在检查、重试和多轮对话间保持输入位置', async ({ page }) => {
      let available = false;
      await page.route('**/api/v1/avatar/model/status', (route) =>
        available ? route.fulfill({ json: { configured: true } }) : route.fulfill({ status: 503 }),
      );
      await page.route('**/api/v1/avatar/chat', (route) =>
        route.fulfill({ json: { reply: '可以先走十分钟。' } }),
      );
      await page.goto('/avatar' + preview);
      const input = page.getByRole('textbox', { name: '对话内容' });
      const retry = button(page, '重试连接检查');
      await expect(retry).toBeVisible();
      await expect(input).toBeInViewport({ ratio: 1 });
      const before = await top(input);
      available = true;
      await retry.click();
      await expect(page.locator('.avatar-conversation-invitation')).toBeVisible();
      expect(Math.abs((await top(input)) - before)).toBeLessThanOrEqual(2);
      for (let i = 1; i <= 2; i++) {
        await input.fill(
          i === 1 ? '今天该怎么开始？' : '如果明天下雨呢？\n在家里练习可以吗？\n大概有二十分钟。',
        );
        if (i === 2) await expect.poll(() => top(input)).toBeLessThan(before - 16);
        await button(page, '发送').click();
        await expect(page.getByText('可以先走十分钟。', { exact: true })).toHaveCount(i);
        await expect(input).toHaveValue('');
        await expect(page.getByText(/参考依据\s*·\s*0/)).toHaveCount(0);
        await expect.poll(async () => Math.abs((await top(input)) - before)).toBeLessThanOrEqual(2);
      }
    });
  });
}

test.describe('手机书写卡片', () => {
  test.use({ hasTouch: true, contextOptions: { reducedMotion: 'reduce' } });

  test('窄窗口保留完整时间，选标签前后工具同排且书写区不跳动', async ({ page }) => {
    await page.setViewportSize({ width: 290, height: 526 });
    await page.clock.setFixedTime(new Date(2026, 11, 18, 12, 58));
    await page.goto('/now?preview=mobile');
    const editor = page.getByLabel('此刻发生了什么？');
    const tags = page.getByLabel('心情与事件');
    const time = page.locator('.now-time');
    const checkTools = async () => {
      expect(await time.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      const row = page.locator('.now-tool-row');
      expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      const tools = await row
        .locator(':scope > *')
        .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
      expect(Math.max(...tools) - Math.min(...tools)).toBeLessThan(4);
    };
    await expect(editor).toBeEditable();
    await page.evaluate(() => document.fonts.ready);
    await checkTools();
    const initial = await editor.boundingBox();
    await editor.fill('清晨的河岸。');
    await tags.tap();
    await button(page, '学习探索').tap();
    await button(page, '平静').tap();
    await button(page, '返回').tap();
    await expect(tags).toContainText('学习探索');
    await checkTools();
    expect(await editor.boundingBox()).toEqual(initial);
    await expect(page.getByLabel('保存到过去')).toBeInViewport({ ratio: 1 });
  });

  test('保留时间栏与上沿，正文向下填充，工具和保存不被底栏遮挡', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/now?preview=mobile');
    const editor = page.getByLabel('此刻发生了什么？');
    const save = page.getByLabel('保存到过去');
    const card = page.locator('.now-card');
    await expect(editor).toBeEditable();
    const checkFrame = async () => {
      const [header, writing, nav] = await page.evaluate(() =>
        ['.now-header', '.now-card', '.mobile-main-nav'].map((selector) =>
          document.querySelector(selector)!.getBoundingClientRect().toJSON(),
        ),
      );
      expect(writing.top).toBe(76);
      expect(nav.bottom).toBeCloseTo(page.viewportSize()!.height, 0);
      expect(writing.top - header.bottom).toBe(12);
      expect(writing.height / (nav.top - header.bottom)).toBeGreaterThanOrEqual(0.89);
      const bottomGap = page.viewportSize()!.height <= 440 ? 10 : 16;
      expect(nav.top - writing.bottom).toBeCloseTo(bottomGap, 0);
      await expect(save).toBeInViewport({ ratio: 1 });
      await expect(editor).toBeInViewport({ ratio: 1 });
      return writing.bottom;
    };
    const initial = await checkFrame();
    const saveTop = await top(save);
    await editor.fill('记录今天。');
    await button(page, '添加素材').click();
    expect(await checkFrame()).toBe(initial);
    expect(await top(save)).toBe(saveTop);
    await button(page, '收起素材').click();
    await editor.fill('沿着河岸慢慢走。'.repeat(140));
    for (const [width, height] of [
      [290, 526],
      [320, 568],
      [390, 460],
      [430, 932],
      [844, 390],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      // WebKit can update the viewport and the dynamic viewport units on different frames.
      await expect(checkFrame).toPass({ timeout: 3000 });
      expect(await card.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
    }
    expect(await top(save)).toBe(saveTop);
  });

  test('窄屏点缩略图中心只打开原图，整理时不覆盖下一行', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/now?preview=mobile');
    await page.getByLabel('此刻发生了什么？').fill('清晨的三种颜色。');
    const data = await page.evaluate(
      () => document.createElement('canvas').toDataURL().split(',')[1],
    );
    await page.locator('input[accept="image/*"]').setInputFiles(
      [1, 2, 3].map((n) => ({
        name: n + '.png',
        mimeType: 'image/png',
        buffer: Buffer.from(data, 'base64'),
      })),
    );
    const images = page.locator('.now-material--image');
    await expect(images).toHaveCount(3);
    const manage = images.nth(1).locator('.now-material__manage');
    await manage.tap();
    await expect(page.getByRole('textbox', { name: /素材说明/ })).toBeEditable();
    const second = (await images.nth(1).boundingBox())!;
    expect(second.y + second.height).toBeLessThan(await top(button(page, '添加图片')));
    await manage.tap();
    const viewer = page.getByRole('dialog', { name: '查看图片' });
    const preview = async (trigger: Locator) => {
      await trigger.tap();
      await expect(viewer).toBeVisible();
      expect(await viewer.boundingBox()).toEqual({ x: 0, y: 0, width: 320, height: 640 });
      await button(page, '下一张').tap();
      await expect(viewer.getByRole('status')).toHaveText('2 / 3');
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    };
    await preview(images.first().getByRole('button', { name: /^查看图片/ }));
    await expect(images).toHaveCount(3);
    await page.getByLabel('保存到过去').tap();
    await preview(page.locator('.past-record .mobile-past-image').first());
  });
});

for (const viewport of [
  { width: 320, height: 640 },
  { width: 1440, height: 900 },
]) {
  test(`长文配九张图时仍能点到首行、选标签和保存 ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/now');
    const editor = page.getByLabel('此刻发生了什么？');
    await editor.fill('沿着河岸散步。'.repeat(650));
    const data = await page.evaluate(
      () => document.createElement('canvas').toDataURL().split(',')[1],
    );
    await page.locator('input[accept="image/*"]').setInputFiles(
      Array.from({ length: 9 }, (_, index) => ({
        name: index + '.png',
        mimeType: 'image/png',
        buffer: Buffer.from(data, 'base64'),
      })),
    );
    await expect(page.locator('.now-material--image img')).toHaveCount(9);
    const save = page.getByLabel('保存到过去');
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeInViewport({ ratio: 1 });
    await editor.scrollIntoViewIfNeeded();
    await editor.evaluate((el) => {
      el.scrollTop = 0;
    });
    await editor.click({ position: { x: 4, y: 8 } });
    await expect(editor).toBeFocused();
    await editor.press('Shift+ArrowRight');
    const selection = () =>
      editor.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd]);
    const before = await selection();
    expect(before[0]).toBeLessThan(2);
    expect(before[1]).toBe(before[0] + 1);
    await page.getByLabel('心情与事件').click();
    await button(page, '返回').click();
    await expect(editor).toBeFocused();
    expect(await selection()).toEqual(before);
    await save.click();
    await expect(page.locator('.past-record').first()).toBeVisible();
  });
}

test('回看跨模块保留筛选、关键字和滚动位置', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/now?preview=mobile');
  for (let i = 0; i < 9; i++) {
    if (i) await goTo(page, '现在');
    await page.getByLabel('此刻发生了什么？').fill('清早小记 ' + i);
    await page.getByLabel('保存到过去').click();
    await expect(page.locator('.past-record')).toHaveCount(i + 1);
  }
  const search = page.getByRole('textbox', { name: '搜索记录' });
  const filters = page.locator('.past-search-filters');
  const kind = page.getByLabel('素材类型');
  await search.fill('清早');
  await filters.locator('summary').click();
  await kind.selectOption('text');
  const timeline = page.locator('.mobile-past-page__body');
  await timeline.evaluate((el) => {
    el.scrollTop = 530;
  });
  await expect.poll(() => timeline.evaluate((el) => el.scrollTop)).toBe(530);
  await goTo(page, '现在');
  await expect(page.getByLabel('此刻发生了什么？')).toBeVisible();
  await goTo(page, '过去');
  await expect(search).toHaveValue('清早');
  await expect(kind).toHaveValue('text');
  await expect.poll(() => timeline.evaluate((el) => el.scrollTop)).toBe(530);
  await kind.press('Escape');
  await expect(filters.locator('summary')).toBeFocused();
  await expect(filters).not.toHaveAttribute('open', '');
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
});
