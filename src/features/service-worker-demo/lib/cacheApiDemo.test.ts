import {
  DEMO_FEED_URL,
  DEMO_IMAGE_URL,
  fetchFeedWithManualCache,
  isCacheApiSupported,
  listManualCacheEntries,
  warmManualAssetCache,
} from './cacheApiDemo';

function createCacheStorageMock(): CacheStorage {
  const entries = new Map<string, Response>();

  const normaliseKey = (input: RequestInfo | URL) => {
    if (typeof input === 'string') {
      return new URL(input, 'https://demo.test').toString();
    }

    if (input instanceof URL) {
      return input.toString();
    }

    return new URL(input.url).toString();
  };

  return {
    delete: jest.fn(),
    has: jest.fn(),
    keys: jest.fn(),
    match: jest.fn(),
    open: jest.fn(async () => ({
      add: jest.fn(),
      addAll: jest.fn(),
      delete: jest.fn(),
      keys: jest.fn(async () => Array.from(entries.keys()).map((key) => new Request(key))),
      match: jest.fn(async (input) => {
        const cachedResponse = entries.get(normaliseKey(input));

        return cachedResponse ? cachedResponse.clone() : undefined;
      }),
      matchAll: jest.fn(),
      put: jest.fn(async (input, response) => {
        entries.set(normaliseKey(input), response.clone());
      }),
    })),
  } as unknown as CacheStorage;
}

describe('cacheApiDemo', () => {
  it('reports whether Cache API is available', () => {
    expect(isCacheApiSupported()).toBe(false);
    expect(isCacheApiSupported(createCacheStorageMock())).toBe(true);
  });

  it('fetches the feed from the network and stores it in Cache API', async () => {
    const cacheStorage = createCacheStorageMock();
    const fetchFn = jest.fn(async () =>
      new Response(
        JSON.stringify({
          generatedAt: '2026-04-11T00:00:00.000Z',
          items: [{ id: 'one', title: 'Cached lesson', summary: 'Network result', category: 'Offline', readTime: '2 min' }],
        }),
        {
          headers: {
            'content-type': 'application/json',
          },
          status: 200,
        }
      )
    );

    const result = await fetchFeedWithManualCache({
      cacheStorage,
      fetchFn: fetchFn as typeof fetch,
      now: () => '2026-04-11T00:05:00.000Z',
    });

    expect(result.source).toBe('network');
    expect(result.cachedAt).toBe('2026-04-11T00:05:00.000Z');
    expect(result.items[0]?.title).toBe('Cached lesson');
    expect(fetchFn).toHaveBeenCalledWith(DEMO_FEED_URL, { cache: 'no-store' });
    expect(await listManualCacheEntries(cacheStorage)).toEqual(['/demo-feed.json']);
  });

  it('falls back to the cached feed when the network request fails', async () => {
    const cacheStorage = createCacheStorageMock();
    const successfulFetch = jest.fn(async () =>
      new Response(
        JSON.stringify({
          generatedAt: '2026-04-11T00:00:00.000Z',
          items: [{ id: 'one', title: 'Cached lesson', summary: 'Network result', category: 'Offline', readTime: '2 min' }],
        }),
        {
          headers: {
            'content-type': 'application/json',
          },
          status: 200,
        }
      )
    );

    await fetchFeedWithManualCache({
      cacheStorage,
      fetchFn: successfulFetch as typeof fetch,
      now: () => '2026-04-11T00:05:00.000Z',
    });

    const failingFetch = jest.fn(async () => {
      throw new Error('offline');
    });

    const result = await fetchFeedWithManualCache({
      cacheStorage,
      fetchFn: failingFetch as typeof fetch,
      now: () => '2026-04-11T00:10:00.000Z',
    });

    expect(result.source).toBe('cache');
    expect(result.cachedAt).toBe('2026-04-11T00:05:00.000Z');
    expect(result.items[0]?.title).toBe('Cached lesson');
  });

  it('stores an image asset in Cache API', async () => {
    const cacheStorage = createCacheStorageMock();
    const fetchFn = jest.fn(async () =>
      new Response('<svg />', {
        headers: {
          'content-type': 'image/svg+xml',
        },
        status: 200,
      })
    );

    const result = await warmManualAssetCache({
      cacheStorage,
      fetchFn: fetchFn as typeof fetch,
      now: () => '2026-04-11T00:15:00.000Z',
    });

    expect(result).toEqual({
      cachedAt: '2026-04-11T00:15:00.000Z',
      source: 'network',
      url: DEMO_IMAGE_URL,
    });
    expect(await listManualCacheEntries(cacheStorage)).toEqual(['/learning-card.svg']);
  });
});
