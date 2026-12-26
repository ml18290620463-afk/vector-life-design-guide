import { test, expect } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';

for (const width of [320, 375, 390, 430, 1280]) {
  test('分身单栏阅读与原文追问 ' + width, async ({ page }, testInfo) => {
    test.setTimeout(75000);
    await page.setViewportSize({ width, height: width === 320 ? 568 : 820 });
    await seedOnboardedApp(page);
    let sends = 0;
    await page.route('**/api/v1/avatar/chat', (route) => {
      sends++;
      return route.abort();
    });
    await page.evaluate(async () => {
      const vault = '/services/vaultTransaction.ts',
        keys = '/services/diaryStorage.ts';
      const { rawVaultTransaction } = await import(/* @vite-ignore */ vault);
      const { DiaryStorageKeys: K } = await import(/* @vite-ignore */ keys);
      const entries = [
        '我从来没拒绝过别人的请求',
        '今天同事当面找我帮忙，我说“这周我没法接”。',
        '我从来没有独立完成过任务。',
        '我独立完成了这份报告，这话并不属实。',
        '我独立完成了这份报告才怪，明明是小李做的。',
        '我换了工作服。',
        '我搬到了会议室的角落。',
        ...Array.from({ length: 24 }, (_, i) => '我搬到了新住处' + i),
      ].map((content, i) => ({
        id: 'sample-v41-' + i,
        content,
        title: '记录' + i,
        createdAt: Date.now() - 86400000 * (i + 1),
        aiVisibility: 'allowed',
        tags: [],
        isLocked: false,
      }));
      await rawVaultTransaction([K.entries], (v: Record<string, unknown>) => {
        v[K.entries] = entries;
      });
    });
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /^分身/ })
      .click();
    const view = page.getByTestId('avatar-assist-page');
    const tabs = view.getByRole('tab');
    await expect(tabs).toHaveText(['对话', '认识自己', '自我洞察', '我的变化']);
    const input = view.getByRole('textbox', { name: '对话内容' });
    await input.fill('未发出的普通问题');
    const library = view.locator('.avatar-library');
    await tabs.nth(2).click();
    await expect(library).toContainText('你也有过明确拒绝请求的时候');
    await expect(library.locator('.avatar-reading')).toHaveCount(1);
    await expect(library).not.toContainText('独立完成');
    await page.evaluate(async () => {
      await Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getComputedTiming().iterations === 1)
          .map((a) => a.finished.catch(() => {})),
      );
    });
    await page.screenshot({ path: testInfo.outputPath('readings.png') });
    expect(
      await tabs.evaluateAll((nodes) =>
        nodes.every(
          (e) =>
            e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth,
        ),
      ),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await library.getByRole('button').first().press('Enter');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('');
    await expect(input).toHaveAttribute('placeholder', '问问这条判断的依据');
    await expect(view).not.toContainText('我最近记录了什么');
    await expect(view.locator('.avatar-reading-context')).toContainText('明确拒绝请求');
    await expect(page.locator('.mobile-main-nav, .desktop-nav-region')).toBeHidden();
    await expect(view.locator('.now-chat-bubble')).toHaveCount(0);
    expect(sends).toBe(0);
    await expect(view.getByRole('region', { name: '对话记录' })).not.toContainText('这周我没法接');
    const preview = view.getByRole('region', { name: '判断依据' });
    const show = view.getByRole('button', { name: '查看依据' });
    await show.click();
    await expect(preview).toContainText('我从来没拒绝过别人的请求');
    await expect(preview).toContainText('这周我没法接');
    await expect(preview.locator('time')).toHaveCount(2);
    await expect(view.locator('.now-chat-list')).toBeHidden();
    await expect(view.locator('.now-chat-bubble')).toHaveCount(0);
    expect(sends).toBe(0);
    await page.screenshot({ path: testInfo.outputPath('evidence.png') });
    expect(await preview.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    const excerpt = preview.getByRole('button').filter({ hasText: '这周我没法接' });
    await excerpt.click();
    const reader = page.getByRole('dialog', { name: '原记录' });
    await expect(reader).toContainText('这周我没法接');
    await reader.getByRole('button', { name: '返回' }).click();
    await expect(preview).toBeVisible();
    await expect(excerpt).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(show).toBeFocused();
    await expect(preview).toHaveCount(0);
    await tabs.first().click();
    await expect(show).toBeVisible();
    await input.fill('这条判断的草稿');
    await input.press('Escape');
    await expect(library.locator('.avatar-reading')).toBeFocused();
    await expect(page.locator('.mobile-main-nav, .desktop-nav-region')).toBeVisible();
    await tabs.first().click();
    await expect(input).toHaveValue('未发出的普通问题');
    await tabs.nth(2).click();
    await library.locator('.avatar-reading').click();
    await expect(input).toHaveValue('这条判断的草稿');
    await show.click();
    await expect(preview).toBeVisible();
    await expect(input).toHaveValue('这条判断的草稿');
    const composer = view.locator('.now-chat-input');
    await expect(view.getByRole('button', { name: '发送', exact: true })).toBeInViewport();
    expect(await composer.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('draft.png') });
    await view.getByRole('button', { name: '收起依据' }).click();
    await expect(input).toHaveValue('这条判断的草稿');
    await input.fill('');
    await show.click();
    await input.fill('为什么？');
    await expect(preview).toBeVisible();
    await input.press('Enter');
    await expect(preview).toHaveCount(0);
    await expect(input).toHaveValue('');
    await expect(view.getByRole('region', { name: '对话记录' })).toContainText('这周我没法接');
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const module = '/services/avatarOntologyStore.ts';
          const { readAvatarOntology } = await import(/* @vite-ignore */ module);
          const graph = await readAvatarOntology();
          return graph.sessions?.[0]?.messages?.at(-1)?.content ?? '';
        }),
      )
      .toContain('这周我没法接');
    await expect(view.getByRole('alert')).toHaveCount(0);
    await view.getByRole('button', { name: '返回原文' }).click();
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(library.locator('.avatar-reading')).toBeFocused();
    await page.keyboard.press('Enter');
    await view.getByRole('button', { name: '不认同', exact: true }).click();
    await expect(library.locator('.avatar-reading')).toHaveCount(0);
    await expect(library).toContainText('已隐藏这条洞察');
    await library.getByRole('button', { name: '撤销不认同' }).click();
    await expect(library.locator('.avatar-reading')).toHaveCount(1);
    await tabs.nth(3).click();
    await expect(library.locator('.avatar-reading')).toHaveCount(24);
    await expect(library).not.toContainText('工作服');
    await expect(library).not.toContainText('会议室');
    await library.evaluate((e) => (e.scrollTop = 360));
    await expect.poll(() => library.evaluate((e) => e.scrollTop)).toBe(360);
    await library.locator('.avatar-reading').nth(7).click();
    await input.fill('第八条');
    await view.getByRole('button', { name: '返回原文' }).click();
    await library.locator('.avatar-reading').nth(6).click();
    await expect(input).toHaveValue('');
    await view.getByRole('button', { name: '返回原文' }).click();
    await library.locator('.avatar-reading').nth(7).click();
    await expect(input).toHaveValue('第八条');
    await view.getByRole('button', { name: '返回原文' }).click();
    await expect.poll(() => library.evaluate((e) => e.scrollTop)).toBe(360);
    await expect(library.locator('.avatar-reading').nth(7)).toBeFocused();
    expect(sends).toBe(0);
    if (width === 1280) {
      await tabs.nth(2).click();
      await library.locator('.avatar-reading').click();
      await show.click();
      await expect(preview).toContainText('这周我没法接');
      await page.evaluate(async () => {
        const vault = '/services/vaultTransaction.ts',
          keys = '/services/diaryStorage.ts';
        const { rawVaultTransaction } = await import(/* @vite-ignore */ vault);
        const { DiaryStorageKeys: K } = await import(/* @vite-ignore */ keys);
        await rawVaultTransaction([K.entries], (v: Record<string, { aiVisibility: string }[]>) => {
          v[K.entries][1].aiVisibility = 'private';
        });
        window.dispatchEvent(new Event('focus'));
      });
      await expect(view.getByRole('region', { name: '对话记录' })).toContainText('回复已隐藏');
      await expect(preview).toHaveCount(0);
      await expect(view).not.toContainText('这周我没法接');
      await tabs.nth(2).click();
      await expect(library).toContainText('暂时没有足够的依据形成洞察');
    }
  });
}
