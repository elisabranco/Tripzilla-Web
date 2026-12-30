const CACHE='tripzilla-o3';
const APP_SHELL=['./js/supabase-2.121.0.js','./js/offline.js?v=o1','./css/mix.css?v=o2','./css/journal.css?v=m1','./css/fuji.svg','./js/art25.js?v=o1','./js/edition25.js?v=m1','./css/editorial.css?v=noite1','./js/editorial.js?v=m1',
  './','./index.html','./manifest.webmanifest?v=m1','./css/styles.css?v=2.0.0-beta6','./css/mobile-fix.css?v=2.0.0-beta6','./js/app.js?v=o2','./js/backend-beta.js?v=o3','./data/default-data.js?v=2.0.0-beta6','./config.js?v=2.0.0-beta6',
  './assets/logo-v187.png','./assets/logo-dark.png','./assets/godzuki.png?v=gv2','./assets/icon-192.png?v=gv2','./assets/icon-512.png?v=gv2',
  ...Array.from({length:15},(_,i)=>`./assets/godzuki-carousel/${String(i+1).padStart(2,'0')}-${['explorador','guia-do-japao','ninja','samurai','maquinista-do-shinkansen','chef-de-ramen','fotografo','onsen','festival-matsuri','alpinista-do-monte-fuji','colecionador-de-selos','planejador','especialista-em-orcamento','mochila-cheia-de-souvenirs','viagem-concluida'][i]}.png?v=gv2`)
];
const MEDIA='tripzilla-trip-media-1'
const FILES=['./js/map-postal.js?v=atlas1',...Array.from({length:25},(_,i)=>'./assets/atlas25/'+String(i+1).padStart(2,'0')+'.bin')]
async function store(cache,path,force=false){
 if(!force&&await cache.match(path))return
 const response=await fetch(path,{cache:'reload'})
 if(!response.ok||response.redirected)throw Error(path)
 await cache.put(path,response)
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const shell=await caches.open(CACHE)
 await Promise.all(APP_SHELL.map(path=>store(shell,path,true)))
 // Refresh only the three revised prints in existing offline downloads.
 const media=await caches.open(MEDIA)
 await Promise.all([21,22,23].map(async n=>{
   const path=FILES[n]
   if(await media.match(path))await store(media,path,true)
 }))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('tripzilla-')&&key!==CACHE&&key!==MEDIA)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('message',event=>{
 if(event.data!=='download-trip-v1')return
 const port=event.ports[0]
 event.waitUntil((async()=>{
  try{
   const shell=await caches.open(CACHE),media=await caches.open(MEDIA),paths=[...APP_SHELL,...FILES]
   let step=0
   for(const path of paths){await store(FILES.includes(path)?media:shell,path);port.postMessage({step:++step,total:paths.length})}
   port.postMessage({ok:true})
  }catch{port.postMessage({ok:false})}
 })())
})
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(req.method!=='GET'||url.origin!==location.origin||!url.href.startsWith(self.registration.scope))return
 if(req.mode==='navigate'){
   event.respondWith((async()=>{
     try{const response=await fetch(req);if(response.ok)return response}catch{}
     return (await caches.open(CACHE)).match('./index.html')
   })());return
 }
 const media=FILES.some(path=>new URL(path,self.registration.scope).href===url.href)
 event.respondWith((async()=>{
   const cache=await caches.open(media?MEDIA:CACHE)
   const hit=await cache.match(req);if(hit)return hit
   const resp=await fetch(req)
   if(resp.ok&&!resp.redirected&&!req.headers.has('authorization')&&/\/(assets|css|js)\//.test(url.pathname)){
     try{await cache.put(req,resp.clone())}catch{}
   }
   return resp
 })())
})
