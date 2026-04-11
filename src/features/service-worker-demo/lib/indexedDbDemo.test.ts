import 'fake-indexeddb/auto';

import {
  deleteOfflineDraft,
  getOfflineDrafts,
  isIndexedDbSupported,
  saveOfflineDraft,
  searchOfflineDrafts,
  toggleOfflineDraftReviewed,
} from './indexedDbDemo';

async function deleteDatabase(name: string) {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);

    request.addEventListener('success', () => resolve());
    request.addEventListener('error', () => reject(request.error));
    request.addEventListener('blocked', () => resolve());
  });
}

describe('indexedDbDemo', () => {
  beforeEach(async () => {
    await deleteDatabase('service-worker-demo-indexeddb');
  });

  it('reports whether IndexedDB is available', () => {
    expect(isIndexedDbSupported()).toBe(true);
    expect(isIndexedDbSupported(undefined)).toBe(true);
  });

  it('saves and reads drafts in reverse updated order', async () => {
    await saveOfflineDraft(
      {
        category: 'Draft',
        notes: 'First note',
        title: 'First',
      },
      {
        idGenerator: () => 'first',
        now: () => '2026-04-11T00:00:00.000Z',
      }
    );

    await saveOfflineDraft(
      {
        category: 'Draft',
        notes: 'Second note',
        title: 'Second',
      },
      {
        idGenerator: () => 'second',
        now: () => '2026-04-11T00:10:00.000Z',
      }
    );

    expect((await getOfflineDrafts()).map((draft) => draft.id)).toEqual(['second', 'first']);
  });

  it('updates existing drafts and lets callers search them', async () => {
    await saveOfflineDraft(
      {
        category: 'Release',
        notes: 'Prepare the launch copy',
        title: 'Launch plan',
      },
      {
        idGenerator: () => 'draft-1',
        now: () => '2026-04-11T00:00:00.000Z',
      }
    );

    await saveOfflineDraft(
      {
        category: 'Release',
        id: 'draft-1',
        notes: 'Updated offline copy',
        title: 'Launch plan',
      },
      {
        now: () => '2026-04-11T00:15:00.000Z',
      }
    );

    const result = await searchOfflineDrafts('offline');

    expect(result).toEqual([
      expect.objectContaining({
        id: 'draft-1',
        notes: 'Updated offline copy',
      }),
    ]);
  });

  it('toggles the reviewed flag and deletes drafts', async () => {
    await saveOfflineDraft(
      {
        category: 'Checklist',
        notes: 'Toggle me',
        title: 'Review item',
      },
      {
        idGenerator: () => 'draft-1',
        now: () => '2026-04-11T00:00:00.000Z',
      }
    );

    const toggledDraft = await toggleOfflineDraftReviewed('draft-1');

    expect(toggledDraft).toEqual(
      expect.objectContaining({
        id: 'draft-1',
        reviewed: true,
      })
    );

    expect(await deleteOfflineDraft('draft-1')).toBe(true);
    expect(await getOfflineDrafts()).toEqual([]);
  });
});
