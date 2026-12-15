
const deepClone = value => JSON.parse(JSON.stringify(value));
const TRIP_DATA_KEY = 'tripzilla_trip_data_v100';
const LEGACY_TRIP_DATA_KEY = 'tripzilla_trip_data_v05';
const PUBLIC_AUTH_MODE = window.TRIPZILLA_RUNTIME_CONFIG?.publicAuthMode === true;

function ensureTripDataDefaults(data){
  const defaults=deepClone(window.TRIPZILLA_DEFAULT_DATA||{});
  const next=data&&typeof data==='object'?data:{};
  next.schemaVersion=4;
  next.appVersion='2.0.0-beta6';
  next.meta={...(defaults.meta||{}),...(next.meta||{})};
  ['title','countryCode','startDate','endDate','travelers','greeting','intro','badge','godzukiTip','nextAction','nextActionNote','routeSummary'].forEach(key=>{if(!String(next.meta?.[key]??'').trim()&&defaults.meta?.[key]!=null)next.meta[key]=defaults.meta[key];});
  const currentFlights=next.flights||{};
  next.flights={...(defaults.flights||{}),...currentFlights};
  if(defaults.flights?.outbound)next.flights.outbound={...defaults.flights.outbound,...(currentFlights.outbound||{})};
  if(defaults.flights?.return)next.flights.return={...defaults.flights.return,...(currentFlights.return||{})};
  const savedReservations=next.reservations||{};
  next.reservations={...(defaults.reservations||{}),...savedReservations};
  if(!Array.isArray(savedReservations.categories)||!savedReservations.categories.length)next.reservations.categories=deepClone(defaults.reservations?.categories||[]);
  if(!Array.isArray(savedReservations.priorities)||!savedReservations.priorities.length)next.reservations.priorities=deepClone(defaults.reservations?.priorities||[]);
  if(!Number(next.reservations.total))next.reservations.total=Number(defaults.reservations?.total)||0;
  next.days=Array.isArray(next.days)&&next.days.length?next.days:deepClone(defaults.days||[]);
  next.budget=Array.isArray(next.budget)&&next.budget.length?next.budget:deepClone(defaults.budget||[]);
  next.checklist=next.checklist&&Object.keys(next.checklist).length?next.checklist:deepClone(defaults.checklist||{});
  next.budgetSettings={...(defaults.budgetSettings||{}),...(next.budgetSettings||{})};
  next.map=next.map||{hotels:[],discoveries:[]};
  next.map.hotels=Array.isArray(next.map.hotels)?next.map.hotels:[];
  next.map.discoveries=Array.isArray(next.map.discoveries)?next.map.discoveries:[];
  const allocated=next.budget.reduce((sum,item)=>sum+(Number(item.yen)||0),0);
  next.budgetSettings.exchangeRate=Math.max(1,Number(next.budgetSettings.exchangeRate)||31.5);
  next.budgetSettings.targetBrl=Math.max(0,Number(next.budgetSettings.targetBrl)||Math.round(allocated/next.budgetSettings.exchangeRate)||40000);
  return next;
}

let tripData;
try {
  const saved = PUBLIC_AUTH_MODE ? null : (window.localStorage.getItem(TRIP_DATA_KEY) || window.localStorage.getItem('tripzilla_trip_data_v080') || window.localStorage.getItem(LEGACY_TRIP_DATA_KEY));
  tripData = ensureTripDataDefaults(saved ? JSON.parse(saved) : deepClone(window.TRIPZILLA_DEFAULT_DATA));
} catch {
  tripData = ensureTripDataDefaults(deepClone(window.TRIPZILLA_DEFAULT_DATA));
}
try{
  const repairKey='tripzilla_repair_1924';
  if(!PUBLIC_AUTH_MODE && !window.localStorage.getItem(repairKey)){
    window.localStorage.setItem(TRIP_DATA_KEY,JSON.stringify(tripData));
    window.localStorage.setItem(repairKey,new Date().toISOString());
  }
}catch{}
let DAYS = tripData.days;
let BUDGET = tripData.budget;
let CHECKLIST = tripData.checklist;

function syncDataReferences(){
  DAYS = tripData.days || [];
  BUDGET = tripData.budget || [];
  CHECKLIST = tripData.checklist || {};
  if(!DAYS.some(d=>d.id===state?.activeDay) && DAYS.length) state.activeDay=DAYS[0].id;
}
function persistTripData(){
  window.localStorage.setItem(TRIP_DATA_KEY,JSON.stringify(tripData));
  syncDataReferences();
  scheduleAutoBackup('roteiro');
}
function text(id,value){const el=document.getElementById(id);if(el)el.textContent=value??''}
function dateLabel(iso){if(!iso)return'';const [y,m,d]=iso.split('-');return `${d}/${m}/${y}`}
function rangeLabel(){
  const s=new Date(`${tripData.meta.startDate}T12:00:00`),e=new Date(`${tripData.meta.endDate}T12:00:00`);
  const fmt=new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',year:'numeric'});
  const days=Math.max(1,Math.round((e-s)/86400000)+1);
  return `${fmt.format(s).replace('.','')} – ${fmt.format(e).replace('.','')} (${days} dias)`;
}

const storage = (() => {
  try {
    const test = '__tripzilla_test__';
    window.localStorage.setItem(test, '1');
    window.localStorage.removeItem(test);
    return window.localStorage;
  } catch {
    const memory = new Map();
    return {getItem:key=>memory.has(key)?memory.get(key):null,setItem:(key,value)=>memory.set(key,String(value)),removeItem:key=>memory.delete(key)};
  }
})();

const SETTINGS_STORAGE_KEY = 'tripzilla-ui-settings';
const AUTO_BACKUP_KEY = 'tripzilla-auto-backups-v194';
const MAX_AUTO_BACKUPS = 5;
const APP_VERSION = '2.0.0-beta6';
const DEFAULT_UI_SETTINGS = {language:'pt-BR',currency:'JPY',theme:'light',mascotMode:'auto',notifications:true,motion:true};
let uiSettings = (() => {
  try {
    return {...DEFAULT_UI_SETTINGS, ...JSON.parse(storage.getItem(SETTINGS_STORAGE_KEY) || '{}')};
  } catch {
    return {...DEFAULT_UI_SETTINGS};
  }
})();

const state = {
  completed: PUBLIC_AUTH_MODE ? {} : JSON.parse(storage.getItem('tripzilla_completed') || storage.getItem('jp27_completed') || '{}'),
  checklist: PUBLIC_AUTH_MODE ? {} : JSON.parse(storage.getItem('tripzilla_checklist') || storage.getItem('jp27_checklist') || '{}'),
  expenses: PUBLIC_AUTH_MODE ? [] : JSON.parse(storage.getItem('tripzilla_expenses') || storage.getItem('jp27_expenses') || '[]'),
  rate: PUBLIC_AUTH_MODE ? Number(tripData.budgetSettings.exchangeRate || 31.5) : Number(storage.getItem('tripzilla_rate') || storage.getItem('jp27_rate') || tripData.budgetSettings.exchangeRate || 31.5),
  collections: PUBLIC_AUTH_MODE ? {stamps:0,goshuin:0,manholes:0,stations:0,castles:0,onsen:0} : JSON.parse(storage.getItem('tripzilla_collections') || '{"stamps":0,"goshuin":0,"manholes":0,"stations":0,"castles":0,"onsen":0}'),
  activeDay: PUBLIC_AUTH_MODE ? 1 : Number(storage.getItem('tripzilla_active_day_v100') || storage.getItem('tripzilla_active_day_v091') || 1),
  filter: 'all',
  search: ''
};





const FUJI_CACHE_KEY='tripzilla_fuji_cache_v1';
function fujiLevel(score){return score>=8?'excellent':score>=5?'good':score>=3?'limited':'poor'}
function fujiLabel(score){return score>=8?'Excelente':score>=5?'Parcialmente visível':score>=3?'Visibilidade limitada':'Pouco provável'}
function renderFuji(data){
  if(!data)return;
  const days=Array.isArray(data.forecast)?data.forecast:[];
  const today=days[0]||{};
  const values=[today.north?.am,today.north?.pm,today.south?.am,today.south?.pm].filter(Number.isFinite);
  const best=values.length?Math.max(...values):Number(data.bestScore)||0;
  const bestSlot=[['Norte pela manhã',today.north?.am],['Norte à tarde',today.north?.pm],['Sul pela manhã',today.south?.am],['Sul à tarde',today.south?.pm]].sort((a,b)=>(b[1]||0)-(a[1]||0))[0];
  const score=document.querySelector('.fuji-score');
  if(score){score.className=`fuji-score ${fujiLevel(best)}`;score.innerHTML=`<strong>${best||'—'}</strong><span>/10</span>`;}
  text('fujiBestWindow',bestSlot&&bestSlot[1]!=null?bestSlot[0]:'Consulte as câmeras ao vivo');
  text('fujiRecommendation',best?`${fujiLabel(best)}. ${best>=8?'Priorize o início da manhã e confirme pela webcam antes de sair.':best>=5?'Há chance de nuvens; mantenha o roteiro flexível.':'Considere outro dia e acompanhe as atualizações.'}`:(data.offlineMessage||'Índice indisponível no momento.'));
  text('fujiNorthAm',today.north?.am??'—');text('fujiNorthPm',today.north?.pm??'—');text('fujiSouthAm',today.south?.am??'—');text('fujiSouthPm',today.south?.pm??'—');
  text('fujiTemp',data.weather?.temperature!=null?`${Math.round(data.weather.temperature)}°C`:'—');
  text('fujiCloud',data.weather?.cloudCover!=null?`${Math.round(data.weather.cloudCover)}%`:'—');
  text('fujiWind',data.weather?.windSpeed!=null?`${Math.round(data.weather.windSpeed)} km/h`:'—');
  text('fujiRain',data.weather?.precipitationProbability!=null?`${Math.round(data.weather.precipitationProbability)}%`:'—');
  const updated=data.updatedAt?new Date(data.updatedAt):new Date();
  text('fujiUpdated',data.offlineMessage?'Previsão online indisponível':`Atualizado ${updated.toLocaleString('pt-BR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}`);
  text('fujiSource',`Fonte: ${data.sourceLabel||'Open-Meteo + índices públicos'}${data.stale?' · dados em cache':''}.`);
  const forecast=document.getElementById('fujiForecast');
  if(forecast)forecast.innerHTML=days.slice(0,5).map((day,i)=>{const vals=[day.north?.am,day.north?.pm,day.south?.am,day.south?.pm].filter(Number.isFinite);const v=vals.length?Math.max(...vals):0;const label=i===0?'Hoje':new Date(`${day.date}T12:00:00`).toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit'});return `<div class="fuji-day"><small>${escapeHtml(label.replace('.',''))}</small><b class="${fujiLevel(v)}">${v||'—'}</b><span>${v?fujiLabel(v).split(' ')[0]:'Sem dados'}</span></div>`}).join('');
}
function fujiAverage(values){const clean=values.filter(Number.isFinite);return clean.length?clean.reduce((a,b)=>a+b,0)/clean.length:0;}
function fujiPublicScore(cloud=100,rain=0,wind=0,visibility=0){const raw=10-(cloud/13)-(rain/24)-Math.max(0,wind-12)/18+Math.min(1.2,visibility/30000);return Math.max(0,Math.min(10,Math.round(raw)));}
async function fetchJsonTimeout(url,options={},timeout=9000){const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),timeout);try{const r=await fetch(url,{...options,signal:ctrl.signal});if(!r.ok)throw new Error(`HTTP ${r.status}`);return await r.json();}finally{clearTimeout(timer)}}
async function fetchFujiPublicForecast(){
  const apiBase=String(window.TRIPZILLA_RUNTIME_CONFIG?.fujiApiBase||'').replace(/\/$/,'');
  if(apiBase){try{return await fetchJsonTimeout(`${apiBase}${apiBase.includes('?')?'&':'?'}refresh=0`,{headers:{accept:'application/json'}},8000)}catch{}}
  if(!location.hostname.endsWith('github.io')){try{const d=await fetchJsonTimeout('/api/fuji',{headers:{accept:'application/json'}},2500);if(d?.forecast)return d;}catch{}}
  const url='https://api.open-meteo.com/v1/forecast?latitude=35.5171&longitude=138.7518&hourly=temperature_2m,cloud_cover,precipitation_probability,wind_speed_10m,visibility&forecast_days=5&timezone=Asia%2FTokyo';
  const raw=await fetchJsonTimeout(url,{headers:{accept:'application/json'}},9000),h=raw.hourly||{},groups={};
  (h.time||[]).forEach((time,index)=>{const [date,hourText]=time.split('T'),hour=Number(hourText?.slice(0,2));groups[date]=groups[date]||{am:[],pm:[],all:[]};const sample={cloud:Number(h.cloud_cover?.[index]),rain:Number(h.precipitation_probability?.[index]),wind:Number(h.wind_speed_10m?.[index]),visibility:Number(h.visibility?.[index]),temp:Number(h.temperature_2m?.[index])};groups[date].all.push(sample);if(hour>=6&&hour<=10)groups[date].am.push(sample);if(hour>=12&&hour<=16)groups[date].pm.push(sample);});
  const slotScore=samples=>fujiPublicScore(fujiAverage(samples.map(x=>x.cloud)),fujiAverage(samples.map(x=>x.rain)),fujiAverage(samples.map(x=>x.wind)),fujiAverage(samples.map(x=>x.visibility)));
  const forecast=Object.entries(groups).slice(0,5).map(([date,group])=>{const am=slotScore(group.am),pm=slotScore(group.pm);return{date,north:{am,pm},south:{am:Math.max(0,am-1),pm:Math.max(0,pm-1)}};});
  const first=Object.values(groups)[0]?.all||[],allScores=forecast.flatMap(day=>[day.north.am,day.north.pm,day.south.am,day.south.pm]);
  return{updatedAt:new Date().toISOString(),sourceLabel:'Open-Meteo',bestScore:Math.max(0,...allScores),forecast,weather:{temperature:fujiAverage(first.map(x=>x.temp)),cloudCover:fujiAverage(first.map(x=>x.cloud)),windSpeed:fujiAverage(first.map(x=>x.wind)),precipitationProbability:fujiAverage(first.map(x=>x.rain))}};
}
async function loadFuji(force=false){
  const button=document.getElementById('fujiRefresh');if(button)button.classList.add('loading');
  const cached=(()=>{try{return JSON.parse(storage.getItem(FUJI_CACHE_KEY)||'null')}catch{return null}})();
  if(cached)renderFuji({...cached,stale:Date.now()-new Date(cached.updatedAt).getTime()>30*60*1000});
  try{
    if(!force&&cached&&Date.now()-new Date(cached.updatedAt).getTime()<30*60*1000)return;
    const data=await fetchFujiPublicForecast();storage.setItem(FUJI_CACHE_KEY,JSON.stringify(data));renderFuji(data);
  }catch(error){
    if(cached)renderFuji({...cached,stale:true});
    else renderFuji({updatedAt:new Date().toISOString(),sourceLabel:'Open-Meteo',forecast:[],weather:{},offlineMessage:'Não consegui atualizar agora. Toque em ↻ para tentar novamente.'});
  }finally{if(button)button.classList.remove('loading');}
}

const MODALS = {
  bathroom:['Banheiro mais próximo','Nesta versão de teste, o botão demonstra a experiência de emergência. No app conectado ao mapa, ele mostrará distância, acessibilidade, horário e rota até o banheiro mais próximo.'],
  explorer:['Modo Explorador ativado','Godzuki vai interromper somente quando existir uma descoberta realmente relevante: carimbo, bueiro artístico, banheiro, loja especial ou oportunidade de fotografia.'],
  photo:['Dica de fotografia','Chegue cedo, observe a direção da luz e procure camadas no enquadramento. As dicas específicas de lente, posição e horário serão ligadas a cada atração.'],
  wishlist:['Wishlist inteligente','Nintendo, Pokémon, Sony, DJI, Insta360, roupas e souvenirs poderão ser cruzados com a rota do dia para avisar quando uma loja estiver perto.'],
  settings:['Configurações','As preferências de idioma, notificações, moeda e modo do Godzuki serão organizadas nesta área.'],
  rain:['Plano para chuva','O protótipo poderá sugerir museus, cafés, shoppings e atividades cobertas sem perder o ritmo do roteiro.'],
  route:['Como chegar','A integração definitiva abrirá a rota no Google Maps ou Apple Maps e mostrará linha, plataforma, saída e tempo estimado.'],
  stamp:['Carimbo disponível','Godzuki marcou um ponto de carimbo perto da atração. Toque em Coleções para registrar a descoberta.'],
  manhole:['Bueiro artístico','Há um ponto artístico simulado perto da rota. Na versão conectada ao mapa, você receberá uma vibração discreta ao se aproximar.'],
  alerts:['Central de alertas','🗻 Monte Fuji: acompanhe a melhor janela de visibilidade.\n\n✈️ Voos: detalhes privados são carregados após o login.\n\n☑️ Preparativos: consulte seu checklist sincronizado.']
};

const fmtYen=n=>new Intl.NumberFormat('ja-JP',{style:'currency',currency:'JPY',maximumFractionDigits:0}).format(n);
const fmtBrl=n=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0}).format(n/state.rate);
const save=()=>{
  storage.setItem('tripzilla_completed',JSON.stringify(state.completed));
  storage.setItem('tripzilla_checklist',JSON.stringify(state.checklist));
  storage.setItem('tripzilla_expenses',JSON.stringify(state.expenses));
  storage.setItem('tripzilla_rate',String(state.rate));
  storage.setItem('tripzilla_collections',JSON.stringify(state.collections));
  storage.setItem('tripzilla_active_day_v100',String(state.activeDay));
  markEditorSaved();
  scheduleAutoBackup('progresso');
};
const currentDay=()=>DAYS.find(d=>d.id===state.activeDay)||DAYS[0];
const cleanTitle=t=>t.replace(/[🐉🎮⚡🏯⛰️🏔️🏡❄️🚅🍫⛩️🎋✨🦌🗡️🍄🏰🎸🐱🎡🛍️✈️]/gu,'').trim();
const shortAct=t=>t.split('·')[0].split('—')[0].trim();
const actIcon=t=>/temple|shrine|senso|castl|santu|fushimi|kiyomizu|pagoda|jingu|todai|meiji|nijo/i.test(t)?'⛩':/market|street|shopping|loja|compras|nakamise/i.test(t)?'🛍':/photo|mirante|sky|vista|fuji|garden|jardim/i.test(t)?'📷':/train|line|bus|transfer|shinkansen|chegada|voo/i.test(t)?'🚆':/food|jantar|almoço|ramen|soba|mochi|wagyu|matcha/i.test(t)?'🍜':'✦';

function navigate(view){
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById(view+'View').classList.add('active');
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  window.scrollTo({top:0,behavior:'smooth'});
  if(view==='today') renderToday();
  if(view==='trip'){renderPlanning();renderBudget();renderChecklist();renderEditor();}
  if(view==='collections') renderCollections();
}

const mobileMenuBtn=document.getElementById('mobileMenuBtn')||document.querySelector('.mobile-brandbar button[aria-label="Menu"]');
const mobileSidebar=document.querySelector('.desktop-sidebar');
let mobileNavBackdrop=document.getElementById('mobileNavBackdrop');
let mobileNavClose=document.getElementById('mobileNavClose');

if(mobileSidebar&&mobileMenuBtn){
  if(!mobileNavBackdrop){
    mobileNavBackdrop=document.createElement('button');
    mobileNavBackdrop.id='mobileNavBackdrop';
    mobileNavBackdrop.className='mobile-nav-backdrop';
    mobileNavBackdrop.type='button';
    mobileNavBackdrop.hidden=true;
    mobileNavBackdrop.setAttribute('aria-label','Fechar menu');
    document.body.appendChild(mobileNavBackdrop);
  }
  if(!mobileNavClose){
    mobileNavClose=document.createElement('button');
    mobileNavClose.id='mobileNavClose';
    mobileNavClose.className='mobile-nav-close';
    mobileNavClose.type='button';
    mobileNavClose.setAttribute('aria-label','Fechar menu');
    mobileNavClose.textContent='×';
    mobileSidebar.prepend(mobileNavClose);
  }
}

function setMobileMenu(open){
  const shouldOpen=Boolean(open)&&window.innerWidth<1024;
  document.body.classList.toggle('mobile-nav-open',shouldOpen);
  mobileMenuBtn?.setAttribute('aria-expanded',shouldOpen?'true':'false');
  if(mobileNavBackdrop)mobileNavBackdrop.hidden=!shouldOpen;
  if(shouldOpen)setTimeout(()=>mobileNavClose?.focus({preventScroll:true}),30);
}

mobileMenuBtn?.addEventListener('click',e=>{
  e.preventDefault();
  e.stopPropagation();
  setMobileMenu(!document.body.classList.contains('mobile-nav-open'));
});
mobileNavBackdrop?.addEventListener('click',()=>setMobileMenu(false));
mobileNavClose?.addEventListener('click',()=>setMobileMenu(false));
document.addEventListener('keydown',e=>{if(e.key==='Escape')setMobileMenu(false)});
window.addEventListener('resize',()=>{if(window.innerWidth>=1024)setMobileMenu(false)});

document.addEventListener('click',e=>{
  const nav=e.target.closest('[data-view],[data-nav]');
  if(nav){
    navigate(nav.dataset.view||nav.dataset.nav);
    if(nav.dataset.tripTarget)activateTripPanel(nav.dataset.tripTarget);
    if(nav.dataset.editorFocus==='budget')setTimeout(()=>{const section=document.getElementById('budgetEditorSection');if(section){section.open=true;section.scrollIntoView({behavior:'smooth',block:'start'});}},80);
    if(window.innerWidth<1024)setMobileMenu(false);
  }
  const modal=e.target.closest('[data-modal]');
  if(modal){openModal(modal.dataset.modal);if(window.innerWidth<1024)setMobileMenu(false);}
});

function progressData(){const all=DAYS.flatMap(d=>d.acts);const done=all.filter(a=>state.completed[a.id]).length;return{all:all.length,done,pct:all.length?Math.round(done/all.length*100):0}}
function checklistData(){const ids=Object.entries(CHECKLIST).flatMap(([g,items])=>items.map((_,i)=>`${g}-${i}`));const done=ids.filter(id=>state.checklist[id]).length;return{all:ids.length,done,pct:ids.length?Math.round(done/ids.length*100):0}}
function renderPlanning(){
  const checklist=checklistData();
  const flights=Object.values(tripData.flights||{}).filter(f=>Array.isArray(f.route)&&f.route.length>=2).length;
  const targetBrl=Math.max(0,Number(tripData.budgetSettings?.targetBrl)||0);
  const allocated=BUDGET.reduce((sum,item)=>sum+(Number(item.yen)||0),0);
  const targetYen=targetBrl*state.rate;
  const budgetPct=targetYen?Math.min(100,Math.round(allocated/targetYen*100)):0;
  const itineraryPct=DAYS.length?100:0;
  const flightPct=Math.min(100,Math.round(flights/2*100));
  const readiness=Math.round((checklist.pct+flightPct+itineraryPct+budgetPct)/4);
  text('planningScore',`${readiness}%`);const readinessEl=document.querySelector('.readiness-score');if(readinessEl)readinessEl.style.setProperty('--completed',readiness+'%');if(readinessEl)readinessEl.style.background=`conic-gradient(var(--red) 0 ${readiness}%, #f1e8e2 ${readiness}% 100%)`;
  text('planningChecklist',`${checklist.done}/${checklist.all}`);
  text('planningChecklistStatus',checklist.pct===100?'concluído':`${checklist.pct}% concluído`);
  text('planningFlights',`${flights}/2`);
  text('planningDays',`${DAYS.length} dias`);
  text('planningBudget',new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0}).format(targetBrl));
  text('planningBudgetStatus',budgetPct===100?'100% distribuído':`${budgetPct}% distribuído`);
  const priorities=[
    {icon:'🗓️',title:tripData.meta.nextAction||'Revisar checklist',detail:tripData.meta.nextActionNote||'Continue os preparativos.',target:'checklist'},
    ...(tripData.reservations?.priorities||[]).slice(0,3).map(x=>({icon:x.icon,title:x.name,detail:`${x.detail} · ${x.status}`,target:'reservations'}))
  ];
  const priorityList=document.getElementById('smartPriorityList');
  if(priorityList)priorityList.innerHTML=priorities.map(item=>`<button type="button" data-nav="trip" data-trip-target="${escapeHtml(item.target)}"><span>${escapeHtml(item.icon)}</span><div><b>${escapeHtml(item.title)}</b><small>${escapeHtml(item.detail)}</small></div><i>›</i></button>`).join('');
  const regionNames={tokyo:'Tóquio',mountains:'Fuji e Nagano',kansai:'Kansai',cats:'Tóquio felino',other:'Brasil'};
  const segments=[];
  DAYS.forEach(day=>{const name=regionNames[day.region]||regionNames.other;const last=segments[segments.length-1];if(last&&last.name===name)last.count++;else segments.push({name,count:1,region:day.region});});
  const route=document.getElementById('routeTimeline');
  if(route)route.innerHTML=segments.map((seg,i)=>`<div class="route-stop"><span>${i===0?'✈':i===segments.length-1?'●':'•'}</span><div><b>${escapeHtml(seg.name)}</b><small>${seg.count} ${seg.count===1?'dia':'dias'}</small></div></div>`).join('')+`<div class="route-stop"><span>✈</span><div><b>Retorno</b><small>${escapeHtml(tripData.meta.countryCode||'')}</small></div></div>`;
}
function updateCountdown(){const target=new Date(`${tripData.meta.startDate}T00:00:00-03:00`);const now=new Date();const diff=Math.max(0,Math.ceil((target-now)/86400000));const el=document.getElementById('daysLeft');if(el)el.textContent=diff}
function activateTripPanel(name){const tab=document.querySelector(`.trip-tab[data-trip-panel="${name}"]`);if(!tab)return;document.querySelectorAll('.trip-tab').forEach(x=>x.classList.remove('active'));document.querySelectorAll('.trip-panel').forEach(x=>x.classList.remove('active'));tab.classList.add('active');document.getElementById(name+'Panel')?.classList.add('active')}

function minutesToClock(base,offset){
  const [h,m]=String(base||'00:00').match(/\d{2}:\d{2}/)?.[0].split(':').map(Number)||[0,0];
  let total=h*60+m+offset; total=((total%1440)+1440)%1440;
  return `${String(Math.floor(total/60)).padStart(2,'0')}:${String(total%60).padStart(2,'0')}`;
}
function homeTimelineTimes(day){
  if(Number(day?.id)===1){
    const dep=tripData.flights?.outbound?.times?.[0]||'09:00';
    return [minutesToClock(dep,-240),minutesToClock(dep,-180),minutesToClock(dep,-120),dep];
  }
  return (day?.acts||[]).map((_,i)=>['08:30','10:10','11:20','14:00'][i]||'—');
}
function homeRegionName(day){return day?.region==='kansai'?'Kansai':day?.region==='mountains'?'Fuji e Nagano':day?.region==='other'?'Brasil':'Tóquio'}
function renderHome(){
  const d=currentDay();
  document.getElementById('heroDayNumber').textContent=d.id;
  document.getElementById('heroCity').textContent=homeRegionName(d);
  const tip=document.getElementById('godzukiTip');if(tip)tip.textContent=tripData.meta.godzukiTip;
  document.getElementById('nudgeText').textContent=d.acts.some(a=>/carimbo|stamp|goshuin/i.test(a.t))?'Não esquece do carimbo!':'Tem uma descoberta no caminho!';
  const acts=d.acts.slice(0,d.id===1?4:3),times=homeTimelineTimes(d);
  document.getElementById('homeTimeline').innerHTML=acts.map((a,i)=>`<div class="timeline-item"><span class="timeline-time">${times[i]||'—'}</span><span class="timeline-icon">${actIcon(a.t)}</span><div class="timeline-copy"><b>${shortAct(a.t)}</b><small>${a.t.length>72?a.t.slice(0,72)+'…':a.t}</small></div><span class="timeline-meta">${d.id===1?(i===3?'✈️ voo':'horário sugerido'):(i===0?'🎧 12 min':i===1?'👟 8 min':'📷 6 min')}</span></div>`).join('');
  const p=progressData();
  document.getElementById('discoveryCount').textContent=`${Math.min(5,Math.max(0,Math.round(p.pct/20)))}/5`;
  document.getElementById('stampCount').textContent=`${state.collections.stamps}/120`;
  document.getElementById('tripPct').textContent=p.pct+'%';
  document.getElementById('tripProgressBar').style.width=p.pct+'%';
  const c=checklistData();
  document.getElementById('homeDone').textContent=c.done;document.getElementById('homeTotal').textContent=c.all;
  document.getElementById('homeProgressBar').style.width=c.pct+'%'; const hp=document.getElementById('homePercent'); if(hp) hp.textContent=c.pct+'%';
  updateCountdown();
}


function dayImage(d){
  return `assets/day-stamps-approved/day-${String(Math.min(25,Math.max(1,d.id))).padStart(2,'0')}.png?v=1.9.25`;
}
function applyTheme(theme){
  document.documentElement.dataset.theme=theme;
  localStorage.setItem('tripzilla-theme',theme);
  document.querySelectorAll('.theme-toggle').forEach(b=>b.textContent=theme==='dark'?'☀ Tema claro':'☾ Tema escuro');
  const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=theme==='dark'?'#141514':'#f6f3ef';
  window.syncTripMapTheme?.();
}
applyTheme(localStorage.getItem('tripzilla-theme')||'light');
document.querySelectorAll('.theme-toggle').forEach(b=>b.addEventListener('click',()=>{uiSettings.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';persistUiSettings();applyUiSettings();syncSettingsForm()}));

function renderDayPicker(){
  const picker=document.getElementById('dayPicker');
  picker.innerHTML=DAYS.map(d=>`<button type="button" class="day-pill ${d.id===state.activeDay?'active':''}" data-pick-day="${d.id}"><span><strong>${d.id}</strong><small>${d.region==='tokyo'?'Tóquio':d.region==='kansai'?'Kansai':d.region==='other'?'Brasil':'Fuji e Nagano'}</small></span></button>`).join('');
  picker.querySelectorAll('[data-pick-day]').forEach(b=>b.addEventListener('click',()=>{state.activeDay=Number(b.dataset.pickDay);save();renderToday();renderHome();}));
  const active=picker.querySelector('.active');if(active)active.scrollIntoView({inline:'center',block:'nearest'});
}

function selectedDayHtml(d){
  return `<article class="selected-card">
    <img class="selected-stamp-image" src="${dayImage(d)}" alt="Selo oficial do dia ${d.id}">
    <div class="selected-title-block"><span>Dia ${d.id}</span><div><h3>${escapeHtml(cleanTitle(d.title))}</h3><p>${escapeHtml(d.sub)}</p></div></div>
    ${d.feriado?`<div class="selected-tip">${d.feriado}</div>`:''}
    <div class="selected-meta">${d.hotel?`<div><small>HOSPEDAGEM</small><b>${d.hotel}</b></div>`:''}<div><small>TRANSPORTE</small><b>${d.transport}</b></div></div>
    <div class="selected-acts">${d.acts.map(a=>`<div class="selected-act"><input type="checkbox" id="sel-${a.id}" data-act="${a.id}" ${state.completed[a.id]?'checked':''}><label for="sel-${a.id}">${a.t}${a.opt?'<span class="optional">OPCIONAL</span>':''}</label><span>${actIcon(a.t)}</span></div>`).join('')}</div>
    <div class="selected-tip">🦖 <b>Dica do Godzuki:</b> ${d.tip}</div>
  </article>`;
}

function renderToday(){
  const d=currentDay();renderDayPicker();
  document.getElementById('selectedDate').textContent=`${d.date} · ${d.wd}`;
  document.getElementById('selectedTitle').textContent=cleanTitle(d.title);
  document.getElementById('selectedSub').textContent=d.sub;
  document.getElementById('selectedDayDetail').innerHTML=selectedDayHtml(d);
  bindActivityChecks(document.getElementById('selectedDayDetail'));
  renderDays();
}

function bindActivityChecks(scope){scope.querySelectorAll('[data-act]').forEach(cb=>cb.addEventListener('change',()=>{state.completed[cb.dataset.act]=cb.checked;save();renderHome();renderToday();}))}

function renderDays(){
  const list=document.getElementById('daysList');
  const q=state.search.trim().toLowerCase();
  const filtered=DAYS.filter(d=>{const region=state.filter==='all'||d.region===state.filter;const hay=[d.title,d.sub,d.hotel,d.transport,d.tip,...d.acts.map(a=>a.t)].join(' ').toLowerCase();return region&&(!q||hay.includes(q))});
  list.innerHTML=filtered.map(d=>{const done=d.acts.filter(a=>state.completed[a.id]).length;return `<article class="day-card visual-day-card" data-day="${d.id}"><button class="day-stamp-button" type="button" aria-label="Abrir detalhes do dia ${d.id}"><img class="day-stamp-image" src="${dayImage(d)}" alt="Selo oficial do dia ${d.id}"></button><div class="day-header" role="button" tabindex="0"><div class="day-num"><span><strong>${d.id}</strong><small>${d.wd}</small></span></div><div class="day-title"><h3>${escapeHtml(cleanTitle(d.title))}</h3><p>${escapeHtml(d.sub)}</p><div class="day-meta"><span class="pill">${fmtYen(d.cost)}</span><span class="pill">${done}/${d.acts.length} concluídas</span>${d.feriado?'<span class="pill">Feriado</span>':''}</div></div><div class="chevron">⌄</div></div><div class="day-body">${d.feriado?`<div class="tip">${d.feriado}</div>`:''}<div class="info-row">${d.hotel?`<div class="info-box"><small>HOSPEDAGEM</small><p>${d.hotel}</p></div>`:''}<div class="info-box"><small>TRANSPORTE</small><p>${d.transport}</p></div></div><div class="activities">${d.acts.map(a=>`<div class="activity ${state.completed[a.id]?'done':''}"><input type="checkbox" id="act-${a.id}" data-act="${a.id}" ${state.completed[a.id]?'checked':''}><label for="act-${a.id}">${a.t}${a.opt?'<span class="optional">OPCIONAL</span>':''}</label></div>`).join('')}</div><div class="tip">🦖 ${d.tip}</div></div></article>`}).join('')||'<article class="day-card"><div class="day-header">Nenhum resultado.</div></article>';
  list.querySelectorAll('.day-header,.day-stamp-button').forEach(h=>h.addEventListener('click',()=>h.closest('.day-card').classList.toggle('open')));
  bindActivityChecks(list);
}

function renderCollections(){
  const total=Object.values(state.collections).reduce((a,b)=>a+b,0);
  document.getElementById('collectionProgress').textContent=total+' itens';
  Object.entries(state.collections).forEach(([k,v])=>{const el=document.getElementById(k+'Collected');if(el)el.textContent=v});
  document.getElementById('stampCount').textContent=`${state.collections.stamps}/120`;
  const grid=document.getElementById('journeyStampShowcaseGrid');
  if(grid)grid.innerHTML=DAYS.map(d=>`<img src="${dayImage(d)}" alt="Selo do dia ${d.id}: ${escapeHtml(cleanTitle(d.title||''))}" loading="lazy">`).join('');
}

document.querySelectorAll('[data-collection]').forEach(b=>b.addEventListener('click',()=>{const k=b.dataset.collection;state.collections[k]=(state.collections[k]||0)+1;save();renderCollections();renderHome();b.animate([{transform:'scale(1)'},{transform:'scale(.96)'},{transform:'scale(1)'}],{duration:260});}));

function refreshExpenseCategoryOptions(){
  const select=document.getElementById('expenseCategory');
  if(!select)return;
  const current=select.value;
  select.innerHTML=BUDGET.map(b=>`<option>${escapeHtml(b.name)}</option>`).join('');
  if([...select.options].some(o=>o.value===current))select.value=current;
}
function renderBudget(){
  const settings=tripData.budgetSettings||{};
  const targetBrl=Math.max(0,Number(settings.targetBrl)||0);
  state.rate=Math.max(1,Number(settings.exchangeRate)||Number(state.rate)||31.5);
  const planned=Math.round(targetBrl*state.rate);
  const allocated=BUDGET.reduce((s,b)=>s+(Number(b.yen)||0),0);
  const spent=state.expenses.reduce((s,e)=>s+(Number(e.yen)||0),0);
  text('plannedTotal',fmtYen(planned));text('plannedBrl',new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0}).format(targetBrl));
  text('allocatedTotal',fmtYen(allocated));text('allocatedBrl',fmtBrl(allocated));
  text('spentTotal',fmtYen(spent));text('spentBrl',fmtBrl(spent));
  text('remainingTotal',fmtYen(planned-spent));text('remainingBrl',fmtBrl(planned-spent));
  const rateInput=document.getElementById('exchangeRate');if(rateInput)rateInput.value=state.rate;
  const difference=planned-allocated;
  const status=document.getElementById('allocationStatus');
  if(status){status.className=`allocation-status ${difference===0?'balanced':difference<0?'over':'under'}`;status.innerHTML=difference===0?'<b>✓ Orçamento totalmente distribuído</b><span>A soma das categorias corresponde ao valor total planejado.</span>':difference>0?`<b>${fmtYen(difference)} ainda não distribuídos</b><span>Edite as categorias no Modo Planejamento quando decidir como usar esse valor.</span>`:`<b>${fmtYen(Math.abs(difference))} acima do orçamento total</b><span>Reduza alguma categoria ou aumente o valor total planejado.</span>`;}
  const bars=document.getElementById('budgetBars');
  if(bars)bars.innerHTML=BUDGET.map(b=>{const limit=Math.max(0,Number(b.yen)||0);const cat=state.expenses.filter(e=>e.category===b.name).reduce((s,e)=>s+(Number(e.yen)||0),0);const pct=limit?Math.min(100,Math.round(cat/limit*100)):0;return `<div class="budget-item"><div class="budget-item-head"><div><strong>${escapeHtml(b.icon||'¥')} ${escapeHtml(b.name)}</strong><br><small>${escapeHtml(b.note||'')}</small></div><div><strong>${fmtYen(cat)} / ${fmtYen(limit)}</strong><br><small>${pct}% usado</small></div></div><div class="bar"><i style="width:${pct}%;background:${escapeHtml(b.color||'#dc2d22')}"></i></div></div>`}).join('');
  const list=document.getElementById('expensesList');
  if(list)list.innerHTML=state.expenses.length?state.expenses.slice().reverse().map(e=>`<div class="expense-row"><div><p><strong>${escapeHtml(e.desc)}</strong></p><small>${escapeHtml(e.category)} · ${new Date(e.date).toLocaleDateString('pt-BR')}</small></div><strong>${fmtYen(e.yen)}</strong><button class="delete-btn" data-expense="${escapeHtml(e.id)}" aria-label="Excluir">×</button></div>`).join(''):'<div class="expense-row"><span>Nenhum gasto registrado ainda.</span></div>';
  document.querySelectorAll('[data-expense]').forEach(b=>b.addEventListener('click',()=>{state.expenses=state.expenses.filter(e=>e.id!==b.dataset.expense);save();renderBudget();renderPlanning()}));
  refreshExpenseCategoryOptions();
}
function renderChecklist(){document.getElementById('checklistGroups').innerHTML=Object.entries(CHECKLIST).map(([g,items])=>`<article class="check-group"><h3>${g}</h3>${items.map((item,i)=>{const id=`${g}-${i}`;return `<label class="check-row"><input type="checkbox" data-check="${id}" ${state.checklist[id]?'checked':''}><span>${item}</span></label>`}).join('')}</article>`).join('');document.querySelectorAll('[data-check]').forEach(c=>c.addEventListener('change',()=>{state.checklist[c.dataset.check]=c.checked;save();renderHome();renderPlanning()}))}

const catSelect=document.getElementById('expenseCategory');refreshExpenseCategoryOptions();
document.getElementById('expenseForm').addEventListener('submit',e=>{e.preventDefault();const desc=document.getElementById('expenseDesc').value.trim(),yen=Number(document.getElementById('expenseYen').value);if(!desc||!Number.isFinite(yen)||yen<=0){showToast('Gasto incompleto','Informe uma descrição e um valor maior que zero.','warning');return;}state.expenses.push({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),desc,category:catSelect.value,yen,date:new Date().toISOString()});save();e.target.reset();renderBudget();renderPlanning();showToast('Gasto adicionado',`${desc} foi registrado no orçamento.`,'success');});
document.getElementById('exchangeRate').addEventListener('change',e=>{state.rate=Math.max(1,Number(e.target.value)||31.5);tripData.budgetSettings.exchangeRate=state.rate;persistTripData();save();renderBudget();renderPlanning();renderEditorBudgetSummary()});
document.getElementById('searchInput').addEventListener('input',e=>{state.search=e.target.value;renderDays()});
document.getElementById('todaySearchButton').addEventListener('click',()=>document.getElementById('searchInput').classList.toggle('hidden'));
document.querySelectorAll('.filter').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.filter').forEach(x=>x.classList.remove('active'));b.classList.add('active');state.filter=b.dataset.filter;renderDays()}));
document.getElementById('collapseAll').addEventListener('click',()=>document.querySelectorAll('.day-card').forEach(c=>c.classList.remove('open')));
document.querySelectorAll('.layer').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.layer').forEach(x=>x.classList.remove('active'));b.classList.add('active')}));
document.querySelectorAll('.trip-tab').forEach(b=>b.addEventListener('click',()=>activateTripPanel(b.dataset.tripPanel)));

document.getElementById('exportBtn').addEventListener('click',()=>{exportFullBackup();showToast('Backup exportado','O arquivo completo foi baixado para o dispositivo.','success');});
document.getElementById('importInput').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{const data=JSON.parse(await file.text());createAutoBackup('antes da restauração',true);restoreBackupPayload(data);showToast('Backup restaurado','Os dados do arquivo foram aplicados com sucesso.','success');}catch(err){showToast('Não foi possível restaurar',err.message||'Confira se o arquivo é um backup da Tripzilla.','error');}finally{e.target.value='';}})

function applyUiSettings(){
  const root=document.documentElement;
  root.dataset.theme=uiSettings.theme==='system'?(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):uiSettings.theme;
  applyTheme(root.dataset.theme);
}

function watchSystemThemeChange(){
  if(!window.matchMedia)return;
  const mq=window.matchMedia('(prefers-color-scheme: dark)');
  const onChange=()=>{if(uiSettings.theme==='system')applyUiSettings();};
  if(mq.addEventListener)mq.addEventListener('change',onChange);
  else if(mq.addListener)mq.addListener(onChange);
}
function persistUiSettings(){storage.setItem(SETTINGS_STORAGE_KEY,JSON.stringify(uiSettings));const note=document.getElementById('settingsSaveState');if(note){note.textContent='Preferências salvas neste navegador.';note.classList.add('saved');setTimeout(()=>note.classList.remove('saved'),1200);}}
function syncSettingsForm(){
  const map={settingsLanguage:'language',settingsCurrency:'currency',settingsTheme:'theme',settingsMascotMode:'mascotMode'};
  Object.entries(map).forEach(([id,key])=>{const el=document.getElementById(id);if(el)el.value=uiSettings[key];});
  const notif=document.getElementById('settingsNotifications');if(notif)notif.checked=!!uiSettings.notifications;
  const motion=document.getElementById('settingsMotion');if(motion)motion.checked=!!uiSettings.motion;
}
function toggleSettingsPanel(show){const panel=document.getElementById('settingsPanel');const text=document.getElementById('modalText');const action=document.getElementById('modalAction');if(panel)panel.classList.toggle('hidden',!show);if(text)text.classList.toggle('hidden',show);if(action)action.textContent=show?'Salvar e fechar':'Entendi';}
function openSettingsModal(){document.getElementById('modalTitle').textContent='Configurações';document.getElementById('modalText').textContent='Personalize idioma, moeda, tema e comportamento do Godzuki.';toggleSettingsPanel(true);syncSettingsForm();const m=document.getElementById('modal');m.classList.add('open');m.setAttribute('aria-hidden','false')}
function openModal(key){if(key==='settings')return openSettingsModal();const [title,text]=MODALS[key]||['Godzuki',key];openModalText(title,text)}
function openModalText(title,text){document.getElementById('modalTitle').textContent=title;document.getElementById('modalText').textContent=text;toggleSettingsPanel(false);const m=document.getElementById('modal');m.classList.add('open');m.setAttribute('aria-hidden','false')}
function closeModal(){const m=document.getElementById('modal');m.classList.remove('open');m.setAttribute('aria-hidden','true')}
document.getElementById('modalClose').addEventListener('click',closeModal);document.getElementById('modalAction').addEventListener('click',()=>{if(!document.getElementById('settingsPanel')?.classList.contains('hidden')){persistUiSettings();applyUiSettings();}closeModal()});document.getElementById('modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});
[['settingsLanguage','language'],['settingsCurrency','currency'],['settingsTheme','theme'],['settingsMascotMode','mascotMode']].forEach(([id,key])=>document.getElementById(id)?.addEventListener('change',e=>{uiSettings[key]=e.target.value;persistUiSettings();applyUiSettings();}));
document.getElementById('settingsNotifications')?.addEventListener('change',e=>{uiSettings.notifications=e.target.checked;persistUiSettings();});
document.getElementById('settingsMotion')?.addEventListener('change',e=>{uiSettings.motion=e.target.checked;persistUiSettings();});
applyUiSettings();
watchSystemThemeChange();

let deferredPrompt;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;document.getElementById('installBtn').classList.remove('hidden')});document.getElementById('installBtn').addEventListener('click',async()=>{if(!deferredPrompt)return;deferredPrompt.prompt();await deferredPrompt.userChoice;deferredPrompt=null;document.getElementById('installBtn').classList.add('hidden')});



function renderDataDrivenChrome(){
  const m=tripData.meta, f=tripData.flights, r=tripData.reservations;
  text('topGreeting',m.greeting||`Olá, ${m.travelers}! 👋`);
  text('topIntro',m.intro);
  text('topDateRange','▣  '+rangeLabel());
  text('tripBadge',m.badge);
  const title=document.getElementById('tripTitle');if(title)title.innerHTML=`${escapeHtml(m.title)} <small>${escapeHtml(m.countryCode)}</small>`;
  const range=document.getElementById('tripDateRange');if(range)range.innerHTML=`🗓️ ${escapeHtml(rangeLabel())}`;
  text('countdownTarget',`Até ${dateLabel(m.startDate)}`);
  text('nextActionTitle',m.nextAction);text('nextActionNote',m.nextActionNote);
  text('tripSummaryDates',rangeLabel().replace(/\s*\([^)]*\)$/,''));
  text('tripSummaryRoute',`${DAYS.length} dias de roteiro · ${m.routeSummary}`);
  document.querySelectorAll('[data-flight-key]').forEach(row=>renderFlightSummaryRow(row,f[row.dataset.flightKey]));
  document.querySelectorAll('[data-flight-card]').forEach(card=>renderFlightCard(card,f[card.dataset.flightCard]));
  const strip=document.querySelector('.reservations-strip h2 em');if(strip)strip.textContent=`${r.total} reservas`;
  const stats=document.querySelector('.reservation-stats');if(stats)stats.innerHTML=r.categories.map(x=>`<div><span>${escapeHtml(x.icon)}</span><p>${escapeHtml(x.label)}<b>${Number(x.count)||0}</b></p></div>`).join('');
  const priorities=document.querySelector('.priority-list');if(priorities)priorities.innerHTML=r.priorities.map(x=>{const statusClass=/planejad/i.test(x.status)?'planned':/confirm|conclu/i.test(x.status)?'confirmed':/sorteio/i.test(x.status)?'status-sorteio':'pending';return `<article><span>${escapeHtml(x.icon)}</span><div><b>${escapeHtml(x.name)}</b><small>${escapeHtml(x.detail)}</small></div><em class="${statusClass}">${escapeHtml(x.status)}</em></article>`}).join('');
  document.querySelectorAll('.traveler-profile b').forEach(el=>el.textContent=m.travelers);
  document.querySelectorAll('.traveler-profile small').forEach(el=>el.textContent=`${m.title} · v1.9.25`);
}
function escapeHtml(value){return String(value??'').replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]))}
function renderFlightSummaryRow(row,f){if(!row||!f)return;const label=row.querySelector('.flight-label small');if(label)label.textContent=`${f.label} · ${f.dateLabel}`;const route=row.querySelector('.flight-route-large');if(route)route.innerHTML=f.route.map((x,i)=>`${i?'<i>→</i>':''}<b>${escapeHtml(x)}</b>`).join('');const times=row.querySelector('.flight-times');if(times)times.innerHTML=f.times.map(x=>`<span>${escapeHtml(x)}</span>`).join('');const code=row.querySelector('.flight-code');if(code)code.innerHTML=`<b>${escapeHtml(f.code)}</b><small>${escapeHtml(f.airline)}</small>`}
function renderFlightCard(card,f){if(!card||!f)return;const h=card.querySelector('h3');if(h)h.textContent=f.title;const route=card.querySelector('.flight-route');if(route)route.innerHTML=f.route.map((x,i)=>`${i?'<i>→</i>':''}<b>${escapeHtml(x)}</b>`).join('');const dd=card.querySelectorAll('dd');const vals=[f.departure,f.arrival,f.airline,f.code,f.duration,f.reservation||'—'];dd.forEach((el,i)=>{if(vals[i]!=null)el.textContent=vals[i]})}

function renderBudgetEditor(){
  const settings=tripData.budgetSettings||{};
  const target=document.getElementById('editBudgetTargetBrl');
  const rate=document.getElementById('editBudgetExchangeRate');
  if(target&&document.activeElement!==target)target.value=Math.max(0,Number(settings.targetBrl)||0);
  if(rate&&document.activeElement!==rate)rate.value=Math.max(1,Number(settings.exchangeRate)||31.5);
  const list=document.getElementById('editorBudgetList');
  if(list)list.innerHTML=BUDGET.map((item,index)=>`<article class="budget-editor-row" data-budget-index="${index}"><label class="budget-icon-field">Ícone<input data-budget-field="icon" maxlength="4" value="${escapeHtml(item.icon||'¥')}"></label><label>Categoria<input data-budget-field="name" value="${escapeHtml(item.name||'Nova categoria')}"></label><label>Valor em ¥<input data-budget-field="yen" min="0" step="1000" type="number" value="${Number(item.yen)||0}"></label><label class="budget-color-field">Cor<input data-budget-field="color" type="color" value="${/^#[0-9a-f]{6}$/i.test(item.color||'')?item.color:'#dc2d22'}"></label><label class="budget-note-field">Observação<input data-budget-field="note" value="${escapeHtml(item.note||'')}"></label><button class="danger-outline-btn budget-remove-btn" data-remove-budget="${index}" type="button" aria-label="Excluir categoria">Excluir</button></article>`).join('');
  list?.querySelectorAll('input').forEach(input=>input.addEventListener('input',()=>{captureBudgetRows();markEditorDirty();renderEditorBudgetSummary()}));
  list?.querySelectorAll('[data-remove-budget]').forEach(button=>button.addEventListener('click',()=>{if(BUDGET.length<=1)return;captureBudgetRows();BUDGET.splice(Number(button.dataset.removeBudget),1);tripData.budget=BUDGET;renderBudgetEditor();markEditorDirty()}));
  renderEditorBudgetSummary();
}
function captureBudgetRows(){
  const rows=[...document.querySelectorAll('[data-budget-index]')];
  if(!rows.length)return;
  BUDGET=rows.map((row,index)=>{const get=field=>row.querySelector(`[data-budget-field="${field}"]`)?.value??'';return {name:get('name').trim()||`Categoria ${index+1}`,yen:Math.max(0,Number(get('yen'))||0),color:get('color')||'#dc2d22',icon:get('icon').trim()||'¥',note:get('note').trim()};});
  tripData.budget=BUDGET;
}
function captureBudgetSettings(){
  const target=Math.max(0,Number(document.getElementById('editBudgetTargetBrl')?.value)||0);
  const rate=Math.max(1,Number(document.getElementById('editBudgetExchangeRate')?.value)||31.5);
  tripData.budgetSettings={targetBrl:target,exchangeRate:rate};
  state.rate=rate;
  captureBudgetRows();
}
function renderEditorBudgetSummary(){
  const target=Math.max(0,Number(document.getElementById('editBudgetTargetBrl')?.value)||Number(tripData.budgetSettings?.targetBrl)||0);
  const rate=Math.max(1,Number(document.getElementById('editBudgetExchangeRate')?.value)||Number(tripData.budgetSettings?.exchangeRate)||31.5);
  const allocated=BUDGET.reduce((sum,item)=>sum+(Number(item.yen)||0),0);
  const targetYen=Math.round(target*rate);
  text('editBudgetTargetYen',fmtYen(targetYen));
  const diff=targetYen-allocated;
  text('editBudgetAllocationMessage',diff===0?'Categorias totalmente distribuídas':diff>0?`${fmtYen(diff)} ainda livres`:`${fmtYen(Math.abs(diff))} acima do total`);
}

let editorDayIndex=0;
function markEditorDirty(){const el=document.getElementById('editorSaveState');if(el){el.textContent='Alterações não salvas';el.classList.add('unsaved')}}
function markEditorSaved(){const el=document.getElementById('editorSaveState');if(el){el.textContent='Tudo salvo';el.classList.remove('unsaved')}}
function renderEditor(){
  if(!document.getElementById('editorPanel'))return;
  const m=tripData.meta;
  const fields={editTripTitle:m.title,editCountryCode:m.countryCode,editTravelers:m.travelers,editStartDate:m.startDate,editEndDate:m.endDate,editNextAction:m.nextAction,editGodzukiTip:m.godzukiTip,editRouteSummary:m.routeSummary};
  Object.entries(fields).forEach(([id,val])=>{const el=document.getElementById(id);if(el&&document.activeElement!==el)el.value=val??''});
  document.querySelectorAll('[data-flight-editor]').forEach(fs=>{const f=tripData.flights[fs.dataset.flightEditor];fs.querySelectorAll('[data-field]').forEach(input=>{const key=input.dataset.field;const val=Array.isArray(f[key])?f[key].join(', '):f[key];if(document.activeElement!==input)input.value=val??''})});
  renderBudgetEditor();renderEditorDayList();renderDayEditor();markEditorSaved();
}
function renderEditorDayList(){const list=document.getElementById('editorDayList');if(!list)return;editorDayIndex=Math.min(Math.max(0,editorDayIndex),Math.max(0,DAYS.length-1));text('editorDayCount',DAYS.length);list.innerHTML=DAYS.map((d,i)=>`<button type="button" class="editor-day-item ${i===editorDayIndex?'active':''}" data-editor-day="${i}"><span>${i+1}</span><div><b>${escapeHtml(cleanTitle(d.title||'Novo dia'))}</b><small>${escapeHtml(d.date||'Sem data')} · ${escapeHtml(d.region||'other')}</small></div></button>`).join('');list.querySelectorAll('[data-editor-day]').forEach(b=>b.addEventListener('click',()=>{captureDayForm();editorDayIndex=Number(b.dataset.editorDay);renderEditorDayList();renderDayEditor()}))}
function renderDayEditor(){const d=DAYS[editorDayIndex];const form=document.getElementById('dayEditorForm');if(!form)return;form.classList.toggle('hidden',!d);if(!d)return;const vals={editDayId:d.id,editDayDate:d.date,editDayWeekday:d.wd,editDayRegion:d.region,editDayCost:d.cost,editDayHoliday:d.feriado||'',editDayTitle:d.title,editDaySub:d.sub,editDayHotel:d.hotel||'',editDayTransport:d.transport||'',editDayActivities:(d.acts||[]).map(a=>(a.opt?'? ':'')+a.t).join('\n'),editDayTip:d.tip||''};Object.entries(vals).forEach(([id,val])=>{const el=document.getElementById(id);if(el&&document.activeElement!==el)el.value=val??''})}
function captureGeneralForm(){const m=tripData.meta;m.title=document.getElementById('editTripTitle').value.trim();m.countryCode=document.getElementById('editCountryCode').value.trim().toUpperCase();m.travelers=document.getElementById('editTravelers').value.trim();m.startDate=document.getElementById('editStartDate').value;m.endDate=document.getElementById('editEndDate').value;m.nextAction=document.getElementById('editNextAction').value.trim();m.godzukiTip=document.getElementById('editGodzukiTip').value.trim();m.routeSummary=document.getElementById('editRouteSummary').value.trim();m.greeting=`Olá, ${m.travelers}! 👋`;document.querySelectorAll('[data-flight-editor]').forEach(fs=>{const f=tripData.flights[fs.dataset.flightEditor];fs.querySelectorAll('[data-field]').forEach(input=>{const key=input.dataset.field;f[key]=(key==='route'||key==='times')?input.value.split(',').map(v=>v.trim()).filter(Boolean):input.value.trim()})})}
function captureDayForm(){const d=DAYS[editorDayIndex];if(!d)return;d.date=document.getElementById('editDayDate').value.trim();d.wd=document.getElementById('editDayWeekday').value.trim();d.region=document.getElementById('editDayRegion').value;d.cost=Math.max(0,Number(document.getElementById('editDayCost').value)||0);const holiday=document.getElementById('editDayHoliday').value.trim();if(holiday)d.feriado=holiday;else delete d.feriado;d.title=document.getElementById('editDayTitle').value.trim();d.sub=document.getElementById('editDaySub').value.trim();d.hotel=document.getElementById('editDayHotel').value.trim();d.transport=document.getElementById('editDayTransport').value.trim();d.tip=document.getElementById('editDayTip').value.trim();d.acts=document.getElementById('editDayActivities').value.split('\n').map(x=>x.trim()).filter(Boolean).map((line,i)=>({id:`${d.id}${String.fromCharCode(97+i)}`,t:line.replace(/^\?\s*/,''),opt:/^\?\s*/.test(line)}))}
function renumberDays(){DAYS.forEach((d,i)=>{d.id=i+1;d.acts=(d.acts||[]).map((a,j)=>({...a,id:`${i+1}${String.fromCharCode(97+j)}`}))});state.activeDay=Math.min(Math.max(1,state.activeDay),DAYS.length||1)}
function clearEditorValidation(){document.querySelectorAll('.editor-invalid').forEach(el=>{el.classList.remove('editor-invalid');el.removeAttribute('aria-invalid');});const box=document.getElementById('editorValidationSummary');if(box){box.classList.add('hidden');box.innerHTML='';}}
function validateEditor(){
  clearEditorValidation();
  const errors=[];
  const add=(id,message)=>{const el=document.getElementById(id);if(el){el.classList.add('editor-invalid');el.setAttribute('aria-invalid','true');}errors.push({id,message});};
  const title=document.getElementById('editTripTitle')?.value.trim();
  const travelers=document.getElementById('editTravelers')?.value.trim();
  const code=document.getElementById('editCountryCode')?.value.trim();
  const start=document.getElementById('editStartDate')?.value;
  const end=document.getElementById('editEndDate')?.value;
  if(!title)add('editTripTitle','Informe o nome da viagem.');
  if(!travelers)add('editTravelers','Informe os viajantes.');
  if(!code)add('editCountryCode','Informe o código do país.');
  if(!start)add('editStartDate','Informe a data de início.');
  if(!end)add('editEndDate','Informe a data de fim.');
  if(start&&end&&new Date(`${start}T12:00:00`)>new Date(`${end}T12:00:00`))add('editEndDate','A data final deve ser posterior à data inicial.');
  const rate=Number(document.getElementById('editBudgetExchangeRate')?.value);
  const total=Number(document.getElementById('editBudgetTargetBrl')?.value);
  if(!Number.isFinite(rate)||rate<=0)add('editBudgetExchangeRate','A cotação deve ser maior que zero.');
  if(!Number.isFinite(total)||total<0)add('editBudgetTargetBrl','O orçamento não pode ser negativo.');
  if(!DAYS.length)errors.push({id:'editorAddDay',message:'Adicione ao menos um dia ao roteiro.'});
  const dayTitle=document.getElementById('editDayTitle')?.value.trim();
  if(DAYS.length&&!dayTitle)add('editDayTitle','O dia selecionado precisa de um título.');
  const categoryNames=[...document.querySelectorAll('[data-budget-field="name"]')].map(x=>x.value.trim().toLowerCase()).filter(Boolean);
  if(new Set(categoryNames).size!==categoryNames.length)errors.push({id:'budgetEditorSection',message:'Existem categorias de orçamento com o mesmo nome.'});
  if(errors.length){
    const box=document.getElementById('editorValidationSummary');
    if(box){box.innerHTML=`<b>Revise ${errors.length} ${errors.length===1?'campo':'campos'} antes de salvar:</b><ul>${errors.map(e=>`<li>${escapeHtml(e.message)}</li>`).join('')}</ul>`;box.classList.remove('hidden');}
    const first=document.getElementById(errors[0].id);first?.scrollIntoView({behavior:'smooth',block:'center'});first?.focus?.();
    return false;
  }
  return true;
}
function saveEditor(){if(!validateEditor()){showToast('Revise os campos','Há informações obrigatórias ou inconsistentes no editor.','warning');return;}captureGeneralForm();captureBudgetSettings();captureDayForm();renumberDays();tripData.days=DAYS;persistTripData();renderAll();markEditorSaved();createAutoBackup('editor salvo');showToast('Alterações salvas','O roteiro e os dados da viagem foram atualizados.','success');}
function downloadJson(data,name){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)}

['editTripTitle','editCountryCode','editTravelers','editStartDate','editEndDate','editNextAction','editGodzukiTip','editRouteSummary','editDayDate','editDayWeekday','editDayRegion','editDayCost','editDayHoliday','editDayTitle','editDaySub','editDayHotel','editDayTransport','editDayActivities','editDayTip'].forEach(id=>document.getElementById(id)?.addEventListener('input',markEditorDirty));
document.querySelectorAll('[data-flight-editor] input').forEach(el=>el.addEventListener('input',markEditorDirty));
['editBudgetTargetBrl','editBudgetExchangeRate'].forEach(id=>document.getElementById(id)?.addEventListener('input',()=>{markEditorDirty();renderEditorBudgetSummary()}));
document.getElementById('editorAddBudgetCategory')?.addEventListener('click',()=>{captureBudgetRows();BUDGET.push({name:'Nova categoria',yen:0,color:'#dc2d22',icon:'¥',note:''});tripData.budget=BUDGET;renderBudgetEditor();markEditorDirty()});
document.querySelector('.editor-shell')?.addEventListener('input',e=>{if(e.target.matches('input,textarea,select')){e.target.classList.remove('editor-invalid');e.target.removeAttribute('aria-invalid');markEditorDirty();}});
document.getElementById('editorSaveButton')?.addEventListener('click',saveEditor);
document.getElementById('editorExportButton')?.addEventListener('click',()=>{captureGeneralForm();captureBudgetSettings();captureDayForm();tripData.appVersion='1.9.25';downloadJson(tripData,'tripzilla-japao-2027-dados.json')});
document.getElementById('editorImportInput')?.addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{const imported=JSON.parse(await file.text());if(!imported.meta||!Array.isArray(imported.days))throw new Error('Formato inválido');createAutoBackup('antes de importar roteiro',true);tripData=ensureTripDataDefaults(imported);persistTripData();editorDayIndex=0;renderAll();showToast('Dados importados','A viagem foi atualizada com o arquivo selecionado.','success')}catch(err){showToast('Não foi possível importar',err.message||'Confira se o arquivo é um JSON exportado pela Tripzilla.','error')}finally{e.target.value=''}});
document.getElementById('editorResetButton')?.addEventListener('click',()=>{if(!confirm('Restaurar o roteiro para a versão inicial incluída no app?'))return;createAutoBackup('antes de restaurar roteiro',true);tripData=ensureTripDataDefaults(deepClone(window.TRIPZILLA_DEFAULT_DATA));persistTripData();editorDayIndex=0;renderAll();showToast('Roteiro restaurado','Os dados voltaram para a versão inicial incluída no pacote.','success')});
document.getElementById('editorAddDay')?.addEventListener('click',()=>{captureDayForm();const id=DAYS.length+1;DAYS.push({id,date:'',wd:'',region:'other',title:'Novo dia',sub:'',photo:'tokyo',hotel:'',transport:'',cost:0,acts:[],tip:''});editorDayIndex=DAYS.length-1;renumberDays();renderEditor();markEditorDirty()});
document.getElementById('editorDuplicateDay')?.addEventListener('click',()=>{captureDayForm();const copy=deepClone(DAYS[editorDayIndex]);DAYS.splice(editorDayIndex+1,0,copy);editorDayIndex++;renumberDays();renderEditor();markEditorDirty()});
document.getElementById('editorDeleteDay')?.addEventListener('click',()=>{if(DAYS.length<=1||!confirm('Excluir este dia do roteiro?'))return;DAYS.splice(editorDayIndex,1);editorDayIndex=Math.max(0,editorDayIndex-1);renumberDays();renderEditor();markEditorDirty()});
document.getElementById('editorMoveUp')?.addEventListener('click',()=>{captureDayForm();if(editorDayIndex<=0)return;[DAYS[editorDayIndex-1],DAYS[editorDayIndex]]=[DAYS[editorDayIndex],DAYS[editorDayIndex-1]];editorDayIndex--;renumberDays();renderEditor();markEditorDirty()});
document.getElementById('editorMoveDown')?.addEventListener('click',()=>{captureDayForm();if(editorDayIndex>=DAYS.length-1)return;[DAYS[editorDayIndex+1],DAYS[editorDayIndex]]=[DAYS[editorDayIndex],DAYS[editorDayIndex+1]];editorDayIndex++;renumberDays();renderEditor();markEditorDirty()});


function initJourneyStampCarousel(){
  const carousel=document.getElementById('journeyStampCarousel');
  if(!carousel||carousel.dataset.ready==='1') return;
  carousel.dataset.ready='1';
  const viewport=carousel.querySelector('.journey-stamp-viewport');
  const track=carousel.querySelector('.journey-stamp-track');
  const cards=[...carousel.querySelectorAll('.journey-stamp-card')];
  const prev=carousel.querySelector('.stamp-carousel-arrow.prev');
  const next=carousel.querySelector('.stamp-carousel-arrow.next');
  const dots=carousel.querySelector('.journey-carousel-dots');
  let page=0;
  const perPage=()=>window.matchMedia('(max-width:620px)').matches?1:window.matchMedia('(max-width:900px)').matches?2:4;
  const pages=()=>Math.max(1,Math.ceil(cards.length/perPage()));
  function drawDots(){
    if(!dots)return;
    dots.innerHTML=Array.from({length:pages()},(_,i)=>`<i class="${i===page?'active':''}"></i>`).join('');
  }
  function update(){
    page=Math.max(0,Math.min(page,pages()-1));
    const amount=viewport.clientWidth*page;
    viewport.scrollTo({left:amount,behavior:'smooth'});
    if(prev)prev.disabled=page===0;
    if(next)next.disabled=page===pages()-1;
    drawDots();
  }
  prev?.addEventListener('click',()=>{page--;update()});
  next?.addEventListener('click',()=>{page++;update()});
  cards.forEach(card=>card.addEventListener('click',()=>{
    state.activeDay=Number(card.dataset.stampDay)||1;save();showView('today');renderToday();
  }));
  let resizeTimer;
  window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{page=0;update()},120)});
  update();
}


const GODZUKI_VARIANTS=[{"id": 1, "slug": "explorador", "title": "Explorador", "description": "Seu parceiro de descoberta: abre o roteiro com energia para começar a aventura e orientar os primeiros passos da viagem.", "image": "assets/godzuki-carousel/01-explorador.png?v=gv2"}, {"id": 2, "slug": "guia-do-japao", "title": "Guia do Japão", "description": "Ideal para momentos de orientação e boas-vindas, trazendo dicas rápidas, contexto e espírito local em cada etapa.", "image": "assets/godzuki-carousel/02-guia-do-japao.png?v=gv2"}, {"id": 3, "slug": "ninja", "title": "Ninja", "description": "Representa agilidade e estratégia para dias de deslocamento, missões especiais e descobertas discretas pelo caminho.", "image": "assets/godzuki-carousel/03-ninja.png?v=gv2"}, {"id": 4, "slug": "samurai", "title": "Samurai", "description": "Surge nas etapas marcantes da viagem, simbolizando coragem, tradição e o lado épico do roteiro pelo Japão.", "image": "assets/godzuki-carousel/04-samurai.png?v=gv2"}, {"id": 5, "slug": "maquinista-do-shinkansen", "title": "Maquinista do Shinkansen", "description": "Perfeito para trajetos de trem: acompanha deslocamentos com sensação de precisão, pontualidade e aventura em alta velocidade.", "image": "assets/godzuki-carousel/05-maquinista-do-shinkansen.png?v=gv2"}, {"id": 6, "slug": "chef-de-ramen", "title": "Chef de Ramen", "description": "Aparece nos momentos mais gostosos da jornada, celebrando refeições, confortos quentinhos e descobertas gastronômicas.", "image": "assets/godzuki-carousel/06-chef-de-ramen.png?v=gv2"}, {"id": 7, "slug": "fotografo", "title": "Fotógrafo", "description": "O guardião das memórias visuais: combina super bem com registros, diário de bordo, fotos e lembranças especiais.", "image": "assets/godzuki-carousel/07-fotografo.png?v=gv2"}, {"id": 8, "slug": "onsen", "title": "Onsen", "description": "Traz a pausa relaxante da viagem, ideal para momentos de descanso, autocuidado e recarga depois de dias intensos.", "image": "assets/godzuki-carousel/08-onsen.png?v=gv2"}, {"id": 9, "slug": "festival-matsuri", "title": "Festival (Matsuri)", "description": "Cheio de alegria e cor, este mascote acompanha experiências animadas, celebrações e atrações culturais inesquecíveis.", "image": "assets/godzuki-carousel/09-festival-matsuri.png?v=gv2"}, {"id": 10, "slug": "alpinista-do-monte-fuji", "title": "Alpinista do Monte Fuji", "description": "Representa espírito explorador e superação, perfeito para passeios panorâmicos, trilhas e vistas memoráveis.", "image": "assets/godzuki-carousel/10-alpinista-do-monte-fuji.png?v=gv2"}, {"id": 11, "slug": "colecionador-de-selos", "title": "Colecionador de Selos", "description": "Feito para acompanhar conquistas e coleções, valorizando cada carimbo, descoberta e pequeno troféu da jornada.", "image": "assets/godzuki-carousel/11-colecionador-de-selos.png?v=gv2"}, {"id": 12, "slug": "planejador", "title": "Planejador", "description": "Organiza o percurso com leveza: combina com checklists, programação diária, reservas e tudo o que mantém a viagem fluindo bem.", "image": "assets/godzuki-carousel/12-planejador.png?v=gv2"}, {"id": 13, "slug": "especialista-em-orcamento", "title": "Especialista em Orçamento", "description": "Ajuda a acompanhar gastos e prioridades, deixando a área financeira mais clara sem perder o clima divertido do app.", "image": "assets/godzuki-carousel/13-especialista-em-orcamento.png?v=gv2"}, {"id": 14, "slug": "mochila-cheia-de-souvenirs", "title": "Mochila Cheia de Souvenirs", "description": "É o mascote das compras e lembranças, perfeito para falar de presentes, achadinhos e tudo o que volta para casa na mala.", "image": "assets/godzuki-carousel/14-mochila-cheia-de-souvenirs.png?v=gv2"}, {"id": 15, "slug": "viagem-concluida", "title": "Viagem Concluída", "description": "Celebra a missão completa: um mascote de encerramento para marcar memórias, conquistas e a sensação deliciosa de dever cumprido.", "image": "assets/godzuki-carousel/15-viagem-concluida.png?v=gv2"}];
let godzukiCarouselIndex=0;
let godzukiCarouselTimer=null;
let godzukiCarouselBound=false;
let godzukiTouchStartX=null;
function updateGodzukiCarousel(){
  const img=document.getElementById('godzukiCarouselImage');
  const title=document.getElementById('godzukiCarouselTitle');
  const desc=document.getElementById('godzukiCarouselDescription');
  const count=document.getElementById('godzukiCarouselCounter');
  const dots=document.getElementById('godzukiCarouselDots');
  const role=document.getElementById('godzukiCarouselRole');
  const hint=document.querySelector('.godzuki-role-hint');
  if(!img||!title||!desc||!count||!dots)return;
  const item=GODZUKI_VARIANTS[godzukiCarouselIndex];
  img.classList.add('is-entering');
  requestAnimationFrame(()=>{
    img.src=item.image;
    img.alt=`Godzuki ${item.title}`;
    setTimeout(()=>img.classList.remove('is-entering'),60);
  });
  if(role)role.textContent=`Mascote ${String(item.id).padStart(2,'0')}`;
  if(hint)hint.textContent='Troque tocando nas bolinhas abaixo ou deixe girar automaticamente';
  title.textContent=item.title;
  desc.textContent=item.description;
  count.textContent=`${String(item.id).padStart(2,'0')} / ${String(GODZUKI_VARIANTS.length).padStart(2,'0')}`;
  dots.innerHTML=GODZUKI_VARIANTS.map((variant,index)=>`<button type="button" class="${index===godzukiCarouselIndex?'active':''}" data-godzuki-dot="${index}" aria-label="Ver mascote ${variant.title}"></button>`).join('');
  dots.querySelectorAll('[data-godzuki-dot]').forEach(btn=>btn.addEventListener('click',()=>{godzukiCarouselIndex=Number(btn.dataset.godzukiDot)||0;updateGodzukiCarousel();restartGodzukiCarousel();}));
}
function moveGodzukiCarousel(step){godzukiCarouselIndex=(godzukiCarouselIndex+step+GODZUKI_VARIANTS.length)%GODZUKI_VARIANTS.length;updateGodzukiCarousel();}
function stopGodzukiCarousel(){if(godzukiCarouselTimer){clearInterval(godzukiCarouselTimer);godzukiCarouselTimer=null;}}
function restartGodzukiCarousel(){stopGodzukiCarousel();godzukiCarouselTimer=setInterval(()=>moveGodzukiCarousel(1),5200);}
function initGodzukiCarousel(){
  const frame=document.querySelector('.godzuki-carousel-frame');
  if(!document.getElementById('godzukiCarouselImage')||!frame)return;
  if(!godzukiCarouselBound){
    document.getElementById('godzukiCarouselPrev')?.addEventListener('click',()=>{moveGodzukiCarousel(-1);restartGodzukiCarousel();});
    document.getElementById('godzukiCarouselNext')?.addEventListener('click',()=>{moveGodzukiCarousel(1);restartGodzukiCarousel();});
    frame.addEventListener('mouseenter',stopGodzukiCarousel);
    frame.addEventListener('mouseleave',restartGodzukiCarousel);
    frame.addEventListener('touchstart',e=>{godzukiTouchStartX=e.changedTouches[0]?.clientX??null;},{passive:true});
    frame.addEventListener('touchend',e=>{const endX=e.changedTouches[0]?.clientX??null;if(godzukiTouchStartX===null||endX===null)return;const delta=endX-godzukiTouchStartX;if(Math.abs(delta)>34){moveGodzukiCarousel(delta<0?1:-1);restartGodzukiCarousel();}godzukiTouchStartX=null;},{passive:true});
    document.addEventListener('keydown',e=>{if(!document.getElementById('godzukiCarouselImage'))return;if(e.key==='ArrowLeft'){moveGodzukiCarousel(-1);restartGodzukiCarousel();}if(e.key==='ArrowRight'){moveGodzukiCarousel(1);restartGodzukiCarousel();}});
    godzukiCarouselBound=true;
  }
  updateGodzukiCarousel();
  if(!godzukiCarouselTimer)restartGodzukiCarousel();
}

function renderAll(){initJourneyStampCarousel();initGodzukiCarousel();syncDataReferences();renderDataDrivenChrome();renderHome();renderToday();renderCollections();renderPlanning();renderBudget();renderChecklist();renderEditor();updateFujiContext();loadFuji()}
document.getElementById('fujiRefresh')?.addEventListener('click',()=>loadFuji(true));
renderAll();

/* Tripzilla Companion 0.7.1 */
const COMPANION_MEMORY_KEY='tripzilla_memories_v071';
let companionMemories=PUBLIC_AUTH_MODE?[]:JSON.parse(storage.getItem(COMPANION_MEMORY_KEY)||'[]');
let selectedMood='😊', selectedExpenseCategory='🍜 Alimentação', pendingMemoryPhotos=[], pendingMemoryFiles=[];
function fileToDataUrl(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});}
function renderMemories(){
  const day=document.getElementById('memoryDay'); if(!day)return;
  day.innerHTML=DAYS.map(d=>`<option value="${d.id}">Dia ${d.id} · ${escapeHtml(d.date||'')} · ${escapeHtml(cleanTitle(d.title||''))}</option>`).join('');
  day.value=String(state.activeDay||DAYS[0]?.id||1);
  const preview=document.getElementById('memoryPhotoPreview'); if(preview)preview.innerHTML=pendingMemoryPhotos.map(src=>`<img src="${src}" alt="Prévia da foto"/>`).join('')+(pendingMemoryFiles.length?`<p class="memory-cloud-note">☁ As fotos serão enviadas para o armazenamento privado ao salvar a memória.</p>`:'');
  const feed=document.getElementById('memoryFeed'); if(feed)feed.innerHTML=companionMemories.length?companionMemories.slice().reverse().map(m=>`<article class="memory-card card"><div class="memory-card-head"><b>Dia ${m.day} ${m.mood||''}</b><small>${new Date(m.createdAt).toLocaleDateString('pt-BR')}</small></div><p>${escapeHtml(m.text||'')}</p>${m.photos?.length?`<div class="memory-card-grid">${m.photos.map(src=>`<img src="${src}" alt="Foto da memória"/>`).join('')}</div>`:''}</article>`).join(''):'<article class="card memory-card"><b>Seu diário começa aqui ✨</b><p>Registre a primeira lembrança da viagem.</p></article>';
}
function renderCompanionExpenses(){
  const total=state.expenses.reduce((s,x)=>s+(Number(x.value)||0),0); text('companionExpenseTotal',fmtYen(total)); text('companionExpenseBrl',fmtBrl(total));
  const list=document.getElementById('companionExpenseList'); if(list)list.innerHTML=state.expenses.length?state.expenses.slice().reverse().slice(0,20).map(x=>`<div class="expense-entry"><div><b>${escapeHtml(x.label||x.category||'Gasto')}</b><small>${escapeHtml(x.category||'')} · ${new Date(x.createdAt||Date.now()).toLocaleDateString('pt-BR')}</small></div><strong>${fmtYen(Number(x.value)||0)}</strong></div>`).join(''):'<p class="empty-state">Nenhum gasto registrado.</p>';
}
const originalNavigate=navigate;
navigate=function(view){originalNavigate(view);if(view==='memories')renderMemories();if(view==='expenses')renderCompanionExpenses();document.getElementById('quickSheet')?.classList.remove('open');};
document.getElementById('memoryPhotos')?.addEventListener('change',async e=>{pendingMemoryFiles=[...e.target.files].slice(0,6);pendingMemoryPhotos=await Promise.all(pendingMemoryFiles.map(fileToDataUrl));renderMemories();});
document.querySelectorAll('[data-mood]').forEach(b=>b.addEventListener('click',()=>{selectedMood=b.dataset.mood;document.querySelectorAll('[data-mood]').forEach(x=>x.classList.toggle('active',x===b));}));
document.getElementById('saveMemory')?.addEventListener('click',async()=>{
  const textValue=document.getElementById('memoryText').value.trim();
  if(!textValue&&!pendingMemoryPhotos.length){openModalText('Memória vazia','Escreva algo ou selecione ao menos uma foto.');return;}
  const id=crypto.randomUUID?crypto.randomUUID():`memory-${Date.now()}`;
  const memory={id,day:Number(document.getElementById('memoryDay').value),text:textValue,mood:selectedMood,photos:[...pendingMemoryPhotos],cloudFiles:[],createdAt:new Date().toISOString()};
  companionMemories.push(memory);
  storage.setItem(COMPANION_MEMORY_KEY,JSON.stringify(companionMemories));
  const files=[...pendingMemoryFiles];
  document.getElementById('memoryText').value='';
  pendingMemoryPhotos=[];pendingMemoryFiles=[];
  document.getElementById('memoryPhotos').value='';
  renderMemories();scheduleAutoBackup('memórias');
  if(files.length){
    if(!window.tripzillaFiles?.ready?.()){showToast('Memória salva','O texto foi salvo, mas entre na nuvem e conecte-se para enviar as fotos.','warning');return;}
    try{
      showToast('Enviando fotos','Guardando as imagens no espaço privado da viagem…','info');
      const rows=await window.tripzillaFiles.upload('memory',id,files);
      const previews=await window.tripzillaFiles.previews(rows.filter(r=>String(r.mime_type||'').startsWith('image/')));
      memory.cloudFiles=previews;memory.photos=previews.map(r=>r._signedUrl).filter(Boolean);
      storage.setItem(COMPANION_MEMORY_KEY,JSON.stringify(companionMemories));
      renderMemories();
      showToast('Memória salva na nuvem',`${rows.length} ${rows.length===1?'foto enviada':'fotos enviadas'} com acesso privado.`,'success');
    }catch(err){
      showToast('Memória salva, fotos pendentes',err?.message||'Não foi possível enviar as fotos agora.','warning');
    }
  }else showToast('Memória salva','Essa lembrança já está guardada no diário da viagem.','success');
});
document.querySelectorAll('[data-exp-cat]').forEach(b=>b.addEventListener('click',()=>{selectedExpenseCategory=b.dataset.expCat;document.querySelectorAll('[data-exp-cat]').forEach(x=>x.classList.toggle('active',x===b));}));
document.getElementById('saveQuickExpense')?.addEventListener('click',()=>{const value=Number(document.getElementById('quickExpenseValue').value);if(!value){openModalText('Informe o valor','Digite o valor do gasto em ienes.');return;}state.expenses.push({id:Date.now(),value,label:document.getElementById('quickExpenseLabel').value.trim()||selectedExpenseCategory,category:selectedExpenseCategory,createdAt:new Date().toISOString(),day:state.activeDay});save();document.getElementById('quickExpenseValue').value='';document.getElementById('quickExpenseLabel').value='';renderCompanionExpenses();});
document.getElementById('clearCompanionExpenses')?.addEventListener('click',()=>{if(confirm('Limpar todos os gastos registrados?')){state.expenses=[];save();renderCompanionExpenses();}});
document.getElementById('companionFab')?.addEventListener('click',()=>document.getElementById('quickSheet')?.classList.add('open'));
document.querySelectorAll('[data-close-quick]').forEach(b=>b.addEventListener('click',()=>document.getElementById('quickSheet')?.classList.remove('open')));
document.querySelectorAll('[data-quick-view]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.quickView)));
if('serviceWorker' in navigator && location.protocol.startsWith('http')){
  navigator.serviceWorker.register('./sw.js').then(reg=>{
    reg.update();
    reg.addEventListener('updatefound',()=>{const worker=reg.installing;if(!worker)return;worker.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller)showToast('Atualização disponível','Recarregue a página para usar a versão mais recente.','info');});});
  }).catch(()=>{});
}
window.addEventListener('appinstalled',()=>showToast('Tripzilla instalada','O app já pode ser aberto pela tela inicial.','success'));
window.addEventListener('online',()=>updateConnectionStatus());
window.addEventListener('offline',()=>updateConnectionStatus());

/* Tripzilla 1.9.25 — mapa inteligente restaurado + fallback GitHub/Supabase */
const MAP_STATE_KEY='tripzilla_map_state_v080';
let tripMap=null,mapLayers={},mapSelectedLatLng=null,mapUserMarker=null,mapToilets=[],mapPortugueseLabels=null,mapSmartLabels=null,mapLabelTimer=null,mapLabelAbort=null,mapExploreItems=[],mapExploreFilter='all',leafletLoadPromise=null;
const MAP_CACHE_KEY='tripzilla_map_dynamic_cache_v1924';
const MAP_CACHE_TTL=20*60*1000;
const OVERPASS_ENDPOINTS=['https://overpass.kumi.systems/api/interpreter','https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter'];
function updateFujiContext(){const card=document.getElementById('fujiCard');if(!card)return;const d=currentDay();const nearFuji=/fuji|kawaguch|hakone/i.test([d?.title,d?.sub,d?.hotel,d?.transport,...(d?.acts||[]).map(a=>a.t)].join(' '));card.classList.toggle('context-compact',!nearFuji);const old=card.querySelector('.fuji-context-note');if(old)old.remove();if(!nearFuji){const p=document.createElement('p');p.className='fuji-context-note';p.textContent='Resumo compacto agora; o painel completo abre automaticamente nos dias da região do Fuji.';card.querySelector('.fuji-card-head>div')?.appendChild(p);}}
function mapStatus(msg){text('mapStatus',msg)}
function ensureLeaflet(){if(window.L)return Promise.resolve(window.L);if(leafletLoadPromise)return leafletLoadPromise;const sources=['https://unpkg.com/leaflet@1.9.4/dist/leaflet.js','https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js','https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'];leafletLoadPromise=new Promise((resolve,reject)=>{let i=0;const next=()=>{if(window.L)return resolve(window.L);if(i>=sources.length)return reject(new Error('Leaflet indisponível'));const s=document.createElement('script');s.src=sources[i++];s.async=true;let settled=false;const timer=setTimeout(()=>{if(settled)return;settled=true;s.remove();next()},4500);s.onload=()=>{if(settled)return;settled=true;clearTimeout(timer);window.L?resolve(window.L):next()};s.onerror=()=>{if(settled)return;settled=true;clearTimeout(timer);s.remove();next()};document.head.appendChild(s)};next()});return leafletLoadPromise;}
function emojiIcon(emoji){return L.divIcon({className:'map-marker-icon',html:emoji,iconSize:[28,28],iconAnchor:[14,24],popupAnchor:[0,-22]})}
function ensureMapData(){tripData.map=tripData.map||{};tripData.map.hotels=Array.isArray(tripData.map.hotels)?tripData.map.hotels:[];tripData.map.discoveries=Array.isArray(tripData.map.discoveries)?tripData.map.discoveries:[]}
function refreshTripMapSize(){if(!tripMap)return;requestAnimationFrame(()=>{tripMap.invalidateSize({pan:false,animate:false});setTimeout(()=>tripMap?.invalidateSize({pan:false,animate:false}),120);setTimeout(()=>tripMap?.invalidateSize({pan:false,animate:false}),500)})}
function labelIcon(item){const cls=`smart-map-label smart-map-label-${escapeHtml(item.kind||'place')}`,icon=item.icon?`<span>${escapeHtml(item.icon)}</span>`:'';return L.divIcon({className:'smart-map-label-wrap',html:`<div class="${cls}">${icon}<b>${escapeHtml(item.name)}</b></div>`,iconSize:null,iconAnchor:[0,0]})}
function exploreGroup(kind){if(kind==='toilets')return'toilets';if(['museum','attraction','viewpoint','castle','artwork','monument','memorial'].includes(kind))return'sights';if(['temple','shrine'].includes(kind))return'worship';if(['restaurant','cafe','fast_food','food_court'].includes(kind))return'food';if(['convenience','department_store','mall','supermarket','gift','electronics'].includes(kind))return'shops';if(['station','subway_entrance','bus_station'].includes(kind))return'transport';if(['park','garden','beach','peak'].includes(kind))return'nature';return'sights'}
function updateExploreCounts(items=mapExploreItems){const counts={all:items.length,sights:0,worship:0,food:0,shops:0,transport:0,nature:0,toilets:0};items.forEach(x=>{const g=exploreGroup(x.kind);if(g in counts)counts[g]++});Object.entries(counts).forEach(([k,v])=>{const el=document.querySelector(`[data-explore-count="${k}"]`);if(el)el.textContent=String(v)});const s=document.getElementById('mapExploreSummary');if(s)s.textContent=items.length?`${items.length} pontos encontrados nesta área. Selecione uma categoria para filtrar.`:'Aproxime ou mova o mapa para carregar esta área.'}
function renderSmartLabels(items=mapExploreItems){if(!mapSmartLabels)return;mapSmartLabels.clearLayers();const bounds=tripMap?.getBounds();const filtered=(items||[]).filter(item=>mapExploreFilter==='all'||exploreGroup(item.kind)===mapExploreFilter);filtered.forEach(item=>{if(!Number.isFinite(item.lat)||!Number.isFinite(item.lon))return;if(bounds&&!bounds.pad(.08).contains([item.lat,item.lon]))return;const marker=L.marker([item.lat,item.lon],{interactive:item.kind!=='road',keyboard:false,riseOnHover:true,icon:labelIcon(item)}).addTo(mapSmartLabels);if(item.kind!=='road')marker.bindPopup(`<b>${escapeHtml(item.name)}</b><br><small>${escapeHtml(item.category||'Ponto de interesse')}</small>${item.original&&item.original!==item.name?`<br><small>Nome local: ${escapeHtml(item.original)}</small>`:''}${popupDirections(item.lat,item.lon)}`)});updateExploreCounts(items)}
function readMapCache(){try{const v=JSON.parse(storage.getItem(MAP_CACHE_KEY)||'{}');return v&&typeof v==='object'?v:{}}catch{return{}}}
function writeMapCache(cache){try{const entries=Object.entries(cache).sort((a,b)=>(b[1]?.at||0)-(a[1]?.at||0)).slice(0,30);storage.setItem(MAP_CACHE_KEY,JSON.stringify(Object.fromEntries(entries)))}catch{}}
function mapCacheKey(b,z){const c=b.getCenter(),step=z>=15?.015:z>=14?.03:.06;const s=v=>Math.round(v/step)*step;return`${Math.floor(z)}:${s(c.lat).toFixed(3)}:${s(c.lng).toFixed(3)}`}
function oldMapQuery(b,z){let s=b.getSouth(),w=b.getWest(),n=b.getNorth(),e=b.getEast();const maxSpan=z<=13?.22:z===14?.12:.07;if(n-s>maxSpan||e-w>maxSpan){const cy=(s+n)/2,cx=(w+e)/2;s=cy-maxSpan/2;n=cy+maxSpan/2;w=cx-maxSpan/2;e=cx+maxSpan/2}const bbox=`${s},${w},${n},${e}`;const roads=z>=15?`way[highway][name](${bbox});`:'';return{bbox,query:`[out:json][timeout:18];(${roads}nwr[railway=station][name](${bbox});nwr[railway=subway_entrance][name](${bbox});nwr[tourism][name](${bbox});nwr[historic=castle][name](${bbox});nwr[leisure~"park|garden"][name](${bbox});nwr[amenity~"place_of_worship|restaurant|cafe|fast_food|toilets"][name](${bbox});nwr[shop~"convenience|department_store|mall|supermarket|gift|electronics"][name](${bbox}););out center tags 380;`}}
function localCategory(tags={}){if(tags.highway)return'road';if(tags.railway==='station'||tags.public_transport==='station')return'station';if(tags.railway==='subway_entrance')return'subway_entrance';if(tags.tourism==='museum')return'museum';if(tags.tourism==='viewpoint')return'viewpoint';if(tags.tourism)return'attraction';if(tags.historic==='castle')return'castle';if(tags.leisure==='park')return'park';if(tags.leisure==='garden')return'garden';if(tags.amenity==='place_of_worship'&&tags.religion==='shinto')return'shrine';if(tags.amenity==='place_of_worship')return'temple';if(['restaurant','cafe','fast_food','food_court','toilets'].includes(tags.amenity))return tags.amenity;if(['convenience','department_store','mall','supermarket','gift','electronics'].includes(tags.shop))return tags.shop;return'attraction'}
const LOCAL_META={station:['Estação','🚉'],subway_entrance:['Entrada do metrô','🚇'],museum:['Museu','🏛️'],attraction:['Atração','📍'],viewpoint:['Mirante','📷'],temple:['Templo','⛩️'],shrine:['Santuário','⛩️'],castle:['Castelo','🏯'],park:['Parque','🌳'],garden:['Jardim','🌿'],restaurant:['Restaurante','🍜'],cafe:['Café','☕'],fast_food:['Lanchonete','🍔'],food_court:['Praça de alimentação','🍱'],convenience:['Konbini','🏪'],department_store:['Loja de departamentos','🛍️'],mall:['Shopping','🛍️'],supermarket:['Supermercado','🛒'],gift:['Loja de presentes','🎁'],electronics:['Eletrônicos','📱'],toilets:['Banheiro público','🚻'],road:['Rua','']};
function romanName(tags={}){return tags['name:pt']||tags['name:en']||tags['name:fr']||tags['name:es']||tags['name:de']||tags['name:ja_rm']||tags['name:ja-Latn']||tags.int_name||''}
function localTranslateName(raw,kind){let n=String(raw||'').replace(/[·|~¥￥].*$/,'').replace(/\([^)]*\)/g,'').trim();const dict={'Tokyo':'Tóquio','Kyoto':'Quioto','Nagoya':'Nagoia','Mount Fuji':'Monte Fuji','Tokyo Station':'Estação de Tóquio','Shinjuku Station':'Estação Shinjuku','Shibuya Station':'Estação Shibuya','Ueno Station':'Estação Ueno','Meiji Shrine':'Santuário Meiji','Tokyo National Museum':'Museu Nacional de Tóquio'};n=dict[n]||n;if(kind==='station'&&!/Esta[cç][aã]o/i.test(n))n=`Estação ${n.replace(/ Station$/i,'')}`;return n}
function convertOverpass(d){const seen=new Set();return(d.elements||[]).map(x=>{const tags=x.tags||{},kind=localCategory(tags),raw=romanName(tags),lat=Number(x.lat??x.center?.lat),lon=Number(x.lon??x.center?.lon),name=localTranslateName(raw,kind),meta=LOCAL_META[kind]||LOCAL_META.attraction;if(!Number.isFinite(lat)||!Number.isFinite(lon)||!name||/[\u3040-\u30ff\u3400-\u9fff]/.test(name))return null;const key=`${kind}|${name}|${lat.toFixed(4)}|${lon.toFixed(4)}`;if(seen.has(key))return null;seen.add(key);return{id:`${x.type}-${x.id}`,lat,lon,name,original:tags.name||'',kind,category:meta[0],icon:meta[1]}}).filter(Boolean)}
async function fetchWithAbortTimeout(url,options={},timeout=7000,parentSignal){const ctrl=new AbortController();const abort=()=>ctrl.abort();parentSignal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(()=>ctrl.abort(),timeout);try{return await fetch(url,{...options,signal:ctrl.signal})}finally{clearTimeout(timer);parentSignal?.removeEventListener('abort',abort)}}
async function requestMapBackend(action,params={},signal){const configured=String(window.TRIPZILLA_RUNTIME_CONFIG?.mapApiBase||'').replace(/\/$/,'');const bases=configured?[configured]:(location.hostname.endsWith('github.io')?[]:['/api/map']);for(const base of bases){try{const url=new URL(base,location.href);url.searchParams.set('action',action);Object.entries(params).forEach(([k,v])=>url.searchParams.set(k,v));const r=await fetchWithAbortTimeout(url,{headers:{accept:'application/json'}},configured?8000:2500,signal);const type=r.headers.get('content-type')||'';if(!r.ok||!type.includes('json'))continue;const d=await r.json();if(!d.error)return d}catch(e){if(e.name==='AbortError')throw e}}return null}
async function requestOverpass(query,signal){let last=null;for(const endpoint of OVERPASS_ENDPOINTS){try{const r=await fetchWithAbortTimeout(endpoint,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded;charset=UTF-8'},body:`data=${encodeURIComponent(query)}`},6500,signal);if(!r.ok)throw new Error(`HTTP ${r.status}`);return await r.json()}catch(e){if(e.name==='AbortError')throw e;last=e}}throw last||new Error('Serviço do mapa indisponível')}
async function loadSmartPortugueseLabels(force=false){if(!tripMap||tripMap.getZoom()<12){mapSmartLabels?.clearLayers();mapExploreItems=[];updateExploreCounts([]);mapStatus('Aproxime o mapa para carregar atrações, restaurantes, lojas, estações e banheiros.');return}clearTimeout(mapLabelTimer);mapLabelTimer=setTimeout(async()=>{const b=tripMap.getBounds(),z=tripMap.getZoom(),key=mapCacheKey(b,z),cache=readMapCache(),cached=cache[key];if(cached&&Date.now()-cached.at<MAP_CACHE_TTL&&!force){mapExploreItems=cached.items||[];mapToilets=mapExploreItems.filter(x=>x.kind==='toilets');renderTripMap();renderSmartLabels(mapExploreItems);mapStatus(`${mapExploreItems.length} pontos carregados desta área.`);return}if(mapLabelAbort)mapLabelAbort.abort();mapLabelAbort=new AbortController();if(cached?.items?.length){mapExploreItems=cached.items;mapToilets=mapExploreItems.filter(x=>x.kind==='toilets');renderTripMap();renderSmartLabels(mapExploreItems);mapStatus(`${mapExploreItems.length} pontos do cache exibidos. Atualizando…`)}else mapStatus('Buscando pontos desta área…');try{const q=oldMapQuery(b,z);let items=[];const api=await requestMapBackend('labels',{bbox:q.bbox,zoom:z},mapLabelAbort.signal);if(api?.labels?.length)items=api.labels;else items=convertOverpass(await requestOverpass(q.query,mapLabelAbort.signal));if(mapLabelAbort.signal.aborted)return;mapExploreItems=items;mapToilets=items.filter(x=>x.kind==='toilets');cache[key]={at:Date.now(),items};writeMapCache(cache);renderTripMap();renderSmartLabels(items);mapStatus(`${items.length} pontos encontrados. Mova ou aproxime o mapa para consultar outra área.`)}catch(err){if(err.name==='AbortError')return;if(cached?.items?.length)mapStatus(`${cached.items.length} pontos do cache exibidos. A atualização online demorou.`);else{mapExploreItems=[];mapToilets=[];renderTripMap();renderSmartLabels([]);mapStatus('Não consegui atualizar esta área agora. Tente mover um pouco o mapa ou use “Explorar esta área”.')}}},force?80:420)}
async function initTripMap(){const el=document.getElementById('tripMap');if(tripMap||!el)return;try{await ensureLeaflet()}catch{mapStatus('Não consegui carregar o módulo do mapa. Recarregue a página com conexão ativa.');return}if(tripMap)return;tripMap=L.map(el,{zoomControl:true,preferCanvas:true,minZoom:3,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false}).setView([36.2048,138.2529],6);const baseTiles=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Tiles © Esri · dados OpenStreetMap',crossOrigin:true,updateWhenIdle:true,keepBuffer:3,noWrap:true});baseTiles.addTo(tripMap);let tileErrors=0;baseTiles.on('tileerror',()=>{tileErrors++;if(tileErrors===1)mapStatus('Recarregando blocos do mapa…')});baseTiles.on('load',()=>{tileErrors=0;if(tripMap.getZoom()<12)mapStatus('Mapa pronto. Aproxime para carregar os pontos da área visível.')});mapPortugueseLabels=L.layerGroup().addTo(tripMap);mapSmartLabels=L.layerGroup().addTo(tripMap);const ptPlaces=[{n:'Tóquio',lat:35.6762,lon:139.6503,z:5},{n:'Quioto',lat:35.0116,lon:135.7681,z:5},{n:'Osaka',lat:34.6937,lon:135.5023,z:5},{n:'Nagoia',lat:35.1815,lon:136.9066,z:5},{n:'Nagano',lat:36.6486,lon:138.1948,z:6},{n:'Hiroshima',lat:34.3853,lon:132.4553,z:5},{n:'Nara',lat:34.6851,lon:135.8048,z:7},{n:'Kobe',lat:34.6901,lon:135.1955,z:7},{n:'Yokohama',lat:35.4437,lon:139.6380,z:7},{n:'Hakone',lat:35.2324,lon:139.1069,z:8},{n:'Lago Kawaguchi',lat:35.5171,lon:138.7518,z:8},{n:'Monte Fuji',lat:35.3606,lon:138.7274,z:7}];ptPlaces.forEach(place=>L.marker([place.lat,place.lon],{interactive:false,keyboard:false,icon:L.divIcon({className:'pt-map-label-wrap',html:`<span class="pt-map-label">${place.n}</span>`,iconSize:null,iconAnchor:[0,0]})}).addTo(mapPortugueseLabels).minZoom=place.z);const updatePt=()=>{const z=tripMap.getZoom();mapPortugueseLabels.eachLayer(layer=>{const el=layer.getElement?.();if(el)el.style.display=z>=(layer.minZoom||5)&&z<12?'block':'none'})};tripMap.on('zoomend',()=>{updatePt();loadSmartPortugueseLabels(false)});tripMap.on('moveend',()=>loadSmartPortugueseLabels(false));mapLayers={hotels:L.layerGroup().addTo(tripMap),toilets:L.layerGroup().addTo(tripMap),stamps:L.layerGroup().addTo(tripMap),manholes:L.layerGroup().addTo(tripMap)};tripMap.on('click',e=>{mapSelectedLatLng=e.latlng;text('mapCoordinateTip',`Ponto escolhido: ${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}`)});renderTripMap();updateExploreCounts([]);tripMap.fire('zoomend');if('ResizeObserver'in window)new ResizeObserver(refreshTripMapSize).observe(el);window.addEventListener('resize',refreshTripMapSize,{passive:true});refreshTripMapSize()}
function popupDirections(lat,lon){return `<div class="map-popup-actions"><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}">Abrir rota ↗</a></div>`}
function renderTripMap(){if(!tripMap)return;ensureMapData();Object.values(mapLayers).forEach(l=>l.clearLayers());tripData.map.hotels.forEach(h=>{if(Number.isFinite(h.lat)&&Number.isFinite(h.lon))L.marker([h.lat,h.lon],{icon:emojiIcon('🏨')}).bindPopup(`<b>${escapeHtml(h.name)}</b><br><small>${escapeHtml(h.address||'')}</small>${popupDirections(h.lat,h.lon)}`).addTo(mapLayers.hotels)});mapToilets.forEach(t=>{if(Number.isFinite(t.lat)&&Number.isFinite(t.lon))L.marker([t.lat,t.lon],{icon:emojiIcon('🚻')}).bindPopup(`<b>${escapeHtml(t.name||'Banheiro público')}</b>${popupDirections(t.lat,t.lon)}`).addTo(mapLayers.toilets)});tripData.map.discoveries.forEach(d=>{const icon=d.type==='stamps'?'📮':'🕳️';L.marker([d.lat,d.lon],{icon:emojiIcon(icon)}).bindPopup(`<b>${escapeHtml(d.name)}</b>${popupDirections(d.lat,d.lon)}`).addTo(mapLayers[d.type]||mapLayers.stamps)});renderMapSavedList()}
function renderMapSavedList(){const el=document.getElementById('mapSavedList');if(!el)return;ensureMapData();const items=[...tripData.map.hotels.map(x=>({...x,kind:'hotel'})),...tripData.map.discoveries.map(x=>({...x,kind:'discovery'}))];el.innerHTML=items.length?`<h3>Pontos salvos</h3>`+items.map(x=>`<div class="map-saved-item"><div><b>${x.kind==='hotel'?'🏨':x.type==='stamps'?'📮':'🕳️'} ${escapeHtml(x.name)}</b><small>${escapeHtml(x.address||`${x.lat.toFixed(4)}, ${x.lon.toFixed(4)}`)}</small></div><button class="map-delete" data-map-delete="${escapeHtml(x.id)}" data-map-kind="${x.kind}" aria-label="Excluir">×</button></div>`).join(''):'<p class="empty-state">Nenhum ponto salvo ainda.</p>';el.querySelectorAll('[data-map-delete]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.mapKind==='hotel')tripData.map.hotels=tripData.map.hotels.filter(x=>x.id!==b.dataset.mapDelete);else tripData.map.discoveries=tripData.map.discoveries.filter(x=>x.id!==b.dataset.mapDelete);persistTripData();renderTripMap()}))}
async function geocodeHotel(name,address){const q=`${name}, ${address}, Japan`;const api=await requestMapBackend('geocode',{q});if(api?.results?.length)return api.results[0];const rows=await fetchJsonTimeout(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=jp&accept-language=pt-BR,en&q=${encodeURIComponent(q)}`,{headers:{accept:'application/json'}},8000);if(!rows?.length)throw new Error('Hotel não encontrado. Tente um endereço mais completo.');return{lat:Number(rows[0].lat),lon:Number(rows[0].lon),name:rows[0].display_name}}
async function saveHotelToMap(e){e.preventDefault();const name=document.getElementById('mapHotelName').value.trim(),address=document.getElementById('mapHotelAddress').value.trim();if(!name||!address)return;mapStatus('Localizando o hotel…');try{const g=await geocodeHotel(name,address);ensureMapData();const hotel={id:`hotel-${Date.now()}`,name,address,checkin:document.getElementById('mapHotelCheckin').value,checkout:document.getElementById('mapHotelCheckout').value,lat:g.lat,lon:g.lon,displayName:g.name};tripData.map.hotels.push(hotel);persistTripData();renderTripMap();tripMap.setView([g.lat,g.lon],15);e.target.reset();mapStatus(`${name} foi salvo e já aparece no mapa.`)}catch(err){mapStatus(err.message);openModalText('Não encontrei o hotel',err.message)}}
async function loadNearbyToilets(lat,lon){mapStatus('Buscando banheiros públicos próximos…');try{const api=await requestMapBackend('toilets',{lat,lon,radius:1800});if(api?.points){mapToilets=api.points;renderTripMap();mapStatus(`${mapToilets.length} banheiros encontrados em até 1,8 km.`);return}const q=`[out:json][timeout:14];(node[amenity=toilets](around:1800,${lat},${lon});way[amenity=toilets](around:1800,${lat},${lon});relation[amenity=toilets](around:1800,${lat},${lon}););out center tags;`;const d=await requestOverpass(q);mapToilets=(d.elements||[]).map(x=>({lat:Number(x.lat??x.center?.lat),lon:Number(x.lon??x.center?.lon),name:x.tags?.['name:en']||x.tags?.['name:pt']||'Banheiro público'})).filter(x=>Number.isFinite(x.lat)&&Number.isFinite(x.lon));renderTripMap();mapStatus(`${mapToilets.length} banheiros encontrados em até 1,8 km.`)}catch(err){mapStatus('Não consegui atualizar os banheiros agora. Tente novamente em alguns segundos.')}}
function mapReferencePoint(){const h=tripData.map?.hotels?.[0];if(h)return{lat:h.lat,lon:h.lon};const c=tripMap?.getCenter();return c?{lat:c.lat,lon:c.lng}:{lat:35.6812,lon:139.7671}}
async function renderMap(){await initTripMap();refreshTripMapSize();updateFujiContext()}
const navigateV08=navigate;navigate=function(view){navigateV08(view);if(view==='map')renderMap()};
document.getElementById('hotelMapForm')?.addEventListener('submit',saveHotelToMap);
document.getElementById('discoveryMapForm')?.addEventListener('submit',e=>{e.preventDefault();if(!mapSelectedLatLng){openModalText('Escolha o ponto','Toque primeiro no mapa exatamente onde fica o carimbo ou o bueiro.');return}ensureMapData();tripData.map.discoveries.push({id:`discovery-${Date.now()}`,type:document.getElementById('mapDiscoveryType').value,name:document.getElementById('mapDiscoveryName').value.trim(),lat:mapSelectedLatLng.lat,lon:mapSelectedLatLng.lng});persistTripData();renderTripMap();e.target.reset();mapSelectedLatLng=null;text('mapCoordinateTip','Toque no mapa para escolher o ponto.');mapStatus('Descoberta adicionada ao mapa.')});
document.querySelectorAll('[data-map-layer]').forEach(c=>c.addEventListener('change',()=>{const layer=mapLayers[c.dataset.mapLayer];if(!layer||!tripMap)return;c.checked?layer.addTo(tripMap):tripMap.removeLayer(layer)}));
document.getElementById('mapLoadToilets')?.addEventListener('click',async()=>{await initTripMap();if(!tripMap)return;const p=mapReferencePoint();if(tripMap.getZoom()<15)tripMap.setView([p.lat,p.lon],15);loadNearbyToilets(p.lat,p.lon)});
document.getElementById('mapExploreArea')?.addEventListener('click',async()=>{await initTripMap();if(!tripMap)return;if(tripMap.getZoom()<12)tripMap.setZoom(12);loadSmartPortugueseLabels(true)});
document.getElementById('mapExploreFilters')?.addEventListener('click',e=>{const btn=e.target.closest('[data-explore-filter]');if(!btn)return;mapExploreFilter=btn.dataset.exploreFilter;document.querySelectorAll('[data-explore-filter]').forEach(x=>x.classList.toggle('active',x===btn));renderSmartLabels();const filtered=mapExploreItems.filter(x=>mapExploreFilter==='all'||exploreGroup(x.kind)===mapExploreFilter);const label=btn.childNodes[0]?.textContent?.trim()||'categoria';mapStatus(`${filtered.length} pontos no filtro “${label}”.`)});
document.getElementById('mapLocate')?.addEventListener('click',async()=>{await initTripMap();if(!tripMap)return;if(!navigator.geolocation){mapStatus('Localização não disponível neste aparelho.');return}mapStatus('Obtendo sua localização…');navigator.geolocation.getCurrentPosition(pos=>{const{latitude:lat,longitude:lon}=pos.coords;if(mapUserMarker)mapUserMarker.remove();mapUserMarker=L.marker([lat,lon],{icon:emojiIcon('📍')}).bindPopup('<b>Você está aqui</b>').addTo(tripMap);tripMap.setView([lat,lon],16);loadNearbyToilets(lat,lon)},()=>mapStatus('Não foi possível acessar sua localização. Verifique a permissão do navegador.'),{enableHighAccuracy:true,timeout:12000})});
updateFujiContext();

/* Tripzilla Companion 1.8 — Journey Hub */
const V18_VAULT_KEY='tripzilla_journey_vault_v18';
const V18_VAULT_SEED=[]
let travelVault;
try{
  const savedVault=PUBLIC_AUTH_MODE?null:JSON.parse(storage.getItem(V18_VAULT_KEY)||'null');
  travelVault=Array.isArray(savedVault)?savedVault:deepClone(V18_VAULT_SEED);
  const existingIds=new Set(travelVault.map(x=>x?.id).filter(Boolean));
  V18_VAULT_SEED.forEach(seed=>{if(!existingIds.has(seed.id))travelVault.push(deepClone(seed));});
  if(!PUBLIC_AUTH_MODE)storage.setItem(V18_VAULT_KEY,JSON.stringify(travelVault));
}catch{travelVault=deepClone(V18_VAULT_SEED);}
let vaultFilter='all';
const vaultVisibleReferences=new Set();
const V18_STATUS={pending:['Pendente','pending'],planned:['Planejado','planned'],confirmed:['Confirmado','confirmed'],completed:['Concluído','completed']};
const V18_TYPE_ICON={Voo:'✈',Hotel:'▰',Ingresso:'◆',Documento:'▣',Seguro:'✚',Transporte:'▤',Outro:'•'};
function saveTravelVault(){storage.setItem(V18_VAULT_KEY,JSON.stringify(travelVault));scheduleAutoBackup('reservas');}
function safeVaultUrl(value){try{const u=new URL(String(value||''));return /^https?:$/.test(u.protocol)?u.href:'';}catch{return'';}}
function vaultDateLabel(value){if(!value)return'Sem data';const d=new Date(`${value}T12:00:00`);return d.toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric'}).replace('.','');}
function daysUntil(value){if(!value)return Infinity;return Math.ceil((new Date(`${value}T12:00:00`)-new Date())/86400000);}
function maskReference(value){const s=String(value||'').trim();if(!s)return'Não informado';if(s.length<=4)return'••••';return`${'•'.repeat(Math.min(8,s.length-4))} ${s.slice(-4)}`;}
function vaultStatusData(status){return V18_STATUS[status]||V18_STATUS.pending;}
function vaultPendingItems(){return travelVault.filter(x=>!['confirmed','completed'].includes(x.status));}
function renderVault(){
  const total=travelVault.length,confirmed=travelVault.filter(x=>['confirmed','completed'].includes(x.status)).length,pending=total-confirmed,urgent=travelVault.filter(x=>!['confirmed','completed'].includes(x.status)&&daysUntil(x.date)>=0&&daysUntil(x.date)<=60).length;
  text('vaultTotal',total);text('vaultConfirmed',confirmed);text('vaultPending',pending);text('vaultUrgent',urgent);
  document.querySelectorAll('[data-vault-filter]').forEach(b=>b.classList.toggle('active',b.dataset.vaultFilter===vaultFilter));
  const items=travelVault.slice().sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')).filter(item=>vaultFilter==='all'||item.status===vaultFilter||item.type===vaultFilter);
  const list=document.getElementById('vaultList');if(!list)return;
  list.innerHTML=items.length?items.map(item=>{
    const [statusLabel,statusClass]=vaultStatusData(item.status);const visible=vaultVisibleReferences.has(item.id);const link=safeVaultUrl(item.link);
    const files=window.tripzillaFiles?.list?.('reservation',item.id)||item.files||[];
    const fileHtml=files.length?`<div class="vault-files">${files.map(f=>`<span class="vault-file-chip"><button class="vault-file-open" data-vault-file-open="${escapeHtml(f.id)}" type="button">${escapeHtml(f._icon||'📎')} ${escapeHtml(f.file_name||'Arquivo')}</button><button class="vault-file-delete" data-vault-file-delete="${escapeHtml(f.id)}" type="button" aria-label="Excluir anexo">×</button></span>`).join('')}</div>`:'';
    return `<article class="vault-item"><div class="vault-item-head"><div class="vault-item-title"><span class="vault-item-icon">${escapeHtml(V18_TYPE_ICON[item.type]||'•')}</span><div><h3>${escapeHtml(item.title)}</h3><div class="vault-item-meta">${escapeHtml(item.type)} · ${escapeHtml(vaultDateLabel(item.date))}</div></div></div><span class="vault-status ${statusClass}">${statusLabel}</span></div><div class="vault-item-body"><div><div class="vault-reference"><small>REFERÊNCIA / CÓDIGO</small><b>${escapeHtml(visible?(item.reference||'Não informado'):maskReference(item.reference))}</b></div>${item.notes?`<p class="vault-item-notes">${escapeHtml(item.notes)}</p>`:''}${fileHtml}</div><div class="vault-item-actions">${item.reference?`<button data-vault-reveal="${escapeHtml(item.id)}" type="button">${visible?'Ocultar':'Mostrar'}</button><button data-vault-copy="${escapeHtml(item.id)}" type="button">Copiar</button>`:''}${link?`<a href="${escapeHtml(link)}" target="_blank" rel="noopener">Abrir link ↗</a>`:''}<label class="vault-upload-inline">📎 Anexar<input data-vault-upload="${escapeHtml(item.id)}" type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif" multiple></label>${!['confirmed','completed'].includes(item.status)?`<button class="vault-confirm" data-vault-confirm="${escapeHtml(item.id)}" type="button">Confirmar</button>`:''}<button class="vault-delete" data-vault-delete="${escapeHtml(item.id)}" type="button">Excluir</button></div></div></article>`;
  }).join(''):'<div class="vault-empty"><b>Nenhum item neste filtro.</b><p>Use o formulário para adicionar uma reserva ou documento.</p></div>';
  list.querySelectorAll('[data-vault-reveal]').forEach(b=>b.addEventListener('click',()=>{vaultVisibleReferences.has(b.dataset.vaultReveal)?vaultVisibleReferences.delete(b.dataset.vaultReveal):vaultVisibleReferences.add(b.dataset.vaultReveal);renderVault();}));
  list.querySelectorAll('[data-vault-copy]').forEach(b=>b.addEventListener('click',async()=>{const item=travelVault.find(x=>x.id===b.dataset.vaultCopy);if(!item?.reference)return;try{await navigator.clipboard.writeText(item.reference);b.textContent='Copiado ✓';setTimeout(()=>renderVault(),900);}catch{openModalText('Não foi possível copiar','Selecione e copie o código manualmente.');}}));
  list.querySelectorAll('[data-vault-confirm]').forEach(b=>b.addEventListener('click',()=>{const item=travelVault.find(x=>x.id===b.dataset.vaultConfirm);if(item){item.status='confirmed';saveTravelVault();renderV18All();}}));
  list.querySelectorAll('[data-vault-upload]').forEach(input=>input.addEventListener('change',async()=>{const files=[...input.files];if(!files.length)return;try{showToast('Enviando anexo','Guardando o arquivo no espaço privado…','info');await window.tripzillaFiles?.upload?.('reservation',input.dataset.vaultUpload,files);renderVault();showToast('Anexo salvo',`${files.length} ${files.length===1?'arquivo enviado':'arquivos enviados'} para a nuvem.`,'success');}catch(err){showToast('Não foi possível anexar',err?.message||'Tente novamente.','error');}finally{input.value='';}}));
  list.querySelectorAll('[data-vault-file-open]').forEach(b=>b.addEventListener('click',async()=>{try{await window.tripzillaFiles?.open?.(b.dataset.vaultFileOpen);}catch(err){showToast('Não foi possível abrir',err?.message||'Tente novamente.','error');}}));
  list.querySelectorAll('[data-vault-file-delete]').forEach(b=>b.addEventListener('click',async()=>{if(!confirm('Excluir este anexo privado?'))return;try{await window.tripzillaFiles?.remove?.(b.dataset.vaultFileDelete);renderVault();showToast('Anexo excluído','O arquivo foi removido do armazenamento privado.','success');}catch(err){showToast('Não foi possível excluir',err?.message||'Tente novamente.','error');}}));
  list.querySelectorAll('[data-vault-delete]').forEach(b=>b.addEventListener('click',()=>{if(!confirm('Excluir este item da central?'))return;travelVault=travelVault.filter(x=>x.id!==b.dataset.vaultDelete);saveTravelVault();renderV18All();}));
}
function countdownV18(){const target=new Date(`${tripData.meta.startDate}T00:00:00-03:00`),now=new Date(),ms=Math.max(0,target-now),totalDays=Math.ceil(ms/86400000),months=Math.floor(totalDays/30),weeks=Math.floor((totalDays%30)/7),days=totalDays%7,hours=Math.max(0,Math.floor((ms%86400000)/3600000));return{totalDays,months,weeks,days,hours};}
function pretripDeadlines(){
  const start=tripData.meta?.startDate||new Date().toISOString().slice(0,10);
  const base=new Date(`${start}T12:00:00`);
  const iso=days=>{const d=new Date(base);d.setDate(d.getDate()-days);return d.toISOString().slice(0,10)};
  return[
    {date:iso(120),icon:'🎟️',title:'Ingressos prioritários',detail:'Revisar atrações com reserva antecipada.'},
    {date:iso(60),icon:'🛡️',title:'Seguro viagem',detail:'Contratar e salvar a apólice.'},
    {date:iso(20),icon:'▣',title:'Documentos de entrada',detail:'Revisar formulários e requisitos de imigração.'},
    {date:iso(7),icon:'📱',title:'Conectividade e dinheiro',detail:'Revisar internet, cartões e moeda local.'}
  ];
}
function renderPretrip(){
  const c=countdownV18();text('pretripMonths',c.months);text('pretripWeeks',c.weeks);text('pretripDays',c.days);text('pretripHours',c.hours);text('pretripCountdownText',c.totalDays?`Faltam ${c.totalDays} dias para o início do roteiro em ${dateLabel(tripData.meta.startDate)}.`:'A viagem já começou — aproveitem cada etapa!');
  let phase='Planejamento tranquilo',icon='🧭';if(c.totalDays<=7){phase='Semana do embarque';icon='✈️'}else if(c.totalDays<=30){phase='Ajustes finais';icon='🧳'}else if(c.totalDays<=90){phase='Reservas prioritárias';icon='🎟️'}else if(c.totalDays<=180){phase='Organização ativa';icon='🗓️'}text('pretripPhase',phase);text('pretripPhaseIcon',icon);
  const check=checklistData(),vaultPct=travelVault.length?Math.round(travelVault.filter(x=>['confirmed','completed'].includes(x.status)).length/travelVault.length*100):0;const score=Math.round(check.pct*.6+vaultPct*.3+10);text('pretripScore',`${score}%`);const ring=document.getElementById('pretripScoreRing');if(ring)ring.style.setProperty('--completed',score+'%');if(ring)ring.style.background=`conic-gradient(var(--red) 0 ${score}%, #eee5dd ${score}% 100%)`;text('pretripScoreTitle',score>=85?'Prontos para embarcar':score>=60?'Preparação bem encaminhada':score>=35?'Construindo a base':'Começando a organizar');text('pretripScoreText',`${check.done} de ${check.all} tarefas e ${travelVault.filter(x=>['confirmed','completed'].includes(x.status)).length} de ${travelVault.length} itens da central estão resolvidos.`);
  const tasks=Object.entries(CHECKLIST).flatMap(([group,items])=>items.map((label,index)=>({id:`${group}-${index}`,group,label,done:!!state.checklist[`${group}-${index}`]}))).filter(x=>!x.done).slice(0,6);const taskList=document.getElementById('pretripCriticalList');if(taskList)taskList.innerHTML=tasks.length?tasks.map(x=>`<label class="pretrip-task"><input type="checkbox" data-pretrip-check="${escapeHtml(x.id)}"><span><b>${escapeHtml(x.label)}</b><small>${escapeHtml(x.group)}</small></span><em>Pendente</em></label>`).join(''):'<div class="pretrip-empty">✓ Todas as tarefas do checklist foram concluídas.</div>';taskList?.querySelectorAll('[data-pretrip-check]').forEach(input=>input.addEventListener('change',()=>{state.checklist[input.dataset.pretripCheck]=input.checked;save();renderV18All();renderChecklist();renderHome();renderPlanning();}));
  const deadlines=document.getElementById('pretripDeadlineList');if(deadlines)deadlines.innerHTML=pretripDeadlines().map(item=>{const remaining=daysUntil(item.date);const urgency=remaining<0?'Prazo passado':remaining===0?'Hoje':`${remaining} dias`;return`<article class="pretrip-deadline"><time>${escapeHtml(new Date(`${item.date}T12:00:00`).toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}).replace('.',''))}</time><div><b>${item.icon} ${escapeHtml(item.title)}</b><small>${escapeHtml(item.detail)}</small></div><em>${escapeHtml(urgency)}</em></article>`;}).join('');
  const attention=vaultPendingItems().slice().sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')).slice(0,4),vaultList=document.getElementById('pretripVaultList');if(vaultList)vaultList.innerHTML=attention.length?attention.map(item=>`<article class="pretrip-vault-item"><span>${escapeHtml(V18_TYPE_ICON[item.type]||'•')}</span><div><b>${escapeHtml(item.title)}</b><small>${escapeHtml(vaultDateLabel(item.date))}</small></div><em>${escapeHtml(vaultStatusData(item.status)[0])}</em></article>`).join(''):'<div class="pretrip-empty">✓ Não há pendências na central de viagem.</div>';
  let gTitle='Uma etapa de cada vez',gText='Comece pelo que tem prazo e deixe o restante organizado para revisar depois.';if(c.totalDays<=30){gTitle='Hora dos detalhes finais';gText='Revise documentos, dinheiro, conectividade, roupas de inverno e os horários de aeroporto.'}else if(c.totalDays<=90){gTitle='Priorize ingressos e seguro';gText='Este é um bom momento para fechar as reservas que podem esgotar e organizar a proteção da viagem.'}else if(vaultPendingItems().length===0){gTitle='Planejamento sob controle';gText='Sua central não tem pendências. Continue acompanhando prazos e mantenha o backup atualizado.'}text('pretripGodzukiTitle',gTitle);text('pretripGodzukiText',gText);
}
function v18SpentYen(){return state.expenses.reduce((sum,item)=>sum+(Number(item.yen??item.value)||0),0);}
function summaryRoutePlaces(){return String(tripData.meta?.routeSummary||'').split(/\s*[→>]\s*/).map(x=>x.trim()).filter(Boolean);}
function summaryStats(){const prog=progressData(),check=checklistData(),vaultPct=travelVault.length?Math.round(travelVault.filter(x=>['confirmed','completed'].includes(x.status)).length/travelVault.length*100):0,collectionTotal=Object.values(state.collections).reduce((a,b)=>a+(Number(b)||0),0),memoryCount=companionMemories.length,journeyPct=Math.round((prog.pct+check.pct+vaultPct+Math.min(100,memoryCount*8)+Math.min(100,collectionTotal*4))/5);return{prog,check,vaultPct,collectionTotal,memoryCount,journeyPct,spent:v18SpentYen()};}
function summaryText(){const s=summaryStats(),fav=DAYS.slice().sort((a,b)=>b.acts.filter(x=>state.completed[x.id]).length-a.acts.filter(x=>state.completed[x.id]).length)[0];return`TRIPZILLA COMPANION — ${tripData.meta.title}\n${rangeLabel()}\nViajantes: ${tripData.meta.travelers}\n\nATIVIDADES: ${s.prog.done}/${s.prog.all}\nCHECKLIST: ${s.check.done}/${s.check.all}\nMEMÓRIAS: ${s.memoryCount}\nCOLEÇÕES: ${s.collectionTotal}\nGASTOS REGISTRADOS: ${fmtYen(s.spent)}\nROTA: ${summaryRoutePlaces().join(' → ')}\nDESTAQUE: ${fav&&fav.acts.some(x=>state.completed[x.id])?`Dia ${fav.id} — ${cleanTitle(fav.title)}`:'Ainda por descobrir'}\n\nCada selo marca um lugar. Cada memória transforma a viagem em história.`;}
function renderSummary(){
  const s=summaryStats();text('summaryDays',DAYS.length);text('summaryActivities',s.prog.done);text('summaryMemories',s.memoryCount);text('summaryCollections',s.collectionTotal);text('summarySpent',fmtYen(s.spent));text('summaryOverall',`${s.journeyPct}%`);text('summaryHeroText',s.journeyPct>=80?'A aventura está cheia de conquistas e lembranças prontas para guardar.':'Este é um resumo vivo: ele cresce conforme vocês concluem atividades e registram a viagem.');
  const rows=[['Atividades',s.prog.pct],['Checklist',s.check.pct],['Reservas e documentos',s.vaultPct],['Memórias',Math.min(100,s.memoryCount*8)],['Coleções',Math.min(100,s.collectionTotal*4)]],progress=document.getElementById('summaryProgressList');if(progress)progress.innerHTML=rows.map(([label,pct])=>`<div class="summary-progress-row"><b>${escapeHtml(label)}</b><div class="summary-progress-track"><i style="width:${pct}%"></i></div><span>${pct}%</span></div>`).join('');
  const chips=document.getElementById('summaryRouteChips');if(chips)chips.innerHTML=summaryRoutePlaces().map(x=>`<span>${escapeHtml(x)}</span>`).join('');
  const ranked=DAYS.map(d=>({day:d,done:d.acts.filter(x=>state.completed[x.id]).length})).sort((a,b)=>b.done-a.done),fav=ranked[0];text('summaryFavoriteDay',fav?.done?`Dia ${fav.day.id} · ${cleanTitle(fav.day.title)}`:'Ainda por descobrir');text('summaryFavoriteDayNote',fav?.done?`${fav.done} atividades concluídas neste dia.`:'Conclua atividades para revelar o destaque.');
  const memory=document.getElementById('summaryMemoryHighlights');if(memory)memory.innerHTML=s.memoryCount?companionMemories.slice().reverse().slice(0,3).map(m=>`<article class="summary-memory"><header><b>Dia ${escapeHtml(m.day)} ${escapeHtml(m.mood||'')}</b><small>${escapeHtml(new Date(m.createdAt).toLocaleDateString('pt-BR'))}</small></header><p>${escapeHtml(m.text||'Memória registrada com foto.')}</p></article>`).join(''):'<div class="vault-empty"><b>Nenhuma memória ainda.</b><p>Use o diário de bordo para começar a construir este resumo.</p></div>';
}
function renderV18Home(){const c=countdownV18(),s=summaryStats();text('homeV18Countdown',`${c.totalDays} dias`);text('homeV18VaultPending',`${vaultPendingItems().length} ${vaultPendingItems().length===1?'pendência':'pendências'}`);text('homeV18SummaryProgress',`${s.journeyPct}%`);}
function renderV18All(){renderV18Home();renderPretrip();renderVault();renderSummary();}
const navigateV18Base=navigate;navigate=function(view){navigateV18Base(view);if(view==='pretrip')renderPretrip();if(view==='vault')renderVault();if(view==='summary')renderSummary();};
const renderAllV18Base=renderAll;renderAll=function(){renderAllV18Base();renderV18All();};
document.getElementById('vaultForm')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const item={id:crypto.randomUUID?crypto.randomUUID():`vault-${Date.now()}`,title:document.getElementById('vaultTitle').value.trim(),type:document.getElementById('vaultType').value,status:document.getElementById('vaultStatus').value,date:document.getElementById('vaultDate').value,reference:document.getElementById('vaultReference').value.trim(),link:document.getElementById('vaultLink').value.trim(),notes:document.getElementById('vaultNotes').value.trim(),createdAt:new Date().toISOString(),files:[]};
  const files=[...(document.getElementById('vaultFiles')?.files||[])];
  travelVault.push(item);saveTravelVault();e.target.reset();renderV18All();
  if(files.length){
    if(!window.tripzillaFiles?.ready?.()){showToast('Item salvo','Entre na nuvem e conecte-se para enviar os anexos.','warning');return;}
    try{showToast('Enviando anexos','Guardando os arquivos no espaço privado…','info');item.files=await window.tripzillaFiles.upload('reservation',item.id,files);renderVault();showToast('Item e anexos salvos',`${files.length} ${files.length===1?'arquivo enviado':'arquivos enviados'} com acesso privado.`,'success');}
    catch(err){showToast('Item salvo, anexo pendente',err?.message||'Não foi possível enviar o arquivo agora.','warning');}
  }
});
document.getElementById('vaultFilters')?.addEventListener('click',e=>{const b=e.target.closest('[data-vault-filter]');if(!b)return;vaultFilter=b.dataset.vaultFilter;renderVault();});
document.getElementById('vaultExport')?.addEventListener('click',()=>downloadJson({appVersion:'2.0.0-beta6',exportedAt:new Date().toISOString(),items:travelVault},'tripzilla-central-reservas-documentos.json'));
document.getElementById('summaryExport')?.addEventListener('click',()=>{const blob=new Blob([summaryText()],{type:'text/plain;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='tripzilla-resumo-viagem.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500);});
document.getElementById('summaryCopy')?.addEventListener('click',async e=>{try{await navigator.clipboard.writeText(summaryText());e.currentTarget.textContent='Copiado ✓';setTimeout(()=>e.currentTarget.textContent='Copiar texto',1200);}catch{openModalText('Não foi possível copiar','Baixe o resumo em arquivo de texto.');}});


/* v1.9.25 — estabilidade, backup automático e feedback */
let appToastTimer=null,autoBackupTimer=null;
function showToast(title,message='',type='info'){
  const toast=document.getElementById('appToast');if(!toast)return;
  const icons={success:'✓',error:'!',warning:'!',info:'i'};
  document.getElementById('appToastTitle').textContent=title;
  document.getElementById('appToastText').textContent=message;
  const icon=toast.querySelector('.app-toast-icon');if(icon)icon.textContent=icons[type]||'i';
  toast.className=`app-toast show ${type}`;
  clearTimeout(appToastTimer);appToastTimer=setTimeout(()=>toast.classList.remove('show'),3600);
}
function updateConnectionStatus(){
  const banner=document.getElementById('connectionStatus');if(!banner)return;
  const offline=!navigator.onLine;banner.classList.toggle('hidden',!offline);
  if(offline)showToast('Modo offline','O roteiro salvo continua disponível neste dispositivo.','warning');
}
function compactMemoryForSnapshot(memory){return {...memory,photos:[]};}
function buildBackupPayload(compact=false){
  return {appVersion:APP_VERSION,exportedAt:new Date().toISOString(),tripData:deepClone(tripData),completed:deepClone(state.completed),checklist:deepClone(state.checklist),expenses:deepClone(state.expenses),rate:state.rate,collections:deepClone(state.collections),activeDay:state.activeDay,vault:deepClone(travelVault),memories:compact?companionMemories.map(compactMemoryForSnapshot):deepClone(companionMemories),settings:deepClone(uiSettings)};
}
function backupHash(payload){const {exportedAt,...stable}=payload;const source=JSON.stringify(stable);let hash=2166136261;for(let i=0;i<source.length;i++){hash^=source.charCodeAt(i);hash=Math.imul(hash,16777619);}return (hash>>>0).toString(16);}
function readAutoBackups(){try{const items=JSON.parse(storage.getItem(AUTO_BACKUP_KEY)||'[]');return Array.isArray(items)?items:[];}catch{return[];}}
function renderAutoBackupStatus(){
  const backups=readAutoBackups(),latest=backups[0];
  const status=document.getElementById('autoBackupStatus'),time=document.getElementById('autoBackupTime'),restore=document.getElementById('restoreSnapshotBtn');
  if(status)status.textContent=latest?`${backups.length} ${backups.length===1?'snapshot disponível':'snapshots disponíveis'}`:'Nenhum snapshot criado ainda';
  if(time)time.textContent=latest?`Último: ${new Date(latest.createdAt).toLocaleString('pt-BR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})} · ${latest.reason||'automático'}`:'Salvo somente neste navegador';
  if(restore)restore.disabled=!latest;
}
function createAutoBackup(reason='automático',force=false){
  try{
    const payload=buildBackupPayload(true),hash=backupHash(payload),backups=readAutoBackups();
    if(!force&&backups[0]?.hash===hash){renderAutoBackupStatus();return backups[0];}
    backups.unshift({id:`snapshot-${Date.now()}`,createdAt:new Date().toISOString(),reason,hash,payload});
    storage.setItem(AUTO_BACKUP_KEY,JSON.stringify(backups.slice(0,MAX_AUTO_BACKUPS)));
    renderAutoBackupStatus();return backups[0];
  }catch(error){console.warn('Auto backup indisponível',error);return null;}
}
function scheduleAutoBackup(reason='automático'){clearTimeout(autoBackupTimer);autoBackupTimer=setTimeout(()=>createAutoBackup(reason),900);}
function restoreBackupPayload(data){
  if(!data||typeof data!=='object')throw new Error('Formato de backup inválido.');
  if(data.tripData){tripData=ensureTripDataDefaults(deepClone(data.tripData));persistTripData();}
  state.completed=data.completed&&typeof data.completed==='object'?data.completed:{};
  state.checklist=data.checklist&&typeof data.checklist==='object'?data.checklist:{};
  state.expenses=Array.isArray(data.expenses)?data.expenses:[];
  state.rate=Math.max(1,Number(data.rate)||Number(tripData.budgetSettings?.exchangeRate)||31.5);
  state.collections=data.collections&&typeof data.collections==='object'?data.collections:{stamps:0,goshuin:0,manholes:0,stations:0,castles:0,onsen:0};
  state.activeDay=Number(data.activeDay)||DAYS[0]?.id||1;
  if(Array.isArray(data.vault)){travelVault=data.vault;storage.setItem(V18_VAULT_KEY,JSON.stringify(travelVault));}
  if(Array.isArray(data.memories)){companionMemories=data.memories;storage.setItem(COMPANION_MEMORY_KEY,JSON.stringify(companionMemories));}
  if(data.settings&&typeof data.settings==='object'){uiSettings={...DEFAULT_UI_SETTINGS,...data.settings};storage.setItem(SETTINGS_STORAGE_KEY,JSON.stringify(uiSettings));applyUiSettings();}
  save();syncDataReferences();renderAll();renderEditor();renderV18All();renderMemories();renderCompanionExpenses();renderAutoBackupStatus();
}
function exportFullBackup(){downloadJson(buildBackupPayload(false),'tripzilla-japao-2027-backup-completo.json');}
function restoreLatestSnapshot(){const latest=readAutoBackups()[0];if(!latest)return showToast('Nenhum snapshot','Crie um backup automático antes de restaurar.','warning');if(!confirm(`Restaurar o snapshot de ${new Date(latest.createdAt).toLocaleString('pt-BR')}?`))return;createAutoBackup('antes de restaurar snapshot',true);restoreBackupPayload(latest.payload);showToast('Snapshot restaurado','O estado anterior foi recuperado.','success');}
function resetDataScope(scope){
  const labels={progress:'o progresso e as coleções',checklist:'o checklist',expenses:'todos os gastos',memories:'todas as memórias locais',vault:'a central de reservas',route:'o roteiro e o planejamento'};
  if(!labels[scope])return;const warning=scope==='memories'?'\n\nAtenção: fotos não entram nos snapshots automáticos. Exporte um backup completo antes de apagar o diário.':'';if(!confirm(`Tem certeza que deseja restaurar ${labels[scope]}?${warning}`))return;
  createAutoBackup(`antes de limpar ${scope}`,true);
  if(scope==='progress'){state.completed={};state.collections={stamps:0,goshuin:0,manholes:0,stations:0,castles:0,onsen:0};save();}
  if(scope==='checklist'){state.checklist={};save();}
  if(scope==='expenses'){state.expenses=[];save();}
  if(scope==='memories'){companionMemories=[];pendingMemoryPhotos=[];storage.setItem(COMPANION_MEMORY_KEY,'[]');scheduleAutoBackup('memórias limpas');}
  if(scope==='vault'){travelVault=deepClone(V18_VAULT_SEED);saveTravelVault();}
  if(scope==='route'){tripData=ensureTripDataDefaults(deepClone(window.TRIPZILLA_DEFAULT_DATA));persistTripData();editorDayIndex=0;}
  syncDataReferences();renderAll();renderEditor();renderV18All();renderMemories();renderCompanionExpenses();showToast('Área restaurada',`${labels[scope][0].toUpperCase()+labels[scope].slice(1)} foi restaurado com segurança.`,'success');
}
document.getElementById('createSnapshotBtn')?.addEventListener('click',()=>{createAutoBackup('manual',true);showToast('Snapshot criado','Uma cópia local foi guardada neste navegador.','success');});
document.getElementById('restoreSnapshotBtn')?.addEventListener('click',restoreLatestSnapshot);
document.querySelectorAll('[data-reset-scope]').forEach(button=>button.addEventListener('click',()=>resetDataScope(button.dataset.resetScope)));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')createAutoBackup('fechamento automático');});
window.addEventListener('beforeunload',()=>createAutoBackup('fechamento automático'));
updateConnectionStatus();renderAutoBackupStatus();setTimeout(()=>createAutoBackup('inicialização'),1200);

renderV18All();

window.addEventListener('tripzilla-files-updated',()=>{try{renderVault();renderMemories();}catch{}});
