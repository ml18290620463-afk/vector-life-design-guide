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
      const tabs = page.locator('.avatar-page-controls [role=tab]');
      await expect(tabs).toHaveText(
        zh
          ? ['对话', '认识自己', '自我洞察', '我的变化']
          : ['Chat', 'Know myself', 'Insights', 'Changes'],
      );
      await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
      await expect(
        page.getByRole('searchbox', { name: zh ? '搜索记忆' : 'Search memories' }),
      ).toHaveCount(0);
      await expect(page.locator('.avatar-library__dimension-card')).toHaveCount(0);
      await ask(zh ? '我什么时候提到过白鹭？' : 'When did I mention egret?', visible);
      await ask(mark, visible);
      await page.screenshot({ path: info.outputPath('lookup.png'), animations: 'disabled' });
      if (zh) await ask('今天提到灯塔几次？', '有 1 条已授权记录提到“灯塔”');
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
      if (zh) await expect(transcript).toContainText('有 1 条已授权记录提到“灯塔”');
      await page.bringToFront();
      await source.click();
      await reader.getByRole('button', { name: zh ? '可见范围' : 'Visibility' }).click();
      await reader.getByRole('button', { name: zh ? /撤回原文/ : /Revoke access/ }).click();
      await expect(reader).toHaveCount(0);
      await other.bringToFront();
      await expect(transcript).toContainText(zh ? '回复已隐藏' : 'Reply hidden');
      await expect(transcript).not.toContainText(visible);
      await expect(transcript).not.toContainText(extra);
      if (zh) await expect(transcript).not.toContainText('有 1 条已授权记录提到“灯塔”');
      await expect(transcript.locator('details')).toHaveCount(0);
      await other.close();
      await open('avatar');
      await expect(box).toBeVisible();
      await expect(answers.filter({ hasText: zh ? '回复已隐藏' : 'Reply hidden' })).toHaveCount(
        zh ? 4 : 3,
      );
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
      await page.getByRole('button', { name: zh ? '返回分身' : 'Back to Avatar' }).click();
      await expect(page.locator('.avatar-gear')).toBeFocused();
      await expect(box).toBeVisible();
      expect(issues).toEqual([]);
    },
  );
}

test('近七天统计、相近表达及第六条授权来源可独立核验', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await page.getByTestId('cover-initialize').click();
  await enterPrivateSpace(page);
  const open = async (tab: string) => {
    await page.goto('./?page=%2F' + tab, { waitUntil: 'domcontentloaded' });
    await enterPrivateSpace(page);
  };
  for (const text of [
    '私密散步',
    '午休散步头疼缓解',
    '没有散步',
    '傍晚散步',
    '晨起散步',
    '沿河散步',
    '下班散步',
  ]) {
    await open('now');
    await page.locator('.now-visibility-choice input').setChecked(text !== '私密散步');
    await page.locator('#now-record-text').fill(text);
    await page.getByLabel('保存到过去').click();
    await expect(page.locator('.past-record').filter({ hasText: text }).first()).toBeVisible();
  }
  await open('avatar');
  const box = page.locator('.avatar-chat-textarea');
  const answer = page.locator('.now-chat-bubble:not(.is-user)').last();
  for (const [query, expected] of [
    ['我今天散步了几次？', '今天，有 5 条'],
    ['我最近散步了几次？', '过去 7 天，有 5 条'],
    ['头痛', '相近表达「头疼」'],
    ['散步', '找到 6 条'],
  ]) {
    await box.fill(query);
    await box.press('Enter');
    await expect(answer).toContainText(expected);
  }
  await answer.locator('summary').click();
  await expect(answer.locator('li')).toHaveCount(5);
  await answer.getByRole('button', { name: '查看更多经历' }).click();
  await expect(answer.locator('li')).toHaveCount(6);
  await expect(answer).not.toContainText('私密散步');
  await answer.locator('li').last().getByRole('button').click();
  await expect(page.getByRole('dialog')).toContainText('午休散步头疼缓解');
});

test('一条来源撤权后，旧统计整体隐藏，重新统计保留另一条', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('cover-initialize').click();
  await enterPrivateSpace(page);
  const open = async (tab: string) => {
    await page.goto('./?page=%2F' + tab);
    await enterPrivateSpace(page);
  };
  for (const text of ['河边散步甲', '桥下散步乙']) {
    await open('now');
    await page.locator('.now-visibility-choice input').check();
    await page.locator('#now-record-text').fill(text);
    await page.getByLabel('保存到过去').click();
    await expect(page.locator('.past-record').filter({ hasText: text })).toBeVisible();
  }
  await open('avatar');
  const box = page.locator('.avatar-chat-textarea');
  const answers = page.locator('.now-chat-bubble:not(.is-user)');
  const ask = async (n: number) => {
    await box.fill('我今天散步了几次？');
    await box.press('Enter');
    await expect(answers.last()).toContainText('有 ' + n + ' 条已授权记录提到“散步”');
  };
  await ask(2);
  await answers.last().locator('summary').click();
  await answers.last().locator('li').first().getByRole('button').click();
  const reader = page.getByRole('dialog', { name: '原记录' });
  const remaining = (await reader.innerText()).includes('河边散步甲') ? '桥下散步乙' : '河边散步甲';
  await reader.getByRole('button', { name: '可见范围' }).click();
  await reader.getByRole('button', { name: /撤回原文/ }).click();
  await expect(reader).toHaveCount(0);
  await expect(answers.filter({ hasText: '有 2 条已授权记录' })).toHaveCount(0);
  await expect(answers.last()).toContainText('回复已隐藏');
  await open('avatar');
  await expect(answers.last()).toContainText('回复已隐藏');
  await ask(1);
  await answers.last().locator('.avatar-direct-source').click();
  await expect(reader).toContainText(remaining);
});

test('明确更正只影响新统计，原记录仍可检索', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.getByTestId('cover-initialize').click();
  await enterPrivateSpace(page);
  const open = async (tab: string) => {
    await page.goto('./?page=%2F' + tab);
    await enterPrivateSpace(page);
  };
  await open('now');
  await page.locator('.now-visibility-choice input').check();
  const original = '感觉自己焦虑了。';
  await page.locator('#now-record-text').fill(original);
  await page.getByLabel('保存到过去').click();
  await chooseSupplement(entryDetails(page.locator('.past-record').filter({ hasText: original })));
  const dialog = page.getByRole('dialog', { name: '补充经历' });
  await dialog.getByRole('textbox').fill('更正：回头看当时不是焦虑，只是太饿了。');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.locator('.past-reading .past-supplement')).toBeVisible();
  await open('avatar');
  const box = page.locator('.avatar-chat-textarea');
  const reply = page.locator('.now-chat-bubble:not(.is-user)').last();
  await box.fill('我今天焦虑了几次？');
  await box.press('Enter');
  await expect(reply).toContainText('有 0 条已授权记录');
  await box.fill('焦虑');
  await box.press('Enter');
  await expect(reply).toContainText(original);
});

for (const width of [390, 1280]) {
  test.describe('核对依据 ' + width, () => {
    test.use({ hasTouch: width === 390 });
    test('静态分身从真实录入到追问、返回及撤销 ' + width, async ({ page }) => {
      const issues: string[] = [];
      page.on('pageerror', (error) => issues.push(error.message));
      page.on('request', (r) => {
        if (r.method() === 'POST' || r.url().includes('/api/')) issues.push(r.url());
      });
      await page.setViewportSize({ width, height: 844 });
      await page.goto('./');
      await page.getByTestId('cover-initialize').click();
      await enterPrivateSpace(page);
      const open = async (tab: string) => {
        await page.goto('./?page=%2F' + tab, { waitUntil: 'domcontentloaded' });
        await enterPrivateSpace(page);
      };
      for (const [i, text] of ['我从来没独立完成过任务。', '报告是我一个人完成的。'].entries()) {
        if (i) await open('now');
        await page.locator('#now-record-text').fill(text);
        await page.locator('.now-visibility-choice input').check();
        await page.getByLabel('保存到过去').click();
        await expect(page.locator('.past-record').filter({ hasText: text })).toBeVisible();
      }
      await open('avatar');
      const view = page.getByTestId('avatar-assist-page');
      const insight = view.getByRole('tab', { name: '自我洞察' });
      await insight.click();
      const reading = view.locator('.avatar-reading');
      await expect(reading).toContainText('独立完成');
      await reading.click();
      const input = view.getByPlaceholder('问问这条判断的依据');
      await expect(input).toHaveValue('');
      await expect(view.locator('.now-chat-bubble')).toHaveCount(0);
      await expect(view).not.toContainText('我最近记录了什么');
      if (width === 390) await expect(input).not.toBeFocused();
      await view.getByRole('button', { name: '查看依据' }).click();
      const preview = view.getByRole('region', { name: '判断依据' });
      await expect(preview).toContainText('报告是我一个人完成的');
      await expect(view.locator('.now-chat-bubble')).toHaveCount(0);
      await view.getByRole('button', { name: '收起依据' }).click();
      await expect(preview).toHaveCount(0);
      await input.fill('依据是什么？');
      await view.getByRole('button', { name: '发送', exact: true }).click();
      await expect(view.getByRole('region', { name: '对话记录' })).toContainText(
        '报告是我一个人完成的',
      );
      await view.getByRole('button', { name: '返回原文' }).click();
      await expect(reading).toBeFocused();
      await page.keyboard.press('Enter');
      await view.getByRole('button', { name: '不认同', exact: true }).click();
      await expect(insight).toHaveAttribute('aria-selected', 'true');
      await expect(reading).toHaveCount(0);
      await open('avatar');
      await insight.click();
      await expect(reading).toHaveCount(0);
      await view.getByRole('button', { name: '撤销不认同' }).click();
      await expect(reading).toHaveCount(1);
      expect(issues).toEqual([]);
    });
  });
}
