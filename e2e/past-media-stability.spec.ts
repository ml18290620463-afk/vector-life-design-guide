import { enterPrivateSpace } from './seedHelpers';
import { test, expect } from '@playwright/test';
import { recordVideo } from './mediaHelpers';

for (const width of [390, 1440]) {
  test(`过去页按素材比例预留空间，加载后不撑宽正文 ${width}`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.getByTestId('cover-initialize').click();
    await enterPrivateSpace(page);
    const nav = page.getByRole('navigation', { name: '主页面导航' });
    await nav.getByRole('button', { name: /^现在/ }).click();
    await page.getByLabel('此刻发生了什么？').fill('验证素材的原始比例。'.repeat(22));
    await page.locator('input[accept="image/*"]').setInputFiles('public/icon-192.png');
    await expect(page.locator('.now-material img')).toBeVisible();
    await page.getByLabel('保存到过去').click();
    await expect(page.getByTestId('past-page')).toBeVisible();
    await nav.getByRole('button', { name: /^现在/ }).click();
    await page.getByLabel('此刻发生了什么？').fill('视频预留画幅。'.repeat(26));
    await page.locator('input[accept="video/*"]').setInputFiles(await recordVideo(page));
    await expect(page.locator('.now-material video')).toBeVisible();
    await page.evaluate(() => {
      const observer = new MutationObserver(() => {
        for (const el of document.querySelectorAll<HTMLElement>(
          '.past-record .mobile-past-image, .past-record .past-video-player',
        )) {
          if (el.dataset.before) continue;
          const { width, height } = el.getBoundingClientRect();
          el.dataset.before = JSON.stringify([
            width,
            height,
            el.closest('.past-record')!.getBoundingClientRect().height,
          ]);
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });
    await page.getByLabel('保存到过去').click();
    await expect(page.getByTestId('past-page')).toBeVisible();
    const previews = page.locator('.past-record .mobile-past-timeline__content p');
    await expect(previews).toHaveCount(2);
    for (const preview of await previews.all()) {
      await expect(preview).toHaveCSS('-webkit-line-clamp', '2');
      const lines = await preview.evaluate(
        (p) => p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight),
      );
      expect(lines).toBeCloseTo(2, 1);
    }
    const image = page.locator('.past-record .mobile-past-image img');
    const video = page.locator('.past-record .past-video-player video');
    await image.scrollIntoViewIfNeeded();
    await expect
      .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);
    await video.scrollIntoViewIfNeeded();
    await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.videoWidth)).toBe(480);
    for (const [selector, ratio] of [
      ['.mobile-past-image', 1],
      ['.past-video-player', 480 / 270],
    ] as const) {
      const result = await page.locator('.past-record ' + selector).evaluate((el: HTMLElement) => {
        const { width, height } = el.getBoundingClientRect();
        const recordHeight = el.closest('.past-record')!.getBoundingClientRect().height;
        return { before: JSON.parse(el.dataset.before!), after: [width, height, recordHeight] };
      });
      expect(result.before[0]).toBeGreaterThan(0);
      expect(result.before[0] / result.before[1]).toBeCloseTo(ratio, 2);
      expect(result.after).toEqual(result.before);
    }
    expect(
      await page
        .locator('.mobile-past-page__body')
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);
  });
}
