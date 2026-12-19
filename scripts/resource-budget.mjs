import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = 'dist';
const manifest = JSON.parse(readFileSync(join(root, '.vite/manifest.json'), 'utf8'));
const budget = JSON.parse(readFileSync('resource-budget.json', 'utf8'));
const initial = new Set();
const visited = new Set();
function visit(key) {
  if (visited.has(key)) return;
  visited.add(key);
  const item = manifest[key];
  if (!item) throw new Error(`Missing manifest entry: ${key}`);
  initial.add(item.file);
  for (const css of item.css ?? []) initial.add(css);
  for (const dependency of item.imports ?? []) visit(dependency);
}
for (const [key, item] of Object.entries(manifest)) if (item.isEntry) visit(key);
if (!initial.size) throw new Error('No initial resources found');
// Budget the full path from the cover through unlock to the first editor.
// Dynamic entry names can become shared chunks with hashed manifest keys.
for (const name of ['App', 'PrivateSpaceGate']) {
  const roots = Object.entries(manifest).filter(([, item]) => item.name === name);
  if (roots.length !== 1) throw new Error('Expected one startup root for ' + name);
  visit(roots[0][0]);
}
visit('features/now/NowFlow.tsx');
const size = (name) => statSync(join(root, name)).size;
const gzip = (name) => gzipSync(readFileSync(join(root, name))).length;
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const precache = [...new Set([...sw.matchAll(/\{url:"([^"]+)",revision:/g)].map((m) => m[1]))];
if (!precache.includes('index.html')) throw new Error('Cannot read generated precache manifest');
if (precache.some((name) => /\.onnx$|\.wasm$|^models\//.test(name)))
  throw new Error('Lazy model was precached');
// An incomplete precache can acknowledge a save and then fail to render Past.
// Every emitted local route and its static imports must be available on first install.
for (const item of Object.values(manifest)) {
  for (const asset of [item.file, ...(item.css ?? [])]) {
    if (!/\.(js|css)$/.test(asset) || /^assets\/(pdf|ort)-/.test(asset)) continue;
    if (!precache.includes(asset)) throw new Error(`Offline dependency missing: ${asset}`);
  }
}
for (const size of ['mobile', 'wide']) {
  if (!precache.includes(`assets/vector-home/silk-flow-${size}.webp`))
    throw new Error('Offline cover poster missing');
}
function files(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((item) =>
    item.isDirectory() ? files(join(directory, item.name)) : [join(directory, item.name)],
  );
}
const coverDir = join(root, 'assets', 'vector-home');
const silkFiles = ['mobile', 'wide'].flatMap((size) =>
  ['mp4', 'webm', 'webp'].map((format) => `silk-flow-${size}.${format}`),
);
const coverFiles = readdirSync(coverDir);
if (coverFiles.length !== silkFiles.length || silkFiles.some((file) => !coverFiles.includes(file)))
  throw new Error(
    'The cover must ship only the two silk animations (WebM and MP4) and matching posters',
  );
const models = files(join(root, 'models'));
const wasm = files(join(root, 'assets')).filter((name) => /ort-.*\.(wasm|mjs)$/.test(name));
const initialCssChunks = [...initial]
  .filter((name) => name.endsWith('.css'))
  .map((name) => ({ name, rawBytes: size(name), gzipBytes: gzip(name) }));
const result = {
  initialJsGzip: [...initial].filter((n) => n.endsWith('.js')).reduce((a, n) => a + gzip(n), 0),
  initialCssGzip: initialCssChunks.reduce((total, chunk) => total + chunk.gzipBytes, 0),
  precacheBytes: precache.reduce((a, n) => a + size(n), 0),
  lazyModelBytes: models.reduce((a, n) => a + statSync(n).size, 0),
  lazyRuntimeBytes: wasm.reduce((a, n) => a + statSync(n).size, 0),
};
console.log(
  JSON.stringify(
    {
      bytes: result,
      limits: budget,
      initialFiles: [...initial],
      initialCssChunks,
      precacheFiles: precache.length,
    },
    null,
    2,
  ),
);
for (const [key, actual] of Object.entries(result)) {
  if (!Number.isFinite(budget[key]) || actual > budget[key])
    throw new Error(`${key}: ${actual} exceeds ${budget[key]}`);
}
