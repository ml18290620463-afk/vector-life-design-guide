/** Register updates without interrupting a writing session. */
let updateAvailable = false;
const subscribers = new Set<() => void>();
let updateSW: (() => Promise<void>) | undefined;

export interface ServiceWorkerStatus {
  /** True once an updated SW is waiting for the user to confirm. */
  isUpdateAvailable: () => boolean;
  applyUpdate: () => Promise<void>;
  /**
   * Subscribe to updates. The callback fires once when an update is
   * detected. Returns an unsubscribe function.
   */
  onUpdateAvailable: (cb: () => void) => () => void;
}

const status: ServiceWorkerStatus = {
  isUpdateAvailable: () => updateAvailable,
  applyUpdate: async () => {
    if (!updateSW) throw new Error('更新尚未就绪，请稍后重试');
    await updateSW();
  },
  onUpdateAvailable: (cb) => {
    subscribers.add(cb);
    return () => {
      subscribers.delete(cb);
    };
  },
};

function showUpdate() {
  if (updateAvailable) return;
  updateAvailable = true;
  subscribers.forEach((notify) => notify());
}

// The generated worker handles SKIP_WAITING. Browser activation is shared
// across tabs, but permission to reload belongs only to the confirming tab.
function watchUpdate(registration: ServiceWorkerRegistration, workers: ServiceWorkerContainer) {
  let previous = workers.controller;
  let activatedElsewhere = false;
  workers.addEventListener('controllerchange', () => {
    const current = workers.controller;
    if (current && previous && current !== previous) {
      activatedElsewhere = true;
      showUpdate();
    }
    previous = current;
  });
  const watchInstall = () => {
    if (registration.waiting && registration.active) showUpdate();
    const installing = registration.installing;
    if (!installing) return;
    installing.addEventListener('statechange', () => {
      if (installing.state === 'installed' && registration.active) showUpdate();
    });
  };
  updateSW = async () => {
    const waiting = registration.waiting;
    if (!waiting) {
      if (!activatedElsewhere) throw new Error('更新尚未就绪，请稍后重试');
    } else {
      await new Promise<void>((resolve, reject) => {
        const finish = (error?: Error) => {
          window.clearTimeout(timeout);
          workers.removeEventListener('controllerchange', onControl);
          if (error) reject(error);
          else resolve();
        };
        const onControl = () => {
          if (workers.controller === waiting) finish();
        };
        const timeout = window.setTimeout(() => finish(new Error('更新超时')), 15000);
        workers.addEventListener('controllerchange', onControl);
        try {
          waiting.postMessage({ type: 'SKIP_WAITING' });
        } catch {
          finish(new Error('更新未启动'));
        }
      });
    }
    window.location.reload();
  };
  registration.addEventListener('updatefound', watchInstall);
  watchInstall();
}

// On WebKit a failed first install can leave an empty pre-cache that silently
// drops the same URLs on retry. Only retire this exact, empty, orphaned cache.
async function releaseEmptyInstall(workers: ServiceWorkerContainer, scope: string) {
  if (workers.controller || !('caches' in window)) return;
  const name = 'workbox-precache-v2-' + scope;
  try {
    if (!(await window.caches.has(name))) return;
    const cache = await window.caches.open(name);
    if ((await cache.keys()).length || (await workers.getRegistration(scope))) return;
    if (!workers.controller) await window.caches.delete(name);
  } catch {
    // Browsers can disable window cache access independently of registration.
  }
}

// register() resolves before precaching finishes. Losing one file can make the
// first worker redundant while leaving a perfectly usable online editor. Retry
// just this initial install, never reload the page or activate an update for it.
function installWorker(workers: ServiceWorkerContainer, scope: string, dev: boolean) {
  const backoff = [2000, 8000];
  function retry(failedScope?: string) {
    const delay = backoff.shift();
    if (!delay) return;
    const resume = () => {
      if (failedScope) void releaseEmptyInstall(workers, failedScope).then(attempt);
      else attempt();
    };
    window.setTimeout(() => {
      if (navigator.onLine === false) window.addEventListener('online', resume, { once: true });
      else resume();
    }, delay);
  }
  function observe(registration: ServiceWorkerRegistration) {
    if (registration.active) {
      watchUpdate(registration, workers);
      return;
    }
    const first = registration.installing ?? registration.waiting;
    if (!first) return retry(registration.scope);
    const changed = () => {
      if (first.state !== 'activated' && first.state !== 'redundant') return;
      first.removeEventListener('statechange', changed);
      if (first.state === 'redundant' && !registration.active) retry(registration.scope);
      else watchUpdate(registration, workers);
    };
    first.addEventListener('statechange', changed);
    changed();
  }
  function attempt() {
    void workers
      .register(scope + (dev ? 'dev-sw.js?dev-sw' : 'sw.js'), {
        scope,
        type: dev ? 'module' : 'classic',
        updateViaCache: 'none',
      })
      .then(observe, (error) => {
        console.warn('[VECTOR SW] Registration failed:', error);
        if (!workers.controller && error?.name !== 'SecurityError') retry();
      });
  }
  attempt();
}

/** Register once at startup, scoped to the root of this deployment. */
export const registerVectorServiceWorker = (): ServiceWorkerStatus => {
  // SW is a no-op in test environments and in browsers without it.
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return status;
  }
  // Don't register from the inline dev server unless the operator
  // explicitly opted in via VITE_PWA_DEV=1 (matches the gate in
  // vite.config.ts).
  if (import.meta.env.DEV && import.meta.env.VITE_PWA_DEV !== '1') {
    // A production preview may have used this dev origin. Leave other
    // scopes and any active writing sessions alone.
    void navigator.serviceWorker
      .getRegistration('/')
      .then((registration) => {
        if (registration?.scope !== new URL('/', location.href).href) return;
        const { active, waiting, installing } = registration;
        const url = new URL('/sw.js', location.href).href;
        if (
          (active || waiting || installing) &&
          [active, waiting, installing].every((worker) => !worker || worker.scriptURL === url)
        ) {
          return registration.unregister();
        }
      })
      .catch(() => undefined);
    return status;
  }

  installWorker(navigator.serviceWorker, import.meta.env.BASE_URL, import.meta.env.DEV);

  return status;
};

export const serviceWorkerStatus = status;
