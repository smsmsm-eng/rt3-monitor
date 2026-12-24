self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate' && ['','index.html'].includes(url.pathname.slice(new URL(self.registration.scope).pathname.length))) {
    url.searchParams.set('app', String(Date.now()));
    event.respondWith(fetch(url.href, {cache:'no-store',credentials:'omit'}).then(res=>res.ok?res:fetch(request,{cache:'no-store'})).catch(()=>fetch(request,{cache:'no-store'})));
    return;
  }
  if (request.destination === 'script') {
    event.respondWith(fetch(request, {cache:'no-store'}));
  }
});
