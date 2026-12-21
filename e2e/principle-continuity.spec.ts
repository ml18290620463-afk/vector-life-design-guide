import { expect, test } from '@playwright/test';
import { enterPrivateSpace } from './seedHelpers';

const pastPath = () => (test.info().project.name === 'github-pages' ? './?page=%2Fpast' : '/past');

for (const width of [320, 390, 1440]) {
  test('两次修订、历史回看、重新关联和整条删除后授权保持撤回 ' + width, async ({ page }, info) => {
    test.setTimeout(90000);
    const pages = info.project.name === 'github-pages';
    page.setDefaultTimeout(pages ? 30000 : 9000);
    const first = '先把第一步缩小到十五分钟。';
    const second = '先把第一步缩小到五分钟。';
    const latest = '先穿好跑鞋，再决定跑多久。';
    const progress = '恢复晨跑';
    const press = async (name: string) => page.getByRole('button', { name, exact: true }).click();
    const tab = async (name: string) => page.getByRole('tab', { name, exact: true }).click();
    const go = async (name: string) =>
      page
        .getByRole('navigation', { name: '主页面导航' })
        .getByRole('button', { name: new RegExp('^' + name) })
        .click();
    const consent = page.getByRole('checkbox', { name: '允许分身参考' });
    const input = page.locator('#archive-principle-text');
    const posts: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('/api/')) posts.push(r.url());
    });
    if (!pages) {
      await page.route('**/api/v1/avatar/model/status', (r) =>
        r.fulfill({ json: { configured: false } }),
      );
    }
    const ask = async (expected: string) => {
      await go('分身');
      const box = page.getByRole('textbox', { name: '对话内容' });
      await expect(box).toHaveAttribute('placeholder', '查找已授权的记录');
      const replies = page.locator('.now-chat-bubble:not(.is-user)');
      await box.fill('我有哪些原则？');
      const count = await replies.count();
      await press('发送');
      await expect(replies).toHaveCount(count + 1);
      await expect(replies.last()).toContainText(expected);
      if (expected !== first) {
        await expect(replies.last()).not.toContainText(/十五分钟|五分钟|跑鞋/);
        await expect(page.locator('.now-chat-list')).not.toContainText(first);
      }
    };
    const showProgress = async (text?: string) => {
      await go('未来');
      await tab('推进');
      await press(progress);
      const source = page.locator('.future-source');
      await expect(page.getByRole('textbox', { name: '更新进展' })).toBeVisible();
      await expect(source).toHaveCount(0);
      await page.locator('.future-manage').click();
      await expect(source).toHaveCount(text ? 1 : 0);
      if (text) await expect(source).toContainText(text);
      await page.keyboard.press('Escape');
    };
    const library = async () => {
      await go('过去');
      await tab('沉淀');
    };
    const change = async (from: string, to: string, evolution = false) => {
      await press('原则详情：' + from);
      await page.locator('.principle-more summary').click();
      if (await consent.isChecked()) await consent.click();
      await expect(consent).not.toBeChecked();
      await press('编辑原则：' + from);
      await input.fill(to);
      if (evolution) await page.getByLabel('记录新的变化').check();
      await expect(consent).toHaveCount(0);
      await press('保存修改');
      // The textarea can match the new wording before IndexedDB commits.
      // Navigate only after the editor has closed and the saved row is present.
      await expect(input).toHaveCount(0);
      await expect(page.locator('.principle-body')).toContainText(to);
      await press('关闭');
      await expect(
        page.locator('.principle-reading__item').getByText(to, { exact: true }),
      ).toBeVisible();
    };
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await page.goto(pastPath());
    await enterPrivateSpace(page);
    await tab('沉淀');
    await press('写原则');
    await input.fill(first);
    await page.locator('.principle-access summary').click();
    await consent.check();
    await press('保存');
    await press('原则详情：' + first);
    await page.locator('.principle-more summary').click();
    await press('带到未来：' + first);
    await press('新建推进');
    const editor = page.getByRole('dialog', { name: '新建推进' });
    await editor.getByLabel('推进名称').fill(progress);
    await editor.getByRole('button', { name: '保存' }).click();
    await expect(page.getByRole('button', { name: progress, exact: true })).toBeVisible();
    await ask(first);
    await library();
    await change(first, second);
    await showProgress(second);
    await library();
    await change(second, latest, true);
    await page.goto(pastPath());
    await enterPrivateSpace(page);
    await tab('沉淀');
    await press('原则详情：' + latest);
    await page.getByText('历史版本', { exact: true }).click();
    const history = page.locator('.principle-versions');
    for (const phrase of [first, second, '变化前', '修正前'])
      await expect(history).toContainText(phrase);
    await page.screenshot({ path: info.outputPath('history.png'), animations: 'disabled' });
    await history.getByRole('button', { name: '用此版本编辑' }).first().click();
    await expect(input).toHaveValue(second);
    await expect(page.locator('.principle-reference')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await press('放弃修改');
    await press('关闭');
    for (const action of ['取消关联', '关联推进']) {
      await press('原则详情：' + latest);
      await page.locator('.principle-more summary').click();
      await press('带到未来：' + latest);
      await press(action + ' · ' + progress);
      if (action === '取消关联') await press('确认解除');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await showProgress(action === '关联推进' ? latest : undefined);
      await library();
    }
    await ask('目前没有可供查询的原则');
    await library();
    await press('原则详情：' + latest);
    await page.locator('.principle-more summary').click();
    await press('删除原则：' + latest);
    await expect(page.getByRole('dialog', { name: '删除这条原则及所有版本？' })).toBeVisible();
    await press('确认删除');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.goto(pastPath());
    await enterPrivateSpace(page);
    await tab('沉淀');
    await expect(page.getByRole('button', { name: '写原则' })).toBeVisible();
    await expect(page.locator('.principle-reading__item')).toHaveCount(0);
    await showProgress();
    await ask('目前没有可供查询的原则');
    expect(posts).toEqual([]);
  });
}

test('跨标签撤回或删除时保留本页未提交的文字，阻止旧页面覆盖', async ({ page, context }) => {
  test.setTimeout(60000);
  await page.goto(pastPath());
  await enterPrivateSpace(page);
  const original = '先走五分钟';
  const other = await context.newPage();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const second = (name: string) => other.getByRole('button', { name, exact: true });
  const box = page.locator('#archive-principle-text');
  await page.getByRole('tab', { name: '沉淀' }).click();
  await button('写原则').click();
  await box.fill(original);
  await page.locator('.principle-access summary').click();
  await page.getByRole('checkbox', { name: '允许分身参考' }).check();
  await button('保存').click();
  await button('原则详情：' + original).click();
  await button('编辑原则：' + original).click();
  const draft = '下周走十分钟';
  await box.fill(draft);
  await other.goto(pastPath());
  await enterPrivateSpace(other);
  await other.getByRole('tab', { name: '沉淀' }).click();
  await second('原则详情：' + original).click();
  await other.locator('.principle-more summary').click();
  await other.getByRole('checkbox', { name: '允许分身参考' }).click();
  await expect(button('保存修改')).toBeDisabled();
  await expect(page.getByText(/已在其他页面变更/)).toBeVisible();
  await expect(box).toHaveValue(draft);
  await expect(other.locator('.principle-body')).toContainText(original);
  await second('删除原则：' + original).click();
  await second('确认删除').click();
  await expect(other.getByRole('dialog')).toHaveCount(0);
  await page.bringToFront();
  await expect(box).toHaveValue(draft);
  await expect(button('保存修改')).toBeDisabled();
  await page.keyboard.press('Escape');
  await button('放弃修改').click();
  await expect(page.locator('.principle-reading__item')).toHaveCount(0);
});
