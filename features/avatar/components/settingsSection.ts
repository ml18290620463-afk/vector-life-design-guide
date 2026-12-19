export interface SettingsSection {
  expanded: boolean;
  onToggle: () => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}
