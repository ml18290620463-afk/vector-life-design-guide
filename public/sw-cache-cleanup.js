/* global self, caches, URL */
// Previous workers cached cover images separately from the revisioned precache.
// Limit retirement to known first-party assets in this cache.
const retiredCoverAssets = new Set([
  '/assets/vector-home/ribbon-clear.png',
  '/assets/vector-home/vector-wordmark-clear.png',
  '/assets/vector-home/silk-final-poster.webp',
  '/assets/vector-home/silk-mobile-poster.webp',
  '/assets/vector-home/silk-rise-mobile.webp',
  '/assets/vector-home/silk-rise-wide.webp',
  '/vector-brush-arrow-light-mask.png',
  '/vector-ice-atmosphere.webp',
  '/vector-ice-cover.webp',
  '/vector-klein-boat.png',
  '/og.png',
]);

async function retireCoverAssets() {
  const name = 'vector-static-assets';
  if (!(await caches.has(name))) return;
  const cache = await caches.open(name);
  for (const request of await cache.keys()) {
    const { origin, pathname } = new URL(request.url);
    if (origin === self.location.origin && retiredCoverAssets.has(pathname)) {
      await cache.delete(request);
    }
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([caches.delete('vector-api-cache'), retireCoverAssets()]));
});
