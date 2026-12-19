/** The public shell can only see these preferences. No data store opens until unlock. */
export interface SpaceSlots {
  format: 'vector-keyring-v1';
  id: string;
  passphrase: { salt: string; iv: string; wrapped: string };
  recovery: { salt: string; iv: string; wrapped: string };
}
export interface SpaceSession {
  readonly slots: SpaceSlots;
  readonly secret: string;
  readonly hash: string;
  readonly salt: string;
  seal: (domain: string, value: unknown) => string;
  open: (domain: string, value: unknown) => unknown;
  destroy: () => void;
}

let required = false;
let current: SpaceSession | undefined;

export const legacyCheckpoint = 'vector-prior-copy-v1';
export interface LegacyReceipt {
  fingerprint: string;
  fileHash: string;
  count: number;
}

export function requirePrivateSpace() {
  required = true;
}
export function beginSpace(session: SpaceSession) {
  if (current) throw new Error('请先锁定当前空间');
  required = true;
  current = session;
}
export function endSpace() {
  current?.destroy();
  current = undefined;
}

export const activeSpace = () => current;
export const spaceLocked = () => required && !current;
export function dataSession() {
  if (spaceLocked()) throw new Error('请先解锁私人空间');
  return current;
}
export function checkSession(expected: SpaceSession | undefined) {
  if (dataSession() !== expected) throw new Error('私人空间已锁定');
}
export const spaceDatabase = (id: string) => 'vector-private-' + id;
export const spaceLockSignal = (id: string) => spaceDatabase(id) + '-lock';
export function announceSpaceLock(id: string) {
  try {
    window.localStorage.setItem(spaceLockSignal(id), crypto.randomUUID());
  } catch {
    // Storage may be full. BroadcastChannel is the other delivery path.
  }
}
export const spacePrefix = (id: string) => spaceDatabase(id) + ':';

export function protectedValue(key: IDBValidKey, value: unknown, session = dataSession()) {
  return session && value !== undefined ? session.seal('idb:' + String(key), value) : value;
}
export function readableValue(key: IDBValidKey, value: unknown, session = dataSession()) {
  return session && value !== undefined ? session.open('idb:' + String(key), value) : value;
}
