# Tracking plan · Escola

Uma camada só: `track(nome, props, {eventId, only})` em `site/assets/js/track.js`.
Cada evento sai **enriquecido** e vai em fan-out para todos os adapters em `site/assets/js/adapters/`.

## Envelope (todo evento)

| campo | origem |
|---|---|
| `event_id` | uuid novo (ou o `eventId` passado, usado no dedupe do Purchase) |
| `name`, `ts`, `url`, `referrer` | evento / navegador |
| `visitor_id` | cookie 1st-party `eb_vid` (365 dias) |
| `session_id` | sessionStorage |
| `arm` | braço de preço `37` ou `67` (sticky por visitante; `?arm=` força) |
| `angle` | ângulo do anúncio (`?a=` ou substring de `utm_content`) |
| `page`, `funnel_id`, `funnel_version` | `initTracking(page)` + `CONFIG.funnel` |
| `attribution` | utm_* first/last touch, fbclid, `fbc`, `fbp`, src/sck/xcod, ad ids |
| `props` | específicas do evento (tabela abaixo) |

Modo `mock` (padrão): nenhum script externo carrega. Tudo vai para o console, para o localStorage
(`eb_events` = eventos, `eb_outbox` = payload exato de cada destino) e para o painel `?debug=1`.

## Destinos

| adapter | o que recebe | liga com |
|---|---|---|
| `gtm` | **todos** os eventos em `dataLayer` (`event: eb_<nome>`, `event_id`, `eb_page`, `eb_arm`, `eb_angle`, `visitor_id`, props achatadas `eb_*`) | `tracking.gtm.id` |
| `meta` (Pixel) | só os mapeados em `tracking.metaMap` (standard events); custom só se `sendCustomToMeta: true` | `tracking.meta.pixelId` |
| `collector` | **todos** os eventos, em lote (400 ms, até 20; clique de checkout, `quiz_complete`, `lead`, compra e `page_leave` saem na hora; `sendBeacon` no `pagehide`) → POST em `n8n.collect` (`/eb-collect`). Cada evento leva `capi: true` se estiver em `metaMap` e em `capiEvents`, com o nome/custom_data da Meta; dados privados (o nome do quiz) vão só aqui, em `private` | `n8n.collect` + modo `live` |
| `capi` | só registro local (`eb_outbox`, `via: collector`): quem manda à CAPI é o n8n a partir do coletor, sem robô | — |
| `posthog` | todos (`capture`); `identify(visitor_id)` + `register` de arm, angle, funnel_id | `tracking.posthog.key/host` |
| `clarity` | todos como `event`; tags `arm`, `angle` e `step` (quiz) | `tracking.clarity.id` |
| `utmify` | script de UTMs (com `data-utmify-prevent-xcod-sck`). **Desligado de propósito**: o site já leva as UTMs ao checkout e o `sck` é o nosso `visitor_id`. A venda entra no **Utmify interno** (dashboard Escola) por um segundo webhook da Cakto, e o Utmify atribui pelas UTMs `nome|id` do anúncio (padrão `utm_source=FB&utm_campaign={{campaign.name}}|{{campaign.id}}&utm_medium={{adset.name}}|{{adset.id}}&utm_content={{ad.name}}|{{ad.id}}&utm_term={{placement}}`). O upsell no Pix do chat leva as UTMs no `metadata` da cobrança (API da Cakto). IOF 3,5% sobre o gasto com anúncios cadastrado lá | `tracking.utmify.enabled` |

### Mapeamento Meta (`config.tracking.metaMap`)

| interno | Meta | Pixel | CAPI |
|---|---|---|---|
| `page_view` | PageView | ✔ | ✔ |
| `offer_view` | ViewContent | ✔ | ✔ |
| `cta_click`, `exit_offer_click` | InitiateCheckout | ✔ | ✔ |
| `quiz_complete` | CompleteRegistration | ✔ | — |
| `lead` | Lead | ✔ | ✔ |
| `purchase` | Purchase | ✔ (side browser) | ✔ (side server) |

**Dedupe:** Pixel e CAPI usam o mesmo `event_id` (o Pixel envia como `eventID`). No Purchase, o servidor
(postback da plataforma → n8n → CAPI) e o navegador (`fireBrowserPurchases()` na página seguinte) compartilham
o `event_id` gerado em `approve()`. Na vida real esse id precisa **ir e voltar pela plataforma**
(campo extra/sck do checkout) — ver `docs/plugar.md`.

## Dicionário de eventos

| evento | quando | props | página |
|---|---|---|---|
| `page_view` | toda página, 1x | `page` | todas |
| `page_leave` | `pagehide` (só gtm/posthog/coletor) | `page`, `seconds` | todas |
| `quiz_start` | clique no botão da capa | `angle` | quiz |
| `quiz_step_view` | cada tela exibida (exceto capa) | `step`, `id`, `total` | quiz |
| `quiz_answer` | resposta dada | `id`, `value` (+ `multi`) | quiz |
| `quiz_abandon_intercept` / `quiz_abandon_recovered` | voltar no quiz → modal / clicou continuar | `step` | quiz |
| `vsl_play` · `vsl_pause` · `vsl_progress{pct 25/50/75}` · `vsl_pitch` · `vsl_end` | player (mock ou vturb) | `vsl` (`vsl1`/`vsl2`/`popup`), `t`. Também `vsl_autoplay_muted` (navegador recusou som e tocou mudo), `vsl_autoplay_blocked` (recusou até mudo), `vsl_autoplay_retry{via, muted}` (começou no 1º toque/rolagem depois do bloqueio), `vsl_unmute` (tocou no selo de som) e `vsl_error{code}` (vídeo não carregou) | quiz, oferta |
| `lead` | WhatsApp no quiz (flag `quiz.captureWhatsapp`) | `user_data.ph` (sha256), `source` | quiz |
| `quiz_complete` | fim do loading | `answers`, `has_name`, `dor` (dor principal), `dores` (ordem de força). O nome digitado vai só ao banco | quiz |
| `offer_view` | oferta aberta | `product`, `value`, `dor` (dor principal), `dores` (ordem de força; ver `assets/js/dor.js`) | oferta |
| `offer_reveal` | botões do topo e fixo liberados (a página de vendas já abre no carregamento) | `reason`: `pitch` (tempo do vídeo), `video_fail` (erro ou sem tocar em 5 s), `scroll` (o retângulo verde "🛏️ 7 minutos na cama… R$47" do "trocando tudo isso" apareceu na tela, ou rolou até a oferta), `timeout` (70 s), `param` (`?reveal=1`); `t` (s desde o carregamento) | oferta |
| `cta_scroll` | botão do topo ou fixo clicado **antes** de a pessoa ver o preço: rola até o bloco de preço, sem checkout. Não vai pro Pixel/CAPI. Ficou fora do ar só em 27/12, quando os dois abriam o checkout direto; voltou porque convertia menos | `src` (`topo`/`sticky`) | oferta |
| `cta_click` | botão que abre o checkout (na oferta: preço, FAQ, e topo/fixo depois de ver o preço) | `product`, `value`, `coupon`, `source`, `preco_visto` (já tinha passado pelo bloco de preço; só na oferta; `false` em topo/fixo só em 27/12), `checkout_url`, `platform` | oferta, saída |
| `backredirect_trigger` | voltar depois de ver o preço | `from` | oferta |
| `exit_signal` | sinal de saída na oferta: só 2 | `kind`: `back` (voltar) ou `idle` (60 s sem tocar; não conta com a VSL tocando; quando ela pausa ou acaba, os 60 s recomeçam) | oferta |
| `exit_offer_view` / `exit_offer_click` / `exit_offer_decline` / `exit_offer_expired` | popup 50% (cupom METADE, com vídeo) → `/saida` se voltar de novo | `where`, `kind`, `coupon`, `value`, `expires_at` | oferta, saída |
| `checkout_view` · `checkout_pix_generated` · `checkout_pix_expired` · `checkout_card_refused` · `checkout_abandon` | simulador | `product`, `value`, `method` | checkout-mock |
| `purchase` | venda aprovada | `product`, `value`, `coupon`, `method`, `order_id`, `side` | checkout-mock (server) / próxima página (browser) |
| `upsell_view` | abriu o chat antigo de upsell (até 21/12; o atual está na seção "Upsell só VSL") | `product`, `value`, `method_prev` | upsell |
| `chat_step_view` / `chat_step` | cada pergunta do chat mostrada / respondida | `etapa` (texto; até 14/12 ia em `step`, que o PostHog lê como número e perde), `n` (ordem), `seg` desde a abertura / `choice`, `seg_resposta` | upsell |
| `upsell_offer_view` / `downsell_offer_view` | card de preço R$ 67 / card de 50% (R$ 33,50, a interceptação "Espera…" depois do "Agora não") | `value`, `valor_cheio`, `seg` | upsell |
| `upsell_botao` / `downsell_botao` | qual botão de pagamento apareceu | `rota` (`pix_na_tela`, `cakto_1clique`, `checkout`), `metodo_front`, `value` | upsell |
| `upsell_accept` / `upsell_decline` / `upsell_checkout` / `upsell_pix_pago` | clicou para pagar (`source`: `cakto_1click`, `pix_chat`, `checkout`) / recusou (com `ultima_etapa`) / foi ao checkout / pagou o Pix da tela (`seg_ate_pagar`) | `product`, `value` | upsell |
| `downsell_*` | mesmos sufixos para os R$ 33,50 | idem | upsell |
| `pix_chat_offer` · `pix_chat_gerado` · `pix_chat_copiar` · `pix_chat_expirou` · `pix_chat_falha` · `cakto_1click_voltou` · `cakto_upsell_fallback` | detalhes do pagamento dentro do chat | `kind` | upsell |
| `chat_leave` | saiu da página do chat (1x) | `ultima_etapa`, `n`, `respondeu`, `seg`, `viu_oferta`, `viu_downsell`, `pix_aberto`, `resultado` (`upsell_checkout`, `downsell_recusou`, `foi_pro_app`…) | upsell |
| `upsell_to_app` | recusou tudo e tocou em "Acessar meu app" | `logged` + estado do chat | upsell |
| `thankyou_view` | obrigado | `orders` | obrigado |
| `whatsapp_optin` · `app_open_click` | botões do obrigado | `from` | obrigado |
| `app_open` · `app_tab_view` · `app_bonus_view` · `app_locked_cta` | app | `day`, `products` / `tab`, `sub` / `bonus` / `product` | app |
| `ritual_play` / `ritual_complete` | ritual do dia | `day` (+ `total` dias feitos) | app |

## Banco próprio (fonte da verdade)

Tudo que o coletor recebe e tudo que a Cakto manda cai no Postgres `eb` (ver **`docs/banco-eb.md`**): visitante com
first-touch imutável, log de todos os eventos, quiz com dor, pessoa (e-mail/telefone ↔ visitantes), pedidos completos,
abandonos com `visitor_id`, formulários, log da CAPI e alertas. Chave de junção site ↔ Cakto: `sck = visitor_id`.
O PostHog recebe só `email_sha256` como propriedade da pessoa (nunca o e-mail em claro).

Leitura: página **`/dash`** (senha), com funil e régua do Ouro VTurb, receita, segmentos, cliente 360 e alertas.

## Funis para montar (PostHog)

1. **Etapa 1 → oferta:** `page_view(quiz)` → `quiz_start` → `quiz_step_view` por `id` → `quiz_complete` → `offer_view`.
   Quebrar por `angle` e `utm_content` (criativo). É aqui que fica 80% do jogo.
2. **Oferta → compra:** `offer_view` → `vsl_play(vsl2)` (autoplay) → `vsl_pitch` → `offer_reveal` → `cta_scroll` (opcional) → `cta_click` → `purchase`.
   Ler `offer_reveal` por `reason` (quantos dependem da reserva) e a taxa de `cta_click` de quem viu o preço.
   Quebrar por `arm` e ler **receita por visitante**, não taxa de conversão.
3. **Recuperação:** `backredirect_trigger` → `exit_offer_view` → `exit_offer_click`.
4. **Pós-venda:** `purchase(front)` → `upsell_view` → `upsell_accept`/`downsell_accept`; `app_open` → `ritual_complete` por `day`.

## App

App: `ritual_start`, `ritual_step` (`step`, `n`, `skipped`), `ritual_pause`/`ritual_resume`, `ritual_abandon`, `ritual_complete` (`how`: player/manual), `checkin_submit`, `reminder_add`, `app_check`, `shopping_list_share`, `app_ascension_view`/`app_ascension_click`, `app_offer_view`, `app_locked_cta`, `app_token_access`.

## Vendas do servidor e teste de preço (23/12)

- **`purchase` / `refund` (servidor)**: `eb.venda_evento`, chamado pela `eb.regua_tick` (a cada 5 min), manda ao PostHog 1 evento por pedido
  pago e por reembolso/chargeback, ligado ao visitante do site (`sck` do checkout; senão o visitante do contato). Props: `order_id`, `product`,
  `offer_type` (main | orderbump | upsell | downsell), `oferta_id`, `value` (= valor_venda), `amount`, `net`, `method`, `coupon`, `arm`, `status`,
  `side: server`. `arm` do front vem da oferta (`z3eh8ft` = 47); o resto, do braço da pessoa. É o único evento de compra no PostHog: o 1 clique
  da Cakto não volta para a página.
- **Painel "Teste de preço 37 × 47"**: receita por visitante, funil e receita por dia, por `arm`. Decidir pela receita por visitante.

## Upsell só VSL (27/12, `/upsell/`)

Comprou o front → cai direto no vídeo. Sem ficha e sem devolutiva (eventos `devolutiva_*`, `anamnese_*` e `upsell_scroll {secao: ficha}` acabaram em 27/12).
Eventos que nascem na página levam `fluxo: 'vsl'` e `tela` (a tela em que ela está); os do player levam `vsl: 'acomp'`. `page` = `upsell` (ou `app`).

**Telas** (`tela`): `1_video` · `2_vai_desistir` · `3_oferta` · `pix_oferta` · `cartao_oferta` · `5A_downsell` (saiu antes do preço) · `5_downsell` (recusou) ·
`pix_downsell` · `cartao_downsell` · `6_comprou` · `7_liberado` · `8_app_espera` e `9_app_convite` (no app).

| evento | quando | props |
|---|---|---|
| `upsell_view` | abriu a página | `origem`: compra, mensagem, mensagem_downsell, app_video, app_oferta, app_pulou, volta_1clique; `retomou`, `has_email` |
| `upsell_tela` | cada tela aberta | `tela`, `n` (ordem na visita), `de`, `motivo`, `seg_total` |
| `upsell_tela_saida` | trocou de tela, ou a aba sumiu/fechou | `tela`, `seg` (tempo nela), `para` (próxima tela ou `fora`), `motivo` |
| `upsell_volta_aba` | a aba reapareceu | `seg_fora` |
| `upsell_toque` | qualquer botão, link ou toque no vídeo | `botao`, `seg_na_tela`, `preco_visivel` |
| `vsl_ponto` | 1x a cada 15 s de vídeo alcançados: **curva de retenção** | `seg`, `trecho`, `mudo` |
| `vsl_saida` | **onde ela largou o vídeo** | `seg`, `trecho`, `max_seg`, `assistido_s`, `motivo` (fechou, aba_escondida, pagamento, saiu_antes_do_preco, recusou_oferta…), `mudo`, `vez` |
| `vsl_volta` | voltou para a aba do vídeo | `seg`, `seg_fora` |
| `vsl_inicio` | o vídeo começou a andar de verdade | `ms` (do vídeo aparecer até andar), `pagina_ms` (desde que ela abriu a página), `buffer_s` |
| `upsell_ficou` / `upsell_saiu_antes_do_preco` | resposta à tela 2 | `t_video` |
| `upsell_pitch_reveal` → `upsell_offer_view` | o preço apareceu | `motivo`: pitch, fim, video_fail, seguranca, do_app, ja_viu, retomou_pix; `metodo_front`, `seg_ate_preco` |
| `upsell_cta_click` / `upsell_nao_click` | respondeu à oferta (só a 1ª resposta) | `posicao`: topo, preco, final, fixo, voltar, voltar_pagamento, pagamento; `seg_na_tela` |
| `upsell_accept` → `upsell_botao` | rota de pagamento | `rota`: pix_na_tela, cakto_1clique |
| `pix_chat_gerado` · `pix_chat_copiar` · `pix_chat_retomado` · `upsell_pix_pago` · `pix_chat_expirou` | Pix na tela | `kind`, `value`, `seg_ate_pagar` |
| `upsell_checkout` / `upsell_volta_checkout` | foi ao checkout / voltou sem comprar | `source` / `kind`, `via`, `seg_fora` |
| `downsell_*` | os mesmos, no downsell | `variante` (5 ou 5A), `motivo` |
| `upsell_fim` | terminou (comprou ou recusou tudo): abre o app antes dos 15 min | `comprou` |
| `upsell_horario` · `acomp_start_click` | escolheu a hora / chamou a Bia | `horario` |
| `upsell_porta_app` | o app mandou para o vídeo | `qual`: espera (tela 8), convite (tela 9) |
| `purchase` (servidor) | pagou: **é a venda que vale** | `product: acomp` (R$ 97) ou `acompanhamento` (R$ 47) |

**Em todo evento:** `carga_id` (um por carregamento de página), `origem`, `metodo_front` (assim que o servidor responde; `upsell_metodo` marca esse momento, 1x) e `preco_aberto`.
**Tempo:** `seg` conta só o que ela viu com a aba na tela; `seg_relogio` conta o relógio. No vídeo, `assistido_s` = segundos que rodaram e `assistido_som_s` = com som;
`pulou: true` = o ponto foi alcançado arrastando a barra. `vsl_retomou {seg}` = recarregou no meio e o vídeo seguiu dali (os pontos já contados não se repetem).
**Não confundir:** preço apareceu = `upsell_offer_view`; `upsell_offer_seen` = ela rolou até o bloco completo. Venda = `purchase` do servidor com `product` `acomp` ou `acompanhamento`, nunca `upsell_fim`.
`upsell_pix_pago {tarde: true}` = pagou, saiu da tela do Pix e a confirmação chegou depois.
**E-mail:** sai da barra de endereço antes do 1º evento (`site/assets/js/privado.js`) e o que escapar é apagado antes de ir ao PostHog. Vale desde 27/12; o histórico anterior ainda tem e-mail em URL.
Trechos do vídeo: `CONFIG.videos.acomp.trechos` (16, do gancho ao fim).
**Ponto de saída de verdade:** maior segundo entre `vsl_ponto.seg` e `vsl_saida.max_seg` da pessoa. "Saiu" = o último `vsl_saida` (fechou ou aba_escondida) não tem atividade depois;
"sumiu sem aviso" = não houve `vsl_saida` (celular matou a aba). Quem foi copiar o Pix no banco não conta: enquanto paga, o vídeo não emite saída.
**Limite conhecido:** se ela não tocou em nada na página, o Chrome pula a tela 2 e o "voltar" sai do site (regra do navegador): aparece como `vsl_saida {motivo: fechou}`.
Painel no PostHog: **"Upsell só VSL"** (funil por tela, retenção por segundo, ponto de saída, por método de pagamento e braço de preço).
