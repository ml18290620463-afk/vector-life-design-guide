import { enterPrivateSpace } from './seedHelpers';
import { expect, test } from '@playwright/test';
import { cognition, evidenceGraph } from '../tests/fixtures/avatarOntology';
import { AVATAR_ONTOLOGY_KEY } from '../services/avatarOntologyKey';

// 过去只保留回看和沉淀。跨经历的认识及其依据由分身档案负责。
const entries = [
  '我在会议结束后写下了当时的感受与下一步。',
  '这次我先听完对方的想法，再写下自己的回应。',
  '我给这次交流留下了简短的复述，方便以后再看。',
  '在结束前，我确认了彼此都理解的安排。',
].map((content, index) => ({
  id: 'pattern-source-' + index,
  title: '沟通后的记录 ' + (index + 1),
  content,
  tags: ['事件:沟通'],
  aiVisibility: 'allowed' as const,
  isLocked: false,
  createdAt: Date.UTC(2026, 8 - index, 20),
}));

const statements = [
  '在重要沟通前，我会先分清事实与推测，再决定怎样回应。',
  '面对复杂沟通时，我正在把即时反应改为先整理再表达。',
  '遇到复杂选择时，我会先拆开约束，再决定最小可行动作。',
  '当计划被打断时，我会先保留核心节奏，再调整其余安排。',
  '面对重要关系的分歧时，我倾向于先确认彼此真正关心的部分。',
  '在高压任务前，我会通过写下顺序让注意力重新稳定下来。',
  '面对不确定的结果时，我会为自己保留一次复盘和调整的空间。',
  '当信息过多时，我会主动收窄问题，先处理最能改变局面的部分。',
  '在需要表达立场时，我会先辨认感受，再组织能够被理解的话。',
  '当行动迟迟无法开始时，我会把任务拆到今天能够完成的一步。',
];
// Deliberately store the pending items out of review order.
const pendingAt = Date.now() - 10000;
const reviewOrder = [1, 3, 9, 5, 7];
const objects = statements.map((statement, index) => {
  const id = 'pattern-' + index;
  const confirmed = index % 2 === 0;
  const timestamp = new Date(pendingAt - reviewOrder.indexOf(index) * 1000).toISOString();
  const count = index === 1 ? 4 : 2;
  const date = new Date(Date.UTC(2026, 8, 22, index)).toISOString();
  return cognition({
    id,
    lineageId: id,
    statement,
    createdAt: confirmed ? date : timestamp,
    updatedAt: confirmed ? date : timestamp,
    status: confirmed ? 'confirmed' : 'candidate',
    confirmedAt: confirmed ? date : undefined,
    evidenceGate: {
      requiresMultiSourceGate: true,
      independentExperienceCount: count,
      distinctDateCount: count,
      distinctSessionCount: 0,
      distinctUserMessageCount: 0,
      isReadyForConfirmation: true,
    },
  });
});
const graph = evidenceGraph([...objects].reverse(), entries.slice(0, 2));
graph.edges.push(...evidenceGraph([objects[1]], entries.slice(2)).edges);

for (const mode of ['mobile', 'web'] as const) {
  test('过去的多条经历在分身中可回查出处并确认认识 ' + mode, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(
      mode === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    );
    await page.goto('/avatar?preview=' + mode);
    await enterPrivateSpace(page);
    const archive = page.getByRole('tab', { name: '认识自己' });
    await archive.click();
    await page.getByText('还没有确认的认识。').waitFor();
    await page.evaluate(
      async ({ entries, graph, key }) => {
        const path = '/services/accountIdb.ts';
        const { set } = await import(path);
        await set('vector_master_vault_entries', entries);
        await set(key, graph);
      },
      { entries, graph, key: AVATAR_ONTOLOGY_KEY },
    );
    await page.reload();
    await enterPrivateSpace(page);
    await archive.click();
    const rows = page.locator('.avatar-readings > li');
    await expect(rows).toHaveCount(5);
    const first = (await rows.first().boundingBox())!;
    const second = (await rows.nth(1).boundingBox())!;
    expect(first.x).toBe(second.x);
    expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
    const library = page.locator('.avatar-library');
    await expect(library.getByText('最近确认')).toHaveCount(0);
    await expect(library.locator('.avatar-library__row')).toHaveCount(0);
    const search = library.getByRole('searchbox');
    const toggle = library.getByRole('button', { name: '搜索记忆' });
    const box = (await toggle.boundingBox())!;
    const title = (await library.locator('.avatar-readings').boundingBox())!;
    expect(box.y + box.height / 2).toBeLessThan(title.y);
    expect(Math.abs(box.x + box.width - title.x - title.width)).toBeLessThan(2);
    await page.screenshot({ path: info.outputPath('insights.png') });
    await toggle.click();
    await expect(search).toBeFocused();
    await expect(search).toHaveCSS('font-size', '14px');
    const openedTitle = await library.locator('.avatar-readings').boundingBox();
    expect(Math.abs(openedTitle!.y - title.y)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath('expanded.png'), animations: 'disabled' });
    await search.fill('分清事实');
    await expect(library.locator('.avatar-library__row')).toHaveCount(1);
    await search.press('Escape');
    await expect(toggle).toBeFocused();
    await expect(search).toHaveCount(0);
    await library.getByRole('button', { name: '搜索记忆' }).click();
    await expect(search).toBeFocused();
    await search.fill('分清事实');
    await expect(library.locator('.avatar-library__row')).toHaveCount(1);
    await search.press('Escape');
    await expect(search).toHaveCount(0);
    await expect(library.getByRole('button', { name: '搜索记忆' })).toBeFocused();
    await page.screenshot({ path: info.outputPath('judgment.png') });
    await expect(rows).toHaveCount(5);
    const detail = page.getByRole('dialog');
    await rows
      .filter({ hasText: '先分清事实与推测' })
      .getByRole('button', { name: /^管理/ })
      .click();
    await expect(detail).toContainText('已确认');
    const evidence = detail.locator('summary').filter({ hasText: '出处摘录' });
    await evidence.click();
    await expect(detail.locator('blockquote')).toHaveCount(2);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: '待确认 · 5' }).click();
    const cards = page.locator('.avatar-library__candidate');
    await expect(cards).toHaveCount(5);
    await expect(cards).toHaveText(reviewOrder.map((index) => statements[index]));
    await page.screenshot({ path: info.outputPath('pending.png') });
    const inspect = cards.getByRole('button', { name: /先整理再表达/ });
    // Opening the queue already presents its first item in a modal.
    await expect(detail.getByRole('textbox')).toHaveValue(statements[1]);
    await page.keyboard.press('Escape');
    await expect(detail).toBeHidden();
    await inspect.click();
    await expect(detail.locator('blockquote').first()).toBeHidden();
    await evidence.focus();
    await page.keyboard.press('Enter');
    await expect(detail.locator('blockquote')).toHaveCount(4);
    for (const entry of entries) await expect(detail.getByText(entry.content)).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(detail.locator('blockquote').first()).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(inspect).toBeFocused();

    const sizes =
      mode === 'mobile'
        ? [
            [320, 640],
            [390, 844],
            [430, 932],
            [844, 390],
          ]
        : [
            [1280, 900],
            [1440, 1000],
            [2048, 1100],
          ];
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      const readable = await cards.evaluateAll((nodes) =>
        nodes.every((card) => {
          const label = card.querySelector('.avatar-library__row')!;
          return (
            label.scrollWidth <= label.clientWidth + 1 &&
            card.querySelectorAll('button').length === 1 &&
            !card.querySelector('input')
          );
        }),
      );
      expect(readable).toBe(true);
    }
    await inspect.click();
    await detail.getByRole('button', { name: '让分身记住' }).click();
    await expect(cards).toHaveCount(4);
    await expect(detail.getByRole('textbox')).toHaveValue(statements[3]);
    await page.keyboard.press('Escape');
    await expect(detail).toBeHidden();
    await page.getByRole('button', { name: '返回记忆库' }).click();
    await expect(rows).toHaveCount(6);
    const stored = rows.filter({ hasText: '先整理再表达' });
    await expect(stored).not.toContainText('仅自己可见');
    await stored.getByRole('button', { name: /^管理/ }).click();
    await expect(detail).toContainText('已确认');
    await evidence.click();
    await expect(detail.locator('blockquote')).toHaveCount(4);
  });
}
