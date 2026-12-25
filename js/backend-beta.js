(() => {
  'use strict';

  const cfg = window.TRIPZILLA_RUNTIME_CONFIG || {};
  const el=id=>document.getElementById(id), msg=t=>el('loginMsg').textContent=t;
  if(!el('loginForm'))return location.reload();
  el('loginForm').onsubmit=e=>e.preventDefault();
  if(!cfg.supabaseUrl||!cfg.supabasePublishableKey||!window.supabase?.createClient)return msg('Sem conexão com o login. Recarregue a página.');
  const cloud = window.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  window.tripzillaCloud = cloud;

  const SYNC_POLL_MS = 1400;
  const SYNC_DEBOUNCE_MS = 1800;
  const CLIENT_ID_KEY = 'tripzilla_cloud_client_id';
  const TRIP_ID_KEY = 'tripzilla_cloud_trip_id';
  const PRIVATE_BUCKET = 'tripzilla-private';
  const PRIVATE_FILE_MAX = 20 * 1024 * 1024;
  const PRIVATE_FILE_TYPES = new Set(['application/pdf','image/jpeg','image/png','image/webp','image/heic','image/heif']);
  let activeTripId = null;
  let privateFileRows = [];


  let session = null;
  let panel = null;
  let statusEl = null;
  let syncTimer = null;
  let syncInFlight = false;
  let syncQueued = false;
  let pendingOffline = false;
  let applyingRemote = false;
  let syncReady = false;
  let serverUpdatedAt = null;
  let baselineFingerprint = '';
  let clientId = localStorage.getItem(CLIENT_ID_KEY);
  if (!clientId) {
    clientId = (crypto.randomUUID?.() || `client-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    localStorage.setItem(CLIENT_ID_KEY, clientId);
  }

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const isoNow = () => new Date().toISOString();
  const finite = (v, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;

  function styles(){
    if(document.getElementById('tripzillaCloudStyles')) return;
    const s=document.createElement('style');
    s.id='tripzillaCloudStyles';
    s.textContent=`
      .tripzilla-cloud-btn{margin-left:auto;border:1px solid rgba(120,120,120,.25);background:rgba(255,255,255,.65);border-radius:999px;padding:7px 11px;font:600 12px/1.1 inherit;cursor:pointer;color:inherit;white-space:nowrap;transition:.2s ease}
      .tripzilla-cloud-btn[data-sync="saving"]{opacity:.8}.tripzilla-cloud-btn[data-sync="offline"]{border-style:dashed}.tripzilla-cloud-btn[data-sync="error"]{border-color:#c64040;color:#c64040}
      html[data-theme="dark"] .tripzilla-cloud-btn{background:#172233;border-color:#34465d;color:#eaf2ff}
      .tripzilla-cloud-backdrop{position:fixed;inset:0;background:rgba(8,15,25,.52);z-index:10020;display:flex;align-items:center;justify-content:center;padding:20px}
      .tripzilla-cloud-panel{width:min(460px,100%);max-height:88vh;overflow:auto;background:var(--surface,#fff);color:var(--text,#1b1d22);border-radius:24px;padding:24px;box-shadow:0 30px 80px rgba(0,0,0,.28)}
      html[data-theme="dark"] .tripzilla-cloud-panel{background:#111b28;color:#f4f7fb;border:1px solid #2a3a50}
      .tripzilla-cloud-panel h2{margin:0 0 6px;font-size:22px}.tripzilla-cloud-panel p{line-height:1.45}.tripzilla-cloud-panel label{display:block;font-size:12px;font-weight:700;margin:14px 0 6px}.tripzilla-cloud-panel input{width:100%;box-sizing:border-box;border:1px solid #ccd2da;border-radius:12px;padding:12px 13px;font:inherit;background:transparent;color:inherit}
      .tripzilla-cloud-actions{display:grid;gap:9px;margin-top:16px}.tripzilla-cloud-actions button{border:0;border-radius:12px;padding:12px 14px;font:700 14px inherit;cursor:pointer}.tripzilla-cloud-primary{background:#c94b4b;color:white}.tripzilla-cloud-secondary{background:#edf0f4;color:#253247}.tripzilla-cloud-danger{background:transparent!important;color:#b84040;border:1px solid #d8a3a3!important}
      html[data-theme="dark"] .tripzilla-cloud-secondary{background:#243246;color:#f3f7ff}.tripzilla-cloud-status{min-height:18px;margin-top:12px;font-size:12px}.tripzilla-cloud-ok{color:#23865f}.tripzilla-cloud-error{color:#c64040}.tripzilla-cloud-close{float:right;border:0;background:transparent;color:inherit;font-size:22px;cursor:pointer}.tripzilla-cloud-meta{font-size:12px;opacity:.7}
    `;
    document.head.appendChild(s);
  }

  function setButtonState(state='idle', detail=''){
    let b=document.getElementById('tripzillaCloudBtn');
    if(!b){
      const host=document.querySelector('.traveler-profile')||document.querySelector('.desktop-topbar-actions')||document.body;
      b=document.createElement('button'); b.id='tripzillaCloudBtn'; b.className='tripzilla-cloud-btn'; b.type='button'; b.onclick=open;
      host.appendChild(b);
    }

    let mb=document.getElementById('tripzillaCloudBtnMobile');
    if(!mb){
      const firstNav=document.querySelector('.desktop-sidebar .sidebar-nav');
      if(firstNav){
        mb=document.createElement('button');
        mb.id='tripzillaCloudBtnMobile';
        mb.className='tripzilla-cloud-btn tripzilla-cloud-btn-mobile';
        mb.type='button';
        mb.onclick=()=>{
          document.body.classList.remove('mobile-nav-open');
          const overlay=document.getElementById('mobileNavBackdrop');
          if(overlay)overlay.hidden=true;
          document.getElementById('mobileMenuBtn')?.setAttribute('aria-expanded','false');
          open();
        };
        firstNav.parentNode.insertBefore(mb,firstNav);
      }
    }

    const labels={saving:'☁ Salvando…',saved:'☁ Salvo ✓',offline:'☁ Offline',error:'☁ Erro',conflict:'☁ Conflito',loading:'☁ Carregando…'};
    const label=session?.user?(labels[state]||'☁ Nuvem ✓'):'☁ Entrar';
    const title=session?.user?(detail||session.user.email||'Tripzilla na nuvem'):'Entrar no Tripzilla';
    [b,mb].filter(Boolean).forEach(btn=>{btn.dataset.sync=state;btn.textContent=label;btn.title=title;});
  }

  function setStatus(msg,type=''){
    if(!statusEl)return;
    statusEl.textContent=msg||'';
    statusEl.className=`tripzilla-cloud-status ${type==='ok'?'tripzilla-cloud-ok':type==='error'?'tripzilla-cloud-error':''}`;
  }
  function close(){panel?.remove();panel=null}
  function open(){
    close(); panel=document.createElement('div'); panel.className='tripzilla-cloud-backdrop'; panel.onclick=e=>{if(e.target===panel)close()};
    const box=document.createElement('section'); box.className='tripzilla-cloud-panel'; panel.appendChild(box); document.body.appendChild(panel); renderPanel(box);
  }
  function renderPanel(box){
    if(session?.user){
      const cloudState=document.getElementById('tripzillaCloudBtn')?.textContent||'☁ Nuvem';
      box.innerHTML=`<button class="tripzilla-cloud-close" type="button">×</button><h2>☁ Tripzilla na nuvem</h2><p>Conectado como <b>${esc(session.user.email)}</b>.</p><p>Sincronização bidirecional ativa. Alterações locais são enviadas ao Supabase automaticamente.</p><p class="tripzilla-cloud-meta">Estado atual: <b>${esc(cloudState)}</b></p><div class="tripzilla-cloud-actions"><button class="tripzilla-cloud-primary" id="cloudReload">Recarregar da nuvem</button><button class="tripzilla-cloud-secondary" id="cloudSaveNow">Salvar agora</button><button class="tripzilla-cloud-danger" id="setPassword">Definir senha</button><button class="tripzilla-cloud-danger" id="cloudSignOut">Sair da conta</button></div><p id="cloudStatus" class="tripzilla-cloud-status"></p>`;
      statusEl=box.querySelector('#cloudStatus'); box.querySelector('.tripzilla-cloud-close').onclick=close;
      box.querySelector('#cloudReload').onclick=()=>loadCloudTrip(true);
      box.querySelector('#cloudSaveNow').onclick=()=>queueCloudSave(true);
      box.querySelector('#setPassword').onclick=()=>{close();passwordDialog()};box.querySelector('#cloudSignOut').onclick=()=>cloud.auth.signOut();
    }else{
      close();el('loginEmail').focus()
    }
  }
  const redirectTo=location.origin+location.pathname, pw=el('loginPassword'), form=el('loginForm')
  let mode='login'
  function change(m){
    mode=m;pw.value='';pw.disabled=m==='reset';el('pwLabel').hidden=pw.disabled
    pw.autocomplete=m==='signup'?'new-password':'current-password'
    pw.minLength=m==='signup'?10:1
    el('loginGo').textContent={login:'Entrar →',signup:'Criar conta →',reset:'Enviar recuperação'}[m]
    el('signupMode').textContent=m==='login'?'Criar conta':'Voltar para entrar'
    el('forgotMode').hidden=m!=='login'
    msg({login:'A sessão fica ativa neste dispositivo até você sair.',signup:'Use o e-mail autorizado e uma senha de pelo menos 10 caracteres. Confirme seu e-mail uma vez.',reset:'Você receberá um e-mail para definir outra senha.'}[m])
  }
  change(mode)
  el('signupMode').onclick=()=>change(mode==='login'?'signup':'login')
  el('forgotMode').onclick=()=>change('reset')
  fetch(cfg.supabaseUrl+'/auth/v1/settings',{headers:{apikey:cfg.supabasePublishableKey}})
    .then(r=>r.json()).then(v=>el('googleLogin').hidden=!v.external?.google).catch(()=>{})
  el('googleLogin').onclick=async()=>{
    try{const {error}=await cloud.auth.signInWithOAuth({provider:'google',options:{redirectTo,queryParams:{prompt:'select_account'}}});if(error)throw error}
    catch{msg('Não foi possível abrir o Google. Tente entrar com senha.')}
  }
  if(/error=/.test(location.hash+location.search))msg('A entrada não foi concluída. Confira a conta ou solicite outra recuperação.')
  form.onsubmit=async e=>{
    e.preventDefault()
    const email=el('loginEmail').value.trim(),password=pw.value, m=mode
    const buttons=document.querySelectorAll('#privateEntry button')
    buttons.forEach(b=>b.disabled=true);msg('Aguarde…')
    try{
      const {error,data}=await (m==='login'?cloud.auth.signInWithPassword({email,password}):m==='signup'?cloud.auth.signUp({email,password,options:{emailRedirectTo:redirectTo}}):cloud.auth.resetPasswordForEmail(email,{redirectTo}))
      if(error)throw error
      change('login')
      if(!data?.session)msg(m==='signup'?'Se o cadastro estiver disponível, confira o e-mail para confirmar a conta.':'Se a conta existir, confira seu e-mail.')
    }catch(err){msg(err.status===429?'Muitas tentativas. Aguarde alguns minutos.':m==='login'?'Confira o e-mail e a senha ou use a recuperação.':'Não foi possível concluir. Verifique o endereço autorizado e tente novamente.')}
    finally{buttons.forEach(b=>b.disabled=false)}
  }
  function passwordDialog(){
    el('changePassword').reset();el('changePassword').querySelector('p').textContent='Use pelo menos 10 caracteres.'
    el('pwDialog').showModal()
  }
  el('cancelPassword').onclick=()=>el('pwDialog').close()
  el('changePassword').onsubmit=async e=>{
    e.preventDefault()
    const label=e.target.querySelector('p')
    try{
      const {error}=await cloud.auth.updateUser({password:el('nextPassword').value})
      if(error)throw error
      e.target.reset();label.textContent='Senha salva. Já pode fechar.'
    }catch{label.textContent='Não foi possível salvar. Entre novamente ou solicite outra recuperação.'}
  }
  function weekday(iso){if(!iso)return'';return new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR',{weekday:'short'}).replace('.','')}
  function shortDate(iso){if(!iso)return'';const [y,m,d]=iso.split('-');return `${d}/${m}`}
  function normalizeDate(value,year){
    if(!value)return null; const s=String(value).trim(); if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;
    const m=s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/); if(!m)return null;
    return `${m[3]||year}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`;
  }
  function reservationsSummary(rows){
    const groups={}; for(const r of rows){const k=r.type||'Outro';groups[k]=(groups[k]||0)+1}
    return{total:rows.length,categories:Object.entries(groups).map(([label,count])=>({icon:label==='Voo'?'✈':label==='Hotel'?'▰':'◆',label,count})),priorities:rows.filter(r=>!['confirmed','completed','cancelled'].includes(r.status)).slice(0,3).map(r=>({icon:'◆',name:r.title,detail:r.reservation_date||'Sem data',status:r.status||'Pendente'}))};
  }

  function buildSnapshot(){
    if(typeof tripData==='undefined'||typeof state==='undefined'||typeof travelVault==='undefined') return null;
    const year=Number(String(tripData.meta?.startDate||'').slice(0,4))||new Date().getFullYear();
    const days=(Array.isArray(tripData.days)?tripData.days:[]).map((d,di)=>({
      day_number:Number(d.id)||di+1,
      date:normalizeDate(d.date,year), title:d.title||`Dia ${di+1}`, subtitle:d.sub||d.subtitle||null,
      region:d.region||null, hotel:d.hotel||null, transport:d.transport||null,
      estimated_cost_jpy:Math.max(0,finite(d.cost??d.estimatedCost)), holiday:d.holiday||null, tip:d.tip||null, sort_order:di,
      metadata:{source_day_id:d.id,photo:d.photo||null,wd:d.wd||null},
      items:(Array.isArray(d.acts)?d.acts:[]).map((a,ai)=>({
        title:a.t||a.title||a.label||a.name||String(a), details:a.details||a.note||a.description||null,
        item_type:a.type||'activity', optional:Boolean(a.opt??a.optional), completed:Boolean(state.completed?.[a.id]),
        location_name:a.location||a.place||null, estimated_cost_jpy:Math.max(0,finite(a.cost)), sort_order:ai,
        metadata:{source_id:a.id||null}
      }))
    }));
    const checklist=[];
    Object.entries(typeof CHECKLIST!=='undefined'?CHECKLIST:(tripData.checklist||{})).forEach(([group,items])=>(Array.isArray(items)?items:[]).forEach((label,i)=>checklist.push({group_name:group,label:String(label),completed:Boolean(state.checklist?.[`${group}-${i}`]),sort_order:i,metadata:{source_key:`${group}-${i}`}})));
    const reservations=(Array.isArray(travelVault)?travelVault:[]).map(v=>({title:v.title||'Reserva',type:v.type||'other',status:['planned','pending','confirmed','completed','cancelled'].includes(v.status)?v.status:'pending',reservation_date:normalizeDate(v.date,year),provider:v.provider||null,reference:v.reference||null,notes:v.notes||null,link:v.link||null,amount:v.amount==null?null:finite(v.amount),currency:v.currency||null,metadata:{source_id:v.id||null}}));
    const expenses=(Array.isArray(state.expenses)?state.expenses:[]).map(e=>({category:e.category||e.type||'other',description:e.desc||e.description||e.title||e.name||'Gasto',amount:Math.max(0,finite(e.yen??e.value??e.amount)),currency:e.currency||'JPY',amount_jpy:Math.max(0,finite(e.yen??e.value??e.amount)),expense_date:normalizeDate(e.date,year)||tripData.meta?.startDate||new Date().toISOString().slice(0,10),notes:e.notes||null,metadata:{source_id:e.id||null}}));
    const collections=Object.entries(state.collections||{}).map(([type,quantity])=>({collection_type:type,title:type,quantity:Math.max(0,finite(quantity)),metadata:{}}));
    const memories=(typeof companionMemories!=='undefined'&&Array.isArray(companionMemories)?companionMemories:[]).map(m=>({day_number:finite(m.day,null),text:m.text||null,mood:m.mood||null,created_at:m.createdAt||isoNow(),metadata:{source_id:m.id||null,photo_count:Array.isArray(m.photos)?m.photos.length:0}}));
    return {
      trip:{title:tripData.meta?.title||'Minha viagem',destination_country:tripData.meta?.countryCode||'JP',start_date:tripData.meta?.startDate||null,end_date:tripData.meta?.endDate||null,timezone:'Asia/Tokyo',currency:'JPY',status:'planning',metadata:{travelers:tripData.meta?.travelers||'',intro:tripData.meta?.intro||'',godzukiTip:tripData.meta?.godzukiTip||'',nextAction:tripData.meta?.nextAction||'',nextActionNote:tripData.meta?.nextActionNote||'',routeSummary:tripData.meta?.routeSummary||'',flights:tripData.flights||{},budget:tripData.budget||[],budgetSettings:tripData.budgetSettings||{},map:tripData.map||{hotels:[],discoveries:[]},rate:finite(state.rate,31.5),albumDays:tripData.meta.albumDays||[],sync_client_id:clientId}},
      days,reservations,checklist,expenses,collections,memories,
      settings:{language:uiSettings?.language||'pt-BR',currency:uiSettings?.currency||'JPY',theme:['light','dark','system'].includes(uiSettings?.theme)?uiSettings.theme:'system',mascot_mode:['auto','manual'].includes(uiSettings?.mascotMode)?uiSettings.mascotMode:'auto',notifications:uiSettings?.notifications!==false,motion:uiSettings?.motion!==false,metadata:{last_sync_client:clientId}}
    };
  }

  function fingerprint(snapshot){
    if(!snapshot)return''; const s=JSON.stringify(snapshot); let h=2166136261;
    for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)} return (h>>>0).toString(16);
  }

  function safePathPart(value){
    return String(value??'item').normalize('NFKD').replace(/[^\w.-]+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,80)||'item';
  }
  function fileKindIcon(row){
    return row?.mime_type==='application/pdf'?'📄':'🖼️';
  }
  async function signedPrivateUrl(row, expiresIn=900){
    if(!row?.storage_path||!session?.user)return '';
    const {data,error}=await cloud.storage.from(PRIVATE_BUCKET).createSignedUrl(row.storage_path,expiresIn);
    if(error)throw error;
    return data?.signedUrl||'';
  }
  function filesFor(entityType,sourceId){
    return privateFileRows.filter(row=>row.entity_type===entityType&&String(row.entity_source_id)===String(sourceId));
  }
  async function refreshPrivateFiles(){
    if(!activeTripId||!session?.user){privateFileRows=[];return []}
    const {data,error}=await cloud.from('trip_files').select('*').eq('trip_id',activeTripId).order('created_at');
    if(error)throw error;
    privateFileRows=data||[];
    window.dispatchEvent(new CustomEvent('tripzilla-files-updated'));
    return privateFileRows;
  }
  async function uploadPrivateFiles(entityType,sourceId,files){
    if(!session?.user||!activeTripId)throw new Error('Entre na sua conta antes de enviar arquivos.');
    if(!navigator.onLine)throw new Error('Você está offline. Conecte-se para enviar arquivos.');
    if(!['reservation','memory'].includes(entityType))throw new Error('Tipo de anexo inválido.');
    const selected=[...(files||[])];
    if(!selected.length)return [];
    const uploaded=[];
    for(const file of selected){
      const mime=String(file.type||'').toLowerCase();
      if(!PRIVATE_FILE_TYPES.has(mime))throw new Error(`Formato não permitido: ${file.name}`);
      if(file.size>PRIVATE_FILE_MAX)throw new Error(`${file.name} ultrapassa o limite de 20 MB.`);
      const uuid=crypto.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const path=`${activeTripId}/${entityType}/${safePathPart(sourceId)}/${uuid}-${safePathPart(file.name)}`;
      const {error:upErr}=await cloud.storage.from(PRIVATE_BUCKET).upload(path,file,{cacheControl:'3600',upsert:false,contentType:mime});
      if(upErr)throw upErr;
      const {data:row,error:rowErr}=await cloud.from('trip_files').insert({
        trip_id:activeTripId,
        entity_type:entityType,
        entity_source_id:String(sourceId),
        storage_path:path,
        file_name:file.name,
        mime_type:mime,
        size_bytes:file.size,
        uploaded_by:session.user.id
      }).select('*').single();
      if(rowErr){
        await cloud.storage.from(PRIVATE_BUCKET).remove([path]).catch(()=>{});
        throw rowErr;
      }
      privateFileRows.push(row);
      uploaded.push(row);
    }
    window.dispatchEvent(new CustomEvent('tripzilla-files-updated'));
    return uploaded;
  }
  async function openPrivateFile(fileId){
    const row=privateFileRows.find(x=>x.id===fileId);
    if(!row)throw new Error('Arquivo não encontrado.');
    const url=await signedPrivateUrl(row,300);
    if(!url)throw new Error('Não foi possível gerar o acesso temporário.');
    window.open(url,'_blank','noopener');
  }
  async function deletePrivateFile(fileId){
    const row=privateFileRows.find(x=>x.id===fileId);
    if(!row)return;
    const {error:storageError}=await cloud.storage.from(PRIVATE_BUCKET).remove([row.storage_path]);
    if(storageError)throw storageError;
    const {error:dbError}=await cloud.from('trip_files').delete().eq('id',row.id);
    if(dbError)throw dbError;
    privateFileRows=privateFileRows.filter(x=>x.id!==row.id);
    window.dispatchEvent(new CustomEvent('tripzilla-files-updated'));
  }
  async function previewRows(rows){
    return Promise.all((rows||[]).map(async row=>({...row,_signedUrl:await signedPrivateUrl(row,3600).catch(()=>''),_icon:fileKindIcon(row)})));
  }
  window.tripzillaFiles={
    ready:()=>Boolean(session?.user&&activeTripId),
    list:(entityType,sourceId)=>filesFor(entityType,sourceId).map(x=>({...x,_icon:fileKindIcon(x)})),
    upload:uploadPrivateFiles,
    open:openPrivateFile,
    remove:deletePrivateFile,
    refresh:refreshPrivateFiles,
    signedUrl:signedPrivateUrl,
    previews:previewRows
  };

  let checking=false
  function safeToRefresh(){
    return syncReady && !applyingRemote && !syncInFlight && !pendingOffline && !document.hidden &&
      !document.activeElement?.matches('input,textarea,select,[contenteditable],iframe') &&
      !document.querySelector('dialog[open],.modal.open,.tripzilla-cloud-backdrop') &&
      fingerprint(buildSnapshot())===baselineFingerprint
  }
  async function refreshShared(){
    if(checking||!navigator.onLine||!activeTripId||!safeToRefresh())return
    checking=true
    const id=activeTripId
    try{
      const {data,error}=await cloud.from('trips').select('updated_at').eq('id',id).maybeSingle()
      if(!error&&data?.updated_at&&id===activeTripId&&data.updated_at!==serverUpdatedAt&&safeToRefresh())
        await loadCloudTrip(false,true)
    }finally{checking=false}
  }
  setInterval(refreshShared,7000)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshShared()})
  window.addEventListener('online',refreshShared)
  async function loadCloudTrip(showStatus=false,background=false){
    if(!session?.user)return;
    let ownsLoad=!background;const loadingUser=session.user.id, previousVersion=serverUpdatedAt;
    if(!background){applyingRemote=true; syncReady=false; setButtonState('loading')}
    try{
      if(showStatus)setStatus('Carregando dados privados…');
      const saved=localStorage.getItem(TRIP_ID_KEY);
      const {data:trips,error:te}=await cloud.from('trips').select('*').order('created_at',{ascending:false}).limit(20); if(te)throw te;
      const trip=(trips||[]).find(t=>t.id===saved)||(trips||[])[0];
      if(!trip){ if(showStatus)setStatus('Sua conta está pronta. A viagem ainda será migrada para a nuvem.','ok'); setButtonState('saved'); return; }

      const [daysR,itemsR,resR,checkR,expR,colR,memR,setR,fileR]=await Promise.all([
        cloud.from('itinerary_days').select('*').eq('trip_id',trip.id).order('sort_order'),
        cloud.from('itinerary_items').select('*').eq('trip_id',trip.id).order('sort_order'),
        cloud.from('reservations').select('*').eq('trip_id',trip.id),
        cloud.from('checklist_items').select('*').eq('trip_id',trip.id).order('group_name').order('sort_order'),
        cloud.from('expenses').select('*').eq('trip_id',trip.id).order('expense_date'),
        cloud.from('collections').select('*').eq('trip_id',trip.id),
        cloud.from('memories').select('*').eq('trip_id',trip.id).order('created_at'),
        cloud.from('app_settings').select('*').eq('user_id',session.user.id).maybeSingle(),
        cloud.from('trip_files').select('*').eq('trip_id',trip.id).order('created_at')
      ]);
      if(session?.user?.id!==loadingUser)return;for(const r of [daysR,itemsR,resR,checkR,expR,colR,memR,setR,fileR])if(r.error)throw r.error;
      if(background){
        if(previousVersion!==serverUpdatedAt||trip.id!==activeTripId||!safeToRefresh())return
        ownsLoad=true;applyingRemote=true;syncReady=false
      }
      localStorage.setItem(TRIP_ID_KEY,trip.id); serverUpdatedAt=trip.updated_at;
      activeTripId=trip.id; privateFileRows=fileR.data||[];
      const itemsByDay=new Map(); for(const it of itemsR.data||[]){if(!itemsByDay.has(it.day_id))itemsByDay.set(it.day_id,[]);itemsByDay.get(it.day_id).push(it)}
      const days=(daysR.data||[]).map(d=>({id:d.day_number,date:shortDate(d.date),wd:d.metadata?.wd||weekday(d.date),region:d.region||'other',title:d.title,sub:d.subtitle||'',photo:d.metadata?.photo||'tokyo',hotel:d.hotel||'',transport:d.transport||'',cost:Number(d.estimated_cost_jpy)||0,acts:(itemsByDay.get(d.id)||[]).map((it,i)=>({id:it.metadata?.source_id||`${d.day_number}${String.fromCharCode(97+i)}`,t:it.title,opt:Boolean(it.optional)})),tip:d.tip||''}));
      const check={}; const checkState={}; for(const row of checkR.data||[]){(check[row.group_name]??=[]).push(row.label);const idx=check[row.group_name].length-1;checkState[row.metadata?.source_key||`${row.group_name}-${idx}`]=Boolean(row.completed)}
      const completed={}; for(const it of itemsR.data||[])if(it.completed)completed[it.metadata?.source_id||it.id]=true;
      const meta=trip.metadata||{};
      tripData=ensureTripDataDefaults({schemaVersion:4,appVersion:'2.0.0-beta6',meta:{appName:'Tripzilla',slogan:'Seu companheiro de viagem',title:trip.title,countryCode:trip.destination_country||'JP',startDate:trip.start_date,endDate:trip.end_date,albumDays:Array.isArray(meta.albumDays)?meta.albumDays:[],travelers:meta.travelers||session.user.email,greeting:`Olá, ${meta.travelers||'viajante'}! 👋`,intro:meta.intro||'Sua viagem está sincronizada com a nuvem.',badge:'🧳 SUA VIAGEM',godzukiTip:meta.godzukiTip||'Dados carregados com segurança do Supabase.',nextAction:meta.nextAction||'Revisar preparativos',nextActionNote:meta.nextActionNote||'Continue organizando sua viagem.',routeSummary:meta.routeSummary||'',version:'2.0.0-beta6'},flights:meta.flights||window.TRIPZILLA_DEFAULT_DATA.flights,reservations:reservationsSummary(resR.data||[]),days:days.length?days:window.TRIPZILLA_DEFAULT_DATA.days,budget:Array.isArray(meta.budget)?meta.budget:window.TRIPZILLA_DEFAULT_DATA.budget,checklist:check,budgetSettings:meta.budgetSettings||window.TRIPZILLA_DEFAULT_DATA.budgetSettings,map:meta.map||{hotels:[],discoveries:[]}});
      state.completed=completed; state.checklist=checkState; state.rate=finite(meta.rate,state.rate||31.5);
      state.expenses=(expR.data||[]).map(e=>({id:e.metadata?.source_id||e.id,desc:e.description,category:e.category,yen:Number(e.amount_jpy??e.amount)||0,date:e.expense_date}));
      state.collections=Object.fromEntries((colR.data||[]).map(c=>[c.collection_type,Number(c.quantity)||0]));
      if(setR.data){uiSettings={...uiSettings,language:setR.data.language,currency:setR.data.currency,theme:setR.data.theme,mascotMode:setR.data.mascot_mode,notifications:setR.data.notifications,motion:setR.data.motion}}
      travelVault=(resR.data||[]).map(r=>{
        const sourceId=r.metadata?.source_id||r.id;
        return {id:sourceId,title:r.title,type:r.type,status:r.status,date:r.reservation_date,provider:r.provider,reference:r.reference,notes:r.notes,link:r.link,amount:r.amount,currency:r.currency,files:filesFor('reservation',sourceId).map(x=>({...x,_icon:fileKindIcon(x)}))};
      });
      if(typeof companionMemories!=='undefined'){
        const memoryRows=await Promise.all((memR.data||[]).map(async m=>{
          const sourceId=m.metadata?.source_id||m.id;
          const photos=await previewRows(filesFor('memory',sourceId).filter(f=>String(f.mime_type||'').startsWith('image/')));
          return {id:sourceId,day:m.day_id?(daysR.data||[]).find(d=>d.id===m.day_id)?.day_number||1:1,text:m.text||'',mood:m.mood||'',photos:photos.map(p=>p._signedUrl).filter(Boolean),cloudFiles:photos,createdAt:m.created_at};
        }));
        companionMemories=memoryRows;
        localStorage.setItem('tripzilla_memories_v071',JSON.stringify(companionMemories));
      }
      syncDataReferences();
      try{localStorage.setItem('tripzilla_trip_data_v100',JSON.stringify(tripData));save();persistUiSettings();if(typeof saveTravelVault==='function')saveTravelVault()}catch{}
      renderAll(); if(typeof renderV18All==='function')renderV18All(); if(typeof applyUiSettings==='function')applyUiSettings();
      if(session?.user?.id!==loadingUser)return;
      document.documentElement.classList.add('signed25');
      window.mixRefresh?.();art25.load(cloud,trip.id).catch(()=>setStatus('Falha ao abrir os selos. Recarregue a viagem.'));
      baselineFingerprint=fingerprint(buildSnapshot()); syncReady=true; pendingOffline=false; setButtonState('saved',`Sincronizado ${new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`);
      if(showStatus)setStatus(`Viagem carregada: ${days.length} dias e ${(itemsR.data||[]).length} atividades. Sincronização automática ativa.`,'ok');
    }catch(err){
      console.error('[Tripzilla Cloud]',err); setButtonState(navigator.onLine?'error':'offline',err?.message||'Falha ao carregar'); if(showStatus)setStatus(err?.message||'Não foi possível carregar a viagem.','error');
    }finally{ if(ownsLoad)applyingRemote=false; }
  }


  function lockPublicShell(){
    window.art25?.reset();
    document.getElementById('cover-title')?.replaceChildren();
    document.querySelectorAll('dialog[open]').forEach(el=>el.close());
    for(const key of ['tripzilla_trip_data_v100','tripzilla_journey_vault_v18','tripzilla_memories_v071'])localStorage.removeItem(key);
    applyingRemote=true; syncReady=false; pendingOffline=false; syncQueued=false;
    clearTimeout(syncTimer); syncTimer=null; baselineFingerprint=''; serverUpdatedAt=null; activeTripId=null; privateFileRows=[];
    try{
      tripData=ensureTripDataDefaults(deepClone(window.TRIPZILLA_DEFAULT_DATA));
      state.completed={}; state.checklist={}; state.expenses=[];
      state.collections={stamps:0,goshuin:0,manholes:0,stations:0,castles:0,onsen:0};
      state.activeDay=1; state.rate=Number(tripData.budgetSettings?.exchangeRate)||31.5;
      if(typeof travelVault!=='undefined')travelVault=[];
      if(typeof companionMemories!=='undefined')companionMemories=[];
      if(typeof syncDataReferences==='function')syncDataReferences();
      if(typeof renderAll==='function')renderAll();
      if(typeof renderV18All==='function')renderV18All();
      if(typeof applyUiSettings==='function')applyUiSettings();
    }catch(err){console.error('[Tripzilla Privacy Lock]',err)}
    finally{applyingRemote=false;setButtonState('idle','Entre para carregar sua viagem');}
  }

  function scheduleCloudSave(force=false){
    if(!syncReady||applyingRemote||!session?.user)return;
    if(syncTimer&&!force)return
    clearTimeout(syncTimer); syncTimer=setTimeout(()=>{syncTimer=null;saveSnapshot(force)},force?10:SYNC_DEBOUNCE_MS);
  }
  function queueCloudSave(force=false){scheduleCloudSave(force)}
  window.tripzillaCloudSaveNow=()=>queueCloudSave(true);

  async function saveSnapshot(force=false){
    if(!syncReady||applyingRemote||!session?.user)return;
    const tripId=localStorage.getItem(TRIP_ID_KEY); if(!tripId)return;
    const snapshot=buildSnapshot(); const fp=fingerprint(snapshot);
    if(!force&&fp===baselineFingerprint)return;
    if(!navigator.onLine){ pendingOffline=true; setButtonState('offline','Alterações aguardando internet'); return; }
    if(syncInFlight){ syncQueued=true; return; }
    syncInFlight=true; syncQueued=false; setButtonState('saving'); setStatus('Salvando alterações…');
    try{
      const {data,error}=await cloud.rpc('save_trip_snapshot',{p_trip_id:tripId,p_expected_updated_at:serverUpdatedAt,p_payload:snapshot});
      if(error)throw error;
      serverUpdatedAt=data?.updated_at||serverUpdatedAt; baselineFingerprint=fp; pendingOffline=false;
      setButtonState('saved',`Salvo ${new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`); setStatus('Alterações salvas na nuvem.','ok');
    }catch(err){
      const msg=String(err?.message||'');
      if(msg.includes('TRIPZILLA_SYNC_CONFLICT')||err?.code==='40001'){
        syncReady=false; setButtonState('conflict','Existe uma versão mais recente em outro dispositivo');
        setStatus('Há uma versão mais recente na nuvem. Recarregue da nuvem antes de continuar.','error');
        if(typeof showToast==='function')showToast('Conflito de sincronização','Outro dispositivo salvou uma versão mais recente. Use ☁ Nuvem → Recarregar da nuvem.','warning');
      }else if(!navigator.onLine||msg.toLowerCase().includes('fetch')){
        pendingOffline=true; setButtonState('offline','Alterações aguardando internet'); setStatus('Sem internet. Alterações mantidas neste aparelho e serão enviadas quando a conexão voltar.','error');
      }else{
        setButtonState('error',msg); setStatus(msg||'Não foi possível salvar agora.','error');
      }
    }finally{
      syncInFlight=false;
      if(syncQueued&&syncReady)setTimeout(()=>saveSnapshot(false),150);
    }
  }

  function detectLocalChanges(){
    if(!syncReady||applyingRemote||!session?.user)return;
    const fp=fingerprint(buildSnapshot()); if(fp!==baselineFingerprint)scheduleCloudSave(false);
  }

  window.addEventListener('online',()=>{if(session?.user){setButtonState('saved');if(pendingOffline||fingerprint(buildSnapshot())!==baselineFingerprint)queueCloudSave(true)}});
  window.addEventListener('offline',()=>{if(session?.user)setButtonState('offline','Sem conexão. Alterações ficam neste aparelho.')});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&session?.user&&syncReady&&fingerprint(buildSnapshot())!==baselineFingerprint)queueCloudSave(true)});
  window.addEventListener('beforeunload',()=>{if(session?.user&&syncReady&&fingerprint(buildSnapshot())!==baselineFingerprint)localStorage.setItem('tripzilla_cloud_unsynced','1')});
  setInterval(detectLocalChanges,SYNC_POLL_MS);

  async function authorizeSession(nextSession){
    session=nextSession;
    syncReady=false; baselineFingerprint=''; serverUpdatedAt=null;
    if(!session?.user){localStorage.removeItem(TRIP_ID_KEY);lockPublicShell();setButtonState('idle');return false}
    setButtonState('loading','Verificando autorização…');
    try{
      const {data,error}=await cloud.from('app_authorized_users').select('access_role').eq('user_id',session.user.id).maybeSingle();
      if(error)throw error;
      if(!data){
        await cloud.auth.signOut();
        session=null; localStorage.removeItem(TRIP_ID_KEY); lockPublicShell(); setButtonState('idle');
        return false;
      }
      return true;
    }catch(err){
      console.error('[Tripzilla Access]',err);
      await cloud.auth.signOut();
      session=null; localStorage.removeItem(TRIP_ID_KEY); lockPublicShell(); setButtonState('error','Não foi possível validar seu acesso.');
      return false;
    }
  }

  styles(); setButtonState('idle');
  cloud.auth.getSession().then(async ({data})=>{
    if(await authorizeSession(data.session)) loadCloudTrip(false);
  });
  cloud.auth.onAuthStateChange((_event,next)=>{
    if(next?.user && next.user.id===session?.user?.id && syncReady && ['TOKEN_REFRESHED','SIGNED_IN'].includes(_event)){session=next;refreshShared();return}
    setTimeout(async()=>{
      if(await authorizeSession(next)){
        pw.value=''
        if(_event==='PASSWORD_RECOVERY')passwordDialog()
        loadCloudTrip(false)
      }else if(next)msg('Esta conta não tem acesso à viagem.')
    },0);
  });
})();
