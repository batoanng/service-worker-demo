import type {
  DemoNotificationPermission,
  MessageFromServiceWorker,
  MessageToServiceWorker,
  ServiceWorkerSnapshot,
} from '@/features/service-worker-demo/model/types';
import { withBasePath } from '@/shared/config';

interface ServiceWorkerRegistrationLike {
  active: Pick<ServiceWorker, 'postMessage'> | null;
  addEventListener: ServiceWorkerRegistration['addEventListener'];
  installing: (ServiceWorker & EventTarget) | null;
  removeEventListener: ServiceWorkerRegistration['removeEventListener'];
  update: () => Promise<unknown>;
  waiting: Pick<ServiceWorker, 'postMessage'> | null;
}

interface ServiceWorkerContainerLike {
  addEventListener: ServiceWorkerContainer['addEventListener'];
  controller: Pick<ServiceWorker, 'postMessage'> | null;
  register: (scriptURL: string) => Promise<ServiceWorkerRegistrationLike>;
  removeEventListener: ServiceWorkerContainer['removeEventListener'];
}

interface NotificationLike {
  permission: NotificationPermission;
  requestPermission?: () => Promise<NotificationPermission>;
}

interface RegisterServiceWorkerOptions {
  notificationApi?: NotificationLike;
  onSnapshot: (snapshot: ServiceWorkerSnapshot) => void;
  serviceWorkerContainer?: ServiceWorkerContainerLike;
}

interface RegisteredServiceWorkerHandle {
  cleanup: () => void;
  initialSnapshot: ServiceWorkerSnapshot;
  registration: ServiceWorkerRegistrationLike;
}

const DEFAULT_STATUS_MESSAGE =
  'Register the service worker, then refresh once so the current tab can be controlled.';

function getNotificationApi(notificationApi?: NotificationLike): NotificationLike | undefined {
  if (notificationApi) {
    return notificationApi;
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return undefined;
  }

  return window.Notification;
}

function getServiceWorkerContainer(
  serviceWorkerContainer?: ServiceWorkerContainerLike
): ServiceWorkerContainerLike | undefined {
  if (serviceWorkerContainer) {
    return serviceWorkerContainer;
  }

  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return undefined;
  }

  return navigator.serviceWorker;
}

function isWorkerMessage(value: unknown): value is MessageFromServiceWorker {
  return typeof value === 'object' && value !== null && 'type' in value && value.type === 'SW_ACTIVATED';
}

function getStatusMessage(registration: ServiceWorkerRegistrationLike, hasController: boolean): string {
  if (registration.waiting) {
    return 'A newer service worker finished installing and is waiting for your approval.';
  }

  if (hasController) {
    return 'The current tab is controlled by a service worker.';
  }

  return DEFAULT_STATUS_MESSAGE;
}

function createSnapshot(
  registration: ServiceWorkerRegistrationLike | null,
  serviceWorkerContainer: ServiceWorkerContainerLike | undefined,
  notificationApi?: NotificationLike,
  overrides: Partial<ServiceWorkerSnapshot> = {}
): ServiceWorkerSnapshot {
  // The UI always reads from one snapshot object so the page can show a clear status dashboard.
  const hasController = Boolean(serviceWorkerContainer?.controller);

  return {
    hasController,
    isRegistered: Boolean(registration),
    isSupported: Boolean(serviceWorkerContainer),
    isUpdateAvailable: Boolean(registration?.waiting),
    notificationPermission: getNotificationPermission(notificationApi),
    statusMessage: registration ? getStatusMessage(registration, hasController) : DEFAULT_STATUS_MESSAGE,
    workerVersion: null,
    ...overrides,
  };
}

function postMessageToWorker(target: Pick<ServiceWorker, 'postMessage'> | null, message: MessageToServiceWorker): boolean {
  if (!target) {
    return false;
  }

  target.postMessage(message);

  return true;
}

export function getNotificationPermission(notificationApi?: NotificationLike): DemoNotificationPermission {
  const resolvedNotificationApi = getNotificationApi(notificationApi);

  if (!resolvedNotificationApi) {
    return 'unsupported';
  }

  return resolvedNotificationApi.permission;
}

export function isServiceWorkerSupported(serviceWorkerContainer?: ServiceWorkerContainerLike): boolean {
  return Boolean(getServiceWorkerContainer(serviceWorkerContainer));
}

export async function requestNotificationPermission(notificationApi?: NotificationLike): Promise<DemoNotificationPermission> {
  const resolvedNotificationApi = getNotificationApi(notificationApi);

  if (!resolvedNotificationApi) {
    return 'unsupported';
  }

  if (!resolvedNotificationApi.requestPermission) {
    return resolvedNotificationApi.permission;
  }

  return await resolvedNotificationApi.requestPermission();
}

export async function checkForServiceWorkerUpdate(
  registration: ServiceWorkerRegistrationLike
): Promise<ServiceWorkerSnapshot['isUpdateAvailable']> {
  // `registration.update()` asks the browser to check whether /sw.js has changed on the server.
  await registration.update();

  return Boolean(registration.waiting);
}

export function activateWaitingServiceWorker(registration: ServiceWorkerRegistrationLike): boolean {
  // The waiting worker becomes active only after it receives this message and calls skipWaiting().
  return postMessageToWorker(registration.waiting, { type: 'SKIP_WAITING' });
}

export function askServiceWorkerForVersion(
  registration: ServiceWorkerRegistrationLike,
  serviceWorkerContainer?: ServiceWorkerContainerLike
): boolean {
  return (
    postMessageToWorker(serviceWorkerContainer?.controller ?? null, { type: 'GET_VERSION' }) ||
    postMessageToWorker(registration.active, { type: 'GET_VERSION' }) ||
    postMessageToWorker(registration.waiting, { type: 'GET_VERSION' })
  );
}

export function simulateVersionReadyNotification(
  registration: ServiceWorkerRegistrationLike,
  version: string,
  serviceWorkerContainer?: ServiceWorkerContainerLike
): boolean {
  const message: MessageToServiceWorker = {
    title: 'A new PWA version is ready',
    type: 'SHOW_DEMO_NOTIFICATION',
    version,
  };

  return (
    postMessageToWorker(serviceWorkerContainer?.controller ?? null, message) ||
    postMessageToWorker(registration.active, message) ||
    postMessageToWorker(registration.waiting, message)
  );
}

export async function registerDemoServiceWorker({
  notificationApi,
  onSnapshot,
  serviceWorkerContainer,
}: RegisterServiceWorkerOptions): Promise<RegisteredServiceWorkerHandle> {
  /*
    Registration wiring does three jobs for the page:
    1. Register /sw.js.
    2. Watch for new workers or worker messages.
    3. Translate those browser events into simple UI snapshots.
  */
  const resolvedContainer = getServiceWorkerContainer(serviceWorkerContainer);

  if (!resolvedContainer) {
    const unsupportedSnapshot = createSnapshot(null, undefined, notificationApi, {
      isRegistered: false,
      isSupported: false,
      statusMessage: 'This browser does not support service workers.',
    });

    onSnapshot(unsupportedSnapshot);

    throw new Error('Service workers are not supported in this browser.');
  }

  const registration = await resolvedContainer.register(withBasePath('/sw.js'));
  const emitSnapshot = (overrides: Partial<ServiceWorkerSnapshot> = {}) =>
    onSnapshot(createSnapshot(registration, resolvedContainer, notificationApi, overrides));

  const handleUpdateFound = () => {
    const installingWorker = registration.installing;

    if (!installingWorker) {
      return;
    }

    const handleInstallingStateChange = () => {
      if (installingWorker.state !== 'installed') {
        return;
      }

      if (resolvedContainer.controller) {
        emitSnapshot({
          isUpdateAvailable: true,
          statusMessage: 'A newer service worker finished installing. Activate it when you are ready.',
        });

        return;
      }

      emitSnapshot({
        statusMessage: 'The service worker installed successfully. Refresh once so this tab becomes controlled.',
      });
    };

    installingWorker.addEventListener('statechange', handleInstallingStateChange);
  };

  const handleMessage = (event: MessageEvent) => {
    if (!isWorkerMessage(event.data)) {
      return;
    }

    emitSnapshot({
      isUpdateAvailable: false,
      statusMessage: `Service worker ${event.data.version} is active and ready for offline work.`,
      workerVersion: event.data.version,
    });
  };

  const handleControllerChange = () => {
    emitSnapshot({
      hasController: true,
      isUpdateAvailable: false,
      statusMessage: 'The newest service worker now controls this tab.',
    });

    askServiceWorkerForVersion(registration, resolvedContainer);
  };

  registration.addEventListener('updatefound', handleUpdateFound);
  resolvedContainer.addEventListener('message', handleMessage);
  resolvedContainer.addEventListener('controllerchange', handleControllerChange);

  const initialSnapshot = createSnapshot(registration, resolvedContainer, notificationApi);

  onSnapshot(initialSnapshot);
  askServiceWorkerForVersion(registration, resolvedContainer);

  return {
    cleanup: () => {
      registration.removeEventListener('updatefound', handleUpdateFound);
      resolvedContainer.removeEventListener('message', handleMessage);
      resolvedContainer.removeEventListener('controllerchange', handleControllerChange);
    },
    initialSnapshot,
    registration,
  };
}
