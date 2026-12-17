import { CharmeuseSilkBackdrop } from './CharmeuseSilkBackdrop';
import { Suspense, type FC, type ReactNode } from 'react';
import type { MobileMainTab } from '../features/mobile/types';
import type { Language } from '../types';
import { getMainModules } from '../features/mobile/mainModules';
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

type AppPageFrameProps = {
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
  onNavigate,
  onNavigateIntent,
}) => (
  <div
    className={[
      'desktop-main-module-frame',
      'v-shell',
      'app-page-transition',
      variant === 'now' || variant === 'avatar' ? 'desktop-main-module-frame--now' : '',
      variant === 'avatar' ? 'desktop-main-module-frame--avatar' : '',
      className,
    ]
      .filter(Boolean)
      .join(' ')}
  >
    <CharmeuseSilkBackdrop />
    <DesktopMainNav
      activeTab={activeTab}
      language={language}
      onNavigate={onNavigate}
      onNavigateIntent={onNavigateIntent}
    />
    <div className="desktop-workspace v-stage" data-workspace={activeTab}>
      <h1 className="desktop-workspace__accessible-title">
        {getMainModules(language).find((item) => item.id === activeTab)?.title}
      </h1>
      <div className="desktop-workspace__body">
        <ModuleContent language={language}>{children}</ModuleContent>
      </div>
    </div>
  </div>
);
