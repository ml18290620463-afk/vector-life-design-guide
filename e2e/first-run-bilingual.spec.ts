import { test, expect } from '@playwright/test';
import { enterPrivateSpace, resetPersistentAppState } from './seedHelpers';

for (const language of ['zh', 'en'] as const)
  for (const width of [1440, 390]) {
    test(`empty first run → private save → Past → reload ${language} ${width}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await resetPersistentAppState(page);
      const english = language === 'en';
      const home = page.getByTestId('vector-home');
      const demo = page.getByRole('button', { name: /^(体验演示数据|Try demo)$/i });
      const languageButtons = page.getByRole('button', { name: /^(中文|EN)$/ });
      await expect(home).toBeVisible();
      await expect(languageButtons).toHaveCount(2);
      await home.getByRole('button', { name: english ? 'EN' : '中文', exact: true }).click();
      await expect(home).toHaveAttribute('lang', english ? 'en' : 'zh-CN');
      await expect(demo).toHaveCount(0);
      await page.getByTestId('cover-initialize').click();
      await expect(
        page.getByRole('heading', { name: english ? 'Create private space' : '创建私人空间' }),
      ).toBeVisible();
      await expect(languageButtons).toHaveCount(0);
      await expect(demo).toHaveText(english ? 'Try demo' : '体验演示数据');
      await demo.click();
      await page.getByRole('button', { name: english ? 'Exit demo' : '退出演示' }).click();
      await expect(home).toHaveAttribute('lang', english ? 'en' : 'zh-CN');
      await page.getByTestId('cover-initialize').click();
      await expect(page.getByTestId('space-repeat')).toBeVisible();
      await enterPrivateSpace(page);
      await expect(page.getByTestId('now-page')).toBeVisible();
      await expect(page.locator('input[type=password]:visible')).toHaveCount(0);
      const input = page.getByLabel(english ? 'What is happening now?' : '此刻发生了什么？');
      const marker = `First real experience ${language} ${width}: I clarified the meeting goal.`;
      await input.fill(marker);
      await page.getByLabel(english ? 'Save to Past' : '保存到过去').click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByTestId('past-page')).toBeVisible();
      await expect(page.getByText(marker, { exact: true })).toBeVisible();
      await page.reload();
      await expect(
        page.getByRole('heading', { name: english ? 'Unlock private space' : '解锁私人空间' }),
      ).toBeVisible();
      await expect(languageButtons).toHaveCount(0);
      await expect(demo).toHaveText(english ? 'Try demo' : '体验演示数据');
      await enterPrivateSpace(page);
      await expect(page.getByTestId('past-page')).toBeVisible();
      await expect(page.getByText(marker, { exact: true })).toBeVisible();
      expect(await page.evaluate(() => localStorage.getItem('vector_language'))).toBe(language);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({
        path: testInfo.outputPath('first-record-persisted.png'),
        fullPage: true,
      });
    });
  }
