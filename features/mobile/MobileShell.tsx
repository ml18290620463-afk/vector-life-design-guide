import type { FC, ReactNode } from 'react';
import { AppPageFrame } from '../../components/AppPageFrame';
import type { Language } from '../../types';
import type { MobileMainTab } from './types';

interface MobileShellProps {
  activeTab: MobileMainTab;
  language: Language;
  onTabChange: (tab: MobileMainTab) => void;
  onTabIntent?: (tab: MobileMainTab) => void;
  children: ReactNode;
}

export const MobileShell: FC<MobileShellProps> = ({
  activeTab,
  language,
  onTabChange,
  onTabIntent,
  children,
}) => (
  <AppPageFrame
    mobileShell
    activeTab={activeTab}
    language={language}
    onNavigate={onTabChange}
    onNavigateIntent={onTabIntent}
  >
    {children}
  </AppPageFrame>
);
