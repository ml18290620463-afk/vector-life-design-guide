import { enterPrivateSpace } from './seedHelpers';
import { expect, test } from '@playwright/test';

test('serves the app shell and health endpoint', async ({ page, request }) => {
  const health = await request.get('/api/health');
  await expect(health).toBeOK();
  expect(health.headers()['x-content-type-options']).toBe('nosniff');

  await page.goto('/');
  await expect(page).toHaveTitle(/VECTOR/);
});

test('renders the cover experience', async ({ page }) => {
  await page.goto('/');

  const title = page.getByRole('heading', { name: 'VECTOR' });
  await expect(title).toBeVisible();
  const caption = page.getByTestId('vector-home').getByRole('paragraph');
  await expect(caption).toBeVisible();
  await expect(caption).toHaveText(/^(记录 ‖ 过去·此刻 ⇌ 未来|Record ‖ Past · Present ⇌ Future)$/);
  const enter = page.getByTestId('cover-initialize');
  await expect(enter).toBeVisible();
  await expect(page.getByRole('button', { name: /^(进入|Enter)$/i })).toBeVisible();

  const titleBox = await title.boundingBox();
  const captionBox = await caption.boundingBox();
  const enterBox = await enter.boundingBox();
  if (!titleBox || !captionBox || !enterBox) throw new Error('Cover layout is incomplete');
  expect(captionBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height);
  expect(captionBox.y + captionBox.height).toBeLessThanOrEqual(enterBox.y);
});

test('mobile cover keeps the caption under VECTOR and secondary controls at the bottom', async ({
  page,
}) => {
  const viewport = { width: 390, height: 844 };
  await page.setViewportSize(viewport);
  await page.goto('/');
  const home = page.getByTestId('vector-home');
  await home.getByRole('button', { name: '中文' }).click();
  const caption = home.getByRole('paragraph');
  await expect(caption).toHaveText(['记录 ‖ 过去·此刻 ⇌ 未来']);
  const [title, line, enter, language, demo] = await Promise.all(
    [
      home.getByRole('heading', { name: 'VECTOR' }),
      caption,
      home.getByTestId('cover-initialize'),
      home.getByRole('group', { name: '语言切换' }),
      home.getByRole('button', { name: '体验演示数据' }),
    ].map(async (item) => {
      await expect(item).toBeInViewport({ ratio: 1 });
      return (await item.boundingBox())!;
    }),
  );
  expect(Math.abs(line.x - title.x)).toBeLessThan(2);
  expect(Math.abs(enter.x - title.x)).toBeLessThan(2);
  expect(line.y).toBeGreaterThanOrEqual(title.y + title.height);
  expect(enter.y).toBeGreaterThanOrEqual(line.y + line.height);
  expect(enter.y + enter.height).toBeLessThan(viewport.height / 2);
  expect(Math.min(language.y, demo.y)).toBeGreaterThan(viewport.height * 0.8);
  expect(language.x + language.width).toBeLessThan(viewport.width / 2);
  expect(demo.x).toBeGreaterThan(viewport.width / 2);
});

test('mobile cover respects reduced motion and releases a cancelled touch', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const home = page.getByTestId('vector-home');
  const enter = home.getByTestId('cover-initialize');
  await expect(home.locator('video')).toBeHidden();
  await expect(home.locator('video')).not.toHaveAttribute('src', /.+/);
  await expect
    .poll(() =>
      home
        .locator('picture img')
        .evaluate((img: HTMLImageElement) => img.naturalHeight > img.naturalWidth),
    )
    .toBe(true);
  await enter.dispatchEvent('touchstart');
  await expect(enter).toHaveAttribute('data-pressed', 'true');
  await expect(enter).toHaveCSS('transform', 'none');
  await expect(enter.locator('svg')).toHaveCSS('transform', 'none');
  await enter.dispatchEvent('touchcancel');
  await expect(enter).not.toHaveAttribute('data-pressed', 'true');
  await expect(enter).toBeVisible();
});

for (const width of [390, 1440]) {
  test(`first entry is protected before writing (${width})`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.getByTestId('cover-initialize').click();
    await enterPrivateSpace(page);
    const start = Date.now();
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /^现在/ })
      .click();
    await page.getByLabel('此刻发生了什么？').fill('首次私密草稿');
    expect(Date.now() - start).toBeLessThan(10_000);
    await expect(page.getByTestId('onboarding-password')).toHaveCount(0);
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('首次私密草稿');
    await page.screenshot({ path: testInfo.outputPath('onboarding-editor.png') });
    await page.getByLabel('保存到过去').click();
    // Normal saves keep the default private visibility.
    await expect(page.getByTestId('onboarding-password')).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: '是否允许 AI 可见？' })).toHaveCount(0);
    await expect(page.getByTestId('past-page')).toBeVisible();
    await expect(page.getByText('首次私密草稿', { exact: false }).first()).toBeVisible();
    await page.reload();
    await enterPrivateSpace(page);
    await expect(page.getByTestId('past-page')).toBeVisible();
    await expect(page.getByText('首次私密草稿', { exact: false }).first()).toBeVisible();
  });
}
