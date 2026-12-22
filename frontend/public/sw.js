// Keeps the application itself available without a connection (FR-TSK-07).
// Data is not stored here: see src/mobile/outbox.ts.
const CACHE = 'shell-2'

// The page and the files it names, so one visit is enough to work offline.
async function storeShell() {
  const cache = await caches.open(CACHE)
  const page = await fetch('/', { cache: 'no-cache' })
  const files = [...(await page.clone().text()).matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1])
  await cache.addAll(files)
  await cache.put('/', page)
}

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(storeShell())
})
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  ),
)
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api')) return
  const page = event.request.mode === 'navigate'
  const key = page ? '/' : event.request
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      // Built files have a unique name, so a stored copy is always right.
      // A file is the same whoever asks, even if the server says `Vary: Origin`.
      const stored = await cache.match(key, { ignoreVary: true })
      if (stored && !page) return stored
      try {
        const fresh = await fetch(event.request)
        if (fresh.ok) cache.put(key, fresh.clone())
        return fresh
      } catch (error) {
        if (stored) return stored
        throw error
      }
    }),
  )
})
