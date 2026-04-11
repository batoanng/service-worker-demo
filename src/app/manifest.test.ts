import manifest from './manifest';

describe('manifest', () => {
  it('returns install metadata for the PWA demo', () => {
    expect(manifest()).toEqual(
      expect.objectContaining({
        display: 'standalone',
        name: 'Service Worker Learning Demo',
        short_name: 'SW Demo',
        start_url: '/',
        theme_color: '#0f172a',
      })
    );
    expect(manifest().icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ src: '/icon-192.svg' }),
        expect.objectContaining({ src: '/icon-maskable.svg', purpose: 'maskable' }),
      ])
    );
  });
});
