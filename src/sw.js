// The build fills in the version and the list of files.
const SHELL = 'app-__VERSION__'
// Change the name when the files in public/data, public/minis or public/cuerpo change.
const MODELS = 'modelos-2.4.1-a'
const FILES = __FILES__

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if ((name.startsWith('app-') && name !== SHELL) || (name.startsWith('modelos-') && name !== MODELS)) await caches.delete(name)
      }
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return
  const model = /\/(data\/(clips|rigs|skins|equipment)|minis|cuerpo)\//.test(url.pathname)
  event.respondWith(model ? fromModels(request) : fromShell(request))
})

// Many servers answer with "Vary: Origin". Without ignoreVary the cache would then miss its own files.
async function fromShell(request) {
  const cache = await caches.open(SHELL)
  const home = request.mode === 'navigate' && /\/(index\.html)?$/.test(new URL(request.url).pathname)
  const hit = await cache.match(home ? './' : request, { ignoreSearch: true, ignoreVary: true })
  return hit ?? fetch(request)
}

async function fromModels(request) {
  const cache = await caches.open(MODELS)
  const hit = await cache.match(request, { ignoreVary: true })
  if (hit) return hit
  const response = await fetch(request)
  if (response.status === 200) {
    try {
      await cache.put(request, response.clone())
    } catch (error) {
      console.warn('Sin espacio para guardar', error)
    }
  }
  return response
}
