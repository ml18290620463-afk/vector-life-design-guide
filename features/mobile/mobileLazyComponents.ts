import { lazy } from 'react';

type LazyModule<T> = Promise<{ default: T }>;

// Keep the exact Promise used by both preloading and React.lazy. Calling
// import() again after it has settled still produces a new Promise, which can
// make React briefly enter a Suspense fallback during an otherwise warm route.
let futurePageModule: LazyModule<typeof import('../future/FuturePage').FuturePage> | undefined;
let pastRepositoryModule:
  | LazyModule<typeof import('../past/PastRepository').PastRepository>
  | undefined;

const loadFuturePage = () =>
  (futurePageModule ??= import('../future/FuturePage').then((module) => ({
    default: module.FuturePage,
  })));
const loadPastRepository = () =>
  (pastRepositoryModule ??= import('../past/PastRepository')
    .then((module) => ({
      default: module.PastRepository,
    }))
    .catch((error) => {
      pastRepositoryModule = undefined;
      throw error;
    }));

/** Start fetching a module before a navigation commits. Import caching makes this idempotent. */
export const preloadFuturePage = () => loadFuturePage();
export const preloadPastRepository = () => loadPastRepository();

export const FuturePage = lazy(loadFuturePage);
export const PastRepository = lazy(loadPastRepository);
