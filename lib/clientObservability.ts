import * as Sentry from '@sentry/react';
import { initWebVitalsReporter } from './vitals';

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  // Phase 4 §W1.5 — release matches the SHA the CI sentry-cli step
  // uploaded sourcemaps under, so Sentry can de-minify stack traces
  // automatically. Falls back to undefined (Sentry's own auto-detect)
  // if the build didn't set the env var.
  release: process.env.SENTRY_RELEASE || undefined,
  environment:
    process.env.SENTRY_ENV ||
    (process.env.NODE_ENV === 'production' ? 'production' : 'development'),
  sendDefaultPii: false,
  beforeSend(event) {
    if (event.request) {
      delete event.request.cookies;
      delete event.request.headers;
      delete event.request.data;
    }
    // User-entered text, URLs and form activity never belong in diagnostics.
    delete event.breadcrumbs;
    delete event.extra;
    delete event.user;
    delete event.request;
    if (event.message) event.message = '[private application event]';
    if (event.exception?.values) {
      for (const value of event.exception.values) {
        if (value?.value) value.value = '[private application error]';
      }
    }
    return event;
  },
  beforeBreadcrumb(breadcrumb) {
    if (breadcrumb?.category === 'console' || breadcrumb?.category?.startsWith('ui.')) return null;
    return {
      category: breadcrumb.category,
      level: breadcrumb.level,
      timestamp: breadcrumb.timestamp,
    };
  },
});
initWebVitalsReporter();
