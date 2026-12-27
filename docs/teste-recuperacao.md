# Testes da recuperação por WhatsApp

Três camadas. Nenhuma envia WhatsApp de verdade: a Graph API é falsa até o teste de produção.

## 1. Banco (relógio simulado)
```bash
psql -d eb_teste -v ON_ERROR_STOP=1 -f db/migrations/001_eb.sql -f db/migrations/002_dash.sql -f db/migrations/003_recuperacao.sql
psql -d eb_teste -f db/tests/test_ingest.sql   # → "CAPTURA A/B + DASH RECUPERAÇÃO OK"
psql -d eb_teste -f db/tests/test_regua.sql    # → "RÉGUA: TODAS AS ASSERÇÕES OK" (20 grupos)
```
Cobre: cada régua e passo com `eb.regua_tick(p_agora)`, janela 08–22h (só a 1ª reação e o downsell a ignoram), teto, A/B sticky, opt-out, 131026, status da Meta, respostas automáticas, `wa_humano`, assinatura do webhook, atribuição, painel.
As migrações são idempotentes: aplicar 2× em banco limpo e rodar de novo.

## 2. Homologação local (navegador + stub do n8n + Graph falsa)
```bash
sh scripts/homolog/up.sh                 # banco eb_homolog, stub :8787, nginx real :8766 (com /r/)
SHOTS=/tmp/shots node tests/homolog.e2e.mjs
sh scripts/homolog/down.sh

# upsell só VSL, do quiz às 48 h de mensagens (10 pessoas)
UPSELL=1 sh scripts/homolog/up.sh
node tests/homolog-upsell.e2e.mjs
```
`scripts/homolog/stub.mjs` imita os webhooks do n8n chamando as **mesmas funções SQL** (`eb-collect|form|cakto|dash|r|progresso|whatsapp`) e a Graph (`/graph/*`, falhas simuladas em `/_graph/falhar`). Modo `teste`, só o 31 99481-1420 liberado.
O script cobre (90 verificações): captura A/B no navegador (celular/e-mail inválidos, 0 na frente, reload, braço no banco), n8n fora, webhooks da Cakto (secret errado, JSON quebrado, dedupe), régua → Graph → resultado, "nenhum envio fora do telefone de teste", status delivered/read, `/r/` (prévia e robô não contam, POST bloqueado, id absurdo), compra atribuída ao passo, entrada (assinatura, verify, botões, objeções, desconhecido, atendimento à mão, sair), Graph 429, descadastro do e-mail em 2 passos, painel (401/200/400) e visual 390 e 1280.

**O que ela NÃO prova** (só no teste de produção): os workflows do n8n em si (Merge com ramo vazio, Execute Workflow, `rawBody`, nós de credencial), SES, Chatwoot, Meta de verdade, áudio/vídeo reais.

Achados desta camada, já corrigidos: deadlock entre `eb.ingest_events` e `eb.ingest_form` (lead perdido quando saem juntos) e `eb.is_bot` que nunca pegava `Googlebot`/`bingbot` (`\b` em regex do Postgres é backspace).

## 3. Produção (depois do merge, com ok do dono)
1. Migração 003 pelo workflow `Escola · Migração do banco` (baixa da `main`); depois `drop function public.eb_exec(text)`.
2. Publicar os workflows; preencher `eb.config.wa_app_secret`.
3. Workflow temporário `Escola · Teste E2E` lê o secret da Cakto dentro do n8n e posta pedidos simulados (e-mails `+teste`) no webhook real.
4. `wa_modo = 'teste'`; só o 31 99481-1420 recebe, e só com templates APPROVED. Trocar o override do webhook do número para `/webhook/eb-whatsapp` no início.
5. Conferir: template A e B, vídeo, áudio com `voice:true`, botões, `/r/` real, opt-out, resposta de compradora repassada ao Chatwoot, mensagem enviada à mão pelo Chatwoot (chega e o status volta).
6. Limpar dados `is_test`, arquivar o workflow temporário. `wa_modo = 'producao'` só por decisão do dono.
