const C = 'pa-v1'
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  e.respondWith(caches.open(C).then(async (c) => {
    try {
      const r = await fetch(e.request)
      if (r.ok) c.put(e.request, r.clone())
      return r
    } catch {
      return (await c.match(e.request)) || Response.error()
    }
  }))
})
