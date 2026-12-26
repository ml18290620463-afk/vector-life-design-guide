import { enterPrivateSpace } from './seedHelpers';
import { expect, test } from '@playwright/test';

const WIDTHS = [320, 390, 1440] as const;

const CASES = {
  zh: {
    save: '保存',
    detailTitle: '记录详情',
    extract: '提炼原则',
    viewPrinciple: '查看原则',
    entryText: 'G4B 合成长记录：在反复犹豫之后，先把第一步缩成十分钟能完成的小动作。',
    principleText:
      '当一件重要但有阻力的事情迟迟无法启动时，先把动作缩小到十分钟内能完成的具体一步，再用真实反馈决定下一步。',
  },
  en: {
    save: 'Save',
    detailTitle: 'Entry details',
    extract: 'Extract principle',
    viewPrinciple: 'View principle',
    entryText:
      'G4B synthetic entry: after hesitating for days, shrinking the first step to ten minutes finally got me started.',
    principleText:
      'When an important task feels heavy and easy to postpone, shrink the next step to something verifiable within ten minutes before judging the whole direction.',
  },
} as const;

test.describe('G4B saved principle layout in entry detail dialog', () => {
  for (const lang of ['zh', 'en'] as const) {
    for (const width of WIDTHS) {
      test(`${lang} @ ${width}px: long saved principle stays readable and button stays reachable`, async ({
        page,
      }, info) => {
        const height = width >= 1024 ? 900 : 844;
        await page.setViewportSize({ width, height });
        const t = CASES[lang];
        await page.goto('/');
        if (lang === 'en') await page.getByRole('button', { name: 'EN', exact: true }).click();
        await page.getByTestId('cover-initialize').click();
        await enterPrivateSpace(page);
        await page.locator('#now-record-text').fill(t.entryText);
        await page.getByLabel(lang === 'zh' ? '保存到过去' : 'Save to Past').click();
        await page
          .locator('.past-record')
          .filter({ hasText: t.entryText.slice(0, 14) })
          .getByText(t.entryText.slice(0, 14))
          .first()
          .click();
        const dialog = page.getByRole('dialog', { name: t.detailTitle });
        await expect(dialog).toBeVisible();

        await dialog.getByRole('button', { name: t.extract }).click();
        const editor = page.locator('#archive-principle-text');
        if (lang === 'en') {
          await editor.fill(t.principleText);
          await expect(editor).toHaveAttribute('aria-invalid', 'true');
          await expect(page.getByRole('button', { name: t.save, exact: true })).toBeDisabled();
        }
        const text =
          lang === 'en'
            ? 'When an important task feels heavy, try one small step in ten minutes and use the result to decide what to do next.'
            : t.principleText;
        await editor.fill(text);
        await page.getByRole('button', { name: t.save, exact: true }).click();

        const block = dialog.getByTestId('past-saved-principle');
        await expect(block).toBeVisible();
        await expect(block).toContainText(text);

        const viewButton = block.getByRole('button', { name: t.viewPrinciple });
        await expect(viewButton).toBeVisible();

        const metrics = await block.evaluate((el) => {
          const textEl = el.querySelector('.past-saved-principle__text') as HTMLElement;
          const btnEl = el.querySelector('.past-saved-principle__open') as HTMLElement;
          const blockRect = el.getBoundingClientRect();
          const textRect = textEl.getBoundingClientRect();
          const btnRect = btnEl.getBoundingClientRect();
          return {
            direction: getComputedStyle(el).flexDirection,
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            blockRight: Math.round(blockRect.right),
            textWidth: Math.round(textRect.width),
            blockWidth: Math.round(blockRect.width),
            btnLayoutWidth: btnEl.offsetWidth,
            btnLayoutHeight: btnEl.offsetHeight,
            btnTop: Math.round(btnRect.top),
            textBottom: Math.round(textRect.bottom),
            btnRight: Math.round(btnRect.right),
          };
        });

        expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
        expect(metrics.btnLayoutWidth).toBeGreaterThanOrEqual(44);
        expect(metrics.btnLayoutHeight).toBeGreaterThanOrEqual(44);
        expect(metrics.btnRight).toBeLessThanOrEqual(metrics.blockRight + 2);

        if (width < 640) {
          expect(metrics.direction).toBe('column');
          expect(metrics.textWidth).toBeGreaterThanOrEqual(metrics.blockWidth - 2);
          expect(metrics.btnTop).toBeGreaterThanOrEqual(metrics.textBottom - 2);
        } else {
          expect(metrics.direction).toBe('row');
        }

        await page.screenshot({ path: info.outputPath(`saved-principle-${lang}-${width}.png`) });
        await viewButton.click();
        await expect(dialog).toBeHidden();
        await expect(page.getByTestId('past-saved-principle')).toHaveCount(0);
      });
    }
  }
});
