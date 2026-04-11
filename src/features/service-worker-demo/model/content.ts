import type { DemoFeedItem } from './types';

export const DEMO_FEED_ITEMS: DemoFeedItem[] = [
  {
    id: 'install-step',
    title: 'Install phase: cache the shell once',
    summary:
      'The install event is the best place to save the files that make your app feel instant even before the network responds.',
    category: 'Lifecycle',
    readTime: '2 min read',
  },
  {
    id: 'update-step',
    title: 'Update phase: wait until the user is ready',
    summary:
      'A newly downloaded worker can wait in the background until the user clicks an “Update now” button, preventing surprise reloads.',
    category: 'Versioning',
    readTime: '3 min read',
  },
  {
    id: 'cache-api-step',
    title: 'Cache API: store full Request/Response pairs',
    summary:
      'Cache API shines when you want to keep pages, images, or fetched JSON responses available offline without building your own file format.',
    category: 'Offline',
    readTime: '2 min read',
  },
  {
    id: 'indexeddb-step',
    title: 'IndexedDB: save drafts and structured records',
    summary:
      'IndexedDB gives you CRUD operations for larger local datasets, which is why it is a better fit for drafts, search, and sync queues.',
    category: 'Storage',
    readTime: '4 min read',
  },
];

export const ACCENT_COPY = {
  forest: {
    badge: 'Forest cache',
    ring: 'ring-emerald-400/70',
    surface: 'from-emerald-500 to-lime-400',
  },
  sunrise: {
    badge: 'Sunrise sync',
    ring: 'ring-orange-400/70',
    surface: 'from-orange-500 to-amber-400',
  },
  tide: {
    badge: 'Tidal update',
    ring: 'ring-cyan-400/70',
    surface: 'from-cyan-500 to-sky-400',
  },
} as const;
