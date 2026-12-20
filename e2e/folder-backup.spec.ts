import { expect, test } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { enterPrivateSpace } from './seedHelpers';

test('目录备份复用密文附件，独立设备拒绝损坏的版本并恢复原图', async ({ page, browser }, info) => {
  test.setTimeout(150000);
  // Chromium's sandboxed file system supplies real structured-cloneable directory handles.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showDirectoryPicker', {
      value: () => navigator.storage.getDirectory(),
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/now');
  await enterPrivateSpace(page);
  const marker = '目录备份样例-724';
  await page.locator('#now-record-text').fill(marker);
  await page.locator('input[type=file][accept="image/*"]').setInputFiles('public/icon-192.png');
  await expect(page.locator('.now-material img')).toBeVisible();
  await page.getByLabel('保存到过去').click();
  await expect(page.locator('.past-record').filter({ hasText: marker })).toBeVisible();
  await page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('button', { name: /分身/ })
    .click();
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(page.locator('.avatar-settings-row')).toHaveCount(2);
  await expect(page.locator('.avatar-settings-row[aria-expanded=true]')).toHaveCount(0);
  await expect(page.locator('#privacy-status')).toHaveText('尚未备份');
  await page.screenshot({ path: info.outputPath('overview.png') });
  await page.getByRole('button', { name: '隐私与数据' }).click();
  const storage = page.locator('summary').filter({ hasText: '本机存储' });
  const back = page.getByRole('button', { name: '取消恢复', exact: true });
  const auto = page.locator('.storage-health summary').filter({ hasText: '自动备份' });
  await expect(page.getByText('选择文件夹并开启自动备份')).toBeHidden();
  await expect(page.getByText('查看历史版本')).toBeHidden();
  await expect(storage).toContainText('已用');
  await page.screenshot({ path: info.outputPath('home.png') });
  const lock = page.getByLabel('切换到后台立即锁定');
  await lock.check();
  await expect(lock).toBeChecked();
  await lock.uncheck();
  await storage.click();
  await expect(auto).toBeVisible();
  await expect(page.locator('#device-storage')).toBeVisible();
  await auto.click();
  await expect(page.locator('#device-storage')).toBeHidden();
  await page.getByText('选择文件夹并开启自动备份').click();
  await expect(page.getByText(/自动备份已核验/)).toBeVisible();
  await page.getByText('立即备份到文件夹').click();
  await expect(page.getByText('关闭自动备份')).toBeEnabled();
  await expect(page.locator('.storage-health [role=alert]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('mobile.png') });
  const summary = await page.locator('.backup-heading span').innerText();
  await page.getByRole('button', { name: '返回设置' }).click();
  await expect(page.locator('#privacy-status')).toHaveText(summary);
  await page.getByRole('button', { name: '隐私与数据' }).click();
  await expect(page.locator('.backup-heading span')).toHaveText(summary);

  await page.getByRole('button', { name: '恢复备份', exact: true }).click();
  await page.getByText('查看历史版本').click();
  await expect(page.getByLabel('历史版本').locator('option')).toHaveCount(3);
  const history = await page.evaluate(async () => {
    const path = '/services/folderBackup.ts';
    const { backupFolder, currentHistory, beforeRisk } = await import(/* @vite-ignore */ path);
    const now = Date.now;
    try {
      Date.now = () => now() + 86400001;
      await backupFolder('daily');
      const same = (await currentHistory()).length;
      const draftPath = '/services/nowDraftRepository.ts';
      const { loadNowDraft, saveNowDraft } = await import(/* @vite-ignore */ draftPath);
      const rules = '/features/now/state/nowRules.ts';
      const { createEmptyDraft } = await import(/* @vite-ignore */ rules);
      const { revision } = await loadNowDraft();
      await saveNowDraft({ ...createEmptyDraft(), text: 'next day' }, revision);
      Date.now = () => now() + 2 * 86400001;
      await Promise.all([backupFolder('daily'), backupFolder('daily')]);
      const daily = (await currentHistory()).length;
      await beforeRisk();
      const total = (await currentHistory()).length;
      return { same, daily, total };
    } finally {
      Date.now = now;
    }
  });
  expect(history).toEqual({ same: 2, daily: 3, total: 4 });
  const files = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const result: { name: string; bytes: number[] }[] = [];
    type Dir = FileSystemDirectoryHandle & {
      values: () => AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle>;
    };
    for await (const dir of (root as Dir).values())
      if (dir.kind === 'directory' && dir.name.startsWith('VECTOR-')) {
        for await (const h of (dir as Dir).values())
          if (h.kind === 'file') {
            result.push({
              name: h.name,
              bytes: Array.from(new Uint8Array(await (await h.getFile()).arrayBuffer())),
            });
          }
      }
    return result;
  });
  expect(files.filter((x) => x.name.endsWith('.bin'))).toHaveLength(1);
  expect(files.filter((x) => x.name.endsWith('.vector'))).toHaveLength(4);
  const blocked = await page.evaluate(async () => {
    const path = '/services/folderBackup.ts';
    const { beforeRisk } = await import(/* @vite-ignore */ path);
    const proto = Object.getPrototypeOf(await navigator.storage.getDirectory());
    const original = proto.queryPermission;
    proto.queryPermission = async () => 'denied';
    try {
      await beforeRisk();
      return false;
    } catch (e) {
      return e instanceof Error && e.message.includes('操作已暂停');
    } finally {
      proto.queryPermission = original;
    }
  });
  expect(blocked).toBe(true);
  await expect(page.getByText('自动备份中断')).toBeVisible();
  await back.click();

  await auto.click();
  await page.getByText('关闭自动备份').click();
  await expect(page.getByText('选择文件夹并开启自动备份')).toBeVisible();
  const ctx = await browser.newContext();
  try {
    const other = await ctx.newPage();
    await other.goto(new URL('/past', page.url()).href);
    await other.getByRole('button', { name: '从备份恢复' }).click();
    for (const broken of [true, false]) {
      const path = info.outputPath(broken ? 'broken' : 'intact');
      await mkdir(path, { recursive: true });
      for (const file of files) {
        const bytes = Buffer.from(file.bytes);
        expect(bytes.toString()).not.toContain(marker);
        if (broken && file.name.endsWith('.bin')) bytes[0] ^= 1;
        await writeFile(join(path, file.name), bytes);
      }
      await other.locator('input[webkitdirectory]').setInputFiles(path);
      await other.getByLabel('历史版本').selectOption({ index: 1 });
      await other.getByLabel('备份时的口令或恢复密钥').fill('VectorVisual123!');
      await other.getByTestId('space-submit').click();
      if (broken) await expect(other.getByRole('alert')).toContainText(/损坏|不完整/);
    }
    await expect(other.getByRole('heading', { name: '设置新设备口令' })).toBeVisible();
    await enterPrivateSpace(other, 'Other-test-device-2026!');
    const record = other.locator('.past-record').filter({ hasText: marker });
    await expect(record).toBeVisible();
    await expect
      .poll(() => record.locator('img').evaluate((img) => (img as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
  } finally {
    await ctx.close();
  }
});
