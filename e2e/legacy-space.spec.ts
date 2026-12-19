import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { enterPrivateSpace } from './seedHelpers';

const old = 'old-archive-2025';
const password = 'new-archive-2026';
const marker = '雨后路边的野花。';
const entries = 'vector_master_vault_entries';
const testImage =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const submit = (page: Page) => button(page, '核对并合并').click();

async function seed(page: Page, protect = false, alternate = false) {
  await page.goto('/');
  await page.evaluate(
    async ({ old, marker, entries, protect, testImage, alternate }) => {
      const load = (name: string) => import(/* @vite-ignore */ '/services/' + name + '.ts');
      const { legacyStore } = await load('spaceLegacy');
      const { SecurityService: S } = await load('securityService');
      const salt = 'pFwPgnBjJrk8xoN4oSkoIA==';
      const content = protect ? await S.encrypt(marker, old) : marker;
      const rows = [
        {
          id: 'f1',
          createdAt: Date.now(),
          content,
          title: '',
          tags: [],
          isEncrypted: protect,
          aiVisibility: 'private',
          isLocked: false,
          nowMaterials: [{ id: 'flower', type: 'image', blobId: 'petal', url: '', sort_order: 0 }],
        },
      ];
      const values: Record<string, unknown> = {
        [entries]: rows,
        vector_vault_v1_initialized: true,
        'unrelated-item': 'other',
      };
      if (alternate)
        values.vector_backup_unified = [
          { ...rows[0], content: '另一份独有的记录', id: 'unrelated' },
        ];
      if (protect) {
        values.vector_master_vault_pwd_hash = await S.hashPassword(old, salt);
        values.vector_master_vault_pwd_salt = salt;
      }
      await legacyStore(
        'readwrite',
        (store: IDBObjectStore) =>
          new Promise<void>((resolve, reject) => {
            store.transaction.oncomplete = () => resolve();
            store.transaction.onabort = () => reject(store.transaction.error);
            for (const [key, value] of Object.entries(values)) store.put(value, key);
          }),
      );
      const { openMediaDatabase, MEDIA_BLOB_STORE } = await load('mediaBlobDatabase');
      const { encryptMediaBytes } = await load('mediaBlobCrypto');
      const data = Uint8Array.from(atob(testImage), (c) => c.charCodeAt(0)).buffer;
      const item = {
        blobId: 'petal',
        size: data.byteLength,
        createdAt: Date.now(),
        mimeType: 'image/png',
        ...(protect ? { encryption: await encryptMediaBytes(data, old) } : { data }),
      };
      const db = await openMediaDatabase('keyval-store-media-blobs');
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(MEDIA_BLOB_STORE, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        tx.objectStore(MEDIA_BLOB_STORE).put(item);
      });
      db.close();
      localStorage.setItem('other-tenant', 'keep');
    },
    { old, marker, entries, protect, testImage, alternate },
  );
  await page.goto('/past');
  await expect(page.getByRole('heading', { name: '创建私人空间' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(marker);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await enterPrivateSpace(page, password);
  await expect(page.getByTestId('past-page')).toBeVisible();
  await expect(page.locator('.past-record')).toHaveCount(0);
  expect(await source(page)).toEqual(original);
}
async function openImport(page: Page, protect = false) {
  await page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('button', { name: /分身/ })
    .click();
  await page.getByRole('tab', { name: '设置与备份' }).click();
  await page.getByRole('button', { name: /隐私与口令/ }).click();
  await button(page, '导入本机旧资料').click();
  await expect(button(page, '保存加密迁移文件')).toBeDisabled();
  if (!protect) await page.getByLabel('我确认本机未设口令的旧资料属于我').check();
}
async function source(page: Page) {
  return page.evaluate(async (key) => {
    const path = '/services/spaceLegacy.ts';
    const { legacyStore, legacyMediaKeys } = await import(/* @vite-ignore */ path);
    const get = (k: string) =>
      legacyStore(
        'readonly',
        (s: IDBObjectStore) =>
          new Promise((r) => {
            const req = s.get(k);
            req.onsuccess = () => r(req.result);
          }),
      );
    return {
      original: !!(await get(key)),
      media: await legacyMediaKeys(),
      other: await get('unrelated-item'),
      tenant: localStorage.getItem('other-tenant'),
    };
  }, entries);
}
async function download(page: Page) {
  const downloaded = page.waitForEvent('download');
  await button(page, '保存加密迁移文件').click();
  const file = await downloaded;
  const buffer = await readFile(await file.path());
  expect(buffer.toString()).not.toContain(marker);
  expect(buffer.toString()).not.toContain(testImage);
  return { buffer, name: 'test.json', mimeType: 'application/json' };
}
async function cleanup(page: Page, file: Awaited<ReturnType<typeof download>>) {
  await button(page, '核对旧版副本').click();
  await page.getByLabel('当前口令', { exact: true }).fill(password);
  await page.getByLabel('迁移文件', { exact: true }).setInputFiles(file);
  await page.getByLabel(/已核对记录与附件/).check();
  await button(page, '删除旧版副本').click();
}
const original = { original: true, media: ['petal'], other: 'other', tenant: 'keep' };

test.describe('旧版独立库迁移', () => {
  test.setTimeout(90_000);
  test('手机上备份与迁移互斥，切换后保留确认，取消后返回隐私设置', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await seed(page, false);
    await openImport(page);
    const backup = button(page, '备份与恢复');
    const privacy = page.getByRole('button', { name: /隐私与口令/ });
    await backup.click();
    await expect(button(page, '生成备份')).toBeVisible();
    await expect(button(page, '保存加密迁移文件')).toBeHidden();
    await privacy.click();
    await expect(button(page, '生成备份')).toBeHidden();
    await expect(button(page, '保存加密迁移文件')).toBeEnabled();
    await expect(page.getByLabel('我确认本机未设口令的旧资料属于我')).toBeChecked();
    const panel = page.locator('#space-settings');
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await button(page, '取消').click();
    await expect(button(page, '导入本机旧资料')).toBeVisible();
    expect(await source(page)).toEqual(original);
  });
  for (const protect of [false, true]) {
    test(
      '验证归属、整包、媒体与主动清理 ' + (protect ? '有旧口令' : '无旧口令'),
      async ({ page }) => {
        await seed(page, protect);
        await openImport(page, protect);
        if (protect) {
          await page.getByTestId('space-old').fill('test-incorrect');
          await button(page, '保存加密迁移文件').click();
          await expect(page.getByRole('alert')).toContainText('原口令不正确');
          await page.getByTestId('space-old').fill(old);
        }
        const file = await download(page);
        const field = page.getByLabel('选择迁移文件');
        await field.setInputFiles({ ...file, buffer: Buffer.from('{}') });
        await submit(page);
        await expect(page.getByRole('alert')).toContainText('文件不匹配');
        expect(await source(page)).toEqual(original);
        await field.setInputFiles(file);
        await submit(page);
        await expect(page.getByText('旧资料已合并，原件已保留。')).toBeVisible();
        const photo = await page.evaluate(async () => {
          const path = '/services/mediaBlobService.ts';
          const { getMediaBlob } = await import(/* @vite-ignore */ path);
          return btoa(
            String.fromCharCode(
              ...new Uint8Array(await (await getMediaBlob('petal')).arrayBuffer()),
            ),
          );
        });
        expect(photo).toEqual(testImage);
        expect(await source(page)).toEqual(original);
        await cleanup(page, file);
        await expect(page.getByText('已清理核对过的旧版副本。')).toBeVisible();
        expect(await source(page)).toEqual({ ...original, original: false, media: [] });
        await page.goto('/past');
        await enterPrivateSpace(page, password);
        await expect(page.locator('.past-record')).toContainText(marker);
      },
    );
  }
  test('核对期间其他页面补写旧记录时不切换', async ({ page }) => {
    await seed(page);
    await openImport(page);
    const file = await download(page);
    await page.evaluate((k) => localStorage.setItem(k, '[]'), entries);
    await page.getByLabel('选择迁移文件').setInputFiles(file);
    await submit(page);
    await expect(page.getByRole('alert')).toContainText('发生变动');
    await page.reload();
    await expect(page.getByRole('heading', { name: '解锁私人空间' })).toBeVisible();
    await enterPrivateSpace(page, password);
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /过去/ })
      .click();
    await expect(page.getByTestId('past-page')).toBeVisible();
    await expect(page.locator('.past-record')).toHaveCount(0);
    expect(await source(page)).toEqual(original);
  });
  test('合并时配额不足，不留下半成品和回执', async ({ page }) => {
    await seed(page);
    await openImport(page);
    const file = await download(page);
    await page.getByLabel('选择迁移文件').setInputFiles(file);
    await page.evaluate((k) => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, key) {
        if (this.transaction.db.name.startsWith('vector-private-') && key === k)
          throw new DOMException('Synthetic storage pressure', 'QuotaExceededError');
        return put.call(this, value, ...(key === undefined ? [] : [key]));
      };
    }, entries);
    await submit(page);
    await expect(page.getByRole('alert')).toContainText('空间不足');
    expect(
      await page.evaluate(async () => {
        const path = '/services/accountIdb.ts';
        return !!(await (await import(/* @vite-ignore */ path)).get('vector-prior-copy-v1'));
      }),
    ).toBe(false);
    await page.reload();
    await expect(page.getByRole('heading', { name: '解锁私人空间' })).toBeVisible();
    await enterPrivateSpace(page, password);
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /过去/ })
      .click();
    await expect(page.getByTestId('past-page')).toBeVisible();
    await expect(page.locator('.past-record')).toHaveCount(0);
    expect(await source(page)).toEqual(original);
  });
  test('先记录再主动导入，退出预检不写入，合并保留两份记录', async ({ page }) => {
    await seed(page);
    const newer = '新的本机记录，不能被导入覆盖。';
    const nav = (name: RegExp) =>
      page.getByRole('navigation', { name: '主页面导航' }).getByRole('button', { name });
    await nav(/现在/).click();
    await page.getByTestId('now-page').locator('#now-record-text').fill(newer);
    await page.getByLabel('保存到过去').click();
    await expect(page.locator('.past-record')).toContainText(newer);
    await openImport(page);
    await download(page);
    await button(page, '取消').click();
    await nav(/过去/).click();
    await expect(page.locator('.past-record')).toHaveCount(1);
    await expect(page.locator('.past-record')).toContainText(newer);
    await openImport(page);
    const file = await download(page);
    await page.getByLabel('选择迁移文件').setInputFiles(file);
    await submit(page);
    await expect(page.getByText('旧资料已合并，原件已保留。')).toBeVisible();
    await nav(/过去/).click();
    await expect(page.locator('.past-record')).toHaveCount(2);
    await expect(page.locator('.past-record').filter({ hasText: marker })).toBeVisible();
    await expect(page.locator('.past-record').filter({ hasText: newer })).toBeVisible();
    expect(await source(page)).toEqual(original);
  });

  test('旧版同编号记录有冲突时保留新记录，不生成导入回执', async ({ page }) => {
    await seed(page);
    await page.evaluate(async (key) => {
      const path = '/services/accountIdb.ts';
      const { set } = await import(/* @vite-ignore */ path);
      await set(key, [
        {
          id: 'f1',
          title: '',
          content: '当前记录',
          createdAt: Date.now(),
          tags: [],
          isEncrypted: false,
        },
      ]);
    }, entries);
    await openImport(page);
    await button(page, '保存加密迁移文件').click();
    await expect(page.getByRole('alert')).toContainText('冲突');
    const result = await page.evaluate(async (key) => {
      const path = '/services/accountIdb.ts';
      const { get } = await import(/* @vite-ignore */ path);
      return [(await get(key))[0].content, !!(await get('vector-prior-copy-v1'))];
    }, entries);
    expect(result).toEqual(['当前记录', false]);
    expect(await source(page)).toEqual(original);
  });
  test('已存在同编号的不同图片时不覆盖新图也不合并旧记录', async ({ page }) => {
    await seed(page);
    await openImport(page);
    const file = await download(page);
    await page.evaluate(async () => {
      const path = '/services/mediaBlobService.ts';
      const { putMediaBlob } = await import(/* @vite-ignore */ path);
      await putMediaBlob('petal', new Blob(['new image'], { type: 'image/png' }));
    });
    await page.getByLabel('选择迁移文件').setInputFiles(file);
    await submit(page);
    await expect(page.getByRole('alert')).toContainText('媒体编号冲突');
    const result = await page.evaluate(async (key) => {
      const load = (name: string) => import(/* @vite-ignore */ '/services/' + name + '.ts');
      const { getMediaBlob } = await load('mediaBlobService');
      const { get } = await load('accountIdb');
      return [
        await (await getMediaBlob('petal')).text(),
        (await get(key))?.length ?? 0,
        !!(await get('vector-prior-copy-v1')),
      ];
    }, entries);
    expect(result).toEqual(['new image', 0, false]);
    expect(await source(page)).toEqual(original);
  });
  test('统一备份含额外旧记录时拒绝清理', async ({ page }) => {
    await seed(page, false, true);
    await openImport(page);
    const file = await download(page);
    await page.getByLabel('选择迁移文件').setInputFiles(file);
    await submit(page);
    await expect(page.getByText('旧资料已合并，原件已保留。')).toBeVisible();
    await cleanup(page, file);
    await expect(page.getByRole('alert')).toContainText('保留');
    expect(await source(page)).toEqual(original);
  });
});
