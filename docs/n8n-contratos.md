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
  "product": "front | acelerador | lista | barriga",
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

## 6. `n8n.relato` — check-ins do app (prova)

Dias 3, 7, 14 e 21 o app pergunta sensação/roupa. Payload:

```json
{ "day": 7, "opt": "muito", "txt": "a calça jeans…", "auth": true, "at": "…", "nome": "Joana", "dor": "praia", "products": ["front"] }
```

`auth: true` = autorizou usar o relato (primeiro nome, sem foto). Salvar numa planilha → vira prova (#6).

---

## Workflows criados em 13/12 (rascunhos INATIVOS, n8n.automato.pro, projeto pessoal)

| Workflow | Webhook (produção, depois de publicar) | Serve a | Faz |
|---|---|---|---|
| `EB · Eventos do site → Meta CAPI` (`ot0LqvhePpYKjyjG`) | `/webhook/eb-events` | `n8n.events` | guarda fbp/fbc/IP/UA por `visitor_id`; com `PIXEL_ID` + credencial, envia PageView/ViewContent/InitiateCheckout/Lead/CompleteRegistration à CAPI. **Purchase é descartado aqui.** |
| `EB · Cakto → vendas + Purchase CAPI` (`zUiaP3HvDh9MF2f5`) | `/webhook/eb-cakto` | webhook da Cakto (não é do site) | confere `secret` (falha fechado), grava em `EB · Vendas` (upsert por pedido+evento), envia Purchase com `event_id = purchase_<pedido>` |
| `EB · Acesso ao app (validar token)` (`LIr5jgtA6Ob6JMK7`) | `/webhook/eb-acesso` | `n8n.acesso` | `GET ?t=<pedido>` -> `{ok, products, startedAt, nome}`; reembolso/chargeback revogam |
| `EB · Lead, WhatsApp e relatos` (`G0drJAI2haaGZUfq`) | `/webhook/eb-form` | `n8n.lead`, `n8n.whatsapp`, `n8n.relato` (mesma URL; o tipo é deduzido do formato) | guarda em `EB · Formulários` |

Tabelas (Data tables): `EB · Config`, `EB · Visitantes`, `EB · Vendas`, `EB · Acessos`, `EB · Formulários`. `EB · Config` e `EB · Acessos` ainda não são usadas por nenhum workflow.

**O que NÃO está feito (e por quê):**
- **Publicados em 13/12** e `CONFIG.n8n.*` preenchido (menos `postback`). O token CAPI está dentro dos 2 nós HTTP (decisão do dono), não no repo.
- Pixel `29533713639628194` configurado e validado com 1 PageView de teste (`events_received:1`); credenciais CAPI de outros negócios (Amar Saber, TT) não foram reutilizadas. A Meta avisou que `v21.0` está depreciada.
- **E-mail de acesso (AWS SES) montado, não ligado.** O workflow da Cakto tem um ramo `Compra aprovada com e-mail?` → `Montar e-mail de acesso` → `Enviar acesso por AWS SES` (link `/app/?t=<pedido>`). Falta criar no n8n a credencial **AWS** chamada `AWS SES · Efeito Biquíni` (região `sa-east-1`; as chaves já existem no Easypanel, em `sites/case-salao-app`: `SES_ACCESS_KEY_ID` e `SES_SECRET_ACCESS_KEY`; o n8n MCP não cria credencial). Remetente padrão `Efeito Biquíni <acesso@msg.automato.pro>` (domínio verificado no SES; trocar quando houver domínio próprio, #21). O envio real a partir do n8n não foi testado; um e-mail de teste com o mesmo HTML saiu direto pelo SES e foi aceito. Reenvio do mesmo webhook pela Cakto pode mandar o e-mail 2x (mesmo link, sem dano).
- Sem WhatsApp, recuperação de Pix/cartão/abandono e pós-venda de `docs/pos-venda.md`: não montados.
- Sem validação por assinatura HMAC (`X-Cakto-Signature`); só o `secret` do corpo.
- Nenhum workflow foi executado ponta a ponta: foram validados pelo n8n e a lógica dos Code nodes foi testada fora dele.
- Dedupe de entrega: a Cakto pode reenviar o mesmo evento; o upsert por (pedido, evento) evita linha duplicada e o `event_id` fixo evita Purchase duplicado na Meta (janela de ~48 h da Meta, não verificada por mim).
