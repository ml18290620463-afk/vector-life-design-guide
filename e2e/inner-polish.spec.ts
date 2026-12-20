import { entryDetails } from './pastEntryActions';
import { enterPrivateSpace } from './seedHelpers';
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
      await enterPrivateSpace(page);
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
      await expect(link).toHaveCSS('outline-offset', '-2px');
      await expect(dialog.getByRole('heading')).toHaveCSS('font-size', mobile ? '16px' : '18px');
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
      await enterPrivateSpace(page);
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
      const actionColors = (btn: Locator) =>
        btn.evaluate((el) => {
          const { backgroundColor, backgroundImage, boxShadow, color } = getComputedStyle(el);
          return { backgroundColor, backgroundImage, boxShadow, color };
        });
      const reference = await actionColors(page.getByLabel('保存到过去'));
      expect(reference).toMatchObject({ backgroundImage: 'none', boxShadow: 'none' });
      await page.getByLabel('保存到过去').click();
      const row = page.locator('.past-record').filter({ hasText: note });
      await expect(row).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const content = row.locator('.mobile-past-timeline__content p').first();
      await expect.poll(() => top(content)).toBeLessThanOrEqual(firstLine + 1);
      const originalTop = await top(content);
      const detailsTrigger = entryDetails(row);
      expect((await detailsTrigger.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.locator('.past-search-filters summary').focus();
      await page.keyboard.press('Tab');
      await expect(detailsTrigger).toBeFocused();
      await page.keyboard.press('Enter');
      const detail = page.getByRole('dialog', { name: '记录详情' });
      await expect(detail.getByRole('button', { name: '关闭' })).toBeFocused();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await expect(detail.getByRole('button', { name: '补充' })).toBeFocused();
      await page.keyboard.press('Enter');
      const field = page.getByLabel('补充内容');
      await expect(field).toBeEditable();
      await expect(field).toBeFocused();
      await expect(field).toHaveCSS('border-left-width', '0px');
      const emptyTop = await top(field);
      await field.fill('到桥头时风已经停了。');
      const submit = page.getByRole('dialog').locator('button[type="submit"]');
      await expect.poll(() => actionColors(submit)).toEqual(reference);
      expect(Math.abs((await top(field)) - emptyTop)).toBeLessThanOrEqual(2);
      const permission = page.getByRole('checkbox', { name: '允许 AI 可见' });
      await expect(permission).not.toBeChecked();
      const before = await top(field);
      await permission.click();
      await expect(permission).toHaveAccessibleDescription(/原文和全部补充/);
      await expect(page.getByRole('dialog').getByText(/原文和全部补充/)).toBeVisible();
      await expect(button(page, '保存')).toBeInViewport({ ratio: 1 });
      await expect.poll(() => actionColors(submit)).toEqual(reference);
      expect(Math.abs((await top(field)) - before)).toBeLessThanOrEqual(4);
      await permission.click();
      expect(Math.abs((await top(field)) - before)).toBeLessThanOrEqual(4);
      await expect(field).toHaveValue('到桥头时风已经停了。');
      await page.keyboard.press('Escape');
      await expect(detailsTrigger).toBeFocused();
      expect(Math.abs((await top(content)) - originalTop)).toBeLessThanOrEqual(1);
      await content.click();
      await expect(detail).toBeVisible();
      await detail.getByRole('button', { name: '补充' }).click();
      await expect(field).toHaveValue('到桥头时风已经停了。');
      await expect(page.getByText('已恢复草稿')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(detailsTrigger).toBeFocused();
    });

    test('先有推进，首条和长列表都不移动输入框，取消放弃返回原草稿', async ({ page }) => {
      await page.goto('/future' + preview);
      await enterPrivateSpace(page);
      await page.getByRole('tab', { name: '推进', exact: true }).click();
      await button(page, '新建推进').click();
      const title = '准备第一次半马';
      await page.getByLabel('推进名称').fill(title);
      await button(page, '保存').click();
      await button(page, title).click();
      await expect(
        page.getByRole('checkbox', { name: '允许 AI 可见' }),
      ).toHaveAccessibleDescription('更改立即生效。已发送的内容无法撤回。');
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
        await expect(button(page, '管理推进')).toBeInViewport({ ratio: 1 });
        await expect(page.locator('.future-trail li time').first()).toBeInViewport({ ratio: 1 });
        await expect.poll(async () => Math.abs((await top(input)) - before)).toBeLessThanOrEqual(2);
      }
      const first = button(page, '进展操作').first();
      await first.click();
      const menu = page.getByRole('group', { name: '进展操作' });
      await expect(menu).toHaveAccessibleDescription(/第4次练习/);
      await expect(menu.getByRole('button')).toHaveText(['修改进展', '沉淀至过去']);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(input).toBeInViewport({ ratio: 1 });
      expect(Math.abs((await top(input)) - before)).toBeLessThanOrEqual(2);
      await page.keyboard.press('Escape');
      await expect(first).toBeFocused();
      const manage = button(page, '管理推进');
      await manage.click();
      const options = page.getByRole('group', { name: '管理推进' });
      await expect(options).toHaveAccessibleDescription(title);
      await expect(options).not.toContainText('沉淀至过去');
      await button(page, '修改推进名称').click();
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
      await enterPrivateSpace(page);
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

for (const [width, height] of [
  [390, 844],
  [844, 390],
  [1024, 480],
  [1440, 900],
]) {
  test(`分身切换导航、展开备份和返回时左右边界保持一致 ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/api/v1/avatar/model/status', (route) =>
      route.fulfill({ json: { configured: false } }),
    );
    await page.goto('/avatar?preview=' + (width < 860 ? 'mobile' : 'web'));
    await enterPrivateSpace(page);
    const tab = (name: string) => page.getByRole('tab', { name, exact: true });
    const composer = page.locator('.now-chat-input');
    const search = page.getByRole('searchbox', { name: '搜索记忆' });
    const draft = page.getByRole('textbox', { name: '对话内容' });
    await draft.fill('还没写完');
    const header = await page.locator('.avatar-page-controls').evaluate((element) => {
      const left = element.getBoundingClientRect().left + element.clientLeft;
      return { left, right: left + element.clientWidth };
    });
    const aligned = async (item: Locator) => {
      await expect(item).toBeVisible();
      const box = (await item.boundingBox())!;
      const left = box.x - header.left;
      const right = box.x + box.width - header.right;
      expect
        .soft(Math.max(Math.abs(left), Math.abs(right)), item.toString())
        .toBeLessThanOrEqual(1);
    };

    await aligned(composer);
    await tab('记忆档案').click();
    await expect(search).toHaveCount(0);
    await aligned(page.locator('.avatar-library__scopes'));
    await aligned(page.locator('.avatar-library__dimension-card').first());
    for (const scope of ['我的认识', '我的变化']) {
      await button(page, scope).click();
      await expect(search).toHaveCount(0);
      await aligned(page.locator('.avatar-library__scopes'));
    }
    await tab('设置').click();
    const backup = button(page, '隐私与数据');
    const model = button(page, '配置模型');
    await aligned(backup);
    await aligned(model);
    await backup.click();
    await aligned(page.locator('#avatar-backup-options aside'));
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    await expect(backup).toBeFocused();
    await aligned(model);
    await button(page, '返回分身').click();
    await expect(button(page, '我的变化')).toHaveAttribute('aria-pressed', 'true');
    await expect(search).toHaveCount(0);
    await aligned(page.locator('.avatar-library__scopes'));
    await expect(tab('设置')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(tab('对话')).toBeFocused();
    await expect(tab('对话')).toHaveCSS('outline-offset', '-2px');
    await page.keyboard.press('Enter');
    await expect(draft).toHaveValue('还没写完');
    await aligned(composer);
  });
}

for (const width of [390, 1440]) {
  test(`首次连接模型直接打开设置，返回对话后定向输入首字不跳动 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/api/v1/avatar/model/status', (route) =>
      route.fulfill({ json: { configured: false } }),
    );
    await page.goto('/avatar');
    await enterPrivateSpace(page);
    const open = button(page, '分身模型设置');
    await expect(open).toBeVisible();
    const frames = await page.evaluateHandle(() => {
      const sample = { blank: 0, active: true };
      function checkFrame() {
        if (!sample.active) return;
        const surfaces = document.querySelectorAll(
          '.avatar-guide-page, .avatar-data-model-center, .avatar-model-dialog[open]',
        );
        if (![...surfaces].some((node) => node.getBoundingClientRect().height > 0)) sample.blank++;
        requestAnimationFrame(checkFrame);
      }
      requestAnimationFrame(checkFrame);
      return sample;
    });
    await open.click();
    await expect(page.getByRole('dialog', { name: '模型连接', exact: true })).toBeVisible();
    const blank = await frames.evaluate((sample) => {
      sample.active = false;
      return sample.blank;
    });
    await frames.dispose();
    expect(blank).toBe(0);
    await page.keyboard.press('Escape');
    await button(page, '返回分身').click();
    await expect(open).toBeVisible();
    await goTo(page, '未来');
    await button(page, '+ 新建定向').click();
    const title = page.getByRole('textbox', { name: '定向', exact: true });
    await expect(title).toBeFocused();
    const initial = await top(title);
    await title.fill('晨');
    const notice = page.getByRole('dialog').getByRole('status');
    await expect(page.getByText('本机草稿未加密')).toHaveCount(0);
    await expect(title).toHaveValue('晨');
    expect(Math.abs((await top(title)) - initial)).toBeLessThanOrEqual(1);
    await expect(notice).toHaveCount(0);
    await expect(title).toBeFocused();
    expect(Math.abs((await top(title)) - initial)).toBeLessThanOrEqual(1);
  });
}

test.describe('手机书写卡片', () => {
  test.use({ hasTouch: true, contextOptions: { reducedMotion: 'reduce' } });

  test('直接进入后横置手机，保留选区并能轻点保存', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/now');
    await enterPrivateSpace(page);
    const editor = page.getByLabel('此刻发生了什么？');
    const save = page.getByLabel('保存到过去');
    const text = '准备去湖边散步。';
    await editor.fill(text);
    await editor.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(2, 5));
    for (const [width, height] of [
      [568, 320],
      [844, 390],
      [932, 430],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(editor).toBeFocused();
      await expect(editor).toHaveValue(text);
      expect(
        await editor.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd]),
      ).toEqual([2, 5]);
      await expect(page.locator('html')).toHaveClass(/vector-force-mobile/);
      await expect
        .poll(async () => {
          const box = (await save.boundingBox())!;
          return (await top(page.locator('.mobile-main-nav'))) - box.y - box.height;
        })
        .toBeGreaterThanOrEqual(8);
    }
    await save.tap();
    await expect(page.locator('.past-record')).toContainText(text);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('.past-record')).toContainText(text);
  });

  test('窄窗口保留完整时间，选标签前后工具同排且书写区不跳动', async ({ page }) => {
    await page.setViewportSize({ width: 290, height: 526 });
    await page.clock.setFixedTime(new Date(2026, 11, 18, 12, 58));
    await page.goto('/now?preview=mobile');
    await enterPrivateSpace(page);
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
    await enterPrivateSpace(page);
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
    await enterPrivateSpace(page);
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
    await enterPrivateSpace(page);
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
  await enterPrivateSpace(page);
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

test('跨过手机和桌面分界线不丢新输入、素材、选区和正在写的内容', async ({ page }) => {
  const resize = (width: number) => page.setViewportSize({ width, height: 844 });
  await resize(800);
  await page.goto('/now');
  await enterPrivateSpace(page);
  const editor = page.getByLabel('此刻发生了什么？');
  const text = '清晨沿着湖边散步。';
  const data = await page.evaluate(
    () => document.createElement('canvas').toDataURL().split(',')[1],
  );
  await page.locator('input[accept="image/*"]').setInputFiles({
    name: 'lake.png',
    mimeType: 'image/png',
    buffer: Buffer.from(data, 'base64'),
  });
  await expect(page.locator('.now-material--image')).toHaveCount(1);
  await editor.fill(text);
  await editor.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(2, 5));
  await resize(700);
  await expect(page.locator('.mobile-main-nav')).toBeVisible();
  await expect(editor).toHaveValue(text);
  await expect(editor).toBeFocused();
  expect(
    await editor.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd]),
  ).toEqual([2, 5]);
  await expect(page.locator('.now-material--image')).toHaveCount(1);
  await page.getByLabel('保存到过去').click();
  await expect(page.locator('.past-record')).toContainText(text);
  await page.getByRole('tab', { name: '沉淀' }).click();
  await button(page, '写原则').click();
  const principle = page.locator('#archive-principle-text');
  await principle.fill('重要的决定，留到睡醒以后再做。');
  await resize(840);
  await expect(page.locator('.desktop-main-module-frame')).toBeVisible();
  await expect(principle).toHaveValue('重要的决定，留到睡醒以后再做。');
  const access = page.getByRole('checkbox', { name: '允许 AI 可见' });
  await access.check();
  await expect(page.getByText(/关联来源未授权/)).toHaveCount(0);
  await page.getByLabel('来源记录').selectOption({ index: 1 });
  await expect(access).toHaveAccessibleDescription('还需关联来源的授权。');
  await expect(page.getByText(/关联来源未授权/)).toHaveCount(0);
  await access.uncheck();
  await expect(access).toHaveAccessibleDescription('');
  await button(page, '保存').click();
  await expect(principle).toBeHidden();
  await goTo(page, '未来');
  await button(page, '+ 新建定向').click();
  const direction = page.getByRole('textbox', { name: '定向', exact: true });
  await direction.fill('坚持晨跑');
  await resize(767);
  await expect(page.locator('.mobile-shell')).toBeVisible();
  await expect(page.locator('.mobile-main-nav')).toBeHidden();
  await expect(direction).toHaveValue('坚持晨跑');
  await resize(768);
  await expect(page.locator('.desktop-main-module-frame')).toBeVisible();
  await expect(direction).toHaveValue('坚持晨跑');
  await button(page, '保存').click();
  await expect(button(page, '坚持晨跑')).toBeVisible();
});
