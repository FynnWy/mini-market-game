const scope = self.registration.scope;
const { version, assets, edition } = self.marketBuild;
const namespace = edition === 'flight' ? 'mini-market' : `mini-market-${edition}`;
const prefix = `${namespace}|${scope}|`;
const cacheName = prefix + version;
const requests = assets.map(
  ([path, integrity]) => new Request(new URL(path, scope), { cache: 'reload', integrity }),
);
const assetUrls = new Set(requests.map(({ url }) => url));
const indexUrl = new URL('index.html', scope).href;

async function precache() {
  // addAll commits atomically. Integrity pins even unhashed public assets to this build.
  const cache = await caches.open(cacheName);
  await cache.addAll(requests);
}

self.addEventListener('install', (event) => {
  // A successful update waits until the windows using the previous build have closed.
  event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await Promise.all(
        (await caches.keys())
          .filter((name) => name.startsWith(prefix) && name !== cacheName)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  const isStartPage =
    event.request.mode === 'navigate' && (url.href === scope || url.href === indexUrl);
  if (!isStartPage && !assetUrls.has(url.href)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const cached = await cache.match(isStartPage ? indexUrl : url.href);
      if (!cached) return fetch(event.request);
      // Some hosts redirect index.html to the directory URL. WebKit rejects the
      // cached redirected response for navigations, even after reaching the final URL.
      if (isStartPage && cached.redirected) {
        return new Response(cached.body, {
          status: cached.status,
          statusText: cached.statusText,
          headers: cached.headers,
        });
      }
      return cached;
    })(),
  );
});

self.addEventListener('message', (event) => {
  const reply = event.ports[0];
  if (event.data !== 'market-offline-status' || !reply) return;
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(cacheName);
        const cached = new Set((await cache.keys()).map(({ url }) => url));
        if (!requests.every(({ url }) => cached.has(url))) await precache();
        reply.postMessage(true);
      } catch {
        reply.postMessage(false);
      }
    })(),
  );
});
