import { expect, it } from 'vitest';
import { selfMemoryVoice } from './avatarMemoryVoice';
import { parseAvatarFacts, parseAvatarFactsWithDiagnostics } from '../server/avatarFactExtraction';

it('extracts JSON surrounded by prose and drops only a malformed sibling', () => {
  const raw =
    'Here are candidates:\n```json\n{"candidates":[' +
    '{"action":"create_new","statement":"我喜欢安静","kind":"preference","sourceIndexes":[0],"evidences":["我喜欢安静"]},' +
    '{"action":"propose_supersede","statement":"我偏好热闹","kind":"preference","sourceIndexes":[0],"evidences":["我喜欢安静"]},' +
    '{"action":"create_new","statement":"我喜欢自然光","kind":"preference","sourceIndexes":[0],"evidences":["我喜欢安静"]}' +
    ']}\n```\nI hope this helps.';
  const result = parseAvatarFactsWithDiagnostics(raw, [{ role: 'user', content: '我喜欢安静' }]);
  expect(result.candidates).toHaveLength(2);
  expect(result.droppedReasons).toEqual([{ index: 1, reason: 'invalid_candidate' }]);
});

it.each([
  '',
  'not json',
  '```json',
  '{',
  '{"candidates":',
  'null',
  '[]',
  'undefined',
  'Here is JSON: {broken}',
  '{"candidates":[}',
  '{"candidate":',
  '```{```',
  'NaN',
  'true',
  '"string"',
  '{"candidates":null',
  '{"candidates": [1,',
  'text { text }',
  '{"candidates":{"bad":1}}',
  '{"candidates":[{"statement":"unterminated}]',
])('fails closed on malformed model output %j', (raw) => {
  expect(() => parseAvatarFactsWithDiagnostics(raw, [])).not.toThrow();
  expect(parseAvatarFactsWithDiagnostics(raw, []).candidates).toEqual([]);
});

it('uses the owner’s voice without rewriting product terms', () => {
  expect(selfMemoryVoice('用户偏好安静的环境')).toBe('我偏好安静的环境');
  expect(selfMemoryVoice('用户可能在压力下先独处')).toBe('我可能在压力下先独处');
  expect(selfMemoryVoice('我重视用户体验')).toBe('我重视用户体验');
  expect(selfMemoryVoice('用户体验需要改善')).toBe('用户体验需要改善');
});

it('normalizes generated memories while preserving source evidence', () => {
  const content = '我偏好安静的环境';
  const [fact] = parseAvatarFacts(
    JSON.stringify({
      candidates: [
        {
          statement: '用户偏好安静的环境',
          kind: 'preference',
          sourceIndexes: [0],
          evidences: [content],
        },
      ],
    }),
    [{ role: 'user', content }],
  );
  expect(fact.statement).toBe(content);
  expect(fact.evidences).toEqual([content]);
});
