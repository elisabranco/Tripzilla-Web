window.art25=(()=>{
 let token=0,urls={},stops=[],captions=[],identity=null
 const fallback='assets/godzuki-carousel/01-explorador.png?v=gv2'
 function reset(){
 token++;identity=null;stops=[];captions=[]
 for(const u of Object.values(urls))URL.revokeObjectURL(u)
 urls={}
 document.documentElement.classList.remove('signed25')
 window.tripPreview?.reset()
 document.querySelectorAll('[data-stamp-day] img,.summary-stamp,.ed-print img').forEach(el=>el.src=fallback)
 }
 function update(n){
 const link=urls[n]
 document.querySelectorAll('.mix-ticket-art[data-index="'+n+'"],.mix-back[data-index="'+n+'"],.mix-mini[data-index="'+n+'"],[data-stamp-day="'+n+'"] img,[data-day="'+n+'"] .day-stamp-image,.ticket-art[data-no="'+n+'"] img,.ed-print[data-no="'+n+'"] img,#art-grid button:nth-child('+n+') img[data-index="'+n+'"],#art-grid img[data-index="'+n+'"]'+(n===25?',.summary-stamp':'')).forEach(img=>img.src=link)
 }
 async function load(client,trip,cached){
 if(identity===trip)return
 const run=++token
 const {data,error}=cached?{data:cached}:await client.from('trip_editions').select('artwork_key,stops,captions').eq('trip_id',trip).maybeSingle()
 if(error||!data||run!==token)return
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(data.artwork_key),c=>c.charCodeAt(0)),{name:'AES-GCM'},false,['decrypt'])
 if(run!==token)return
 identity=trip;stops=data.stops;captions=data.captions
 window.makeBook?.();window.mixRefresh?.();window.tripPreview?.updateStops()
 const queue=[15,1,...Array.from({length:25},(_,i)=>i+1).filter(x=>x!==1&&x!==15)]
 async function work(){
 while(queue.length&&run===token){
 const n=queue.shift()
 try{
 const resp=await fetch('assets/atlas25/'+String(n).padStart(2,'0')+'.bin')
 if(!resp.ok)throw Error()
 const bytes=new Uint8Array(await resp.arrayBuffer())
 const image=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12)},key,bytes.subarray(12))
 if(run!==token)return
 urls[n]=URL.createObjectURL(new Blob([image],{type:'image/png'}));update(n)
 }catch{if(run===token)identity=null}
 }
 }
 await Promise.all([work(),work(),work(),work()])
 }
 return {reset,load,image:n=>urls[n]||fallback,get stops(){return stops},get captions(){return captions}}
})()
