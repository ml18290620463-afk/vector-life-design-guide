import { describe, expect, it } from 'vitest';
import {
  createEmptyDraft,
  buildRecordFromDraft,
  getCanSend,
  getDisabledSendReason,
  recordToDiaryEntry,
  validateMaterials,
  validateTags,
} from './nowRules';
import type { Material } from '../types/now';

const material = (type: Material['type'], index = 0): Material => ({
  id: `${type}-${index}`,
  type,
  url: '',
  sort_order: index,
});

describe('nowRules', () => {
  it('requires content while keeping all tags optional', () => {
    const draft = createEmptyDraft(new Date('2026-06-15T10:37:00+08:00'));

    expect(getCanSend(draft)).toBe(false);
    expect(getDisabledSendReason(draft)).toBe('请先输入内容或添加素材');

    const withText = { ...draft, text: '今天完成一次重要记录' };
    expect(getDisabledSendReason(withText)).toBeNull();
    expect(getCanSend(withText)).toBe(true);

    expect(getCanSend({ ...withText, event_tags: ['个人成长'] })).toBe(true);
  });

  it('converts a now record into a past diary entry with materials and tags', () => {
    const draft = {
      ...createEmptyDraft(new Date('2026-07-09T10:30:00+08:00')),
      text: '今天完成一次重要复盘',
      materials: [
        {
          id: 'audio-1',
          type: 'audio' as const,
          url: 'data:audio/webm;base64,AAAA',
          meta: { title: '录音 5s' },
          sort_order: 0,
          description: '会议后的语音备注',
        },
      ],
      mood_tags: ['平静'],
      event_tags: ['个人成长'],
    };

    const record = buildRecordFromDraft(draft);
    const entry = recordToDiaryEntry(record);

    expect(entry.title).toBe('2026年7月9日10点30分');
    expect(entry.content).toContain('今天完成一次重要复盘');
    expect(entry.content).toContain('素材:');
    expect(entry.content).toContain('- audio: 录音 5s');
    expect(entry.content).toContain('用户说明：会议后的语音备注');
    expect(entry.tags).toEqual(['心情:平静', '事件:个人成长']);
    expect(entry.nowMaterials).toEqual(draft.materials);
  });

  it('validates counts while allowing mixed materials', () => {
    expect(
      validateMaterials([
        material('image'),
        material('link', 1),
        material('link', 2),
        material('audio'),
      ]),
    ).toEqual({ ok: true });
    expect(validateMaterials([material('video'), material('audio')])).toEqual({
      ok: true,
    });
    expect(
      validateMaterials(Array.from({ length: 10 }, (_, index) => material('image', index))),
    ).toEqual({
      ok: false,
      message: '图片最多 9 张',
    });
  });

  it('validates tag ranges and allows confirmed custom anchors', () => {
    expect(validateTags(['焦虑'], ['职业发展'])).toEqual({ ok: true });
    expect(validateTags([], ['职业发展'])).toEqual({ ok: true });
    expect(validateTags([], [])).toEqual({ ok: true });
    expect(validateTags(['我的锚点'], ['职业发展'], ['我的锚点'])).toEqual({ ok: true });
    expect(validateTags(['焦虑'], ['我的锚点'], ['我的锚点'])).toEqual({ ok: true });
    expect(validateTags(['焦虑'], ['未知事件'])).toEqual({
      ok: false,
      message: '存在未知事件标签',
    });
  });
});
