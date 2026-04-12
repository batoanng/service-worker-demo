import type { MetadataRoute } from 'next';

import { withBasePath } from '@/shared/config';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    background_color: '#f8fafc',
    description:
      'A beginner-friendly demo that explains service workers, update flows, offline caching, localStorage, Cache API, and IndexedDB.',
    display: 'standalone',
    icons: [
      {
        sizes: '192x192',
        src: withBasePath('/icon-192.svg'),
        type: 'image/svg+xml',
      },
      {
        sizes: '512x512',
        src: withBasePath('/icon-512.svg'),
        type: 'image/svg+xml',
      },
      {
        purpose: 'maskable',
        sizes: '512x512',
        src: withBasePath('/icon-maskable.svg'),
        type: 'image/svg+xml',
      },
    ],
    name: 'Service Worker Learning Demo',
    short_name: 'SW Demo',
    start_url: withBasePath('/'),
    theme_color: '#0f172a',
  };
}
