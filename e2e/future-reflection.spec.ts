import { enterPrivateSpace } from './seedHelpers';
import { expect, test } from '@playwright/test';

for (const width of [320, 390, 1440]) {
  for (const scenario of ['原文', '已修改', '并发修改', '原文已过期'] as const) {
    test(`进展沉淀 · ${scenario} · ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto('/');
      await page.getByTestId('cover-initialize').click();
      await enterPrivateSpace(page);
      await page
        .getByRole('navigation', { name: '主页面导航' })
        .getByRole('button', { name: /^未来/ })
        .click();
      const title = '沿河散步';
      const original = '今天走了十分钟。';
      const edited = '今天走了三十分钟。';
      const concurrent = '另一页已更正为十五分钟。';
      const noteId = await page.evaluate(
        async ([name, content]) => {
          const path = '/services/futureRepository.ts';
          const repo = (await import(path)) as typeof import('../services/futureRepository');
          return (await repo.createProgress(name, [], content)).notes[0].id;
        },
        [title, original],
      );
      const button = (name: string) => page.getByRole('button', { name, exact: true });
      await page.getByRole('tab', { name: '推进' }).click();
      await button(title).click();
      const draft = page.getByRole('textbox', { name: '更新进展' });
      await draft.fill('明天换一条路走');
      const change = scenario === '已修改' || scenario === '并发修改';
      const conflict = scenario === '并发修改' || scenario === '原文已过期';
      await button('管理推进').click();
      await expect(button('提炼原则')).toHaveCount(0);
      await page.keyboard.press('Escape');
      const entry = page.getByRole('listitem').filter({ has: button('进展操作') });
      await button('进展操作').click();
      const tools = entry.getByRole('group', { name: '进展操作' });
      await expect(tools).toHaveAccessibleDescription(original);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const target = change ? page.getByRole('dialog', { name: '修改进展' }) : entry;
      const text = target.getByRole('textbox');
      if (change) {
        await button('修改进展').click();
        await expect(text).toBeEditable();
        await expect(target.getByRole('button', { name: /提炼原则/ })).toHaveCount(0);
        await text.fill(edited);
      }
      if (conflict)
        await page.evaluate(async (content) => {
          const path = '/services/futureRepository.ts';
          const repo = (await import(path)) as typeof import('../services/futureRepository');
          const item = (await repo.readFutureSnapshot()).state.progress![0];
          await repo.updateProgress(item, { kind: 'edit', id: item.notes[0].id, text: content });
        }, concurrent);
      const reflect = target.getByRole('button', {
        name: change ? '保存' : '提炼原则',
        exact: true,
      });
      if (conflict && !change) await expect(reflect).toBeDisabled();
      else await reflect.click();
      if (conflict) {
        const error = target.getByRole('alert');
        await expect(error).toHaveText('推进已变更，请重新打开');
        await expect(error).toBeInViewport({ ratio: 1 });
        await expect(page).toHaveURL(/\/future/);
        if (change) {
          await expect(text).toHaveValue(edited);
          await button('放弃修改').click();
          await button('取消').click();
          await expect(text).toHaveValue(edited);
        } else {
          await expect(tools).toHaveAccessibleDescription(original);
          await expect(button('修改进展')).toBeDisabled();
          await page.keyboard.press('Escape');
          await expect(button('进展操作')).toBeFocused();
          await button('进展操作').click();
          await expect(tools).toHaveAccessibleDescription(concurrent);
          await expect(reflect).toBeEnabled();
        }
      } else {
        if (change) {
          await button('进展操作').click();
          await button('提炼原则').click();
        }
        await expect(page.locator('.principle-source-preview')).toContainText(
          change ? edited : original,
        );
        await page
          .getByRole('dialog', { name: '书写原则' })
          .getByRole('button', { name: '返回' })
          .click();
        await expect(draft).toHaveValue('明天换一条路走');
        await expect(button('进展操作')).toBeFocused({ timeout: 2000 });
        await expect(button('进展操作')).toBeInViewport();
      }
      const notes = await page.evaluate(async () => {
        const path = '/services/futureRepository.ts';
        const repo = (await import(path)) as typeof import('../services/futureRepository');
        return (await repo.readFutureSnapshot()).state.progress!.flatMap((item) => item.notes);
      });
      expect(notes).toHaveLength(1);
      expect(notes[0]).toMatchObject({
        id: noteId,
        content: conflict ? concurrent : change ? edited : original,
      });
    });
  }
}

for (const width of [320, 390, 1440]) {
  test(`切换进展操作和调整关联时保留草稿与其他条目 · ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
    await page.goto('/future?preview=' + (width < 860 ? 'mobile' : 'web'));
    await enterPrivateSpace(page);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const work = '准备半马';
    const first = '跑了两公里';
    const latest = '今天遇到困难';
    await page.getByRole('tab', { name: '推进' }).waitFor();
    const original = await page.evaluate(
      async ([title, text, update]) => {
        const path = '/services/futureRepository.ts';
        const repo = (await import(path)) as typeof import('../services/futureRepository');
        const a = await repo.saveDirection({ title: '坚持锻炼', aiVisibility: 'allowed' });
        const b = await repo.saveDirection({ title: '规律生活', aiVisibility: 'private' });
        const item = await repo.createProgress(title, [a.id], text);
        const progress = await repo.updateProgress(item, { kind: 'append', text: update });
        return { a, b, progress };
      },
      [work, first, latest],
    );
    await page.getByRole('tab', { name: '推进' }).click();
    await button(work).click();
    const draft = page.getByRole('textbox', { name: '更新进展' });
    await draft.fill('下次尝试五公里');
    const action = (description: string) =>
      page
        .getByRole('listitem')
        .filter({ hasText: description })
        .getByRole('button', { name: '进展操作' });
    const tools = page.getByRole('group', { name: '进展操作' });
    // The first note has a separate 3px entrance animation. It may still be
    // pending when Playwright sees two stable frames on the action button.
    const waitForDetail = () =>
      page.locator('.future-action-detail').evaluate(async (detail) => {
        await Promise.allSettled(
          detail
            .getAnimations({ subtree: true })
            .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
            .map((animation) => animation.finished),
        );
      });
    await waitForDetail();
    const before = await action(latest).boundingBox();
    await action(latest).click();
    await expect(action(latest)).toHaveAttribute('aria-expanded', 'true');
    await expect(tools).toHaveAccessibleDescription(latest);
    await waitForDetail();
    expect(await action(latest).boundingBox()).toEqual(before);
    await action(first).click();
    await expect(action(latest)).toHaveAttribute('aria-expanded', 'false');
    await expect(tools).toHaveAccessibleDescription(first);
    await page.keyboard.press('Tab');
    await expect(button('修改进展')).toBeFocused();
    await page.keyboard.press('Enter');
    const editor = page.getByRole('dialog', { name: '修改进展' });
    await expect(editor.getByRole('textbox')).toHaveValue(first);
    await page.keyboard.press('Escape');
    await expect(action(first)).toBeFocused();
    await expect(tools).toHaveCount(0);
    await action(latest).click();
    await draft.click();
    await expect(tools).toHaveCount(0);
    await button('管理推进').click();
    await expect(button('结束推进')).toBeDisabled();
    await page.getByText(first, { exact: true }).click();
    await expect(button('管理推进')).toHaveAttribute('aria-expanded', 'false');
    await button('关联定向').click();
    const links = page.getByRole('dialog', { name: '关联定向' });
    await expect(links.getByRole('button', { name: '保存' })).toBeDisabled();
    await links.getByLabel('坚持锻炼').uncheck();
    await links.getByLabel('规律生活').check();
    await links.getByRole('button', { name: '保存' }).click();
    await expect(button('关联定向')).toBeFocused();
    await expect(button('坚持锻炼')).toHaveCount(0);
    await expect(button('规律生活')).toBeVisible();
    await expect(draft).toHaveValue('下次尝试五公里');
    const state = await page.evaluate(async () => {
      const path = '/services/futureRepository.ts';
      const repo = (await import(path)) as typeof import('../services/futureRepository');
      return (await repo.readFutureSnapshot()).state;
    });
    expect(state.directions).toEqual(expect.arrayContaining([original.a, original.b]));
    expect(state.progress).toEqual([
      { ...original.progress, directionIds: [original.b.id], updatedAt: expect.any(Number) },
    ]);
  });
}
