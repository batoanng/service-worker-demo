export type AccentTone = 'sunrise' | 'tide' | 'forest';

export type FocusPanel = 'overview' | 'local-storage' | 'cache-api' | 'indexeddb';

export interface DemoPreferences {
  accentTone: AccentTone;
  hideTips: boolean;
  focusPanel: FocusPanel;
}

export interface DemoFeedItem {
  id: string;
  title: string;
  summary: string;
  category: string;
  readTime: string;
}

export interface DemoFeedResponse {
  generatedAt: string;
  items: DemoFeedItem[];
}

export interface CachedFeedResult extends DemoFeedResponse {
  source: 'network' | 'cache';
  cachedAt: string | null;
}

export interface CachedAssetResult {
  cachedAt: string;
  source: 'network';
  url: string;
}

export interface OfflineDraftInput {
  category: string;
  notes: string;
  title: string;
}

export interface OfflineDraftRecord extends OfflineDraftInput {
  id: string;
  reviewed: boolean;
  updatedAt: string;
}

export type DemoNotificationPermission = NotificationPermission | 'unsupported';

export interface ServiceWorkerSnapshot {
  hasController: boolean;
  isRegistered: boolean;
  isSupported: boolean;
  isUpdateAvailable: boolean;
  notificationPermission: DemoNotificationPermission;
  statusMessage: string;
  workerVersion: string | null;
}

export type MessageToServiceWorker =
  | { type: 'GET_VERSION' }
  | { type: 'SKIP_WAITING' }
  | { title: string; type: 'SHOW_DEMO_NOTIFICATION'; version: string };

export type MessageFromServiceWorker = { type: 'SW_ACTIVATED'; version: string };
