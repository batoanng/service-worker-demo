import type { CachedAssetResult, CachedFeedResult, DemoFeedResponse } from '@/features/service-worker-demo/model/types';
import { withBasePath, withoutBasePath } from '@/shared/config';

export const MANUAL_CACHE_NAME = 'service-worker-demo-manual-cache-v1';
export const DEMO_FEED_URL = withBasePath('/demo-feed.json');
export const DEMO_IMAGE_URL = withBasePath('/learning-card.svg');

interface CacheApiDependencies {
  cacheStorage?: CacheStorage;
  fetchFn?: typeof fetch;
  now?: () => string;
}

function getCacheStorage(cacheStorage?: CacheStorage): CacheStorage | null {
  if (cacheStorage) {
    return cacheStorage;
  }

  if (typeof window === 'undefined' || !('caches' in window)) {
    return null;
  }

  return window.caches;
}

function getFetch(fetchFn?: typeof fetch): typeof fetch | null {
  if (fetchFn) {
    return fetchFn;
  }

  if (typeof fetch === 'undefined') {
    return null;
  }

  return fetch;
}

function createFeedResponse(data: DemoFeedResponse, cachedAt: string): Response {
  return new Response(JSON.stringify(data), {
    headers: {
      'content-type': 'application/json',
      'x-demo-cached-at': cachedAt,
    },
  });
}

export function isCacheApiSupported(cacheStorage?: CacheStorage): boolean {
  return Boolean(getCacheStorage(cacheStorage));
}

export async function fetchFeedWithManualCache({
  cacheStorage,
  fetchFn,
  now = () => new Date().toISOString(),
}: CacheApiDependencies = {}): Promise<CachedFeedResult> {
  /*
    This helper uses a network-first strategy:
    1. Try the network so the learner sees fresh data when online.
    2. Save the successful response in Cache API.
    3. Fall back to the cached response when the network fails.
  */
  const resolvedCaches = getCacheStorage(cacheStorage);
  const resolvedFetch = getFetch(fetchFn);

  if (!resolvedCaches || !resolvedFetch) {
    throw new Error('Cache API is not available in this browser.');
  }

  const cache = await resolvedCaches.open(MANUAL_CACHE_NAME);

  try {
    const response = await resolvedFetch(DEMO_FEED_URL, { cache: 'no-store' });

    if (!response.ok) {
      throw new Error(`Network request failed with status ${response.status}.`);
    }

    const payload = (await response.json()) as DemoFeedResponse;
    const cachedAt = now();

    await cache.put(DEMO_FEED_URL, createFeedResponse(payload, cachedAt));

    return {
      ...payload,
      cachedAt,
      source: 'network',
    };
  } catch (error) {
    const cachedResponse = await cache.match(DEMO_FEED_URL);

    if (!cachedResponse) {
      throw error;
    }

    const payload = (await cachedResponse.json()) as DemoFeedResponse;

    return {
      ...payload,
      cachedAt: cachedResponse.headers.get('x-demo-cached-at'),
      source: 'cache',
    };
  }
}

export async function warmManualAssetCache({
  cacheStorage,
  fetchFn,
  now = () => new Date().toISOString(),
}: CacheApiDependencies = {}): Promise<CachedAssetResult> {
  // Asset caching is even simpler: fetch the file once, then keep the full response for later.
  const resolvedCaches = getCacheStorage(cacheStorage);
  const resolvedFetch = getFetch(fetchFn);

  if (!resolvedCaches || !resolvedFetch) {
    throw new Error('Cache API is not available in this browser.');
  }

  const response = await resolvedFetch(DEMO_IMAGE_URL, { cache: 'no-store' });

  if (!response.ok) {
    throw new Error(`Asset request failed with status ${response.status}.`);
  }

  const cachedAt = now();
  const cache = await resolvedCaches.open(MANUAL_CACHE_NAME);

  await cache.put(
    DEMO_IMAGE_URL,
    new Response(await response.blob(), {
      headers: {
        'content-type': response.headers.get('content-type') ?? 'image/svg+xml',
        'x-demo-cached-at': cachedAt,
      },
    })
  );

  return {
    cachedAt,
    source: 'network',
    url: DEMO_IMAGE_URL,
  };
}

export async function listManualCacheEntries(cacheStorage?: CacheStorage): Promise<string[]> {
  // Listing keys is useful for a teaching UI because learners can see what the cache currently holds.
  const resolvedCaches = getCacheStorage(cacheStorage);

  if (!resolvedCaches) {
    return [];
  }

  const cache = await resolvedCaches.open(MANUAL_CACHE_NAME);
  const requests = await cache.keys();

  return requests.map((request) => withoutBasePath(new URL(request.url).pathname)).sort();
}
