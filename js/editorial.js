(()=>{
const q=s=>document.querySelector(s), root=q('#homeView'), names=['vintage','Fotografo','Maquinista','Samurai','Colecionador'], art=i=>'assets/Godzuki-'+names[i]+'.png'
const el=document.createElement('section')
el.id='edition'
el.innerHTML=`<div><div class="ed-date"></div><h1></h1><div class="ed-flight"></div><div class="ed-clock"></div><button class="ed-open">Abrir roteiro <span>→</span></button></div><div class="ed-right"><div class="ed-stage"><button class="ed-print" aria-label="Abrir dia do roteiro"><img alt="Carimbo"></button><button class="ed-buddy" aria-label="Dica do Godzuki"><img alt="Godzuki"></button></div><div class="ed-controls"><button aria-label="Selo anterior">←</button><output></output><button aria-label="Próximo selo">→</button></div></div>`
root.prepend(el)
let i=5,last='',count=24
const find=s=>el.querySelector(s),pad=n=>String(n).padStart(2,'0')
function draw(){
 i=(i+count)%count
 find('.ed-print img').src='assets/day-stamps-approved/day-'+pad(i+1)+'.png'
 find('.ed-buddy img').src=art([2,1,0,4,3,0,1,2,3,1,0,4,2,3,1,0,4,2,1,3,2,0,1,4,2][i])
 find('output').textContent=pad(i+1)+' / '+count
}
find('.ed-controls button').onclick=()=>{i--;draw()}
find('.ed-controls button:last-child').onclick=()=>{i++;draw()}
find('.ed-print').onclick=()=>{if(DAYS[i]){state.activeDay=DAYS[i].id;save();renderHome()}navigate('today')}
find('.ed-open').onclick=()=>{
 if(!el.classList.contains('waiting'))return navigate('today')
 const login=q('#tripzillaCloudBtn')
 if(login)login.click()
 else find('.ed-flight').textContent='Login indisponível. Confira a conexão e recarregue.'
}
const dialog=document.createElement('dialog')
dialog.id='ed-tip'
dialog.innerHTML='<form method="dialog"><button aria-label="Fechar">×</button></form><h2>Godzuki</h2><p></p>'
document.body.append(dialog)
find('.ed-buddy').onclick=()=>{dialog.querySelector('p').textContent=DAYS[i]?.tip||tripData.meta.godzukiTip||'Escolha um carimbo para abrir o roteiro.';dialog.showModal()}
function clock(){
const m=tripData.meta, f=tripData.flights?.outbound, time=f?.times?.[0]?.match?.(/\d\d:\d\d/)?.[0]||f?.departure?.match?.(/\d\d:\d\d/)?.[0]
const ready=DAYS.length && !(PUBLIC_AUTH_MODE && m.countryCode==="—");const key=JSON.stringify([m.title,m.startDate,m.endDate,time,DAYS.length,m.countryCode])
if(last!==key){
q('#todayView .screen-head h2').textContent=ready?DAYS.length+' dias de roteiro':'Roteiro'
last=key;count=ready?Math.min(25,DAYS.length):24;el.classList.toggle("waiting",!ready);draw()
find('.ed-open').innerHTML=ready?'Abrir roteiro <span>→</span>':'Entrar <span>→</span>'
find('h1').textContent=m.title.replace(/\s+\d{4}$/,'')
const date=v=>new Date(v+'T12:00:00').toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric'})
find('.ed-date').textContent=ready?m.countryCode+'   /   '+date(m.startDate)+' — '+date(m.endDate):'TRIPZILLA'
find('.ed-flight').textContent=ready?(time?'Até a partida · '+time:'Até a viagem'):''
}
const t=Math.ceil((Date.parse(m.startDate+'T'+(time||'00:00')+':00-03:00')-Date.now())/1000)
let value=!ready?'':t>0?[Math.floor(t/86400),Math.floor(t/3600)%24,Math.floor(t/60)%60,t%60].map((x,j)=>'<div>'+pad(x)+'<small>'+['dias','horas','min','seg'][j]+'</small></div>').join('<i>:</i>'):''
if(find('.ed-clock').innerHTML!==value)find('.ed-clock').innerHTML=value
if(!value&&ready)find('.ed-flight').textContent=Date.now()>Date.parse(m.endDate+'T23:59:59-03:00')?'Viagem concluída':'Em viagem'
}
const nav=document.createElement('div')
nav.id='edition-links'
nav.innerHTML='<h2>Minha viagem</h2><div><button>Planejamento</button><button>Viagem</button></div>'
el.after(nav)
nav.querySelector('button').onclick=()=>navigate('pretrip')
nav.querySelector('button:last-child').onclick=()=>{navigate('trip');activateTripPanel('planning')}
const heading=q('#tripView .screen-head h2')
const label=()=>{heading.textContent=q('.trip-tab.active')?.textContent||'Viagem'}
new MutationObserver(label).observe(q('.trip-tabs'),{subtree:true,attributes:true,attributeFilter:['class']})
label()
const icons=['M3 10L12 3L21 10V21H15V14H9V21H3Z','M4 6H20V21H4ZM4 10H20M8 3V8M16 3V8','M2 14L22 3L15 22L11 15ZM11 15L22 3','M4 3H15L20 8V21H4ZM8 12H16M8 16H13','M4 4H20V20H4ZM8 12L11 15L17 9','M4 6H20V21H4ZM4 10H20M8 3V8M16 3V8M9 15H11','M20 8V5H5Q2 5 3 9V20H21V9H4M21 13H15V16H21','M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z','M2 6L9 3L15 6L22 3V18L15 21L9 18L2 21ZM9 3V18M15 6V21','M4 4V21H21M9 16V11M14 16V5M19 16V8','M3 6H8L10 3H14L16 6H21V20H3ZM12 9A4 4 0 1 0 12.01 17A4 4 0 1 0 12 9']
function icon(b,i){b.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[i]+'"/></svg>'}
document.querySelectorAll('.sidebar-nav:not(.sidebar-nav-secondary) .sidebar-nav-btn span').forEach((b,i)=>icon(b,i))
document.querySelectorAll('.bottom-nav .nav-btn span').forEach((b,i)=>icon(b,[0,5,10,6,8][i]))
clock();setInterval(clock,1000)
for(const [s,n] of Object.entries({'.pretrip-hero img':0,'.vault-hero img':4,'.summary-mascot':1,'.summary-quote-card img':0,'.pretrip-godzuki-card img':2,'.godzuki-nudge img':0,'.context-godzuki img':4,'.collection-tip img':4,'.memory-compose img':1,'.expense-quick img':0})){
document.querySelectorAll(s).forEach(im=>{im.src=art(n);im.alt='Godzuki'})
}
})()
