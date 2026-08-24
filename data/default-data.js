window.TRIPZILLA_DEFAULT_DATA = {
  schemaVersion: 4,
  appVersion: '2.0.0-beta2',
  meta: {
    appName: 'Tripzilla',
    slogan: 'Seu companheiro de viagem',
    title: 'Entre para carregar sua viagem',
    countryCode: '—',
    startDate: '2030-01-01',
    endDate: '2030-01-01',
    travelers: 'Viajante',
    greeting: 'Olá! 👋',
    intro: 'Entre na sua conta para carregar seus dados privados.',
    badge: '🧳 SUA VIAGEM',
    godzukiTip: 'Seus dados pessoais são carregados somente depois do login.',
    nextAction: 'Entrar na nuvem',
    nextActionNote: 'Use o botão ☁ Entrar para acessar sua viagem.',
    routeSummary: 'Dados privados protegidos pelo Supabase',
    version: '2.0.0-beta2'
  },
  flights: {
    outbound: {label:'IDA',dateLabel:'—',route:['—','—'],times:['—','—'],code:'—',airline:'—',title:'Voo de ida',departure:'—',arrival:'—',duration:'—',reservation:''},
    return: {label:'VOLTA',dateLabel:'—',route:['—','—'],times:['—','—'],code:'—',airline:'—',title:'Voo de volta',departure:'—',arrival:'—',duration:'—',reservation:''}
  },
  reservations: {total:0,categories:[],priorities:[]},
  days: [{id:1,date:'01/01',wd:'',region:'other',title:'Entre para carregar sua viagem',sub:'Seus dados privados não fazem parte deste site público.',photo:'tokyo',hotel:'',transport:'',cost:0,acts:[{id:'1a',t:'Faça login para sincronizar roteiro, reservas e checklist.',opt:false}],tip:'O Tripzilla usa Supabase Auth e RLS para proteger sua viagem.'}],
  budget: [{name:'Planejamento',yen:0,color:'#6b7280',icon:'¥',note:'Carregado após o login'}],
  checklist: {'Conta': ['Entrar na nuvem para carregar a viagem']},
  budgetSettings: {targetBrl:0,exchangeRate:31.5},
  map: {hotels:[],discoveries:[]}
};
