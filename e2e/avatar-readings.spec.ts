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
    const library = view.locator('.avatar-library');
    await tabs.nth(2).click();
    await expect(library).toContainText('你也有过明确拒绝请求的时候');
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
    const input = view.getByRole('textbox', { name: '对话内容' });
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('');
    await expect(view.getByRole('region', { name: '对话记录' })).not.toContainText('这周我没法接');
    await input.fill('为什么？');
    await input.press('Enter');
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
    await tabs.nth(3).click();
    await expect(library.locator('.avatar-reading')).toHaveCount(24);
    await library.evaluate((e) => (e.scrollTop = 360));
    await expect.poll(() => library.evaluate((e) => e.scrollTop)).toBe(360);
    await library.locator('.avatar-reading').nth(7).click();
    await view.getByRole('button', { name: '返回原文' }).click();
    await expect.poll(() => library.evaluate((e) => e.scrollTop)).toBe(360);
    expect(sends).toBe(0);
    if (width === 1280) {
      await tabs.first().click();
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
      await expect(view).not.toContainText('这周我没法接');
      await tabs.nth(2).click();
      await expect(library).toContainText('暂时没有新的发现');
    }
  });
}
