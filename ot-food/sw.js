// The app moved to /Starish-Apps/ot-food/. This removes the old saved copy from the phone and opens the new link.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await caches.delete('ot-food-v1');await self.registration.unregister();
 for(const c of await self.clients.matchAll({type:'window',includeUncontrolled:true}))if(c.url.startsWith(self.registration.scope))await c.navigate(c.url).catch(()=>{});
})()));
