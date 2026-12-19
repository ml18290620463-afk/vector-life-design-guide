import { enterPrivateSpace } from './seedHelpers';
import { expect, test } from '@playwright/test';

// An OS dark preference or a remembered selection from an old build must
// never change the palette. Exercise the real application and its CSS order.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('vector_theme', 'dark');
    localStorage.setItem('vector_theme_revision', 'cold-white-v1');
    localStorage.setItem('vector_language', 'zh');
  });
});

const modules = {
  past: '.mobile-past-page',
  now: '.now-card',
  future: '.future-page',
  avatar: '.avatar-page-controls',
} as const;

for (const mode of ['web', 'mobile']) {
  const desktop = mode === 'web';
  const viewport = desktop ? { width: 1440, height: 1000 } : { width: 390, height: 844 };
  test(`${mode} opens the silk cover and retains only the language switch`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/?preview=' + mode);
    const home = page.getByTestId('vector-home');
    await expect(home).toBeVisible();
    await expect(home.locator('video')).toBeHidden();
    await expect
      .poll(() =>
        home
          .locator('picture img')
          .evaluate((img: HTMLImageElement) => new URL(img.currentSrc).pathname),
      )
      .toBe('/assets/vector-home/silk-flow-' + (desktop ? 'wide' : 'mobile') + '.webp');
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      '/og-silk.png',
    );
    await home.getByTestId('cover-initialize').click();
    await enterPrivateSpace(page);
    await expect(page.locator('#now-record-text')).toBeVisible();
    await page.keyboard.press('Control+k');
    const palette = page.getByTestId('command-palette');
    await expect(palette).toBeVisible();
    await expect(palette).not.toContainText(/主题|深色|夜间|Theme|Dark/i);
    await palette.getByText(/切换语言/).click();
    await palette.getByText('English', { exact: true }).click();
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('vector_language')))
      .toBe('en');
  });

  for (const [module, selector] of Object.entries(modules)) {
    test(`${mode} ${module} retains the approved light layout`, async ({ page }, info) => {
      await page.setViewportSize(viewport);
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto('/' + module + '?preview=' + mode);
      await enterPrivateSpace(page);
      await expect(page.locator(desktop ? '.desktop-workspace' : '.mobile-shell')).toBeVisible();
      await expect(page.locator('h1').first()).toBeVisible();
      await expect(page.locator(selector)).toBeVisible();
      await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
      expect(
        await page.evaluate(() => ({
          page: getComputedStyle(document.documentElement).getPropertyValue('--ds-page').trim(),
          legacy: localStorage.getItem('vector_theme'),
          revision: localStorage.getItem('vector_theme_revision'),
          language: localStorage.getItem('vector_language'),
          overflow: document.documentElement.scrollWidth > innerWidth,
        })),
      ).toEqual({ page: '#fafbff', legacy: null, revision: null, language: 'zh', overflow: false });
      if (module === 'avatar') await expect(page.locator('.now-chat-input')).toBeVisible();
      if (module === 'now') {
        const editor = page.locator('#now-record-text');
        await editor.fill('一段尚未完成的想法，留在这里继续写下去。');
        await expect(editor).toHaveCSS('font-size', desktop ? '15px' : '14px');
        await expect(editor).toHaveCSS('font-weight', '400');
        await expect(editor).toHaveCSS('line-height', desktop ? '24.75px' : '23.1px');
        expect((await editor.boundingBox())!.height).toBeGreaterThanOrEqual(440);
        expect((await page.locator('.now-card').boundingBox())!.height).toBeGreaterThanOrEqual(680);
      }
      if (!desktop && (module === 'avatar' || module === 'now')) {
        const editor = page.locator(module === 'avatar' ? '.now-chat-input' : '.now-bottom-bar');
        const box = (await editor.boundingBox())!;
        const nav = (await page.locator('.mobile-main-nav').boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(nav.y + 1);
      }
      if (desktop) {
        for (const width of [1440, 2048]) {
          await page.setViewportSize({ width, height: width === 1440 ? 1000 : 900 });
          const stage = (await page.locator('.v-stage').boundingBox())!;
          const card = (await page.locator(selector).boundingBox())!;
          expect(card.width).toBeCloseTo(896, 0);
          expect(card.x + card.width / 2).toBeCloseTo(stage.x + stage.width / 2, 0);
          expect(card.x + card.width).toBeLessThanOrEqual(width);
        }
      } else {
        const card = (await page.locator(selector).boundingBox())!;
        expect(card.width).toBeCloseTo(viewport.width - 32, 0);
        expect(card.x).toBeCloseTo(16, 0);
      }
      await page.screenshot({ path: info.outputPath(`${mode}-${module}.png`) });
      expect(errors).toEqual([]);
    });
  }
}
