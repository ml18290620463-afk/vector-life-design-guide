export type AvatarTaskMode = 'capture' | 'distill' | 'recall' | 'decide' | 'review' | 'general';

export interface GuidanceRetrievalManifest {
  mode: AvatarTaskMode;
  scopeTier: 'default' | 'expanded' | 'local_deterministic';
  appliedLimit: number;
  matchedCount: number;
  filteredOutByPrivacyCount: number;
  filteredOutByExpiryCount: number;
  excludedByUserCount: number; // 发送前由用户主动剔除的条数
  searchedTags: string[];
  searchedTimeRange?: { from: string; to: string };
  breakdown: {
    aboutMeCount: number;
    understandingCount: number;
    rawRecordCount: number;
  };
  triggeredGuardrailIds: string[];
  canExpandScope: boolean;
}
