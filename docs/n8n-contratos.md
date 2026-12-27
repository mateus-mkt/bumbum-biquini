# Contratos n8n · Escola

O site fala com o n8n por **4 webhooks** (URLs em `site/assets/js/config.js → CONFIG.n8n`).
Vazio = não envia nada (hoje é assim: tudo vai só pro log local `eb_outbox`).

> ⚠️ O site envia com `navigator.sendBeacon` / `fetch(no-cors)` e `Content-Type: text/plain`, para não
> travar a navegação nem disparar preflight de CORS. **No n8n, o Webhook precisa ler o corpo bruto e fazer
> `JSON.parse`** (Webhook → Options → *Raw Body*, depois um Code/Set). Não dá pra devolver resposta útil ao site.

> 🔒 Token da CAPI, chaves de plataforma e afins ficam **só no n8n** (credentials). Nada disso vai no site/repo.

---

## 0. `n8n.collect` — coletor de todos os eventos (14/12, substitui o item 1)

`POST https://n8n.automato.pro/webhook/eb-collect` (workflow `Escola · Coletor de eventos`, `x8FQM0NSZjvfmW2V`), enviado pelo
`adapters/collector.js` em lote:

```json
{ "v": 1, "sent_at": "2026-12-15T10:00:00.000Z", "who": { "email": "<se o app/chat já souber>" },
  "events": [ { "event_id": "…", "name": "quiz_complete", "ts": "…", "url": "…", "visitor_id": "…", "session_id": "…",
                "page": "quiz", "arm": "37", "angle": "praia", "attribution": { … }, "props": { "dor": "praia", "dores": ["praia","calca"] },
                "private": { "nome": "Joana" }, "capi": true, "meta": { "event_name": "CompleteRegistration", "custom_data": { … } } } ] }
```

Fluxo: valida o lote (Origin dos 3 domínios, ids, tamanho) → `eb.ingest_events(lote, ip, ua)` grava tudo e devolve
só os eventos humanos com `capi:true`, já no formato da Graph API → CAPI (`/{graph_version}/{pixel_id}/events`) →
`eb.log_capi_lote`. Robô (IP da Meta, UA de robô/headless) é gravado com `is_bot` e **não vai à Meta**.
O `/eb-events` antigo foi despublicado em 14/12, depois do deploy do site novo.

## 1. `n8n.events` — eventos server-side → Meta CAPI (LEGADO, ver item 0)

Enviado pelo adapter `capi` (`adapters/capi-n8n.js`) para os eventos em `CONFIG.tracking.capiEvents`.

```json
{
  "source": "browser",
  "event_name": "InitiateCheckout",
  "internal_event": "cta_click",
  "event_id": "3f6c…",
  "event_time": 1765550000,
  "event_source_url": "https://…/oferta/?utm_source=…",
  "action_source": "website",
  "user_data": { "external_id": "<visitor_id>", "fbp": "fb.1.…", "fbc": "fb.1.…", "client_user_agent": "…", "ph": ["<sha256>"] },
  "custom_data": { "currency": "BRL", "value": 37, "content_ids": ["front"], "content_name": "…" },
  "context": { "arm": "37", "angle": "paradoxo", "page": "oferta", "session_id": "…", "funnel_id": "eb-quiz-v1" },
  "attribution": { "utm_source": "…", "utm_campaign": "…", "fbclid": "…", "first": { … } }
}
```

**Fluxo sugerido:** Webhook → parse → pegar `client_ip_address` do header (`x-forwarded-for`) →
hash SHA-256 de `external_id` → HTTP Request `POST https://graph.facebook.com/v{versão}/{PIXEL_ID}/events`
com `data: [ { event_name, event_id, event_time, event_source_url, action_source, user_data, custom_data } ]`
→ (opcional) gravar em tabela p/ auditoria. **Não reenviar Purchase daqui** quando o Purchase oficial vier do postback (item 3).

## 2. `n8n.lead` — WhatsApp capturado no quiz

Só se `CONFIG.quiz.captureWhatsapp = true` (variante Teste D).

```json
{ "phone": "5511999999999", "nome": "Joana", "respostas": { "idade": "35-44", "horas": "6-8", … }, "visitor_id": "…" }
```

**Fluxo sugerido:** salvar contato + respostas (CRM/planilha) → mensagem D+0 com o resultado do teste e
link da oferta já com `?vid=<visitor_id>&utm_source=whatsapp` → se não comprou em X h, lembrete com 20%.

## 3. `n8n.postback` — vendas e status da plataforma de checkout

Hoje é **simulado** pela página `/checkout-mock/` (`assets/js/purchase.js → platformPostback`).
No real, cada plataforma manda o próprio formato: o n8n **normaliza para este contrato** e segue daí.

```json
{
  "platform": "mock|hotmart|kiwify|payt",
  "event": "purchase_approved | pix_generated | pix_expired | card_refused | abandoned | refunded | chargeback",
  "ts": "2026-12-12T10:00:00.000Z",
  "order_id": "MOCK-AB12CD",
  "event_id": "<uuid usado também pelo Purchase do browser>",
  "product": "front | acelerador | barriga | cha | combo",
  "arm": "37",
  "value": 37,
  "currency": "BRL",
  "coupon": "METADE",
  "method": "card | pix",
  "customer": { "name": "…", "email": "…", "phone": "…" },
  "tracking": { "visitor_id": "…", "utm_source": "…", "utm_medium": "…", "utm_campaign": "…", "utm_content": "…", "utm_term": "…", "src": "…", "sck": "…", "fbclid": "…" }
}
```

**Fluxos sugeridos por `event`:**

| event | ação |
|---|---|
| `purchase_approved` | CAPI `Purchase` com **o mesmo `event_id`** (dedupe com o browser) + hash de email/telefone · liberar acesso ao app · boas-vindas WhatsApp/e-mail · Utmify recebe pela integração nativa da plataforma |
| `pix_generated` | recuperação Pix: WhatsApp em ~5 min com o copia-e-cola / link |
| `pix_expired`, `card_refused`, `abandoned` | recuperação: WhatsApp + e-mail com link do checkout (cupom 20% depois de X h) |
| `refunded`, `chargeback` | revogar acesso · CAPI não tem evento de estorno: só registrar |

**`event_id` de ponta a ponta:** o site gera o id antes do checkout. Para o dedupe funcionar no real,
ele precisa ir no link do checkout (ex.: `sck`/campo extra da plataforma) e voltar no postback. Ver `docs/plugar.md`.

### Pós-venda
Copy completa, gatilhos, tetos e A/B: **`docs/recuperacao-whatsapp.md`** (régua `compra`).

## 4. `n8n.whatsapp` — opt-in na página de obrigado

```json
{ "visitor_id": "…", "nome": "Joana", "orders": ["MOCK-AB12CD"] }
```

Cruza com o pedido (item 3) pelo `order_id`/`visitor_id` e inicia a sequência de onboarding.
Se `CONFIG.empresa.whatsapp` estiver preenchido, o botão também abre `wa.me/<número>`.

## 5. `n8n.acesso` — validação do token do app (#36)

O link do app que vai no e-mail/WhatsApp de acesso é `https://<dominio>/app/?t=TOKEN`.
- Gerar `TOKEN` no `purchase_approved` (ex.: UUID aleatório) e salvar numa tabela: `token → email, products[], startedAt, nome`.
- Upsell/downsell/barriga aprovados **adicionam** o produto ao mesmo token (mesmo e-mail).
- `refunded`/`chargeback` removem o produto.

O app chama:

```
GET {CONFIG.n8n.acesso}?t=TOKEN
→ 200 { "ok": true, "products": ["front","acelerador"], "startedAt": "2026-12-12T10:00:00-03:00", "nome": "Joana" }
→ 200 { "ok": false }   (token inválido/revogado)
```

Precisa de CORS liberado para o domínio do site (header `Access-Control-Allow-Origin`).
O app guarda o resultado no aparelho e limpa o `?t=` da URL. Sem `acesso` configurado, o token é base64 de `{p,s,n}` (mock).

**Entrada do app (13/12):** sem compra no aparelho o `/app/` NÃO abre mais em "modo demonstração": mostra a tela de login (`login.js`, só e-mail; antes era `gate.js` com "me mandar o link"). Motivo: o app instalado na tela inicial do iPhone não herda o que o Safari guardou, e quem trocar de celular ficaria sem acesso. Se `eb-acesso` responder `{ok:false}` para o token guardado (reembolso, chargeback, token inválido), o app remove o acesso daquele aparelho. `?unlock=` só funciona em localhost ou com tracking `mock`.

## 5b. Login por e-mail, progresso, combo, chás e ficha (14/12, app no modelo do app irmão)

**Login só com e-mail.** `GET {n8n.acesso}?e=EMAIL` → `{ok, products[], startedAt, nome}` (`ok:false` se não há compra aprovada ou foi reembolsada). O app chama ao entrar, ao abrir (no máximo 1x/15 s) e ao voltar ao foco. Resposta mínima (qualquer pessoa que souber o e-mail entra: limitar tentativas por IP no n8n). `?t=` do link antigo continua valendo. Links com `?email=` (fim do chat de upsell e botão da página de obrigado) entram direto: o app chama o mesmo `?e=` e limpa o e-mail da URL.

**Produtos novos:** `cha` (Shot Ativa Bumbum, R$ 14,90, order bump do checkout) e `combo` (R$ 97). A venda do **combo** deve gravar os 3 produtos em `products[]`: `acelerador`, `barriga`, `cha` (o `lista` foi aposentado em 14/12; se o n8n ainda devolver `lista`, o app ignora). O app expande o combo no aparelho; o n8n devolve os produtos no `eb-acesso`.

**Bumbum Sob Medida (slug `acelerador`) custa R$ 67 em todo lugar** (app, LP e chat). No chat o downsell é R$ 33,50 (50%). As ofertas Cakto correspondentes precisam existir (ver PENDENCIAS #45).

**Progresso (opcional).** `n8n.progresso`: `GET ?e=EMAIL` → `{ "days": { "ritual:3": "2026-12-14T10:00:00Z" } }` e `POST {e, programa, dia, done}`. Vazio = fica só no aparelho (localStorage `eb_prog`). Com ele o progresso acompanha a pessoa em outro celular.

**Ficha de garantia e respostas do chat.** `n8n.ficha` (hoje `eb-form`), `POST` texto/JSON:

```json
{ "tipo": "ficha_garantia", "email": "…", "visitor_id": "…", "nome": "Joana", "idade": 34, "sexo": "Feminino",
  "motivo_escolha": "…", "quase_desistiu": "…", "produto_ideal": "…", "at": "…" }
{ "tipo": "chat_upsell", "email": "…", "nome": "Joana", "meta": "…", "area": "a barriga", "compromisso": "dura", "at": "…" }
{ "tipo": "chat_upsell", "email": "…", "nome": "Joana", "recaida": "ja", "at": "…" }
```

O n8n precisa tratar os dois `tipo` (planilha/aba "Fichas"). O texto livre da ficha vai só pra cá: não vai pro PostHog/Meta.

## 5c. Pix na tela do chat de upsell (14/12) — workflow `Escola · Pix na tela (upsell)` (`lT79XWTxtYStQWgZ`, publicado)

O chat (`chat-flow.js` + `pix-chat.js`) pergunta ao n8n **como o front foi pago**. Quem pagou no **Pix** vê o QR Code no próprio chat; quem pagou no **cartão** segue o 1-clique da Cakto; PicPay/Pagaleve/Parcelamento Inteligente/dúvida vão pro checkout normal. O front **não tem boleto** (conferido em `paymentMethods` do produto). Qualquer falha cai no checkout normal.

| Endpoint (GET) | Entrada | Resposta |
|---|---|---|
| `eb-pix-info` | `e` = e-mail e/ou `v` = visitor_id (`sck`); o chat manda os dois (vale o front ativo mais recente de qualquer um) | `{ok, metodo, ja_tem, recente, email}` — `metodo` = `paymentMethod` da venda aprovada do front (webhook da Cakto → `Vendas.metodo`): `pix`, `credit_card`, `picpay`… `recente` = pago há ≤ 6 h; `email` = e-mail da compra do front (minúsculas) |
| `eb-pix-criar` | `e`, `o` = `oferta`\|`downsell`, `sck` (visitor_id), `utm_*` | `{ok:true, qr, expira, valor, desde}` ou `{ok:false, reason}` (`sem_compra`, `nao_pix`, `ja_tem`, `compra_antiga`, `sem_telefone`, `oferta_invalida`, `cakto`) |
| `eb-pix-status` | `e`, `o`, `d` = `desde` (ISO) | `{ok:true, pago}` — há venda `purchase_approved` da oferta depois de `d` |

- **Sem e-mail na URL (15/12):** a página de upsell aberta pela Cakto nem sempre traz `?email=`. O chat então chama `eb-pix-info?v=<visitor_id>`, recebe o e-mail da compra, guarda em `eb_email` e usa nos demais endpoints (evento `pix_chat_email_resolvido`). Valor inválido em `v` vira `sem-visitor` (resposta `{ok:false}`). Sem isso o chat caía no 1-clique da Cakto, cujo token é de uso único: o downsell ia parar no checkout comum.
- **E-mail antigo no aparelho (15/12, compra de teste real):** o chat mandava só o `eb_email` guardado (de uma compra de outro dia, com outro e-mail); o n8n não achava front recente e o upsell caía no checkout da Cakto. Agora o chat manda `e` **e** `v` sempre e troca o `eb_email` pelo e-mail devolvido (evento `pix_chat_email_resolvido` com `trocou`).
- **1-clique (cartão):** se a pessoa toca no botão da Cakto e volta pelo "Voltar" (página restaurada do cache), o botão fica em "processando"; o chat troca por um botão normal de checkout (evento `cakto_1click_voltou`).
- **Risco aceito:** abrir o Pix do upsell, não pagar e depois pagar também o do downsell gera 2 vendas do mesmo produto (reembolsável).
- **Segurança:** o oferta/valor são decididos no servidor (`46iuyhf` R$ 67 / `p6iomc3` R$ 33,50); só cria cobrança se o e-mail tem compra do front **aprovada, no Pix, há ≤ 6 h e sem o Sob Medida**. A API da Cakto é chamada com a credencial OAuth2 `Cakto API · Efeito Biquíni` (client credentials), que nunca vai ao navegador. `X-Idempotency-Key` = oferta + e-mail + janela de 10 min (clique duplo não gera 2 cobranças). Falha da Cakto vira linha em `Escola · Alertas` (`pix_cakto_recusou`).
- **Credencial da Cakto (15/12):** a credencial OAuth2 nativa do n8n **não funciona**: ela sempre manda `grant_type=client_credentials` e o endpoint `/public_api/token/` responde `unsupported_grant_type`. O nó `Token Cakto` pede o token com **Basic Auth** (credencial `Cakto API basic · Efeito Biquíni`: usuário = client_id, senha = client_secret), sem corpo; o nó seguinte usa `Authorization: Bearer <access_token>`. A chave da API precisa dos escopos **`read`, `write` e `payments`** (sem `write` a Cakto responde `insufficient_scope`). O Custom Auth do n8n também não serviu para este endpoint (`invalid_client`). O Pix criado vem com R$ 0,99 de taxa somada (R$ 67 → R$ 67,99).
- **Cobrança:** `POST /public_api/payments/` (`paymentMethod:'pix'`, 1 item `offerId`, cliente com nome/e-mail/telefone da venda do front, IP e `sck`). **CPF não é enviado**: se a Cakto exigir, só um teste real mostra (aí o chat teria que pedir o CPF).
- **Na Cakto** o upsell no Pix aparece como **venda normal** do produto (a API só aceita `offerType: main`), não como "upsell" no relatório. O webhook `purchase_approved` desse Pix alimenta `Vendas` (acesso por e-mail, CAPI).
- **QR no navegador:** `site/assets/js/vendor/qrcode.js` (qrcode-generator 1.4.4, MIT) desenha o SVG a partir do copia-e-cola; nenhum serviço externo.

- **Acompanhamento (23/12, branch do upsell):** os 3 endpoints aceitam `p` = `acelerador` (padrão) \| `barriga` \| `acomp`. Com `p=acomp` a oferta é
  `qtkoksn` (R$ 97) ou `tfjsxbn` (R$ 47, `o=downsell`); código em `docs/n8n-acompanhamento/pix-na-tela/`.

## 5e. Acompanhamento com a Bia (23/12, branch do upsell)
- **Robô:** a entrada do WhatsApp chama `Escola · Bia (robô do acompanhamento)` (YSL2MtZRs969ZHqh) uma execução por mensagem com
  `{telefone, tipo, texto, payload, wamid, ramo}`. A Bia chama `eb.acomp_decidir(telefone, tipo, texto, ramo, wamid)` e, depois de cada
  mensagem enviada pela Graph, `eb.wa_resultado({envio_id, ok, wamid, wamids, erro})`. Espelho em `docs/n8n-acompanhamento/bia-robo.json`.
- **Chatwoot:** webhook de conta → `eb-chatwoot?k=<chatwoot_hook_token>` (triagem de etiquetas, `docs/n8n-acompanhamento/chatwoot-triagem.js`).

## 5f. Upsell só VSL (27/12, substitui a ficha)
- `eb-acesso` → `anamnese` passa a ser: `{ status: 'video', ate: ISO, viu, desde, quiz }` nos 15 min depois da compra (app → tela 8), `{ status: 'ok', viu, … }` depois disso
  ou quando ela termina o upsell (`viu: false` = comprou depois do corte e nunca abriu o vídeo → tela 9, uma vez), `{ status: null }` sem compra. Resposta sem a chave = o app abre normal.
- `eb-form` aceita `tipo: 'bia_horario'`: `{ tipo, horario: 'acordar' | 'almoco' | 'noite' | 'livre', email, visitor_id, at }` (exige e-mail) → `eb.forms`; vale como a hora em que a Bia chama. `tipo: 'anamnese'` continua aceito (página em cache).
- `eb-pix-*`: iguais, sempre com `p=acomp`. `eb-collect`: o e-mail do aparelho vai em `who` e liga o visitante à compradora (é assim que o banco sabe que ela abriu o vídeo em outro navegador).
- Páginas antigas: `/anamnese/…` redireciona para `/upsell/` com a mesma query; o chat antigo ficou em `/upsell/chat/`.

## 5d. Ficha de anamnese obrigatória (21/12, desligada em 27/12: ver 5f)
Página `/anamnese/` (`anamnese.js`, `anamnese-data.js`, `devolutiva.js`; o app usa `anamnese-app.js`). `/upsell/` manda para lá quem chega da Cakto (`?ck=` e `?chat=1` mantêm o chat).
- `eb-form` (`G0drJAI2haaGZUfq`) aceita `tipo: 'anamnese'` (exige e-mail): `{tipo, versao: 2, email, visitor_id, pedido, nome, idade, altura, peso, objetivo, tempo, motivo, horario, saude[], texto, complemento, at}` → `eb.forms`. Texto livre, altura e peso nunca vão ao PostHog/Meta.
- `eb-acesso` devolve também `anamnese: { status: 'ok' | 'pendente' | 'isenta' | null, desde, quiz: { nome, r } }` (`eb.anamnese_info`). O app bloqueia só com `pendente` recebido há menos de 10 min (fail-open); `isenta` mostra o cartão do convite.
- Pix na tela (`lT79XWTxtYStQWgZ`): `?p=acelerador|barriga` escolhe o produto (ofertas `46iuyhf`/`p6iomc3` e `35jo33w`/`s6k6bqr`); com `p` não há limite de 6 h nem exigência de front no Pix (a ficha pode vir dias depois). Sem `p` = chat (igual a antes).
- Acesso e lembretes saem pela régua (banco, `004_anamnese.sql`): `ficha` (convite + 2 h, D+1 10:00, D+3 10:00), `liberado` (acesso depois da ficha), `convite` (compras antes do corte), `downsell_ficha`. Ver `docs/banco-eb.md`.

## 6. `n8n.relato` — check-ins do app (prova)

Dias 3, 7, 14 e 21 o app pergunta sensação/roupa. Payload:

```json
{ "day": 7, "opt": "muito", "txt": "a calça jeans…", "auth": true, "at": "…", "nome": "Joana", "dor": "praia", "products": ["front"] }
```

`auth: true` = autorizou usar o relato (primeiro nome, sem foto). Salvar numa planilha → vira prova (#6).

---

## Workflows no n8n (n8n.automato.pro) — estado em 14/12

Todos com `errorWorkflow = Escola · Alertas de erro`. Banco: credencial **`Postgres · Efeito Biquíni`** → `sites_eb-db` (ver `docs/banco-eb.md`).

| Workflow | Entrada | Faz |
|---|---|---|
| `Escola · Coletor de eventos (site → banco + CAPI)` (`x8FQM0NSZjvfmW2V`) | POST `/webhook/eb-collect` | item 0 |
| `Escola · Cakto → vendas + banco` (`zUiaP3HvDh9MF2f5`) | POST `/webhook/eb-cakto` (webhook Cakto 94725) | **Ramo 1** (legado): normaliza e grava em `Escola · Vendas` (data table lida por `eb-acesso`, `eb-recuperar` e Pix do chat). **Ramo 2**: `eb.ingest_cakto` grava cru + pedido completo + abandono com `visitor_id` + alertas e chama `Escola · Ações de venda` |
| `Escola · Ações de venda (Purchase + acesso)` (`yRBUVlgG1bNrdKdz`) | sub-workflow | Purchase na CAPI com valor sem taxa e `event_id = purchase_<pedido>` → `eb.log_capi`; e-mail de acesso por AWS SES **1x por pedido** (falhou → `eb.acesso_falhou` libera o reenvio e alerta) |
| `Escola · Conciliação Cakto` (`H9QVtEsZF3bGL7DG`) | a cada 30 min (janela de 3 dias); manual = 90 dias | token Cakto → `orders` paginado → `eb.conciliar` → mesmas ações de venda para o que o webhook perdeu |
| `Escola · Painel (/dash → banco)` (`1ZoApmVXq3vZui0H`) | GET `/webhook/eb-dash` com header `X-Dash-Token` | `eb.dash_api`: só consultas fixas. Quem chama é o nginx do site (`/dash/api/`), nunca o navegador direto |
| `Escola · Lead, WhatsApp e relatos` (`G0drJAI2haaGZUfq`) | POST `/webhook/eb-form` | `Escola · Formulários` + `eb.ingest_form` (ligado à pessoa por e-mail/visitor_id) |
| `Escola · Acesso ao app (validar token)` (`LIr5jgtA6Ob6JMK7`) | GET `/webhook/eb-acesso` | `?e=` ou `?t=` → `{ok, products, startedAt, nome}` (lê `Escola · Vendas`) |
| `Escola · Recuperar acesso (link por e-mail)` (`6D1fzFnqLaoKozme`) | GET `/webhook/eb-recuperar?e=` | link do app por SES, 1 a cada 10 min |
| `Escola · Pix na tela (upsell)` (`lT79XWTxtYStQWgZ`) | `eb-pix-info` / `eb-pix-criar` / `eb-pix-status` | item 5c |
| `Escola · Régua WhatsApp (recuperação)` (`ZxtATU04mYVhboSw`) | a cada 5 min | `eb.regua_tick()` → Graph `POST /{phone_id}/messages` (`phone_id` = `eb.cfg('wa_phone_id')`, lido na mesma query) (template/áudio `voice:true`/texto) → `eb.wa_resultado`; e-mail por SES (o banco devolve `email: {para, assunto, html, link_id}`; o n8n só entrega o `html`; copy própria do e-mail, não o texto do WhatsApp); PostHog; espelho no Chatwoot para todos (`chatwoot_espelho`, desde 16/12; antes só compradoras). Passo **só e-mail** (`wa_passos.whatsapp = false`, ex.: D5 "5 erros"): o item vem com `so_email: true`, `mensagens: []` e `telefone: null`; o filtro **"Tem WhatsApp?"** (17/12) segura o ramo da Graph API e só o e-mail sai; o resultado do SES (`canal: email`) também fecha o `status` do envio. **E-mail em cascata** (17/12): nos passos de marketing o e-mail sai 3 h depois do WhatsApp (só se ela não clicou, não respondeu e não comprou); esse item chega numa rodada posterior como `so_email: true, cascata: true`, sem mensagens: o mesmo filtro cuida dele, sem mudança no n8n. Na rodada do WhatsApp, `email` vem nulo nesses passos. **Criado 15/12, despublicado** |
| `Escola · WhatsApp entrada (webhook da Meta)` (`30izlfSknScshno5`) | GET/POST `/webhook/eb-whatsapp` | GET verify (`eb.cfg('wa_verify_token')`); POST confere `X-Hub-Signature-256` **dentro do banco** (`eb.wa_assinatura`, pgcrypto: o App Secret nunca sai de lá nem aparece em execução do n8n; vazio = ignora e alerta `webhook_ignorado`); se o banco falhar, repassa tudo ao Chatwoot (falha para o lado de antes) → `eb.wa_status`/`eb.wa_entrada` → respostas automáticas via Graph (`phone_id` = `eb.cfg('wa_phone_id')`); repassa bytes + assinatura ao Chatwoot quando `repassar`. **Criado 15/12, despublicado** |
| `Escola · Espelho no Chatwoot (sub-workflow)` (`g7QuFoq7whrUIp2Y`) | chamado pelos dois acima | acha/cria contato e conversa na **caixa 2** (número novo, desde 16/12; era a 1) e posta a mensagem `outgoing` com `source_id` = wamid (o Chatwoot não reenvia) |
| `Escola · Redirecionador /r/id` (`blvvF9zTh9YZHUm2`) | GET `/webhook/eb-r?id=` | `eb.r_resolver` → 302 para o checkout; erro/vazio → o nginx cai em `/oferta/` |
| `Escola · Progresso (ritual no servidor)` (`ht9gqV6ctwrh1Oaf`) | GET/POST `/webhook/eb-progresso` | `eb.progresso_ler/_salvar` |
| `Escola · Qualidade do número (diário)` (`NmPL9h1zPMsNIfHy`) | 8h (São Paulo) | Graph (nota, limite) → `eb.wa_qualidade_salvar` + alerta se cair |
| `Escola · Alertas de erro` (`icBKLhFSYu2ow68I`) | Error Trigger | grava a falha em `eb.alerts` (aparece no `/dash`) e em `Escola · Alertas` |
| `Escola · Migração do banco` (`UyfMUJQFsreEchGM`) | manual | aplica `db/migrations/001`, `002`, `003` e `004` (ver `docs/banco-eb.md`) |
| `Escola · Eventos do site → Meta CAPI` (`ot0LqvhePpYKjyjG`) | POST `/webhook/eb-events` | **legado, despublicado em 14/12** |

**Eventos assinados no webhook 94725 (14/12):** `purchase_approved`, `purchase_refused`, `pix_gerado`, `pix_expirado`,
`picpay_gerado`, `openfinance_nubank_gerado`, `refund`, `refund_requested`, `chargeback`, `dispute_defense_requested`,
`purchase_email_failed`, `checkout_abandonment` e os 6 `smart_installment_*` (o Parcelamento Inteligente está ligado nos
6 produtos). O formato do payload do Parcelamento Inteligente não está documentado: ele é guardado cru em
`order_events` e gera alerta em atraso/recusa/cancelamento, sem mexer no pedido (a conciliação mantém o status).

Contrato do webhook da Cakto (conferido em docs.cakto.com.br/conceitos/webhooks): `{secret, event, data}`; `data.id` é a chave de dedupe; upsell/downsell chegam como `purchase_approved` com `offer_type` `upsell|downsell` e `parent_order`; `sck`, `utm_*`, `fbc`, `fbp` voltam; webhook V2 manda `data` como lista (os dois ramos aceitam). Resposta não-2xx não é reenviada; timeout é 8 s. Se o n8n ou o banco cair, a conciliação de 30 em 30 min recupera o pedido e avisa no `/dash`.

**Limites conhecidos:**
- O token da CAPI está dentro dos nós HTTP (decisão do dono; o MCP do n8n não cria credenciais) e o `CAKTO_SECRET` no Code `Normalizar Cakto` e em `eb.config`: visíveis a quem abre/exporta o workflow ou lê o banco. Não vão para o repo.
- A checagem de `Origin` não é autenticação: `curl` forja o header. Não há validação por assinatura (`X-Cakto-Signature`).
- Graph API `v27.0` (a mais nova em 14/12; a v24.0 avisava depreciação). Fica em `eb.config.graph_version`.
- Recuperação de Pix/cartão/abandono e pós-venda (`docs/recuperacao-whatsapp.md`): workflows **criados em 15/12, ainda não publicados nem testados com execução real** (ver tabela abaixo). Nada envia: `wa_modo = dry_run`.
- Nenhuma compra real passou pelo fluxo novo ainda: roteiro em `docs/teste-compra.md`.

### Mensagem livre (conversa aberta) e `wamids`
- Passo da régua com a conversa aberta (24 h) sai como **uma** mensagem livre (`eb.wa_sessao_json`; a Graph API não mistura botão de link com botões de resposta): template com link + respostas rápidas → botões de **resposta** ("Não quero receber" sempre incluso, no máximo 3) com o link no fim do corpo, **sem rodapé**; só link → botão `cta_url`; só respostas → botões de resposta. A foto ou o vídeo do cabeçalho do template (`header`/`header_cfg`) vai junto, como `header` da mensagem interativa (sem botões: mensagem `image`/`video` com legenda). Fora da conversa aberta vai o template real, com os botões de verdade.
- `eb.wa_resultado` aceita `wamids` (lista de todos os wamids do envio, ex.: áudio + texto da entrada); `eb.wa_status` reconhece status de qualquer um deles. Sem isso, o "lido" da 2ª mensagem chegava como wamid desconhecido e marcava o número como atendido à mão (7 dias sem robô).

### Pausa antes da resposta automática (`espera_seg`)
- Cada ação de `eb.wa_entrada` (`acoes[]`) leva `espera_seg` (inteiro, segundos): `eb.config.wa_espera_resposta` (30) nas respostas às objeções (`preco`, `funciona`, `confiavel`, `tempo`) e ao `clique`; 0 em `falar`, `sair`, `pago`, "Me explica", `cartao` e `pix2`. `0` na config desliga a pausa.
- No workflow `Escola · WhatsApp entrada`: o node "Decidir repasse, envios e PostHog" repassa `espera_seg` (limitado a 120 s) e o node **Wait** "Pausa antes da resposta (espera_seg)" fica entre "Resposta automática liberada?" e "Uma mensagem por vez". O webhook da Meta já responde na hora (`onReceived`), então a pausa não segura a Meta.
- `eb.wa_entrada` também devolve, no evento `wa_reply`, `objecao` e `origem_regua` (+ `$set wa_objecao`); nada muda no contrato do PostHog além dessas propriedades.
- A régua (`Escola · Régua WhatsApp`) não muda: os passos novos (`pix/p1b_lembrete`, `clique/c1_clique`) são 1 mensagem de template (`mensagens[0]`); nascem `ativo = false` em `eb.wa_passos`.
- `eb.wa_entrada` pode devolver, em `mensagens[]`, um item `{type:'image', image:{link, caption}}` (resposta `funciona`: áudio → foto → texto; URL em `eb.config.wa_img_prova`, JPG/PNG; vazio = sem foto). O workflow de entrada já envia cada item pelo `type`.
- **UTMs do link da régua (16/12):** `eb.wa_destino` mantém as UTMs do anúncio de quem veio de anúncio (Utmify credita o criativo). Quem não tem origem conhecida ganha `utm_source=whatsapp`, `utm_medium=recuperacao`, `utm_campaign=<régua>`, `utm_content=<template>[.A|.B]`, `utm_term=<passo>`. Em todos os casos `src=wa_<régua>_<passo>[.A|.B]` e `sck=<visitor_id>` vão junto.
- **Conversão por template (16/12):** view `eb.v_wa_conversao` (1 linha por envio) e `eb.dash_recuperacao` → `templates[]` e `regua[]` com `com_pedido`, `pagaram_pedido`, `taxa_pagou_pedido`, `compraram_7d`, `taxa_compra_7d`, `receita_7d`, `compraram_ultimo_toque`, `receita_ultimo_toque`, `min_mediana_ate_compra`. Independe de clique; janela de 7 dias; é correlação (sem grupo de controle). `vendas`/`receita` continuam = "via link" (quem clicou).
