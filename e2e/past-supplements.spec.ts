import { entryDetails, chooseSupplement } from './pastEntryActions';
import { test, expect } from '@playwright/test';
import { enterPrivateSpace, seedOnboardedApp } from './seedHelpers';

for (const width of [390, 1440]) {
  test(`补充保留原记录与时间，图片可查看，刷新可恢复 ${width}`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 900 });
    await seedOnboardedApp(page);
    const navigation = page.getByRole('navigation', { name: '主页面导航' });
    await navigation.getByRole('button', { name: /^现在/ }).click();
    await page.getByLabel('此刻发生了什么？').fill('原始记录：今天参观展览');
    await page.locator('input[type=file][accept="image/*"]').setInputFiles({
      name: 'exhibition.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1sAAAAASUVORK5CYII=',
        'base64',
      ),
    });
    await expect(page.locator('.now-material')).toHaveCount(1);
    await page.getByLabel('心情与事件').click();
    await page.getByRole('button', { name: '工作事业', exact: true }).click();
    await expect(page.getByRole('button', { name: '工作事业', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: '返回', exact: true }).click();
    await page.getByLabel('保存到过去').click();
    await expect(page.getByTestId('past-page')).toBeVisible();
    const original = page.locator('.past-record').filter({ hasText: '原始记录：今天参观展览' });
    const timestamp = await original.locator('.past-record__date').getAttribute('datetime');
    expect(timestamp).toBeTruthy();
    const imageButton = original.getByRole('button', { name: /^查看图片/ });
    await imageButton.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const preview = page.getByRole('dialog').locator('img');
    await expect(preview).toBeVisible();
    await expect
      .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(imageButton).toBeFocused();

    await navigation.getByRole('button', { name: /^现在/ }).click();
    await page.getByLabel('此刻发生了什么？').fill('第二条记录：保留历史顺序');
    await page.getByLabel('保存到过去').click();
    await expect(page.locator('.past-record').first()).toContainText('第二条记录');
    await chooseSupplement(entryDetails(original));
    await page.getByLabel('补充内容').fill('后来想起：摄影师是林先生');
    await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.locator('.past-reading .past-supplement')).toBeInViewport();
    await page.keyboard.press('Escape');
    await expect(original.getByText('后来想起：摄影师是林先生', { exact: true })).toBeVisible();
    await expect(original.locator('.past-record__date')).toHaveAttribute('datetime', timestamp!);
    await expect(page.locator('.past-record').first()).toContainText('第二条记录');
    expect(
      Date.parse((await original.locator('.past-supplement time').getAttribute('datetime'))!),
    ).toBeGreaterThan(Date.parse(timestamp!));
    const search = page.getByRole('textbox', { name: '搜索记录' });
    await search.fill('工作事业 林先生');
    await expect(page.locator('.past-record')).toHaveCount(1);
    await expect(original).toBeVisible();
    await search.fill('');
    await page.screenshot({ path: info.outputPath('past-supplement.png'), fullPage: true });

    await page.reload();
    const password = page.locator('input[type="password"]:visible');
    await expect(password).toHaveCount(1);
    await password.fill('VectorVisual123!');
    await password.press('Enter');
    await expect(navigation).toBeVisible();
    await navigation.getByRole('button', { name: /^过去/ }).click();
    await expect(original).toBeVisible();
    await expect(original.locator('.past-record__date')).toHaveAttribute('datetime', timestamp!);
    await expect(original.locator('.past-supplement')).toHaveCount(1);
    await expect(original).toContainText('后来想起：摄影师是林先生');
    await expect(original.locator('img')).toHaveCount(1);
    await expect(page.locator('.past-record').first()).toContainText('第二条记录');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

for (const language of ['zh', 'en']) {
  test(`补充经历 · ${language} · 首字、权限、短屏长文和草稿位置稳定`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const zh = language === 'zh';
    const original = zh
      ? '走到河边才发现，最难的其实是出门。'
      : 'Once I reached the river, I realized leaving home was the hardest part. ';
    const short = zh ? '后来我把跑步改成散步。' : 'I went for a walk instead.';
    await page.goto('/');
    if (!zh) await page.getByRole('button', { name: 'EN', exact: true }).click();
    await page.getByTestId('cover-initialize').click();
    await enterPrivateSpace(page);
    await page.locator('#now-record-text').fill(original.repeat(8));
    await page.locator('.now-visibility-choice input').check();
    await page.getByLabel(zh ? '保存到过去' : 'Save to Past').click();
    const detailsTrigger = entryDetails(page.locator('.past-record'));
    const dialog = page.getByRole('dialog', { name: zh ? '补充经历' : 'Add supplement' });
    const input = dialog.getByRole('textbox');
    const toggle = dialog.locator('.supplement-access');
    const save = dialog.locator('button[type=submit]');
    const measure = async () => {
      await expect(save).toBeInViewport({ ratio: 1 });
      return dialog.evaluate((element) => {
        const rect = (selector: string) => element.querySelector(selector)!.getBoundingClientRect();
        const controls = Array.from(element.querySelectorAll('button, label'));
        return {
          save: rect('[type=submit]').y,
          width: rect('[type=submit]').width,
          top: rect('textarea').y,
          height: rect('textarea').height,
          fits:
            element.clientWidth >= element.scrollWidth &&
            element.clientHeight >= element.scrollHeight,
          largeTargets: controls.every(
            (c) =>
              c.clientHeight >= 42 &&
              c.getBoundingClientRect().height >= 44 &&
              c.getBoundingClientRect().width >= 44,
          ),
        };
      });
    };
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [430, 932],
      [1024, 768],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      await chooseSupplement(detailsTrigger);
      await expect(input).toBeFocused();
      if (width <= 640) {
        await expect.poll(() => dialog.boundingBox()).toEqual({ x: 0, y: 0, width, height });
      }
      const source = dialog.getByRole('button', {
        name: zh ? '展开原记录' : 'Expand original entry',
      });
      await source.click();
      await expect(
        dialog.getByRole('button', { name: zh ? '收起原记录' : 'Collapse original entry' }),
      ).toHaveAttribute('aria-expanded', 'true');
      await dialog
        .getByRole('button', { name: zh ? '收起原记录' : 'Collapse original entry' })
        .click();
      const snapshot = async (name: string) =>
        page.screenshot({
          path: info.outputPath(width + '-' + name + '.png'),
          animations: 'disabled',
        });
      const empty = await measure();
      await snapshot('empty');
      await input.fill(short);
      const first = await measure();
      await snapshot('short');
      if (width < 500) {
        const writing = dialog.locator('.past-entry-editor__writing');
        const area = await writing.boundingBox();
        await input.blur();
        await writing.click({ position: { x: 30, y: area!.height - 24 } });
        await expect(input).toBeFocused();
        await page.setViewportSize({ width: height, height: width });
        await expect
          .poll(() => dialog.boundingBox())
          .toEqual({
            x: 0,
            y: 0,
            width: height,
            height: width,
          });
        await expect(input).toHaveValue(short);
        await expect(save).toBeInViewport({ ratio: 1 });
        await page.setViewportSize({ width, height });
        await expect.poll(() => dialog.boundingBox()).toEqual({ x: 0, y: 0, width, height });
      }
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      const changed = await measure();
      await snapshot('changed');
      for (const state of [empty, first, changed]) {
        expect(state.largeTargets).toBe(true);
        expect(state.fits).toBe(true);
        expect(Math.abs(state.top - empty.top)).toBeLessThanOrEqual(2);
        expect(Math.abs(state.save - empty.save)).toBeLessThanOrEqual(2);
        expect(Math.abs(state.height - empty.height)).toBeLessThanOrEqual(1);
        expect(state.width).toEqual(empty.width);
      }
      await page.keyboard.press('Escape');
      await expect(page.locator('.past-reading')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(detailsTrigger).toBeFocused();
      await chooseSupplement(detailsTrigger);
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      await expect(input).toHaveValue(short);
      await snapshot('restored');
      await input.fill((original + '\n').repeat(22));
      expect((await measure()).height).toBeGreaterThan(first.height);
      if (width < 500) {
        await page.setViewportSize({ width, height: 345 });
        await toggle.click();
        await snapshot('reduced');
        const reduced = await measure();
        expect(reduced.fits).toBe(true);
        expect(reduced.largeTargets).toBe(true);
        await toggle.click();
        await page.setViewportSize({ width, height });
      }
      await input.fill(short + ' ' + width);
      await page.context().setOffline(true);
      try {
        await save.click();
        await expect(dialog).toHaveCount(0);
        await expect(page.locator('.past-reading')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(detailsTrigger).toBeFocused();
      } finally {
        await page.context().setOffline(false);
      }
    }
    await expect(page.locator('.past-supplement')).toHaveCount(1);
    await expect(page.locator('.past-supplement')).toContainText(short + ' 1440');
    await expect(page.locator('.past-record .past-supplements__open')).toHaveCount(0);
    await detailsTrigger.click();
    await expect(page.locator('.past-reading .past-supplement')).toHaveCount(5);
    await page.keyboard.press('Escape');
    const search = page.getByRole('textbox', { name: zh ? '搜索记录' : 'Search records' });
    await search.fill('320');
    await page.locator('.past-search-match').click();
    await expect(page.locator('.past-reading .past-supplement').first()).toContainText(
      short + ' 320',
    );
    await expect(page.locator('.past-reading .past-supplement').first()).toBeInViewport();
    await page.keyboard.press('Escape');
    await search.fill('');
    await expect(page.locator('.past-supplement')).toContainText(short + ' 1440');
  });
}

for (const width of [320, 1440]) {
  test('补充经历 · 写入失败时留在原处，重试一次并返回原记录 ' + width, async ({ page }, info) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    await page.goto('/now');
    await enterPrivateSpace(page);
    await page.locator('#now-record-text').fill('早晨出门散步。');
    await page.locator('.now-visibility-choice input').check();
    await page.getByLabel('保存到过去').click();
    const record = page.locator('.past-record').filter({ hasText: '早晨出门散步。' });
    const detailsTrigger = entryDetails(record);
    await record.getByText('早晨出门散步。', { exact: true }).click();
    await page
      .getByRole('dialog', { name: '记录详情' })
      .getByRole('button', { name: '补充' })
      .click();
    const dialog = page.getByRole('dialog', { name: '补充经历' });
    const input = dialog.getByRole('textbox');
    const save = dialog.getByRole('button', { name: '保存', exact: true });
    await expect(input).toBeFocused();
    await input.fill('回程遇到了一场雨。');
    await dialog.locator('.supplement-access').click();
    // Fail one transaction in this isolated profile. The subsequent retry must
    // commit both the new text and the visibility change exactly once.
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, key) {
        if (key === 'vector_master_vault_entries') {
          IDBObjectStore.prototype.put = put;
          throw new DOMException('Full', 'QuotaExceededError');
        }
        return put.call(this, value, ...(key === undefined ? [] : [key]));
      };
    });
    await save.click();
    await expect(dialog.getByRole('alert')).toContainText('本机空间不足');
    await expect(input).toHaveValue('回程遇到了一场雨。');
    await expect(dialog.locator('.supplement-access')).toHaveAttribute('aria-pressed', 'false');
    await expect(record.locator('.past-supplement, .past-record__ai-badge')).toHaveCount(0);
    await expect(save).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath('retry.png'), animations: 'disabled' });
    await expect(save).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.past-reading')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(detailsTrigger).toBeFocused();
    await expect(record.locator('.past-supplement')).toHaveCount(1);
    await expect(record.locator('.past-supplement')).toContainText('回程遇到了一场雨。');
    await expect(record.locator('.past-record__ai-badge')).toHaveCount(0);
    await chooseSupplement(detailsTrigger);
    await expect(dialog.locator('.supplement-access')).toHaveCount(0);
    await expect(input).toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(page.locator('.past-reading')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(detailsTrigger).toBeFocused();
  });
}
