import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { enterPrivateSpace, saveTestKey } from './seedHelpers';

const pass = 'synthetic-home-pass-123';
const changed = 'new version of sample pass';
const marker = '私密记录测试784e30';
const nav = (page: Page, name: RegExp) =>
  page.getByRole('navigation', { name: '主页面导航' }).getByRole('button', { name });
async function create(page: Page, password = pass) {
  const submit = page.getByTestId('space-submit');
  await page.getByTestId('space-pass').fill(password);
  await page.getByTestId('space-repeat').fill(password);
  await submit.click();
  const key = await page.getByTestId('space-key').innerText();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await saveTestKey(page);
  return key;
}
async function start(page: Page) {
  await page.goto('/now');
  const key = await create(page);
  await page.locator('#now-record-text').fill(marker);
  await page.getByLabel('保存到过去').click();
  await expect(page.locator('.past-record').filter({ hasText: marker })).toBeVisible();
  return key;
}
async function settings(page: Page) {
  await nav(page, /^分身/).click();
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(page.getByTestId('avatar-data-model-center')).toBeVisible();
}
async function rejectOld(page: Page) {
  await page.getByTestId('space-pass').fill(pass);
  await page.getByTestId('space-submit').click();
  await expect(page.getByRole('alert')).toContainText('口令');
  await expect(nav(page, /现在/)).toHaveCount(0);
}
test.describe('私人空间', () => {
  test.setTimeout(100_000);
  test('创建页在短窄屏完整显示，输入框与提交按钮对齐', async ({ page }) => {
    await page.setViewportSize({ width: 290, height: 526 });
    await page.goto('/now');
    await page.getByTestId('space-repeat').waitFor();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('.space-heading p')).toHaveCount(0);
    const input = (await page.getByTestId('space-pass').boundingBox())!;
    const submit = (await page.getByTestId('space-submit').boundingBox())!;
    expect(input.x).toBeCloseTo(submit.x);
    expect(input.width).toBeCloseTo(submit.width);
    expect(input.height).toBeGreaterThanOrEqual(44);
    await expect(page.locator('.space-links')).toBeInViewport({ ratio: 1 });
  });

  for (const language of ['zh', 'en']) {
    test('密令有效反馈在窄屏和桌面保持位置 ' + language, async ({ page }, info) => {
      await page.goto('/');
      await page
        .getByRole('button', { name: language === 'en' ? 'EN' : '中文', exact: true })
        .click();
      await page.getByTestId('cover-initialize').click();
      const input = page.getByTestId('space-pass');
      const repeat = page.getByTestId('space-repeat');
      const loop = page.getByTestId('passphrase-loop');
      const submit = page.getByTestId('space-submit');
      const sample = '测试春天的花开秋天的月光';
      await input.waitFor();
      await page.evaluate(() => document.fonts.ready);
      for (const [width, height] of [
        [290, 526],
        [320, 568],
        [390, 844],
        [1440, 900],
      ]) {
        await page.setViewportSize({ width, height });
        await input.clear();
        await repeat.clear();
        await expect(loop.getByRole('status')).toHaveText(language === 'en' ? /optional/ : /可选/);
        await expect(submit).toBeDisabled();
        await expect(loop.locator('.space-loop-label')).toHaveCount(6);
        await expect(page.locator('.space-links')).toBeInViewport({ ratio: 1 });
        const trigger = (await loop.getByRole('button').boundingBox())!;
        expect(Math.min(trigger.width, trigger.height)).toBeGreaterThanOrEqual(44);
        const before = (await submit.boundingBox())!;
        await page.screenshot({
          path: info.outputPath(width + '-start.png'),
          animations: 'disabled',
        });
        await input.fill(sample);
        await repeat.fill(sample);
        await expect(loop.getByRole('status')).toHaveText(
          language === 'en' ? /Requirements met/ : /符合要求/,
        );
        await expect(submit).toBeEnabled();
        const after = (await submit.boundingBox())!;
        expect(Math.abs(before.y - after.y)).toBeLessThanOrEqual(1);
        await expect(page.locator('.space-links')).toBeInViewport({ ratio: 1 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        await page.screenshot({
          path: info.outputPath(width + '-ready.png'),
          animations: 'disabled',
        });
      }
    });
  }

  test('密令长度提示支持悬停、移入提示与键盘，操作不挤动表单或提交', async ({ page }) => {
    await page.goto('/now');
    const loop = page.getByTestId('passphrase-loop');
    const length = loop.getByRole('button', { name: /密令长度/ });
    const hint = loop.getByRole('tooltip');
    const repeat = page.getByTestId('space-repeat');
    const submit = page.getByTestId('space-submit');
    await repeat.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const formPositions = () =>
      Promise.all([repeat.boundingBox(), loop.boundingBox(), submit.boundingBox()]);
    const before = await formPositions();
    await expect(hint).toBeHidden();
    await expect(length).toHaveAccessibleDescription(/至少 12 个字符/);
    await repeat.focus();
    await length.hover();
    await expect(hint).toHaveText(/至少 12 个字符，首尾空格不计/);
    await expect(repeat).toBeFocused();
    await hint.hover();
    await expect(hint).toBeVisible();
    expect(await formPositions()).toEqual(before);
    await page.mouse.move(0, 0);
    await expect(hint).toBeHidden();
    await page.getByTestId('space-pass').fill(pass);
    await repeat.fill(pass);
    await expect(submit).toBeEnabled();
    await page.keyboard.press('Tab');
    await expect(length).toBeFocused();
    await expect(hint).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(hint).toBeHidden();
    await page.keyboard.press('Enter');
    await expect(hint).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(hint).toBeHidden();
    await expect(submit).toBeFocused();
    await expect(page.getByTestId('space-key')).toHaveCount(0);
  });

  test.describe('窄屏触控', () => {
    test.use({
      hasTouch: true,
      viewport: { width: 320, height: 568 },
      contextOptions: { reducedMotion: 'reduce' },
    });
    test('轻触就近看英文长度说明，关闭后可直接输入，减少动态时仍能校验', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: 'EN', exact: true }).tap();
      await page.getByTestId('cover-initialize').tap();
      const loop = page.getByTestId('passphrase-loop');
      const length = loop.getByRole('button', { name: /Length/ });
      const tip = loop.getByRole('tooltip');
      const input = page.getByTestId('space-pass');
      const repeat = page.getByTestId('space-repeat');
      await length.tap();
      await expect(tip).toContainText('12 characters');
      await expect(tip).toBeInViewport({ ratio: 1 });
      const box = (await tip.boundingBox())!;
      const field = (await repeat.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(field.y + field.height);
      await length.tap();
      await expect(tip).toBeHidden();
      await length.tap();
      await input.tap();
      await expect(tip).toBeHidden();
      await input.fill(' abcdefghijk ');
      await expect(loop.locator('li').first()).toHaveAttribute('data-met', 'false');
      await input.fill('abcdefghijkl');
      await repeat.fill('abcdefghijkl');
      await expect(loop).toHaveAttribute('data-ready', 'true');
      await expect(page.getByTestId('space-submit')).toBeEnabled();
      expect(
        await loop.evaluate((el) =>
          el.getAnimations({ subtree: true }).some((a) => a instanceof CSSAnimation),
        ),
      ).toBe(false);
      await repeat.clear();
      await expect(loop).toHaveAttribute('data-ready', 'false');
      await expect(page.getByTestId('space-submit')).toBeDisabled();
    });
  });

  test('从首页设密，连线校验、返回和找回口令沿用同一次设置的密钥', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByTestId('cover-initialize').click();
    const input = page.getByTestId('space-pass');
    const repeat = page.getByTestId('space-repeat');
    const submit = page.getByTestId('space-submit');
    const key = page.getByTestId('space-key');
    const loop = page.getByTestId('passphrase-loop');
    const sample = 'DemoSample#29';
    await expect(input).toHaveAccessibleName('设置密令');
    await expect(repeat).toHaveAccessibleName('确认密令');
    await expect(input).toBeInViewport();
    await expect(repeat).toBeInViewport();
    await expect(page.locator('.space-panel .space-visibility')).toHaveCount(1);
    await expect(loop.locator('.space-loop-label')).toHaveText([
      '至少 12 个字符',
      '大写字母',
      '小写字母',
      '数字',
      '符号',
      '两次输入一致',
    ]);
    await expect(submit).toHaveAccessibleName('生成恢复密钥');
    await expect(submit).toBeInViewport();
    await expect(loop.locator('li[data-met="true"]')).toHaveCount(0);
    await input.fill(sample);
    await expect(loop.locator('li[data-met="true"]')).toHaveCount(5);
    const show = page.getByRole('button', { name: '显示口令', exact: true });
    const hide = page.getByRole('button', { name: '隐藏口令', exact: true });
    await expect(input).toHaveAttribute('type', 'password');
    await expect(show.locator('.lucide-eye-off')).toBeVisible();
    await show.click();
    await expect(hide.locator('.lucide-eye')).toBeVisible();
    await expect(input).toHaveAttribute('type', 'text');
    await hide.click();
    await expect(input).toHaveAttribute('type', 'password');
    await expect(show.locator('.lucide-eye-off')).toBeVisible();
    await show.click();
    await expect(input).toHaveAttribute('type', 'text');
    await expect(repeat).toHaveAttribute('type', 'password');
    await repeat.fill(sample + '错');
    await expect(show.locator('.lucide-eye-off')).toBeVisible();
    await expect(input).toHaveAttribute('type', 'password');
    await expect(page.getByRole('alert')).toContainText('不一致');
    await expect(loop).toHaveAttribute('data-ready', 'false');
    await expect(submit).toBeDisabled();
    await repeat.fill(sample);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(loop.locator('li[data-met="true"]')).toHaveCount(6);
    await expect(loop).toHaveAttribute('data-ready', 'true');
    await submit.click();
    const first = await key.innerText();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await page.getByRole('button', { name: '返回', exact: true }).click();
    await expect(input).toHaveAttribute('type', 'password');
    await submit.click();
    expect((await key.innerText()) === first).toBe(true);
    await expect(submit).toHaveAccessibleName('保存密钥并进入');
    await saveTestKey(page);
    await expect(page.getByTestId('now-page')).toBeVisible();
    await expect(page).toHaveURL(/\/now$/);
    await page.reload();
    await page.getByRole('button', { name: '忘记口令' }).click();
    await loop.getByRole('button', { name: /密令长度/ }).hover();
    await expect(loop.getByRole('tooltip')).toContainText('至少 12 个字符');
    await page.getByTestId('space-rescue').fill(first);
    await expect(loop.getByRole('tooltip')).toBeHidden();
    expect((await create(page, changed)) === first).toBe(false);
    await expect(page.getByTestId('now-page')).toBeVisible();
  });

  test('六点只反映输入特征，中文密令可直接创建和解锁', async ({ page }) => {
    await page.goto('/now');
    const sample = '测试春天的花开秋天的月光';
    const input = page.getByTestId('space-pass');
    const repeat = page.getByTestId('space-repeat');
    const submit = page.getByTestId('space-submit');
    const loop = page.getByTestId('passphrase-loop');
    await expect(loop.getByRole('status')).toContainText('字母、数字和符号均可选');
    await expect(loop.locator('li[data-optional="true"]')).toHaveCount(4);
    await input.fill('Éé５。');
    await expect(loop.locator('li[data-optional="true"][data-met="true"]')).toHaveCount(4);
    await input.fill('  VECTOR-测试春天的花开秋天的月光');
    await expect(page.getByRole('alert')).toContainText('不能以 VECTOR- 开头');
    await expect(submit).toBeDisabled();
    await input.fill('Aa1Aa1Aa1Aa1');
    await repeat.fill('Aa1Aa1Aa1Aa1');
    await expect(submit).toBeDisabled();
    await expect(page.getByRole('alert')).toContainText('4 个不同');
    await input.fill(sample);
    await repeat.fill(sample);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(loop.getByRole('status')).toHaveText('密令符合要求');
    await expect(loop.locator('li[data-optional="true"][data-met="true"]')).toHaveCount(0);
    await expect(loop.locator('li[data-met="true"] .space-loop-label')).toHaveText([
      '至少 12 个字符',
      '两次输入一致',
    ]);
    await expect(loop).toHaveAttribute('data-ready', 'true');
    await expect(submit).toBeEnabled();
    await repeat.press('Enter');
    await saveTestKey(page);
    await expect(page.getByTestId('now-page')).toBeVisible();
    await page.reload();
    await input.fill(sample);
    await input.press('Enter');
    await expect(page.getByTestId('now-page')).toBeVisible();
  });

  test('剪贴板拒绝或下载被拦截时留在原页，保存完整图片后自动进入', async ({ page }) => {
    await page.goto('/now');
    await page.getByTestId('space-pass').fill(pass);
    await page.getByTestId('space-repeat').fill(pass);
    const submit = page.getByTestId('space-submit');
    await submit.click();
    await page.evaluate(() => {
      Object.defineProperty(window, 'showSaveFilePicker', { value: undefined });
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async () => {
            throw new DOMException('Clipboard blocked', 'NotAllowedError');
          },
        },
      });
    });
    await page.getByTestId('space-copy').click();
    await expect(page.getByRole('alert')).toContainText('无法复制');
    await page.evaluate(() => {
      const stop = (e: MouseEvent) => {
        if (!(e.target instanceof HTMLAnchorElement)) return;
        e.preventDefault();
        document.removeEventListener('click', stop, true);
      };
      document.addEventListener('click', stop, true);
    });
    await submit.click();
    await expect(page.getByRole('alert')).toContainText('图片未保存');
    await expect(page.getByTestId('now-page')).toHaveCount(0);
    const downloading = page.waitForEvent('download');
    await submit.click();
    const png = await downloading;
    expect(png.suggestedFilename()).toMatch(/^VECTOR-recovery-\d{4}-\d{2}-\d{2}\.png$/);
    const image = await readFile(await png.path());
    expect(image.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(image.readUInt32BE(16)).toBe(1440);
    expect(image.readUInt32BE(20)).toBe(810);
    await png.delete();
    await expect(page.getByTestId('now-page')).toBeVisible();
    await expect(page.getByTestId('space-key')).toHaveCount(0);
  });

  test('写入前设密，密钥重置后旧口令和旧密钥均失效', async ({ page }) => {
    await page.goto('/now');
    await expect(page.getByRole('heading', { name: '创建私人空间' })).toBeVisible();
    await expect(page.locator('#now-record-text')).toHaveCount(0);
    await page.getByTestId('space-pass').fill('short');
    await page.getByTestId('space-repeat').fill('short');
    await expect(page.getByTestId('space-submit')).toBeDisabled();
    await expect(page.getByRole('alert')).toContainText('12');
    await page.getByTestId('space-repeat').press('Enter');
    await expect(page.getByTestId('space-key')).toHaveCount(0);
    await expect(page.locator('#now-record-text')).toHaveCount(0);
    const key = await start(page);
    await page.reload();
    await page.getByRole('button', { name: '忘记口令' }).click();
    await page.getByTestId('space-rescue').fill(key);
    const nextKey = await create(page, changed);
    expect(nextKey === key).toBe(false);
    await expect(page.locator('.past-record')).toContainText(marker);
    await page.reload();
    await rejectOld(page);
    await page.getByRole('button', { name: '忘记口令' }).click();
    await page.getByTestId('space-rescue').fill(key);
    await page.getByTestId('space-pass').fill(pass);
    await page.getByTestId('space-repeat').fill(pass);
    await page.getByTestId('space-submit').click();
    await expect(page.getByRole('alert')).toContainText('密钥');
    await page.reload();
    await enterPrivateSpace(page, changed);
    await expect(page.locator('.past-record')).toContainText(marker);
  });
  test('更换口令锁住其他标签页，旧凭据无法重新打开本机库', async ({ page }) => {
    await start(page);
    const other = await page.context().newPage();
    await other.goto('/past');
    await enterPrivateSpace(other, pass);
    await settings(page);
    await page.getByRole('button', { name: /隐私与数据/ }).click();
    await page.getByRole('button', { name: '更换口令' }).click();
    await page.getByLabel('当前口令', { exact: true }).fill(pass);
    await page.getByLabel('新口令', { exact: true }).fill(changed);
    await page.getByLabel('确认新口令', { exact: true }).fill(changed);
    await page.getByRole('button', { name: '下一步', exact: true }).click();
    await page.getByLabel('已单独保存新密钥').check();
    await page.getByRole('button', { name: '更新并锁定' }).click();
    await expect(other.getByTestId('space-pass')).toBeVisible();
    await rejectOld(page);
    await enterPrivateSpace(other, changed);
    await expect(other.locator('.past-record')).toContainText(marker);
  });
  test('在另一浏览器用加密文件和恢复密钥还原并使用独立口令', async ({ page, browser }, info) => {
    const key = await start(page);
    await settings(page);
    await page.getByRole('button', { name: '隐私与数据' }).click();
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: '生成备份', exact: true }).click();
    const path = info.outputPath('new-profile.json');
    await (await downloaded).saveAs(path);
    const raw = await readFile(path, 'utf8');
    expect(raw).not.toContain(key);
    expect(raw).not.toContain(marker);
    expect(raw).not.toContain(pass);
    await expect(page.getByText('备份工具')).toHaveCount(0);
    await page.getByRole('button', { name: '返回设置' }).click();
    await page.getByRole('button', { name: '隐私与数据' }).click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByText('核验下载文件').click();
    await (await chooser).setFiles(path);
    await expect(page.getByText('下载文件已核验')).toBeVisible();
    await expect(page.getByText('核验下载文件')).toHaveCount(0);
    await page.getByRole('button', { name: '返回设置' }).click();
    await expect(page.locator('#privacy-status')).toContainText('备份已核验');
    const ctx = await browser.newContext();
    try {
      const other = await ctx.newPage();
      await other.goto(new URL('/past', page.url()).href);
      await other.getByRole('button', { name: '从备份恢复' }).click();
      await other.getByLabel('选择备份文件').setInputFiles(path);
      const credential = other.getByLabel('备份时的口令或恢复密钥');
      await credential.fill(changed);
      await other.getByTestId('space-submit').click();
      await expect(other.getByRole('alert')).toBeVisible();
      await credential.fill(key);
      await other.getByTestId('space-submit').click();
      await expect(other.getByRole('heading', { name: '设置新设备口令' })).toBeVisible();
      expect(await create(other, changed)).not.toBe(key);
      await expect(other.locator('.past-record')).toContainText(marker);
      await other.reload();
      await rejectOld(other);
      await enterPrivateSpace(other, changed);
      await expect(other.locator('.past-record')).toContainText(marker);
    } finally {
      await ctx.close();
    }
  });
  test('浏览器落盘无口令、恢复密钥、正文、密钥和草稿明文，锁后禁止读取', async ({ page }) => {
    const key = await start(page);
    await nav(page, /^现在/).click();
    await page.locator('#now-record-text').fill('未提交草稿-' + marker);
    const syntheticKey = 'fixture-provider-137d641';
    await page.evaluate(async (apiKey) => {
      const path = '/features/avatar/api/avatarModel.ts';
      const { saveAvatarModel } = await import(/* @vite-ignore */ path);
      saveAvatarModel({
        baseUrl: 'https://api.example.test/v1',
        apiKey,
        model: 'example',
        endpoint: 'chat',
      });
    }, syntheticKey);
    await page.keyboard.press('Control+k');
    await page.getByText('锁定保险库', { exact: true }).click();
    await expect(page.getByTestId('space-pass')).toBeVisible();
    const audit = await page.evaluate(
      async (forbidden) => {
        const found: string[] = [];
        const scan = (data: unknown, label: string) => {
          const text = JSON.stringify(data);
          if (text && forbidden.some((v) => text.includes(v))) found.push(label);
        };
        scan({ ...localStorage }, 'local');
        scan({ ...sessionStorage }, 'session');
        let sealed = 0;
        for (const { name } of await indexedDB.databases()) {
          if (!name) continue;
          const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const req = indexedDB.open(name);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          });
          try {
            for (const store of Array.from(db.objectStoreNames)) {
              const rows = await new Promise<unknown[]>((resolve, reject) => {
                const req = db.transaction(store).objectStore(store).getAll();
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
              });
              scan(rows, name);
              if (
                name.startsWith('vector-private-') &&
                !name.endsWith('directory') &&
                store === 'keyval'
              ) {
                for (const row of rows) {
                  if (typeof row !== 'string' || !row.startsWith('vs1.')) found.push('unsealed');
                  else sealed++;
                }
              }
            }
          } finally {
            db.close();
          }
        }
        for (const name of await caches.keys()) {
          const cache = await caches.open(name);
          for (const req of await cache.keys()) {
            scan([req.url, await (await cache.match(req))?.text()], 'cache');
          }
        }
        const path = '/services/accountIdb.ts';
        const { get } = await import(/* @vite-ignore */ path);
        let blocked = false;
        try {
          await get('vector_master_vault_entries');
        } catch {
          blocked = true;
        }
        return {
          found,
          sealed,
          blocked,
          remembered: Object.keys(localStorage).some((k) => k.endsWith('.remembered.v1')),
        };
      },
      [pass, key, marker, syntheticKey],
    );
    expect(audit.found).toEqual([]);
    expect(audit.remembered).toBe(false);
    expect(audit.sealed).toBeGreaterThan(4);
    expect(audit.blocked).toBe(true);
    await enterPrivateSpace(page, pass);
    await expect(page.locator('#now-record-text')).toHaveValue('未提交草稿-' + marker);
  });
  test('休眠跨过五分钟后先遮挡再解锁，主动选择离开即锁', async ({ page }) => {
    await page.clock.install();
    await start(page);
    const visibility = async (hidden: boolean) =>
      page.evaluate((value) => {
        Object.defineProperty(document, 'hidden', { value, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    await visibility(true);
    await expect(page.locator('html')).toHaveAttribute('data-private-hidden', 'true');
    await page.clock.fastForward(301_000);
    await visibility(false);
    await expect(page.getByTestId('space-pass')).toBeVisible();
    await expect(page.locator('.past-record')).toHaveCount(0);
    await enterPrivateSpace(page, pass);
    await settings(page);
    await page.getByRole('button', { name: /隐私与数据/ }).click();
    await page.getByLabel('切换到后台立即锁定').check();
    await visibility(true);
    await expect(page.getByTestId('space-pass')).toHaveCount(1);
    await visibility(false);
    await expect(page.getByTestId('space-pass')).toBeVisible();
  });
  test('两个首次进入页面只允许一个资料库生效', async ({ page }) => {
    await page.goto('/now');
    const other = await page.context().newPage();
    await other.goto('/past');
    await expect(other.getByRole('heading', { name: '创建私人空间' })).toBeVisible();
    await create(page);
    await expect(page.locator('#now-record-text')).toBeVisible();
    await create(other, changed);
    await expect(other.getByRole('alert')).toContainText('另一页面');
    await expect(other.getByRole('heading', { name: '解锁私人空间' })).toBeVisible();
    await expect(other.getByTestId('space-key')).toHaveCount(0);
    await expect(other.getByTestId('space-pass')).toHaveValue('');
    await other.reload();
    await rejectOldWithAlternate(other);
    await enterPrivateSpace(other, pass);
  });
  test('明确清空仅处理本空间，口令与其他存储不受影响', async ({ page }) => {
    await start(page);
    await page.evaluate(() => localStorage.setItem('unrelated', 'kept'));
    await page.keyboard.press('Control+k');
    await page.getByText('清空航迹', { exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '清空当前私人空间？' });
    await dialog.getByLabel('当前口令').fill(changed);
    await dialog.getByRole('button', { name: '永久清空' }).click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await dialog.getByLabel('当前口令').fill(pass);
    await dialog.getByRole('button', { name: '永久清空' }).click();
    await expect(page.getByTestId('space-pass')).toBeVisible();
    await enterPrivateSpace(page, pass);
    await expect(page.getByTestId('past-page')).toBeVisible();
    await expect(page.locator('.past-record')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('unrelated'))).toEqual('kept');
  });
});
async function rejectOldWithAlternate(page: Page) {
  await page.getByTestId('space-pass').fill(changed);
  await page.getByTestId('space-submit').click();
  await expect(page.getByRole('alert')).toBeVisible();
}
test('媒体绑定空间、编号和元数据，拒绝密文调换及明文回退', async ({ page }) => {
  await start(page);
  const result = await page.evaluate(async () => {
    const load = (name: string) => import(/* @vite-ignore */ '/services/' + name + '.ts');
    const { getMediaBlob, putMediaBlob, listMediaBlobRecords } = await load('mediaBlobService');
    const { openMediaDatabase, MEDIA_BLOB_STORE } = await load('mediaBlobDatabase');
    const bytes = new TextEncoder().encode('synthetic-binary-data');
    await putMediaBlob('test-media', new Blob([bytes], { type: 'text/plain' }));
    const [row] = await listMediaBlobRecords();
    const db = await openMediaDatabase();
    const attempt = async (record: typeof row) => {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(MEDIA_BLOB_STORE, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        tx.objectStore(MEDIA_BLOB_STORE).put(record);
      });
      try {
        await getMediaBlob(record.blobId);
        return 'accepted';
      } catch {
        return 'rejected';
      }
    };
    try {
      const results = [await (await getMediaBlob('test-media')).text()];
      results.push(await attempt({ ...row, blobId: 'wrong-id' }));
      results.push(await attempt({ ...row, mimeType: 'image/png' }));
      results.push(await attempt({ ...row, data: bytes.buffer, encryption: undefined }));
      await (await load('accountIdb')).del('vector_master_vault_pwd_hash');
      try {
        await putMediaBlob('missing-credentials', new Blob([bytes]));
        results.push('accepted');
      } catch {
        results.push('rejected');
      }
      return results;
    } finally {
      db.close();
    }
  });
  expect(result).toEqual(['synthetic-binary-data', 'rejected', 'rejected', 'rejected', 'rejected']);
});
test('生成恢复密钥后闲置五分钟隐藏并废弃未确认的空间', async ({ page }) => {
  await page.clock.install();
  await page.goto('/now');
  await page.getByTestId('space-pass').fill(pass);
  await page.getByTestId('space-repeat').fill(pass);
  await page.getByTestId('space-submit').click();
  await expect(page.getByTestId('space-key')).toBeVisible();
  await page.clock.fastForward(301_000);
  await expect(page.getByTestId('space-key')).toHaveCount(0);
  await page.getByTestId('cover-initialize').click();
  await expect(page.getByTestId('space-repeat')).toHaveValue('');
  await expect(page.getByTestId('space-pass')).toHaveValue('');
});
