(()=>{window.tripPreview=(()=>{
 const refs=Array.from({length:25},(_,i)=>String(i+1).padStart(2,'0')+'/02')
 const host=document.getElementById('mapStage')
 const caption=document.getElementById('dayCaption')
 const index=()=>DAYS.indexOf(currentDay())+1
 const points=()=>[...tripData.map.hotels.map(h=>({...h,kind:'hotels'})),...tripData.map.discoveries.map(p=>({...p,kind:p.type}))]
 let frame,waiting=false,force=false
 function label(){caption.textContent=[currentDay()?.date,currentDay()?.title].filter(Boolean).join(' · ')}
 const google=document.createElement('a')
 google.className='travelLink';google.target='_blank';google.rel='noopener noreferrer'
 google.textContent='Google Maps ↗';google.style.cssText='white-space:nowrap;margin-left:auto;flex:none'
 caption.after(google)
 function center(p){
 google.href=p?'https://www.google.com/maps/search/?api=1&query='+p.lat+','+(p.lng??p.lon):'https://www.google.com/maps/'
 }
 let timer
 function clearLoad(){
 clearTimeout(timer);waiting=false
 }
 function fail(message){
 clearLoad();frame?.remove();frame=null
 const retry=document.createElement('button')
 retry.type='button';retry.textContent='Tentar novamente';retry.onclick=open
 host.replaceChildren(message+' ',retry)
 }
 function open(){
 label()
 if(!frame&&!waiting){
 waiting=true;host.textContent='Abrindo o mapa…'
 center(art25.stops[refs.indexOf(currentDay()?.date)]?.[jump?.stop||0])
 timer=setTimeout(()=>fail('O mapa demorou para responder.'),25000)
 frame=document.createElement('iframe')
 frame.title='Mapa do roteiro';frame.allow='geolocation'
 frame.src='atlas.html?v=3'
 host.replaceChildren(frame)
 }else if(frame)requestAnimationFrame(()=>frame.contentWindow.syncDay?.(force))
 }
 const selectStop=document.getElementById('stopPicker')
 let jump=null
 function updateStops(){
 const places=art25.stops[refs.indexOf(currentDay()?.date)]||[]
 const signature=JSON.stringify(places)
 if(selectStop.dataset.date===currentDay()?.date&&selectStop.dataset.stops===signature)return
 selectStop.dataset.stops=signature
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
 switch(view){if(view==='map')open();else frame?.contentWindow?.pauseGPS?.()},
 reset(){clearLoad();frame?.contentWindow.pauseGPS?.();frame?.remove();frame=null;jump=null;host.replaceChildren();caption.textContent=""},
 center,
 ready(win){if(win===frame?.contentWindow)clearLoad()},
 failed(win,message){if(win===frame?.contentWindow)fail(message)},
 height(h){if(frame)frame.style.height=h+'px'},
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
let current=2
window.tripCover=i=>{
 current=i
 const d=DAYS[i];if(!d){title.replaceChildren();return}
 title.innerHTML='<small>'+d.wd+' · '+d.date+'　 /　DIA '+pad(i+1)+'</small><h2>'+escapeHtml(names[i]||d.title)+'</h2>'
 title.onclick=()=>select(i)
}
el.querySelector('.ed-open').onclick=()=>select(current)
tripCover(2)
const rail=q('#todayView .screen-head h2')
window.syncRail=()=>{if(currentDay())rail.textContent=currentDay().date+' · '+currentDay().wd}
syncRail()
const old=q('#journeyStampShowcaseGrid');if(old)old.parentElement.style.setProperty('display','none','important')
const openPass=document.createElement('button');openPass.className='passportGo';openPass.textContent='Álbum ↗';openPass.onclick=()=>navigate('collections');q('#todaySearchButton').before(openPass)
})()
;(()=>{
const q=s=>document.querySelector(s),make=(tag,cls,html='')=>{const e=document.createElement(tag);e.className=cls;e.innerHTML=html;return e}
const edition=q('#edition'),main=edition.querySelector('.ed-date').parentElement,side=q('.ed-right'),stage=q('.ed-stage'),open=q('.ed-open'),pass=edition.querySelector('.passportGo')
const info=make('section','mix-info','<div class="mix-clock"></div><h2>Antes de partir</h2><button data-nav="trip" data-trip-target="checklist">Preparativos<small id="mixTasks"></small></button><button data-nav="vault">Reservas e documentos<small id="mixDocs"></small></button><button data-nav="trip" data-trip-target="budget">Orçamento<small id="mixMoney"></small></button>')
stage.prepend(make('img','mix-back'))
main.append(side)
info.firstChild.append(q('.ed-flight'),q('.ed-clock'))
info.append(open,pass)
edition.append(info)
pass.textContent='Meu álbum ↗'
window.mixStats=()=>{
 const counts=Object.entries(CHECKLIST).flatMap(([g,list])=>list.map((_,i)=>state.checklist[g+'-'+i]))
 text('mixTasks',counts.filter(Boolean).length+' de '+counts.length+' tarefas')
 const docs=travelVault.filter(isPreparation).length; text('mixDocs',docs+(docs===1?' registro':' registros'))
 text('mixMoney',fmtYen(allocatedYen())+' distribuídos')
 info.querySelector('h2').textContent=tripData.meta.startDate>new Date().toLocaleDateString('sv-SE')?'Antes de partir':'Minha viagem'
}
const book=q('#passbook'),pad=n=>String(n).padStart(2,'0')
let index=0,region=0
window.makeBook=()=>{
 const days=DAYS.filter(d=>!region||(d.id<7||d.id>=21?1:d.id<13?2:3)===region)
 if(!days.length)return
 index=Math.min(index,days.length-1)
 const d=days[index],first=Math.floor(index/4)*4,saved=new Set(tripData.meta.albumDays||[])
 book.innerHTML='<div class="mix-pages"><div class="bookhead"><div><h2>Meu álbum</h2><small></small></div><img src="assets/godzuki-carousel/11-colecionador-de-selos.png?v=gv2" alt="Godzuki"></div><div class="bookmenu"></div><div id="art-grid"></div></div><div class="mix-detail"><div class="folio"><button aria-label="Dia anterior">←</button><small></small><button aria-label="Dia seguinte">→</button></div><h3></h3><div class="mix-list"></div><button class="mix-save"></button><button class="mix-link">Abrir dia ↗</button><button class="more27">Ver minhas coleções ↓</button></div>'
 book.querySelector('.bookhead small').textContent=saved.size+' / '+DAYS.length+' selos guardados'
 ;['Todos','Tóquio','Alpes','Kansai'].forEach((x,i)=>{
 const b=make('button',region===i?'chosen':'',x)
 b.onclick=()=>{region=i;index=0;makeBook()};book.querySelector('.bookmenu').append(b)
 })
 days.slice(first,first+4).forEach((day,j)=>{
 const n=day.id,b=make('button',(d===day?'chosen ':'')+(saved.has(n)?'kept':''),'<img class="seal27" alt=""><span class="legend"></span>')
 b.firstChild.dataset.index=n;b.firstChild.src=art25.image(n)
 b.lastChild.textContent=pad(n)+'  '+(art25.captions[n-1]||day.title)
 b.onclick=()=>{index=first+j;makeBook()};q('#art-grid').append(b)
 })
 book.querySelectorAll('.folio button').forEach((b,i)=>b.onclick=()=>{index=(index+days.length+(i?1:-1))%days.length;makeBook()})
 q('.folio small').textContent=d.wd+' · '+d.date
 q('.mix-detail h3').textContent=cleanTitle(d.title)
 d.acts.forEach((a,i)=>{
 const b=make('button',state.completed[a.id]?'done':'','<span></span><time></time>')
 b.firstChild.textContent=(a.opt?"Opcional · ":"")+pricedActivity(activityBody(a.t));b.lastChild.textContent=timelineLabel(d,a,i)
 b.onclick=()=>{state.completed[a.id]=!state.completed[a.id];save();renderHome();makeBook()}
 q('.mix-list').append(b)
 })
 q('.mix-save').textContent=saved.has(d.id)?'Remover da coleção':'Guardar selo ＋'
 q('.mix-save').onclick=()=>{saved.has(d.id)?saved.delete(d.id):saved.add(d.id);tripData.meta.albumDays=[...saved];persistTripData();makeBook()}
 q('.mix-link').onclick=()=>{state.activeDay=d.id;save();navigate('today')}
 q('.more27').onclick=()=>book.nextElementSibling?.scrollIntoView()
}
const nav=q('.bottom-nav')
nav.innerHTML='<button class="nav-btn active" data-view="home">Início</button><button class="nav-btn" data-view="today">Roteiro</button><button class="nav-btn" data-view="collections">Álbum</button><button class="nav-btn" id="mixMore">Mais</button>'
q('#mixMore').onclick=()=>setMobileMenu(true)
window.mixNav=v=>{q('#mixMore').classList.toggle('active',!['home','today','collections'].includes(v))}
const menus=q('.sidebar-nav')
for(const [v,label] of [['memories','Diário'],['expenses','Gastos']]){
 const b=make('button','sidebar-nav-btn','<span>↗</span>'+label);b.dataset.view=v;menus.append(b)
}
const install=make('button','sidebar-nav-btn','<span>↓</span> Instalar app')
q('.sidebar-nav-secondary').prepend(install)
const help=make('dialog','install-help','<form method="dialog"><button aria-label="Fechar">×</button></form><h2>Tripzilla no celular</h2><p><b>iPhone · Safari</b><br>Toque em Compartilhar → Adicionar à Tela de Início. Se aparecer “Abrir como App da Web”, ative e toque em Adicionar.</p><p><b>Android · Chrome</b><br>Abra o menu ⋮ → Adicionar à tela inicial → Instalar. Se aparecer “Instalar aplicativo”, toque nessa opção.</p><p>Abra o ícone e entre com sua conta. Use internet para sincronizar e carregar o mapa.</p>')
document.body.append(help)
install.onclick=()=>{setMobileMenu(false);if(deferredPrompt)q('#installBtn').click();else help.showModal()}
install.classList.add('mix-install');const quick=make('button','mix-install','↓ Instalar app')
quick.onclick=install.onclick;info.append(quick)
const styleTheme=()=>{q('meta[name="theme-color"]').content=document.documentElement.dataset.theme==='dark'?'#161615':'#faf8f3'}
new MutationObserver(styleTheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});styleTheme()
q('#addVaultItem').onclick=()=>{q('#vaultForm').scrollIntoView({block:'center'});q('#vaultForm input')?.focus({preventScroll:true})}
const mini=make('img','mix-mini')
q('.memory-compose').prepend(mini)
function syncMini(){const n=Number(q('.memory-compose select')?.value)||currentDay()?.id||1;mini.src=art25.image(n);mini.dataset.index=n}
q('.memory-compose').addEventListener('change',syncMini)
window.mixRefresh=()=>{mixClock();mixDraw();mixStats();syncMini();makeBook();syncRail()}
window.syncRail=()=>{if(currentDay())q('#todayView .screen-head h2').textContent=currentDay().date+' · '+currentDay().wd}
window.addEventListener('pageshow',()=>{if(document.documentElement.classList.contains('signed25'))mixRefresh()})
})()
