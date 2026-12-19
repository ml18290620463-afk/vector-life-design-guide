import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  probeHostedAvatarModel,
  readAvatarModel,
  readAvatarModelPreference,
  readAvatarModelRememberPreference,
  saveAvatarModel,
} from './avatarModel';

const config = {
  baseUrl: 'https://api.example.com/v1',
  apiKey: 'device-key',
  model: 'example-model',
  endpoint: 'responses' as const,
};

it('does not probe a hosted API on the static Pages deployment', async () => {
  vi.stubEnv('MODE', 'pages');
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  try {
    expect(await probeHostedAvatarModel()).toBe('unconfigured');
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

describe('avatar model persistence', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('restores a verified connection only after opting in', () => {
    saveAvatarModel(config, true);
    sessionStorage.clear();

    expect(readAvatarModel()).toEqual(config);
    expect(readAvatarModelPreference()).toEqual({
      baseUrl: config.baseUrl,
      model: config.model,
      endpoint: config.endpoint,
    });
  });

  it('uses a session-only key on first setup', () => {
    expect(readAvatarModelRememberPreference()).toBe(false);
    saveAvatarModel(config);
    expect(readAvatarModel()).toEqual(config);
    sessionStorage.clear();
    expect(readAvatarModel()).toBeNull();
  });

  it('keeps the provider and model after opting out of stored keys', () => {
    saveAvatarModel(config, false);
    sessionStorage.clear();

    expect(readAvatarModel()).toBeNull();
    expect(readAvatarModelPreference()).toEqual({
      baseUrl: config.baseUrl,
      model: config.model,
      endpoint: config.endpoint,
    });
    expect(readAvatarModelRememberPreference()).toBe(false);
  });

  it('uses a remembered-key preference when the user returns to the model form', () => {
    saveAvatarModel(config, false);
    expect(readAvatarModelRememberPreference()).toBe(false);

    saveAvatarModel(config, true);
    expect(readAvatarModelRememberPreference()).toBe(true);
  });

  it('clears both connection and preference only when explicitly cleared', () => {
    saveAvatarModel(config);
    saveAvatarModel(null);

    expect(readAvatarModel()).toBeNull();
    expect(readAvatarModelPreference()).toBeNull();
  });

  it('does not treat a missing or blank API key as a configured model', () => {
    saveAvatarModel({ ...config, apiKey: '   ' });
    expect(readAvatarModel()).toBeNull();
    expect(readAvatarModelPreference()?.model).toBe(config.model);
  });
});

describe('hosted avatar model capability probe', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('distinguishes available, unconfigured, and unreachable without sending private payloads', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ configured: true, provider: 'openrouter' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ configured: false, provider: null }),
      })
      .mockRejectedValueOnce(new Error('network_down'));
    vi.stubGlobal('fetch', fetchMock);

    expect(await probeHostedAvatarModel()).toBe('available');
    expect(await probeHostedAvatarModel()).toBe('unconfigured');
    expect(await probeHostedAvatarModel()).toBe('unreachable');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/avatar/model/status',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchMock.mock.calls[0][1].body).toBeUndefined();
  });
});
