import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { AppProviders } from '@/app/providers';
import {
  fetchFeedWithManualCache,
  listManualCacheEntries,
  warmManualAssetCache,
} from '@/features/service-worker-demo/lib/cacheApiDemo';
import {
  deleteOfflineDraft,
  saveOfflineDraft,
  toggleOfflineDraftReviewed,
} from '@/features/service-worker-demo/lib/indexedDbDemo';
import {
  activateWaitingServiceWorker,
  checkForServiceWorkerUpdate,
  requestNotificationPermission,
  simulateVersionReadyNotification,
} from '@/features/service-worker-demo/lib/serviceWorkerClient';

import { HomePage } from './HomePage';

jest.mock('@/features/service-worker-demo/lib/cacheApiDemo', () => ({
  DEMO_IMAGE_URL: '/learning-card.svg',
  fetchFeedWithManualCache: jest.fn(),
  isCacheApiSupported: jest.fn(() => true),
  listManualCacheEntries: jest.fn(),
  warmManualAssetCache: jest.fn(),
}));

jest.mock('@/features/service-worker-demo/lib/indexedDbDemo', () => ({
  deleteOfflineDraft: jest.fn(async () => true),
  getOfflineDrafts: jest.fn(async () => [
    {
      category: 'Offline draft',
      id: 'draft-1',
      notes: 'Existing IndexedDB draft',
      reviewed: false,
      title: 'Existing draft',
      updatedAt: '2026-04-11T00:00:00.000Z',
    },
  ]),
  isIndexedDbSupported: jest.fn(() => true),
  saveOfflineDraft: jest.fn(async (draft) => ({
    ...draft,
    id: draft.id ?? 'draft-2',
    reviewed: false,
    updatedAt: '2026-04-11T01:00:00.000Z',
  })),
  searchOfflineDrafts: jest.fn(async () => [
    {
      category: 'Offline draft',
      id: 'draft-1',
      notes: 'Existing IndexedDB draft',
      reviewed: false,
      title: 'Existing draft',
      updatedAt: '2026-04-11T00:00:00.000Z',
    },
  ]),
  toggleOfflineDraftReviewed: jest.fn(async () => ({
    category: 'Offline draft',
    id: 'draft-1',
    notes: 'Existing IndexedDB draft',
    reviewed: true,
    title: 'Existing draft',
    updatedAt: '2026-04-11T02:00:00.000Z',
  })),
}));

jest.mock('@/features/service-worker-demo/lib/serviceWorkerClient', () => ({
  activateWaitingServiceWorker: jest.fn(() => true),
  askServiceWorkerForVersion: jest.fn(() => true),
  checkForServiceWorkerUpdate: jest.fn(async () => false),
  getNotificationPermission: jest.fn(() => 'default'),
  isServiceWorkerSupported: jest.fn(() => true),
  registerDemoServiceWorker: jest.fn(async ({ onSnapshot }) => {
    const registration: {
      active: { postMessage: jest.Mock };
      addEventListener: jest.Mock;
      installing: null;
      removeEventListener: jest.Mock;
      update: jest.Mock<Promise<null>, []>;
      waiting: null;
    } = {
      active: { postMessage: jest.fn() },
      addEventListener: jest.fn(),
      installing: null,
      removeEventListener: jest.fn(),
      update: jest.fn(async () => null),
      waiting: null,
    };

    onSnapshot({
      hasController: true,
      isRegistered: true,
      isSupported: true,
      isUpdateAvailable: false,
      notificationPermission: 'default',
      statusMessage: 'The current tab is controlled by a service worker.',
      workerVersion: 'v1.0.0',
    });

    return {
      cleanup: jest.fn(),
      initialSnapshot: {
        hasController: true,
        isRegistered: true,
        isSupported: true,
        isUpdateAvailable: false,
        notificationPermission: 'default',
        statusMessage: 'The current tab is controlled by a service worker.',
        workerVersion: 'v1.0.0',
      },
      registration,
    };
  }),
  requestNotificationPermission: jest.fn(async () => 'granted'),
  simulateVersionReadyNotification: jest.fn(() => true),
}));

describe('HomePage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    jest.mocked(checkForServiceWorkerUpdate).mockResolvedValue(false);
    jest.mocked(activateWaitingServiceWorker).mockReturnValue(true);
    jest.mocked(listManualCacheEntries).mockResolvedValue(['/demo-feed.json']);
    jest.mocked(fetchFeedWithManualCache).mockResolvedValue({
      cachedAt: '2026-04-11T00:05:00.000Z',
      generatedAt: '2026-04-11T00:05:00.000Z',
      items: [
        {
          category: 'Offline',
          id: 'cached-lesson',
          readTime: '2 min read',
          summary: 'Cache API returned a network-first response.',
          title: 'Cached lesson',
        },
      ],
      source: 'network',
    });
    jest.mocked(warmManualAssetCache).mockResolvedValue({
      cachedAt: '2026-04-11T00:10:00.000Z',
      source: 'network',
      url: '/learning-card.svg',
    });
    jest.mocked(requestNotificationPermission).mockResolvedValue('granted');
    jest.mocked(simulateVersionReadyNotification).mockReturnValue(true);
    jest.mocked(toggleOfflineDraftReviewed).mockResolvedValue({
      category: 'Offline draft',
      id: 'draft-1',
      notes: 'Existing IndexedDB draft',
      reviewed: true,
      title: 'Existing draft',
      updatedAt: '2026-04-11T02:00:00.000Z',
    });
    jest.mocked(deleteOfflineDraft).mockResolvedValue(true);
  });

  it('renders the learning content and storage guidance', async () => {
    render(
      <AppProviders>
        <HomePage />
      </AppProviders>
    );

    expect(
      await screen.findByRole('heading', {
        name: /Learn how a service worker powers updates, offline mode, and local-first storage/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/service workers cannot read `localStorage`/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Check for update/i })).toBeInTheDocument();
    expect(screen.getByText(/Use Cache API when you need offline asset caching/i)).toBeInTheDocument();
  });

  it('updates the localStorage demo when the learner changes the accent tone', async () => {
    render(
      <AppProviders>
        <HomePage />
      </AppProviders>
    );

    await screen.findByRole('heading', {
      name: /Learn how a service worker powers updates, offline mode, and local-first storage/i,
    });
    fireEvent.click(screen.getByRole('button', { name: 'forest' }));

    expect(screen.getByText(/"accentTone": "forest"/)).toBeInTheDocument();
  });

  it('loads the cached feed when the Cache API button is clicked', async () => {
    render(
      <AppProviders>
        <HomePage />
      </AppProviders>
    );

    await screen.findByRole('heading', {
      name: /Learn how a service worker powers updates, offline mode, and local-first storage/i,
    });
    fireEvent.click(screen.getByRole('button', { name: /Fetch and cache demo feed/i }));

    expect(await screen.findByText('Cached lesson')).toBeInTheDocument();
    expect(fetchFeedWithManualCache).toHaveBeenCalled();
  });

  it('checks for updates and activates the waiting worker', async () => {
    jest.mocked(checkForServiceWorkerUpdate).mockResolvedValueOnce(true);

    render(
      <AppProviders>
        <HomePage />
      </AppProviders>
    );

    await screen.findByRole('heading', {
      name: /Learn how a service worker powers updates, offline mode, and local-first storage/i,
    });

    fireEvent.click(screen.getByRole('button', { name: /Check for update/i }));

    expect(
      await screen.findByText(/A new worker is waiting\. Click “Activate update”/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Activate update/i }));

    await waitFor(() => expect(activateWaitingServiceWorker).toHaveBeenCalled());
  });

  it('requests notification permission and simulates a release alert', async () => {
    render(
      <AppProviders>
        <HomePage />
      </AppProviders>
    );

    await screen.findByRole('heading', {
      name: /Learn how a service worker powers updates, offline mode, and local-first storage/i,
    });

    fireEvent.click(screen.getByRole('button', { name: /Ask notification permission/i }));

    await waitFor(() => expect(requestNotificationPermission).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: /Simulate release alert/i }));

    await waitFor(() => expect(simulateVersionReadyNotification).toHaveBeenCalled());
  });

  it('caches the demo image asset from the Cache API lab', async () => {
    render(
      <AppProviders>
        <HomePage />
      </AppProviders>
    );

    await screen.findByRole('heading', {
      name: /Learn how a service worker powers updates, offline mode, and local-first storage/i,
    });

    fireEvent.click(screen.getByRole('button', { name: /Cache the offline image/i }));

    await waitFor(() => expect(warmManualAssetCache).toHaveBeenCalled());
    expect(await screen.findByText(/Asset cached at/i)).toBeInTheDocument();
  });

  it('saves a draft through the IndexedDB form', async () => {
    render(
      <AppProviders>
        <HomePage />
      </AppProviders>
    );

    await screen.findByRole('heading', {
      name: /Learn how a service worker powers updates, offline mode, and local-first storage/i,
    });

    fireEvent.change(screen.getByLabelText(/Draft title/i), {
      target: { value: 'Offline note' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save draft/i }));

    await waitFor(() =>
      expect(saveOfflineDraft).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'Offline draft',
          notes: expect.stringContaining('IndexedDB keeps this data'),
          title: 'Offline note',
        })
      )
    );
  });

  it('toggles and deletes existing IndexedDB drafts', async () => {
    render(
      <AppProviders>
        <HomePage />
      </AppProviders>
    );

    await screen.findByText('Existing draft');

    fireEvent.click(screen.getByRole('button', { name: /Toggle reviewed/i }));
    fireEvent.click(screen.getByRole('button', { name: /Delete/i }));

    await waitFor(() => expect(toggleOfflineDraftReviewed).toHaveBeenCalledWith('draft-1'));
    await waitFor(() => expect(deleteOfflineDraft).toHaveBeenCalledWith('draft-1'));
  });
});
