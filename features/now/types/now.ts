export type MaterialType = 'image' | 'video' | 'link' | 'audio';

export interface Material {
  id: string;
  type: MaterialType;
  url: string;
  blobId?: string;
  mimeType?: string;
  size?: number;
  durationSec?: number;
  name?: string;
  local_path?: string;
  meta?: {
    width?: number;
    height?: number;
    duration_ms?: number;
    mime_type?: string;
    title?: string;
  };
  sort_order: number;
  /** Optional user-authored context. It is never inferred from the file itself. */
  description?: string;
}

export interface NowDraft {
  aiVisibility?: 'private' | 'allowed';
  submission_id?: string;
  text: string;
  materials: Material[];
  mood_tags: string[];
  event_tags: string[];
  record_time: string;
  display_time: string;
  updated_at: string;
}

export interface NowRecord {
  id?: string;
  created_at: string;
  display_time: string;
  text: string | null;
  materials: Material[];
  mood_tags: string[];
  event_tags: string[];
  source: 'manual';
  sync_status?: 'synced' | 'pending';
}

export type NowRoute = 'now' | 'tags';
