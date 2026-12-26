// Offline store. No access tokens or passwords are persisted in this database.
window.TripPack=(()=>{
 const encoder=new TextEncoder(),decoder=new TextDecoder()
 const random=n=>crypto.getRandomValues(new Uint8Array(n))
 let db
 function connect(){
   return db ||= new Promise((resolve,reject)=>{
     const req=indexedDB.open('tripzilla-private-v1',1)
     req.onupgradeneeded=()=>req.result.createObjectStore('pack')
     req.onsuccess=()=>resolve(req.result)
     req.onerror=()=>reject(req.error)
   })
 }
 async function read(id){
   const c=await connect()
   return new Promise((resolve,reject)=>{
     const r=c.transaction('pack').objectStore('pack').get(id)
     r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)
   })
 }
 async function commit(entries,clear=false,remove=[]){
   const c=await connect()
   return new Promise((resolve,reject)=>{
     const tx=c.transaction('pack','readwrite'),s=tx.objectStore('pack')
     tx.oncomplete=()=>resolve()
     tx.onabort=()=>reject(tx.error||new Error('Falha de armazenamento'))
     if(clear)s.clear()
     for(const id of remove)s.delete(id)
     for(const [id,v] of entries)s.put(v,id)
   })
 }
 async function derive(password,salt=random(16)){
   const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey'])
   const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
   return {key,salt}
 }
 async function seal(key,id,bytes){
   const iv=random(12)
   const body=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(id)},key,bytes)
   return [id,{iv,body}]
 }
 async function open(key,id){
   const value=await read(id)
   if(!value)throw Error('Arquivo não baixado. Atualize a cópia offline.')
   return crypto.subtle.decrypt({name:'AES-GCM',iv:value.iv,additionalData:encoder.encode(id)},key,value.body)
 }
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const record=x=>x&&typeof x==='object'&&!Array.isArray(x)
 // Three-way reconciliation keyed by stable source IDs, not list positions.
 function merge(base,local,remote,path='',choose){
   if(same(local,base))return remote
   if(same(remote,base)||same(remote,local))return local
   if(path.endsWith('.albumDays')){
     return [...new Set([...local,...remote])].filter(x=>!base?.includes(x)||local.includes(x)&&remote.includes(x))
   }
   if([base,local,remote].every(Array.isArray)&&[base,local,remote].every(a=>a.every(x=>x?.id!=null)&&new Set(a.map(x=>String(x.id))).size===a.length)){
     const index=a=>Object.fromEntries(a.map(x=>[String(x.id),x]))
     const [b,l,r]=[base,local,remote].map(index)
     return [...new Set([...remote,...local].map(x=>String(x.id)))].map(k=>merge(b[k],l[k],r[k],path+'.'+k,choose)).filter(x=>x!==undefined)
   }
   if(record(local)&&record(remote)&&(base===undefined||record(base))){
     const out={}
     for(const k of new Set([...Object.keys(local),...Object.keys(remote)])){
       if(['__proto__','constructor','prototype'].includes(k))continue
       const v=merge(base?.[k],local[k],remote[k],path+'.'+k,choose)
       if(v!==undefined)out[k]=v
     }
     return out
   }
   if(path.startsWith('.collections.')&&[base,local,remote].every(Number.isFinite))return Math.max(0,local+remote-base)
   return choose(path,local,remote)
 }
 return {read,commit,derive,seal,open,merge,same,encode:x=>encoder.encode(JSON.stringify(x)),decode:x=>JSON.parse(decoder.decode(x))}
})()
