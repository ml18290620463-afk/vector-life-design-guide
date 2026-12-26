import { entryDetails, chooseSupplement } from './pastEntryActions';
import { enterPrivateSpace } from './seedHelpers';
import { recordVideo } from './mediaHelpers';
import { expect, test, type Page } from '@playwright/test';
import { seedOnboardedApp } from './seedHelpers';

const navigate = (page: Page, name: RegExp) =>
  page.getByRole('navigation', { name: '主页面导航' }).getByRole('button', { name }).click();

async function openBackup(page: Page) {
  const nav = page.getByRole('navigation', { name: '主页面导航' });
  await expect(nav.getByRole('button')).toHaveCount(4);
  await navigate(page, /^分身/);
  const mobileNav = page.locator('.mobile-main-nav');
  if (await mobileNav.isVisible()) {
    const columns = await mobileNav.evaluate((el) => getComputedStyle(el).gridTemplateColumns);
    expect(columns.split(' ')).toHaveLength(4);
  }
  await page.getByRole('button', { name: '设置', exact: true }).click();
  const center = page.getByTestId('avatar-data-model-center');
  await expect(center).toBeVisible();
  await center.getByRole('button', { name: '隐私与数据' }).click();
  return center;
}

test('桌面端从分身管理备份，无需配置模型', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByTestId('cover-initialize').click();
  await enterPrivateSpace(page);
  const center = await openBackup(page);
  await page.mouse.move(0, 0);
  await center.screenshot({ path: test.info().outputPath('desktop.png') });
  await expect(center.getByRole('button', { name: '生成备份', exact: true })).toBeEnabled();
  await expect(center.getByRole('button', { name: '恢复备份', exact: true })).toBeEnabled();
  await expect(center.getByRole('heading', { name: '隐私与数据' })).toBeVisible();
  await expect(center.getByText('尚未备份')).toBeVisible();
  await expect(center.getByRole('button', { name: '配置模型' })).toBeHidden();
  await expect(
    center.getByRole('button', { name: '生成备份', exact: true }),
  ).toHaveAccessibleDescription(/加密备份/);
  const restore = center.getByRole('button', { name: '恢复备份', exact: true });
  await restore.click();
  await expect(center.getByRole('button', { name: '选择备份文件' })).toBeFocused();
  await center.getByRole('button', { name: '取消恢复' }).click();
  await expect(restore).toBeFocused();
});

// Exercise the actual downloaded encrypted file in a separate browser profile.
test('从分身设置导出加密备份，并在全新资料库中恢复记录、原则与行动关联', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(15_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await seedOnboardedApp(page);
  await navigate(page, /^现在/);
  const content = '跨设备恢复演练：先澄清目标，再决定下一步行动。';
  await page.getByLabel('此刻发生了什么？').fill(content);
  await page.locator('input[type=file][accept="image/*"]').setInputFiles('public/icon-192.png');
  await expect(page.locator('.now-material img')).toBeVisible();
  await page.getByLabel('保存到过去').click();
  await expect(page.getByTestId('past-page')).toBeVisible();
  const record = page.locator('.past-record').filter({ hasText: content });
  await expect(record.locator('img')).toHaveCount(1);
  const recordedAt = await record.locator('.past-record__date').getAttribute('datetime');
  await chooseSupplement(entryDetails(record));
  await page.getByLabel('补充内容').fill('备份补充：保留当时的判断和图片。');
  await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.locator('.past-reading .past-supplement')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const principle = '先澄清目标，再采取行动';
  const original = '视频：明确一次行动的边界';
  await navigate(page, /^现在/);
  await page.getByLabel('此刻发生了什么？').fill(original);
  await page.locator('input[accept="video/*"]').setInputFiles(await recordVideo(page));
  await expect(page.locator('.now-material video')).toBeVisible();
  await page.getByLabel('保存到过去').click();
  await expect(page.locator('.past-video-player video')).toBeVisible();
  const goal = '完成一次目标澄清';
  const action = '整理三个关键问题';
  await page.getByRole('tab', { name: '沉淀', exact: true }).click();
  await page.getByRole('button', { name: '写原则', exact: true }).click();
  const source = page.getByLabel('来源记录');
  await source.selectOption({ index: 1 });
  await expect(source.locator('option:checked')).toContainText(original);
  await page.locator('#archive-principle-text').fill(principle);
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText(principle, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: `原则详情：${principle}` }).click();
  await page.locator('.principle-more summary').click();
  await page.getByRole('button', { name: `带到未来：${principle}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: '定向', exact: true }).click();
  await page.getByRole('button', { name: '新建定向', exact: true }).click();
  const editor = page.getByRole('dialog', { name: '新建定向' });
  await expect(editor).toContainText(principle);
  await editor.getByRole('textbox', { name: '定向' }).fill(goal);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await editor.getByRole('button', { name: '保存', exact: true }).click();
  await page.getByRole('tab', { name: '推进', exact: true }).click();
  await button('新建推进').click();
  await page.getByLabel('推进名称').fill(action);
  await page.getByRole('dialog').locator('summary').click();
  await page.getByRole('checkbox', { name: goal }).check();
  await button('保存').click();
  await button(action).click();
  const effect = '找到了三个问题的共同点';
  const input = page.getByRole('textbox', { name: '更新进展' });
  await input.fill(effect);
  await input.press('Enter');
  await expect(page.getByText(effect, { exact: true })).toBeVisible();
  await expect(input).toBeFocused();
  await expect(page.locator('.future-compose')).toHaveCSS('box-shadow', 'none');
  await button('管理推进').click();
  await button('结束推进').click();
  await button('行动历史').click();
  await page.getByRole('article', { name: action }).getByRole('button').click();
  await expect(page.getByText(effect)).toBeVisible();
  await button('返回').click();
  await button('返回').click();
  const revised = '先说清目标，再采取行动';
  await navigate(page, /^过去/);
  await page.getByRole('tab', { name: '沉淀', exact: true }).click();
  await button('原则详情：' + principle).click();
  await button('编辑原则：' + principle).click();
  await page.locator('#archive-principle-text').fill(revised);
  await button('保存修改').click();
  await expect(page.locator('.principle-body')).toContainText(revised);
  await button('关闭').click();
  const panel = await openBackup(page);
  const downloadPromise = page.waitForEvent('download');
  await panel.getByRole('button', { name: '生成备份', exact: true }).click();
  const download = await downloadPromise;
  const backupPath = info.outputPath('encrypted-backup.json');
  await download.saveAs(backupPath);
  await expect(panel).toContainText('待核验 ·');
  await expect(panel.getByRole('button', { name: '核验下载文件' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('backup-mobile.png'), fullPage: true });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);

  const wrongFile = page.waitForEvent('filechooser');
  await panel.getByRole('button', { name: '核验下载文件' }).click();
  await (
    await wrongFile
  ).setFiles({
    name: 'unrelated.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  });
  await expect(panel.getByRole('alert')).toContainText('请选择上次生成的备份文件');
  await expect(panel).toContainText('待核验 ·');
  await panel.getByRole('button', { name: '恢复备份', exact: true }).click();
  await panel.locator('input[type=file]:not([webkitdirectory])').setInputFiles(backupPath);
  await expect(panel.getByText('已选择：', { exact: false })).toBeVisible();
  await panel.getByRole('button', { name: '取消恢复' }).click();
  await expect(panel.getByText('已选择：', { exact: false })).toHaveCount(0);
  await expect(panel).toContainText('待核验 ·');
  const correctFile = page.waitForEvent('filechooser');
  await panel.getByRole('button', { name: '核验下载文件' }).click();
  await (await correctFile).setFiles(backupPath);
  await expect(panel).toContainText('备份已核验 ·');
  await button('返回设置').click();
  await button('返回分身').click();
  await navigate(page, /^过去/);
  await page.getByRole('tab', { name: '回看', exact: true }).click();
  await expect(page.locator('.past-record').filter({ hasText: content })).toHaveCount(1);
  await expect(page.locator('.past-record').filter({ hasText: original })).toHaveCount(1);

  const freshContext = await browser.newContext({
    baseURL: info.project.use.baseURL,
    viewport: { width: 390, height: 844 },
  });
  try {
    const fresh = await freshContext.newPage();
    fresh.setDefaultTimeout(15_000);
    // A different password catches accidental dependence on the source vault's session key.
    await seedOnboardedApp(fresh, { password: 'FreshVector456!' });
    const restore = await openBackup(fresh);
    await restore.getByRole('button', { name: '恢复备份', exact: true }).click();
    await restore.locator('input[type=file]:not([webkitdirectory])').setInputFiles(backupPath);
    await restore.getByLabel('备份密令', { exact: true }).fill('VectorVisual123!');
    await expect(restore.getByRole('button', { name: '合并恢复', exact: true })).toHaveCount(0);
    await restore.getByRole('button', { name: '检查备份', exact: true }).click();
    const inspection = restore.getByLabel('备份检查结果');
    await expect(inspection).toContainText('备份资料范围');
    await expect(inspection).toContainText('经历 2 · 补充 1 · 素材 2（其中 2 项已随备份保存）');
    await expect(restore.getByText(/演练/)).toHaveCount(0);
    await expect(restore.getByRole('button', { name: '合并恢复', exact: true })).toBeEnabled();
    await expect(restore).toHaveCSS('overflow-y', 'auto');
    expect(await restore.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await restore.getByRole('button', { name: '合并恢复', exact: true }).click();
    await expect(restore.getByText('已选择：', { exact: false })).toHaveCount(0);
    await expect(restore.getByLabel('恢复结果')).toContainText('已完成合并恢复');
    await restore.getByRole('button', { name: '返回设置' }).click();
    await restore.getByRole('button', { name: '返回分身' }).click();
    await navigate(fresh, /^过去/);
    await expect(fresh.getByTestId('past-page')).toBeVisible();
    await expect(fresh.getByText(content, { exact: false }).first()).toBeVisible();
    await fresh.getByRole('textbox', { name: '搜索记录' }).fill('澄清目标');
    await expect(fresh.getByText(content, { exact: false }).first()).toBeVisible();
    await fresh.reload();
    const password = fresh.locator('input[type=password]:visible');
    await password.fill('FreshVector456!');
    await password.press('Enter');
    await navigate(fresh, /^过去/);
    const restored = fresh.locator('.past-record').filter({ hasText: content });
    await expect(restored).toContainText('备份补充：保留当时的判断和图片。');
    await expect(restored.locator('img')).toHaveCount(1);
    await expect(restored.locator('img')).toHaveJSProperty('naturalWidth', 192);
    await expect(restored.locator('.past-record__date')).toHaveAttribute('datetime', recordedAt!);
    const video = fresh.locator('.past-video-player video');
    await video.evaluate((el: HTMLVideoElement) => el.play());
    await expect
      .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
      .toBeGreaterThan(0);
    await fresh.getByRole('tab', { name: '沉淀', exact: true }).click();
    await expect(fresh.getByText(revised, { exact: true })).toBeVisible();
    await expect(fresh.getByText(principle, { exact: true })).toHaveCount(0);
    await navigate(fresh, /^未来/);
    await fresh.getByRole('tab', { name: '推进', exact: true }).click();
    await fresh.getByRole('button', { name: '行动历史' }).click();
    await fresh.getByRole('article', { name: action }).getByRole('button').click();
    for (const item of [action, effect, '已结束'])
      await expect(fresh.locator('.future-action-detail')).toContainText(item);
    await fresh.getByRole('button', { name: goal, exact: true }).click();
    await fresh.locator('.future-manage').click();
    await expect(fresh.locator('.future-source')).toContainText(revised);
    await fresh.getByText('查看原记录').click();
    await expect(fresh).toHaveURL(/\/future(?:\?|$)/);
    await expect(fresh.getByRole('heading', { name: '原记录' })).toBeVisible();
    await expect(fresh.getByText(original, { exact: false }).first()).toBeVisible();
    await expect(fresh.locator('.past-record')).toHaveCount(1);
    await expect(fresh.locator('.past-video-player video')).toBeVisible();
    const back = fresh
      .getByRole('dialog', { name: '原记录' })
      .getByRole('button', { name: '返回' });
    await back.click();
    await expect(fresh.locator('.future-source')).toContainText(revised);
    await expect(fresh.getByRole('heading', { name: goal })).toBeVisible();
  } finally {
    await freshContext.close();
  }
});

test('替换恢复不能覆盖检查后另一页新增的记录', async ({ page, context }, info) => {
  test.setTimeout(90000);
  await page.goto('/now');
  await enterPrivateSpace(page);
  const original = '合成 · 备份时的记录';
  const newer = '合成 · 检查之后保存';
  await page.locator('#now-record-text').fill(original);
  await page.getByLabel('保存到过去').click();
  await expect(page.locator('.past-record').filter({ hasText: original })).toHaveCount(1);
  const panel = await openBackup(page);
  const download = page.waitForEvent('download');
  await panel.getByRole('button', { name: '生成备份', exact: true }).click();
  const path = info.outputPath('before-second-tab.json');
  await (await download).saveAs(path);
  await panel.getByRole('button', { name: '恢复备份', exact: true }).click();
  await panel.locator('input[type=file]:not([webkitdirectory])').setInputFiles(path);
  const password = panel.getByLabel('备份密令', { exact: true });
  const check = panel.getByRole('button', { name: '检查备份', exact: true });
  await password.fill('VectorVisual123!');
  await check.click();
  await panel.locator('#restore-mode-replace').check();
  const consent = panel.getByRole('checkbox', { name: /我确认用备份替换/ });
  await consent.check();
  const replace = panel.getByRole('button', { name: '替换恢复', exact: true });
  await expect(replace).toBeEnabled();
  const other = await context.newPage();
  await other.goto('/now');
  await enterPrivateSpace(other);
  await other.locator('#now-record-text').fill(newer);
  await other.getByLabel('保存到过去').click();
  await expect(other.locator('.past-record').filter({ hasText: newer })).toHaveCount(1);
  await page.bringToFront();
  await replace.click();
  await expect(panel.getByRole('alert').or(panel.getByLabel('恢复结果'))).toBeVisible();
  await other.reload();
  await enterPrivateSpace(other);
  await navigate(other, /^过去/);
  await expect(other.locator('.past-record').filter({ hasText: original })).toHaveCount(1);
  await expect(other.locator('.past-record').filter({ hasText: newer })).toHaveCount(1);
  await expect(panel.getByRole('alert')).toContainText('重新检查');
  await expect(password).toBeHidden();
  await expect(panel.getByLabel('备份检查结果')).toBeVisible();
  await expect(panel.locator('#restore-mode-replace')).toBeChecked();
  await expect(consent).toHaveCount(0);
  await expect(replace).toBeDisabled();
  await panel.getByRole('button', { name: '重新检查', exact: true }).click();
  await expect(consent).not.toBeChecked();
  await expect(replace).toBeDisabled();
  // A new check plus fresh consent can still replace this isolated test library.
  await consent.check();
  await replace.click();
  await expect(panel.getByLabel('恢复结果')).toContainText('已完成替换恢复');
  await other.reload();
  await enterPrivateSpace(other);
  await navigate(other, /^过去/);
  await expect(other.locator('.past-record').filter({ hasText: original })).toHaveCount(1);
  await expect(other.locator('.past-record').filter({ hasText: newer })).toHaveCount(0);
});

for (const committed of [false, true]) {
  test(
    '恢复中关闭标签后图文一致 · 主库' + (committed ? '已提交' : '未提交'),
    async ({ page, context }, info) => {
      test.setTimeout(90000);
      await page.goto('/now');
      await enterPrivateSpace(page);
      const original = '合成 · 初始文字';
      const newer = '合成 · 附图内容';
      await page.locator('#now-record-text').fill(original);
      await page.getByLabel('保存到过去').click();
      await expect(page.locator('.past-record')).toContainText(original);
      const panel = await openBackup(page);
      const download = page.waitForEvent('download');
      await panel.getByRole('button', { name: '生成备份', exact: true }).click();
      const path = info.outputPath('original.json');
      await (await download).saveAs(path);
      await page.goto('/now');
      await enterPrivateSpace(page);
      await page.locator('#now-record-text').fill(newer);
      await page.locator('input[type=file][accept="image/*"]').setInputFiles('public/icon-192.png');
      await expect(page.locator('.now-material img')).toBeVisible();
      await page.getByLabel('保存到过去').click();
      await expect(page.locator('.past-record img')).toBeVisible();
      await openBackup(page);
      await panel.getByRole('button', { name: '恢复备份', exact: true }).click();
      await panel.locator('input[type=file]:not([webkitdirectory])').setInputFiles(path);
      await panel.getByLabel('备份密令', { exact: true }).fill('VectorVisual123!');
      await panel.getByRole('button', { name: '检查备份', exact: true }).click();
      await panel.locator('#restore-mode-replace').check();
      await panel.getByRole('checkbox', { name: /我确认用备份替换/ }).check();
      // Stop the application callback only after IndexedDB has persisted the transaction.
      await page.evaluate((afterCommit) => {
        const method = afterCommit ? 'put' : 'add';
        const originalWrite = IDBObjectStore.prototype[method];
        IDBObjectStore.prototype[method] = function (
          this: IDBObjectStore,
          value: unknown,
          key?: IDBValidKey,
        ) {
          if (afterCommit ? key === 'vector_backup_restore_job_v1' : this.name === 'restore_undo') {
            this.transaction.oncomplete = () => {
              document.documentElement.dataset.staged = 'yes';
            };
          }
          return originalWrite.call(this, value, key);
        };
      }, committed);
      await panel.getByRole('button', { name: '替换恢复', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('data-staged', 'yes', { timeout: 15000 });
      await page.close();
      const reopened = await context.newPage();
      await reopened.goto('/past');
      await enterPrivateSpace(reopened);
      await navigate(reopened, /^过去/);
      await expect(reopened.locator('.past-record').filter({ hasText: original })).toHaveCount(1);
      const record = reopened.locator('.past-record').filter({ hasText: newer });
      await expect(record).toHaveCount(committed ? 0 : 1);
      if (!committed) await expect(record.locator('img')).toHaveJSProperty('naturalWidth', 192);
    },
  );
}

test('存储权限被拒和备份状态写入失败时提供可操作的反馈', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperties(navigator.storage, {
      persist: { value: async () => false },
      persisted: { value: async () => false },
    });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.includes('vector:backup-status:'))
        throw new DOMException('full', 'QuotaExceededError');
      return write.call(this, key, value);
    };
  });
  await page.goto('/now');
  await enterPrivateSpace(page);
  const panel = await openBackup(page);
  await panel.locator('summary').filter({ hasText: '本机存储' }).click();
  await panel.getByRole('button', { name: '申请长期保留' }).click();
  await expect(panel.locator('#device-storage [role=status]')).toContainText('未能开启长期保留');
  const download = page.waitForEvent('download');
  await panel.getByRole('button', { name: '生成备份', exact: true }).click();
  await download;
  await expect(panel.getByText(/备份状态未能保存/)).toBeVisible();
});

test('English backup inspection and replacement confirmation', async ({ page }, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await page.getByTestId('cover-initialize').click();
  await enterPrivateSpace(page);
  await page
    .getByRole('navigation')
    .first()
    .getByRole('button', { name: /^Avatar/ })
    .click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const panel = page.getByTestId('avatar-data-model-center');
  await panel.getByRole('button', { name: 'Privacy and data' }).click();
  const download = page.waitForEvent('download');
  await panel.getByRole('button', { name: 'Create backup', exact: true }).click();
  const path = info.outputPath('backup-en.json');
  await (await download).saveAs(path);
  await panel.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await panel.locator('input[type=file]:not([webkitdirectory])').setInputFiles(path);
  await panel.getByLabel('Backup passphrase', { exact: true }).fill('VectorVisual123!');
  await panel.getByRole('button', { name: 'Check backup', exact: true }).click();
  await panel.locator('#restore-mode-replace').check();
  await expect(panel.getByRole('checkbox', { name: /I confirm replacing/ })).not.toBeChecked();
  await expect(panel.getByRole('button', { name: 'Replace restore', exact: true })).toBeDisabled();
  expect(await panel.innerText()).not.toMatch(/\p{Script=Han}/u);
});
