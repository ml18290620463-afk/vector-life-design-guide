import { expect, test, type Page } from '@playwright/test';

async function checkMotion(page: Page) {
  const video = page.locator('.vector-silk-video video');
  await expect(video).toBeVisible();
  await expect(video).toHaveCSS('opacity', '1');
  const time = () => video.evaluate((v: HTMLVideoElement) => v.currentTime);
  const start = await time();
  await expect.poll(time).toBeGreaterThan(start + 0.1);
}

for (const width of [390, 1440]) {
  test(`silk moves at width ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await checkMotion(page);
    await expect(page.locator('.vector-silk-control')).toHaveCount(0);
    await expect(page.locator('.vector-silk-video video')).toHaveAttribute(
      'src',
      width === 390 ? /mobile\./ : /wide\./,
    );
  });
}

test('reduced motion waits for a choice and allows pausing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const button = page.locator('.vector-silk-control');
  await expect(button).toBeVisible();
  const video = page.locator('.vector-silk-video video');
  await expect(video).toBeHidden();
  await button.click();
  await checkMotion(page);
  await button.click();
  await expect(video).toHaveJSProperty('paused', true);
});

test('blocked autoplay can be started manually', async ({ page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (navigator.userActivation.isActive) return play.call(this);
      return Promise.reject(new DOMException('blocked', 'NotAllowedError'));
    };
  });
  await page.goto('/');
  await page.locator('.vector-silk-control').click();
  await checkMotion(page);
});

test('unavailable WebM falls back to the original MP4', async ({ page }) => {
  await page.route('**/*.webm', (route) => route.abort());
  await page.goto('/');
  await checkMotion(page);
  await expect(page.locator('.vector-silk-video video')).toHaveAttribute('src', /\.mp4$/);
});
