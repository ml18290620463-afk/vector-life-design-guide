import { activeSpace, dataSession, spaceLocked, spaceDatabase, spacePrefix } from './spaceSession';
/** A page owns exactly one account scope. Switching accounts requires a reload. */
let accountId: string | null = null;
let initialized = false;
export function initializeAccountScope(id: string | null) {
  if (initialized && id !== accountId) throw new Error('切换账号需要重新加载页面');
  if (id !== null && !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))
    throw new Error('账号标识无效');
  accountId = id;
  initialized = true;
}
export const currentAccountId = () => accountId;
export const accountDatabaseName = () =>
  accountId
    ? `vector-account-${accountId}`
    : dataSession()
      ? spaceDatabase(dataSession()!.slots.id)
      : 'keyval-store';
const shared = new Set([
  'vector_language',
  'vector_theme',
  'vector_theme_revision',
  'vector_motion',
  'vector_pwa_install_dismissed_at',
]);
const prefix = () =>
  accountId
    ? `vector-account:${accountId}:`
    : activeSpace()
      ? spacePrefix(activeSpace()!.slots.id)
      : '';
export const accountStorageKey = (key: string) =>
  !accountId && shared.has(key) ? key : prefix() + key;
export const accountChannelName = () =>
  accountId
    ? `vector-vault-commits:${accountId}`
    : activeSpace()
      ? `vector-space:${activeSpace()!.slots.id}`
      : 'vector-vault-commits-v1';

function storageFor(kind: 'localStorage' | 'sessionStorage'): Storage {
  return {
    getItem(key) {
      if (spaceLocked() && !shared.has(key)) return null;
      const value = window[kind].getItem(accountStorageKey(key));
      const session = activeSpace();
      if (!session || shared.has(key) || value === null) return value;
      return session.open(kind + ':' + key, value) as string;
    },
    setItem(key, value) {
      const session = shared.has(key) ? undefined : dataSession();
      window[kind].setItem(
        accountStorageKey(key),
        session ? session.seal(kind + ':' + key, String(value)) : value,
      );
    },
    removeItem(key) {
      if (spaceLocked() && !shared.has(key)) return;
      window[kind].removeItem(accountStorageKey(key));
    },
    key(index) {
      if (spaceLocked()) return null;
      const keys = Object.keys(window[kind]).filter((key) => key.startsWith(accountStorageKey('')));
      return keys[index]?.slice(accountStorageKey('').length) ?? null;
    },
    get length() {
      if (spaceLocked()) return 0;
      return Object.keys(window[kind]).filter((key) => key.startsWith(accountStorageKey('')))
        .length;
    },
    clear() {
      const keys = Array.from({ length: this.length }, (_, index) => this.key(index));
      keys.forEach((key) => {
        if (key !== null) this.removeItem(key);
      });
    },
  };
}
export const accountLocalStorage = storageFor('localStorage');
export const accountSessionStorage = storageFor('sessionStorage');
