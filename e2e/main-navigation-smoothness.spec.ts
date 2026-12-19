import { expect, test } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';

const loaderText = /正在恢复链路|Restoring your space/i;

for (const width of [1440, 390]) {
  test(`主模块切换保留可用界面且不显示全屏恢复遮罩 (${width})`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });
    await seedOnboardedApp(page);

    // Allow the idle warm-up to complete. Subsequent navigations must not make
    // a user wait behind a module or vault loading mask.
    await page.waitForTimeout(800);
    const navigation = page.getByRole('navigation', { name: '主页面导航' });

    // Include the four hit targets so we catch sideways shifts as well as changes in height.
    const dockGeometry = () =>
      navigation.evaluate((nav) =>
        [nav, ...nav.querySelectorAll('button')].map((item) => {
          const { x, y, width, height } = item.getBoundingClientRect();
          return [x, y, width, height];
        }),
      );
    const initialDock = width === 390 ? await dockGeometry() : null;

    await navigation.getByRole('button', { name: '未来', exact: true }).click();
    await expect(page).toHaveURL(/\/future$/);
    await expect(page.locator('.future-page')).toBeVisible();
    await expect(page.getByText(loaderText)).toHaveCount(0);
    if (initialDock) await expect.poll(dockGeometry).toEqual(initialDock);

    await navigation.getByRole('button', { name: '现在', exact: true }).click();
    await expect(page).toHaveURL(/\/now$/);
    await expect(page.getByTestId('now-page')).toBeVisible();
    await expect(page.getByText(loaderText)).toHaveCount(0);
    if (initialDock) await expect.poll(dockGeometry).toEqual(initialDock);

    await navigation.getByRole('button', { name: '分身', exact: true }).click();
    await expect(page).toHaveURL(/\/avatar$/);
    await expect(page.getByTestId('avatar-assist-page')).toBeVisible();
    await expect(page.getByText(loaderText)).toHaveCount(0);
    if (initialDock) await expect.poll(dockGeometry).toEqual(initialDock);

    await navigation.getByRole('button', { name: '过去', exact: true }).click();
    await expect(page).toHaveURL(/\/past$/);
    await expect(page.getByTestId('past-page')).toBeVisible();
    if (width === 390) {
      await expect(page.locator('canvas:not([data-silk-illustration])')).toHaveCount(0);
      const illustrations = await page
        .locator('canvas[data-silk-illustration]')
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().width));
      expect(illustrations.length).toBeLessThanOrEqual(1);
      expect(illustrations.every((size) => size <= 152)).toBe(true);
    }
    await expect(page.getByText(loaderText)).toHaveCount(0);
    if (initialDock) await expect.poll(dockGeometry).toEqual(initialDock);
  });
}

for (const width of [320, 1440]) {
  test('导航选中背景跟随实际标签，减少动态时立即定位 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedOnboardedApp(page);
    const nav = page.getByRole('navigation', { name: '主页面导航' });
    const aligned = async () => {
      const rails = page.locator('[data-track=ready]:visible');
      return rails.evaluateAll(
        (nodes) =>
          nodes.length >= 2 &&
          nodes.every((node) => {
            const target = node.querySelector<HTMLElement>(
              '[aria-current=page],[aria-selected=true]',
            );
            const style = getComputedStyle(node, '::before');
            const matrix = new DOMMatrixReadOnly(style.transform);
            return (
              !!target &&
              style.transitionDuration === '0s' &&
              node.querySelector('.selection-light')?.getAnimations().length === 0 &&
              matrix.m41 === target.offsetLeft &&
              matrix.m42 === target.offsetTop &&
              parseFloat(style.getPropertyValue('--track-w')) === target.offsetWidth
            );
          }),
      );
    };
    await nav.getByRole('button', { name: '分身' }).click();
    const memory = page.getByRole('tab', { name: '记忆档案' });
    await memory.click();
    await expect(memory).toHaveAttribute('aria-selected', 'true');
    await expect.poll(aligned).toBe(true);
    await page.setViewportSize({ width: width === 320 ? 430 : 1080, height: 820 });
    await expect.poll(aligned).toBe(true);
    await nav.getByRole('button', { name: '未来' }).click();
    await page.getByRole('tab', { name: '推进' }).click();
    await expect.poll(aligned).toBe(true);
  });
}

for (const width of [390, 1440]) {
  test('导航流光只跟随选中变化，快切不叠加，静止模式关闭流光 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await seedOnboardedApp(page);
    const nav = page.getByRole('navigation', { name: '主页面导航' });
    const light = nav.locator('.selection-light');
    await expect.poll(() => light.evaluate((el) => el.getAnimations().length)).toBe(0);
    // Freeze the first glide mid-flight so slow CI cannot race the animation.
    await page.evaluate(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const animation = animate.apply(this, args);
        if (this.matches('.selection-light')) {
          animation.pause();
          animation.currentTime = 90;
        }
        return animation;
      };
    });
    const go = (name: string) => nav.getByRole('button', { name, exact: true }).click();
    await go('未来');
    await expect.poll(() => light.evaluate((el) => el.getAnimations().length)).toBe(1);
    const progress = page.getByRole('tab', { name: '推进' });
    await progress.press('Enter');
    await expect(progress).toHaveAttribute('aria-selected', 'true');
    await expect
      .poll(() =>
        page
          .locator('[role=tablist] .selection-light')
          .first()
          .evaluate((el) => el.getAnimations().length),
      )
      .toBe(1);
    await go('现在');
    await expect(page.locator('[data-transition-direction=back]')).toHaveCount(1);
    await go('分身');
    await expect(page.locator('[data-transition-direction=forward]')).toHaveCount(1);
    expect(await light.evaluate((el) => el.getAnimations().length)).toBe(1);
    await page.evaluate(() => {
      localStorage.setItem('vector-reduce-motion', 'true');
      window.dispatchEvent(new Event('vector-motion-change'));
    });
    await expect(page.locator('html')).toHaveAttribute('data-still', '');
    await go('过去');
    expect(await light.evaluate((el) => el.getAnimations().length)).toBe(0);
  });
}
