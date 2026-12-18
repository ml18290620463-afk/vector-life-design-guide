import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerVectorServiceWorker, serviceWorkerStatus } from './pwaRegister';

describe('registerVectorServiceWorker', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each([
    ['/', '/sw.js', null, true],
    ['/', null, '/sw.js', true],
    ['/other/', '/sw.js', null, false],
    ['/', '/other.js', null, false],
    ['/', '/sw.js', '/other.js', false],
  ] as const)(
    'limits dev cleanup to the app worker (%s, %s, %s)',
    async (scope, active, waiting, remove) => {
      vi.stubEnv('VITE_PWA_DEV', '0');
      const worker = (url: string | null) => url && { scriptURL: new URL(url, location.href).href };
      const unregister = vi.fn().mockResolvedValue(true);
      const getRegistration = vi.fn().mockResolvedValue({
        scope: new URL(scope, location.href).href,
        active: worker(active),
        waiting: worker(waiting),
        unregister,
      });
      vi.stubGlobal('navigator', { serviceWorker: { getRegistration } });
      registerVectorServiceWorker();
      expect(getRegistration).toHaveBeenCalledWith('/');
      await Promise.resolve();
      expect(unregister).toHaveBeenCalledTimes(remove ? 1 : 0);
    },
  );

  it('returns the singleton status object', () => {
    const status = registerVectorServiceWorker();
    expect(status).toBe(serviceWorkerStatus);
    expect(typeof status.isUpdateAvailable).toBe('function');
    expect(typeof status.onUpdateAvailable).toBe('function');
  });

  it('isUpdateAvailable defaults to false', () => {
    expect(serviceWorkerStatus.isUpdateAvailable()).toBe(false);
  });

  it('onUpdateAvailable returns an unsubscribe function', () => {
    const unsubscribe = serviceWorkerStatus.onUpdateAvailable(() => {});
    expect(typeof unsubscribe).toBe('function');
    // Should not throw on second call.
    unsubscribe();
    unsubscribe();
  });

  it('does NOT throw when called in a happy-dom environment without service worker support', () => {
    // happy-dom does not implement navigator.serviceWorker, so the
    // early-return branch fires and the function silently no-ops.
    expect(() => registerVectorServiceWorker()).not.toThrow();
  });
});
