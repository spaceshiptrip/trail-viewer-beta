const shell = {"build":"20261216.163005","html":"<!doctype html>\n<html lang=\"en\">\n  <head>\n    <meta charset=\"UTF-8\" />\n    <link rel=\"icon\" type=\"image/svg+xml\" href=\"/vite.svg\" />\n    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />\n    <title>Trail Viewer Beta</title>\n    <link rel=\"preconnect\" href=\"https://fonts.googleapis.com\">\n    <link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n    <link href=\"https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap\" rel=\"stylesheet\">\n    <link rel=\"stylesheet\" href=\"https://unpkg.com/leaflet@1.9.4/dist/leaflet.css\" />\n    <script type=\"module\" crossorigin src=\"/trail-viewer-beta/assets/index-DhGCNo1X.js\"></script>\n    <link rel=\"stylesheet\" crossorigin href=\"/trail-viewer-beta/assets/index-BBPF7p8n.css\">\n  </head>\n  <body>\n    <div id=\"root\"></div>\n  </body>\n</html>\n","assets":["assets/index-BBPF7p8n.css","assets/index-DhGCNo1X.js"],"channel":{"beta":true,"title":"Trail Viewer Beta","base":"/trail-viewer-beta/","catalog":"/trail-viewer/","shellPrefix":"trail-viewer-beta:trail-viewer-shell-","tiles":"trail-viewer-beta:trail-explorer-tiles-v1","data":"trail-viewer-beta:trail-explorer-app-v1","database":"trail-viewer-beta:trail-viewer-local"}};
// Vite prepends the matching HTML, build ID and hashed asset paths.
const base = self.registration.scope;
const { shellPrefix: prefix, tiles, data } = shell.channel;
const catalogBase = new URL(shell.channel.catalog, base).href;
const current = prefix + shell.build;
const absolute = path => new URL(path, base).href;

self.addEventListener('install', event => event.waitUntil(install()));
async function install() {
  if (new URL(base).pathname !== shell.channel.base) throw Error('Unexpected worker scope');
  if (new URL(self.location.href).searchParams.get('build') !== shell.build) {
    throw Error('Deployment still propagating');
  }
  const cache = await caches.open(current);
  await cache.addAll(shell.assets.map(absolute));
  // First visit may have fetched the catalog before the worker took control.
  const catalog = await caches.open(data);
  const manifest = catalogBase + 'tracks/manifest.json';
  if (!await catalog.match(manifest)) await catalog.add(manifest);
  await self.skipWaiting();
}

self.addEventListener('activate', event => event.waitUntil(activate()));
async function activate() {
  await self.clients.claim();
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && name < current) await caches.delete(name);
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (shell.channel.beta && url.origin === 'https://s3.amazonaws.com' &&
      url.pathname.startsWith('/elevation-tiles-prod/terrarium/')) {
    event.respondWith(cacheFirst(tiles, request));
    return;
  }
  if (/^tile(-cyclosm)?\.openstreetmap\.(org|fr)$|^tile\.(thunderforest|tracestrack)\.com$/.test(url.hostname)) {
    event.respondWith(cacheFirst(tiles, request));
    return;
  }
  if (url.href.startsWith(catalogBase) && /^(tracks|peaks)\//.test(url.href.slice(catalogBase.length))) {
    event.respondWith(networkFirst(request));
    return;
  }
  if (!url.href.startsWith(base)) return;
  const path = url.pathname.slice(new URL(base).pathname.length);
  if (request.mode === 'navigate' && (!path || path === 'index.html')) {
    event.respondWith(new Response(shell.html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  } else if (path.startsWith('assets/')) {
    event.respondWith(cacheFirst(current, request));
  }
  // Never cache version checks, weather, elevation requests or unrelated apps.
});

async function cacheFirst(name, request) {
  const cache = await caches.open(name);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone()).catch(() => {});
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(data);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch (error) {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw error;
  }
}
