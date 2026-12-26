import { rawVaultTransaction } from './vaultTransaction';
import { accountLocalStorage } from './accountScope';
import { SecurityService } from './securityService';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { DiaryStorageKeys as K } from './diaryStorage';
import { avatarBackupKeys } from './avatarOntologyBackupCheckpoint';
import { DELETION_TOMBSTONES_KEY } from './deletionTombstone';
import { PRIVATE_DRAFT_KEY, FUTURE_DRAFT_KEY } from './privateDraftKey';
import { domainsFor } from './vaultBackupValidation';
import { canonical } from './vaultBackupNormalization';

// Compare the same decoded domains during inspection and each commit attempt.
// Exclude temporary restore jobs and caches, which can change during import.
export function restoreKeys(userId?: string) {
  return [
    ...Object.values(domainsFor(userId)),
    K.future,
    K.passwordHash,
    PRIVATE_DRAFT_KEY,
    FUTURE_DRAFT_KEY,
    ...avatarBackupKeys,
    DELETION_TOMBSTONES_KEY,
  ];
}

export function checkedState(values: Record<string, unknown>, keys: string[]) {
  const hash = sha256.create();
  const encoder = new TextEncoder();
  for (const key of keys) hash.update(encoder.encode(canonical([key, values[key]])));
  return bytesToHex(hash.digest());
}

export async function prepareRestoreProtection(password?: string) {
  if (!password) return;
  const protectedVault = await rawVaultTransaction(
    [K.passwordHash],
    (v) => Boolean(v[K.passwordHash] ?? accountLocalStorage.getItem(K.passwordHash)),
    true,
  );
  if (protectedVault) return;
  const salt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  return {
    password,
    salt,
    hash: await SecurityService.hashPassword(password, salt),
    onlyIfUnprotected: true as const,
  };
}
