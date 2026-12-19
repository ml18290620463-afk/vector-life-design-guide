import { IllustrationTransition, type PreviousIllustration } from './silk/illustrationTransition';
import { CharmeuseSilkBackdrop } from './CharmeuseSilkBackdrop';
import { Suspense, useEffect, useLayoutEffect, useRef, type FC, type ReactNode } from 'react';
import type { MobileMainTab } from '../features/mobile/types';
import type { Language } from '../types';
import { getMainModules } from '../features/mobile/mainModules';
import { MobileMainNav } from '../features/mobile/MobileMainNav';
import { DesktopMainNav } from './DesktopMainNav';

/** Keep the active tab and main navigation available while a module loads. */
export function ModuleContent({ children, language }: { children: ReactNode; language: Language }) {
  return (
    <Suspense
      fallback={
        <div role="status" className="module-loading">
          {language === 'zh' ? '正在打开…' : 'Opening…'}
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

const MOBILE_TAB_ORDER: MobileMainTab[] = ['past', 'now', 'future', 'avatar'];

function useMobileTransition(activeTab: MobileMainTab, mobile: boolean) {
  const previousTabRef = useRef(activeTab);
  const previousIndex = MOBILE_TAB_ORDER.indexOf(previousTabRef.current);
  const activeIndex = MOBILE_TAB_ORDER.indexOf(activeTab);
  const transitionDirection = activeIndex >= previousIndex ? 'forward' : 'back';

  useEffect(() => {
    previousTabRef.current = activeTab;
  }, [activeTab]);

  // Keep the mobile type scale in place while another tab restores its scroll offset.
  useLayoutEffect(() => {
    if (!mobile) return;
    const root = document.documentElement;
    const body = document.body;

    root.classList.add('mobile-product-active');
    body.classList.add('mobile-product-active');

    return () => {
      root.classList.remove('mobile-product-active');
      body.classList.remove('mobile-product-active');
    };
  }, [mobile]);

  useLayoutEffect(() => {
    if (!mobile) return;
    const { documentElement: root, body } = document;
    root.dataset.mobileProductTab = activeTab;
    body.dataset.mobileProductTab = activeTab;
    return () => {
      delete root.dataset.mobileProductTab;
      delete body.dataset.mobileProductTab;
    };
  }, [activeTab, mobile]);

  return transitionDirection;
}

type AppPageFrameProps = {
  mobileShell?: boolean;
  children: ReactNode;
  variant?: 'default' | 'now' | 'avatar';
  className?: string;
  activeTab: MobileMainTab;
  language: Language;
  onNavigate: (tab: MobileMainTab) => void;
  onNavigateIntent?: (tab: MobileMainTab) => void;
};

export const AppPageFrame: FC<AppPageFrameProps> = ({
  children,
  variant = 'default',
  className = '',
  activeTab,
  language,
  mobileShell = false,
  onNavigate,
  onNavigateIntent,
}) => {
  const illustration = useRef<PreviousIllustration | null>(null);
  const direction = useMobileTransition(activeTab, mobileShell);
  // Now and Avatar already supply a main element. Past and Future use this
  // shared stage as their main landmark, with the title inside it.
  const stageIsMain = activeTab === 'past' || activeTab === 'future';
  const HeadingContainer = stageIsMain ? 'div' : 'header';
  const desktopClass = [
    'desktop-main-module-frame',
    'v-shell',
    'app-page-transition',
    variant === 'now' || variant === 'avatar' ? 'desktop-main-module-frame--now' : '',
    variant === 'avatar' ? 'desktop-main-module-frame--avatar' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  // Keep the module at a stable React position across viewport changes.
  // Remounting an editor here loses unsaved text, selections and open dialogs.
  return (
    <div
      className={mobileShell ? 'mobile-shell' : desktopClass}
      data-mobile-tab={mobileShell ? activeTab : undefined}
    >
      {!mobileShell && (
        <>
          <CharmeuseSilkBackdrop />
          <DesktopMainNav
            activeTab={activeTab}
            language={language}
            onNavigate={onNavigate}
            onNavigateIntent={onNavigateIntent}
          />
        </>
      )}
      <div
        key={activeTab}
        role={stageIsMain ? 'main' : undefined}
        className={mobileShell ? 'mobile-shell__stage' : 'desktop-workspace v-stage'}
        data-workspace={mobileShell ? undefined : activeTab}
        data-transition-direction={mobileShell ? undefined : direction}
      >
        <HeadingContainer
          className={
            mobileShell ? 'mobile-shell__accessible-title' : 'desktop-workspace__accessible-title'
          }
        >
          <h1>{getMainModules(language).find((item) => item.id === activeTab)?.title}</h1>
        </HeadingContainer>
        <div
          className={
            mobileShell
              ? `mobile-shell__content mobile-shell__content--${direction}`
              : 'desktop-workspace__body'
          }
          data-transition-direction={mobileShell ? direction : undefined}
        >
          <IllustrationTransition.Provider value={illustration}>
            <ModuleContent language={language}>{children}</ModuleContent>
          </IllustrationTransition.Provider>
        </div>
      </div>
      {mobileShell && (
        <MobileMainNav
          activeTab={activeTab}
          language={language}
          onTabChange={onNavigate}
          onTabIntent={onNavigateIntent}
        />
      )}
    </div>
  );
};
