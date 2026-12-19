import { accountLocalStorage } from './accountScope';

export function pressure(usage: number, quota: number) {
  if (!Number.isFinite(quota) || quota <= 0 || !Number.isFinite(usage) || usage < 0)
    return 'unknown';
  const ratio = usage / quota;
  return ratio >= 0.95 ? 'critical' : ratio >= 0.85 ? 'high' : ratio >= 0.7 ? 'watch' : 'normal';
}
export async function storageHealth() {
  const storage = navigator.storage;
  const [persistent, estimate] = await Promise.all([
    Promise.resolve()
      .then(() => storage?.persisted?.())
      .catch(() => undefined),
    Promise.resolve()
      .then(() => storage?.estimate?.())
      .catch(() => undefined),
  ]);
  const { usage = NaN, quota = NaN } = estimate ?? {};
  return { persistent, usage, quota, level: pressure(usage, quota) };
}
export async function requestProtection(manual = false) {
  try {
    const storage = navigator.storage;
    if (!storage?.persist) return;
    if (!manual) {
      const key = 'vector:persistence-requested';
      if (accountLocalStorage.getItem(key)) return;
      accountLocalStorage.setItem(key, '1');
      if (await storage.persisted?.()) return;
    }
    await storage.persist();
  } catch {
    /* Unsupported or declined permission never prevents writing. */
  }
}
export async function checkMediaCapacity(size: number) {
  const { usage, quota, level } = await storageHealth();
  if (level === 'unknown') return;
  if (size > quota - usage) throw new Error('本机空间不足，附件未保存。请先备份并释放空间。');
  if (level === 'critical' && size >= 10 * 1024 * 1024 && size * 2 > quota - usage)
    throw new Error('可用空间不足以安全导入大附件，请先备份并释放空间。');
}

// A warning is shown once per pressure level during the current unlocked session.
export function monitorCapacity(warn: () => void) {
  let stopped = false;
  let last = '';
  const check = async () => {
    if (document.hidden) return;
    const { level } = await storageHealth();
    if (stopped || level === last) return;
    last = level;
    if (level === 'critical' || level === 'high') warn();
  };
  void check();
  const timer = window.setInterval(() => void check(), 300000);
  document.addEventListener('visibilitychange', check);
  return () => {
    stopped = true;
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', check);
  };
}
