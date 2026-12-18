import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  for (const scenario of ['原文', '已修改', '并发修改', '原文已过期'] as const) {
    test(`进展沉淀 · ${scenario} · ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto('/');
      await page.getByTestId('cover-initialize').click();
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
      const change = scenario === '已修改' || scenario === '并发修改';
      const conflict = scenario === '并发修改' || scenario === '原文已过期';
      await button('管理推进').click();
      await expect(button('沉淀至过去')).toHaveCount(0);
      await button('取消').click();
      await button('进展操作').click();
      const dialog = page.getByRole('dialog', { name: change ? '修改进展' : '进展操作' });
      const text = dialog.getByRole('textbox');
      if (change) {
        await button('修改进展').click();
        await expect(text).toBeEditable();
        await expect(dialog.getByRole('button', { name: /沉淀至过去/ })).toHaveCount(0);
        await text.fill(edited);
      }
      if (conflict)
        await page.evaluate(async (content) => {
          const path = '/services/futureRepository.ts';
          const repo = (await import(path)) as typeof import('../services/futureRepository');
          const item = (await repo.readFutureSnapshot()).state.progress![0];
          await repo.updateProgress(item, { kind: 'edit', id: item.notes[0].id, text: content });
        }, concurrent);
      const reflect = dialog.getByRole('button', {
        name: change ? '保存并沉淀至过去' : '沉淀至过去',
        exact: true,
      });
      if (conflict && !change) await expect(reflect).toBeDisabled();
      else await reflect.click();
      if (conflict) {
        const error = dialog.getByRole('alert');
        await expect(error).toHaveText('推进已变更，请重新打开');
        await expect(error).toBeInViewport({ ratio: 1 });
        await expect(page).toHaveURL(/\/future/);
        if (change) {
          await expect(text).toHaveValue(edited);
          await button('放弃修改').click();
          await button('取消').click();
          await expect(text).toHaveValue(edited);
        } else {
          await expect(dialog).toContainText(original);
          await button('取消').click();
          await button('进展操作').click();
          await expect(dialog).toContainText(concurrent);
          await expect(reflect).toBeEnabled();
        }
      } else {
        await expect(page.getByLabel('行动沉淀提示')).toContainText(change ? edited : original);
        await expect(page.getByLabel('行动沉淀提示')).toContainText('本次推进');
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
