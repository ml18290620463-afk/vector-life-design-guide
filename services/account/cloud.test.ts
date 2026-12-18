import { afterEach, expect, it, vi } from 'vitest';
import { readCloudVersion } from './cloud';

vi.mock('./auth', () => ({
  accountAccessToken: async () => 'fixture',
  accountConfig: { url: 'https://example.invalid', key: 'example' },
}));
afterEach(() => vi.unstubAllGlobals());

it('polls only the revision without downloading the encrypted backup', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json([{ revision: 37 }]))
    .mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal('fetch', fetch);
  expect(await readCloudVersion()).toBe(37);
  expect(await readCloudVersion()).toBe(0);
  expect(fetch).toHaveBeenCalledWith(
    'https://example.invalid/rest/v1/rpc/vector_read_vault?select=revision',
    expect.objectContaining({ method: 'POST', body: '{}' }),
  );
});
it('does not treat a malformed remote revision as an empty vault', async () => {
  for (const rows of [
    null,
    {},
    [{}],
    [{ revision: '2' }],
    [{ revision: 0 }],
    [{ revision: 1 }, { revision: 2 }],
  ]) {
    vi.stubGlobal('fetch', async () => Response.json(rows));
    await expect(readCloudVersion()).rejects.toThrow('版本');
  }
});
