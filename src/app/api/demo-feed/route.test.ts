import { GET } from './route';

describe('/api/demo-feed', () => {
  it('returns the demo feed payload', async () => {
    const response = await GET();
    const payload = await response.json();

    expect(payload.items).toHaveLength(4);
    expect(payload.items[0]).toEqual(
      expect.objectContaining({
        id: 'install-step',
      })
    );
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
