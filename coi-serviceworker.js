// Static hosts may ignore _headers. Add the isolation headers to same-origin responses.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  const req = event.request
  if (new URL(req.url).origin !== self.location.origin || (req.cache === 'only-if-cached' && req.mode !== 'same-origin')) return
  event.respondWith(fetch(req).then(res => {
    if (res.status === 0) return res
    const headers = new Headers(res.headers)
    headers.set('Cross-Origin-Opener-Policy','same-origin')
    headers.set('Cross-Origin-Embedder-Policy','require-corp')
    headers.set('Cross-Origin-Resource-Policy','same-origin')
    return new Response(res.body, {status:res.status,statusText:res.statusText,headers})
  }))
})
