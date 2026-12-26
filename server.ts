import { EVENT_TAGS, LEGACY_EVENT_TAGS } from './features/now/constants/tags';
import express from 'express';
import compression from 'compression';
import type { Server } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import path from 'path';
import { existsSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createAiProxyAuth } from './server/aiProxyAuth';
import { registerStripeRoutes } from './server/stripeRoutes';
import { createMinter } from './server/licenseMinter';
import { formatLogError } from './server/scrubLog';
import { initServerObservability } from './server/observability';
import { registerAvatarChatRoutes } from './server/avatarChatRoutes';
import { registerAvatarGrowthRoutes } from './server/avatarGrowthRoutes';
import {
  chooseProvider,
  fetchOpenRouterFreeModels,
  resolveProviderModel,
  type Provider,
  type ProviderConfig,
} from './server/aiProviders';

// Initialise the optional Sentry SDK as early as possible so that any
// startup-time crash is captured. This is a no-op when SENTRY_DSN is unset,
// so local dev and self-hosted deployments without an account stay silent.
initServerObservability();

function loadEnvFileSafe(filePath: string) {
  if (!existsSync(filePath)) return;
  try {
    const content = readFileSync(filePath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
  } catch (error) {
    console.warn(`Failed to load env file ${filePath}:`, error);
  }
}

loadEnvFileSafe('.env.local');
loadEnvFileSafe('.env');

const sanitizeEnv = (value: string | undefined) => value?.trim().replace(/^['"]|['"]$/g, '') || '';

const parseList = (value: string | undefined): string[] =>
  sanitizeEnv(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const isProduction = process.env.NODE_ENV === 'production';

const env = {
  port: Number(process.env.PORT || 3000),
  // Default to loopback. Operators must opt-in to bind on all interfaces.
  host: process.env.HOST || '127.0.0.1',
  forcedProvider: sanitizeEnv(process.env.AI_PROVIDER).toLowerCase() as Provider | '',
  openrouterKey: sanitizeEnv(process.env.OPENROUTER_API_KEY),
  openrouterModel: sanitizeEnv(process.env.OPENROUTER_MODEL) || 'google/gemma-3-12b-it:free',
  openrouterReferer: sanitizeEnv(process.env.OPENROUTER_REFERER) || 'http://localhost:3000',
  openrouterTitle: sanitizeEnv(process.env.OPENROUTER_TITLE) || 'VECTOR Life Design Guide',
  openrouterTimeoutMs: Number(process.env.OPENROUTER_TIMEOUT_MS || 60_000),
  openrouterJsonMode: sanitizeEnv(process.env.OPENROUTER_JSON_MODE).toLowerCase() === 'true',
  geminiKey: sanitizeEnv(process.env.GEMINI_API_KEY),
  geminiModel: sanitizeEnv(process.env.GEMINI_MODEL) || 'gemini-2.5-flash',
  httpsEnabled: sanitizeEnv(process.env.HTTPS).toLowerCase() === 'true',
  httpsKeyPath: sanitizeEnv(process.env.HTTPS_KEY),
  httpsCertPath: sanitizeEnv(process.env.HTTPS_CERT),
  aiAccessToken:
    sanitizeEnv(process.env.AI_ACCESS_TOKEN) || sanitizeEnv(process.env.MORNING_STAR_ACCESS_TOKEN),
  aiAllowedOrigins: parseList(
    process.env.AI_ALLOWED_ORIGINS || process.env.MORNING_STAR_ALLOWED_ORIGINS,
  ),
  // Phase 5.2 — Stripe billing. All four are optional; when ANY
  // is missing, the Stripe routes are not registered and the
  // /pricing UI surfaces "billing not configured on this server".
  stripeSecretKey: sanitizeEnv(process.env.STRIPE_SECRET_KEY),
  stripeWebhookSecret: sanitizeEnv(process.env.STRIPE_WEBHOOK_SECRET),
  licenseMasterSecretKeyBase64: sanitizeEnv(process.env.VECTOR_LICENSE_MASTER_SECRET_KEY_BASE64),
  licenseMasterKid: sanitizeEnv(process.env.VECTOR_LICENSE_MASTER_KID) || 'vector-master-2026',
  publicOrigin: sanitizeEnv(process.env.VECTOR_PUBLIC_ORIGIN) || 'http://localhost:3000',
  trustProxy: sanitizeEnv(process.env.VECTOR_TRUST_PROXY).toLowerCase() === 'true',
};

const buildDefaultAllowedOrigins = (): string[] => {
  const origins = new Set<string>();
  const port = Number.isFinite(env.port) ? env.port : 3000;
  for (const host of ['localhost', '127.0.0.1']) {
    origins.add(`http://${host}:${port}`);
    origins.add(`https://${host}:${port}`);
  }
  return Array.from(origins);
};

const allowedOriginSet = new Set(
  env.aiAllowedOrigins.length > 0 ? env.aiAllowedOrigins : buildDefaultAllowedOrigins(),
);

const nowMoodTags = new Set([
  '平静',
  '开心',
  '兴奋',
  '焦虑',
  '疲惫',
  '迷茫',
  '难过',
  '愤怒',
  '感动',
]);
const nowEventTags = new Set([...EVENT_TAGS, ...LEGACY_EVENT_TAGS]);

const isValidCustomAnchor = (value: string) => value.length >= 2 && value.length <= 12;

const validateNowMaterials = (materials: unknown): { ok: true } | { ok: false; error: string } => {
  if (!Array.isArray(materials)) return { ok: false, error: 'materials must be an array' };
  const counts = { image: 0, video: 0, link: 0, audio: 0 };
  for (const material of materials) {
    if (!material || typeof material !== 'object') return { ok: false, error: 'invalid material' };
    const type = (material as { type?: unknown }).type;
    if (type !== 'image' && type !== 'video' && type !== 'link' && type !== 'audio') {
      return { ok: false, error: 'invalid material type' };
    }
    counts[type] += 1;
  }
  if (counts.image > 8) return { ok: false, error: 'too many images' };
  if (counts.video > 1) return { ok: false, error: 'too many videos' };
  if (counts.link > 1) return { ok: false, error: 'too many links' };
  if (counts.audio > 1) return { ok: false, error: 'too many audio materials' };
  if (counts.video > 0 && (counts.image > 0 || counts.link > 0 || counts.audio > 0)) {
    return { ok: false, error: 'video is mutually exclusive' };
  }
  if (counts.link > 0 && (counts.image > 0 || counts.video > 0)) {
    return { ok: false, error: 'link is mutually exclusive with image/video' };
  }
  return { ok: true };
};

const validateNowRecordPayload = (body: unknown): { ok: true } | { ok: false; error: string } => {
  if (!body || typeof body !== 'object') return { ok: false, error: 'invalid body' };
  const payload = body as {
    text?: unknown;
    materials?: unknown;
    mood_tags?: unknown;
    event_tags?: unknown;
    source?: unknown;
  };
  const text = typeof payload.text === 'string' ? payload.text.trim() : '';
  const materials = Array.isArray(payload.materials) ? payload.materials : [];
  if (!text && materials.length === 0) return { ok: false, error: 'content is required' };
  if (
    !Array.isArray(payload.mood_tags) ||
    payload.mood_tags.length < 1 ||
    payload.mood_tags.length > 3
  ) {
    return { ok: false, error: 'mood_tags must contain 1-3 tags' };
  }
  if (
    !Array.isArray(payload.event_tags) ||
    payload.event_tags.length < 1 ||
    payload.event_tags.length > 3
  ) {
    return { ok: false, error: 'event_tags must contain 1-3 tags' };
  }
  if (payload.mood_tags.some((tag) => typeof tag !== 'string' || !nowMoodTags.has(tag))) {
    return { ok: false, error: 'invalid mood tag' };
  }
  if (
    payload.event_tags.some(
      (tag) => typeof tag !== 'string' || (!nowEventTags.has(tag) && !isValidCustomAnchor(tag)),
    )
  ) {
    return { ok: false, error: 'invalid event tag' };
  }
  if (payload.source !== 'manual') {
    return { ok: false, error: 'invalid source' };
  }
  return validateNowMaterials(materials);
};

// Provider config snapshot — derived once at module load. Passed into
// every server/aiProviders.ts helper so those modules don't have to
// reach into process.env themselves (makes them unit-testable in
// isolation).
const providerConfig: ProviderConfig = {
  forcedProvider: env.forcedProvider,
  openrouterKey: env.openrouterKey,
  openrouterModel: env.openrouterModel,
  openrouterReferer: env.openrouterReferer,
  openrouterTitle: env.openrouterTitle,
  openrouterJsonMode: env.openrouterJsonMode,
  geminiKey: env.geminiKey,
  geminiModel: env.geminiModel,
};

const requireAiProxyAuth = createAiProxyAuth({
  allowedOrigins: allowedOriginSet,
  accessToken: env.aiAccessToken,
  requireToken:
    isProduction ||
    !['localhost', '127.0.0.1', '::1'].includes(env.host) ||
    Boolean(env.aiAccessToken || env.openrouterKey || env.geminiKey),
});

async function startServer() {
  const app = express();
  const port = Number.isFinite(env.port) ? env.port : 3000;
  const shouldTrustProxy =
    env.trustProxy || /^https:\/\/[^/]+\.trycloudflare\.com$/i.test(env.publicOrigin);

  if (shouldTrustProxy) {
    app.set('trust proxy', 1);
  }

  const aiRequestLimiter = rateLimit({
    windowMs: Number(
      process.env.AI_RATE_LIMIT_WINDOW_MS ||
        process.env.MORNING_STAR_RATE_LIMIT_WINDOW_MS ||
        60_000,
    ),
    limit: Number(process.env.AI_RATE_LIMIT_MAX || process.env.MORNING_STAR_RATE_LIMIT_MAX || 5),
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many AI requests. Please try again later.' },
  });

  const modelsListLimiter = rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.disable('x-powered-by');

  // CSP is intentionally relaxed in development so Vite middleware HMR works.
  // In production we emit a strict policy that still allows the upstream AI
  // hosts the proxy can call, plus the inline styles emitted by Tailwind 4.
  const productionCspDirectives = {
    defaultSrc: ["'self'"],
    baseUri: ["'self'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'self'"],
    formAction: ["'self'"],
    imgSrc: ["'self'", 'data:', 'blob:'],
    mediaSrc: ["'self'", 'data:', 'blob:'],
    fontSrc: ["'self'", 'data:'],
    styleSrc: ["'self'", "'unsafe-inline'"],
    scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
    connectSrc: [
      "'self'",
      'https://openrouter.ai',
      'https://generativelanguage.googleapis.com',
      ...(process.env.VITE_SUPABASE_URL ? [new URL(process.env.VITE_SUPABASE_URL).origin] : []),
    ],
    workerSrc: ["'self'", 'blob:'],
    upgradeInsecureRequests: [],
  };

  app.use(
    helmet({
      contentSecurityPolicy: isProduction
        ? { useDefaults: false, directives: productionCspDirectives }
        : false,
      crossOriginEmbedderPolicy: false,
    }),
  );
  // Phase 5.2 — the Stripe webhook route needs raw bytes for
  // signature verify. Skip the global JSON parser for that
  // single path; the webhook route registrar mounts its own
  // `express.raw()` inside the handler chain.
  app.use((req, res, next) => {
    if (req.path === '/api/stripe/webhook') return next();
    // Chat can contain 120 saved turns plus reference memories.
    const limit = req.path === '/api/v1/avatar/chat' ? '4mb' : '128kb';
    return express.json({ limit })(req, res, next);
  });

  app.get('/api/health', (_req, res) => {
    const provider = chooseProvider(providerConfig);
    const model = provider ? resolveProviderModel(providerConfig, provider) : null;
    res.json({ status: 'ok', provider, model });
  });

  app.post('/api/v1/records', (req, res) => {
    const validation = validateNowRecordPayload(req.body);
    if (validation.ok === false) {
      res.status(400).json({ error: validation.error });
      return;
    }
    // No remote storage adapter is configured. Never acknowledge an unpersisted write.
    res.status(501).json({ error: 'Remote record storage is not available' });
  });

  registerAvatarGrowthRoutes(app, [requireAiProxyAuth, aiRequestLimiter]);
  registerAvatarChatRoutes(app, providerConfig, [requireAiProxyAuth, aiRequestLimiter]);

  app.get('/api/models', modelsListLimiter, requireAiProxyAuth, async (_req, res) => {
    const requestId = randomUUID();
    res.setHeader('X-Request-Id', requestId);
    if (!env.openrouterKey) {
      res.status(503).json({
        error: 'OPENROUTER_API_KEY not configured',
        requestId,
      });
      return;
    }

    try {
      const models = await fetchOpenRouterFreeModels(providerConfig);
      res.json({
        provider: 'openrouter',
        defaultModel: env.openrouterModel,
        count: models.length,
        models,
      });
    } catch (error) {
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'openrouter_models_failed',
          requestId,
          error: formatLogError(error),
        }),
      );
      res.status(502).json({ error: 'Failed to fetch OpenRouter models', requestId });
    }
  });

  /* -------------------------------------------------------------- *
   * Phase 5.2 — Stripe billing.                                    *
   *                                                                 *
   * Mounted ONLY when all four required env vars are set. Missing  *
   * any of them logs a one-line warning at startup; the client     *
   * pricing page treats /api/checkout/create-session 404 as       *
   * "billing not yet configured on this server" and shows a       *
   * graceful "contact support" copy instead of a hard error.      *
   * -------------------------------------------------------------- */
  if (env.stripeSecretKey && env.stripeWebhookSecret && env.licenseMasterSecretKeyBase64) {
    try {
      const minter = createMinter({
        secretKeyBase64: env.licenseMasterSecretKeyBase64,
        kid: env.licenseMasterKid,
      });
      registerStripeRoutes(app, {
        minter,
        stripeSecretKey: env.stripeSecretKey,
        webhookSecret: env.stripeWebhookSecret,
        publicOrigin: env.publicOrigin,
      });
      console.info(`[stripe] billing routes mounted (kid=${env.licenseMasterKid})`);
    } catch (err) {
      console.error('[stripe] failed to bootstrap billing routes:', formatLogError(err));
    }
  } else {
    console.warn(
      '[stripe] billing routes NOT mounted (set STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET + VECTOR_LICENSE_MASTER_SECRET_KEY_BASE64 to enable).',
    );
  }

  if (process.env.NODE_ENV !== 'production' && process.env.VECTOR_SERVE_BUILD !== '1') {
    if (process.env.VITE_PWA_DEV !== '1') {
      // Retire a cached build on this preview origin without reloading open editors.
      app.get('/sw.js', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(
          "self.addEventListener('install', (e) => e.waitUntil(self.skipWaiting()));" +
            "self.addEventListener('activate', (e) => e.waitUntil(self.registration.unregister()));",
        );
      });
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { allowedHosts: true, middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    // Mounted after the API routes. Only public application text is compressed.
    app.use(
      compression({
        threshold: 1024,
        filter(req, res) {
          if (
            !['GET', 'HEAD'].includes(req.method) ||
            /^\/api(?:\/|$)/.test(req.path) ||
            req.headers.range
          )
            return false;
          return (
            /^(text\/(html|css|javascript|plain)|application\/(javascript|json|manifest\+json)|image\/svg\+xml)\b/i.test(
              String(res.getHeader('Content-Type') ?? ''),
            ) && compression.filter(req, res)
          );
        },
      }),
    );
    // Long-cache hashed assets (filenames already include a content hash so
    // the browser can keep them indefinitely); never cache index.html so a
    // client always picks up the latest manifest after a deploy.
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        immutable: true,
        maxAge: '1y',
        setHeaders: (res, filePath) => {
          if (
            path.basename(filePath) === 'vector-icon.svg' ||
            path.dirname(filePath).endsWith('vector-home')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
            return;
          }
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        },
      }),
    );
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('*all', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      // Resolve within the public build root; a parent worktree may live under .codex.
      res.sendFile('index.html', { root: distPath });
    });
  }

  const httpsOptions =
    env.httpsEnabled && env.httpsKeyPath && env.httpsCertPath
      ? {
          key: readFileSync(env.httpsKeyPath),
          cert: readFileSync(env.httpsCertPath),
        }
      : null;
  const protocol = httpsOptions ? 'https' : 'http';
  const httpServer: Server = httpsOptions
    ? createHttpsServer(httpsOptions, app).listen(port, env.host, () => {
        logStartup(protocol, port);
      })
    : app.listen(port, env.host, () => {
        logStartup(protocol, port);
      });

  function logStartup(activeProtocol: 'http' | 'https', activePort: number) {
    const provider = chooseProvider(providerConfig);
    console.log(`Server running on ${activeProtocol}://${env.host}:${activePort}`);
    if (env.host === '0.0.0.0') {
      console.warn(
        'Server is bound to 0.0.0.0; ensure AI_ALLOWED_ORIGINS / AI_ACCESS_TOKEN are configured for shared networks.',
      );
    }
    if (provider) {
      const model = provider === 'openrouter' ? env.openrouterModel : env.geminiModel;
      console.log(`AI provider: ${provider} (model: ${model})`);
    } else {
      console.log('AI provider: not configured (set OPENROUTER_API_KEY or GEMINI_API_KEY)');
    }
  }

  // Graceful shutdown: stop accepting new connections, let in-flight
  // requests finish (longest AI calls are ≈ 60s), then close. This
  // is required for K8s / PM2 / docker stop to roll without dropping
  // requests with 502.
  const gracefulShutdown = (signal: string) => {
    console.info(JSON.stringify({ level: 'info', event: 'shutdown_begin', signal }));
    const forceTimer = setTimeout(() => {
      console.warn(JSON.stringify({ level: 'warn', event: 'shutdown_force', signal }));
      process.exit(1);
    }, env.openrouterTimeoutMs + 5000);
    forceTimer.unref();
    httpServer.close((err) => {
      clearTimeout(forceTimer);
      if (err) {
        console.error(
          JSON.stringify({ level: 'error', event: 'shutdown_error', error: formatLogError(err) }),
        );
        process.exit(1);
      }
      console.info(JSON.stringify({ level: 'info', event: 'shutdown_complete', signal }));
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer();
