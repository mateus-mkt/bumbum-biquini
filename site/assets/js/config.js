/* ============================================================
   CONFIG CENTRAL — Efeito Biquíni
   Tudo que muda entre mock e produção mora AQUI.
   Itens marcados "PENDENTE #n" estão listados em /PENDENCIAS.md.
   ============================================================ */

export const CONFIG = {
  funnel: { name: 'Efeito Biquíni · Quiz Bumbum Adormecido', id: 'eb-quiz-v1', version: '2026-12-15' },   // 15/12: coletor próprio (banco eb)

  /* Mostra as etiquetas "PENDENTE #n" nos mocks. false = esconde etiqueta, mantém o mock. */
  showPendingLabels: true,

  /* strict = esconde slots sensíveis p/ revisão da Meta (antes/depois, fotos de corpo). */
  compliance: { strict: false },

  /* ---------- Preço: braços de preço do front (sticky por visitante). Decisão 19/12: vender só a R$37 (braço '37', oferta Cakto 6qqyuyb).
     Antes (13/12 a 19/12): só R$47 (braço '47', oferta z3eh8ft). 23/12: teste 80/20 — 80% R$ 37, 20% R$ 47 (oferta z3eh8ft, no "Checkout Principal 47"
     da Cakto, id 1532179, com banner próprio: link pay.cakto.com.br/z3eh8ft_1532179; o z3eh8ft sozinho abre o Checkout Principal, com o banner de R$ 37). Quem já tem braço gravado fica nele; só visitantes novas são sorteadas. '67' tem peso 0: ?arm=67 só em QA (qa.js).
     Recuperação: cada pessoa recebe o preço do próprio braço (eb.front_preco/front_link por contato, db/migrations/003_recuperacao.sql).
     Ler o teste por RECEITA POR VISITANTE (front + bumps + upsell + recuperação), quebrada por arm, não por taxa de conversão. ---------- */
  ab: {
    arms: { '37': 80, '47': 20, '67': 0 },   // peso de cada braço. Teste 80/20 ligado em 23/12. Desligar: { '37': 100, '47': 0, '67': 0 } + ab47_desde vazio no banco
    defaultArm: '37',
  },

  products: {
    front:     { name: 'Efeito Biquíni',          price: { '37': 37, '67': 67, '47': 47 }, installments: 6, parcela: { '37': { n: 8, valor: 5.47 }, '47': { n: 11, valor: 5.24 } }, parcelaMetade: { '37': { n: 4, valor: 5.23 }, '47': { n: 5, valor: 5.41 } } },   // parcela = valor real da Cakto com juros, por braço (lido no checkout em 19/12): R$ 37 → "até 8x de R$ 5,47"; parcelaMetade = com o cupom METADE (popup e /saida): R$ 18,50 → "até 4x de R$ 5,23". (R$ 47: 11x de 5,24; R$ 23,50: 5x de 5,41.) Braço sem valor = conta antiga (6x sem juros)
    /* slug técnico 'acelerador' mantido (Cakto/n8n já apontam pra ele); o produto agora é o Bumbum Sob Medida (decisão 14/12). R$ 67 em todo lugar. */
    acelerador:{ name: 'Bumbum Sob Medida',       price: { '37': 67, '67': 67, '47': 67 }, installments: 6 },
    /* Preços avulsos no app: tabela média (decisão 17/12). A Barriga continua R$ 47 só na mensagem D7 da recuperação (link próprio). */
    /* Acelerador Bumbum Cheio (22/12): produto PRÓPRIO na Cakto (8a20c2b8…): oferta qtkoksn R$ 97 (tudo) e
       downsell tfjsxbn R$ 47 (só o acompanhamento). Sob Medida e Mercado do Bumbum continuam como estavam. Libera no app: Bia (acompanhamento), Anti-Desistência, Lanche da Cama, Barriga e Véspera. */
    acomp:     { name: 'Acelerador Bumbum Cheio', price: { '37': 97, '67': 97, '47': 97 }, installments: 12, libera: ['acomp', 'acompanhamento', 'lanche', 'acelerador', 'barriga', 'vespera'] },
    /* Itens do Acelerador (o servidor manda 'acomp' para quem comprou a oferta qtkoksn e 'acompanhamento' para o downsell tfjsxbn).
       Não aparecem no catálogo: só liberam a aba Bia (acompanhamento) e os 21 Lanches da Cama (lanche). */
    acompanhamento: { name: 'Acompanhamento com a Bia', price: { '37': 47, '67': 47, '47': 47 }, installments: 12 },
    lanche:    { name: 'Lanche da Cama', price: { '37': 47, '67': 47, '47': 47 }, installments: 6 },
    barriga:   { name: 'Barriga de Biquíni',      price: { '37': 67, '67': 67, '47': 67 },  installments: 6 },
    /* Preços de 19/12 (o front caiu pra R$ 37, os bumps e os avulsos do app caíram junto). Na Cakto o preço é o da oferta
       (mesmo id); na recuperação, as chaves preco_* de eb.config (db/migrations/003_recuperacao.sql). Trocar os três juntos. */
    /* Shot Ativa Bumbum (7 chás): order bump do checkout (R$ 9,90, oferta própria do bump) e R$ 19,90 no app (até 19/12: R$ 14,90 e R$ 27) */
    cha:       { name: 'Shot Ativa Bumbum', price: { '37': 19.9, '67': 19.9, '47': 19.9 }, installments: 3 },
    /* Produtos novos (17/12): order bumps do checkout (Lisinho R$ 19,90 · Cadeira R$ 14,90) e avulsos no app (até 19/12: bumps R$ 24,90 / R$ 19,90, app R$ 47 / R$ 37) */
    lisinho:   { name: 'Bumbum Lisinho',     price: { '37': 37, '67': 37, '47': 37 }, installments: 6 },
    cadeira:   { name: 'Bumbum na Cadeira',  price: { '37': 27, '67': 27, '47': 27 }, installments: 6 },
    /* Dupla = Lisinho + Cadeira por R$ 27 (até 19/12: R$ 37): só no D1 da recuperação da compradora (não aparece no catálogo) */
    dupla:     { name: 'Bumbum Lisinho + Bumbum na Cadeira', price: { '37': 27, '67': 27, '47': 27 }, installments: 6, libera: ['lisinho', 'cadeira'] },
    /* Protocolo Véspera (17/12): bônus de época da oferta (epoca.js). Quem comprou o ritual DENTRO de uma época ganha (entitlements.has);
       quem não ganhou compra avulso por R$ 19,90 no app (até 19/12: R$ 27). Entra no Kit Biquíni Completo. */
    vespera:   { name: 'Protocolo Véspera', price: { '37': 19.9, '67': 19.9, '47': 19.9 }, installments: 3 },
    /* Combo "leve todos": libera os 6 programas. Preço fixo R$ 97; `de` = soma dos avulsos (67 + 67 + 19,90 + 37 + 27 + 19,90; até 19/12: 272). */
    combo:     { name: 'Kit Biquíni Completo', price: { '37': 97, '67': 97, '47': 97 }, installments: 12, de: 237.8, libera: ['acelerador', 'barriga', 'cha', 'lisinho', 'cadeira', 'vespera'] },
  },

  /* Aba "Ofertas" do app (acessórios/produtos de afiliado, como no app irmão). Vazia = a aba some.
     Formato: [{ titulo, desc, preco: 'R$ 19,80', url: 'https://…', destaque: true, img: '/assets/img/…' }] */
  ofertasApp: [],

  /* Upsell em chat (/upsell/): Bumbum Sob Medida (slug acelerador) a R$ 67 (mesmo preço do app/LP) e, se recusar, 50% (R$ 33,50) só dentro do chat. */
  upsellChat: {
    product: 'acelerador',
    oferta:    { price: 67,   offerId: '46iuyhf', label: 'R$ 67' },     // oferta R$ 67 do Sob Medida (Cakto, criada em 14/12). NÃO usar 4dks4u3 (R$ 97) nem gqnkamg (R$ 167)
    downsell:  { price: 33.5, offerId: 'p6iomc3', label: 'R$ 33,50' },  // oferta R$ 33,50 (50%) do Sob Medida (Cakto, criada em 14/12)
    garantiaDias: 7,
    next: '/app/',          // recusou tudo → entrar no app
  },
  /* Ficha de anamnese obrigatória no pós-compra (/anamnese/, plano de 21/12). A data de corte fica no banco (anamnese_desde):
     compras do front a partir dela só abrem o app depois da ficha; as anteriores não são bloqueadas (só convite).
     A ficha sempre direciona para UM complemento: Bumbum Sob Medida (acelerador) ou Barriga de Biquíni. */
  anamnese: {
    ativo: true,            // liga o bloqueio/cartão no app; quem decide por pessoa é o banco (eb.config anamnese_ativo/anamnese_desde)
    garantiaDias: 7,
    ajuda: 'https://wa.me/5531936210426?text=Preciso%20de%20ajuda%20com%20a%20minha%20ficha',
    /* Até 22/12 a ficha vendia 1 complemento (Sob Medida OU Barriga, R$ 67 → 33,50). Mantido para quem retoma uma oferta antiga
       guardada no aparelho; compras novas veem só o `acomp` abaixo. */
    ofertas: {
      acelerador: { de: 192, oferta: { price: 67, offerId: '46iuyhf' }, downsell: { price: 33.5, offerId: 'p6iomc3' } },
      barriga:    { oferta: { price: 67, offerId: '35jo33w' }, downsell: { price: 33.5, offerId: 's6k6bqr' } },   // s6k6bqr criada em 21/12
      /* Acelerador Bumbum Cheio (22/12): acompanhamento com a Bia no WhatsApp + bônus. Produto próprio na Cakto (8a20c2b8…):
         oferta qtkoksn R$ 97 e downsell tfjsxbn R$ 47 ("Acompanhamento com a Bia", só o acompanhamento).
         O n8n (Pix na tela) conhece estas ofertas pelo ?p=acomp. parcela = 12x com os juros da Cakto (tabela de 22/12: 12x = +23,94%; mesma conta que bate com o front de R$ 37 em 8x). */
      acomp:      { de: 497, oferta: { price: 97, offerId: 'qtkoksn', parcela: { n: 12, valor: 10.02 } },
                    downsell: { price: 47, offerId: 'tfjsxbn', parcela: { n: 9, valor: 6.25 } } },   // R$ 47 só parcela até 9x (a Cakto não deixa parcela < R$ 5); 9x = +19,65% → R$ 6,25
    },
    /* Oferta nova (22/12). O vídeo fica em CONFIG.videos.acomp (src + pitchSeconds), igual aos outros vídeos do site.
       Sem vídeo, a página aparece inteira. timerMin = contagem da tela (começa na 1ª vez que o preço aparece no aparelho; zerou, some). */
    acomp: {
      ativo: true,
      timerMin: 15,
      whatsapp: 'https://wa.me/5531936210426?text=' + encodeURIComponent('Oi Bia, quero começar meu acompanhamento'),
      porFora: [['Personal online te acompanhando por 1 mês', 297], ['Preenchimento no bumbum', 5000]],
      pilha: [   // [título, linha, valor "de", imagem quadrada, bônus?]
        ['Acompanhamento personalizado com a Bia', 'e a equipe do Efeito Biquíni, no seu WhatsApp, nos 7 dias que decidem tudo', 'R$ 297/mês', '/assets/img/up/06-sq.webp', false],
        ['Plano Anti-Desistência', 'o que fazer no dia em que você pensar em largar', 'R$ 47', '/assets/img/up/13-sq.webp', false],
        ['Lanche da Cama', '21 receitinhas de 2 min pra noite', 'R$ 47', '/assets/img/up/04-sq.webp', false],
        ['Barriga de Biquíni', '14 dias contra o inchaço: o bumbum cresce, a barriga não', 'R$ 67', '/assets/img/up/05-sq.webp', true],
        ['Manhã do Dia Importante', 'festa, praia ou foto: o bumbum no auge', 'R$ 39', '/assets/img/up/11-sq.webp', true],
      ],
    },
  },

  /* PENDENTE #44 — comentários estilo Instagram na capa do quiz. SÓ comentários REAIS e autorizados (print/DM/post de verdade).
     Formato: [{ user:'Nome', text:'...', time:'3 h', likes:12, replies:[{ user:'Nome', text:'...', time:'2 h', likes:3, owner:true }] }] */
  comentarios: [],   // vazio = bloco some da capa (removido a pedido do dono em 14/12). Dados guardados abaixo p/ reuso:
  // { user: 'Nathy R.', text: 'Top demais essa explicação prof, ninguém fala desse jeito', time: '4 h', likes: 9 },
  // { user: 'Fernanda A.', text: 'Era exatamente o que eu precisava ouvir hoje, obrigada 🥹', time: '3 h', likes: 4 },
  // { user: 'Daniela C.', text: 'Já me inscrevi 💪', time: '1 h', likes: 2 },


  /* #42 — caso da Carla (contadora) abaixo do botão da tela "você não está sozinha". Foto enviada pelo dono (13/12). Texto escrito por mim, sem número nem prazo: conferir com a Carla. */
  depoCarla: { nome: 'Carla', profissao: 'contadora', texto: 'Carla, contadora, passa o dia todo sentada. Esse é o antes e depois dela com o nosso método: o bumbum que estava "desligado" voltou a aparecer, de perfil.', img: '/assets/img/quiz/carla.webp' },

  coupons: {
    metade: { code: 'METADE', pct: 50, hours: 24, products: ['front'] },  // saída (viu o preço e saiu). Cakto: nome de cupom é ÚNICO na conta -> 1 cupom só, no produto front (vale p/ as 2 ofertas dele). Os outros produtos não usam cupom.
  },

  /* PENDENTE #18 — valores "de" (ancoragem) dos bônus. Placeholder até você definir. */
  bonus: [
    { key: 'pose',   name: 'Pose de Biquíni',  desc: 'Aquela foto de biquíni que você apagava? 5 poses que valorizam o bumbum NA HORA, na praia e na câmera.', value: 47 },
    { key: 'rua',    name: 'Bumbum na Rua',    desc: '3 gatilhos do dia a dia (escada, fila, pia) que fazem o bumbum trabalhar sem 1 minuto extra e sem ninguém perceber.', value: 37 },
    { key: 'certo',  name: 'Biquíni Certo',    desc: 'O biquíni que achata × o biquíni que levanta: o modelo, o corte e a cor certos pro SEU formato de bumbum.', value: 27 },
  ],
  appValue: 97,   // PENDENTE #18 — valor "de" do app/ritual na ancoragem

  /* ---------- Turma / urgência real (PENDENTE #16) ---------- */
  turma: {
    comecaHoje: true,                       // true = "Turma começa HOJE" + contagem até meia-noite (todo dia). false = usa a data abaixo
    inicio: '2026-12-22T06:00:00-03:00',   // data de início (só quando comecaHoje = false)
    vagasTotal: 300,                        // nº REAL de vagas
    vagasRestantes: 12,                     // só quando vagasDia = null (número fixo); 0 = botão some
    /* Vagas que caem ao longo do dia (hora do celular da pessoa): começa em `inicio` à meia-noite,
       -1 a cada `cadaMin` minutos, nunca abaixo de `minimo`. Volta pra `inicio` na meia-noite seguinte.
       Com 34 / 45 min / 2: 32 quedas × 45 = 1440 min (24h) → a última queda (2) cairia à meia-noite,
       então o menor número que aparece é 3 (das 23:15 às 23:59). Para chegar a 2 antes da meia-noite, use cadaMin ≤ 44. */
    vagasDia: { inicio: 34, cadaMin: 45, minimo: 2 },
  },
  alunas: 4000,          // nº real de alunas (informado pelo dono, 12/12; atualizado para 4.000 em 14/12). null = esconde o contador
  /* Prova social: fotos de alunas reais e AUTORIZADAS (informado pelo dono, 12/12), sem rosto.
     Gerar com: python3 scripts/proof.py <foto.jpg> site/assets/img/provas/pN.webp <topo> <base> <cx_antes> <cx_depois> */
  provas: [
    { img: '/assets/img/provas/p1.webp', capa: ['/assets/img/provas/p1-a.webp', '/assets/img/provas/p1-d.webp'], alt: 'Antes e depois de aluna, de lado, de short preto' },
    { img: '/assets/img/provas/p2.webp', alt: 'Antes e depois de aluna, de lado, de short azul' },
    { img: '/assets/img/provas/p3.webp', alt: 'Antes e depois de aluna, de lado, de short vinho' },
    { img: '/assets/img/provas/p4.webp', alt: 'Antes e depois de aluna, de lado, de short cinza' },
    { img: '/assets/img/provas/p5.webp', alt: 'Antes e depois de aluna, de lado, de short verde' },
    { img: '/assets/img/provas/p6.webp', alt: 'Antes e depois de aluna, de lado, de short azul-marinho' },
  ],
  satisfacao: null,      // PENDENTE #6 — % real do beta. null = esconde

  /* ---------- Ancoragem (PENDENTE #17) ---------- */
  ancoragem: { academiaMes: 110, creme: 110, clinica: 5000 },   // R$ (13/12; clínica = número dado pelo dono, R$ 5.000; academia/creme: ver PENDENCIAS #17). null = mostra "R$ ??"

  /* ---------- Vídeos (vturb). id vazio = player MOCK ---------- */
  videos: {
    vturbAccount: '',                                      // PENDENTE #1/#2 — id da conta vturb (UUID do script)
    autoplay: true,                                        // vídeos tocam sozinhos (mock e vturb; sem som se o navegador exigir)
    vsl1:   { vturbId: '', src: '/assets/video/vsl1.mp4?v=3', poster: '/assets/video/vsl1-poster.jpg?v=3', mockSeconds: 88, pitchSeconds: 80.6 },   // #1 — vídeo próprio v5 mecanismo (lead A, 87,2 s); pitch = início do T11, vagas + CTA (80,6 s). Botão "continuar" já liberado
    vsl2:   { vturbId: '', src: '/assets/video/vsl2.mp4?v=3', poster: '/assets/video/vsl2-poster.jpg?v=3', mockSeconds: 97, pitchSeconds: 60 },   // #2 — vídeo próprio v5 mecanismo (lead A, 96,9 s); pitch = fim do T7, antes dos bônus (60 s). Página de vendas já aberta no load
    popup:  { vturbId: '', src: '/assets/video/popup.mp4', poster: '/assets/video/popup-poster.jpg', mockSeconds: 22, pitchSeconds: 6 },   // #41 — vídeo próprio do popup de saída v5 (21,7 s); pitch = fim do P1 (5,7 s)
    ritual: { vturbId: '', mockSeconds: 420, src: '' },
    /* VSL da oferta da ficha (Acelerador Bumbum Cheio, 22/12): mesmo player dos vídeos do quiz e da oferta do front (.mp4 no site).
       src vazio = sem vídeo (a página aparece inteira). pitchSeconds = segundo em que o preço aparece; mockSeconds = duração aproximada. */
    acomp:  { vturbId: '', src: '/assets/video/acomp.mp4?v=2', poster: '/assets/video/acomp-poster.jpg?v=2', mockSeconds: 540, pitchSeconds: 350, horizontal: true },   // VSL do Acelerador (v3, 23/12: sem a promessa dos 21 dias; acompanhamento de 7): 8:59, horizontal 16:9 (player na largura toda); pitch = "de R$ 497 por R$ 97" (5:50) — a página da oferta abre aí
  },

  /* ---------- Checkout (PENDENTE #15) ---------- */
  checkout: {
    platform: 'cakto',    // 'none' (botões só rastreiam) | 'mock' | 'cakto' | 'hotmart' | 'kiwify' | 'payt'
    // Links por produto e braço. Cupom: a plataforma precisa aceitar o param (ver docs/plugar.md).
    links: {
      // Cakto: link = https://pay.cakto.com.br/<ID DA OFERTA> (aba Links do produto; ID curto, ex.: 3a8cueo).
      // 1 produto por item (front/acelerador/barriga) e 1 oferta por braço de preço. Cupom METADE precisa existir no produto.
      cakto:   { front: { '37': '6qqyuyb', '67': '3e5gaxo', '47': 'z3eh8ft_1532179' /* oferta z3eh8ft no checkout 1532179 (banner R$ 47) */ }, acelerador: { '37': '46iuyhf', '67': '46iuyhf', '47': '46iuyhf' },   /* oferta R$ 67 (a antiga 4dks4u3 = R$ 97 e gqnkamg = R$ 167 ficam na Cakto, sem uso) */ barriga: { '37': '35jo33w', '67': '35jo33w', '47': '35jo33w' },   /* oferta R$ 67 da Barriga (app). A 34vuznk (R$ 47) fica só pro D7 da recuperação */
               cha:   { '37': 't4ueqns', '67': 't4ueqns', '47': 't4ueqns' },     // oferta R$ 19,90 do Shot (app; R$ 27 até 19/12). A 36otkm7 (R$ 9,90; R$ 14,90 até 19/12) segue só como order bump do front (bump B45yTT3)
               lisinho: { '37': 'd5ff54e', '67': 'd5ff54e', '47': 'd5ff54e' },   // oferta R$ 37 do Bumbum Lisinho (app; R$ 47 até 19/12)
               cadeira: { '37': '382kqbj', '67': '382kqbj', '47': '382kqbj' },   // oferta R$ 27 do Bumbum na Cadeira (app; R$ 37 até 19/12)
               dupla:   { '37': '34bzue3', '67': '34bzue3', '47': '34bzue3' },   // oferta R$ 27 da Dupla (recuperação D1; R$ 37 até 19/12)
               vespera: { '37': 'afz5hsu', '67': 'afz5hsu', '47': 'afz5hsu' },   // oferta R$ 19,90 do Protocolo Véspera (R$ 27 até 19/12; produto 2172f928, criado 17/12 duplicando o Shot)
               combo: { '37': 'e4ht2y3', '67': 'e4ht2y3', '47': 'e4ht2y3' } },   // produto Kit Biquíni Completo (R$ 97)
      hotmart: { front: { '37': '', '67': '' }, acelerador: { '37': '', '67': '' }, barriga: { '37': '', '67': '' } },
      kiwify:  { front: { '37': '', '67': '' }, acelerador: { '37': '', '67': '' }, barriga: { '37': '', '67': '' } },
      payt:    { front: { '37': '', '67': '' }, acelerador: { '37': '', '67': '' }, barriga: { '37': '', '67': '' } },
    },
    couponParam: { cakto: 'coupon', hotmart: 'offDiscount', kiwify: 'coupon', payt: 'coupon' },   // cakto: confirmado na central de ajuda (art. 61); os outros NÃO foram verificados
  },

  /* ---------- Rastreamento ---------- */
  tracking: {
    mode: 'live',          // 'mock' = nada externo carrega, tudo vai pro log/painel | 'live' = liga os destinos com ID (ligado em 13/12: Pixel + PostHog + n8n/CAPI)
    meta:    { pixelId: '29533713639628194' },       // Pixel do Efeito Biquíni (não validado no Gerenciador; a CAPI aceitou o ID+token em 13/12)
    gtm:     { id: '' },                             // PENDENTE #24
    posthog: { key: 'phc_nxxVkBV3MkaC88sL5c5NipHyrAx35wAdftYgs7fidXuV', host: 'https://us.i.posthog.com' }, // projeto 669233 (renomeado p/ "Escola" em 14/12; chave pública). Só envia com mode:'live'
    clarity: { id: '' },                             // PENDENTE #26
    /* Utmify: a venda e as UTMs chegam pela integração nativa Cakto → Utmify (o nosso link do checkout já leva utm_*).
       O script de UTMs fica DESLIGADO de propósito: o próprio site já carrega as UTMs entre páginas (attribution.js) e o
       script, ligado sem `data-utmify-prevent-xcod-sck`, troca o `sck` do link (aqui sck = visitor_id, chave do banco). */
    utmify:  { enabled: false },
    // Eventos que vão server-side (n8n → Meta CAPI). Mesmo event_id do browser = dedupe.
    capiEvents: ['page_view', 'offer_view', 'cta_click', 'lead', 'purchase', 'exit_offer_click', 'quiz_complete'],
    // Mapa evento interno → evento padrão Meta
    metaMap: {
      page_view: 'PageView', offer_view: 'ViewContent', cta_click: 'InitiateCheckout',
      exit_offer_click: 'InitiateCheckout',
      lead: 'Lead', purchase: 'Purchase', quiz_complete: 'CompleteRegistration',
    },
    sendCustomToMeta: false,   // true = demais eventos viram trackCustom no Pixel
  },

  /* ---------- n8n (PENDENTE #23/#28) ---------- */
  n8n: {
    collect:  'https://n8n.automato.pro/webhook/eb-collect',  // TODOS os eventos → banco eb (Postgres) + Meta CAPI dos mapeados (adapters/collector.js)
    events:   'https://n8n.automato.pro/webhook/eb-events',   // ANTIGO (até 15/12): só eventos da CAPI; substituído por `collect`, não é mais chamado
    lead:     'https://n8n.automato.pro/webhook/eb-form',   // webhook lead (Teste D: WhatsApp no quiz)
    postback: '',   // webhook que a PLATAFORMA chama (venda, pix, recusa, abandono) — usado só no checkout mock p/ simular
    whatsapp: 'https://n8n.automato.pro/webhook/eb-form',   // webhook opt-in "receber meu ritual no WhatsApp"
    acesso:   'https://n8n.automato.pro/webhook/eb-acesso',   // GET ?e=EMAIL (login) ou ?t=TOKEN (link antigo) → {ok, products[], startedAt, nome, email}. Vazio = mock local. PENDENTE #36
    progresso:'https://n8n.automato.pro/webhook/eb-progresso',   // GET ?e=EMAIL → {days:{'ritual:3':iso}} · POST {e, programa, dia, done}: progresso no servidor (banco eb; a régua da compradora usa)
    recuperar:'https://n8n.automato.pro/webhook/eb-recuperar',   // GET ?e=EMAIL → manda o link do app por e-mail se houver compra (resposta sempre {ok:true}). Vazio = só instruções
    pixInfo:  'https://n8n.automato.pro/webhook/eb-pix-info',     // GET ?e=EMAIL → {ok, metodo, ja_tem, recente}: como o front foi pago (webhook da Cakto). Vazio = sem Pix na tela (só 1-clique/checkout)
    pixCriar: 'https://n8n.automato.pro/webhook/eb-pix-criar',    // GET ?e=&o=oferta|downsell&sck=&utm_* → {ok, qr, expira, valor, desde}: cria o Pix na Cakto (API) p/ mostrar o QR no chat
    pixStatus:'https://n8n.automato.pro/webhook/eb-pix-status',   // GET ?e=&o=&d=<desde ISO> → {ok, pago}: o Pix foi pago? (polling do chat)
    ficha:    'https://n8n.automato.pro/webhook/eb-form',   // ficha de garantia do app + respostas do chat de upsell (tipo: 'ficha_garantia' | 'chat_upsell'). PENDENTE: o fluxo do n8n precisa tratar esses tipos (docs/n8n-contratos.md)
    relato:   'https://n8n.automato.pro/webhook/eb-form',   // webhook check-ins do app (dias 3/7/14/21) → prova do beta
  },

  /* ---------- Contato / empresa ---------- */
  empresa: { razao: '[RAZÃO SOCIAL — PENDENTE #19]', cnpj: '00.000.000/0000-00', email: 'suporte@[dominio — PENDENTE #20]', whatsapp: '' },

  /* ---------- Quiz ---------- */
  quiz: {
    nameFallback: 'Linda',
  },

  /* ---------- Captura de contato p/ a recuperação ----------
     quiz   = nome + WhatsApp obrigatórios no fim do quiz, antes do resultado
     compra = nome + WhatsApp + e-mail numa janela ao clicar em comprar (preenche o checkout)
     17/12: A/B removido (verba de até R$ 300/dia não dá leitura estatística). Ficou só 'compra'.
     20/12: troca para só 'quiz': a janela antes do checkout saiu (atrito no clique de compra); o WhatsApp é pedido
     logo antes do resultado ("te mando o seu resultado por lá") e o checkout continua pré-preenchido com nome e WhatsApp.
     Peso 0 tira o braço (?cap=quiz|compra ainda força p/ QA). */
  captura: {
    arms: { quiz: 100, compra: 0 },
  },
};

/* Ângulos (anúncio de origem → capa do quiz). ?a=<chave> ou utm_content contendo a chave.
   h = manchete (caixa alta, estilo "AS MULHERES … ESTÃO TROCANDO …") · s = promessa · p = selos */
const P = ['7 min por dia', 'na cama', 'sem academia'];
export const ANGLES = {
  paradoxo:  { h: 'MULHERES ESTÃO TROCANDO O <mark>AGACHAMENTO</mark> POR ESSE RITUAL DE <mark>7 MINUTOS NA CAMA</mark>', s: 'Por que a coxa cresce e o bumbum não? Não é genética. Seu bumbum <b>DORMIU</b>. E acorda antes de você levantar.', p: P },
  academia:  { h: 'MULHERES ESTÃO TROCANDO A <mark>ACADEMIA DE R$100 POR MÊS</mark> POR 7 MINUTOS NA CAMA, <mark>ANTES DE LEVANTAR</mark>', s: 'Você paga, treina, agacha… e só a COXA cresce. Seu bumbum dormiu de tanto você ficar sentada.', p: ['sem academia', 'sem peso', '7 min por dia'] },
  praia:     { h: 'O RITUAL DE 7 MINUTOS NA CAMA QUE FAZ MULHERES <mark>TIRAREM A CANGA</mark> NO CARNAVAL', s: 'Chega de passar o dia inteiro na praia com a canga amarrada. Seu bumbum não sumiu: ele está <b>DORMINDO</b>.', p: ['21 dias', 'antes do Carnaval', 'na cama'] },
  parceiro:  { h: 'ELE NUNCA MAIS VAI TE VER <mark>SÓ COM A LUZ APAGADA</mark>', s: 'Blusa comprida, desculpa pra não ir na praia, luz apagada… O problema tem nome: <b>Bumbum Adormecido</b>. E acorda em 7 minutos por dia.', p: P },
  zombaria:  { h: '“TÁBUA”, “RETA”, “SEM BUNDA”… <mark>VOCÊ RIU JUNTO.</mark> MAS DOEU.', s: 'Ninguém te contou: seu bumbum não é feio e não é genética. Ele está <b>DORMINDO</b>. E dá pra acordar.', p: P },
  olhar:     { h: 'VOCÊ DEIXA TODO MUNDO <mark>SUBIR A ESCADA NA FRENTE</mark> PRA NINGUÉM OLHAR O SEU BUMBUM?', s: 'Esse medo do olhar de trás acaba na sua cama: 7 minutos, antes de levantar, acordam o bumbum adormecido.', p: P },
  liberdade: { h: 'DEPOIS DE ANOS CUIDANDO DE TODO MUNDO, MULHERES ESTÃO <mark>VOLTANDO A USAR BIQUÍNI</mark> COM 7 MINUTOS NA CAMA', s: 'Você não acabou. Seu bumbum só <b>dormiu</b>. É a sua vez de se sentir livre e bonita de novo.', p: P },
  mae:       { h: 'MÃES QUE <mark>PERDERAM O BUMBUM</mark> DEPOIS DOS FILHOS ESTÃO FAZENDO ESSE RITUAL DE 7 MINUTOS NA CAMA', s: 'Ele não sumiu. Ele <b>DORMIU</b>. E acorda sem academia, sem creme e sem dieta, antes das crianças acordarem.', p: ['7 min', 'antes das crianças acordarem', 'na cama'] },
  roupa:     { h: 'A LEGGING <mark>SOBRA ATRÁS</mark>? O JEANS FICA SEM FORMA? <mark>NÃO É GENÉTICA.</mark>', s: 'Seu bumbum dormiu de tanto você ficar sentada. 7 minutos na cama, antes de levantar, acordam ele.', p: P },
  idade:     { h: 'MULHERES <mark>ACIMA DE 40</mark> ESTÃO TROCANDO A ACADEMIA POR ESSE RITUAL DE <mark>7 MINUTOS NA CAMA</mark>', s: 'Acha que depois dos 40 acabou pro seu bumbum? Mentira. Ele só <b>DORMIU</b>. E acorda antes de você levantar.', p: ['40+', '7 min por dia', 'sem academia'] },
};
