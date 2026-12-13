# Pendências: Efeito Biquíni

Cada item abaixo já tem um **mock no lugar exato** do site, com a etiqueta `PENDENTE #n`.
Para esconder as etiquetas sem tirar os mocks: `showPendingLabels: false` em `site/assets/js/config.js`.

**Status:** 🟦 mock por decisão (12/12) · 🟥 bloqueia ir ao ar · 🟨 melhora conversão · ⬜ depois

## Vídeos

| # | O que é | Onde aparece | Formato | Onde trocar | Status |
|---|---|---|---|---|---|
| #1 | Mini VSL 1: o ritual (~1 min) | Quiz, tela do vídeo | vturb, 9:16, locução humana | `config.videos.vturbAccount` + `videos.vsl1.vturbId` + `pitchSeconds` | 🟦 mock |
| #2 | Mini VSL 2: só a oferta (1–2 min) | Oferta, topo | vturb, 9:16, + segundo do pitch | `videos.vsl2.vturbId` + `pitchSeconds` | 🟦 mock |
| #3 | ~~Miniatura de pausa "20% de desconto"~~ | — | ❌ removida a pedido (13/12): popup de saída é só 50% (voltar ou 60 s parado) | — | ❌ |
| #4 | Vídeo do ritual de 7 min | App, aba Hoje | vturb, 9:16 | `videos.ritual.src` | 🟦 opcional: o app já guia por voz + ilustração (ver #39) |
| #5 | Conteúdo dos bônus em vídeo/PDF | App, aba Bônus | opcional | `assets/js/bonus-content.js` (texto já escrito) | ✅ texto pronto, revisar |

## Prova social

| # | O que é | Onde aparece | Formato | Onde trocar | Status |
|---|---|---|---|---|---|
| #6 | Relatos do beta (prints do WhatsApp, dia 7) + % de satisfação | Oferta, bloco "Prova" | print 9:14, nome + idade + frase **real e autorizada** | `oferta/index.html` (`.proof`) + `config.satisfacao` | 🟨 |
| #7 | Fotos de alunas (antes × depois, sem rosto) | Uma por lugar, nunca repetida: capa → prova do quiz → topo do resultado → prova 2 do quiz → bloco Prova (2) → antes do preço (a partir da 7ª) | `scripts/proof.py` → `assets/img/provas/` + `config.provas` (ordem = prioridade) | ✅ 6 no ar (12/12). Dono confirmou que são reais e autorizadas: guarde os termos. Mais fotos entram sozinhas nos lugares vazios |
| #8 | Nº de alunas | Capa, quiz, oferta | `config.alunas` | ✅ "+2.000 alunas" (nº informado pelo dono, alunas de outros produtos). O texto não diz que fizeram este ritual |

## Imagens e identidade

| # | O que é | Onde aparece | Formato | Onde trocar | Status |
|---|---|---|---|---|---|
| #9 | Logo / identidade | Cabeçalho do quiz e do app | SVG/PNG horizontal | `.logo` nas páginas | ⬜ |
| #10 | Mockup do app (celular com o ritual) | Oferta | 4:5 | `oferta/index.html` (`.mock-app`) | 🟨 |
| #11 | Capas: 3 bônus, Acelerador, Lista, Barriga | Oferta, upsell, downsell, app | 4:3 e quadrada | `assets/img/` | ⬜ |
| #12 | Ilustrações das perguntas | Quiz | 4:3, sem close | `quiz-data.js` (`photo` = foto pronta em `assets/img/quiz/`, `img` = mock) | ✅ escada, formato (silhueta) e biquíni (canga na praia) no ar (12/12) |
| #13 | Imagem da etapa 1 por ângulo | Capa do quiz | 16:9, cena do dia a dia | `quiz.js` (capa) | 🟨 (com foto de aluna em `config.provas`, a capa usa a foto no lugar desta imagem) |
| #14 | Ícone do app (PWA) | App instalado | 512×512 PNG | `assets/img/icon.svg` + `app/manifest.webmanifest` | ⬜ |

## Negócio

| # | O que é | Onde aparece | Onde trocar | Status |
|---|---|---|---|---|
| #15 | Plataforma de checkout + links (front 37/67, acelerador 97/167, lista 47/87, barriga 47) + cupons METADE e VINTE + upsell one-click | Todos os botões de compra | `config.checkout.platform` + `checkout.links` | 🟦 botões só rastreiam |
| #16 | Turma / vagas | Barra de urgência, "restam N vagas" | `config.turma` (`comecaHoje: true` = "Turma começa HOJE" + contagem até meia-noite) | 🟦 "começa HOJE" + vagas do dia 34 → mín. 2 (−1 a cada 45 min; na prática o menor é 3), por decisão (12/12) |
| #17 | Preço médio: 1 mês de academia, creme, procedimento | Quiz (tela "quanto custa") e oferta ("trocando tudo isso") | `config.ancoragem` | 🟨 — a capa do ângulo *academia* diz "R$100/mês": validar |
| #18 | Valor "de" do app e dos bônus | Oferta ("Tudo isso de…") | `config.appValue`, `config.bonus[].value` | 🟨 (hoje 97+47+37+27) |
| #19 | Razão social + CNPJ | Páginas legais (rodapé removido em 13/12) | `config.empresa` | 🟦 mock |
| #20 | E-mail e WhatsApp de suporte | Obrigado, app (rodapé removido em 13/12) | `config.empresa.email/whatsapp` | 🟦 mock |
| #21 | Domínio próprio | Deploy | Easypanel → domínio | ⬜ |

## Rastreamento

| # | O que é | Onde trocar | Status |
|---|---|---|---|
| #22 | Meta Pixel ID | `config.tracking.meta.pixelId` + `tracking.mode: 'live'` | 🟦 mock |
| #23 | Token da Meta CAPI | **só no n8n** (nunca no site nem no chat) | 🟦 mock |
| #24 | GTM ID | `config.tracking.gtm.id` | 🟦 mock |
| #25 | PostHog key/host | `config.tracking.posthog` | 🟦 mock |
| #26 | Clarity ID | `config.tracking.clarity.id` | 🟦 mock |
| #27 | Utmify: conta + integração com a plataforma + conferir o snippet | `config.tracking.utmify.enabled` + `adapters/utmify.js` | 🟦 mock |
| #28 | Webhooks n8n (eventos, lead, postback, whatsapp) | `config.n8n` — contratos em `docs/n8n-contratos.md` | ⬜ próxima fase |

## Texto a validar

| # | O que é | Onde | Status |
|---|---|---|---|
| #29 | Referências científicas **reais**, conferidas por você | Oferta, "Por que funciona" | ⬜ (sem isso, esconda o bloco) |
| #30 | Política de privacidade e termos (LGPD) | `legal/` (sem link nas páginas: rodapé removido a pedido em 13/12) | 🟥 antes de ir ao ar |
| #31 | ~~Frase de segurança~~ | — | ❌ removida a pedido (12/12): sem aviso médico no quiz, oferta, app e rodapé. Correção de dor virou dica de técnica dentro do ritual |
| #34 | Conteúdo do Acelerador e da Lista (regra do prato, 3 leis, cardápio 21 dias = 84 refeições, compras por semana, trocas, 10 receitas) | App, aba 🍽️ Prato · `assets/js/produtos/acelerador.js`, `lista.js` | ✅ escrito, revisar (#38) |
| #35 | Conteúdo do Barriga de Biquíni (14 dias, 8 hábitos diários, respiração na cama, estufa × desincha, cardápio 3 dias) | App, aba 🔥 Barriga · `assets/js/produtos/barriga.js` | ✅ escrito, revisar (#38) |
| #38 | **Revisão profissional** do ritual (`assets/js/ritual-data.js`), do cardápio/lista e do protocolo da barriga. Escrito pela equipe com movimentos de baixo impacto e comida de mercado | App | ⬜ antes de escalar |
| #40 | Copy de pós-venda (WhatsApp + e-mail por evento) | `docs/pos-venda.md` | ✅ escrita, revisar e subir no n8n |
| #41 | Vídeo curto do popup de saída 50% (30–60 s, 9:16: "espera, metade do preço só agora") | Oferta, popup | vturb, 9:16 | `videos.popup.vturbId` (mesma conta) + `pitchSeconds` | 🟦 mock |
| #42 | Caso real da **Carla (contadora, passa o dia sentada)**: texto do resultado + foto/gif antes × depois | Quiz, tela "Você não está sozinha", abaixo do botão | texto curto + imagem 4:3 ou gif | `config.depoCarla = {nome, profissao, texto, img}` | 🟦 molde marcado |
| #43 | **4 fotos do formato do bumbum** (caído, achatado, quadrado, sem volume), de perfil, sem rosto | Quiz, pergunta "Qual formato é mais parecido com o seu" | 4 imagens 4:5 | `assets/img/quiz/formato-*.svg` (hoje ilustração provisória) → trocar os arquivos ou apontar em `quiz-data.js` | 🟦 ilustração provisória |

## Deploy

| # | O que é | Status |
|---|---|---|
| #32 | Secret `EASYPANEL_DEPLOY_HOOK` no GitHub (Settings → Secrets → Actions). Não é token do GitHub: é a **URL de deploy** do serviço `sites/bumbum-biquini` (Easypanel → projeto sites → bumbum-biquini → Deployments → Deploy Webhook). Sem ele, push na `main` não redeploya (o Actions só avisa). Fonte do Easypanel já está na `main` | ✅ configurado e testado (12/12) |
| #33 | ~~Pacote GHCR público~~: não precisa mais. O Easypanel builda direto do repo público (fonte git + Dockerfile). Se o repo virar **privado**, aí sim: trocar a fonte do serviço para a imagem GHCR (o Actions já publica) + token `read:packages` | ✅ resolvido |

## Técnico (quando a plataforma de checkout for definida)

| # | O que é | Onde | Status |
|---|---|---|---|
| #36 | Acesso ao app por token. **App pronto**: lê `?t=`, valida em `CONFIG.n8n.acesso` (contrato em `docs/n8n-contratos.md` §5). Falta o workflow no n8n gerar o token por compra e responder a validação. Sem `acesso`, o token é base64 (mock, qualquer um monta) | `assets/js/entitlements.js` | 🟨 falta o n8n |
| #39 | Vídeo do ritual (opcional). O app já guia por voz + ilustração. Se gravar: `.mp4` vertical curto em loop → `CONFIG.videos.ritual.src` | App, player | ⬜ opcional |
| #37 | Dedupe do Purchase real: `event_id = "purchase_" + transaction_id` dos dois lados (n8n + redirect da plataforma) | `assets/js/purchase.js` | ⬜ depende de #15 |
