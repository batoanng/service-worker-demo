/*
  This is a handwritten service worker for learning purposes.
  It stays in /public so the browser can download it directly as /sw.js.
*/

const DEMO_SW_VERSION = 'v1.0.0';
const SHELL_CACHE_NAME = `service-worker-demo-shell-${DEMO_SW_VERSION}`;
const RUNTIME_CACHE_NAME = `service-worker-demo-runtime-${DEMO_SW_VERSION}`;
const BASE_PATH = self.location.pathname.replace(/\/sw\.js$/, '');

function withBasePath(path) {
  if (path === '/') {
    return BASE_PATH ? `${BASE_PATH}/` : '/';
  }

  return `${BASE_PATH}${path}`;
}

const DEMO_FEED_URL = withBasePath('/demo-feed.json');
const DEMO_IMAGE_URL = withBasePath('/learning-card.svg');
const ICON_192_URL = withBasePath('/icon-192.svg');
const OFFLINE_URL = withBasePath('/offline.html');

/*
  The shell cache stores files that make the app feel available immediately.
  In a typical React app this includes:
  - the main HTML shell
  - built JS and CSS
  - icons
  - an offline fallback page

  This Next.js demo explicitly precaches the route shell and icons, then caches
  hashed JS/CSS assets with a cache-first strategy after the first request.
*/
const PRECACHE_URLS = [
  withBasePath('/'),
  OFFLINE_URL,
  DEMO_IMAGE_URL,
  withBasePath('/icon-192.svg'),
  withBasePath('/icon-512.svg'),
  withBasePath('/icon-maskable.svg'),
  withBasePath('/manifest.webmanifest'),
];

self.addEventListener('install', (event) => {
  /*
    During install we cache the shell once.
    We do NOT call skipWaiting here because the demo wants to show the normal
    “waiting worker” update flow instead of forcing every update immediately.
  */
  event.waitUntil(
    (async () => {
      const shellCache = await caches.open(SHELL_CACHE_NAME);

      await shellCache.addAll(PRECACHE_URLS);
    })()
  );
});

self.addEventListener('activate', (event) => {
  /*
    Activate is the place to remove old cache versions.
    After cleanup, clients.claim() lets currently open tabs talk to the new worker.
  */
  event.waitUntil(
    (async () => {
      const cacheKeys = await caches.keys();

      await Promise.all(
        cacheKeys.map((cacheKey) => {
          if (cacheKey === SHELL_CACHE_NAME || cacheKey === RUNTIME_CACHE_NAME) {
            return Promise.resolve();
          }

          return caches.delete(cacheKey);
        })
      );

      await self.clients.claim();
      await notifyAllClients({ type: 'SW_ACTIVATED', version: DEMO_SW_VERSION });
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const requestUrl = new URL(request.url);

  if (request.method !== 'GET') {
    return;
  }

  /*
    Navigation requests get a network-first strategy.
    That keeps the page fresh when the network works, but still falls back to
    cached HTML or /offline.html when the user is offline.
  */
  if (request.mode === 'navigate') {
    event.respondWith(networkFirstDocument(request));

    return;
  }

  /*
    API-style GET requests work well with network-first or stale-while-revalidate.
    This demo keeps it simple with network-first so the learner sees fresh data
    when online and a cached response when offline.
  */
  if (
    requestUrl.origin === self.location.origin &&
    (requestUrl.pathname === DEMO_FEED_URL || requestUrl.pathname === DEMO_IMAGE_URL)
  ) {
    event.respondWith(networkFirstRuntime(request));

    return;
  }

  /*
    Static same-origin assets use cache-first once fetched.
    This keeps scripts, styles, fonts, and images fast on repeat visits.
    It is the classic “cache-first for static assets” part of offline mode.
  */
  if (
    requestUrl.origin === self.location.origin &&
    ['font', 'image', 'script', 'style'].includes(request.destination)
  ) {
    event.respondWith(cacheFirstAsset(request));
  }
});

self.addEventListener('message', (event) => {
  const data = event.data;

  if (!data || typeof data !== 'object') {
    return;
  }

  /*
    The page can ask the waiting worker to become active immediately.
    This powers an “Update now” button in the UI.
  */
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();

    return;
  }

  /*
    The page can ask the worker to announce its current version.
    That keeps the UI and worker in sync.
  */
  if (data.type === 'GET_VERSION') {
    respondToSource(event.source, { type: 'SW_ACTIVATED', version: DEMO_SW_VERSION });

    return;
  }

  /*
    This demo uses a local notification to imitate a release alert without
    needing a push backend or VAPID keys.
  */
  if (data.type === 'SHOW_DEMO_NOTIFICATION') {
    event.waitUntil(
      self.registration.showNotification(data.title || 'Service worker demo', {
        body: `The worker says ${data.version} is ready. In a real app this could come from Web Push.`,
        icon: ICON_192_URL,
        tag: 'service-worker-demo-release',
      })
    );
  }
});

async function networkFirstDocument(request) {
  try {
    const response = await fetch(request);
    const runtimeCache = await caches.open(RUNTIME_CACHE_NAME);

    if (response.ok) {
      await runtimeCache.put(request, response.clone());
    }

    return response;
  } catch {
    const cachedPage = await caches.match(request);

    if (cachedPage) {
      return cachedPage;
    }

    return (await caches.match(OFFLINE_URL)) || Response.error();
  }
}

async function networkFirstRuntime(request) {
  const runtimeCache = await caches.open(RUNTIME_CACHE_NAME);

  try {
    const response = await fetch(request);

    if (response.ok) {
      await runtimeCache.put(request, response.clone());
    }

    return response;
  } catch {
    const cachedResponse = await runtimeCache.match(request);

    if (cachedResponse) {
      return cachedResponse;
    }

    throw new Error('Runtime cache miss');
  }
}

async function cacheFirstAsset(request) {
  const cachedResponse = await caches.match(request);

  if (cachedResponse) {
    return cachedResponse;
  }

  const networkResponse = await fetch(request);

  if (networkResponse.ok) {
    const runtimeCache = await caches.open(RUNTIME_CACHE_NAME);

    await runtimeCache.put(request, networkResponse.clone());
  }

  return networkResponse;
}

async function notifyAllClients(message) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });

  clients.forEach((client) => client.postMessage(message));
}

function respondToSource(source, message) {
  if (source && 'postMessage' in source) {
    source.postMessage(message);

    return;
  }

  void notifyAllClients(message);
}
