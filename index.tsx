import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { requirePrivateSpace } from './services/spaceSession';
import LocalAppBoundary from './components/LocalAppBoundary';
import { AppUpdateNotice } from './components/AppUpdateNotice';
import './index.css';
import './styles/entrance-theme.css';
import './styles/global-type.css';
import './styles/interaction.css';
import { registerVectorServiceWorker } from './lib/pwaRegister';
import { ENABLE_BILLING, ENABLE_CLOUD_SYNC } from './lib/featureFlags';

const AccountBoundary = lazy(() =>
  import('./components/AccountBoundary').then((m) => ({ default: m.AccountBoundary })),
);
if (!ENABLE_CLOUD_SYNC) requirePrivateSpace();

if (process.env.SENTRY_DSN) void import('./lib/clientObservability').catch(() => undefined);

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

if (!ENABLE_BILLING && new URLSearchParams(window.location.search).get('pricing') === '1') {
  const url = new URL(window.location.href);
  url.searchParams.delete('pricing');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

// W3.2 — register the PWA service worker. No-ops in dev (unless
// VITE_PWA_DEV=1) and in environments without serviceWorker support.
registerVectorServiceWorker();

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    {ENABLE_CLOUD_SYNC ? (
      <Suspense fallback={null}>
        <AccountBoundary />
      </Suspense>
    ) : (
      <LocalAppBoundary />
    )}
    <AppUpdateNotice />
  </React.StrictMode>,
);
