import {
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
  type MutableRefObject,
} from 'react';
import { get, set } from '../services/accountIdb';
import type {
  Attachment,
  Container,
  DiaryEntry,
  Language,
  PatternPrincipleLink,
  Principle,
} from '../types';
import { AppError, reportError } from '../lib/error';
import { getStoredString } from '../services/browserStorage';
import { getDiaryStorageKeys, readDiaryString, removeDiaryMirror } from '../services/diaryStorage';
import {
  mergeMigrationEntries,
  persistMigrationResult,
  scanLegacyDiaryData,
} from '../services/diaryMigration';
import {
  readStoredArray,
  readStoredOptionalArray,
  readStoredScalar,
  sanitizeDiaryEntry,
  sanitizePatternPrincipleLink,
  sanitizePrinciple,
} from '../services/diaryDataRead';
import { subscribeVault, vaultTransaction } from '../services/vaultTransaction';
import { recoverSourceDeletion } from '../services/sourceDeletion';
import { recoverBackupRestore } from '../services/vaultBackup';
import { recoverVaultWipe } from '../services/vaultWipe';
import type { useDiaryProtection } from './useDiaryProtection';
import { linksFromLegacySourcePatternIds, mergePatternPrincipleLinks } from './diaryPatternLinks';

type Setter<T> = Dispatch<SetStateAction<T>>;
type Protection = ReturnType<typeof useDiaryProtection>;
interface DiaryLoadingOptions {
  userId: string | undefined;
  language: Language;
  entriesRef: MutableRefObject<DiaryEntry[]>;
  setEntries: Setter<DiaryEntry[]>;
  setPrinciples: Setter<Principle[]>;
  setPatternPrincipleLinks: Setter<PatternPrincipleLink[]>;
  setLoading: Setter<boolean>;
  setLoadError: Setter<string | null>;
  setPasswordHash: Protection['setPasswordHash'];
  setPasswordSalt: Protection['setPasswordSalt'];
  setSyncStatus: Protection['setSyncStatus'];
  setGuidingStars: Setter<string[]>;
  setSelectedStars: Setter<string[]>;
  setMaterials: Setter<Attachment[]>;
  setContainers: Setter<Container[]>;
}

export const useDiaryLoading = ({
  userId,
  language,
  entriesRef,
  setEntries,
  setPrinciples,
  setPatternPrincipleLinks,
  setLoading,
  setLoadError,
  setPasswordHash,
  setPasswordSalt,
  setSyncStatus,
  setGuidingStars,
  setSelectedStars,
  setMaterials,
  setContainers,
}: DiaryLoadingOptions) => {
  const activeLoadIdRef = useRef(0);
  useEffect(() => {
    let cancelled = false;
    const loadId = ++activeLoadIdRef.current;
    const isStale = () => cancelled || activeLoadIdRef.current !== loadId;

    const loadData = async () => {
      const keys = getDiaryStorageKeys(userId);

      try {
        setLoading(true);
        setLoadError(null);
        await recoverVaultWipe();
        await recoverSourceDeletion();
        await recoverBackupRestore();

        let currentEntries = await readStoredOptionalArray<DiaryEntry>(keys.entries);
        const isInitialized =
          (await get(keys.initializedFlag)) || getStoredString(keys.initializedFlag);
        if (isStale()) return;

        if (!isInitialized) {
          console.log('Vector Vault: Starting deep migration scan...');
          const migrationResult = await scanLegacyDiaryData(userId);
          if (isStale()) return;
          const migrated = await persistMigrationResult(userId, migrationResult);
          currentEntries = migrated.entries;
          console.log(
            `Vector Vault: Migration complete. Merged ${migrationResult.entries.length} entries.`,
          );
        }

        if (!currentEntries) {
          currentEntries = await readStoredOptionalArray<DiaryEntry>(keys.entries);
        }

        if (!currentEntries) {
          const backup = await readStoredOptionalArray<DiaryEntry>(keys.backup);
          if (backup && backup.length > 0) currentEntries = backup;
        }

        if (isInitialized && currentEntries) {
          // Earlier releases could have already persisted one ID-less legacy
          // record under multiple generated IDs. Reuse the conservative
          // migration merge to remove only those cross-source copies on load.
          const compacted = mergeMigrationEntries([], currentEntries);
          if (compacted.length !== currentEntries.length) {
            const repaired = await persistMigrationResult(userId, {
              entries: [],
              principles: [],
              containers: [],
              passwordHash: null,
              passwordSalt: null,
            });
            currentEntries = repaired.entries;
          }
        }

        const currentPrinciples = await readStoredArray<Principle>(keys.principles);
        const sanitizedPrinciples = currentPrinciples.map(sanitizePrinciple);
        const currentPatternPrincipleLinks = (
          await readStoredArray<PatternPrincipleLink>(keys.patternPrincipleLinks)
        )
          .map(sanitizePatternPrincipleLink)
          .filter((link): link is PatternPrincipleLink => Boolean(link));
        const currentPasswordHash = await readStoredScalar(keys.passwordHash);
        const currentPasswordSalt = await readStoredScalar(keys.passwordSalt);

        // One-shot migration: prior versions mirrored the password hash and
        // salt to accountLocalStorage. Move any leftover values into IndexedDB and
        // wipe the mirror copies so an XSS payload can no longer harvest
        // them.
        const passwordHashMirror = readDiaryString(keys.passwordHash);
        if (passwordHashMirror) {
          if ((await get(keys.passwordHash)) === undefined) {
            await set(keys.passwordHash, passwordHashMirror);
          }
          removeDiaryMirror(keys.passwordHash);
        }
        const passwordSaltMirror = readDiaryString(keys.passwordSalt);
        if (passwordSaltMirror) {
          if ((await get(keys.passwordSalt)) === undefined) {
            await set(keys.passwordSalt, passwordSaltMirror);
          }
          removeDiaryMirror(keys.passwordSalt);
        }
        const currentGuidingStars = await readStoredArray<string>(keys.guidingStars);
        const currentSelectedStars = await readStoredArray<string>(keys.selectedStars);
        const currentMaterials = await readStoredArray<Attachment>(keys.materials);
        const currentContainers = await readStoredArray<Container>(keys.containers);

        if (isStale()) return;

        setEntries((currentEntries || []).map(sanitizeDiaryEntry));
        setPrinciples(sanitizedPrinciples);
        setPatternPrincipleLinks(
          mergePatternPrincipleLinks(
            currentPatternPrincipleLinks,
            linksFromLegacySourcePatternIds(sanitizedPrinciples),
          ),
        );
        setPasswordHash(currentPasswordHash);
        setPasswordSalt(currentPasswordSalt);
        setGuidingStars(currentGuidingStars);
        setSelectedStars(currentSelectedStars);
        setMaterials(currentMaterials);
        setContainers(currentContainers);
        setSyncStatus('local-only');
      } catch (error) {
        if (isStale()) return;

        reportError(AppError.fromError(error), 'loadData');
        // Fail closed: a failed protection read must not unlock an apparently empty vault.
        setLoadError('资料库读取失败，未打开或覆盖数据。请重新加载后重试。');
        setEntries([]);
        setPrinciples([]);
        setPatternPrincipleLinks([]);
        setSyncStatus('error');
        setGuidingStars([]);
        setSelectedStars([]);
        setMaterials([]);
        setContainers([]);
      } finally {
        if (!isStale()) {
          setLoading(false);
        }
      }
    };

    loadData();

    return () => {
      cancelled = true;
    };
  }, [
    language,
    setEntries,
    setLoadError,
    setLoading,
    setPatternPrincipleLinks,
    setPrinciples,
    setContainers,
    setGuidingStars,
    setMaterials,
    setPasswordHash,
    setPasswordSalt,
    setSelectedStars,
    setSyncStatus,
    userId,
  ]);

  useEffect(() => {
    let live = true;
    let generation = 0;
    const refresh = async () => {
      const request = ++generation;
      try {
        await recoverVaultWipe();
        await recoverSourceDeletion();
        await recoverBackupRestore();
        const keys = getDiaryStorageKeys(userId);
        const data = await vaultTransaction(
          [
            keys.entries,
            keys.principles,
            keys.patternPrincipleLinks,
            keys.guidingStars,
            keys.selectedStars,
            keys.materials,
            keys.containers,
          ],
          (values) => values,
          true,
        );
        if (!live || request !== generation) return;
        if (Array.isArray(data[keys.entries])) {
          const next = (data[keys.entries] as DiaryEntry[]).map(sanitizeDiaryEntry);
          entriesRef.current = next;
          setEntries(next);
        }
        if (Array.isArray(data[keys.principles]))
          setPrinciples((data[keys.principles] as Principle[]).map(sanitizePrinciple));
        if (Array.isArray(data[keys.patternPrincipleLinks]))
          setPatternPrincipleLinks(data[keys.patternPrincipleLinks] as PatternPrincipleLink[]);
        if (Array.isArray(data[keys.guidingStars]))
          setGuidingStars(data[keys.guidingStars] as string[]);
        if (Array.isArray(data[keys.selectedStars]))
          setSelectedStars(data[keys.selectedStars] as string[]);
        if (Array.isArray(data[keys.materials])) setMaterials(data[keys.materials] as Attachment[]);
        if (Array.isArray(data[keys.containers]))
          setContainers(data[keys.containers] as Container[]);
      } catch (error) {
        if (live) {
          setSyncStatus('error');
          reportError(AppError.fromError(error), 'refreshVault');
        }
      }
    };
    const unsubscribe = subscribeVault(() => {
      void refresh();
    });
    return () => {
      live = false;
      unsubscribe();
    };
  }, [
    entriesRef,
    setEntries,
    setPatternPrincipleLinks,
    setPrinciples,
    setContainers,
    setGuidingStars,
    setMaterials,
    setSelectedStars,
    setSyncStatus,
    userId,
  ]);
};
