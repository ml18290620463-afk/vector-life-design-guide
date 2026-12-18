import { checkSession, dataSession, protectedValue, readableValue } from './spaceSession';
import * as idb from 'idb-keyval';
import { accountDatabaseName, currentAccountId } from './accountScope';
const stores = new Map<string, ReturnType<typeof idb.createStore>>();
export function accountStore() {
  const name = accountDatabaseName();
  if (!stores.has(name)) stores.set(name, idb.createStore(name, 'keyval'));
  return stores.get(name)!;
}

const selectedStore = () => (currentAccountId() || dataSession() ? accountStore() : undefined);
export async function get<T = unknown>(key: IDBValidKey) {
  const session = dataSession();
  const raw = await idb.get(key, selectedStore());
  checkSession(session);
  return readableValue(key, raw, session) as T | undefined;
}
export async function set(key: IDBValidKey, value: unknown) {
  const session = dataSession();
  await idb.set(key, protectedValue(key, value, session), selectedStore());
  checkSession(session);
}
export const del = (key: IDBValidKey) => idb.del(key, selectedStore());
export async function getMany<T = unknown>(keys: IDBValidKey[]) {
  const session = dataSession();
  const raw = await idb.getMany(keys, selectedStore());
  checkSession(session);
  return raw.map((value, i) => readableValue(keys[i], value, session)) as (T | undefined)[];
}
