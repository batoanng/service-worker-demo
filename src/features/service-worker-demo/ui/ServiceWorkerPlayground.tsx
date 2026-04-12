'use client';

import Image from 'next/image';
import {
  startTransition,
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';

import {
  checkForServiceWorkerUpdate,
  activateWaitingServiceWorker,
  askServiceWorkerForVersion,
  getNotificationPermission,
  isServiceWorkerSupported,
  registerDemoServiceWorker,
  requestNotificationPermission,
  simulateVersionReadyNotification,
} from '@/features/service-worker-demo/lib/serviceWorkerClient';
import {
  DEFAULT_PREFERENCES,
  patchDemoPreferences,
  readDemoPreferences,
  saveDemoPreferences,
} from '@/features/service-worker-demo/lib/localPreferences';
import {
  DEMO_IMAGE_URL,
  fetchFeedWithManualCache,
  isCacheApiSupported,
  listManualCacheEntries,
  warmManualAssetCache,
} from '@/features/service-worker-demo/lib/cacheApiDemo';
import {
  deleteOfflineDraft,
  getOfflineDrafts,
  isIndexedDbSupported,
  saveOfflineDraft,
  searchOfflineDrafts,
  toggleOfflineDraftReviewed,
} from '@/features/service-worker-demo/lib/indexedDbDemo';
import { ACCENT_COPY } from '@/features/service-worker-demo/model/content';
import type {
  AccentTone,
  CachedAssetResult,
  CachedFeedResult,
  FocusPanel,
  OfflineDraftRecord,
  ServiceWorkerSnapshot,
} from '@/features/service-worker-demo/model/types';

const DEFAULT_SERVICE_WORKER_SNAPSHOT: ServiceWorkerSnapshot = {
  hasController: false,
  isRegistered: false,
  isSupported: false,
  isUpdateAvailable: false,
  notificationPermission: 'unsupported',
  statusMessage: 'Register the service worker, then refresh once so the current tab can be controlled.',
  workerVersion: null,
};

const DEFAULT_DRAFT_FORM = {
  category: 'Offline draft',
  notes:
    'Draft the release notes here. IndexedDB keeps this data structured, searchable, and editable even while the network is gone.',
  title: 'Version 1.1 launch checklist',
};

const LIFECYCLE_STEPS = [
  {
    body: 'The browser downloads `sw.js` and lets it cache the app shell. In a production React app that usually means the main HTML shell, built JS/CSS, icons, and an offline fallback page.',
    title: '1. Install',
  },
  {
    body: 'The worker becomes active, cleans old caches, and starts controlling tabs after the next navigation or after a manual update action.',
    title: '2. Activate',
  },
  {
    body: 'Every fetch can be handled with a strategy such as cache-first for static assets, network-first for navigation, and network-first or stale-while-revalidate for API GET requests.',
    title: '3. Fetch',
  },
  {
    body: 'The page and the worker can send messages to each other for version checks, notifications, or custom sync flows.',
    title: '4. Message',
  },
] as const;

const STORAGE_CHOICES = [
  {
    description:
      'Best for tiny UI preferences such as accent color, dismissed hints, and the last panel the learner opened.',
    key: 'local-storage' as FocusPanel,
    title: 'localStorage',
  },
  {
    description:
      'Best for full Request/Response pairs such as offline pages, fetched JSON responses, and static images or files.',
    key: 'cache-api' as FocusPanel,
    title: 'Cache API',
  },
  {
    description:
      'Best for rich records that need CRUD, filtering, updates, and future sync logic, such as offline form drafts.',
    key: 'indexeddb' as FocusPanel,
    title: 'IndexedDB',
  },
] as const;

export function ServiceWorkerPlayground() {
  const registrationRef = useRef<Awaited<ReturnType<typeof registerDemoServiceWorker>>['registration'] | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [browserCapabilities, setBrowserCapabilities] = useState({
    cacheApi: false,
    indexedDb: false,
    localStorage: false,
  });
  const [serviceWorkerSnapshot, setServiceWorkerSnapshot] = useState(DEFAULT_SERVICE_WORKER_SNAPSHOT);
  const [serviceWorkerError, setServiceWorkerError] = useState<string | null>(null);
  const [isCheckingForUpdate, setIsCheckingForUpdate] = useState(false);
  const [cachedFeed, setCachedFeed] = useState<CachedFeedResult | null>(null);
  const [cachedAsset, setCachedAsset] = useState<CachedAssetResult | null>(null);
  const [cacheEntries, setCacheEntries] = useState<string[]>([]);
  const [cacheError, setCacheError] = useState<string | null>(null);
  const [isLoadingFeed, setIsLoadingFeed] = useState(false);
  const [isCachingAsset, setIsCachingAsset] = useState(false);
  const [draftForm, setDraftForm] = useState(DEFAULT_DRAFT_FORM);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [draftSearch, setDraftSearch] = useState('');
  const [drafts, setDrafts] = useState<OfflineDraftRecord[]>([]);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [isSyncingDrafts, setIsSyncingDrafts] = useState(false);
  const accentStyles = ACCENT_COPY[preferences.accentTone];
  const focusedPanel = preferences.focusPanel;
  const deferredQuery = useDeferredValue(draftSearch);

  useEffect(() => {
    // Load browser-only values after hydration so the server render stays stable.
    setPreferences(readDemoPreferences());
    setBrowserCapabilities({
      cacheApi: isCacheApiSupported(),
      indexedDb: isIndexedDbSupported(),
      localStorage: typeof window !== 'undefined' && 'localStorage' in window,
    });
    setServiceWorkerSnapshot((currentSnapshot) => ({
      ...currentSnapshot,
      isSupported: isServiceWorkerSupported(),
      notificationPermission: getNotificationPermission(),
    }));
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function registerWorker() {
      if (!isServiceWorkerSupported()) {
        startTransition(() => {
          setServiceWorkerSnapshot({
            ...DEFAULT_SERVICE_WORKER_SNAPSHOT,
            isSupported: false,
            statusMessage: 'This browser does not support service workers.',
          });
        });

        return;
      }

      try {
        const handle = await registerDemoServiceWorker({
          onSnapshot: (snapshot) => {
            if (isCancelled) {
              return;
            }

            startTransition(() => {
              setServiceWorkerSnapshot(snapshot);
              setServiceWorkerError(null);
            });
          },
        });

        if (isCancelled) {
          handle.cleanup();

          return;
        }

        registrationRef.current = handle.registration;
        cleanupRef.current = handle.cleanup;
        askServiceWorkerForVersion(handle.registration, navigator.serviceWorker);
      } catch (error) {
        if (isCancelled) {
          return;
        }

        setServiceWorkerError(
          error instanceof Error ? error.message : 'The service worker could not be registered.'
        );
      }
    }

    void registerWorker();

    return () => {
      isCancelled = true;
      cleanupRef.current?.();
      cleanupRef.current = null;
      registrationRef.current = null;
    };
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function loadCacheEntries() {
      // Show any previously cached manual demo entries as soon as the page opens.
      const entries = await listManualCacheEntries();

      if (!isCancelled) {
        startTransition(() => setCacheEntries(entries));
      }
    }

    void loadCacheEntries();

    return () => {
      isCancelled = true;
    };
  }, []);

  async function syncDrafts(query: string) {
    if (!isIndexedDbSupported()) {
      setDraftError('IndexedDB is not available in this browser.');
      setDrafts([]);

      return;
    }

    setIsSyncingDrafts(true);

    try {
      const nextDrafts = query.trim() ? await searchOfflineDrafts(query) : await getOfflineDrafts();

      startTransition(() => {
        setDrafts(nextDrafts);
        setDraftError(null);
      });
    } catch (error) {
      setDraftError(error instanceof Error ? error.message : 'Could not read drafts from IndexedDB.');
    } finally {
      setIsSyncingDrafts(false);
    }
  }

  useEffect(() => {
    // The deferred query keeps the search input responsive while records reload.
    void syncDrafts(deferredQuery);
  }, [deferredQuery]);

  function updatePreferences(patch: Partial<typeof preferences>) {
    const nextPreferences = patchDemoPreferences(patch);

    setPreferences(nextPreferences);
  }

  function focusPanel(panel: FocusPanel) {
    updatePreferences({ focusPanel: panel });
    document.getElementById(panel)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function setAccentTone(accentTone: AccentTone) {
    const nextPreferences = saveDemoPreferences({
      ...preferences,
      accentTone,
    });

    setPreferences(nextPreferences);
  }

  async function refreshManualCacheEntries() {
    const entries = await listManualCacheEntries();

    startTransition(() => setCacheEntries(entries));
  }

  async function handleCheckForUpdate() {
    if (!registrationRef.current) {
      setServiceWorkerError('The worker is not registered yet. Refresh once after the first install.');

      return;
    }

    setIsCheckingForUpdate(true);

    try {
      const hasWaitingUpdate = await checkForServiceWorkerUpdate(registrationRef.current);

      setServiceWorkerSnapshot((currentSnapshot) => ({
        ...currentSnapshot,
        isUpdateAvailable: hasWaitingUpdate,
        statusMessage: hasWaitingUpdate
          ? 'A new worker is waiting. Click “Activate update” when you want the new version to take control.'
          : 'No waiting update was found. Try editing `public/sw.js`, rebuild, and refresh another tab.',
      }));
    } catch (error) {
      setServiceWorkerError(error instanceof Error ? error.message : 'Update check failed.');
    } finally {
      setIsCheckingForUpdate(false);
    }
  }

  function handleActivateUpdate() {
    if (!registrationRef.current) {
      return;
    }

    const activated = activateWaitingServiceWorker(registrationRef.current);

    setServiceWorkerSnapshot((currentSnapshot) => ({
      ...currentSnapshot,
      statusMessage: activated
        ? 'The waiting worker received a `SKIP_WAITING` message and should activate shortly.'
        : 'There is no waiting worker yet. Check for updates again after changing `public/sw.js`.',
    }));
  }

  async function handleRequestNotificationPermission() {
    const nextPermission = await requestNotificationPermission();

    setServiceWorkerSnapshot((currentSnapshot) => ({
      ...currentSnapshot,
      notificationPermission: nextPermission,
      statusMessage:
        nextPermission === 'granted'
          ? 'Notification permission granted. The worker can now show the local release alert demo.'
          : nextPermission === 'denied'
            ? 'Notification permission was denied, so the local alert demo cannot show a notification.'
            : 'Notification permission remains in the default state.',
    }));
  }

  async function handleSimulateNotification() {
    if (!registrationRef.current) {
      setServiceWorkerError('The service worker must be registered before it can show a notification.');

      return;
    }

    const currentPermission = serviceWorkerSnapshot.notificationPermission;
    const nextPermission =
      currentPermission === 'granted' ? currentPermission : await requestNotificationPermission();

    setServiceWorkerSnapshot((currentSnapshot) => ({
      ...currentSnapshot,
      notificationPermission: nextPermission,
    }));

    if (nextPermission !== 'granted') {
      setServiceWorkerError('Grant notification permission first, then try the release alert button again.');

      return;
    }

    const notificationSent = simulateVersionReadyNotification(registrationRef.current, 'v1.1.0-demo');

    setServiceWorkerSnapshot((currentSnapshot) => ({
      ...currentSnapshot,
      statusMessage: notificationSent
        ? 'The worker was asked to show a “new version ready” notification.'
        : 'No active worker could receive the notification request yet.',
    }));
  }

  async function handleFetchFeed() {
    setIsLoadingFeed(true);

    try {
      const result = await fetchFeedWithManualCache();

      startTransition(() => {
        setCachedFeed(result);
        setCacheError(null);
      });

      await refreshManualCacheEntries();
    } catch (error) {
      setCacheError(error instanceof Error ? error.message : 'The demo feed could not be loaded.');
    } finally {
      setIsLoadingFeed(false);
    }
  }

  async function handleWarmAssetCache() {
    setIsCachingAsset(true);

    try {
      const result = await warmManualAssetCache();

      startTransition(() => {
        setCachedAsset(result);
        setCacheError(null);
      });

      await refreshManualCacheEntries();
    } catch (error) {
      setCacheError(error instanceof Error ? error.message : 'The image could not be cached.');
    } finally {
      setIsCachingAsset(false);
    }
  }

  function handleDraftChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { name, value } = event.target;

    setDraftForm((currentForm) => ({
      ...currentForm,
      [name]: value,
    }));
  }

  async function handleDraftSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    try {
      await saveOfflineDraft({
        category: draftForm.category,
        id: editingDraftId ?? undefined,
        notes: draftForm.notes,
        title: draftForm.title,
      });

      setDraftForm(DEFAULT_DRAFT_FORM);
      setEditingDraftId(null);
      setDraftError(null);
      updatePreferences({ focusPanel: 'indexeddb' });
      await syncDrafts(draftSearch);
    } catch (error) {
      setDraftError(error instanceof Error ? error.message : 'The draft could not be saved.');
    }
  }

  function handleEditDraft(draft: OfflineDraftRecord) {
    setDraftForm({
      category: draft.category,
      notes: draft.notes,
      title: draft.title,
    });
    setEditingDraftId(draft.id);
    focusPanel('indexeddb');
  }

  async function handleToggleDraftReviewed(id: string) {
    await toggleOfflineDraftReviewed(id);
    await syncDrafts(draftSearch);
  }

  async function handleDeleteDraft(id: string) {
    await deleteOfflineDraft(id);

    if (editingDraftId === id) {
      setEditingDraftId(null);
      setDraftForm(DEFAULT_DRAFT_FORM);
    }

    await syncDrafts(draftSearch);
  }

  return (
    <main className="page relative isolate overflow-hidden px-4 py-8 text-slate-900 sm:px-6 lg:px-10">
      <div className="absolute inset-x-0 top-0 -z-10 h-[32rem] bg-[radial-gradient(circle_at_top_left,rgba(249,115,22,0.18),transparent_36%),radial-gradient(circle_at_top_right,rgba(14,165,233,0.18),transparent_38%),linear-gradient(180deg,rgba(248,250,252,0.96),rgba(226,232,240,0.86))]" />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8">
        <section className="overflow-hidden rounded-[2rem] border border-white/60 bg-white/75 shadow-[0_24px_80px_rgba(15,23,42,0.12)] backdrop-blur">
          <div className="grid gap-8 px-6 py-8 lg:grid-cols-[1.3fr_0.7fr] lg:px-10 lg:py-10">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-3 rounded-full border border-slate-200/80 bg-white/85 px-4 py-2 text-sm font-semibold text-slate-700">
                <span
                  className={`inline-flex h-3 w-3 rounded-full bg-gradient-to-r ${accentStyles.surface}`}
                />
                {accentStyles.badge}
              </div>
              <div className="space-y-4">
                <p className="text-sm font-semibold uppercase tracking-[0.24em] text-slate-500">
                  Next.js service worker learning playground
                </p>
                <h1 className="max-w-4xl text-5xl font-semibold tracking-tight text-slate-950 sm:text-6xl">
                  Learn how a service worker powers updates, offline mode, and local-first storage.
                </h1>
                <p className="max-w-3xl text-lg leading-8 text-slate-600">
                  A service worker is a background script that the browser can run separately from the page.
                  It can intercept network requests, cache responses, and coordinate update flows for PWAs.
                  This demo shows the offline split clearly: Cache API keeps the app loadable, and IndexedDB
                  keeps the app usable when the network is gone.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <article className="rounded-3xl border border-slate-200 bg-slate-50/90 p-4">
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Worker role</p>
                  <p className="mt-3 text-base leading-7 text-slate-700">
                    Register a background script, cache the app shell, and let the worker answer fetch requests
                    even when the network disappears.
                  </p>
                </article>
                <article className="rounded-3xl border border-slate-200 bg-slate-50/90 p-4">
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Update role</p>
                  <p className="mt-3 text-base leading-7 text-slate-700">
                    A new worker can install silently, wait in the background, and then activate only when the
                    user confirms the update.
                  </p>
                </article>
                <article className="rounded-3xl border border-slate-200 bg-slate-50/90 p-4">
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Storage role</p>
                  <p className="mt-3 text-base leading-7 text-slate-700">
                    Use tiny browser storage for preferences, Cache API for resources, and IndexedDB for the
                    actual offline records, drafts, edits, or retry queues that make the app usable.
                  </p>
                </article>
              </div>
            </div>

            <aside className="relative overflow-hidden rounded-[1.75rem] border border-slate-200 bg-slate-950 p-6 text-white">
              <div
                className={`absolute inset-x-0 top-0 h-36 bg-gradient-to-r ${accentStyles.surface} opacity-80 blur-2xl`}
              />
              <div className="relative space-y-5">
                <div className="flex items-center justify-between text-sm uppercase tracking-[0.18em] text-white/70">
                  <span>Lifecycle status</span>
                  <span>{serviceWorkerSnapshot.workerVersion ?? 'waiting for version'}</span>
                </div>
                <div className="space-y-3">
                  {LIFECYCLE_STEPS.map((step) => (
                    <article key={step.title} className="rounded-3xl border border-white/10 bg-white/5 p-4">
                      <h2 className="text-lg font-semibold text-white">{step.title}</h2>
                      <p className="mt-2 text-sm leading-7 text-white/70">{step.body}</p>
                    </article>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <article className="rounded-[2rem] border border-slate-200/80 bg-white/80 p-6 shadow-[0_18px_45px_rgba(15,23,42,0.08)] backdrop-blur">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Service worker dashboard
                </p>
                <h2 className="mt-3 text-3xl font-semibold text-slate-950">What the current worker is doing</h2>
              </div>
              <span
                className={`rounded-full px-4 py-2 text-sm font-semibold ${
                  serviceWorkerSnapshot.isSupported
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {serviceWorkerSnapshot.isSupported ? 'Supported' : 'Unsupported'}
              </span>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                { label: 'Registered', value: serviceWorkerSnapshot.isRegistered ? 'Yes' : 'Not yet' },
                { label: 'Controls this tab', value: serviceWorkerSnapshot.hasController ? 'Yes' : 'Refresh once' },
                {
                  label: 'Update waiting',
                  value: serviceWorkerSnapshot.isUpdateAvailable ? 'Ready to activate' : 'No waiting worker',
                },
                { label: 'Notifications', value: serviceWorkerSnapshot.notificationPermission },
              ].map((item) => (
                <div key={item.label} className="rounded-3xl border border-slate-200 bg-slate-50/90 p-4">
                  <p className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">{item.label}</p>
                  <p className="mt-2 text-lg font-semibold text-slate-900">{item.value}</p>
                </div>
              ))}
            </div>

            <p className="mt-6 rounded-3xl border border-slate-200 bg-white px-4 py-4 text-base leading-7 text-slate-700">
              {serviceWorkerSnapshot.statusMessage}
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-3xl border border-slate-200 bg-slate-50/90 p-4">
                <p className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">Loadable offline</p>
                <p className="mt-2 text-sm leading-7 text-slate-700">
                  The service worker and Cache API keep the shell, navigation fallback, and fetched assets ready
                  so the app can still open while offline.
                </p>
              </div>
              <div className="rounded-3xl border border-slate-200 bg-slate-50/90 p-4">
                <p className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">Usable offline</p>
                <p className="mt-2 text-sm leading-7 text-slate-700">
                  IndexedDB keeps the data layer available for drafts, saved lists, user edits, and later sync
                  queues, so the app still does useful work without the network.
                </p>
              </div>
            </div>

            {serviceWorkerError ? (
              <p className="mt-4 rounded-3xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {serviceWorkerError}
              </p>
            ) : null}

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                className="rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                disabled={isCheckingForUpdate}
                onClick={() => void handleCheckForUpdate()}
                type="button"
              >
                {isCheckingForUpdate ? 'Checking…' : 'Check for update'}
              </button>
              <button
                className="rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-900 transition hover:border-slate-950"
                disabled={!serviceWorkerSnapshot.isUpdateAvailable}
                onClick={handleActivateUpdate}
                type="button"
              >
                Activate update
              </button>
              <button
                className="rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-900 transition hover:border-slate-950"
                onClick={() => void handleRequestNotificationPermission()}
                type="button"
              >
                Ask notification permission
              </button>
              <button
                className="rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-900 transition hover:border-slate-950"
                onClick={() => void handleSimulateNotification()}
                type="button"
              >
                Simulate release alert
              </button>
            </div>
          </article>

          <article className="rounded-[2rem] border border-slate-200/80 bg-white/80 p-6 shadow-[0_18px_45px_rgba(15,23,42,0.08)] backdrop-blur">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Storage cheat sheet</p>
                <h2 className="mt-3 text-3xl font-semibold text-slate-950">
                  Pick the right storage tool for the job
                </h2>
              </div>
              <button
                className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition hover:border-slate-950"
                onClick={() => updatePreferences({ hideTips: !preferences.hideTips })}
                type="button"
              >
                {preferences.hideTips ? 'Show beginner tips' : 'Hide beginner tips'}
              </button>
            </div>

            {!preferences.hideTips ? (
              <p className="mt-6 rounded-3xl border border-amber-200 bg-amber-50 px-4 py-4 text-base leading-7 text-amber-900">
                Service workers cannot read `localStorage` because they do not run inside the page. They can use
                Cache API and IndexedDB directly, while the page itself can use all three.
              </p>
            ) : null}

            <div className="mt-6 grid gap-4">
              {STORAGE_CHOICES.map((choice) => {
                const isSelected = focusedPanel === choice.key;

                return (
                  <button
                    aria-pressed={isSelected}
                    className={`rounded-[1.5rem] border p-5 text-left transition ${
                      isSelected
                        ? `bg-slate-950 text-white ring-4 ${accentStyles.ring}`
                        : 'border-slate-200 bg-slate-50/90 text-slate-900 hover:border-slate-300'
                    }`}
                    key={choice.key}
                    onClick={() => focusPanel(choice.key)}
                    type="button"
                  >
                    <p className="text-lg font-semibold">{choice.title}</p>
                    <p className={`mt-2 text-sm leading-7 ${isSelected ? 'text-white/75' : 'text-slate-600'}`}>
                      {choice.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </article>
        </section>

        <section className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
          <article
            className="rounded-[2rem] border border-slate-200/80 bg-white/80 p-6 shadow-[0_18px_45px_rgba(15,23,42,0.08)] backdrop-blur"
            id="local-storage"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">localStorage demo</p>
                <h2 className="mt-3 text-3xl font-semibold text-slate-950">Small preferences belong in the page layer</h2>
              </div>
              <span
                className={`rounded-full px-4 py-2 text-sm font-semibold ${
                  browserCapabilities.localStorage
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {browserCapabilities.localStorage ? 'localStorage ready' : 'localStorage unavailable'}
              </span>
            </div>
            <p className="mt-4 text-base leading-8 text-slate-600">
              This demo stores the accent color, the last focused lesson, and whether beginner tips are hidden.
              That is the ideal size for `localStorage`: quick preferences that only the page needs to remember.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              {(['sunrise', 'tide', 'forest'] as AccentTone[]).map((accentTone) => {
                const isActive = preferences.accentTone === accentTone;

                return (
                  <button
                    aria-pressed={isActive}
                    className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                      isActive
                        ? 'bg-slate-950 text-white'
                        : 'border border-slate-300 bg-white text-slate-900 hover:border-slate-950'
                    }`}
                    key={accentTone}
                    onClick={() => setAccentTone(accentTone)}
                    type="button"
                  >
                    {accentTone}
                  </button>
                );
              })}
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-3xl border border-slate-200 bg-slate-50/90 p-4">
                <p className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">Good use cases</p>
                <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-700">
                  <li>Remember the selected accent or theme.</li>
                  <li>Store whether the learner dismissed a helper card.</li>
                  <li>Restore the last lesson panel the user opened.</li>
                </ul>
              </div>
              <div className="rounded-3xl border border-slate-200 bg-slate-50/90 p-4">
                <p className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">Avoid using it for</p>
                <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-700">
                  <li>Large offline datasets or binary files.</li>
                  <li>Searchable records that need CRUD.</li>
                  <li>Anything the service worker needs to access directly.</li>
                </ul>
              </div>
            </div>

            <pre className="mt-6 overflow-x-auto rounded-[1.5rem] bg-slate-950 p-4 text-sm leading-7 text-slate-100">
              {JSON.stringify(preferences, null, 2)}
            </pre>
          </article>

          <article
            className="rounded-[2rem] border border-slate-200/80 bg-white/80 p-6 shadow-[0_18px_45px_rgba(15,23,42,0.08)] backdrop-blur"
            id="cache-api"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Cache API demo</p>
                <h2 className="mt-3 text-3xl font-semibold text-slate-950">
                  Cache full responses for offline assets and fetched data
                </h2>
              </div>
              <span
                className={`rounded-full px-4 py-2 text-sm font-semibold ${
                  browserCapabilities.cacheApi ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                }`}
              >
                {browserCapabilities.cacheApi ? 'Cache API ready' : 'Cache API unavailable'}
              </span>
            </div>

              <p className="mt-4 text-base leading-8 text-slate-600">
                Use Cache API when you need offline asset caching, caching fetched responses, or storing pages,
                files, and images exactly as the browser downloaded them. In the usual offline flow, this is the
                part that keeps the app shell loadable.
              </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                className="rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                disabled={isLoadingFeed}
                onClick={() => void handleFetchFeed()}
                type="button"
              >
                {isLoadingFeed ? 'Fetching feed…' : 'Fetch and cache demo feed'}
              </button>
              <button
                className="rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-900 transition hover:border-slate-950"
                disabled={isCachingAsset}
                onClick={() => void handleWarmAssetCache()}
                type="button"
              >
                {isCachingAsset ? 'Caching image…' : 'Cache the offline image'}
              </button>
            </div>

            {cacheError ? (
              <p className="mt-4 rounded-3xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {cacheError}
              </p>
            ) : null}

            <div className="mt-6 grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
              <div className="rounded-[1.75rem] border border-slate-200 bg-slate-50/90 p-4">
                <p className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">Cached request URLs</p>
                <div className="mt-3 space-y-2 text-sm leading-7 text-slate-700">
                  {cacheEntries.length ? (
                    cacheEntries.map((entry) => (
                      <p key={entry} className="rounded-2xl bg-white px-3 py-2">
                        {entry}
                      </p>
                    ))
                  ) : (
                    <p>No manual entries cached yet. Warm the feed or the image to create them.</p>
                  )}
                </div>
                {cachedAsset ? (
                  <p className="mt-4 text-sm text-slate-600">
                    Asset cached at <strong>{cachedAsset.cachedAt}</strong>
                  </p>
                ) : null}
              </div>

              <div className="space-y-4">
                <div className="rounded-[1.75rem] border border-slate-200 bg-slate-50/90 p-4">
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">Network-first feed</p>
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                      {cachedFeed ? cachedFeed.source : 'idle'}
                    </span>
                  </div>
                  <div className="mt-3 space-y-3">
                    {cachedFeed ? (
                      cachedFeed.items.map((item) => (
                        <article key={item.id} className="rounded-3xl bg-white p-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="text-lg font-semibold text-slate-900">{item.title}</p>
                            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                              {item.category}
                            </span>
                          </div>
                          <p className="mt-2 text-sm leading-7 text-slate-600">{item.summary}</p>
                        </article>
                      ))
                    ) : (
                        <p className="text-sm leading-7 text-slate-600">
                          Click “Fetch and cache demo feed” to store a JSON response in Cache API. If the network
                          later fails, the helper falls back to the cached response. This mirrors the common
                          network-first pattern for API GET requests.
                        </p>
                    )}
                  </div>
                </div>

                <div className="overflow-hidden rounded-[1.75rem] border border-slate-200 bg-slate-950">
                  <Image
                    alt="Illustration cached for offline mode"
                    className="h-52 w-full object-cover"
                    height={720}
                    src={DEMO_IMAGE_URL}
                    unoptimized
                    width={1200}
                  />
                  <div className="p-4 text-sm leading-7 text-white/75">
                    This local SVG acts like an offline-friendly asset. Cache API can keep the exact downloaded
                    response ready for the next visit.
                  </div>
                </div>
              </div>
            </div>
          </article>
        </section>

        <section
          className="rounded-[2rem] border border-slate-200/80 bg-white/80 p-6 shadow-[0_18px_45px_rgba(15,23,42,0.08)] backdrop-blur"
          id="indexeddb"
        >
          <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">IndexedDB demo</p>
                  <h2 className="mt-3 text-3xl font-semibold text-slate-950">
                    Store offline drafts with CRUD, search, and updates
                  </h2>
                </div>
                <span
                  className={`rounded-full px-4 py-2 text-sm font-semibold ${
                    browserCapabilities.indexedDb ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {browserCapabilities.indexedDb ? 'IndexedDB ready' : 'IndexedDB unavailable'}
                </span>
              </div>

              <p className="mt-4 text-base leading-8 text-slate-600">
                Use IndexedDB when you need CRUD for local data, search and filter across records, offline form
                drafts, user edits, saved lists, or a larger app state that should survive page reloads. This is
                also where many apps keep a queue of failed POST, PUT, or DELETE actions to replay later.
              </p>

              <p className="mt-4 rounded-3xl border border-cyan-200 bg-cyan-50 px-4 py-4 text-sm leading-7 text-cyan-950">
                The short version is: Cache API keeps the app loadable, while IndexedDB keeps the app usable.
              </p>

              <form className="mt-6 space-y-4" onSubmit={(event) => void handleDraftSubmit(event)}>
                <label className="block text-sm font-semibold text-slate-700">
                  Draft title
                  <input
                    className="mt-2 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-slate-950"
                    name="title"
                    onChange={handleDraftChange}
                    value={draftForm.title}
                  />
                </label>

                <label className="block text-sm font-semibold text-slate-700">
                  Category
                  <input
                    className="mt-2 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-slate-950"
                    name="category"
                    onChange={handleDraftChange}
                    value={draftForm.category}
                  />
                </label>

                <label className="block text-sm font-semibold text-slate-700">
                  Notes
                  <textarea
                    className="mt-2 min-h-40 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-slate-950"
                    name="notes"
                    onChange={handleDraftChange}
                    value={draftForm.notes}
                  />
                </label>

                <div className="flex flex-wrap gap-3">
                  <button
                    className="rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                    type="submit"
                  >
                    {editingDraftId ? 'Update draft' : 'Save draft'}
                  </button>
                  <button
                    className="rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-900 transition hover:border-slate-950"
                    onClick={() => {
                      setEditingDraftId(null);
                      setDraftForm(DEFAULT_DRAFT_FORM);
                    }}
                    type="button"
                  >
                    Reset form
                  </button>
                </div>
              </form>
            </div>

            <div className="space-y-4">
              <div className="rounded-[1.75rem] border border-slate-200 bg-slate-50/90 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-semibold uppercase tracking-[0.14em] text-slate-500">Search drafts</p>
                  <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                    {isSyncingDrafts ? 'Updating…' : `${drafts.length} record(s)`}
                  </span>
                </div>
                <input
                  className="mt-3 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-slate-950"
                  onChange={(event) => setDraftSearch(event.target.value)}
                  placeholder="Filter by title, category, or note text"
                  value={draftSearch}
                />
              </div>

              {draftError ? (
                <p className="rounded-3xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  {draftError}
                </p>
              ) : null}

              <div className="space-y-3">
                {drafts.length ? (
                  drafts.map((draft) => (
                    <article key={draft.id} className="rounded-[1.75rem] border border-slate-200 bg-white p-5">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-3">
                            <h3 className="text-xl font-semibold text-slate-950">{draft.title}</h3>
                            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                              {draft.category}
                            </span>
                          </div>
                          <p className="mt-3 text-sm leading-7 text-slate-600">{draft.notes}</p>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] ${
                            draft.reviewed ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {draft.reviewed ? 'Reviewed' : 'Needs review'}
                        </span>
                      </div>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                          Updated {draft.updatedAt}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition hover:border-slate-950"
                            onClick={() => handleEditDraft(draft)}
                            type="button"
                          >
                            Edit
                          </button>
                          <button
                            className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition hover:border-slate-950"
                            onClick={() => void handleToggleDraftReviewed(draft.id)}
                            type="button"
                          >
                            Toggle reviewed
                          </button>
                          <button
                            className="rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 transition hover:border-rose-300"
                            onClick={() => void handleDeleteDraft(draft.id)}
                            type="button"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="rounded-[1.75rem] border border-dashed border-slate-300 bg-slate-50/90 p-6 text-sm leading-7 text-slate-600">
                    Save a draft to see IndexedDB CRUD in action. Then search, edit, review, and delete it
                    without leaving the page. In a larger app, the same IndexedDB layer could also keep an
                    offline mutation queue for later sync.
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
