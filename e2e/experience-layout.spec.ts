import { expect, test, type Page } from '@playwright/test';

async function checkDesktopColumn(page: Page, selectors: string[], maxWidth = 896) {
  const original = page.viewportSize()!;
  for (const width of [1440, 1024, 860, 1280, 2048]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1000 : 900 });
    // The sidebar switches from 224 to 176 after the resize event reaches React.
    // Do not sample the stage and its contents on different sides of that change.
    await expect(page.locator('.v-sidebar')).toHaveCSS('width', width === 860 ? '176px' : '224px');
    await waitForLayout(page);
    const stage = (await page.locator('.v-stage').boundingBox())!;
    const expected = Math.min(maxWidth, stage.width - 2 - 2 * Math.min(48, width * 0.04));
    for (const selector of selectors) {
      const item = page.locator(selector).first();
      await expect(item).toBeVisible();
      const box = (await item.boundingBox())!;
      const left = box.x - stage.x;
      const right = stage.x + stage.width - box.x - box.width;
      expect(Math.abs(box.width - expected), selector).toBeLessThanOrEqual(2);
      expect(Math.abs(left - right), selector).toBeLessThanOrEqual(2);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.setViewportSize(original);
  await waitForLayout(page);
}

async function waitForLayout(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

async function captureStablePage(page: Page, path: string) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await waitForLayout(page);
  await page.screenshot({ path });
}

// Chromium treats route.fulfill HTML as a synthetic/public response. Grant
// this local fixture origin access to Vite HMR; retain all pageerror checks.
test.beforeEach(async ({ context, baseURL }) => {
  await context.grantPermissions(['local-network-access'], { origin: baseURL! });
});

for (const mode of ['web', 'mobile']) {
  for (const module of ['past', 'now', 'future', 'avatar']) {
    test(`${mode} ${module} layout and editor`, async ({ page }, info) => {
      await page.setViewportSize(
        mode === 'web' ? { width: 1440, height: 1000 } : { width: 390, height: 844 },
      );
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route('**/__layout*', (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: `<!doctype html><html class="light vector-force-${mode} ${mode === 'mobile' ? 'mobile-product-active' : ''}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/index.css"><link rel="stylesheet" href="/styles/app-global.css"><link rel="stylesheet" href="/styles/experiences.css"><link rel="stylesheet" href="/styles/entrance-theme.css"><link rel="stylesheet" href="/styles/design-tokens.css"><link rel="stylesheet" href="/styles/global-type.css"><link rel="stylesheet" href="/styles/vector-silk-tokens.css"><link rel="stylesheet" href="/styles/vector-silk-shell.css"></head><body><div id="root"></div><script type="module">
        import RefreshRuntime from '/@react-refresh';
        RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(type)=>type;window.__vite_plugin_react_preamble_installed__=true;
        const {default:React}=await import('/node_modules/.vite/deps/react.js');
        const {default:ReactDOM}=await import('/node_modules/.vite/deps/react-dom_client.js');
        const {MobileShell}=await import('/features/mobile/MobileShell.tsx');
        const {AppPageFrame}=await import('/components/AppPageFrame.tsx');
        const {${{ past: 'PastRepository', now: 'NowPage', future: 'FuturePage', avatar: 'AvatarChatPage' }[module]}:Module}=await import('${{ past: '/features/past/PastRepository.tsx', now: '/features/now/components/NowPage.tsx', future: '/features/future/FuturePage.tsx', avatar: '/features/avatar/components/AvatarChatPage.tsx' }[module]}');
        const noop=()=>{};
        const common={language:'zh',entries:[],pastEntries:[],principles:[],actions:[],onSelectEntry:noop,onAddPrinciple:noop,onDeletePrinciple:noop,onUpdatePrinciple:noop,onDeleteEntries:noop,draft:{text:'${module === 'now' ? '一段尚未完成的想法，留在这里继续写下去。' : ''}',materials:[],mood_tags:[],event_tags:[],record_time:'2026-09-22',display_time:'2026年9月22日',updated_at:'2026-09-22'},setDraft:noop,sending:false,onSend:async()=>true,onSaveDraft:noop,onDiscardDraft:noop,onExit:noop,onBack:noop,onOpenSettings:()=>{window.__layoutRoute='avatar-settings'},showToast:noop,mobileShell:${mode === 'mobile'},onNavigateModule:noop,launchContext:{mode:'general',source:'global'}};
        if ('${module}' === 'past') {
          common.entries = [
            {id:'past-one',title:'把注意力放回真正重要的事情',content:'今天重新安排了工作顺序，先完成最重要的一件事。'+ '减少切换后，我更能专注，也留出了休息时间。'.repeat(8),tags:['心情:平静','事件:个人成长'],createdAt:Date.parse('2026-09-22T09:30:00+08:00'),updatedAt:Date.now(),isLocked:false},
            {id:'past-two',title:'2026年9月21日18点00分',content:'和朋友散步，发现不急着寻找答案时，交流反而更自然。',tags:['关系'],createdAt:Date.parse('2026-09-21T18:00:00+08:00'),updatedAt:Date.now(),isLocked:false}
          ];
        }
        if ('${module}' === 'future') {
          const {saveDirection,setDirectionStatus}=await import('/services/futureRepository.ts');
          const originalNow=Date.now;
          try {
            for (const [title,status,day] of [['学会弹吉他','paused',1],['搬到离家人更近的地方，每周一起吃顿晚饭','completed',3],['每周跑步两次','active',6],['经营一家咖啡店','abandoned',8],['阅读计划','active',13]]) {
              Date.now=()=>new Date(2026,11,day,12).getTime();
              const direction=await saveDirection({title,aiVisibility:'private',nextStep:title==='阅读计划'?'读两页':undefined});
              if(status!=='active') await setDirectionStatus(direction.id,status);
            }
          } finally {
            Date.now=originalNow;
          }
        }
        if ('${module}' === 'avatar') {
          // Seed the maximum retained history. The screen must only mount a
          // small reading window even when a long-running conversation has
          // reached its storage limit.
          const {initializeAvatarOntology,persistAvatarOntologySession}=await import('/services/avatarOntologyStore.ts');
          const graph=await initializeAvatarOntology();
          const {ontologyPrivacyToken}=await import('/services/aiPrivacy.ts');
          const aiPrivacyToken=ontologyPrivacyToken(graph,[]);
          await persistAvatarOntologySession(graph.revision,{id:'scroll-history',mode:'general',context:common.launchContext,createdAt:1,updatedAt:2,messages:Array.from({length:600},(_,i)=>({id:'turn-'+i,aiPrivacyToken,role:i%2?'assistant':'user',type:'text',content:'历史消息 '+i+'：'+ '这是一段用于验证长对话能够完整阅读的内容。'.repeat(12),created_at:new Date(1700000000000+i*1000).toISOString()})),references:[]});
        }
        const content=React.createElement(Module,common);
        const child='${module}' === 'avatar' ? React.createElement('div',{className:'now-shell ${mode === 'mobile' ? 'now-flow--mobile-shell' : ''}'},content) : content;
        const frame=React.createElement(${mode === 'mobile' ? 'MobileShell' : 'AppPageFrame'},{variant:'${module}' === 'avatar' ? 'avatar' : ('${module}' === 'now' ? 'now' : 'default'),activeTab:'${module}',language:'zh',onNavigate:noop,onTabChange:noop},child);
        ReactDOM.createRoot(document.getElementById('root')).render(frame);
      </script></body></html>`,
        }),
      );
      await page.goto(`/__layout?preview=${mode}`);
      await expect(
        page.locator(mode === 'web' ? '.desktop-workspace' : '.mobile-shell'),
      ).toBeVisible({ timeout: 60000 });
      await expect(page.locator('h1').first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      if (mode === 'mobile' && (module === 'avatar' || module === 'now')) {
        const editor = page.locator(module === 'avatar' ? '.now-chat-input' : '.now-bottom-bar');
        await editor.scrollIntoViewIfNeeded();
        const box = await editor.boundingBox();
        const nav = await page.locator('.mobile-main-nav').boundingBox();
        expect(box!.y + box!.height).toBeLessThanOrEqual(nav!.y + 1);
      }
      if (mode === 'web' && module === 'now') {
        const card = (await page.locator('.now-card').boundingBox())!;
        const editor = (await page.locator('.now-editor textarea').boundingBox())!;
        expect(editor.width).toBeLessThanOrEqual(760);
        await checkDesktopColumn(page, ['.now-header', '.now-card']);
        // A restored draft is a continuation surface, so it has more writing
        // room than the short, first-use empty state.
        expect(card.height).toBeGreaterThanOrEqual(680);
        expect(editor.height).toBeGreaterThanOrEqual(440);
      }
      if (module === 'now') await expect(page.locator('.now-card')).toBeVisible();
      if (module === 'future') {
        await expect(page.locator('.future-page')).toBeVisible();
        await expect(page.getByRole('button', { name: '读两页' })).toBeVisible();
      }
      if (module === 'avatar') await expect(page.locator('.now-chat-list')).toBeVisible();
      if (module === 'past') await expect(page.locator('.past-record')).toHaveCount(2);
      await captureStablePage(page, info.outputPath(`${mode}-${module}.png`));
      if (module === 'past') {
        if (mode === 'web') {
          await checkDesktopColumn(page, [
            '.mobile-past-page__body',
            '.mobile-past-search-row',
            '.past-record[data-long="true"]',
          ]);
          const prose = page.locator('.past-record .mobile-past-timeline__content p').first();
          expect((await prose.boundingBox())!.width).toBeLessThanOrEqual(760);
        }
        const tabs = (await page.locator('.mobile-past-page .silk-tabs').boundingBox())!;
        const bar = (await page.locator('.mobile-past-search').boundingBox())!;
        expect(bar.y - tabs.y - tabs.height).toBeGreaterThanOrEqual(mode === 'web' ? 20 : 16);
        const cards = page.locator('.past-record');
        const long = (await cards.first().boundingBox())!;
        const short = (await cards.last().boundingBox())!;
        const heading = (await cards.first().locator('.past-record__read').boundingBox())!;
        const body = (await cards
          .first()
          .locator('.mobile-past-timeline__content p')
          .first()
          .boundingBox())!;
        expect(heading.y + heading.height).toBeLessThanOrEqual(body.y);
        expect(short.x).toBeCloseTo(long.x, 0);
        if (mode === 'web') expect(short.width).toBeLessThan(long.width * 0.75);
        expect(short.width).toBeLessThanOrEqual(long.width);
        expect(short.height).toBeLessThan(long.height);
        await expect(cards).toHaveCount(2);
        await expect(page.locator('.past-record time')).toHaveCount(2);
        await expect(page.getByText('最新写入')).toHaveCount(0);
        await page.locator('.past-search-filters summary').click();
        await page.screenshot({ path: info.outputPath(`${mode}-past-filters.png`) });
        await page.locator('.past-search-filters summary').click();
        const search = page.locator('.mobile-past-search-row');
        expect((await search.boundingBox())!.y).toBeLessThan(
          (await cards.first().boundingBox())!.y,
        );
        await cards.first().getByRole('button', { name: '记录详情' }).click();
        const detail = page.getByRole('dialog', { name: '记录详情' });
        await expect(detail.locator('.past-reading__text')).toHaveText(
          await cards.first().locator('.mobile-past-timeline__content p').innerText(),
        );
        await detail.getByRole('button', { name: '关闭' }).click();
        await page.getByRole('button', { name: '选择', exact: true }).click();
        const management = page.getByRole('dialog', { name: '管理记录' });
        await expect(management.getByRole('checkbox').first()).toBeVisible();
        await page.screenshot({ path: info.outputPath(`${mode}-past-bulk.png`) });
        await management.getByRole('checkbox').first().check();
        await management.getByRole('button', { name: /删除 1 条/ }).click();
        await expect(page.getByRole('dialog', { name: /删除 1 条记录/ })).toBeVisible();
        await page.screenshot({ path: info.outputPath(`${mode}-past-delete.png`) });
        await page.getByRole('button', { name: '取消', exact: true }).click();
        await management.getByRole('button', { name: '返回回看', exact: true }).click();
        await expect(management).not.toBeVisible();
        for (const width of mode === 'mobile' ? [320, 390, 430, 768] : [1280, 1440]) {
          await page.setViewportSize({ width, height: 844 });
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          ).toBe(true);
        }
        await page.screenshot({ path: info.outputPath(mode + '-past-compact.png') });
        await page.getByRole('tab', { name: '沉淀', exact: true }).click();
        await expect(page.getByRole('button', { name: '写原则', exact: true })).toBeVisible();
        await captureStablePage(page, info.outputPath(`${mode}-principles.png`));
        await page.getByRole('button', { name: '写原则', exact: true }).click();
        const editor = page.getByRole('dialog', { name: '书写原则' });
        await expect(editor).toBeVisible();
        const bounds = (await editor.boundingBox())!;
        // Editors are standalone pages: no underlying module UI or fixed nav
        // should remain exposed while a user writes.
        expect(bounds.x).toBe(0);
        expect(bounds.y).toBe(0);
        expect(bounds.width).toBe(page.viewportSize()!.width);
        expect(bounds.height).toBe(page.viewportSize()!.height);
        await expect(page.locator('.mobile-main-nav')).toBeHidden();
        await page.screenshot({ path: info.outputPath(`${mode}-principle-editor.png`) });
        await page.getByRole('button', { name: '返回', exact: true }).click();
        await expect(editor).not.toBeVisible();
      }
      if (module === 'future') {
        await page.getByRole('tab', { name: '定向' }).click();
        if (mode === 'web') {
          await expect(page.locator('.future-list')).toHaveCount(1);
          await checkDesktopColumn(page, [
            '.future-page',
            '.future-header',
            '.future-list',
            '.future-direction',
          ]);
        }
        await page.getByRole('button', { name: '+ 新建定向' }).click();
        await expect(page.getByRole('dialog', { name: '新建定向' })).toBeVisible();
        const bounds = (await page.getByRole('dialog').boundingBox())!;
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
        expect(
          await page.getByRole('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
        await page.screenshot({ path: info.outputPath(`${mode}-future-editor.png`) });
        const directionEditor = page.getByRole('dialog', { name: '新建定向' });
        await expect(directionEditor.getByRole('textbox', { name: '定向' })).toBeVisible();
        await expect(directionEditor.getByRole('textbox', { name: '初衷（选填）' })).toBeVisible();
        await expect(directionEditor.getByRole('switch')).toHaveCount(0);
        await directionEditor.getByRole('button', { name: '取消', exact: true }).click();
        await expect(directionEditor).toBeHidden();
        await page.getByRole('tab', { name: '定向', exact: true }).click();
        await expect(page.locator('.future-list h2')).toHaveCount(0);
        await expect(page.locator('.future-list time')).toHaveText([
          '2026.12.13',
          '2026.12.08',
          '2026.12.06',
          '2026.12.03',
          '2026.12.01',
        ]);
        const title = page.locator('.future-direction-title > span').first();
        const date = page.locator('.future-direction-title time').first();
        await expect(title).toHaveCSS('font-size', mode === 'mobile' ? '14px' : '15px');
        await expect(title).toHaveCSS('font-weight', '400');
        await expect(date).toHaveCSS('font-size', '12px');
        await expect(date).toHaveCSS('font-weight', '400');
        const badges = page.locator('.future-list .future-status');
        await expect(badges.first()).toHaveCSS('font-size', '12px');
        await expect(badges).toHaveText(['进行中', '已放弃', '进行中', '已完成', '已暂停']);
        await captureStablePage(page, info.outputPath(`${mode}-future-statuses.png`));
        const filter = page.getByRole('combobox', { name: '按状态筛选' });
        for (const [status, labels] of [
          ['active', ['进行中', '进行中']],
          ['completed', ['已完成']],
          ['paused', ['已暂停']],
          ['abandoned', ['已放弃']],
        ] as const) {
          await filter.selectOption(status);
          await expect(badges).toHaveText([...labels]);
        }
        await filter.selectOption('all');
        await expect(badges).toHaveCount(5);
        await page.getByRole('tab', { name: '推进' }).click();
        if (mode === 'web') await checkDesktopColumn(page, ['.future-progress-action']);
        await captureStablePage(page, info.outputPath(mode + '-future-progress.png'));
      }
      if (module === 'now') {
        await page.getByRole('button', { name: '清空草稿' }).click();
        await expect(page.getByRole('dialog', { name: '清空草稿？' })).toBeVisible();
        await page.screenshot({ path: info.outputPath(`${mode}-now-clear.png`) });
        await page.getByRole('button', { name: '继续编辑' }).click();
      }
      if (module === 'avatar') {
        await expect(page.locator('.avatar-model-link')).toHaveCount(0);
        if (mode === 'web') {
          const pageShell = page.locator('.now-page.avatar-guide-page');
          const controls = page.locator('.avatar-page-controls');
          const content = page.locator('.avatar-chat-content');
          const composer = page.locator('.now-chat-input');
          const baselineShell = (await pageShell.boundingBox())!;
          const baselineControls = (await controls.boundingBox())!;
          const baselineContent = (await content.boundingBox())!;
          const baselineComposer = (await composer.boundingBox())!;
          // The controls form a horizontal header above the chat content.
          // Allow one pixel for browser rounding at 1440px.
          await checkDesktopColumn(
            page,
            ['.now-page.avatar-guide-page', '.avatar-page-controls', '.avatar-chat-content'],
            960,
          );
          expect(baselineControls.y + baselineControls.height).toBeLessThanOrEqual(
            baselineContent.y + 1,
          );
          expect(baselineControls.x).toBeGreaterThanOrEqual(baselineShell.x - 1);
          expect(baselineControls.x + baselineControls.width).toBeLessThanOrEqual(
            baselineShell.x + baselineShell.width + 1,
          );
          expect(baselineContent.width).toBeGreaterThanOrEqual(700);
          expect(baselineComposer.width).toBeGreaterThanOrEqual(600);
          expect(baselineComposer.x).toBeGreaterThanOrEqual(baselineContent.x);
          expect(baselineComposer.x + baselineComposer.width).toBeLessThanOrEqual(
            baselineContent.x + baselineContent.width + 1,
          );

          await page.setViewportSize({ width: 2048, height: 900 });
          await expect(content).toBeVisible();
          const wideContent = (await content.boundingBox())!;
          const wideComposer = (await composer.boundingBox())!;
          expect(wideComposer.width).toBeGreaterThanOrEqual(860);
          expect(wideComposer.x + wideComposer.width).toBeLessThanOrEqual(
            wideContent.x + wideContent.width + 1,
          );
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          ).toBe(true);
          await page.setViewportSize({ width: 1440, height: 1000 });
        }
        const list = page.locator('.now-chat-list');
        const composer = page.locator('.now-chat-input');
        await expect(page.getByText('历史消息 599：', { exact: false })).toBeAttached();
        // Long conversations only mount the most recent window. This keeps
        // typing and scrolling responsive without losing stored history.
        await expect(list.locator('.now-chat-bubble')).toHaveCount(60);
        const earlier = page.getByRole('button', { name: '查看更早消息 (540)' });
        await expect(earlier).toBeVisible();
        await earlier.click();
        await expect(page.getByText('历史消息 539：', { exact: false })).toBeAttached();
        await expect(list.locator('.now-chat-bubble')).toHaveCount(120);
        const sizes = await list.evaluate((el) => ({
          height: el.clientHeight,
          total: el.scrollHeight,
        }));
        expect(sizes.height).toBeGreaterThan(80);
        expect(sizes.total).toBeGreaterThan(sizes.height * 2);
        const before = await composer.boundingBox();
        expect(before!.y + before!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
        await list.evaluate((el) => {
          el.scrollTop = 0;
        });
        await expect(page.getByText('历史消息 480：', { exact: false })).toBeInViewport();
        await list.hover();
        await page.mouse.wheel(0, 500);
        await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
        await list.evaluate((el) => {
          el.scrollTop = el.scrollHeight;
        });
        await expect(page.getByText('历史消息 599：', { exact: false })).toBeInViewport();
        expect((await composer.boundingBox())!.y).toBeCloseTo(before!.y, 0);

        // Resizing must keep the composer visible and history independently scrollable.
        for (const viewport of mode === 'web'
          ? [
              { width: 1280, height: 720 },
              { width: 1024, height: 600 },
            ]
          : [
              { width: 320, height: 568 },
              { width: 430, height: 932 },
              { width: 844, height: 390 },
            ]) {
          await page.setViewportSize(viewport);
          await expect
            .poll(async () => {
              const box = await composer.boundingBox();
              return box!.y >= 0 && box!.y + box!.height <= viewport.height;
            })
            .toBe(true);
          expect(
            await list.evaluate((el) => el.clientHeight > 40 && el.scrollHeight > el.clientHeight),
          ).toBe(true);
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          ).toBe(true);
          await list.evaluate((el) => {
            el.scrollTop = 0;
          });
          await expect(page.getByText('历史消息 480：', { exact: false })).toBeInViewport();
        }
        await page.setViewportSize(
          mode === 'web' ? { width: 1440, height: 1000 } : { width: 390, height: 844 },
        );

        await page.getByRole('tab', { name: '认识自己', exact: true }).click();
        await expect(
          page.locator('.avatar-readings, .avatar-library__empty').first(),
        ).toBeVisible();
        await page.screenshot({ path: info.outputPath(`${mode}-archive.png`) });
        await page.getByRole('tab', { name: '自我洞察' }).click();
        await page.screenshot({ path: info.outputPath(`${mode}-archive-patterns.png`) });
        await page.getByRole('tab', { name: '我的变化', exact: true }).click();
        await page.screenshot({ path: info.outputPath(`${mode}-archive-changes.png`) });
        await page.getByRole('button', { name: '设置', exact: true }).click();
        await expect
          .poll(() =>
            page.evaluate(() => (window as Window & { __layoutRoute?: string }).__layoutRoute),
          )
          .toBe('avatar-settings');
      }
      expect(errors).toEqual([]);
    });
  }
}
