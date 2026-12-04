export const CONFIG = {
  MAX_TEXT_LENGTH: 5000,
  MAX_IMAGES: 8,
  MAX_MOOD_TAGS: 3,
  MAX_EVENT_TAGS: 3,
  MIN_MOOD_TAGS: 0,
  MIN_EVENT_TAGS: 0,
  ENABLE_OFFLINE_QUEUE: true,
  ENABLE_LIGHT_ACK: false,
} as const;

export const STORAGE_KEYS = {
  nowDraft: 'now_draft',
  customAnchors: 'user_custom_anchors',
  pendingRecords: 'pending_records',
} as const;
