import { enterPrivateSpace } from './seedHelpers';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { resetPersistentAppState, seedOnboardedApp } from './seedHelpers';

/** Audit entry, unlocked modules and editors against WCAG A/AA.
 * Keep target selectors and failure reasons in reports so regressions are actionable.
 */

const RULES_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];
const BLOCKING_IMPACTS = new Set<'serious' | 'critical'>(['serious', 'critical']);

const summarise = (violations: Awaited<ReturnType<AxeBuilder['analyze']>>['violations']) =>
  violations
    .filter((v) => v.impact && BLOCKING_IMPACTS.has(v.impact as 'serious' | 'critical'))
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.map((node) => ({ target: node.target, reason: node.failureSummary })),
    }));

test.describe('axe accessibility', () => {
  test('first-run NOW has no serious or critical violations', async ({ page }) => {
    await resetPersistentAppState(page);
    await page.getByTestId('cover-initialize').click();
    await enterPrivateSpace(page);
    await page
      .getByRole('navigation', { name: '主页面导航' })
      .getByRole('button', { name: /^现在/ })
      .click();
    await page.getByTestId('now-page').waitFor({ state: 'visible' });
    const result = await new AxeBuilder({ page }).withTags(RULES_TAGS).analyze();
    const blockers = summarise(result.violations);
    expect(blockers, JSON.stringify(blockers, null, 2)).toEqual([]);
  });

  test('the unlocked core pages and full-screen editor have no serious or critical violations', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    // Scan real, unlocked screens rather than only the entry flow. This keeps
    // the audit tied to the controls people use to record, review and plan.
    await seedOnboardedApp(page);

    const navigation = page.getByRole('navigation', { name: '主页面导航' });
    for (const [moduleName, landmark] of [
      ['现在', '[data-testid="now-page"]'],
      ['过去', '[data-testid="past-page"]'],
      ['未来', '.future-page'],
      ['分身', '[data-testid="avatar-assist-page"]'],
    ] as const) {
      await navigation.getByRole('button', { name: new RegExp(`^${moduleName}`) }).click();
      await page.locator(landmark).waitFor({ state: 'visible' });
      await page.evaluate(async () => {
        await Promise.all(
          document
            .getAnimations()
            .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
            .map((animation) => animation.finished.catch(() => undefined)),
        );
      });
      const result = await new AxeBuilder({ page }).withTags(RULES_TAGS).analyze();
      const blockers = summarise(result.violations);
      expect.soft(blockers, `${moduleName}: ${JSON.stringify(blockers, null, 2)}`).toEqual([]);
    }

    await navigation.getByRole('button', { name: /^未来/ }).click();
    await page.getByRole('button', { name: '+ 新建定向', exact: true }).click();
    await page.getByRole('dialog', { name: '新建定向' }).waitFor({ state: 'visible' });
    const editor = await new AxeBuilder({ page }).withTags(RULES_TAGS).analyze();
    const editorBlockers = summarise(editor.violations);
    expect(editorBlockers, JSON.stringify(editorBlockers, null, 2)).toEqual([]);
  });
});
