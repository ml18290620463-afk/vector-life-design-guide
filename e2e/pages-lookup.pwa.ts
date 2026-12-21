import { entryDetails, chooseSupplement } from './pastEntryActions';
import { expect, test } from '@playwright/test';
import { enterPrivateSpace } from './seedHelpers';

for (const zh of [true, false]) {
  test(
    '静态站分身只查已授权原文和补充，能回到来源，撤回后停止引用 ' + (zh ? 'zh' : 'en'),
    async ({ page }, info) => {
      const issues: string[] = [];
      page.on('pageerror', (e) => issues.push(e.name));
      page.context().on('request', (r) => {
        if (r.method() === 'POST' || new URL(r.url()).pathname.startsWith('/api/'))
          issues.push(new URL(r.url()).pathname);
      });
      page.on('console', (m) => {
        if (m.text() === 'blocked-provider-request') issues.push(m.text());
      });
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (e) => {
          if (e.effectiveDirective === 'connect-src') console.warn('blocked-provider-request');
        });
      });
      await page.setViewportSize(zh ? { width: 390, height: 844 } : { width: 1440, height: 900 });
      await page.goto('./', { waitUntil: 'domcontentloaded' });
      if (!zh) await page.getByRole('button', { name: 'EN', exact: true }).click();
      await page.getByTestId('cover-initialize').click();
      await enterPrivateSpace(page);
      const open = async (tab: string) => {
        await page.goto('./?page=%2F' + tab, { waitUntil: 'domcontentloaded' });
        await enterPrivateSpace(page);
      };
      const mark = zh ? '白鹭' : 'egret';
      const visible = zh ? '桥边的白鹭在晨雾中起飞。' : 'An egret took flight by the bridge.';
      const hidden = zh ? '白鹭停在私密院落。' : 'An egret in the private garden.';
      const extra = zh ? '傍晚看到了灯塔。' : 'I saw the lighthouse at sunset.';
      const record = async (text: string) => {
        await page.locator('#now-record-text').fill(text);
        await page.getByLabel(zh ? '保存到过去' : 'Save to Past').click();
        await expect(page.locator('.past-record').filter({ hasText: text })).toBeVisible();
      };
      await record(hidden);
      await open('now');
      await page.locator('.now-visibility-choice input').check();
      await record(visible);
      const detailsTrigger = entryDetails(
        page.locator('.past-record').filter({ hasText: visible }),
      );
      const dialog = page.getByRole('dialog');
      await chooseSupplement(detailsTrigger);
      await dialog.getByRole('textbox').fill(extra);
      await expect(dialog.getByRole('checkbox')).toHaveCount(0);
      await expect(dialog.locator('.supplement-access')).toBeVisible();
      await dialog.getByRole('button', { name: zh ? '保存' : 'Save', exact: true }).click();
      await expect(page.locator('.past-reading .past-supplement')).toBeInViewport();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await open('avatar');
      const box = page.locator('.avatar-chat-textarea');
      const answers = page.locator('.now-chat-bubble:not(.is-user)');
      const ask = async (query: string, expected: string) => {
        const before = await answers.count();
        await box.fill(query);
        await expect(page.locator('.avatar-reference-capsule')).toHaveCount(0);
        await box.press('Enter');
        await expect(answers).toHaveCount(before + 1);
        await expect(answers.last()).toContainText(expected);
        await expect(page.locator('.avatar-chat-content')).not.toContainText(hidden);
        await expect(
          page.locator('.avatar-organize-trigger,.avatar-model-link,.avatar-chat-alert'),
        ).toHaveCount(0);
      };
      await expect(box).toBeVisible();
      const chatTab = page.getByRole('tab', { name: zh ? '对话' : 'Chat', exact: true });
      const memoriesTab = page.getByRole('tab', {
        name: zh ? '理解' : 'Insights',
        exact: true,
      });
      await expect(chatTab).toBeVisible();
      await memoriesTab.click();
      await expect(
        page.getByRole('searchbox', { name: zh ? '搜索记忆' : 'Search memories' }),
      ).toHaveCount(0);
      await expect(page.locator('.avatar-library__dimension-card')).toHaveCount(7);
      await chatTab.click();
      await ask(mark, visible);
      await page.screenshot({ path: info.outputPath('lookup.png'), animations: 'disabled' });
      await ask(zh ? '灯塔' : 'lighthouse', extra);
      await expect(answers.last()).toContainText(zh ? '· 补充 ·' : '· Supplement ·');
      await page.screenshot({ path: info.outputPath('supplement.png'), animations: 'disabled' });
      const source = answers.last().locator('.avatar-direct-source');
      await source.click();
      const reader = page.getByRole('dialog', { name: zh ? '原记录' : 'Original entry' });
      await expect(reader).toContainText(visible);
      await expect(reader).toContainText(extra);
      await expect(reader).not.toContainText(hidden);
      await reader.getByRole('button', { name: zh ? '返回' : 'Back' }).click();
      await expect(source).toBeVisible();
      const other = await page.context().newPage();
      await other.goto('./?page=%2Favatar', { waitUntil: 'domcontentloaded' });
      await enterPrivateSpace(other);
      const transcript = other.locator('.avatar-chat-content');
      await expect(transcript).toContainText(visible);
      await expect(transcript).toContainText(extra);
      await expect(transcript.locator('.avatar-direct-source').last()).toBeVisible();
      await page.bringToFront();
      await source.click();
      await reader.getByRole('button', { name: zh ? '可见范围' : 'Visibility' }).click();
      await reader.getByRole('button', { name: zh ? /撤回原文/ : /Revoke access/ }).click();
      await expect(reader).toHaveCount(0);
      await other.bringToFront();
      await expect(transcript).toContainText(zh ? '回复已隐藏' : 'Reply hidden');
      await expect(transcript).not.toContainText(visible);
      await expect(transcript).not.toContainText(extra);
      await expect(transcript.locator('details')).toHaveCount(0);
      await other.close();
      await open('avatar');
      await expect(box).toBeVisible();
      await expect(answers.filter({ hasText: zh ? '回复已隐藏' : 'Reply hidden' })).toHaveCount(2);
      await expect(page.locator('.avatar-chat-content')).not.toContainText(visible);
      await expect(page.locator('.avatar-chat-content')).not.toContainText(extra);
      await ask(mark, zh ? '没有匹配项' : 'No matching authorized entries');
      await page.screenshot({ path: info.outputPath('revoked.png'), animations: 'disabled' });
      await expect(page.locator('.avatar-chat-content')).not.toContainText(visible);
      await expect(page.locator('.avatar-chat-content')).not.toContainText(extra);
      await page.getByRole('button', { name: zh ? '设置' : 'Settings', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: zh ? '隐私与数据' : 'Privacy and data' }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: zh ? '配置模型' : 'Configure model' }),
      ).toHaveCount(0);
      await page.getByRole('button', { name: zh ? '返回分身' : 'Back to companion' }).click();
      await expect(box).toBeVisible();
      expect(issues).toEqual([]);
    },
  );
}
