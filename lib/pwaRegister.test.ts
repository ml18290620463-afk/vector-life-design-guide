import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerVectorServiceWorker, serviceWorkerStatus } from './pwaRegister';

describe('registerVectorServiceWorker', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function firstVisit(online = true) {
    vi.stubEnv('VITE_PWA_DEV', '1');
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const register = vi.fn().mockRejectedValue(new TypeError('Temporarily unavailable'));
    const serviceWorker = Object.assign(new EventTarget(), { register });
    vi.stubGlobal('navigator', { onLine: online, serviceWorker });
    return { register, serviceWorker };
  }

  it('bounds first-install retries when the network remains unreliable', async () => {
    const { register } = firstVisit();
    registerVectorServiceWorker();
    await vi.advanceTimersByTimeAsync(1999);
    expect(register).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(register).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60000);
    expect(register).toHaveBeenCalledTimes(3);
    expect(serviceWorkerStatus.isUpdateAvailable()).toBe(false);
  });

  it('waits for connectivity and stops when another tab has installed the worker', async () => {
    const { register } = firstVisit(false);
    registerVectorServiceWorker();
    await vi.advanceTimersByTimeAsync(30000);
    expect(register).toHaveBeenCalledTimes(1);
    register.mockResolvedValue(Object.assign(new EventTarget(), { active: {} }));
    window.dispatchEvent(new Event('online'));
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(30000);
    expect(register).toHaveBeenCalledTimes(2);
    expect(serviceWorkerStatus.isUpdateAvailable()).toBe(false);
  });

  it('does not retry a registration denied by browser security settings', async () => {
    const { register } = firstVisit();
    register.mockRejectedValue(new DOMException('Denied', 'SecurityError'));
    registerVectorServiceWorker();
    await vi.advanceTimersByTimeAsync(60000);
    expect(register).toHaveBeenCalledTimes(1);
  });

  it('does not re-register after an update check fails for an already controlled page', async () => {
    const { register, serviceWorker } = firstVisit();
    Object.assign(serviceWorker, { controller: {} });
    registerVectorServiceWorker();
    await vi.advanceTimersByTimeAsync(60000);
    expect(register).toHaveBeenCalledTimes(1);
  });

  it.each([
    [true, false, true],
    [false, false, false],
    [true, true, false],
  ])(
    'only releases an empty orphan when empty=%s and registered=%s',
    async (empty, registered, release) => {
      const { register, serviceWorker } = firstVisit();
      const scope = new URL('/vector-life-design-guide/', location.href).href;
      const installing = Object.assign(new EventTarget(), { state: 'redundant' });
      const active = Object.assign(new EventTarget(), { active: {}, scope });
      const getRegistration = vi.fn().mockResolvedValue(registered ? active : undefined);
      Object.assign(serviceWorker, { getRegistration });
      const keys = vi.fn().mockResolvedValue(empty ? [] : [new Request(location.href)]);
      const caches = {
        has: vi.fn().mockResolvedValue(true),
        open: vi.fn().mockResolvedValue({ keys }),
        delete: vi.fn().mockResolvedValue(true),
      };
      vi.stubGlobal('caches', caches);
      register.mockResolvedValueOnce({ installing, scope }).mockResolvedValue(active);
      registerVectorServiceWorker();
      await vi.advanceTimersByTimeAsync(2000);
      expect(register).toHaveBeenCalledTimes(2);
      expect(caches.has).toHaveBeenCalledWith('workbox-precache-v2-' + scope);
      expect(caches.delete).toHaveBeenCalledTimes(release ? 1 : 0);
      if (release) expect(caches.delete).toHaveBeenCalledWith('workbox-precache-v2-' + scope);
    },
  );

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
