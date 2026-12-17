import { generateSecureId } from '../../../services/idGenerator';
import { CONFIG } from '../constants/config';
import { EVENT_TAGS, LEGACY_EVENT_TAGS, MOOD_TAGS } from '../constants/tags';
import type { DiaryEntry } from '../../../types';
import { formatNowDisplayTime } from '../../../lib/dateFormat';
import { getMaterialTitle } from '../../../lib/materialDisplay';
import type { Material, MaterialType, NowDraft, NowRecord } from '../types/now';

export const createEmptyDraft = (date = new Date()): NowDraft => ({
  aiVisibility: 'private',
  submission_id: generateSecureId('now'),
  text: '',
  materials: [],
  mood_tags: [],
  event_tags: [],
  record_time: date.toISOString(),
  display_time: formatDisplayTime(date),
  updated_at: date.toISOString(),
});

export const formatDisplayTime = formatNowDisplayTime;

export const hasDraftContent = (draft: Pick<NowDraft, 'text' | 'materials'>): boolean =>
  draft.text.trim().length > 0 || draft.materials.length > 0;

export const isDraftEmpty = (draft: NowDraft): boolean =>
  draft.text.trim().length === 0 &&
  draft.materials.length === 0 &&
  draft.mood_tags.length === 0 &&
  draft.event_tags.length === 0;

export const getCanSend = (
  draft: Pick<NowDraft, 'text' | 'materials' | 'mood_tags' | 'event_tags'>,
): boolean => hasDraftContent(draft) && draft.event_tags.length >= CONFIG.MIN_EVENT_TAGS;

export const getDisabledSendReason = (
  draft: Pick<NowDraft, 'text' | 'materials' | 'mood_tags' | 'event_tags'>,
): string | null => {
  if (!hasDraftContent(draft)) return '请先输入内容或添加素材';
  if (draft.event_tags.length < CONFIG.MIN_EVENT_TAGS) return '请选择事件标签';
  return null;
};

export const validateTags = (
  moodTags: string[],
  eventTags: string[],
  customAnchors: string[] = [],
): { ok: true } | { ok: false; message: string } => {
  if (moodTags.length < CONFIG.MIN_MOOD_TAGS) return { ok: false, message: '请选择心情标签' };
  if (eventTags.length < CONFIG.MIN_EVENT_TAGS) return { ok: false, message: '请选择事件标签' };
  if (moodTags.length > CONFIG.MAX_MOOD_TAGS) return { ok: false, message: '心情标签最多 3 个' };
  if (eventTags.length > CONFIG.MAX_EVENT_TAGS) return { ok: false, message: '事件标签最多 3 个' };
  const custom = new Set(customAnchors);
  if (moodTags.some((tag) => !MOOD_TAGS.includes(tag) && !custom.has(tag))) {
    return { ok: false, message: '存在未知心情标签' };
  }
  if (
    eventTags.some(
      (tag) => !EVENT_TAGS.includes(tag) && !LEGACY_EVENT_TAGS.includes(tag) && !custom.has(tag),
    )
  ) {
    return { ok: false, message: '存在未知事件标签' };
  }
  return { ok: true };
};

export const MAX_IMAGE_COUNT = 9;
export const MAX_VIDEO_COUNT = 1;
// Now stores video as binary media, separately from legacy inline attachments.
export const MAX_VIDEO_SIZE_MIB = 256;
export const MAX_VIDEO_DURATION_SECONDS = 5 * 60;

export const validateMaterials = (
  materials: Material[],
): { ok: true } | { ok: false; message: string } => {
  const counts = materials.reduce<Record<MaterialType, number>>(
    (acc, material) => {
      acc[material.type] += 1;
      return acc;
    },
    { image: 0, video: 0, link: 0, audio: 0 },
  );

  if (counts.image && counts.video) return { ok: false, message: '图片与视频不能同时上传' };
  if (counts.image > MAX_IMAGE_COUNT) return { ok: false, message: '图片最多 9 张' };
  if (counts.video > MAX_VIDEO_COUNT) return { ok: false, message: '视频最多 1 个' };
  if (counts.link > 8) return { ok: false, message: '链接最多 8 个' };
  if (counts.audio > 1) return { ok: false, message: '音频最多 1 个' };
  return { ok: true };
};

export const canAddMaterialType = (
  materials: Material[],
  nextType: MaterialType,
): { ok: true } | { ok: false; message: string } => {
  const next = [
    ...materials,
    { id: 'probe', type: nextType, url: '', sort_order: materials.length },
  ];
  return validateMaterials(next);
};

export const buildRecordFromDraft = (draft: NowDraft): Omit<NowRecord, 'id' | 'sync_status'> => ({
  created_at: draft.record_time,
  display_time: draft.display_time,
  text: draft.text.trim() ? draft.text.trim() : null,
  materials: draft.materials,
  mood_tags: draft.mood_tags,
  event_tags: draft.event_tags,
  source: 'manual',
});

export const recordToDiaryEntry = (
  record: Omit<NowRecord, 'id' | 'sync_status'>,
): Omit<DiaryEntry, 'id' | 'createdAt' | 'isLocked'> => {
  const materialLines = record.materials.map((material) => {
    const description = material.description?.trim();
    return `- ${material.type}: ${getMaterialTitle(material)}${description ? `（用户说明：${description}）` : ''}`;
  });
  const content = [record.text, materialLines.length ? `\n素材:\n${materialLines.join('\n')}` : '']
    .filter(Boolean)
    .join('\n');
  return {
    title: record.display_time,
    content,
    tags: [
      ...record.mood_tags.map((tag) => `心情:${tag}`),
      ...record.event_tags.map((tag) => `事件:${tag}`),
    ],
    updatedAt: Date.now(),
    nowMaterials: record.materials,
  };
};
