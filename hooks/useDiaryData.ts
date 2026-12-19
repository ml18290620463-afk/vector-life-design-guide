import { useDiaryEntryPermissions } from './useDiaryEntryPermissions';
import { useDiaryPrinciples } from './useDiaryPrinciples';
import { useDiaryEntries } from './useDiaryEntries';
import { useDiaryLoading } from './useDiaryLoading';
import { assertEntryUnchanged } from '../services/entryIntegrity';
import { useState, useEffect, useCallback, useRef } from 'react';
import type { DiaryEntry, Language, PatternPrincipleLink, Principle } from '../types';
import { AppError, reportError } from '../lib/error';
import { getDiaryStorageKeys, mirrorDiaryValue, removeDiaryMirror } from '../services/diaryStorage';
import {
  mergeMigrationEntries,
  persistMigrationResult,
  scanLegacyDiaryData,
  delayMigrationStep,
} from '../services/diaryMigration';
import { sanitizeDiaryEntry, sanitizePrinciple } from '../services/diaryDataRead';
import { useActionItems } from './useActionItems';
import { commitArrayDelta } from '../services/vaultTransaction';
import { wipeVault } from '../services/vaultWipe';
import { useDiaryProtection } from './useDiaryProtection';
import { useDiaryCollections } from './useDiaryCollections';

export type ImportBackupMode = 'merge' | 'replace';

export interface ImportBackupSummary {
  mode: ImportBackupMode;
  importedCount: number;
  totalAfter: number;
}

export interface ScanSummary {
  status: 'success' | 'error';
  finishedAt: number;
  /** Counts of newly merged items in each domain. */
  mergedEntries: number;
  mergedPrinciples: number;
  mergedContainers: number;
  /** Present when status === 'error'. */
  error?: string;
}

export const useDiaryData = (userId: string | undefined, language: Language = 'zh') => {
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [principles, setPrinciples] = useState<Principle[]>([]);
  const [patternPrincipleLinks, setPatternPrincipleLinks] = useState<PatternPrincipleLink[]>([]);
  const {
    passwordHash,
    setPasswordHash,
    passwordSalt,
    setPasswordSalt,
    syncStatus,
    setSyncStatus,
    savePasswordHash,
    savePasswordSalt,
    clearPasswordHash,
  } = useDiaryProtection(userId);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [lastScanSummary, setLastScanSummary] = useState<ScanSummary | null>(null);
  const entriesRef = useRef<DiaryEntry[]>([]);
  const principlesRef = useRef<Principle[]>([]);
  const linksRef = useRef<PatternPrincipleLink[]>([]);
  principlesRef.current = principles;
  linksRef.current = patternPrincipleLinks;
  const { actions, actionsLoadError, addAction, updateAction, recordActionResult, resetActions } =
    useActionItems(userId);

  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const persistEntries = useCallback(
    async (newEntries: DiaryEntry[]) => {
      const keys = getDiaryStorageKeys(userId);
      try {
        const saved = await commitArrayDelta<DiaryEntry>(
          keys.entries,
          entriesRef.current,
          newEntries,
          keys.backup,
          sanitizeDiaryEntry,
          assertEntryUnchanged,
        );
        entriesRef.current = saved;
        setEntries(saved);
        removeDiaryMirror(keys.entries);
        removeDiaryMirror(keys.backup);
      } catch (error) {
        setSyncStatus('error');
        throw error;
      }
    },
    [setSyncStatus, userId],
  );

  const {
    guidingStars,
    setGuidingStars,
    selectedStars,
    setSelectedStars,
    materials,
    setMaterials,
    containers,
    setContainers,
    saveGuidingStars,
    saveSelectedStars,
    addMaterial,
    deleteMaterial,
    addContainer,
    deleteContainer,
  } = useDiaryCollections(userId, persistEntries, setEntries, entriesRef);

  useDiaryLoading({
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
  });

  const {
    addEntry,
    updateEntry,
    appendSupplement,
    bulkUpdateEntries,
    deleteEntries,
    deleteEntry,
    archiveEntry,
    unarchiveEntry,
  } = useDiaryEntries({
    userId,
    entries,
    entriesRef,
    setEntries,
    setPrinciples,
    setPatternPrincipleLinks,
    persistEntries,
  });

  const { changeAIVisibility, updateEntryRelatedIds } = useDiaryEntryPermissions({
    userId,
    entries,
    entriesRef,
    setEntries,
    persistEntries,
  });

  const {
    addPrinciple,
    deletePrinciple,
    addPatternPrincipleLink,
    updatePatternPrincipleLink,
    removePatternPrincipleLink,
    updatePrinciple,
    revisePrinciple,
  } = useDiaryPrinciples({
    userId,
    principles,
    patternPrincipleLinks,
    principlesRef,
    linksRef,
    setPrinciples,
    setPatternPrincipleLinks,
  });

  const triggerScan = useCallback(async (): Promise<ScanSummary> => {
    try {
      const keys = getDiaryStorageKeys(userId);
      setIsScanning(true);
      setScanProgress(5);
      console.log('Vector Vault: Starting manual deep migration scan...');

      const migrationResult = await scanLegacyDiaryData(userId, {
        delayMs: 30,
        onProgress: setScanProgress,
      });

      setScanProgress(90);

      const migrated = await persistMigrationResult(userId, migrationResult);
      setEntries(migrated.entries.map(sanitizeDiaryEntry));
      setPrinciples(migrated.principles.map(sanitizePrinciple));
      setContainers(migrated.containers);

      if (typeof migrated.passwordHash === 'string') {
        removeDiaryMirror(keys.passwordHash);
        setPasswordHash(migrated.passwordHash);
      }
      if (typeof migrated.passwordSalt === 'string') {
        removeDiaryMirror(keys.passwordSalt);
        setPasswordSalt(migrated.passwordSalt);
      }

      mirrorDiaryValue(keys.initializedFlag, 'true');
      setScanProgress(100);
      console.log(
        `Vector Vault: Manual scan complete. Merged ${migrationResult.entries.length} entries.`,
      );

      await delayMigrationStep(1000);
      setIsScanning(false);
      setScanProgress(0);

      const summary: ScanSummary = {
        status: 'success',
        finishedAt: Date.now(),
        mergedEntries: migrated.mergedEntries,
        mergedPrinciples: migrated.mergedPrinciples,
        mergedContainers: migrated.mergedContainers,
      };
      setLastScanSummary(summary);
      return summary;
    } catch (error) {
      reportError(AppError.fromError(error), 'triggerScan');
      setIsScanning(false);
      setScanProgress(0);
      const summary: ScanSummary = {
        status: 'error',
        finishedAt: Date.now(),
        mergedEntries: 0,
        mergedPrinciples: 0,
        mergedContainers: 0,
        error: error instanceof Error ? error.message : 'unknown',
      };
      setLastScanSummary(summary);
      return summary;
    }
  }, [setContainers, setPasswordHash, setPasswordSalt, userId]);

  const importBackup = useCallback(
    async (
      incoming: DiaryEntry[],
      mode: ImportBackupMode = 'merge',
    ): Promise<ImportBackupSummary> => {
      const sanitized = incoming.map(sanitizeDiaryEntry);
      const next = mode === 'replace' ? sanitized : mergeMigrationEntries(sanitized, entries);
      await persistEntries(next);
      return {
        mode,
        importedCount: sanitized.length,
        totalAfter: next.length,
      };
    },
    [entries, persistEntries],
  );

  const wipeData = useCallback(async () => {
    await wipeVault(userId);

    setEntries([]);
    setPrinciples([]);
    setPatternPrincipleLinks([]);
    setGuidingStars([]);
    setSelectedStars([]);
    setPasswordHash(null);
    setPasswordSalt(null);
    setMaterials([]);
    setContainers([]);
    resetActions();
  }, [
    resetActions,
    setContainers,
    setGuidingStars,
    setMaterials,
    setPasswordHash,
    setPasswordSalt,
    setSelectedStars,
    userId,
  ]);

  return {
    entries,
    principles,
    patternPrincipleLinks,
    addEntry,
    updateEntry,
    updateEntryRelatedIds,
    appendSupplement,
    changeAIVisibility,
    bulkUpdateEntries,
    deleteEntry,
    deleteEntries,
    archiveEntry,
    unarchiveEntry,
    addPrinciple,
    deletePrinciple,
    addPatternPrincipleLink,
    updatePatternPrincipleLink,
    removePatternPrincipleLink,
    updatePrinciple,
    revisePrinciple,
    actions,
    addAction,
    updateAction,
    recordActionResult,
    importBackup,
    wipeData,
    passwordHash,
    passwordSalt,
    savePasswordHash,
    savePasswordSalt,
    clearPasswordHash,
    guidingStars,
    saveGuidingStars,
    selectedStars,
    saveSelectedStars,
    materials,
    addMaterial,
    deleteMaterial,
    containers,
    addContainer,
    deleteContainer,
    loading,
    loadError: loadError ?? actionsLoadError,
    syncStatus,
    isScanning,
    scanProgress,
    triggerScan,
    lastScanSummary,
  };
};
