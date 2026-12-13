# Tracking plan · Efeito Biquíni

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
| `capi` (n8n) | os listados em `tracking.capiEvents` → POST em `n8n.events` (o n8n chama a CAPI com o token) | `n8n.events` |
| `posthog` | todos (`capture`); `identify(visitor_id)` + `register` de arm, angle, funnel_id | `tracking.posthog.key/host` |
| `clarity` | todos como `event`; tags `arm`, `angle` e `step` (quiz) | `tracking.clarity.id` |
| `utmify` | script de UTMs; registra o link do checkout no `cta_click`. A venda chega via integração da plataforma | `tracking.utmify.enabled` |

### Mapeamento Meta (`config.tracking.metaMap`)

| interno | Meta | Pixel | CAPI |
|---|---|---|---|
| `page_view` | PageView | ✔ | ✔ |
| `offer_view` | ViewContent | ✔ | ✔ |
| `cta_click`, `exit_offer_click`, `discount20_click` | InitiateCheckout | ✔ | ✔ |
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
| `page_leave` | `pagehide` (só gtm/posthog) | `page`, `seconds` | todas |
| `quiz_start` | clique no botão da capa | `angle` | quiz |
| `quiz_step_view` | cada tela exibida (exceto capa) | `step`, `id`, `total` | quiz |
| `quiz_answer` | resposta dada | `id`, `value` (+ `multi`) | quiz |
| `quiz_abandon_intercept` / `quiz_abandon_recovered` | voltar no quiz → modal / clicou continuar | `step` | quiz |
| `vsl_play` · `vsl_pause` · `vsl_progress{pct 25/50/75}` · `vsl_pitch` · `vsl_end` | player (mock ou vturb) | `vsl` (`vsl1`/`vsl2`), `t` | quiz, oferta |
| `lead` | WhatsApp no quiz (flag `quiz.captureWhatsapp`) | `user_data.ph` (sha256), `source` | quiz |
| `quiz_complete` | fim do loading | `answers`, `has_name` | quiz |
| `offer_view` | oferta aberta | `product`, `value`, `dor` (dor principal), `dores` (ordem de força; ver `assets/js/dor.js`) | oferta |
| `offer_reveal` | página de vendas aberta (pitch do vídeo) | — | oferta |
| `discount20_view` / `discount20_click` | pausou a VSL 2 (em qualquer momento) / clicou no 20% (miniatura da pausa **ou** popup de saída nível 1) | `coupon`, `source` | oferta |
| `cta_click` | qualquer botão de compra | `product`, `value`, `coupon`, `source`, `checkout_url`, `platform` | oferta, saída |
| `backredirect_trigger` | voltar depois de ver o preço | `from` | oferta |
| `exit_signal` | sinal de saída na oferta (liga desde o carregamento, sem esperar o vídeo) | `kind`: `back` (voltar), `mouse` (mouse saiu pelo topo), `tab` (trocou de aba e voltou), `scroll` (rolou rápido pra cima) | oferta |
| `exit_offer_view` / `exit_offer_click` / `exit_offer_decline` / `exit_offer_expired` | escada de saída: popup 20% (`level` 1, cupom VINTE) → popup 50% (`level` 2, cupom METADE) → `/saida` | `where`, `level`, `kind`, `coupon`, `value`, `expires_at` | oferta, saída |
| `checkout_view` · `checkout_pix_generated` · `checkout_pix_expired` · `checkout_card_refused` · `checkout_abandon` | simulador | `product`, `value`, `method` | checkout-mock |
| `purchase` | venda aprovada | `product`, `value`, `coupon`, `method`, `order_id`, `side` | checkout-mock (server) / próxima página (browser) |
| `upsell_view` / `upsell_accept` / `upsell_decline` / `upsell_checkout` | Acelerador | `product`, `value`, `method_prev` | upsell |
| `downsell_*` | Lista (mesmos sufixos) | idem | downsell |
| `thankyou_view` | obrigado | `orders` | obrigado |
| `whatsapp_optin` · `app_open_click` | botões do obrigado | `from` | obrigado |
| `app_open` · `app_tab_view` · `app_bonus_view` · `app_locked_cta` | app | `day`, `products` / `tab`, `sub` / `bonus` / `product` | app |
| `ritual_play` / `ritual_complete` | ritual do dia | `day` (+ `total` dias feitos) | app |

## Funis para montar (PostHog)

1. **Etapa 1 → oferta:** `page_view(quiz)` → `quiz_start` → `quiz_step_view` por `id` → `quiz_complete` → `offer_view`.
   Quebrar por `angle` e `utm_content` (criativo). É aqui que fica 80% do jogo.
2. **Oferta → compra:** `offer_view` → `vsl_play(vsl2)` → `vsl_pitch` → `offer_reveal` → `cta_click` → `purchase`.
   Quebrar por `arm` e ler **receita por visitante**, não taxa de conversão.
3. **Recuperação:** `backredirect_trigger` → `exit_offer_view` → `exit_offer_click`; `discount20_view` → `discount20_click`.
4. **Pós-venda:** `purchase(front)` → `upsell_view` → `upsell_accept`/`downsell_accept`; `app_open` → `ritual_complete` por `day`.

## Espelho do Dia 21 (quiz, tela `espelho`) e app

Nenhuma imagem é enviada: a câmera, a pose (MediaPipe em `/assets/vendor/mediapipe`) e o efeito rodam no celular. Só vão os eventos abaixo.

| Evento | Quando | props |
|---|---|---|
| `espelho_view` | tela aparece | — |
| `espelho_model_ready` / `espelho_model_error` | modelo de pose carregou / falhou | — |
| `espelho_start` | tocou "Ver meu bumbum no dia 21" | — |
| `espelho_camera_ok` / `espelho_camera_denied` | câmera abriu / negada | `facing` / `err` |
| `espelho_pose_found` | achou o corpo | `de_lado` |
| `espelho_manual_tap` | tocou no bumbum (sem pose) | — |
| `espelho_level` | trocou Hoje / Dia 7 / 14 / 21 | `level` |
| `espelho_flip` | trocou câmera | `facing` |
| `espelho_capture` / `espelho_save` | gerou / salvou a foto hoje × dia 21 | `found`, `manual` |
| `espelho_skip` / `espelho_next` | pulou / seguiu | `how`, `found`, `manual` |

App: `ritual_start`, `ritual_step` (`step`, `n`, `skipped`), `ritual_pause`/`ritual_resume`, `ritual_abandon`, `ritual_complete` (`how`: player/manual), `checkin_submit`, `reminder_add`, `app_check`, `shopping_list_share`, `app_ascension_view`/`app_ascension_click`, `app_offer_view`, `app_locked_cta`, `app_token_access`.
