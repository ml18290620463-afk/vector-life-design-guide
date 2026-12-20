import { enterPrivateSpace } from './seedHelpers';
import { expect, test, type Locator } from '@playwright/test';

const tagPositions = (tags: Locator) =>
  tags.evaluateAll((buttons) =>
    buttons.map((button) => {
      const { x, y, width } = button.getBoundingClientRect();
      return [x, y, width];
    }),
  );

test('悬停只展开当前事件的注解，选中和移开都不挤动其他标签', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/now/tags?preview=web');
  await enterPrivateSpace(page);
  const events = page.getByRole('region', { name: '事件' });
  const tags = page.locator('.tag-select-options button');
  const learning = events.getByRole('button', { name: '学习探索' });
  const family = events.getByRole('button', { name: '家庭亲密' });
  const hint = events.getByRole('tooltip');
  await expect(learning).toBeVisible();
  // The unlock action can leave the pointer over a tag.
  await page.getByRole('heading', { name: '事件' }).hover();
  // Measure after the page entrance has settled. Keep drawer motion enabled.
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
  expect(
    await tags.evaluateAll((nodes) =>
      nodes.every(
        (el) => el.getBoundingClientRect().height >= 44 && el.getBoundingClientRect().width >= 44,
      ),
    ),
  ).toBe(true);
  const closed = (await learning.boundingBox())!;
  expect(
    await page.locator('.vector-app-shell').evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBe(0);
  await expect(hint).toHaveCount(0);
  await learning.hover();
  await expect(hint).toHaveText('学业 · 技能 · 求知');
  await expect(learning).toHaveAccessibleDescription('学业 · 技能 · 求知');
  await expect(learning).toHaveAttribute('aria-pressed', 'false');
  await hint.hover();
  await page.screenshot({ path: test.info().outputPath('drawer-web.png'), animations: 'disabled' });
  const expanded = (await learning.boundingBox())!;
  const note = (await hint.boundingBox())!;
  expect(expanded.height).toBeGreaterThan(closed.height);
  expect(note.y).toBeGreaterThan(expanded.y + closed.height / 2);
  expect(note.y + note.height).toBeLessThanOrEqual(expanded.y + expanded.height);
  expect(note.x).toBeGreaterThanOrEqual(expanded.x);
  expect(note.x + note.width).toBeLessThanOrEqual(expanded.x + expanded.width);
  expect(await tagPositions(tags)).toEqual(initial);
  await learning.click();
  await family.hover();
  await expect(hint).toHaveText('家人 · 伴侣 · 亲子');
  await expect(learning).toHaveAttribute('aria-pressed', 'true');
  await expect(family).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('heading', { name: '事件' }).hover();
  await expect(hint).toHaveCount(0);
  expect(await tagPositions(tags)).toEqual(initial);
});

test('键盘可以读注解，第一次 Escape 收起注解并保留焦点', async ({ page }) => {
  await page.goto('/now/tags?preview=web');
  await enterPrivateSpace(page);
  await page.getByRole('button', { name: '为事件添加自定义锚点' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('tooltip')).toHaveText('工作 · 求职 · 发展');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('tooltip')).toHaveText('学业 · 技能 · 求知');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  const learning = page.getByRole('button', { name: '学习探索' });
  await expect(learning).toBeFocused();
  await page.keyboard.press('Space');
  await expect(learning).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('心情与事件')).toContainText('学习探索');
});

test.describe('触屏选标签', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test('短屏最后一排也能轻点选中，收起说明不改变选择', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/now/tags?preview=mobile');
    await enterPrivateSpace(page);
    const leisure = page.getByRole('button', { name: '兴趣休闲' });
    const hint = page.getByRole('tooltip');
    await expect(leisure).toBeInViewport({ ratio: 1 });
    await leisure.tap();
    await expect(leisure).toHaveAttribute('aria-pressed', 'true');
    await expect(hint).toHaveText('爱好 · 娱乐 · 游玩');
    await expect(hint).toBeInViewport({ ratio: 1 });
    await page.screenshot({
      path: test.info().outputPath('drawer-mobile.png'),
      animations: 'disabled',
    });
    await page.getByRole('heading', { name: '事件' }).tap();
    await expect(hint).toHaveCount(0);
    await expect(leisure).toHaveAttribute('aria-pressed', 'true');
    await leisure.tap();
    await expect(leisure).toHaveAttribute('aria-pressed', 'false');
    await expect(hint).toHaveCount(0);
  });

  test('窄屏英文注解在当前标签内完整显示', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('vector_language', 'en'));
    await page.goto('/now/tags?preview=mobile');
    await enterPrivateSpace(page);
    const last = page.getByRole('button', { name: 'Leisure', exact: true });
    await last.tap();
    const note = last.getByRole('tooltip');
    await expect(note).toHaveText('Hobbies · Entertainment · Play');
    await expect(note).toBeInViewport({ ratio: 1 });
    await expect.poll(() => note.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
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
