# Contratos n8n · Efeito Biquíni

O site fala com o n8n por **4 webhooks** (URLs em `site/assets/js/config.js → CONFIG.n8n`).
Vazio = não envia nada (hoje é assim: tudo vai só pro log local `eb_outbox`).

> ⚠️ O site envia com `navigator.sendBeacon` / `fetch(no-cors)` e `Content-Type: text/plain`, para não
> travar a navegação nem disparar preflight de CORS. **No n8n, o Webhook precisa ler o corpo bruto e fazer
> `JSON.parse`** (Webhook → Options → *Raw Body*, depois um Code/Set). Não dá pra devolver resposta útil ao site.

> 🔒 Token da CAPI, chaves de plataforma e afins ficam **só no n8n** (credentials). Nada disso vai no site/repo.

---

## 1. `n8n.events` — eventos server-side → Meta CAPI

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
Copy completa, gatilhos e teto de mensagens: **`docs/pos-venda.md`**.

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

## 5c. Pix na tela do chat de upsell (14/12) — workflow `EB · Pix na tela (upsell)` (`lT79XWTxtYStQWgZ`, publicado)

O chat (`chat-flow.js` + `pix-chat.js`) pergunta ao n8n **como o front foi pago**. Quem pagou no **Pix** vê o QR Code no próprio chat; quem pagou no **cartão** segue o 1-clique da Cakto; PicPay/Pagaleve/Parcelamento Inteligente/dúvida vão pro checkout normal. O front **não tem boleto** (conferido em `paymentMethods` do produto). Qualquer falha cai no checkout normal.

| Endpoint (GET) | Entrada | Resposta |
|---|---|---|
| `eb-pix-info` | `e` = e-mail **ou** `v` = visitor_id (`sck`) | `{ok, metodo, ja_tem, recente, email}` — `metodo` = `paymentMethod` da venda aprovada do front (webhook da Cakto → `Vendas.metodo`): `pix`, `credit_card`, `picpay`… `recente` = pago há ≤ 6 h; `email` = e-mail da compra do front (minúsculas) |
| `eb-pix-criar` | `e`, `o` = `oferta`\|`downsell`, `sck` (visitor_id), `utm_*` | `{ok:true, qr, expira, valor, desde}` ou `{ok:false, reason}` (`sem_compra`, `nao_pix`, `ja_tem`, `compra_antiga`, `sem_telefone`, `oferta_invalida`, `cakto`) |
| `eb-pix-status` | `e`, `o`, `d` = `desde` (ISO) | `{ok:true, pago}` — há venda `purchase_approved` da oferta depois de `d` |

- **Sem e-mail na URL (15/12):** a página de upsell aberta pela Cakto nem sempre traz `?email=`. O chat então chama `eb-pix-info?v=<visitor_id>`, recebe o e-mail da compra, guarda em `eb_email` e usa nos demais endpoints (evento `pix_chat_email_resolvido`). Valor inválido em `v` vira `sem-visitor` (resposta `{ok:false}`). Sem isso o chat caía no 1-clique da Cakto, cujo token é de uso único: o downsell ia parar no checkout comum.
- **1-clique (cartão):** se a pessoa toca no botão da Cakto e volta pelo "Voltar" (página restaurada do cache), o botão fica em "processando"; o chat troca por um botão normal de checkout (evento `cakto_1click_voltou`).
- **Risco aceito:** abrir o Pix do upsell, não pagar e depois pagar também o do downsell gera 2 vendas do mesmo produto (reembolsável).
- **Segurança:** o oferta/valor são decididos no servidor (`46iuyhf` R$ 67 / `p6iomc3` R$ 33,50); só cria cobrança se o e-mail tem compra do front **aprovada, no Pix, há ≤ 6 h e sem o Sob Medida**. A API da Cakto é chamada com a credencial OAuth2 `Cakto API · Efeito Biquíni` (client credentials), que nunca vai ao navegador. `X-Idempotency-Key` = oferta + e-mail + janela de 10 min (clique duplo não gera 2 cobranças). Falha da Cakto vira linha em `EB · Alertas` (`pix_cakto_recusou`).
- **Credencial da Cakto (15/12):** a credencial OAuth2 nativa do n8n **não funciona**: ela sempre manda `grant_type=client_credentials` e o endpoint `/public_api/token/` responde `unsupported_grant_type`. O nó `Token Cakto` pede o token com **Basic Auth** (credencial `Cakto API basic · Efeito Biquíni`: usuário = client_id, senha = client_secret), sem corpo; o nó seguinte usa `Authorization: Bearer <access_token>`. A chave da API precisa dos escopos **`read`, `write` e `payments`** (sem `write` a Cakto responde `insufficient_scope`). O Custom Auth do n8n também não serviu para este endpoint (`invalid_client`). O Pix criado vem com R$ 0,99 de taxa somada (R$ 67 → R$ 67,99).
- **Cobrança:** `POST /public_api/payments/` (`paymentMethod:'pix'`, 1 item `offerId`, cliente com nome/e-mail/telefone da venda do front, IP e `sck`). **CPF não é enviado**: se a Cakto exigir, só um teste real mostra (aí o chat teria que pedir o CPF).
- **Na Cakto** o upsell no Pix aparece como **venda normal** do produto (a API só aceita `offerType: main`), não como "upsell" no relatório. O webhook `purchase_approved` desse Pix alimenta `Vendas` (acesso por e-mail, CAPI).
- **QR no navegador:** `site/assets/js/vendor/qrcode.js` (qrcode-generator 1.4.4, MIT) desenha o SVG a partir do copia-e-cola; nenhum serviço externo.

## 6. `n8n.relato` — check-ins do app (prova)

Dias 3, 7, 14 e 21 o app pergunta sensação/roupa. Payload:

```json
{ "day": 7, "opt": "muito", "txt": "a calça jeans…", "auth": true, "at": "…", "nome": "Joana", "dor": "praia", "products": ["front"] }
```

`auth: true` = autorizou usar o relato (primeiro nome, sem foto). Salvar numa planilha → vira prova (#6).

---

## Workflows no n8n (n8n.automato.pro, projeto pessoal) — todos PUBLICADOS em 13/12

| Workflow | Webhook | Serve a | Faz |
|---|---|---|---|
| `EB · Eventos do site → Meta CAPI` (`ot0LqvhePpYKjyjG`) | `/webhook/eb-events` | `n8n.events` | rejeita `Origin` fora do nosso domínio e ids fora do formato; guarda fbp/fbc/IP/UA por `visitor_id`; envia PageView/ViewContent/InitiateCheckout/Lead/CompleteRegistration/`quiz_complete` à CAPI; se a Meta recusar, grava em `EB · Alertas`. **Purchase é descartado aqui.** |
| `EB · Cakto → vendas + Purchase CAPI` (`zUiaP3HvDh9MF2f5`) | `/webhook/eb-cakto` | webhook da Cakto (id 94725) | responde 200 na hora; confere `secret` (falha fechado); grava em `EB · Vendas` (upsert por pedido+evento); `purchase_approved` envia Purchase com `event_id = purchase_<pedido>` e o e-mail de acesso por AWS SES; recusas e falhas viram linha em `EB · Alertas` |
| `EB · Acesso ao app (validar token)` (`LIr5jgtA6Ob6JMK7`) | GET `/webhook/eb-acesso` | `n8n.acesso` | `?e=<email>` (login do app) ou `?t=<pedido>` (link antigo) → `{ok, products, startedAt, nome}` somando todas as compras do mesmo e-mail; reembolso/chargeback revogam |
| `EB · Recuperar acesso (link por e-mail)` (`6D1fzFnqLaoKozme`) | GET `/webhook/eb-recuperar?e=<email>` | `n8n.recuperar` (tela de entrada do app) | responde `{ok:true}` **sempre** (não revela se o e-mail tem compra); se houver compra aprovada sem reembolso, manda o link `/app/?t=<pedido>` por AWS SES (`acesso@msg.automato.pro`); no máximo 1 envio a cada 10 min por e-mail (controle em `EB · Acessos`). **Não testado com compra real** |
| `EB · Lead, WhatsApp e relatos` (`G0drJAI2haaGZUfq`) | `/webhook/eb-form` | `n8n.lead`, `n8n.whatsapp`, `n8n.relato` (mesma URL) | exige `Origin` permitido (e telefone de 10–13 dígitos no `lead`); guarda em `EB · Formulários` |
| `EB · Alertas de erro` (`icBKLhFSYu2ow68I`) | — (Error Trigger) | os 4 acima | grava a execução que falhou em `EB · Alertas` |

Tabelas (Data tables): `EB · Visitantes`, `EB · Formulários`, `EB · Acessos`, `EB · Vendas`, `EB · Config`, `EB · Alertas`. `EB · Config` não é usada por nenhum workflow; `EB · Acessos` guarda só o último envio de link por e-mail (limite de 10 min). `EB · Alertas` tem `origem`, `tipo`, `detalhe`, `criado_em`; **não há e-mail/WhatsApp de alerta (decisão do dono)**: olhar a tabela.

Contrato do webhook da Cakto (conferido em docs.cakto.com.br/conceitos/webhooks): `{secret, event, data}`; `data.id` é a chave de dedupe; upsell/downsell chegam como `purchase_approved` com `offer_type` `upsell|downsell` e `parent_order`; `sck`, `utm_*`, `fbc`, `fbp` voltam; webhook V2 manda `data` como lista (o normalizador aceita os dois). Resposta não-2xx não é reenviada; timeout é 8 s.

**Limites conhecidos:**
- O token da CAPI está dentro dos 2 nós HTTP (decisão do dono) e o `CAKTO_SECRET` no Code `Normalizar Cakto`: visíveis a quem abre/exporta o workflow. Não vão para o repo.
- A checagem de `Origin` não é autenticação: `curl` forja o header. Não há validação por assinatura (`X-Cakto-Signature`).
- A Meta avisou que a Graph `v21.0` está depreciada (versão atual não verificada por mim).
- Reenvio do mesmo webhook pela Cakto manda o e-mail de acesso 2x (mesmo link, sem dano); o Purchase não duplica (`event_id` fixo, janela de ~48 h da Meta, não verificada por mim).
- Sem WhatsApp, recuperação de Pix/cartão/abandono e pós-venda de `docs/pos-venda.md`: não montados.
- Nenhuma compra real passou por aqui ainda: roteiro em `docs/teste-compra.md`.
