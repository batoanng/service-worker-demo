import {
  activateWaitingServiceWorker,
  askServiceWorkerForVersion,
  checkForServiceWorkerUpdate,
  getNotificationPermission,
  isServiceWorkerSupported,
  registerDemoServiceWorker,
  requestNotificationPermission,
  simulateVersionReadyNotification,
} from './serviceWorkerClient';

class MockEventTarget {
  private readonly listeners = new Map<string, Set<(event: Event) => void>>();

  addEventListener = jest.fn((type: string, listener: (event: Event) => void) => {
    const currentListeners = this.listeners.get(type) ?? new Set();

    currentListeners.add(listener);
    this.listeners.set(type, currentListeners);
  });

  removeEventListener = jest.fn((type: string, listener: (event: Event) => void) => {
    this.listeners.get(type)?.delete(listener);
  });

  dispatch(type: string, event: Event = new Event(type)) {
    this.listeners.get(type)?.forEach((listener) => listener(event));
  }
}

class MockWorker extends MockEventTarget {
  postMessage = jest.fn();
  state: ServiceWorkerState = 'activated';
}

class MockRegistration extends MockEventTarget {
  active: MockWorker | null = null;
  installing: MockWorker | null = null;
  update = jest.fn(async () => this);
  waiting: MockWorker | null = null;
}

class MockContainer extends MockEventTarget {
  controller: MockWorker | null = null;

  constructor(private readonly registration: MockRegistration) {
    super();
  }

  register = jest.fn(async () => this.registration);
}

describe('serviceWorkerClient', () => {
  it('reports unsupported browsers and returns an unsupported snapshot', async () => {
    const onSnapshot = jest.fn();

    expect(isServiceWorkerSupported(undefined)).toBe(false);
    await expect(registerDemoServiceWorker({ onSnapshot })).rejects.toThrow(
      'Service workers are not supported in this browser.'
    );
    expect(onSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        isSupported: false,
        statusMessage: 'This browser does not support service workers.',
      })
    );
  });

  it('registers the worker and reacts to worker messages', async () => {
    const registration = new MockRegistration();
    const activeWorker = new MockWorker();
    const container = new MockContainer(registration);
    const onSnapshot = jest.fn();

    registration.active = activeWorker;
    container.controller = activeWorker;

    const handle = await registerDemoServiceWorker({
      onSnapshot,
      serviceWorkerContainer: container as unknown as ServiceWorkerContainer,
    });

    expect(container.register).toHaveBeenCalledWith('/sw.js');
    expect(onSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        hasController: true,
        isRegistered: true,
      })
    );
    expect(activeWorker.postMessage).toHaveBeenCalledWith({ type: 'GET_VERSION' });

    container.dispatch(
      'message',
      new MessageEvent('message', {
        data: { type: 'SW_ACTIVATED', version: 'v1.0.0' },
      })
    );

    expect(onSnapshot).toHaveBeenLastCalledWith(
      expect.objectContaining({
        isUpdateAvailable: false,
        workerVersion: 'v1.0.0',
      })
    );

    handle.cleanup();

    expect(container.removeEventListener).toHaveBeenCalled();
    expect(registration.removeEventListener).toHaveBeenCalled();
  });

  it('detects waiting updates from initial state and from updatefound', async () => {
    const registration = new MockRegistration();
    const waitingWorker = new MockWorker();
    const installingWorker = new MockWorker();
    const container = new MockContainer(registration);
    const onSnapshot = jest.fn();

    registration.waiting = waitingWorker;
    container.controller = new MockWorker();

    await registerDemoServiceWorker({
      onSnapshot,
      serviceWorkerContainer: container as unknown as ServiceWorkerContainer,
    });

    expect(onSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        isUpdateAvailable: true,
      })
    );

    registration.waiting = null;
    registration.installing = installingWorker;
    installingWorker.state = 'installing';
    registration.dispatch('updatefound');
    installingWorker.state = 'installed';
    installingWorker.dispatch('statechange');

    expect(onSnapshot).toHaveBeenLastCalledWith(
      expect.objectContaining({
        isUpdateAvailable: true,
        statusMessage: expect.stringContaining('Activate it when you are ready'),
      })
    );
  });

  it('sends skip-waiting and version messages to the worker', async () => {
    const registration = new MockRegistration();
    const waitingWorker = new MockWorker();
    const activeWorker = new MockWorker();
    const container = new MockContainer(registration);

    registration.waiting = waitingWorker;
    registration.active = activeWorker;
    container.controller = activeWorker;

    expect(await checkForServiceWorkerUpdate(registration as unknown as ServiceWorkerRegistration)).toBe(true);
    expect(activateWaitingServiceWorker(registration as unknown as ServiceWorkerRegistration)).toBe(true);
    expect(waitingWorker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(
      askServiceWorkerForVersion(
        registration as unknown as ServiceWorkerRegistration,
        container as unknown as ServiceWorkerContainer
      )
    ).toBe(true);
    expect(activeWorker.postMessage).toHaveBeenCalledWith({ type: 'GET_VERSION' });
  });

  it('requests notification permission and sends a simulated release alert', async () => {
    const registration = new MockRegistration();
    const activeWorker = new MockWorker();
    const notificationApi = {
      permission: 'default' as const,
      requestPermission: jest.fn(async () => 'granted' as const),
    };

    registration.active = activeWorker;

    expect(getNotificationPermission()).toBe('unsupported');
    expect(await requestNotificationPermission(notificationApi)).toBe('granted');
    expect(
      simulateVersionReadyNotification(registration as unknown as ServiceWorkerRegistration, 'v1.1.0-demo')
    ).toBe(true);
    expect(activeWorker.postMessage).toHaveBeenCalledWith({
      title: 'A new PWA version is ready',
      type: 'SHOW_DEMO_NOTIFICATION',
      version: 'v1.1.0-demo',
    });
  });
});
