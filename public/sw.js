/* TachoGuard service worker: keeps the app on the phone so it opens with no signal.
   Change VERSION whenever you deploy a new build so phones pick up the update. */
const VERSION='tg-2026-12-06-231';
const SHELL=['signs/p1_03.webp','signs/p1_04.webp','signs/p1_05.webp','signs/p1_06.webp','signs/p1_07.webp','signs/p1_08.webp','signs/p1_09.webp','signs/p1_10.webp','signs/p1_11.webp','signs/p1_12.webp','signs/p1_13.webp','signs/p1_14.webp','signs/p1_15.webp','signs/p1_16.webp','signs/p1_17.webp','signs/p1_18.webp','signs/p1_19.webp','signs/p1_20.webp','signs/p1_22.webp','signs/p1_23.webp','signs/p1_24.webp','signs/p1_25.webp','signs/p1_26.webp','signs/p1_27.webp','signs/p1_28.webp','signs/p2_00.webp','signs/p2_01.webp','signs/p2_02.webp','signs/p2_03.webp','signs/p2_04.webp','signs/p2_05.webp','signs/p2_06.webp','signs/p2_07.webp','signs/p2_08.webp','signs/p2_09.webp','signs/p2_10.webp','signs/p2_11.webp','signs/p2_12.webp','signs/p2_13.webp','signs/p2_14.webp','signs/p2_15.webp','signs/p2_16.webp','signs/p2_17.webp','signs/p2_18.webp','signs/p2_19.webp','signs/p2_20.webp','signs/p2_21.webp','signs/p2_22.webp','signs/p3_02.webp','signs/p3_03.webp','signs/p3_04.webp','signs/p3_05.webp','signs/p3_06.webp','signs/p3_07.webp','signs/p3_08.webp','signs/p3_09.webp','signs/p3_10.webp','signs/p3_11.webp','signs/p3_12.webp','signs/p3_13.webp','signs/p3_14.webp','signs/p3_15.webp','signs/p3_16.webp','signs/p3_17.webp','signs/p3_18.webp','signs/p3_19.webp','signs/p3_20.webp','signs/p3_21.webp','signs/p3_22.webp','signs/p3_23.webp','signs/p3_24.webp','signs/p3_25.webp','signs/p3_26.webp','signs/p3_27.webp','signs/p3_28.webp','signs/p3_29.webp','signs/p3_30.webp','signs/p3_31.webp','signs/p4_00.webp','signs/p4_01.webp','signs/p4_02.webp','signs/p4_03.webp','signs/p4_04.webp','signs/p4_05.webp','signs/p4_06.webp','signs/p4_07.webp','signs/p4_08.webp','signs/p4_09.webp','signs/p4_10.webp','signs/p4_11.webp','signs/p4_12.webp','signs/p4_13.webp','signs/p4_14.webp','signs/p4_15.webp','signs/p4_16.webp','signs/p4_17.webp','signs/p4_18.webp','signs/p4_19.webp','signs/p4_20.webp','signs/p4_21.webp','signs/p4_22.webp','signs/p4_arch.webp','signs/p5_01.webp','signs/p5_02.webp','signs/p5_03.webp','signs/p5_04.webp','signs/p5_05.webp','signs/p5_06.webp','signs/p5_07.webp','signs/p5_08.webp','signs/p5_down.webp','signs/p5_incl.webp','signs/p6_00.webp','signs/p6_01.webp','signs/p6_02.webp','signs/p6_03.webp','signs/p6_04.webp','signs/p6_05.webp','signs/p6_06.webp','signs/p6_07.webp','signs/p6_08.webp','signs/p6_09.webp','signs/p6_10.webp','signs/p6_11.webp','signs/p6_12.webp','signs/p6_13.webp','signs/p6_14.webp','signs/p6_15.webp','signs/p6_19.webp','signs/p7_01.webp','signs/p7_02.webp','signs/p7_03.webp','signs/p7_04.webp','signs/p7_05.webp','signs/p7_06.webp','signs/p7_07.webp','signs/p7_08.webp','signs/p7_09.webp','signs/p7_10.webp','signs/p7_11.webp','signs/p7_12.webp','signs/p7_13.webp','signs/p7_14.webp','signs/p7_15.webp','signs/p7_16.webp','signs/p7_19.webp','signs/p8_00.webp','signs/p8_01.webp','signs/p8_02.webp','signs/p8_03.webp','signs/p8_04.webp','signs/p8_05.webp','signs/p8_06.webp','signs/p8_07.webp','signs/p8_09.webp','signs/p8_10.webp','signs/p8_11.webp','signs/p8_12.webp','signs/p8_13.webp','signs/p8_15.webp','signs/p8_16.webp','signs/p8_17.webp','signs/p8_18.webp','signs/p8_19.webp','signs/p8_20.webp','./','index.html','config.js','signs.js','changes.js','plan.js','track.js','edit.js','manifest.webmanifest','fonts/inter-Regular.woff','fonts/inter-SemiBold.woff','fonts/inter-Bold.woff','fonts/inter-ExtraBold.woff','icons/icon-192.png','icons/badge-96.png','icons/icon-512.png','icons/icon-maskable-512.png'];
/* The app files must all download, or the update is abandoned and the old saved copy stays, so the phone is never left half updated. Images may fail and are fetched later. */
const CORE=['./','index.html','config.js','signs.js','changes.js','plan.js','track.js','edit.js','manifest.webmanifest'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>Promise.all(SHELL.map(u=>fetch(new Request(u,{cache:'reload'})).then(async r=>{if(r.ok){if(r.redirected)r=new Response(await r.blob(),{status:200,headers:r.headers});return c.put(u,r)}if(CORE.includes(u))throw new Error(u)}).catch(x=>{if(CORE.includes(u))throw x})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==VERSION).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
/* The app itself (the page and its scripts) is checked with the network first, so the phone app never runs an old copy
   against data saved by a newer one. 'no-cache' lets the browser ask "has it changed?" and get a tiny "not modified" reply
   instead of downloading the whole page every time. It falls back to the saved copy when there is no signal.
   Images, fonts and icons only change with a new VERSION, which reloads them all, so they come straight from the saved copy. */
const fresh=(r,u)=>r.mode==='navigate'||/\/$|\.(html|js|webmanifest)$/.test(u.pathname);
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET')return;
 if(u.origin!==location.origin)return; /* database and sign in calls go straight to the network */
 e.respondWith((async()=>{
  const c=await caches.open(VERSION);
  if(fresh(r,u)){
   const key=r.mode==='navigate'?'index.html':r;
   try{let res=await Promise.race([fetch(r.mode==='navigate'?u.href:r,{cache:'no-cache',credentials:'same-origin'}),new Promise((_,j)=>setTimeout(()=>j(0),3000))]);
    if(res&&res.ok){if(res.redirected)res=new Response(await res.blob(),{status:res.status,headers:res.headers});c.put(key,res.clone());return res}}catch(x){}
   const sane=async x=>x&&x.redirected?new Response(await x.blob(),{status:200,headers:x.headers}):x;
   return (await sane(await c.match(key,{ignoreSearch:true})))||(await sane(await c.match(r,{ignoreSearch:true})))||(r.mode==='navigate'?await sane(await c.match('./')):null)||fetch(r).catch(()=>Response.error())}
  const hit=await c.match(r,{ignoreSearch:true});
  if(hit)return hit;
  const net=await fetch(r).catch(()=>null);
  if(net&&net.ok)e.waitUntil(c.put(r,net.clone()));
  return net||Response.error()})())});

/* Phone notifications sent by the server (the app cannot run when it is closed, so the server wakes the phone).
   If the app is open and on screen it shows its own reminder box, so nothing extra is shown then. */
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){}
 e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{
  if(cs.some(c=>c.visibilityState==='visible'))return;
  return self.registration.showNotification(d.title||'TachoGuard',{body:d.body||'',tag:d.tag||'tg-alert',renotify:true,icon:'icons/icon-192.png',badge:'icons/badge-96.png',vibrate:[400,200,400],data:{url:d.url||'./'}})}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(c=>c.length?c[0].focus():self.clients.openWindow('./')))});
