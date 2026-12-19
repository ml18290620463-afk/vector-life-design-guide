import { test, expect } from '@playwright/test';
import { enterPrivateSpace } from './seedHelpers';

for (const width of [390, 1440]) {
  test(`unlock reveals Now in one frame at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/now');
    await enterPrivateSpace(page);
    const editor = page.locator('#now-record-text');
    await expect(editor).toBeVisible();
    await page.reload();
    await page.getByTestId('space-pass').fill('VectorVisual123!');
    await page.evaluate(() => {
      const visible = (selector: string) =>
        document
          .querySelector(selector)
          ?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
      const sample = () => {
        if (visible('#now-record-text')) return;
        if (
          !visible('#master-password-input') ||
          visible('nav') ||
          visible('.vector-space-opening') ||
          visible('.module-loading')
        ) {
          document.documentElement.dataset.intermediateFrame = 'true';
          return;
        }
        requestAnimationFrame(sample);
      };
      sample();
    });
    await page.getByTestId('space-submit').click();
    await expect(editor).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute('data-intermediate-frame', 'true');
  });
}

test('sidebar follows the pointer, remembers width and resets without disturbing the draft', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 844 });
  await page.goto('/now');
  await enterPrivateSpace(page);
  const editor = page.locator('#now-record-text');
  await editor.fill('draft');
  const sidebar = page.locator('.v-sidebar');
  const splitter = page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('separator', { name: '调整侧栏宽度' });
  await expect(splitter).toHaveAccessibleDescription(/左右方向键/);
  await expect(splitter).toHaveAttribute('aria-controls', (await sidebar.getAttribute('id'))!);
  const stage = page.locator('.v-stage');
  const start = (await stage.boundingBox())!.x;
  const drag = async (dx: number) => {
    const box = (await splitter.boundingBox())!;
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y, { steps: 6 });
    await page.mouse.up();
  };
  await drag(60);
  await expect(sidebar).toHaveCSS('width', '284px');
  await expect.poll(async () => (await stage.boundingBox())!.x).toBe(start + 60);
  await expect(editor).toHaveValue('draft');
  await page.reload();
  await enterPrivateSpace(page);
  await expect(sidebar).toHaveCSS('width', '284px');
  await page.setViewportSize({ width: 768, height: 844 });
  await expect(sidebar).toHaveCSS('width', '204px');
  const navigation = page.getByRole('navigation', { name: '主页面导航' });
  await expect(navigation).toBeVisible();
  expect(await navigation.boundingBox()).toEqual(await sidebar.boundingBox());
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(splitter).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 844 });
  await expect(sidebar).toHaveCSS('width', '284px');
  await splitter.press('ArrowLeft');
  await expect(sidebar).toHaveCSS('width', '276px');
  await expect(splitter).toHaveAttribute('aria-valuetext', '276 像素');
  await splitter.press('Home');
  await expect(sidebar).toHaveCSS('width', '156px');
  await splitter.press('End');
  await expect(sidebar).toHaveCSS('width', '340px');
  await splitter.press('Enter');
  await expect(sidebar).toHaveCSS('width', '224px');
  await splitter.press('ArrowRight');
  await expect(sidebar).toHaveCSS('width', '232px');
  await splitter.dblclick();
  await expect(sidebar).toHaveCSS('width', '224px');
  await page.setViewportSize({ width: 768, height: 844 });
  await expect(sidebar).toHaveCSS('width', '176px');
  await drag(16);
  await expect(sidebar).toHaveCSS('width', '192px');
  await page.setViewportSize({ width: 859, height: 540 });
  await expect(navigation).toBeVisible();
  expect(await navigation.boundingBox()).toEqual(await sidebar.boundingBox());
});
