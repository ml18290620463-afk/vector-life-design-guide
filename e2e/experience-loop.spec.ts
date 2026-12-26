import { expect, test, type Page } from '@playwright/test';
import { enterPrivateSpace } from './seedHelpers';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const go = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: '主页面导航' })
    .getByRole('button', { name: new RegExp('^' + name) })
    .click();
async function expectIllustration(page: Page, shape: string) {
  const art = page.locator('canvas[data-silk-illustration="' + shape + '"]');
  await expect(art).toBeVisible();
  await expect(art).toHaveAttribute('aria-hidden', 'true');
  const dimensions = await art.evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas;
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
    return {
      width: canvas.clientWidth,
      painted: pixels.some((value, index) => index % 4 === 3 && value > 0),
    };
  });
  expect(dimensions.width).toBeLessThanOrEqual(shape === 'avatar' ? 112 : 152);
  expect(dimensions.painted).toBe(true);
}

const record = '审核提交前先和对方核对了日期。';
const principle = '约定时间先确认日期';
const progress = '准备第一次访谈';

for (const width of [320, 390, 1440]) {
  test(
    '从原则直接新建私密推进，稍后补定向，回到过去不串联来源 ' + width,
    async ({ page }, info) => {
      test.setTimeout(60000);
      await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
      const capture = async (state: string) => {
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        ).toBeLessThanOrEqual(0);
        await page.screenshot({ path: info.outputPath(state + '.png'), animations: 'disabled' });
      };
      const press = (name: string) => button(page, name).click();
      await page.goto('/now');
      await enterPrivateSpace(page);
      await page.locator('#now-record-text').fill(record);
      await press('保存到过去');
      const item = page.locator('.past-record');
      await expect(item).toBeVisible();
      await expect(item.getByRole('button', { name: /补充|提炼|更多/ })).toHaveCount(0);
      await capture('entry');
      await item.getByText(record, { exact: true }).click();
      const details = page.getByRole('dialog', { name: '记录详情' });
      await expect(details).toContainText(record);
      await expect(details.getByRole('textbox')).toHaveCount(0);
      if (width <= 640) {
        await expect
          .poll(() => details.boundingBox())
          .toEqual({
            x: 0,
            y: 0,
            width,
            height: width === 320 ? 568 : 844,
          });
      }
      await capture('detail');
      await page.keyboard.press('Escape');
      await expect(details).toHaveCount(0);
      await expect(item.getByRole('button', { name: '记录详情' })).toBeFocused();
      await item.getByText(record, { exact: true }).click();
      const extract = details.getByRole('button', { name: '提炼原则' });
      await expect(extract).toHaveText('提炼原则');
      const hitArea = await extract.boundingBox();
      expect(Math.min(hitArea!.width, hitArea!.height)).toBeGreaterThanOrEqual(44);
      await extract.click();
      const summary = page.locator('.principle-source-preview summary');
      const text = page.getByRole('textbox', { name: '写下原则' });
      await expect(summary).toContainText(record);
      expect((await summary.boundingBox())!.y).toBeLessThan((await text.boundingBox())!.y);
      await text.fill(principle);
      await capture('source');
      await press('保存');
      await expect(details).toBeVisible();
      await page.keyboard.press('Escape');
      await page.getByRole('tab', { name: '沉淀' }).click();
      await press('原则详情：' + principle);
      await capture('menu');
      await page.locator('.principle-more summary').click();
      await press('带到未来：' + principle);
      await expect(button(page, '定向')).toBeVisible();
      await expect(page.getByText('关联已有推进')).toHaveCount(0);
      await capture('targets');
      await press('新建推进');
      const editor = page.getByRole('dialog', { name: '新建推进' });
      await expect(editor).toContainText(principle);
      await editor.getByLabel('推进名称').fill(progress);
      await editor.getByLabel(/目前进展如何/).fill('已经确认了三位受访者。');
      await capture('progress');
      await editor.getByRole('button', { name: '保存' }).click();
      await press(progress);
      await expect(page.locator('.future-source')).toHaveCount(0);
      await page.locator('.future-manage').click();
      await expect(page.locator('.future-source')).toContainText(principle);
      await expect(page.getByRole('button', { name: /查看原记录/ })).toBeVisible();
      await expect(page.getByRole('checkbox', { name: '允许分身参考' })).not.toBeChecked();
      const snapshot = await page.evaluate(async () => {
        const store = '/services/futureRepository.ts';
        const draft = '/services/futureDraftRepository.ts';
        const { state } = await (await import(store)).readFutureSnapshot();
        return {
          progress: state.progress,
          directions: state.directions,
          keys: Object.keys((await (await import(draft)).loadFutureDrafts()).drafts),
        };
      });
      expect(snapshot.progress).toHaveLength(1);
      expect(snapshot.progress[0].principleIds).toHaveLength(1);
      expect(snapshot.progress[0].directionIds).toEqual([]);
      expect(snapshot.directions).toEqual([]);
      expect(snapshot.keys).not.toContain(
        'v2:progress:principle:' + snapshot.progress[0].principleIds[0],
      );
      await page.keyboard.press('Escape');
      await press('关联定向');
      await page.getByRole('dialog').getByLabel('新建定向').fill('练习倾听');
      await page.getByRole('dialog').getByRole('button', { name: '保存' }).click();
      await expect(button(page, '练习倾听')).toBeVisible();
      await expect(page.locator('.future-source')).toHaveCount(0);
      await page.locator('.future-manage').click();
      await expect(page.locator('.future-source')).toContainText(principle);
      await page.keyboard.press('Escape');
      await press('进展操作');
      await press('提炼原则');

      await expect(summary).toContainText(progress);
      await text.fill('访谈前先试问一个问题');
      await press('保存');
      await expect(page.getByRole('dialog', { name: '书写原则' })).toBeHidden();
      await expect(button(page, '进展操作')).toBeVisible();
      await press('返回');
      await go(page, '过去');
      await page.getByRole('tab', { name: '沉淀' }).click();
      await press('写原则');
      await expect(summary).toHaveCount(0);
      await expect(page.getByLabel('来源记录')).toHaveValue('');
    },
  );
}

for (const width of [390, 1440]) {
  test('空白回看、沉淀与分身显示各自的引导语 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.route('**/api/v1/avatar/model/status', (route) =>
      route.fulfill({ json: { configured: false } }),
    );
    if (width === 390) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/past');
    await enterPrivateSpace(page);
    await expect(page.getByText('过去，从未真正过去。')).toBeVisible();
    await expectIllustration(page, 'review');
    await page.getByRole('tab', { name: '沉淀' }).click();
    await expect(page.getByText('经历之后，留下些什么？')).toBeVisible();
    await expectIllustration(page, 'insight');
    await go(page, '分身');
    await expect(page.getByText('从另一个角度，看见自己。')).toBeVisible();
    await expectIllustration(page, 'avatar');
    await expect(button(page, '分身模型设置')).toBeVisible();
    await expect(page.getByText(/已授权的记录可在本机查询|本机尚未连接模型/)).toHaveCount(0);
  });

  test('从原记录提炼，通过更多操作关联独立推进，可回看和取消关联 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    await page.goto('/future');
    await enterPrivateSpace(page);
    const tab = (name: string) => page.getByRole('tab', { name, exact: true });
    await tab('推进').click();
    await expect(page.getByText('行动，让可能发生。')).toBeVisible();
    await expectIllustration(page, 'progress');
    await button(page, '新建推进').click();
    await page.getByLabel('推进名称').fill(progress);
    await button(page, '保存').click();
    await expect(button(page, progress)).toBeVisible();
    await go(page, '现在');
    await page.locator('#now-record-text').fill(record);
    await page.getByLabel('保存到过去').click();
    await button(page, '记录详情').click();
    await button(page, '提炼原则').click();
    await expect(page.getByLabel('来源记录').locator('option:checked')).toContainText(record);
    const source = page.locator('.principle-source-preview');
    await source.locator('summary').click();
    await expect(source.locator('p')).toHaveText(record);
    await source.locator('summary').click();
    await page.locator('#archive-principle-text').fill(principle);
    await button(page, '保存').click();
    await expect(page.getByRole('dialog', { name: '记录详情' })).toBeVisible();
    await page.keyboard.press('Escape');
    await tab('沉淀').click();
    const choose = async (label: string) => {
      await button(page, '原则详情：' + principle).click();
      await page.locator('.principle-more summary').click();
      await button(page, '带到未来：' + principle).click();
      await button(page, label + ' · ' + progress).click();
      if (label === '取消关联') await button(page, '确认解除').click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    };
    await expect(button(page, '带到未来')).toHaveCount(0);
    await choose('关联推进');
    await page.goto('/future');
    await enterPrivateSpace(page);
    await tab('定向').click();
    await expect(page.getByText('选择，赋予时间方向。')).toBeVisible();
    await expectIllustration(page, 'direction');
    await tab('推进').click();
    await button(page, progress).click();
    await expect(page.locator('.future-source')).toHaveCount(0);
    await page.locator('.future-manage').click();
    await expect(page.locator('.future-source')).toContainText(principle);
    await page.locator('.future-source').getByRole('button').filter({ hasText: principle }).click();
    await expect(page.locator('.principle-body')).toContainText(principle);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /查看原记录/ }).click();
    await expect(page.getByText(record, { exact: true }).first()).toBeVisible();
    await page
      .getByRole('dialog', { name: '原记录' })
      .getByRole('button', { name: '返回' })
      .click();
    await expect(page.getByRole('textbox', { name: '更新进展' })).toBeVisible();
    await page.goto('/past');
    await enterPrivateSpace(page);
    await tab('沉淀').click();
    await choose('取消关联');
    await go(page, '未来');
    await tab('推进').click();
    await button(page, progress).click();
    await expect(page.getByRole('textbox', { name: '更新进展' })).toBeVisible();
    await expect(page.locator('.future-source')).toHaveCount(0);
  });
  test('演示以正式导航串联经历、原则和行动，退出不写入资料库 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.goto('/');
    await page.getByTestId('cover-initialize').click();
    await button(page, '体验演示数据').click();
    await button(page, '现在').click();
    await page.getByLabel('此刻发生了什么？').fill(record);
    await button(page, '保存到过去').click();
    await button(page, '提炼原则').click();
    await page.getByLabel('写原则').fill(principle);
    await button(page, '保存').click();
    await button(page, '带到未来').click();
    await expect(button(page, '推进')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.demo-direction-detail')).toContainText(principle);
    await page.getByLabel('记录推进').fill(progress);
    await button(page, '记录').click();
    await expect(page.locator('.demo-progress').first()).toContainText(progress);
    await button(page, '回看原记录').click();
    await expect(page.getByText(record, { exact: true })).toBeVisible();
    await button(page, '退出演示').click();
    await page.getByTestId('cover-initialize').click();
    await expect(page.getByTestId('space-repeat')).toBeVisible();
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
      record,
    );
    await enterPrivateSpace(page);
    await go(page, '过去');
    await expect(page.getByLabel('搜索记录')).toBeVisible();
    await expect(page.locator('.past-record')).toHaveCount(0);
  });
}

test('分身无需外部模型，授权前没有推荐题，授权后可查证九条样本', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/api/')) posts.push(r.url());
  });
  await page.route('**/api/v1/avatar/model/status', (route) =>
    route.fulfill({ json: { configured: false } }),
  );
  await page.goto('/avatar');
  await enterPrivateSpace(page);
  await expect(button(page, '分身模型设置')).toBeVisible();
  const local = button(page, '我最近记录了什么？');
  await expect(local).toHaveCount(0);
  const hint = page.locator('.avatar-local-records details');
  await expect(hint.locator('p')).toBeHidden();
  await hint.locator('summary').click();
  await expect(hint.locator('p')).toContainText('已授权记录');
  await expect(local).toHaveCount(0);
  await page.evaluate(async () => {
    const path = '/services/accountIdb.ts';
    const { set } = await import(/* @vite-ignore */ path);
    const records = [
      '今天上午头疼，下午又头疼了。',
      '醒来后觉得头痛。',
      '太阳穴抽痛，早点休息。',
      '今天没有头疼。',
      '朋友说他头疼。',
      '隐私样本头疼。',
      '锁定样本头疼。',
      '往年样本头疼。',
      '下午开会前不太舒服。',
    ];
    const now = Date.now();
    await set(
      'vector_master_vault_entries',
      records.map((content, i) => ({
        id: 'sample-' + i,
        content,
        title: 'Trace Record',
        createdAt: now - (i === 7 ? 430 : i + 1) * 86400000,
        tags: i === 8 ? ['身体：头疼'] : [],
        aiVisibility: i === 5 ? 'private' : 'allowed',
        isLocked: i === 6,
      })),
    );
  });
  await page.reload();
  await enterPrivateSpace(page);
  await local.click();
  const answers = page.locator('.now-chat-bubble:not(.is-user)');
  await expect(answers.last()).toContainText('今天上午头疼');
  await page
    .getByLabel('对话内容', { exact: true })
    .fill('帮我统计一下过去十个月我头疼了多少次？每次之前都发生了什么？');
  await button(page, '发送').click();
  const answer = answers.last();
  await expect(answer).toContainText('原文 1 条，仅标签 1 条');
  await expect(answer).toContainText('另有 2 条相近表达');
  await expect(answer).toContainText('没有足够的原文');
  await answer.locator('summary').filter({ hasText: '查看经历' }).click();
  await expect(answer.getByRole('button', { name: '原记录' })).toHaveCount(4);
  await expect(answer).toContainText('太阳穴抽痛');
  await expect(answer).not.toContainText(/Trace Record|朋友说|没有头疼|隐私样本|锁定样本|往年样本/);
  await answer.getByRole('button', { name: '原记录' }).first().click();
  const original = page.getByRole('dialog', { name: '原记录' });
  await expect(original).toBeVisible();
  await original.getByRole('button', { name: '返回' }).click();
  await expect(answer).toContainText('太阳穴抽痛');
  expect(posts).toEqual([]);
});

for (const width of [390, 1440])
  test('原则关联已有定向，取消解除与确认解除 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/past');
    await enterPrivateSpace(page);
    await page.evaluate(async () => {
      const module = '/services/futureRepository.ts';
      const repo = await import(module);
      await repo.saveDirection({ title: '阅读计划', aiVisibility: 'private' });
    });
    await page.getByRole('tab', { name: '沉淀' }).click();
    await button(page, '写原则').click();
    await page.locator('#archive-principle-text').fill(principle);
    await button(page, '保存').click();
    const pick = async () => {
      await button(page, '原则详情：' + principle).click();
      await page.locator('.principle-more summary').click();
      await button(page, '带到未来：' + principle).click();
      await button(page, '定向').click();
    };
    await pick();
    await button(page, '关联定向 · 阅读计划').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await go(page, '未来');
    await button(page, '阅读计划').click();
    await expect(page.locator('.future-source')).toHaveCount(0);
    await page.locator('.future-manage').click();
    await expect(page.locator('.future-source')).toContainText(principle);
    await expect(page.getByRole('combobox', { name: /阅读计划/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await button(page, '返回').click();
    await go(page, '过去');
    await page.getByRole('tab', { name: '沉淀' }).click();
    await pick();
    await button(page, '取消关联 · 阅读计划').click();
    await button(page, '取消').click();
    await button(page, '取消关联 · 阅读计划').click();
    await button(page, '确认解除').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await go(page, '未来');
    await button(page, '阅读计划').click();
    await expect(page.locator('.future-source')).toHaveCount(0);
  });

test('权限独立管理、来源按需查看、取消跨模块新建后回到原原则', async ({ page }) => {
  test.setTimeout(45000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/now');
  await enterPrivateSpace(page);
  await page.locator('#now-record-text').fill(record);
  await button(page, '保存到过去').click();
  await button(page, '记录详情').click();
  await page.locator('.entry-access-menu summary').click();
  await button(page, '可见范围').click();
  const access = page.getByRole('dialog', { name: '可见范围' });
  await expect(access.getByRole('textbox')).toHaveCount(0);
  await access.getByRole('checkbox').check();
  await button(page, '保存权限').click();
  await button(page, '提炼原则').click();
  await page.locator('#archive-principle-text').fill(principle);
  await button(page, '保存').click();
  await expect(page.locator('.past-reading')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: '沉淀' }).click();
  await button(page, '原则详情：' + principle).click();
  await expect(page.locator('.principle-body')).not.toContainText(record);
  await page.locator('.principle-more summary').click();
  await page.getByRole('button', { name: /原记录 ·/ }).click();
  await expect(page.locator('.vector-source-reader')).toContainText(record);
  await button(page, '返回').click();
  await page.locator('.principle-more summary').click();
  await button(page, '带到未来：' + principle).click();
  await button(page, '新建推进').click();
  await page
    .getByRole('dialog', { name: '新建推进' })
    .getByRole('button', { name: '取消' })
    .click();
  await expect(page.locator('.principle-body')).toContainText(principle);
});
