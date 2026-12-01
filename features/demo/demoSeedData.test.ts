import { describe, expect, it } from 'vitest';
import {
  demoSeedData,
  projectDemoEntries,
  projectDemoFuture,
  projectDemoPrinciples,
} from './demoSeedData';

describe('temporary demo seed', () => {
  it('contains a bilingual six-month story with two AI-hidden entries', () => {
    expect(demoSeedData.entries).toHaveLength(14);
    expect(
      Date.parse(demoSeedData.entries.at(-1)!.date) - Date.parse(demoSeedData.entries[0].date),
    ).toBeGreaterThan(180 * 86400000);
    expect(demoSeedData.entries.filter((entry) => entry.private)).toHaveLength(2);
    for (const entry of demoSeedData.entries) {
      expect(entry.title.zh && entry.title.en && entry.content.zh && entry.content.en).toBeTruthy();
    }
    expect(
      projectDemoEntries('zh').filter((entry) => entry.aiVisibility === 'private'),
    ).toHaveLength(2);
    expect(
      projectDemoEntries('en').filter((entry) => entry.aiVisibility === 'private'),
    ).toHaveLength(2);
  });

  it('projects principles and current Future data without mutating the seed', () => {
    expect(projectDemoPrinciples('zh')).toHaveLength(3);
    const zh = projectDemoFuture('zh');
    const en = projectDemoFuture('en');
    expect(zh.directions.filter((goal) => goal.status === 'active')).toHaveLength(2);
    expect(zh.directions.filter((goal) => goal.status === 'paused')).toHaveLength(1);
    expect(zh.events).toHaveLength(9);
    expect(en.events).toHaveLength(9);
    expect(en.directions[0].title).not.toBe(zh.directions[0].title);
    zh.directions[0].title = 'temporary edit';
    expect(projectDemoFuture('zh').directions[0].title).not.toBe('temporary edit');
  });
});
