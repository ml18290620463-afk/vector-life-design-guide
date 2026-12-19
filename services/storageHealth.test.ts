import { afterEach, expect, it, vi } from 'vitest';
import { pressure, storageHealth, requestProtection, checkMediaCapacity } from './storageHealth';

const original = Object.getOwnPropertyDescriptor(navigator, 'storage');
const fake = (value: unknown) =>
  Object.defineProperty(navigator, 'storage', { value, configurable: true });
afterEach(() => {
  if (original) Object.defineProperty(navigator, 'storage', original);
  else Reflect.deleteProperty(navigator, 'storage');
  localStorage.removeItem('vector:persistence-requested');
});
it('reports capacity thresholds and unknown quotas separately', () => {
  expect([69, 70, 85, 95, 100].map((n) => pressure(n, 100))).toEqual([
    'normal',
    'watch',
    'high',
    'critical',
    'critical',
  ]);
  expect(pressure(2, 0)).toBe('unknown');
  expect(pressure(NaN, 100)).toBe('unknown');
});
it('does not repeatedly prompt after a denied permission; supports deliberate retries', async () => {
  const persist = vi.fn().mockResolvedValue(false);
  fake({
    persist,
    persisted: async () => false,
    estimate: async () => ({ usage: 97, quota: 100 }),
  });
  await requestProtection();
  await requestProtection();
  expect(persist).toHaveBeenCalledTimes(1);
  await requestProtection(true);
  expect(persist).toHaveBeenCalledTimes(2);
  await expect(checkMediaCapacity(10)).rejects.toThrow('本机空间不足');
  await expect(checkMediaCapacity(1)).resolves.toBeUndefined();
});
it('continues local writing when APIs fail or are missing', async () => {
  for (const storage of [
    undefined,
    {
      persisted: async () => {
        throw new Error();
      },
      estimate: async () => {
        throw new Error();
      },
    },
  ]) {
    fake(storage);
    await expect(storageHealth()).resolves.toMatchObject({
      level: 'unknown',
      persistent: undefined,
    });
    await expect(checkMediaCapacity(200)).resolves.toBeUndefined();
  }
});
