import {
  DEFAULT_PREFERENCES,
  patchDemoPreferences,
  readDemoPreferences,
  saveDemoPreferences,
} from './localPreferences';

function createStorageMock(): Storage {
  const storage = new Map<string, string>();

  return {
    clear: () => storage.clear(),
    getItem: (key) => storage.get(key) ?? null,
    key: (index) => Array.from(storage.keys())[index] ?? null,
    get length() {
      return storage.size;
    },
    removeItem: (key) => {
      storage.delete(key);
    },
    setItem: (key, value) => {
      storage.set(key, value);
    },
  };
}

describe('localPreferences', () => {
  it('returns the default preferences when storage is empty', () => {
    expect(readDemoPreferences(createStorageMock())).toEqual(DEFAULT_PREFERENCES);
  });

  it('saves and reads preferences as a round trip', () => {
    const storage = createStorageMock();

    saveDemoPreferences(
      {
        accentTone: 'forest',
        focusPanel: 'cache-api',
        hideTips: true,
      },
      storage
    );

    expect(readDemoPreferences(storage)).toEqual({
      accentTone: 'forest',
      focusPanel: 'cache-api',
      hideTips: true,
    });
  });

  it('falls back to defaults when stored JSON is invalid', () => {
    const storage = createStorageMock();

    storage.setItem('service-worker-demo.preferences', '{not-valid-json');

    expect(readDemoPreferences(storage)).toEqual(DEFAULT_PREFERENCES);
  });

  it('patches only the requested preference fields', () => {
    const storage = createStorageMock();

    saveDemoPreferences(DEFAULT_PREFERENCES, storage);

    const nextPreferences = patchDemoPreferences(
      {
        accentTone: 'tide',
      },
      storage
    );

    expect(nextPreferences).toEqual({
      accentTone: 'tide',
      focusPanel: 'overview',
      hideTips: false,
    });
  });
});
