import type { Metadata } from 'next';
import type { PropsWithChildren } from 'react';

import { AppProviders } from '@/app/providers';

import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Service Worker Learning Demo',
    template: '%s | Service Worker Learning Demo',
  },
  description:
    'Learn what a service worker is, how PWA updates work, and how localStorage, Cache API, and IndexedDB support offline experiences.',
};

export default function RootLayout({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
