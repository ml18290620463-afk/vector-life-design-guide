import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getAppPathname,
  pushAppPath,
  removeObsoletePreviewQuery,
  replaceAppPath,
} from './previewMode';

describe('previewMode navigation helpers', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    window.history.replaceState({}, '', '/');
  });

  it('uses the real path for regular deployments, even if given a page query', () => {
    window.history.replaceState({}, '', '/past?page=%2Ffuture');
    expect(getAppPathname()).toBe('/past');
    replaceAppPath('/now/tags');
    expect(location.pathname + location.search).toBe('/now/tags');
  });

  it('round-trips only known routes under the static site subdirectory', () => {
    vi.stubEnv('MODE', 'pages');
    vi.stubEnv('BASE_URL', '/journal/');
    window.history.replaceState({}, '', '/journal/?preview=mobile');
    for (const path of [
      '/past',
      '/now',
      '/future',
      '/avatar',
      '/now/tags',
      '/now/avatar-settings',
      '/now/avatar-chat',
      '/',
    ]) {
      pushAppPath(path);
      expect(location.pathname).toBe('/journal/');
      expect(new URLSearchParams(location.search).get('preview')).toBe('mobile');
      expect(getAppPathname()).toBe(path);
    }
    for (const path of ['/now/unknown', '//other.site', '/past?entry=123', '/invalid']) {
      window.history.replaceState({}, '', '/journal/?page=' + encodeURIComponent(path));
      expect(getAppPathname()).toBe('/');
    }
    replaceAppPath('/');
    expect(location.pathname + location.search).toBe('/journal/');
  });

  it('does not throw when replaceState is blocked by the browser shell', () => {
    vi.spyOn(window.history, 'replaceState').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

    expect(() => replaceAppPath('/past')).not.toThrow();
  });

  it('does not throw when pushState is blocked by the browser shell', () => {
    vi.spyOn(window.history, 'pushState').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

    expect(() => pushAppPath('/past')).not.toThrow();
  });

  it('cleans retired preview links without dropping unrelated URL state', () => {
    window.history.replaceState(
      { from: 'test' },
      '',
      '/?preview=recovered-draft&screen=now&lang=zh#notes',
    );

    removeObsoletePreviewQuery();

    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(
      '/?lang=zh#notes',
    );
    expect(window.history.state).toEqual({ from: 'test' });
  });

  it('preserves the supported web and mobile preview modes', () => {
    for (const mode of ['web', 'mobile']) {
      window.history.replaceState({}, '', `/?preview=${mode}&screen=now`);
      removeObsoletePreviewQuery();
      expect(window.location.search).toBe(`?preview=${mode}&screen=now`);
    }
  });
});
