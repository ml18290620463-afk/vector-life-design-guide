import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';

const OUT_DIR = path.resolve(process.cwd(), 'output/gemini-review');
const WIDTHS = [320, 390, 1440] as const;
const LANGUAGES = ['zh', 'en'] as const;

type Lang = (typeof LANGUAGES)[number];

const TEXT = {
  zh: {
    enter: '进入',
    tryDemo: '体验演示数据',
    past: '过去',
    now: '现在',
    future: '未来',
    avatar: '分身',
    principles: '沉淀',
    review: '回看',
    directions: '定向',
    progress: '推进',
    saveToPast: '保存到过去',
    extractPrinciple: '提炼原则',
    reopenExtract: '从试用记录提炼原则',
    writePrinciple: '写原则',
    save: '保存',
    cancel: '取消',
    bringToFuture: '带到未来',
    viewOriginal: '回看原记录',
    viewProgress: /查看推进/,
    firstDirection: /做一个帮助人回看选择的产品/,
    recordProgress: '记录',
    askInput: '向分身提问',
    send: '发送',
    exit: '退出演示',
    trialText: '今天用一页原型做完第一次试用，找到了两个关键摩擦点。',
    principleText: '先验证一个最小环节，再用真实反馈决定下一步。',
  },
  en: {
    enter: 'Enter',
    tryDemo: 'Try demo',
    past: 'Past',
    now: 'Now',
    future: 'Future',
    avatar: 'Avatar',
    principles: 'Principles',
    review: 'Review',
    directions: 'Directions',
    progress: 'Progress',
    saveToPast: 'Save to Past',
    extractPrinciple: 'Extract principle',
    reopenExtract: 'Extract principle from trial entry',
    writePrinciple: 'Write a principle',
    save: 'Save',
    cancel: 'Cancel',
    bringToFuture: 'Bring to Future',
    viewOriginal: 'View original entry',
    viewProgress: /View progress/,
    firstDirection: /Build a product for revisiting choices/,
    recordProgress: 'Record',
    askInput: 'Ask avatar',
    send: 'Send',
    exit: 'Exit demo',
    trialText: 'Tested a one-page prototype today and spotted two key friction points.',
    principleText: 'Validate one small step before deciding what comes next.',
  },
} as const;

async function ensureSingleLine(locator: Locator, label: string) {
  await expect(locator, `${label} should be visible`).toBeVisible();
  const metrics = await locator.evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const rects: DOMRect[] = [];
    let node: Node | null;
    while ((node = walker.nextNode())) {
      if (!node.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      rects.push(...Array.from(range.getClientRects()));
    }
    const lineTops = new Set(rects.map((r) => Math.round(r.top)));
    return {
      text: el.textContent?.trim() ?? '',
      rectCount: rects.length,
      lineCount: lineTops.size,
      width: Math.round(el.getBoundingClientRect().width),
      height: Math.round(el.getBoundingClientRect().height),
    };
  });
  expect(
    metrics.lineCount,
    `${label} ("${metrics.text}") wrapped across ${metrics.lineCount} lines (${metrics.width}x${metrics.height})`,
  ).toBe(1);
  expect(
    metrics.height,
    `${label} ("${metrics.text}") height ${metrics.height}px is below 44px touch target`,
  ).toBeGreaterThanOrEqual(44);
  expect(
    metrics.width,
    `${label} ("${metrics.text}") width ${metrics.width}px is below 44px touch target`,
  ).toBeGreaterThanOrEqual(44);
}

async function expectNoHorizontalOverflow(page: Page, contextLabel: string) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    overflow.scrollWidth,
    `${contextLabel}: horizontal overflow (${overflow.scrollWidth} > ${overflow.clientWidth})`,
  ).toBeLessThanOrEqual(overflow.clientWidth + 1);
}

async function enterDemo(page: Page, lang: Lang) {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('vector-private-vault-sentinel', 'untouched-private-value');
    sessionStorage.setItem('vector-private-session-sentinel', 'untouched-session-value');
  });
  const enSwitch = page.getByRole('button', { name: 'EN', exact: true });
  const zhSwitch = page.getByRole('button', { name: '中文', exact: true });
  if (lang === 'en') {
    if (await enSwitch.isVisible()) await enSwitch.click();
  } else {
    if (await zhSwitch.isVisible()) await zhSwitch.click();
  }
  const t = TEXT[lang];
  await page.getByRole('button', { name: t.enter, exact: true }).click();
  await page.getByRole('button', { name: t.tryDemo }).click();
  await expect(page.getByTestId('demo-workspace')).toBeVisible();
}

test.describe('Demo workspace quality verification', () => {
  test.beforeAll(() => {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  });

  for (const lang of LANGUAGES) {
    for (const width of WIDTHS) {
      test(`${lang} @ ${width}px: buttons, principle cancel/style, original entry focus, isolation`, async ({
        page,
      }) => {
        const height = width >= 1024 ? 900 : 844;
        await page.setViewportSize({ width, height });
        const t = TEXT[lang];
        const tag = `${lang}-${width}`;

        const consoleErrors: string[] = [];
        page.on('console', (msg) => {
          if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('pageerror', (err) => consoleErrors.push(String(err)));

        await enterDemo(page, lang);
        const demo = page.getByTestId('demo-workspace');
        await expectNoHorizontalOverflow(page, `${tag}-initial`);

        // 1. Write a trial entry in Now
        await demo.getByRole('button', { name: t.now, exact: true }).click();
        const nowInput = demo.locator('textarea');
        await nowInput.fill(t.trialText);
        await demo.getByRole('button', { name: t.saveToPast }).click();
        await expect(demo.locator('#demo-trial-entry')).toBeVisible();
        await expectNoHorizontalOverflow(page, `${tag}-past-review`);

        // 2. Open Extract principle -> Cancel returns to original entry & focuses it
        await demo.getByRole('button', { name: t.extractPrinciple }).click();
        const principleInput = demo.getByRole('textbox', { name: t.writePrinciple });
        await expect(principleInput).toBeVisible();
        await expect(demo.locator('.demo-nav')).toBeHidden();
        await demo.getByRole('button', { name: t.cancel }).click();
        await expect(principleInput).toBeHidden();
        await expect(demo.locator('.demo-nav')).toBeVisible();
        await expect(demo.getByTestId('demo-extracted-principle')).toHaveCount(0);
        const trialAfterCancel = demo.locator('#demo-trial-entry');
        await expect(trialAfterCancel).toBeVisible();
        await expect(trialAfterCancel).toHaveAttribute('data-highlighted', 'true');
        await expect(trialAfterCancel).toBeFocused();

        // 2b. Reopen and press Escape -> also returns to original entry & focuses it
        await demo.getByRole('button', { name: t.extractPrinciple }).click();
        await expect(principleInput).toBeVisible();
        await principleInput.press('Escape');
        await expect(principleInput).toBeHidden();
        await expect(demo.getByTestId('demo-extracted-principle')).toHaveCount(0);
        await expect(trialAfterCancel).toBeVisible();
        await expect(trialAfterCancel).toHaveAttribute('data-highlighted', 'true');
        await expect(trialAfterCancel).toBeFocused();

        // 3. Reopen, save principle, verify numbering (04), divider & typography consistency
        await demo.getByRole('button', { name: t.extractPrinciple }).click();
        await expect(principleInput).toBeVisible();
        await principleInput.fill(t.principleText);
        await demo.getByRole('button', { name: t.save, exact: true }).click();

        const extracted = demo.getByTestId('demo-extracted-principle');
        await expect(extracted).toBeVisible();
        await expect(extracted.locator('span')).toHaveText('04');

        const styleCheck = await demo.evaluate(() => {
          const items = Array.from(document.querySelectorAll('.demo-list .demo-principle'));
          return items.map((item) => {
            const title = item.querySelector('h2')!;
            const indexEl = item.querySelector('span')!;
            const itemStyle = getComputedStyle(item);
            const titleStyle = getComputedStyle(title);
            return {
              index: indexEl.textContent?.trim(),
              borderBottomWidth: itemStyle.borderBottomWidth,
              borderBottomStyle: itemStyle.borderBottomStyle,
              fontSize: titleStyle.fontSize,
              fontWeight: titleStyle.fontWeight,
              lineHeight: titleStyle.lineHeight,
            };
          });
        });
        expect(styleCheck.length).toBe(4);
        const baseline = styleCheck[0];
        const added = styleCheck[3];
        expect(added.index).toBe('04');
        expect(added.borderBottomWidth).toBe(baseline.borderBottomWidth);
        expect(added.borderBottomStyle).toBe(baseline.borderBottomStyle);
        expect(added.fontSize).toBe(baseline.fontSize);
        expect(added.fontWeight).toBe(baseline.fontWeight);
        expect(added.lineHeight).toBe(baseline.lineHeight);
        await expectNoHorizontalOverflow(page, `${tag}-principles`);
        await page.screenshot({ path: path.join(OUT_DIR, `principles-${tag}.png`) });

        // 4. Bring to Future -> verify Record button stays single-line
        await demo.getByRole('button', { name: t.bringToFuture }).click();
        const recordBtn = demo.locator('.demo-direction-detail form .silk-button');
        await ensureSingleLine(recordBtn, `${tag} future Record button`);
        await expect(demo.locator('.demo-nav')).toBeHidden();
        await expectNoHorizontalOverflow(page, `${tag}-future-progress`);
        await page.screenshot({ path: path.join(OUT_DIR, `future-progress-${tag}.png`) });

        // 5. View original entry -> locates, highlights & focuses #demo-trial-entry
        await demo.getByRole('button', { name: t.viewOriginal }).click();
        const trialEntry = demo.locator('#demo-trial-entry');
        await expect(trialEntry).toBeVisible();
        await expect(demo.locator('.demo-nav')).toBeVisible();
        await expect(trialEntry).toHaveAttribute('data-highlighted', 'true');
        await expect(trialEntry).toBeFocused();
        const inView = await trialEntry.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          return rect.top >= -2 && rect.bottom <= window.innerHeight + 2;
        });
        expect(inView, `${tag}: original trial entry should be scrolled into view`).toBe(true);
        await page.screenshot({ path: path.join(OUT_DIR, `original-entry-${tag}.png`) });

        // 6. Avatar Send button stays single-line
        await demo.getByRole('button', { name: t.avatar, exact: true }).click();
        const sendBtn = demo.locator('.demo-chat-form .silk-button');
        await ensureSingleLine(sendBtn, `${tag} avatar Send button`);
        await expectNoHorizontalOverflow(page, `${tag}-avatar`);
        await page.screenshot({ path: path.join(OUT_DIR, `avatar-${tag}.png`) });

        // 7. Exit demo & verify private space storage is untouched
        const beforeKeys = await page.evaluate(() => ({
          local: Object.keys(localStorage).sort(),
          session: Object.keys(sessionStorage).sort(),
        }));
        await demo.getByRole('button', { name: t.exit }).click();
        await expect(demo).toBeHidden();
        const afterExit = await page.evaluate(() => ({
          localSentinel: localStorage.getItem('vector-private-vault-sentinel'),
          sessionSentinel: sessionStorage.getItem('vector-private-session-sentinel'),
          localKeys: Object.keys(localStorage).sort(),
          sessionKeys: Object.keys(sessionStorage).sort(),
        }));
        expect(afterExit.localSentinel).toBe('untouched-private-value');
        expect(afterExit.sessionSentinel).toBe('untouched-session-value');
        expect(afterExit.localKeys).toEqual(beforeKeys.local);
        expect(afterExit.sessionKeys).toEqual(beforeKeys.session);
        expect(consoleErrors, `${tag} console errors`).toEqual([]);
      });
    }
  }
});
