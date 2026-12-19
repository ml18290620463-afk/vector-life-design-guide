export interface SettingsSection {
  expanded: boolean;
  onToggle: () => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}

export function backupTime(time: number, language: 'zh' | 'en') {
  return new Date(time).toLocaleString(language === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
