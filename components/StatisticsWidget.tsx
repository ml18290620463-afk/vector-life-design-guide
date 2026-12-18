import React from 'react';
import { useMotionDisabled, setMotionDisabled } from '../hooks/useMotionPreference';
import { Activity } from 'lucide-react';
import { Language } from '../types';
import { TRANSLATIONS } from '../constants';
import { StatisticsIdentityCard } from './StatisticsIdentityCard';
import { StatisticsLanguageSwitch } from './StatisticsLanguageSwitch';
import { StatisticsRecoveryRow } from './StatisticsRecoveryRow';

interface StatisticsWidgetProps {
  language: Language;
  onSetLanguage: (lang: Language) => void;
  customIdentity: string;
  setCustomIdentity: (identity: string) => void;
  isUnlocked: boolean;
  setSecurityMode: (mode: 'idle' | 'setup' | 'confirm') => void;
  setIsViewingRecovery: (viewing: boolean) => void;
  passwordHash: string | null;
}

/** Identity, language, motion and recovery controls for the settings drawer. */
export const StatisticsWidget: React.FC<StatisticsWidgetProps> = ({
  language,
  onSetLanguage,
  customIdentity,
  setCustomIdentity,
  isUnlocked,
  setSecurityMode,
  setIsViewingRecovery,
  passwordHash,
}) => {
  const t = TRANSLATIONS[language];
  const motionDisabled = useMotionDisabled();

  return (
    <div className="relative rounded-2xl border p-6 space-y-6 transition-all overflow-hidden bg-white/80 border-slate-100 shadow-sm">
      {/* Decorative Corner Accents */}
      <div
        aria-hidden="true"
        className="absolute top-0 left-0 w-8 h-8 pointer-events-none border-t border-l border-cyan-200"
      />
      <div
        aria-hidden="true"
        className="absolute top-0 right-0 w-8 h-8 pointer-events-none border-t border-r border-cyan-200"
      />
      <div
        aria-hidden="true"
        className="absolute bottom-0 left-0 w-8 h-8 pointer-events-none border-b border-l border-cyan-200"
      />
      <div
        aria-hidden="true"
        className="absolute bottom-0 right-0 w-8 h-8 pointer-events-none border-b border-r border-cyan-200"
      />

      {/* Structural Scanline */}
      <div
        aria-hidden="true"
        className="absolute top-0 left-12 right-12 h-px pointer-events-none bg-gradient-to-r from-transparent via-cyan-100 to-transparent opacity-50"
      />

      <div className="flex items-center gap-2 mb-2 relative z-10">
        <span
          className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold bg-cyan-50 text-cyan-600"
          aria-hidden="true"
        >
          <Activity className="w-5 h-5" />
        </span>
        <h4 className="text-sm font-bold uppercase tracking-widest text-slate-800">
          {t.navStatus}
        </h4>
      </div>

      <div className="flex flex-col xl:flex-row gap-6">
        <StatisticsIdentityCard
          t={t}
          customIdentity={customIdentity}
          setCustomIdentity={setCustomIdentity}
          isUnlocked={isUnlocked}
          onOpenSecuritySetup={() => setSecurityMode('setup')}
        />

        <div className="pb-2">
          <StatisticsLanguageSwitch t={t} language={language} onSetLanguage={onSetLanguage} />
        </div>
      </div>

      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={motionDisabled}
          onChange={(e) => setMotionDisabled(e.target.checked)}
        />
        {language === 'zh'
          ? '关闭视觉动效（移动端自动关闭）'
          : 'Disable visual effects (automatic on mobile)'}
      </label>

      <StatisticsRecoveryRow
        t={t}
        language={language}
        passwordHash={passwordHash}
        onOpen={() => setIsViewingRecovery(true)}
      />
    </div>
  );
};
