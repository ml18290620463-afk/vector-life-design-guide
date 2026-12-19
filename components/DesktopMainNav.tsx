import { useSelectionTrack } from './silk/useSelectionTrack';
import { useId, type FC } from 'react';
import { SidebarResize } from './SidebarResize';
import { getMainModules } from '../features/mobile/mainModules';
import type { MobileMainTab } from '../features/mobile/types';
import type { Language } from '../types';
import sidebarBrand from '../assets/vector-sidebar.svg';
import { SilkNavIcon } from './silk/SilkNavIcons';

type DesktopMainNavProps = {
  activeTab: MobileMainTab;
  language: Language;
  onNavigate: (tab: MobileMainTab) => void;
  onNavigateIntent?: (tab: MobileMainTab) => void;
};

export const DesktopMainNav: FC<DesktopMainNavProps> = ({
  activeTab,
  language,
  onNavigate,
  onNavigateIntent,
}) => {
  const track = useSelectionTrack<HTMLDivElement>(activeTab);
  const panelId = useId();
  return (
    <nav
      className="desktop-nav-region"
      aria-label={language === 'zh' ? '主页面导航' : 'Main page navigation'}
    >
      <div id={panelId} className="desktop-main-nav v-sidebar">
        <div className="desktop-main-nav__brand">
          <img src={sidebarBrand} alt="VECTOR" width="164" height="44" />
        </div>
        <div ref={track} className="desktop-main-nav__links">
          {getMainModules(language).map(({ id, title }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                className={`desktop-main-nav__item ${isActive ? 'desktop-main-nav__item--active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onNavigate(id)}
                onMouseEnter={() => onNavigateIntent?.(id)}
                onFocus={() => onNavigateIntent?.(id)}
                onTouchStart={() => onNavigateIntent?.(id)}
              >
                <SilkNavIcon name={id} />
                <span>{title}</span>
              </button>
            );
          })}
        </div>
      </div>
      <SidebarResize language={language} panelId={panelId} />
      <span className="sr-only" id={panelId + '-keys'}>
        {language === 'zh'
          ? '左右方向键调整宽度，回车还原。'
          : 'Use the left and right arrow keys to resize. Press Enter to reset.'}
      </span>
    </nav>
  );
};
