(()=>{window.tripPreview=(()=>{
 const refs=Array.from({length:25},(_,i)=>String(i+1).padStart(2,'0')+'/02')
 const host=document.getElementById('mapStage')
 const caption=document.getElementById('dayCaption')
 const index=()=>DAYS.indexOf(currentDay())+1
 const points=()=>[...tripData.map.hotels.map(h=>({...h,kind:'hotels'})),...tripData.map.discoveries.map(p=>({...p,kind:p.type}))]
 let frame,waiting=false,force=false
 function label(){caption.textContent=[currentDay()?.date,currentDay()?.title].filter(Boolean).join(' · ')}
 function open(){
 label()
 if(!frame&&!waiting){
 waiting=true;host.textContent='Abrindo o mapa…'
 const script=document.createElement('script');script.src='js/map-postal.js?v=atlas1'
 script.onerror=()=>{waiting=false;host.textContent='Não foi possível abrir o mapa. Volte ao roteiro e tente outra vez.'}
 document.body.append(script)
 }else if(frame)requestAnimationFrame(()=>frame.contentWindow.syncDay?.(force))
 }
 const selectStop=document.getElementById('stopPicker')
 let jump=null
 function updateStops(){
 const places=art25.stops[refs.indexOf(currentDay()?.date)]||[]
 if(selectStop.dataset.date===currentDay()?.date&&selectStop.options.length===places.length)return
 selectStop.dataset.date=currentDay()?.date||''
 selectStop.replaceChildren(...places.map((p,i)=>new Option(p.name,i)))
 document.getElementById('nearStop').hidden=!places.length
 }
 updateStops()
 document.querySelectorAll('#nearStop button').forEach(b=>b.onclick=()=>{
 jump={kind:b.dataset.local||'Tudo',stop:+selectStop.value}
 force=true;navigate('map');setTimeout(()=>force=false,150)
 })
 document.getElementById('backDay').onclick=()=>navigate('today')
 new MutationObserver(()=>{if(frame?.contentDocument)frame.contentDocument.documentElement.dataset.theme=document.documentElement.dataset.theme}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
 text('totalDays',DAYS.length)
 return {
 updateStops,take(){const j=jump;jump=null;return j},
 switch(view){if(view==='map')open();else frame?.contentWindow.pauseGPS?.()},
 reset(){frame?.contentWindow.pauseGPS?.();frame?.remove();frame=null;waiting=false;jump=null;host.replaceChildren();caption.textContent=""},
 mount(html){if(!document.documentElement.classList.contains("signed25"))return;frame=document.createElement('iframe');frame.title='Mapa do roteiro';frame.allow='geolocation';frame.srcdoc=html;host.replaceChildren(frame)},
 height(h){frame.style.height=h+'px'},
 read:()=>({index:index(),theme:document.documentElement.dataset.theme,points:points()}),
 days:()=>DAYS,ref:i=>refs.indexOf(DAYS[i-1]?.date),points,
 select(i){if(DAYS[i-1]){state.activeDay=DAYS[i-1].id;save();renderToday();renderHome();label();frame.contentWindow.currentIndex=i}},
 store(rows){
 const items=rows.map(({kind,...p})=>({...p,id:p.id||crypto.randomUUID(),type:kind}))
 tripData.map.hotels=items.filter(p=>p.type==='hotels')
 tripData.map.discoveries=items.filter(p=>p.type!=='hotels')
 persistTripData()
 }
 }
})()

})();
;(()=>{
const el=document.querySelector('#edition'),q=x=>document.querySelector(x),pad=i=>String(i).padStart(2,'0')
const names=new Proxy({},{get:(_,k)=>art25.captions[k]})
const book=q('#passbook')
function select(i){const d=DAYS[i];if(!d)return;state.activeDay=d.id;save();renderToday();renderHome();navigate('today');window.scrollTo({top:0,behavior:'instant'})}
function stamp(n){return '<img class="seal27" data-index="'+n+'" src="'+art25.image(n)+'" alt="Selo '+n+'">'}
const cover=document.createElement('div')
cover.className='cover27'
el.prepend(cover)
const title=document.createElement('div')
title.id='cover-title'
el.firstElementChild.after(el.querySelector('.ed-right'))
el.querySelector('.ed-right').append(title)
const more=document.createElement('button')
more.className='passportGo';more.textContent='Meu passaporte ↗';more.onclick=()=>navigate('collections')
el.querySelector('.ed-open').after(more)
let current=14
window.tripCover=i=>{
 current=i
 const d=DAYS[i];if(!d){title.replaceChildren();return}
 title.innerHTML='<small>'+d.wd+' · '+d.date+'　 /　DIA '+pad(i+1)+'</small><h2>'+escapeHtml(names[i]||d.title)+'</h2>'
 title.onclick=()=>select(i)
}
el.querySelector('.ed-open').onclick=()=>select(current)
tripCover(14)
window.makeBook=()=>{
 if(!book)return
 book.innerHTML='<div class="bookhead"><div><small>'+escapeHtml(tripData.meta.title)+'</small><h2>Meu passaporte<span>.</span></h2></div><img src="assets/godzuki-carousel/01-explorador.png" alt="Godzuki"></div><div class="bookmenu"><button class="chosen" data-from="0">Todos</button><button data-from="1">Tóquio</button><button data-from="2">Alpes</button><button data-from="3">Kansai</button></div><div id="art-grid"></div><button class="more27">Ver minhas coleções ↓</button>'
 book.querySelector('img').src='assets/godzuki-carousel/01-explorador.png'
 function fill(filter){
 const grid=book.querySelector('#art-grid')
 grid.replaceChildren()
 DAYS.forEach((d,i)=>{
 const n=i+1
 if(filter&&filter!==((n<7||n>=22)?1:n<13?2:3))return
 const b=document.createElement('button')
 b.innerHTML=stamp(n)+'<span class="legend"><b>'+pad(n)+'</b> '+escapeHtml(names[i]||d.title)+'</span>'
 b.onclick=()=>select(i)
 grid.append(b)
 })
 }
 book.querySelectorAll('[data-from]').forEach(x=>x.onclick=()=>{book.querySelector('.chosen').classList.remove('chosen');x.classList.add('chosen');fill(+x.dataset.from)})
 book.querySelector('.more27').onclick=()=>book.nextElementSibling.scrollIntoView({block:'start'})
 fill(0)
}
makeBook()
const rail=q('#todayView .screen-head h2')
window.syncRail=()=>{if(currentDay())rail.textContent=currentDay().date+' · '+currentDay().wd}
syncRail()
const old=q('#journeyStampShowcaseGrid');if(old)old.parentElement.style.setProperty('display','none','important')
const openPass=document.createElement('button');openPass.className='passportGo';openPass.textContent='Passaporte ↗';openPass.onclick=()=>navigate('collections');q('#todaySearchButton').before(openPass)
})()
