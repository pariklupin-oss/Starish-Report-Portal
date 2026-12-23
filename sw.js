const CACHE='starish-portal-v226-no-dispatch-menu';
const STATIC=['./','./index.html','./logo-starish-2026.jpg','./portal-logo-144.png','./ui-v2.css','./ui-v2.css?v=4','./reports-v3.css?v=3','./stats-analysis.js','./style.css','./style.css?v=121','./app.js','./app.js?v=222','./reelinward.js?v=4','./manualsheet.js?v=6','./buffer.js?v=1','./planvsact.js?v=1','./paperpl.js?v=30','./jobstatus.js?v=10','./altpaper.js?v=2','./planfg.js?v=5','./alerts.js?v=6','./boiler-summary.js','./boiler-summary.js?v=2','./boiler-import.js','./boiler-import.js?v=40','./config.js','./report-model.js','./report-inputs.js','./analysis-model.js','./report-table.js','./stage-report.js','./workspace-load.js','./workspace-load.js?v=131','./stage-format.js','./stage-format.js?v=95','./report-model.js?v=121','./report-model.js?v=151','./report-table.js?v=122','./manifest.webmanifest','./icon-starish-192.png','./icon-starish-512.png','./Portal_Task_Bulk_Upload.xlsx','./task-excel.js'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>Promise.allSettled(STATIC.map(url=>c.add(url)))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith('starish-static-')||k.startsWith('starish-portal-'))&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const u=new URL(event.request.url);if(event.request.method!=='GET'||u.origin!==self.location.origin)return;if(['dispatch-menu.js','dispatch-quantities.js'].some(name=>u.pathname===new URL(name,self.registration.scope).pathname)){
 const latest=new URL(u.href);latest.searchParams.set('release','copy-day-1')
 event.respondWith(fetch(latest,{cache:'no-cache'}).then(r=>r.ok?r:fetch(event.request)).catch(()=>fetch(event.request)))
 return
}
const allow=new Set(STATIC.map(s=>new URL(s,self.registration.scope).href));if(!allow.has(u.href))return;
 const fresh=()=>fetch(event.request,{cache:'no-cache'}).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(c=>c.put(event.request,copy));}return response;});
 // Page itself: network first so new versions arrive. Versioned files (?v=) never change: cache first. Others: show cache, refresh in background.
 if(u.pathname.endsWith('/workspace-load.js')||u.pathname.endsWith('/jobstatus.js')||u.pathname.endsWith('/dispatch-review.js')||u.pathname.endsWith('/buffer.js')||u.pathname.endsWith('/')||u.pathname.endsWith('/index.html')){event.respondWith(fresh().catch(()=>caches.match(event.request)));return;}
 if(!u.pathname.endsWith('/dispatch-review.js')&&!u.pathname.endsWith('/jobstatus.js')&&u.search.includes('v=')&&!u.pathname.endsWith('/buffer.js')){event.respondWith(caches.match(event.request).then(hit=>hit||fresh()));return;}
 event.respondWith(caches.match(event.request).then(hit=>{const net=fresh().catch(()=>hit);if(hit){event.waitUntil(net.catch(()=>{}));return hit;}return net;}));});
