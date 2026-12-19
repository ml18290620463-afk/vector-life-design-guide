import { expect, it } from 'vitest';
import { backupSummary, backupTime } from './settingsSection';

const t = (zh: string) => zh;
const generatedAt = new Date(2026, 11, 17, 11, 5).getTime();
const verifiedAt = generatedAt + 86400000;
const manual = { generatedAt, verifiedAt, checksum: 'ok' };

it('shows the time the file was actually verified and leaves a newer download pending', () => {
  expect(backupSummary(manual, undefined, t, 'zh')).toBe(
    '备份已核验 · ' + backupTime(verifiedAt, 'zh'),
  );
  const latest = verifiedAt + 86400000;
  expect(backupSummary({ ...manual, generatedAt: latest }, undefined, t, 'zh')).toBe(
    '待核验 · ' + backupTime(latest, 'zh'),
  );
  expect(backupSummary(manual, { verifiedAt: latest, granted: true }, t, 'zh')).toBe(
    '自动备份已核验 · ' + backupTime(latest, 'zh'),
  );
  expect(backupSummary(manual, { verifiedAt: latest, granted: false }, t, 'zh')).toBe(
    '自动备份中断',
  );
});
