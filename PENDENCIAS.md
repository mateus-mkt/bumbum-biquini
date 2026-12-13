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
| #5 | Conteúdo dos bônus em vídeo/PDF | App, aba Bônus | opcional | `assets/js/bonus-content.js` (texto já escrito) | ✅ texto pronto no app (revisão profissional no #38) |

## Prova social

| # | O que é | Onde aparece | Formato | Onde trocar | Status |
|---|---|---|---|---|---|
| #6 | Relatos do beta (prints do WhatsApp, dia 7) + % de satisfação | Oferta, bloco "Prova" (**caixas de relato removidas da tela em 13/12**; voltar ao ter prints; % de satisfação aparece sozinha com `config.satisfacao`) | print 9:14, nome + idade + frase **real e autorizada** | `oferta/index.html` (`.proof`) + `config.satisfacao` | 🟨 |
| #7 | Fotos de alunas (antes × depois, sem rosto) | Uma por lugar, nunca repetida: capa → prova do quiz → topo do resultado → prova 2 do quiz → bloco Prova (2) → antes do preço (a partir da 7ª) | `scripts/proof.py` → `assets/img/provas/` + `config.provas` (ordem = prioridade) | ✅ 6 no ar (12/12). Dono confirmou que são reais e autorizadas: guarde os termos. Mais fotos entram sozinhas nos lugares vazios |
| #8 | Nº de alunas | Capa, quiz, oferta | `config.alunas` | ✅ "+2.000 alunas" (nº informado pelo dono, alunas de outros produtos). O texto não diz que fizeram este ritual |

## Imagens e identidade

| # | O que é | Onde aparece | Formato | Onde trocar | Status |
|---|---|---|---|---|---|
| #9 | Logo / identidade | Cabeçalho do quiz e do app, favicon, ícone do app instalado | PNG | `assets/img/logo-wordmark.png` (cabeçalho: palavra azul-marinho + onda coral, fundo transparente), `icon-192/512/maskable-512.png` (favicon + PWA) | ✅ **logo FINAL (a da praia, enviada em 13/12) aplicada**: ícone/favicon = a imagem inteira; ícone maskable = a imagem a 68% sobre fundo borrado; cabeçalho = palavra recortada com transparência. Substitui a logo pêssego anterior., recortada de uma imagem pequena (~3× ampliada): se quiser nitidez em tamanho grande, peça versão em alta resolução/SVG. Originais em `logo-efeito-biquini/` |
| #10 | Mockup do app (celular com o ritual) | Oferta | 4:5 | `assets/img/mockup-app.webp` (screenshot real do `/app/` em moldura de celular) | ✅ feito (13/12) |
| #11 | Capas: 3 bônus, Acelerador, Lista, Barriga | Oferta (bônus), upsell, downsell | 4:3 | `assets/img/capa-*.webp` (geradas no estilo da marca, sem foto) | ✅ feito (13/12), podem ser trocadas por arte do designer |
| #12 | Ilustrações das perguntas | Quiz | 4:3, sem close | `quiz-data.js` (`photo` = foto pronta em `assets/img/quiz/`, `img` = mock) | ✅ escada, formato (silhueta) e biquíni (canga na praia) no ar (12/12) |
| #13 | Imagem da etapa 1 por ângulo | Capa do quiz | 16:9, cena do dia a dia | `quiz.js` (capa) | ✅ a capa usa foto de aluna (`config.provas`); o mock só aparece se não houver foto |
| #14 | Ícone do app (PWA) | App instalado | PNG 192/512/maskable | `assets/img/icon-*.png` + `app/manifest.webmanifest` + apple-touch-icon | ✅ feito (13/12) |

## Negócio

| # | O que é | Onde aparece | Onde trocar | Status |
|---|---|---|---|---|
| #15 | Plataforma de checkout + links (front 37/67, acelerador 97/167, lista 47/87, barriga 47) + cupons METADE e VINTE + upsell one-click | Todos os botões de compra | `config.checkout.platform` + `checkout.links.cakto` | 🟨 **Cakto escolhida (13/12).** Código pronto (`platform:'cakto'`, link `pay.cakto.com.br/<id da oferta>`, `?coupon=`, UTMs, `sck`=visitor_id, testado no e2e). **Criado na conta Cakto via MCP (13/12):** 4 produtos do Efeito Biquíni e as ofertas, com os ids já colados em `checkout.links.cakto`: front 37=`6qqyuyb`, 67=`3e5gaxo`; acelerador 97=`4dks4u3`, 167=`gqnkamg`; lista 47=`x7tv2b3`, 87=`3fevky3`; barriga 47=`34vuznk` (mesma oferta nos 2 braços). **Preço (decisão 13/12): só o braço R$67 recebe tráfego** (`config.ab.arms = {'37':0,'67':100}`; as ofertas de R$37 seguem na Cakto sem uso; `?arm=37` ainda força o braço 37 para QA). A compra de teste usa a oferta R$67 (`3e5gaxo`). **Falta (painel, a API não cobre):** (1) cupom `METADE` 50% **só no produto front** (a Cakto não aceita 2 cupons com o mesmo nome; o site só usa o cupom no front; sem endpoint de cupom na API); (2) ✅ `checkout.platform = 'cakto'` ligado em 13/12 (por ordem sua, antes da compra de teste; cupom METADE e webhook já feitos). Upsell/downsell: na Cakto, produto Efeito Biquíni → Upsell e Downsell → ativar "página personalizada" e colar `https://escoladobumbum.com.br/upsell/`; **Upsell: botões 1-clique da Cakto colados em `/upsell/` (13/12; oferta `gqnkamg` = Acelerador R$167; aceitar → `/obrigado/`, recusar → `/downsell/`; só aparecem com `platform:'cakto'`). Downsell: botões 1-clique colados em `/downsell/` (oferta `3fevky3` = Lista R$87; aceitar e recusar → `/obrigado/`).** Falta conferir no teste real onde o comprador cai depois do clique; (3) conferir no painel o link `pay.cakto.com.br/<oferta>` (não testado daqui: host fora da rede); (4) conteúdo/entrega dos produtos e upsell one-click pelo Gerador de Upsell. Sobra o `VINTE`: o popup de 20% foi removido, não precisa mais |
| #16 | Turma / vagas | Barra de urgência, "restam N vagas" | `config.turma` (`comecaHoje: true` = "Turma começa HOJE" + contagem até meia-noite) | 🟦 "começa HOJE" + vagas do dia 34 → mín. 2 (−1 a cada 45 min; na prática o menor é 3), por decisão (12/12) |
| #17 | Preço médio: 1 mês de academia, creme, procedimento | Quiz (tela "quanto custa") e oferta ("trocando tudo isso") | `config.ancoragem` | 🟨 **academia R$110** e **creme R$110** preenchidos (13/12); **procedimento: R$ 5.000, número dado pelo dono (13/12), sem fonte checada**. Fontes (vindas de busca, eu não abri as páginas, **conferir**): mensalidade média R$110,85 (CupomValido, com base Numbeo; fonte fraca) × R$229–262 em grandes redes de SP/RJ/POA/BSB (Proteste, mar/2024) × Smart Fit a R$99,90 (Diário do Comércio); creme "Bumbum Cream" R$109,99 (Araújo) a R$129,90 (Drogasil), faixa de farmácia R$25–130; procedimento: preenchimento com ácido hialurônico R$800–1.500 **por ml** (Catraca Livre 2026), sem total por protocolo. A capa do ângulo *academia* diz "R$100/mês": bate com rede popular, não com a média de grandes redes |
| #18 | Valor "de" do app e dos bônus | Oferta ("Tudo isso de…") | `config.appValue`, `config.bonus[].value` | 🟨 (hoje 97+47+37+27) |
| #19 | Razão social + CNPJ | Páginas legais (rodapé removido em 13/12) | `config.empresa` | 🟦 mock |
| #20 | E-mail e WhatsApp de suporte | Obrigado, app (rodapé removido em 13/12) | `config.empresa.email/whatsapp` | 🟦 mock |
| #21 | Domínio próprio | Deploy | 🟨 **`escoladobumbum.com.br` configurado em 13/12:** DNS na Hostinger (A `@` → 147.79.83.1, TTL 300; `www` já era CNAME para o apex) e domínios `escoladobumbum.com.br` + `www.` adicionados ao serviço `sites/bumbum-biquini` no Easypanel (https). n8n: `allowedOrigins` dos 3 webhooks e `APP_URL` do e-mail de acesso agora usam o domínio novo. **Não consegui abrir o domínio daqui (host fora da rede): conferir no navegador se o certificado HTTPS já foi emitido** (depende do DNS propagar). O host `sites-bumbum-biquini.lyv8st.easypanel.host` continua funcionando (e é o que o smoke do CI usa). Falta: allowlist do domínio no Meta (ver resposta) |

## Rastreamento

| # | O que é | Onde trocar | Status |
|---|---|---|---|
| #22 | Meta Pixel do Efeito Biquíni: ID `29533713639628194` (passado por você em 13/12) já está em `config.tracking.meta.pixelId` e no `PIXEL_ID` dos 2 workflows; `tracking.mode:'live'` ligado em 13/12. **Não confirmei o Pixel pelo Meta Ads MCP** (não aparece nas 17 contas conectadas), mas a CAPI aceitou ID+token (`events_received:1`). Conferir no Gerenciador de Eventos se o PageView de teste (`event_id eb_teste_validacao_001`) chegou no dataset certo | `config.tracking.meta.pixelId` | ✅ no ar (conferir no Gerenciador) |
| #23 | Token da Meta CAPI: **dentro dos nós HTTP dos 2 workflows do n8n** (header `Authorization`), por decisão sua em 13/12 (o n8n MCP não cria credencial). Visível a quem abre/exporta o workflow. Nunca no site nem no repo. O token foi colado no chat: se quiser, gere outro no Gerenciador e troque nos 2 nós (`Enviar evento à API de Conversões` e `Enviar Purchase à API de Conversões`) | n8n | ✅ validado (`events_received:1`) |
| #24 | GTM ID | `config.tracking.gtm.id` | 🟦 mock |
| #25 | PostHog. **Decisão (13/12): o projeto "Técnica & Testemunho" (id 669233) foi renomeado para "Efeito Biquíni" e reaproveitado**; a chave `phc_…` (pública) já está em `config.tracking.posthog`. O plano da organização permite 1 projeto e a API não apaga projeto (só pela UI). Os eventos antigos do congresso continuam no projeto: filtrar por `$host` (o filtro de conta de teste já exclui localhost). O site do congresso (`tecnicaetestemunho.alinefilgueiras.com.br`) usa a MESMA chave e continua mandando eventos pra cá: se quiser separar, apague o projeto na UI do PostHog e crie outro. **Falta:** `tracking.mode: 'live'` no lançamento (junto com `platform:'cakto'`) | `config.tracking.posthog` | 🟨 chave posta, mode ainda mock |
| #26 | Clarity ID | `config.tracking.clarity.id` | 🟦 mock |
| #27 | Utmify: conta + integração com a plataforma + conferir o snippet | `config.tracking.utmify.enabled` + `adapters/utmify.js` | 🟦 mock |
| #28 | Webhooks n8n (eventos, lead, postback, whatsapp, acesso, relato) | `config.n8n` — contratos em `docs/n8n-contratos.md` | 🟨 **5 workflows PUBLICADOS** (n8n.automato.pro): `EB · Eventos do site → Meta CAPI` (`/eb-events`), `EB · Cakto → vendas + Purchase CAPI` (`/eb-cakto`), `EB · Acesso ao app` (`/eb-acesso`), `EB · Lead, WhatsApp e relatos` (`/eb-form`) e `EB · Alertas de erro` (grava na tabela `EB · Alertas`; **sem e-mail/WhatsApp, por decisão sua em 13/12**). `config.n8n.events/lead/whatsapp/relato/acesso` preenchidos; `postback` segue vazio. **Segurança (13/12):** eventos e formulário só aceitam `Origin` do nosso domínio, ids e telefone são validados, o acesso valida o formato do token, o webhook da Cakto confere o `secret` do corpo (HTTPS) e descarta o resto, e recusas da CAPI/e-mail viram linha em `EB · Alertas`. **Limite:** a checagem de Origin não é autenticação (`curl` forja o header); `eb-form` e `eb-events` ainda aceitam lixo de quem quiser. HMAC `X-Cakto-Signature` não implementado (exige `crypto` no Code node, não verificado). **Testado:** normalizador da Cakto offline com payloads no formato da doc (15 casos: aprovado, upsell, downsell, lista V2, Pix, abandono, refund, secret errado, evento fora da lista, produto desconhecido, cupom 100%); eventos → CAPI `events_received:1`. **Não testado:** compra ponta a ponta, e-mail SES real pelo n8n, `Purchase` real. **Falta:** versão da Graph API (`v21.0` depreciada; não sei a atual). 2 linhas `TESTE` ficaram em `EB · Alertas` (sem ferramenta para apagar) | 🟨 aguarda compra de teste |

## Texto a validar

| # | O que é | Onde | Status |
|---|---|---|---|
| #29 | Referências científicas da oferta ("Por que funciona") | Oferta | 🟨 **Preenchido (13/12) com as 8 referências que já estão na página do Murilo** (murilopersonal.com/bum-gg-rp/): Neto 2020, Contreras 2015, Williams 2021, Reiman 2012, Crow 2012, McCann 2017, Parr 2017, Khayambashi 2022. **Eu NÃO consegui conferir nenhuma nos índices** (PubMed barra robô; PMC só renderiza no navegador): conferir título/ano/volume/páginas antes de escalar, principalmente a nº 8. O texto diz só que os estudos medem **ativação muscular**, não promete resultado |
| #30 | Política de privacidade e termos (LGPD) | `legal/privacidade.html` e `legal/termos.html` | 🟨 **Escritos e no ar (13/12)**: controlador, dados, bases legais, compartilhamento (Cakto, Meta, PostHog, AWS SES, n8n), cookies, direitos, retenção, garantia de 7 dias. **Não é parecer de advogado.** A linha da empresa segue com os dados pendentes (#19). As páginas **não têm link** nas telas (rodapé removido a pedido): a URL existe para a Meta/Cakto pedirem |
| #31 | ~~Frase de segurança~~ | — | ❌ removida a pedido (12/12): sem aviso médico no quiz, oferta, app e rodapé. Correção de dor virou dica de técnica dentro do ritual |
| #34 | Conteúdo do Acelerador e da Lista (regra do prato, 3 leis, cardápio 21 dias = 84 refeições, compras por semana, trocas, 10 receitas) | App, aba 🍽️ Prato · `assets/js/produtos/acelerador.js`, `lista.js` | ✅ escrito, revisar (#38) |
| #35 | Conteúdo do Barriga de Biquíni (14 dias, 8 hábitos diários, respiração na cama, estufa × desincha, cardápio 3 dias) | App, aba 🔥 Barriga · `assets/js/produtos/barriga.js` | ✅ escrito, revisar (#38) |
| #38 | **Revisão profissional** do ritual (`assets/js/ritual-data.js`), do cardápio/lista e do protocolo da barriga. Escrito pela equipe com movimentos de baixo impacto e comida de mercado | App | ⬜ antes de escalar |
| #40 | Copy de pós-venda (WhatsApp + e-mail por evento) | `docs/pos-venda.md` | ✅ escrita, revisar e subir no n8n |
| #41 | Vídeo curto do popup de saída 50% (30–60 s, 9:16: "espera, metade do preço só agora") | Oferta, popup | vturb, 9:16 | `videos.popup.vturbId` (mesma conta) + `pitchSeconds` | 🟦 mock |
| #42 | Caso da **Carla (contadora, passa o dia sentada)**: foto antes × depois + texto | Quiz, tela "Você não está sozinha", abaixo do botão | `config.depoCarla` + `assets/img/quiz/carla.webp` | 🟨 **Preenchido (13/12)** com a foto que você mandou (lado a lado, de perfil). **O texto é meu**, sem número nem prazo ("o bumbum que estava desligado voltou a aparecer"): confirmar com a Carla e ter a autorização de imagem |
| #43 | ~~4 fotos do formato do bumbum~~ | Quiz, pergunta "Qual formato é mais parecido com o seu" | 4 imagens | `assets/img/quiz/formato-*.webp` | ✅ fotos recebidas (13/12), recortadas da grade 2×2 |
| #44 | **Comentários estilo Instagram** na capa do quiz | Quiz, capa | `config.comentarios` (lista de `{user, text, time, likes, replies}`) | 🟨 **3 comentários no ar (13/12)**, vindos de prints que o dono mandou (Nathy R., Fernanda A., Daniela C.; sobrenome abreviado). Atenção: são comentários sobre um conteúdo explicativo ("top demais essa explicação prof"), não relatos de resultado do ritual: bons como prova de audiência, não de resultado. Confirmar que são de perfil/post do dono e se quer trocar nome/foto |

## Deploy

| # | O que é | Status |
|---|---|---|
| #32 | Secret `EASYPANEL_DEPLOY_HOOK` no GitHub (Settings → Secrets → Actions). Não é token do GitHub: é a **URL de deploy** do serviço `sites/bumbum-biquini` (Easypanel → projeto sites → bumbum-biquini → Deployments → Deploy Webhook). Sem ele, push na `main` não redeploya (o Actions só avisa). Fonte do Easypanel já está na `main` | ✅ configurado e testado (12/12) |
| #33 | ~~Pacote GHCR público~~: não precisa mais. O Easypanel builda direto do repo público (fonte git + Dockerfile). Se o repo virar **privado**, aí sim: trocar a fonte do serviço para a imagem GHCR (o Actions já publica) + token `read:packages` | ✅ resolvido |

## Técnico (quando a plataforma de checkout for definida)

| # | O que é | Onde | Status |
|---|---|---|---|
| #36 | Acesso ao app por token. **App pronto**: lê `?t=`, valida em `CONFIG.n8n.acesso`. **n8n publicado (13/12):** `EB · Acesso ao app` busca o pedido aprovado do token e devolve **todas** as compras do mesmo e-mail (front + upsell/downsell/barriga); reembolso/chargeback revogam. **E-mail de acesso por AWS SES** (credencial `AWS SES · Efeito Biquíni` ligada; remetente `acesso@msg.automato.pro`) montado no workflow da Cakto: 1 e-mail por pedido aprovado, link `/app/?t=<id do pedido>`. Se a Cakto reenviar o mesmo webhook, o e-mail sai 2x (mesmo link, sem dano). A Cakto só manda um link fixo por produto (`emailAccessLink`), sem token por comprador, por isso o envio é nosso. **Não testado:** envio real pelo n8n e abertura do app com token de compra real (compra de teste) | `assets/js/entitlements.js` | 🟨 aguarda compra de teste |
| #39 | Vídeo do ritual (opcional). O app já guia por voz + ilustração. Se gravar: `.mp4` vertical curto em loop → `CONFIG.videos.ritual.src` | App, player | ⬜ opcional |
| #37 | Dedupe do Purchase real. **Decisão (13/12): Purchase só server-side**, pelo n8n a partir do webhook da Cakto, com `event_id = purchase_<id do pedido>`. O browser NÃO dispara Purchase com plataforma real (não há id comum: o redirect `?callback=` exige liberação do Compliance da Cakto e o upsell tem precedência sobre ele). **Riscos:** (1) NÃO configurar Pixel/Meta no produto da Cakto, senão ela dispara InitiateCheckout/Purchase por conta própria sem o nosso event_id e duplica; (2) qualidade do match depende de e-mail/telefone hasheados + fbp/fbc/IP/UA recuperados da tabela `EB · Visitantes` via `sck`=visitor_id | `assets/js/purchase.js` + workflow n8n `EB · Cakto → vendas` | 🟨 workflow publicado; aguarda compra de teste. A doc da Cakto lista `fbc`/`fbp` no webhook: o Purchase usa os do payload e, se faltar, os do visitante (`sck`)
