import { getNowRouteFromPathname } from './appPathRules';

export type PreviewMode = 'mobile' | 'web';

// GitHub Pages serves a single file at the repository root. Keep the same
// canonical module paths in memory and storage across both kinds of hosting.
export const getAppPathname = (): string => {
  if (typeof window === 'undefined') return '/';
  if (import.meta.env.MODE !== 'pages') return window.location.pathname;
  const page = new URLSearchParams(window.location.search).get('page');
  if (page && (page === '/past' || page === '/future' || getNowRouteFromPathname(page))) {
    return page;
  }
  return '/';
};

export const getPreviewMode = (): PreviewMode | null => {
  if (typeof window === 'undefined') return null;
  const mode = new URLSearchParams(window.location.search).get('preview');
  return mode === 'mobile' || mode === 'web' ? mode : null;
};

/** Remove links to retired visual fixtures before normal entry routing runs. */
export const removeObsoletePreviewQuery = (): void => {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  const preview = url.searchParams.get('preview');
  if (!preview || preview === 'mobile' || preview === 'web') return;
  url.searchParams.delete('preview');
  url.searchParams.delete('screen');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
};

// Keep a phone in the same React tree when it turns sideways, including while
// a draft, text selection or attachment picker is still in progress.
const mobileQuery =
  '(max-width: 767px), (pointer: coarse) and (max-width: 1024px) and (max-height: 500px)';

export const subscribeToExperience = (changed: () => void) => {
  const media = window.matchMedia?.(mobileQuery);
  media?.addEventListener('change', changed);
  window.addEventListener('popstate', changed);
  return () => {
    media?.removeEventListener('change', changed);
    window.removeEventListener('popstate', changed);
  };
};

export const isMobileExperience = (): boolean => {
  if (typeof window === 'undefined') return false;
  const mode = getPreviewMode();
  if (mode) return mode === 'mobile';
  return !!window.matchMedia?.(mobileQuery).matches;
};

export const buildPreviewAwarePath = (pathname: string): string => {
  if (typeof window === 'undefined') return pathname;
  const preview = getPreviewMode();
  if (import.meta.env.MODE === 'pages') {
    const params = new URLSearchParams();
    if (pathname !== '/') params.set('page', pathname);
    if (preview) params.set('preview', preview);
    const search = params.toString();
    return import.meta.env.BASE_URL + (search ? '?' + search : '');
  }
  if (!preview) return pathname;
  const params = new URLSearchParams();
  params.set('preview', preview);
  return `${pathname}?${params.toString()}`;
};

export const replaceAppPath = (pathname: string, state: Record<string, unknown> = {}) => {
  if (typeof window === 'undefined') return;
  const nextUrl = buildPreviewAwarePath(pathname);
  if (window.location.pathname + window.location.search !== nextUrl) {
    try {
      window.history.replaceState(state, '', nextUrl);
    } catch (err) {
      console.warn('previewMode: replaceState failed; continuing without URL sync', err);
    }
  }
};

export const pushAppPath = (pathname: string, state: Record<string, unknown> = {}) => {
  if (typeof window === 'undefined') return;
  const nextUrl = buildPreviewAwarePath(pathname);
  if (window.location.pathname + window.location.search !== nextUrl) {
    try {
      window.history.pushState(state, '', nextUrl);
    } catch (err) {
      console.warn('previewMode: pushState failed; continuing without URL sync', err);
    }
  }
};
