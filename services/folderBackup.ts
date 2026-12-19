import * as idb from 'idb-keyval';
import { accountStore } from './accountIdb';
import { activeSpace, checkSession, type SpaceSession } from './spaceSession';
import { directoryMatches } from './spaceDirectory';
import { useAppStore } from '../stores/appStore';
import { withAvatarSession } from './avatarOntologySessionGuard';
import type { Kind } from './folderArchive';

const key = 'vector-folder-backup-v1';
export const backupChanged = 'vector:folder-status';
const notify = () => window.dispatchEvent(new Event(backupChanged));
interface Status {
  verifiedAt?: number;
  fingerprint?: string;
  indexDigest?: string;
  keyRevision?: string;
  name?: string;
  checked?: number;
  failure?: boolean;
}
type Directory = FileSystemDirectoryHandle & {
  queryPermission: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
};
interface Binding {
  folder: Directory;
  sealed: string;
}
type Picker = () => Promise<Directory>;
export function directoryPicker() {
  const host = window as Window & {
    showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<Directory>;
  };
  return host.showDirectoryPicker
    ? ((() => host.showDirectoryPicker!({ mode: 'readwrite' })) as Picker)
    : undefined;
}
async function binding(session: SpaceSession) {
  checkSession(session);
  const stored = await idb.get<Binding>(key, accountStore());
  checkSession(session);
  if (!stored) return;
  return { folder: stored.folder, status: session.open(key, stored.sealed) as Status };
}
export async function folderStatus() {
  const session = activeSpace();
  if (!session) return;
  const config = await binding(session);
  if (!config) return;
  const granted = await config.folder.queryPermission({ mode: 'readwrite' }).catch(() => 'denied');
  checkSession(session);
  return { ...config.status, folderName: config.folder.name, granted: granted === 'granted' };
}
export async function currentHistory() {
  const session = activeSpace();
  if (!session) return [];
  const config = await binding(session);
  if (!config) return [];
  const files = await (await import('./folderArchive')).readHistory(config.folder);
  checkSession(session);
  return files;
}
async function store(session: SpaceSession, folder: Directory, status: Status) {
  checkSession(session);
  await idb.set(key, { folder, sealed: session.seal(key, status) }, accountStore());
  notify();
}
const exclusive = async <T>(session: SpaceSession, work: () => Promise<T>) => {
  if (!navigator.locks) throw new Error('当前浏览器不支持目录备份，请使用生成备份。');
  return navigator.locks.request(key + session.slots.id, async () => {
    checkSession(session);
    return work();
  });
};
export async function withBackupLock<T>(session: SpaceSession, work: () => Promise<T>) {
  return navigator.locks ? exclusive(session, work) : work();
}
export async function stopFolder() {
  const session = activeSpace();
  if (session)
    await exclusive(session, async () => {
      await idb.del(key, accountStore());
      notify();
    });
}
export async function backupFolder(kind: Kind, selected?: Directory) {
  const session = activeSpace();
  if (!session) return;
  return exclusive(session, async () => {
    const config = selected ? undefined : await binding(session);
    if (!config && !selected) return;
    const status: Status = config?.status ?? {};
    const now = Date.now();
    if (
      kind === 'daily' &&
      status.keyRevision === session.slots.passphrase.iv &&
      status.checked &&
      now >= status.checked &&
      now - status.checked < (status.failure ? 3600000 : 86400000)
    )
      return;
    const folder = selected
      ? ((await selected.getDirectoryHandle('VECTOR-' + session.slots.id, {
          create: true,
        })) as Directory)
      : config!.folder;
    try {
      if ((await folder.queryPermission({ mode: 'readwrite' })) !== 'granted')
        throw new Error('请重新授权备份文件夹。');
      if (!(await directoryMatches(session))) throw new Error('请重新解锁后备份。');
      const version = await withAvatarSession(async (assert) => {
        const [{ folderSnapshot }, { writeVersion }] = await Promise.all([
          import('./vaultBackup'),
          import('./folderArchive'),
        ]);
        assert();
        checkSession(session);
        const backup = await folderSnapshot(useAppStore.getState().userId);
        assert();
        let previous = status.fingerprint;
        if (status.name && kind === 'daily') {
          const last = await folder
            .getFileHandle(status.name)
            .then((h) => h.getFile())
            .catch(() => undefined);
          const { digest } = await import('./folderArchive');
          if (!last?.size || (await digest(await last.arrayBuffer())) !== status.indexDigest)
            previous = undefined;
        }
        return writeVersion(folder, backup, session, kind, previous);
      });
      await store(session, folder, {
        ...status,
        ...version,
        keyRevision: session.slots.passphrase.iv,
        checked: now,
        failure: false,
      });
      return version;
    } catch (error) {
      if (config && activeSpace() === session)
        await store(session, folder, {
          ...status,
          keyRevision: session.slots.passphrase.iv,
          checked: now,
          failure: true,
        }).catch(() => undefined);
      throw error;
    }
  });
}
export async function beforeRisk() {
  if (!activeSpace() || !navigator.locks) return;
  try {
    await backupFolder('before');
  } catch {
    throw new Error('未能创建恢复点，操作已暂停。请检查备份文件夹，或手动备份后关闭自动备份。');
  }
}
export function startBackups() {
  const session = activeSpace();
  const run = () => {
    if (session && session === activeSpace() && !document.hidden && navigator.locks)
      void backupFolder('daily').catch(() => undefined);
  };
  const start = setTimeout(run, 12000);
  const timer = setInterval(run, 15 * 60 * 1000);
  document.addEventListener('visibilitychange', run);
  return () => {
    clearInterval(timer);
    clearTimeout(start);
    document.removeEventListener('visibilitychange', run);
  };
}
