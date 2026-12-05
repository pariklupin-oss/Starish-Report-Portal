const CACHE='starish-worklog-v4-fast';
const SHELL=['./','./index.html','./manifest.webmanifest','../config.js','../portal-logo-144.png','./icon-worklog-192.png','./icon-worklog-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>Promise.allSettled(SHELL.map(u=>c.add(u)))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('starish-worklog-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
 // 05-12-2026: answer from the phone's copy at once and refresh it in the background (new versions show on the next open). First visit still uses the network.
 const net=fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c));}return r;});
 e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>{if(hit){e.waitUntil(net.catch(()=>{}));return hit;}return net.catch(()=>caches.match(e.request,{ignoreSearch:true}));}));});
