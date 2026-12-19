import type { Language } from '../types';

export function SpaceOpening({ language }: { language: Language }) {
  return (
    <div className="vector-space-opening" role="status" aria-busy="true" lang={language}>
      {language === 'zh' ? '正在打开…' : 'Opening…'}
    </div>
  );
}
