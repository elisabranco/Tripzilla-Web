const CACHE='tripzilla-o13';
const APP_SHELL=['./js/supabase-2.121.0.js','./js/offline.js?v=o1','./css/mix.css?v=o6','./css/journal.css?v=m1','./css/fuji.svg','./js/art25.js?v=o1','./js/edition25.js?v=o13','./css/editorial.css?v=noite1','./js/editorial.js?v=m1',
  './','./index.html','./manifest.webmanifest?v=m1','./css/styles.css?v=2.0.0-beta6','./css/mobile-fix.css?v=2.0.0-beta6','./js/app.js?v=o9','./js/backend-beta.js?v=o10','./data/default-data.js?v=2.0.0-beta6','./config.js?v=2.0.0-beta6',
  './assets/logo-v187.png','./assets/logo-dark.png','./assets/godzuki.png?v=gv2','./assets/icon-192.png?v=gv2','./assets/icon-512.png?v=gv2',
  ...Array.from({length:15},(_,i)=>`./assets/godzuki-carousel/${String(i+1).padStart(2,'0')}-${['explorador','guia-do-japao','ninja','samurai','maquinista-do-shinkansen','chef-de-ramen','fotografo','onsen','festival-matsuri','alpinista-do-monte-fuji','colecionador-de-selos','planejador','especialista-em-orcamento','mochila-cheia-de-souvenirs','viagem-concluida'][i]}.png?v=gv2`)
];
const MEDIA='tripzilla-trip-media-1'
const REGIONS=["./assets/regions/fuji.bin","./assets/regions/himeji.bin","./assets/regions/kamakura.bin","./assets/regions/kyoto.bin","./assets/regions/mai.bin","./assets/regions/matsu.bin","./assets/regions/nagoya.bin","./assets/regions/nara.bin","./assets/regions/narai.bin","./assets/regions/nikko.bin","./assets/regions/osaka.bin","./assets/regions/shira.bin","./assets/regions/snow.bin","./assets/regions/taka.bin","./assets/regions/tokyo.bin"]
const FILES=['./atlas.html?v=3',...Array.from({length:25},(_,i)=>'./assets/atlas25/'+String(i+1).padStart(2,'0')+'.bin'),...REGIONS]
async function store(cache,path,force=false){
 if(!force&&await cache.match(path))return
 const response=await fetch(path,{cache:'reload'})
 if(!response.ok||response.redirected)throw Error(path)
 await cache.put(path,response)
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const shell=await caches.open(CACHE)
 await Promise.all(APP_SHELL.map(path=>store(shell,path,true)))
 // Keep previously downloaded trips available when switching to regional files.
 const media=await caches.open(MEDIA)
 if(await media.match('./js/map-postal.js?v=atlas1')||await media.match('./js/map-postal.js?v=atlas2')){
  const queue=[FILES[0],...REGIONS]
  async function worker(){while(queue.length)await store(media,queue.shift())}
  await Promise.all([worker(),worker(),worker()])
 }
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('tripzilla-')&&key!==CACHE&&key!==MEDIA)await caches.delete(key)
 await (await caches.open(MEDIA)).delete('./js/map-postal.js?v=atlas1')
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
 if(url.href===new URL(FILES[0],self.registration.scope).href){
   event.respondWith((async()=>{
     const cache=await caches.open(MEDIA)
     const hit=await cache.match(req);if(hit)return hit
     const res=await fetch(req)
     if(res.ok&&!res.redirected)await cache.put(req,res.clone()).catch(()=>{})
     return res
   })());return
 }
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
