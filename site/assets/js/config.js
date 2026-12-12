/* ============================================================
   CONFIG CENTRAL — Efeito Biquíni
   Tudo que muda entre mock e produção mora AQUI.
   Itens marcados "PENDENTE #n" estão listados em /PENDENCIAS.md.
   ============================================================ */

export const CONFIG = {
  funnel: { name: 'Efeito Biquíni · Quiz Bumbum Adormecido', id: 'eb-quiz-v1', version: '2026-12-12' },

  /* Mostra as etiquetas "PENDENTE #n" nos mocks. false = esconde etiqueta, mantém o mock. */
  showPendingLabels: true,

  /* strict = esconde slots sensíveis p/ revisão da Meta (antes/depois, fotos de corpo). */
  compliance: { strict: false },

  /* ---------- Preço: Teste A R$37 × R$67 (braço sticky por visitante) ---------- */
  ab: {
    arms: { '37': 50, '67': 50 },            // peso de cada braço
    defaultArm: '37',
  },

  products: {
    front:     { name: 'Efeito Biquíni',          price: { '37': 37, '67': 67 }, installments: 6 },
    acelerador:{ name: 'Acelerador Bumbum Cheio', price: { '37': 97, '67': 167 }, installments: 12 },
    lista:     { name: 'Lista Bumbum Cheio',      price: { '37': 47, '67': 87 },  installments: 6 },
    barriga:   { name: 'Barriga de Biquíni',      price: { '37': 47, '67': 47 },  installments: 6 },
  },

  coupons: {
    metade: { code: 'METADE', pct: 50, hours: 24 },  // saída (viu o preço e saiu)
    vinte:  { code: 'VINTE',  pct: 20 },              // pausou a mini VSL 2
  },

  /* PENDENTE #18 — valores "de" (ancoragem) dos bônus. Placeholder até você definir. */
  bonus: [
    { key: 'pose',   name: 'Pose de Biquíni',  desc: '5 jeitos de ficar em pé e sentar na praia e na foto que valorizam o bumbum NA HORA.', value: 47, pend: 11 },
    { key: 'rua',    name: 'Bumbum na Rua',    desc: '3 gatilhos do dia a dia (escada, fila, pia) que fazem o glúteo trabalhar sem tempo extra.', value: 37, pend: 11 },
    { key: 'certo',  name: 'Biquíni Certo',    desc: 'Qual modelo, corte e cor valorizam o SEU formato de bumbum.', value: 27, pend: 11 },
  ],
  appValue: 97,   // PENDENTE #18 — valor "de" do app/ritual na ancoragem

  /* ---------- Turma / urgência real (PENDENTE #16) ---------- */
  turma: {
    inicio: '2026-12-22T06:00:00-03:00',   // data REAL de início da turma
    vagasTotal: 300,                        // nº REAL de vagas
    vagasRestantes: 47,                     // atualize de verdade (ou via n8n); 0 = botão some
  },
  alunas: null,          // PENDENTE #8 — nº REAL de alunas. null = esconde o contador
  satisfacao: null,      // PENDENTE #6 — % real do beta. null = esconde

  /* ---------- Ancoragem (PENDENTE #17) ---------- */
  ancoragem: { academiaMes: null, creme: null, clinica: null },   // R$ pesquisados; null = mostra "R$ ??"

  /* ---------- Vídeos (vturb). id vazio = player MOCK ---------- */
  videos: {
    vturbAccount: '',                                      // PENDENTE #1/#2 — id da conta vturb (UUID do script)
    vsl1:   { vturbId: '', mockSeconds: 60,  pitchSeconds: 50 },   // PENDENTE #1 — botão "continuar" libera no pitch
    vsl2:   { vturbId: '', mockSeconds: 100, pitchSeconds: 85 },   // PENDENTE #2 — página abre no pitch
    ritual: { vturbId: '', mockSeconds: 420 },                     // PENDENTE #4
  },

  /* ---------- Checkout (PENDENTE #15) ---------- */
  checkout: {
    platform: 'mock',     // 'mock' | 'hotmart' | 'kiwify' | 'payt'
    // Links por produto e braço. Cupom: a plataforma precisa aceitar o param (ver docs/plugar.md).
    links: {
      hotmart: { front: { '37': '', '67': '' }, acelerador: { '37': '', '67': '' }, lista: { '37': '', '67': '' }, barriga: { '37': '', '67': '' } },
      kiwify:  { front: { '37': '', '67': '' }, acelerador: { '37': '', '67': '' }, lista: { '37': '', '67': '' }, barriga: { '37': '', '67': '' } },
      payt:    { front: { '37': '', '67': '' }, acelerador: { '37': '', '67': '' }, lista: { '37': '', '67': '' }, barriga: { '37': '', '67': '' } },
    },
    couponParam: { hotmart: 'offDiscount', kiwify: 'coupon', payt: 'coupon' },   // conferir na plataforma escolhida
  },

  /* ---------- Rastreamento ---------- */
  tracking: {
    mode: 'mock',          // 'mock' = nada externo carrega, tudo vai pro log/painel | 'live' = liga os destinos com ID
    meta:    { pixelId: '' },                        // PENDENTE #22
    gtm:     { id: '' },                             // PENDENTE #24
    posthog: { key: '', host: 'https://us.i.posthog.com' }, // PENDENTE #25
    clarity: { id: '' },                             // PENDENTE #26
    utmify:  { enabled: false },                     // PENDENTE #27 — script de UTMs da Utmify
    // Eventos que vão server-side (n8n → Meta CAPI). Mesmo event_id do browser = dedupe.
    capiEvents: ['page_view', 'offer_view', 'cta_click', 'lead', 'purchase', 'exit_offer_click', 'discount20_click'],
    // Mapa evento interno → evento padrão Meta
    metaMap: {
      page_view: 'PageView', offer_view: 'ViewContent', cta_click: 'InitiateCheckout',
      exit_offer_click: 'InitiateCheckout', discount20_click: 'InitiateCheckout',
      lead: 'Lead', purchase: 'Purchase', quiz_complete: 'CompleteRegistration',
    },
    sendCustomToMeta: false,   // true = demais eventos viram trackCustom no Pixel
  },

  /* ---------- n8n (PENDENTE #23/#28) ---------- */
  n8n: {
    events:   '',   // webhook eventos server-side (→ Meta CAPI, PostHog server, planilha)
    lead:     '',   // webhook lead (Teste D: WhatsApp no quiz)
    postback: '',   // webhook que a PLATAFORMA chama (venda, pix, recusa, abandono) — usado só no checkout mock p/ simular
    whatsapp: '',   // webhook opt-in "receber meu ritual no WhatsApp"
  },

  /* ---------- Contato / empresa ---------- */
  empresa: { razao: '[RAZÃO SOCIAL — PENDENTE #19]', cnpj: '00.000.000/0000-00', email: 'suporte@[dominio — PENDENTE #20]', whatsapp: '' },

  /* ---------- Quiz ---------- */
  quiz: {
    captureWhatsapp: false,   // Teste D: pede WhatsApp antes do resultado
    nameFallback: 'Linda',
  },
};

/* Ângulos (anúncio de origem → headline da etapa 1). ?a=<chave> ou utm_content contendo a chave. */
export const ANGLES = {
  paradoxo:  { h: 'Por que a <mark>coxa cresce</mark> e o bumbum <mark>não</mark>?', s: 'Não é genética. Não é falta de agachamento. Seu bumbum <b>dormiu</b> — e dá pra acordar ele em 7 minutos, na cama.' },
  academia:  { h: 'Você treina, treina, treina… e o bumbum <mark>continua igual</mark>?', s: 'O agachamento tá trabalhando a sua COXA. Seu bumbum dormiu de tanto você ficar sentada.' },
  praia:     { h: 'Cansou de passar o dia inteiro <mark>sem tirar a canga</mark>?', s: 'Seu bumbum não sumiu. Ele está dormindo. 7 minutos na cama, antes de levantar, acordam ele.' },
  parceiro:  { h: 'Ainda inventa desculpa pra ele <mark>não te ver por trás</mark>?', s: 'Luz apagada, blusa comprida, canga amarrada… O problema tem nome: Bumbum Adormecido.' },
  zombaria:  { h: '“Tábua”, “reta”, “sem bunda”… <mark>você riu junto.</mark> Mas doeu.', s: 'Ninguém te contou: seu bumbum não é feio. Ele está DORMINDO.' },
  olhar:     { h: 'Você nunca sobe a escada <mark>na frente de ninguém</mark>?', s: 'Esse medo do olhar de trás tem solução — e começa na sua cama, amanhã de manhã.' },
  liberdade: { h: 'Chegou a hora de <mark>voltar a se sentir bonita</mark> de biquíni.', s: 'Depois de anos cuidando de todo mundo, seu bumbum dormiu. 7 minutos por dia acordam ele.' },
  mae:       { h: 'Depois dos filhos, <mark>seu bumbum sumiu</mark>?', s: 'Ele não sumiu. Ele dormiu. E dá pra acordar ele sem academia, sem creme, sem dieta.' },
  roupa:     { h: 'A legging <mark>sobra atrás</mark>? O jeans fica sem forma?', s: 'Isso tem nome: Bumbum Adormecido. E não se resolve com mais agachamento.' },
  idade:     { h: 'Acha que <mark>depois dos 40 acabou</mark> pro seu bumbum?', s: 'Mentira. Ele só dormiu. 7 minutos na cama, antes de levantar, acordam ele.' },
};
