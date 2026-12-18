import { enterPrivateSpace } from './seedHelpers';
import { expect, test, type Locator } from '@playwright/test';

const tagPositions = (tags: Locator) =>
  tags.evaluateAll((buttons) =>
    buttons.map((button) => {
      const { x, y, width, height } = button.getBoundingClientRect();
      return [x, y, width, height];
    }),
  );

test('悬停和选择都不弹注解，标签位置和尺寸保持稳定', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/now/tags?preview=web');
  await enterPrivateSpace(page);
  const events = page.getByRole('region', { name: '事件' });
  const tags = page.locator('.tag-select-options button');
  const learning = events.getByRole('button', { name: '学习探索' });
  const family = events.getByRole('button', { name: '家庭亲密' });
  const hint = events.getByRole('tooltip', { includeHidden: true });
  await expect(learning).toBeVisible();
  // Measure after the page entrance has settled.
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(
      document
        .getAnimations()
        .filter((motion) => motion.effect?.getComputedTiming().iterations !== Infinity)
        .map((motion) => motion.finished),
    );
  });
  const initial = await tagPositions(tags);
  expect(initial.every(([, , width, height]) => width >= 44 && height >= 44)).toBe(true);
  expect(
    await page.locator('.vector-app-shell').evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBe(0);
  await expect(hint).toHaveCount(0);
  await learning.hover();
  await expect(hint).toHaveCount(0);
  await expect(learning).toHaveAccessibleDescription('');
  await expect(learning).toHaveAttribute('aria-pressed', 'false');
  expect(await tagPositions(tags)).toEqual(initial);
  await learning.click();
  await family.hover();
  await expect(hint).toHaveCount(0);
  await expect(learning).toHaveAttribute('aria-pressed', 'true');
  await expect(family).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('heading', { name: '事件' }).hover();
  await expect(hint).toHaveCount(0);
  expect(await tagPositions(tags)).toEqual(initial);
});

test('键盘选中标签后按一次 Escape 返回并保留选择', async ({ page }) => {
  await page.goto('/now/tags?preview=web');
  await enterPrivateSpace(page);
  await page.getByRole('button', { name: '为事件添加自定义锚点' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: '工作事业' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('tooltip', { includeHidden: true })).toHaveCount(0);
  const learning = page.getByRole('button', { name: '学习探索' });
  await expect(learning).toBeFocused();
  await page.keyboard.press('Space');
  await expect(learning).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('心情与事件')).toContainText('学习探索');
});

test.describe('触屏选标签', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test('短屏最后一排能轻点选中与取消，触摸其他区域不改变选择', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/now/tags?preview=mobile');
    await enterPrivateSpace(page);
    const leisure = page.getByRole('button', { name: '兴趣休闲' });
    const hint = page.getByRole('tooltip');
    await expect(leisure).toBeInViewport({ ratio: 1 });
    await leisure.tap();
    await expect(leisure).toHaveAttribute('aria-pressed', 'true');
    await expect(hint).toHaveCount(0);
    await expect(leisure).toBeInViewport({ ratio: 1 });
    await page.getByRole('heading', { name: '事件' }).tap();
    await expect(hint).toHaveCount(0);
    await expect(leisure).toHaveAttribute('aria-pressed', 'true');
    await leisure.tap();
    await expect(leisure).toHaveAttribute('aria-pressed', 'false');
    await expect(hint).toHaveCount(0);
  });

  test('窄屏英文标签可读、可点，选中后不溢出', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('vector_language', 'en'));
    await page.goto('/now/tags?preview=mobile');
    await enterPrivateSpace(page);
    const last = page.getByRole('button', { name: 'Leisure', exact: true });
    await last.tap();
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await expect(last).toBeInViewport({ ratio: 1 });
    const tags = page.locator('.tag-select-options button');
    expect(
      await tags.evaluateAll((buttons) =>
        buttons.every(
          (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
        ),
      ),
    ).toBe(true);
    await expect(last).toHaveAttribute('aria-pressed', 'true');
  });
});
