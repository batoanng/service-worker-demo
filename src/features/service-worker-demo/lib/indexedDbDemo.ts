import type { OfflineDraftInput, OfflineDraftRecord } from '@/features/service-worker-demo/model/types';

const DATABASE_NAME = 'service-worker-demo-indexeddb';
const DATABASE_VERSION = 1;
const DRAFT_STORE_NAME = 'offline-drafts';

interface IndexedDbDependencies {
  idGenerator?: () => string;
  indexedDBFactory?: IDBFactory;
  now?: () => string;
}

interface SaveDraftInput extends OfflineDraftInput {
  id?: string;
  reviewed?: boolean;
}

function getIndexedDbFactory(indexedDBFactory?: IDBFactory): IDBFactory | null {
  if (indexedDBFactory) {
    return indexedDBFactory;
  }

  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return null;
  }

  return window.indexedDB;
}

function promisifyRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.addEventListener('success', () => resolve(request.result));
    request.addEventListener('error', () => reject(request.error ?? new Error('IndexedDB request failed.')));
  });
}

async function openDraftDatabase(indexedDBFactory?: IDBFactory): Promise<IDBDatabase> {
  const resolvedFactory = getIndexedDbFactory(indexedDBFactory);

  if (!resolvedFactory) {
    throw new Error('IndexedDB is not available in this browser.');
  }

  return await new Promise((resolve, reject) => {
    const request = resolvedFactory.open(DATABASE_NAME, DATABASE_VERSION);

    request.addEventListener('upgradeneeded', () => {
      // This callback runs when the database is created or when its version changes.
      const database = request.result;

      if (!database.objectStoreNames.contains(DRAFT_STORE_NAME)) {
        const store = database.createObjectStore(DRAFT_STORE_NAME, { keyPath: 'id' });

        store.createIndex('updatedAt', 'updatedAt', { unique: false });
        store.createIndex('category', 'category', { unique: false });
      }
    });

    request.addEventListener('success', () => resolve(request.result));
    request.addEventListener('error', () => reject(request.error ?? new Error('Failed to open IndexedDB.')));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => Promise<T>,
  indexedDBFactory?: IDBFactory
): Promise<T> {
  // Opening and closing the database inside one helper keeps each CRUD function easy to read.
  const database = await openDraftDatabase(indexedDBFactory);

  try {
    const transaction = database.transaction(DRAFT_STORE_NAME, mode);
    const store = transaction.objectStore(DRAFT_STORE_NAME);
    const result = await action(store);

    await new Promise<void>((resolve, reject) => {
      transaction.addEventListener('complete', () => resolve());
      transaction.addEventListener('error', () =>
        reject(transaction.error ?? new Error('IndexedDB transaction failed.'))
      );
      transaction.addEventListener('abort', () =>
        reject(transaction.error ?? new Error('IndexedDB transaction was aborted.'))
      );
    });

    return result;
  } finally {
    database.close();
  }
}

function sortDrafts(records: OfflineDraftRecord[]): OfflineDraftRecord[] {
  return [...records].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

export function isIndexedDbSupported(indexedDBFactory?: IDBFactory): boolean {
  return Boolean(getIndexedDbFactory(indexedDBFactory));
}

export async function getOfflineDrafts(indexedDBFactory?: IDBFactory): Promise<OfflineDraftRecord[]> {
  return await withStore(
    'readonly',
    async (store) => {
      const records = await promisifyRequest(store.getAll() as IDBRequest<OfflineDraftRecord[]>);

      return sortDrafts(records);
    },
    indexedDBFactory
  );
}

export async function saveOfflineDraft(
  draft: SaveDraftInput,
  {
    idGenerator = () => `draft-${Math.random().toString(36).slice(2, 10)}`,
    indexedDBFactory,
    now = () => new Date().toISOString(),
  }: IndexedDbDependencies = {}
): Promise<OfflineDraftRecord> {
  // `put` acts like “create or update”, which is why it is perfect for editable offline drafts.
  return await withStore(
    'readwrite',
    async (store) => {
      const record: OfflineDraftRecord = {
        category: draft.category.trim() || 'General',
        id: draft.id ?? idGenerator(),
        notes: draft.notes.trim(),
        reviewed: draft.reviewed ?? false,
        title: draft.title.trim() || 'Untitled draft',
        updatedAt: now(),
      };

      await promisifyRequest(store.put(record));

      return record;
    },
    indexedDBFactory
  );
}

export async function toggleOfflineDraftReviewed(
  id: string,
  indexedDBFactory?: IDBFactory
): Promise<OfflineDraftRecord | null> {
  return await withStore(
    'readwrite',
    async (store) => {
      const currentRecord = await promisifyRequest(store.get(id) as IDBRequest<OfflineDraftRecord | undefined>);

      if (!currentRecord) {
        return null;
      }

      const updatedRecord: OfflineDraftRecord = {
        ...currentRecord,
        reviewed: !currentRecord.reviewed,
        updatedAt: new Date().toISOString(),
      };

      await promisifyRequest(store.put(updatedRecord));

      return updatedRecord;
    },
    indexedDBFactory
  );
}

export async function deleteOfflineDraft(id: string, indexedDBFactory?: IDBFactory): Promise<boolean> {
  return await withStore(
    'readwrite',
    async (store) => {
      await promisifyRequest(store.delete(id));

      return true;
    },
    indexedDBFactory
  );
}

export async function searchOfflineDrafts(
  query: string,
  indexedDBFactory?: IDBFactory
): Promise<OfflineDraftRecord[]> {
  // For a small demo dataset, filtering in memory keeps the search logic beginner friendly.
  const trimmedQuery = query.trim().toLowerCase();

  if (!trimmedQuery) {
    return await getOfflineDrafts(indexedDBFactory);
  }

  const drafts = await getOfflineDrafts(indexedDBFactory);

  return drafts.filter((draft) =>
    `${draft.title} ${draft.notes} ${draft.category}`.toLowerCase().includes(trimmedQuery)
  );
}
