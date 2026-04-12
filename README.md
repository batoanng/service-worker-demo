# Service Worker Learning Demo

A beginner-friendly Next.js demo that explains:

- what a service worker is
- how a PWA detects and activates a new version
- how offline mode uses `localStorage`, Cache API, and IndexedDB for different jobs

The UI is intentionally interactive so you can see each browser API in action instead of reading only theory.

## What Is a Service Worker?

A service worker is a JavaScript file that the browser can run in the background, separately from the page UI.

That background worker can:

- intercept network requests
- cache files and responses
- decide what to return when the user is offline
- coordinate update flows for PWAs
- show notifications

In this project, the service worker lives at `public/sw.js`. It handles:

- `install`: cache the app shell and offline fallback page
- `activate`: remove old caches and announce the active worker version
- `fetch`: apply offline strategies for pages, assets, and the demo feed JSON
- `message`: respond to `GET_VERSION`, `SKIP_WAITING`, and a local notification demo

## Service Worker Lifecycle In Plain English

1. The browser downloads `sw.js` and installs it.
2. The worker caches the important files for the app shell.
3. The worker activates and starts controlling the app.
4. Future requests can be answered from the network, from cache, or from an offline fallback page.
5. When `sw.js` changes, the browser can install a new worker in the background.
6. That new worker can wait until the user clicks “Activate update”.

That “waiting worker” behavior is why PWAs can show “A new version is ready” instead of forcing a sudden refresh.

## How Offline Mode Usually Works

A solid React offline setup usually looks like this:

- precache the app shell in the service worker during `install`
- cache the main HTML shell, built JS/CSS, icons, and an `offline.html` fallback page
- use Cache API in `fetch`
- use cache-first for static assets
- use network-first for HTML and navigation
- use network-first or stale-while-revalidate for API `GET` requests
- use IndexedDB for real app data

That app data usually includes:

- saved lists
- form drafts
- user edits
- a queue of failed `POST`, `PUT`, or `DELETE` actions to retry later

This separation works well because the service worker handles resource fetching, while IndexedDB keeps your actual app state available offline.

In this demo:

- `public/sw.js` precaches the app shell and `offline.html`
- same-origin static assets use cache-first behavior after the first load
- navigation uses network-first with offline fallback
- the demo feed JSON uses network-first caching
- IndexedDB stores offline drafts and editable records

## The Offline Flow End To End

When the user opens the app online for the first time:

1. React loads.
2. The page registers the service worker.
3. The service worker installs and caches the core shell files.
4. Future requests can now be served from cache when needed.

Later, if the user opens the app offline:

1. The browser starts the service worker for requests inside its scope.
2. The service worker intercepts those requests.
3. Cached resources come back from Cache API.
4. React reads saved drafts and local records from IndexedDB.
5. If the user makes new offline changes, those changes can be written to IndexedDB and synced later.

That is the key idea:

- Cache API keeps the app loadable.
- IndexedDB keeps the app usable.

## Why A Service Worker Cannot Use `localStorage`

`localStorage` belongs to the window page context.

A service worker does **not** run inside the page, so it cannot access:

- `window`
- `document`
- `localStorage`

That is why this demo uses:

- `localStorage` in the page component for tiny UI preferences
- Cache API in the page and the worker for full `Request` / `Response` caching
- IndexedDB in the page for structured offline records

## Choosing The Right Storage Tool

### Use IndexedDB when you need:

- CRUD for local data
- search, filter, and update records
- offline form drafts
- saving larger app state
- a queue of failed writes to replay when the connection returns

This demo uses IndexedDB for editable offline release drafts. You can create, edit, search, mark as reviewed, and delete them. In a larger app, the same pattern is where you would also store saved lists, user edits, and a retry queue for failed mutations.

### Use Cache API when you need:

- offline asset caching
- caching fetched responses
- storing images, files, or pages

This demo uses Cache API for:

- the demo feed at `/demo-feed.json`
- the local image asset at `/learning-card.svg`
- service-worker-managed runtime caching for offline reads

### Use `localStorage` when you need:

- tiny preferences
- lightweight UI state
- dismissed banners or helper tips
- the last selected tab, panel, or theme

This demo uses `localStorage` for:

- accent/theme selection
- whether beginner tips are hidden
- the last focused learning panel

## Demo Features

- `public/sw.js`
  - handwritten service worker with beginner comments
  - precaches the app shell
  - caches runtime responses
  - supports `SKIP_WAITING`
  - supports a local notification demo

- `src/features/service-worker-demo/ui/ServiceWorkerPlayground.tsx`
  - interactive learning dashboard
  - update controls
  - localStorage lab
  - Cache API lab
  - IndexedDB lab

- `public/demo-feed.json`
  - static same-origin JSON payload used by the Cache API demo

- `src/app/manifest.ts`
  - manifest metadata for installable PWA behavior

## Run The Demo

```bash
npm install
npm run dev
```

For the most accurate service worker behavior, use a production build:

```bash
npm run build
npm run start
```

## Deploy To GitHub Pages

This repo now includes a GitHub Actions workflow at `.github/workflows/deploy.yml`.

It will:

- run on every push to `main`
- build the app as a static export
- deploy the generated `out/` folder to GitHub Pages

To use it, set your repository Pages source to `GitHub Actions` in `Settings > Pages`.

Open the app in the browser and use the home page controls.

## How To Test The Update Flow

Service worker updates are easiest to understand in production mode.

1. Run:

```bash
npm run build
npm run start
```

2. Open the app once so the worker installs.
3. Refresh once so the page becomes controlled by the worker.
4. Change the version string inside `public/sw.js`:

```js
const DEMO_SW_VERSION = 'v1.0.0';
```

5. Rebuild and restart:

```bash
npm run build
npm run start
```

6. Reload the app in another tab or use the “Check for update” button.
7. When the new worker is waiting, click “Activate update”.

## How To Verify Offline Mode

1. Open the app in Chrome or Edge.
2. Open DevTools.
3. Visit:
   - `Application > Service Workers`
   - `Application > Cache Storage`
   - `Application > IndexedDB`
4. Load the feed and cache the image from the UI.
5. Switch the network to `Offline`.
6. Refresh the page or navigate again.

You should see:

- the cached app shell or `offline.html`
- cached feed data from Cache API
- existing offline drafts still available from IndexedDB

The simplest mental model is:

- Cache API keeps the app loadable.
- IndexedDB keeps the app usable.

## Notifications And Push

This project includes a **browser-only notification demo**.

The “Simulate release alert” button sends a message to the service worker, and the service worker calls `showNotification()`.

This is useful for learning service-worker messaging, but it is **not real Web Push**.

Real push notifications need:

- a backend
- a `PushManager` subscription flow
- VAPID keys
- server-side delivery

Those pieces are intentionally out of scope for this demo so the app stays focused on beginner-friendly service worker concepts.

## Validation

```bash
npm run lint
npm run type-check
npm run test -- --runInBand
npm run build
```
