import { enterPrivateSpace } from './seedHelpers';
import { recordVideo } from './mediaHelpers';
import { test, expect } from '@playwright/test';
import { resetPersistentAppState, seedOnboardedApp } from './seedHelpers';

for (const width of [1440, 390])
  test(`隐私选项与保存按钮不重叠 ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await seedOnboardedApp(page);
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /^现在/ })
      .click();
    const card = page.locator('.now-card');
    const visibility = page.locator('label.now-visibility-choice');
    const save = page.getByLabel('保存到过去');
    await expect(visibility).toBeVisible();
    await expect(save).toBeVisible();
    const cardBox = (await card.boundingBox())!;
    const visibilityBox = (await visibility.boundingBox())!;
    const saveBox = (await save.boundingBox())!;
    expect(visibilityBox.y + visibilityBox.height).toBeLessThanOrEqual(saveBox.y);
    for (const box of [visibilityBox, saveBox]) {
      expect(box.x).toBeGreaterThanOrEqual(cardBox.x);
      expect(box.x + box.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);
      expect(box.y).toBeGreaterThanOrEqual(cardBox.y);
      expect(box.y + box.height).toBeLessThanOrEqual(cardBox.y + cardBox.height);
    }
    expect(
      Math.abs(visibilityBox.x + visibilityBox.width - (saveBox.x + saveBox.width)),
    ).toBeLessThanOrEqual(1);
  });

for (const width of [1440, 390])
  test(`混合素材经过草稿恢复后完整保存到过去 ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    test.setTimeout(120_000);
    await seedOnboardedApp(page);
    const openNow = () =>
      page
        .getByRole('navigation', { name: '主页面导航' })
        .getByRole('button', { name: /^现在/ })
        .click();
    await openNow();
    await page.getByLabel('此刻发生了什么？').fill('展览照片与参考网页');
    await page.locator('input[type=file][accept="image/*"]').setInputFiles({
      name: 'exhibition.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1sAAAAASUVORK5CYII=',
        'base64',
      ),
    });
    await expect(page.locator('.now-material img')).toHaveAttribute('src', /^blob:/);
    for (const url of ['https://example.com/exhibition', 'https://example.org/artist']) {
      await page.getByRole('button', { name: '添加素材' }).click();
      await page.getByRole('button', { name: '链接', exact: true }).click();
      await page.getByLabel('网页链接', { exact: true }).fill(url);
      await page.getByRole('button', { name: '确定', exact: true }).click();
    }
    await expect(page.locator('.now-material')).toHaveCount(3);
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const path = '/services/nowDraftRepository.ts';
          const { loadNowDraft } = await import(/* @vite-ignore */ path);
          return (await loadNowDraft()).draft?.materials.length;
        }),
      )
      .toBe(3);
    await page.reload();
    const draftPassword = page.locator('input[type="password"]:visible');
    await draftPassword.fill('VectorVisual123!');
    await draftPassword.press('Enter');
    await openNow();
    await expect(page.getByLabel('此刻发生了什么？')).toHaveValue('展览照片与参考网页');
    await expect(page.locator('.now-material')).toHaveCount(3);
    await expect(page.locator('.now-material img')).toHaveAttribute('src', /^blob:/);
    await page.getByLabel('保存到过去').click();
    await expect(page.getByTestId('past-page')).toBeVisible();
    await expect(page.getByText('展览照片与参考网页', { exact: true })).toBeVisible();
    await expect(page.locator('a[href="https://example.com/exhibition"]')).toHaveCount(1);
    await expect(page.locator('a[href="https://example.org/artist"]')).toHaveCount(1);
    await expect(page.locator('img[src^="blob:"]')).toHaveCount(1);
    await page.reload();
    const password = page.locator('input[type="password"]:visible');
    await expect(password).toHaveCount(1);
    await password.fill('VectorVisual123!');
    await password.press('Enter');
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /^过去/ })
      .click();
    await expect(page.getByTestId('past-page')).toBeVisible();
    await expect(page.getByText('展览照片与参考网页', { exact: true })).toBeVisible();
    await expect(page.locator('a[href="https://example.com/exhibition"]')).toHaveCount(1);
    await expect(page.locator('a[href="https://example.org/artist"]')).toHaveCount(1);
    await expect(page.locator('img[src^="blob:"]')).toHaveCount(1);
    await openNow();
    await expect(page.getByLabel('此刻发生了什么？')).toHaveValue('');
    await expect(page.locator('.now-material')).toHaveCount(0);
  });

for (const width of [1440, 390])
  test(`图片九宫格数量和互斥 ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await seedOnboardedApp(page);
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /^现在/ })
      .click();
    const image = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1sAAAAASUVORK5CYII=',
      'base64',
    );
    const picker = page.locator('input[type=file][accept="image/*"]');
    await picker.setInputFiles({ name: 'first.png', mimeType: 'image/png', buffer: image });
    await expect(page.locator('.now-material--image')).toHaveCount(1);
    await expect(page.locator('.now-material-add')).toBeVisible();
    await picker.setInputFiles(
      Array.from({ length: 9 }, (_, index) => ({
        name: `${index}.png`,
        mimeType: 'image/png',
        buffer: image,
      })),
    );
    await expect(page.locator('.now-material--image')).toHaveCount(9);
    await expect(page.locator('.now-material-add')).toHaveCount(0);
    await page.getByRole('button', { name: '添加素材' }).click();
    await expect(page.getByRole('button', { name: '视频', exact: true })).toBeDisabled();
  });

for (const width of [1440, 390])
  test(`历史内联图片在现在和过去继续显示 ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await seedOnboardedApp(page);
    // The first transition keeps Now mounted while Past loads. Seed the old
    // draft only after the editor has unmounted so returning actually restores it.
    const now = page.getByTestId('now-page');
    const past = page.getByTestId('past-page');
    await expect(past).toBeVisible();
    await expect(now).toHaveCount(0);
    await page.evaluate(async () => {
      const draftPath = '/services/nowDraftRepository.ts';
      const rulesPath = '/features/now/state/nowRules.ts';
      const { loadNowDraft, saveNowDraft } = await import(/* @vite-ignore */ draftPath);
      const { createEmptyDraft } = await import(/* @vite-ignore */ rulesPath);
      const { revision } = await loadNowDraft();
      const draft = createEmptyDraft();
      draft.text = '历史内联图片';
      draft.materials = [
        {
          id: 'legacy-image',
          type: 'image',
          name: 'old.png',
          sort_order: 0,
          url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1sAAAAASUVORK5CYII=',
        },
      ];
      await saveNowDraft(draft, revision);
    });
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /^现在/ })
      .click();
    await expect(now).toBeVisible();
    await expect(now.getByLabel('此刻发生了什么？')).toHaveValue('历史内联图片');
    const preview = now.locator('.now-material img');
    await expect(preview).toHaveAttribute('src', /^data:image\/png;base64,/);
    await expect(preview).toHaveJSProperty('naturalWidth', 1);
    await page.getByLabel('保存到过去').click();
    await expect(past).toBeVisible();
    await expect(now).toHaveCount(0);
    const record = past.locator('.past-record').filter({ hasText: '历史内联图片' });
    const image = record.locator('img[src^="data:image/png;base64,"]');
    await expect(image).toBeVisible();
    await expect(image).toHaveJSProperty('naturalWidth', 1);
  });

for (const width of [1440, 390])
  test(`真实视频元数据 ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await seedOnboardedApp(page);
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /^现在/ })
      .click();
    const input = page.locator('input[type=file][accept="video/*"]');
    const clip = await recordVideo(page);
    if (width === 390) {
      await input.evaluate((element: HTMLInputElement) => {
        const files = new DataTransfer();
        const file = new File(['x'], 'large.mp4', { type: 'video/mp4' });
        Object.defineProperty(file, 'size', { value: 257 * 1024 * 1024 });
        files.items.add(file);
        element.files = files.files;
        element.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const failure = page.locator('.now-material-failure');
      await expect(failure).toContainText('视频不能超过 256 MiB');
      await expect(page.getByLabel('保存到过去')).toBeDisabled();
      const chooser = page.waitForEvent('filechooser');
      await failure.getByRole('button', { name: '重新选择' }).click();
      await (await chooser).setFiles(clip);
      await expect(failure).toHaveCount(0);
      await expect(page.getByLabel('保存到过去')).toBeEnabled();
    } else {
      await input.setInputFiles(clip);
    }
    const video = page.locator('.now-material video');
    await expect(video).toBeVisible();
    await expect
      .poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState))
      .toBeGreaterThanOrEqual(1);
    await expect(video).toHaveJSProperty('controls', true);
    await expect(page.locator('.now-video-card .media-video-play')).toHaveCount(0);
    await expect(page.locator('.now-video-meta .media-video-duration')).toBeVisible();
    const remove = page.locator('.now-material--video').getByRole('button', { name: '删除素材' });
    await expect(remove).toBeVisible();
    const bounds = await video.boundingBox();
    expect((await remove.boundingBox())!.y).toBeGreaterThanOrEqual(bounds!.y + bounds!.height);
    await page.getByLabel('保存到过去').click();
    const pastVideo = page.locator('.past-video-player video').first();
    await expect(pastVideo).toBeVisible();
    await expect(pastVideo).toHaveJSProperty('videoWidth', 480);
    if (width === 390) {
      for (const size of [320, 360, 390, 430]) {
        await page.setViewportSize({ width: size, height: 844 });
        await expect
          .poll(() =>
            pastVideo.evaluate((el) => {
              const body = el.closest('.mobile-past-page__body')!;
              const container = body.getBoundingClientRect();
              const video = el.getBoundingClientRect();
              return (
                body.scrollWidth === body.clientWidth &&
                video.width > 0 &&
                video.left >= container.left &&
                video.right <= container.right
              );
            }),
          )
          .toBe(true);
      }
    }
  });

for (const protectedVault of [false, true]) {
  test(`大视频二进制存储与读回 ${protectedVault ? '加密 · 回看' : '加密 · 首次创建'}`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    if (protectedVault) await seedOnboardedApp(page);
    else {
      await resetPersistentAppState(page);
      await page.getByTestId('cover-initialize').click();
      await enterPrivateSpace(page);
      await page.getByRole('navigation', { name: '主页面导航' }).waitFor();
    }
    const result = await page.evaluate(async () => {
      const path = '/services/mediaBlobService.ts';
      const { putMediaBlob, listMediaBlobRecords, getMediaBlob } = await import(
        /* @vite-ignore */ path
      );
      // Exceed Chromium's inline record limit without shipping a large fixture.
      const block = new Blob([new Uint8Array(1024 * 1024)]);
      const payload = new Blob([...Array(132).fill(block), 'end'], { type: 'video/mp4' });
      await putMediaBlob('large-video', payload);
      const [record] = await listMediaBlobRecords();
      const restored = await getMediaBlob('large-video');
      return {
        encrypted: record.encryption?.ciphertext instanceof Blob,
        plain: record.data instanceof Blob,
        size: restored.size,
        tail: await restored.slice(-3).text(),
        type: restored.type,
      };
    });
    expect(result).toEqual({
      encrypted: true,
      plain: false,
      size: 132 * 1024 * 1024 + 3,
      tail: 'end',
      type: 'video/mp4',
    });
  });
}
