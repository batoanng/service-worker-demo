import type { DemoPreferences } from '@/features/service-worker-demo/model/types';

const PREFERENCES_KEY = 'service-worker-demo.preferences';

export const DEFAULT_PREFERENCES: DemoPreferences = {
  accentTone: 'sunrise',
  focusPanel: 'overview',
  hideTips: false,
};

function isPreferencesRecord(value: unknown): value is Partial<DemoPreferences> {
  return typeof value === 'object' && value !== null;
}

function normalisePreferences(value: unknown): DemoPreferences {
  if (!isPreferencesRecord(value)) {
    return DEFAULT_PREFERENCES;
  }

  return {
    accentTone:
      value.accentTone === 'sunrise' || value.accentTone === 'tide' || value.accentTone === 'forest'
        ? value.accentTone
        : DEFAULT_PREFERENCES.accentTone,
    focusPanel:
      value.focusPanel === 'overview' ||
      value.focusPanel === 'local-storage' ||
      value.focusPanel === 'cache-api' ||
      value.focusPanel === 'indexeddb'
        ? value.focusPanel
        : DEFAULT_PREFERENCES.focusPanel,
    hideTips: typeof value.hideTips === 'boolean' ? value.hideTips : DEFAULT_PREFERENCES.hideTips,
  };
}

function getStorage(storage?: Storage | null): Storage | null {
  if (storage) {
    return storage;
  }

  if (typeof window === 'undefined') {
    return null;
  }

  return window.localStorage;
}

export function readDemoPreferences(storage?: Storage | null): DemoPreferences {
  // localStorage is perfect for tiny preferences because reading one JSON blob is fast and simple.
  const resolvedStorage = getStorage(storage);

  if (!resolvedStorage) {
    return DEFAULT_PREFERENCES;
  }

  try {
    const rawValue = resolvedStorage.getItem(PREFERENCES_KEY);

    if (!rawValue) {
      return DEFAULT_PREFERENCES;
    }

    return normalisePreferences(JSON.parse(rawValue));
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function saveDemoPreferences(preferences: DemoPreferences, storage?: Storage | null): DemoPreferences {
  // We normalize before saving so corrupted or partial values never leak into the UI.
  const resolvedStorage = getStorage(storage);
  const nextPreferences = normalisePreferences(preferences);

  if (!resolvedStorage) {
    return nextPreferences;
  }

  resolvedStorage.setItem(PREFERENCES_KEY, JSON.stringify(nextPreferences));

  return nextPreferences;
}

export function patchDemoPreferences(
  patch: Partial<DemoPreferences>,
  storage?: Storage | null
): DemoPreferences {
  // Patch helpers are convenient when a button changes only one small preference.
  const currentPreferences = readDemoPreferences(storage);

  return saveDemoPreferences(
    {
      ...currentPreferences,
      ...patch,
    },
    storage
  );
}
