import { expect, test, type Page } from '@playwright/test';

const passphrase = 'sample-entry-3094';
async function showKey(page: Page) {
  await page.goto('/');
  await page.getByTestId('cover-initialize').click();
  await page.getByTestId('space-pass').fill(passphrase);
  await page.getByTestId('space-repeat').fill(passphrase);
  await page.getByTestId('space-submit').click();
  await expect(page.getByTestId('space-key')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /生成加密备份|下一步/ })).toHaveCount(0);
  return page.getByTestId('space-submit');
}

async function hasDirectory(page: Page) {
  return page.evaluate(async () => {
    const path = '/services/spaceDirectory.ts';
    return !!(await (await import(/* @vite-ignore */ path)).readDirectory());
  });
}

test('原生保存取消、写入失败及内容校验失败都不发布，完成写入后只进入一次', async ({ page }) => {
  const save = await showKey(page);
  const key = page.getByTestId('space-key');
  const first = await key.innerText();
  await page.evaluate(() => {
    let calls = 0;
    Object.defineProperty(window, 'showSaveFilePicker', {
      value: async () => {
        const call = ++calls;
        document.body.dataset.attempts = String(call);
        if (call === 1) throw new DOMException('User cancelled', 'AbortError');
        let image: Blob;
        let closed = false;
        return {
          createWritable: async () => ({
            write: async (payload: Blob) => {
              image = payload;
              if (call === 2) throw new DOMException('Failed', 'NotAllowedError');
            },
            close: async () => {
              if (call === 4) {
                document.body.dataset.writing = 'yes';
                await new Promise<void>((resolve) => {
                  window.addEventListener('finish-test-save', () => resolve(), { once: true });
                });
              }
              closed = true;
            },
            abort: async () => {},
          }),
          getFile: async () => {
            if (!closed || image.type !== 'image/png') throw new Error('No image');
            return call === 3 ? new Blob([new Uint8Array(image.size)]) : image;
          },
        };
      },
    });
  });
  await save.click();
  await expect(save).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await hasDirectory(page)).toBe(false);
  for (let i = 0; i < 2; i++) {
    await save.click();
    await expect(page.getByRole('alert')).toContainText('图片未保存');
    expect((await key.innerText()) === first).toBe(true);
    expect(await hasDirectory(page)).toBe(false);
  }
  await save.evaluate((node: HTMLButtonElement) => {
    node.click();
    node.click();
  });
  await expect(page.locator('body')).toHaveAttribute('data-writing', 'yes');
  await expect(save).toBeDisabled();
  await expect(page.getByTestId('space-copy')).toBeDisabled();
  await expect(page.getByRole('button', { name: '返回' })).toBeDisabled();
  expect(await hasDirectory(page)).toBe(false);
  await page.evaluate(() => window.dispatchEvent(new Event('finish-test-save')));
  await expect(page.getByTestId('now-page')).toBeVisible();
  await expect(page).toHaveURL(/\/now$/);
  await expect(page.locator('body')).toHaveAttribute('data-attempts', '4');
  expect(await hasDirectory(page)).toBe(true);
});

test('仅主动复制完整密钥后进入，创建失败重试不再复制', async ({ page }) => {
  const save = await showKey(page);
  await page.evaluate(() => {
    let copies = 0;
    const displayed = document.querySelector('[data-testid="space-key"]')?.textContent;
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value: string) => {
          if (!value || value !== displayed) throw new Error('Incomplete copy');
          document.body.dataset.copies = String(++copies);
        },
      },
    });
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.transaction.db.name === 'vector-private-directory') {
        IDBObjectStore.prototype.put = put;
        throw new DOMException('Full', 'QuotaExceededError');
      }
      return put.call(this, value, ...(key === undefined ? [] : [key]));
    };
  });
  await page.getByTestId('space-copy').click();
  await expect(page.getByRole('alert')).toContainText('空间不足');
  await expect(page.getByTestId('now-page')).toHaveCount(0);
  expect(await hasDirectory(page)).toBe(false);
  await expect(save).toHaveAccessibleName('重试进入');
  await save.click();
  await expect(page.getByTestId('now-page')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-copies', '1');
});

test('旧版口令信息残缺、旧记录损坏都不挡入口，也不读取旧记录', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('vector_master_vault_pwd_salt', 'incomplete');
    localStorage.setItem('vector_master_vault_entries', '{broken');
  });
  const save = await showKey(page);
  await page.evaluate(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined });
  });
  const pending = page.waitForEvent('download');
  await save.click();
  await (await pending).delete();
  await expect(page.getByTestId('now-page')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('vector_master_vault_entries'))).toBe(
    '{broken',
  );
  await page.reload();
  await expect(page.getByRole('heading', { name: '解锁私人空间' })).toBeVisible();
  await expect(page.getByTestId('space-repeat')).toHaveCount(0);
});

test('系统保存窗口闲置超时后不会写出失效密钥或自动打开资料库', async ({ page }) => {
  await page.clock.install();
  const save = await showKey(page);
  await page.evaluate(() => {
    Object.defineProperty(window, 'showSaveFilePicker', {
      value: async () => {
        document.body.dataset.picking = 'true';
        await new Promise<void>((resolve) =>
          window.addEventListener('release-test-picker', () => resolve(), { once: true }),
        );
        return {
          createWritable: async () => {
            document.body.dataset.staleWrite = 'true';
            throw new Error('Expired key');
          },
        };
      },
    });
  });
  await save.click();
  await expect(page.locator('body')).toHaveAttribute('data-picking', 'true');
  await page.clock.fastForward(301000);
  await expect(page.getByTestId('cover-initialize')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('release-test-picker')));
  await page.getByTestId('cover-initialize').click();
  await expect(page.getByTestId('space-repeat')).toHaveValue('');
  expect(await hasDirectory(page)).toBe(false);
  await expect(page.locator('body')).not.toHaveAttribute('data-stale-write', 'true');
});
