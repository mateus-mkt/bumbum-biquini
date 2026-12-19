# Plugar · o que trocar para ir ao ar

Quase tudo fica em **`site/assets/js/config.js`**. Itens com `#n` estão detalhados em `PENDENCIAS.md`.

## 1. Rastreamento (ligar)

1. Preencher os IDs: `tracking.meta.pixelId` (#22), `tracking.gtm.id` (#24), `tracking.posthog.key` (#25) e
   `tracking.clarity.id` (#26). **`tracking.utmify.enabled` fica `false`** (ver 1b).
2. Trocar `tracking.mode` de `'mock'` para `'live'`. Só então os scripts externos carregam.
3. Os workflows do n8n já estão **publicados** e as URLs em `CONFIG.n8n` (ver `docs/n8n-contratos.md`, seção "Workflows no n8n").
   O **token da CAPI fica só no n8n**, nunca no site ou no repositório.
4. Testar com `?debug=1`: o painel mostra cada evento e o payload de cada destino.
   No Meta, usar o *Test Events* (código de teste passado pelo n8n) e conferir o dedupe Pixel × CAPI.
5. **Coletor:** com `tracking.mode:'live'`, todo evento vai a `n8n.collect` (`/eb-collect`) e cai no banco `eb`
   (`docs/banco-eb.md`). A CAPI sai do n8n a partir dele, sem robô.
6. **GTM:** se for usar o GTM para disparar Pixel/Clarity, **não** preencha esses IDs no config,
   senão os eventos duplicam. Escolha um caminho só: direto (padrão deste repo) ou via GTM.

## 1b. Utmify (manual, no painel: o MCP da Utmify só lê; os nomes dos menus podem variar um pouco)

Por que o script da Utmify fica desligado no site: ele reescreve o `sck` do link do checkout, e o `sck` é o nosso
`visitor_id` (a chave que liga visitante, quiz e venda no banco). As UTMs já vão no link do checkout, a Cakto as devolve
e a integração nativa Cakto → Utmify leva a venda com elas.

1. Utmify → **Dashboards** → criar **"Escola"** e habilitar nele só a conta de anúncio da Escola.
2. Utmify → **Integrações → Webhooks/Credenciais de API** → gerar um **API Token** para esse dashboard.
3. Cakto → **Integrações → Apps → UTMify** → colar o token, marcar os 6 produtos e os eventos de venda, Pix, recusa, reembolso e chargeback.
4. Utmify → **Taxas e impostos**: cadastrar a taxa da Cakto (ver em Cakto › Meu Perfil › Taxas) e o imposto.
5. Nos anúncios da Meta, parâmetros de URL:
   `utm_source=FB&utm_campaign={{campaign.name}}|{{campaign.id}}&utm_medium={{adset.name}}|{{adset.id}}&utm_content={{ad.name}}|{{ad.id}}&utm_term={{placement}}`
   (o ângulo do criativo vem de `?a=` ou de um pedaço do nome do anúncio em `utm_content`).
6. Depois, conferir: `get_dashboards`, `get_integrations_api_credentials` e uma venda de teste aparecendo no dashboard com UTM.

## 1c. Painel `/dash`

`https://<domínio>/dash/` manda para a tela de login própria (`/dash/entrar/`, nas cores da marca). O nginx confere usuário e
senha e grava um cookie de sessão (HttpOnly, 30 dias); **Sair** no topo do painel apaga o cookie. Até 10 tentativas por
minuto. Detalhes em `deploy/dash-auth.sh`. Variáveis no Easypanel → `sites/bumbum-biquini` → Environment
(modelo em `.env.example`):

| variável | o que é |
|---|---|
| `DASH_USER` | usuário (padrão `admin`) |
| `DASH_PASSWORD` | senha do painel. **Vazia = `/dash` responde 404** |
| `DASH_N8N_TOKEN` | token que o nginx manda ao n8n no header `X-Dash-Token`; precisa ser igual a `eb.config.dash_token` |
| `DASH_N8N_URL` | opcional, padrão `https://n8n.automato.pro/webhook/eb-dash` |

Trocar a senha: mudar `DASH_PASSWORD` e fazer deploy (derruba as sessões abertas). Trocar o token: mudar `DASH_N8N_TOKEN` **e**
`update eb.config set valor = '<novo>' where chave = 'dash_token'`. `?demo=1` mostra o painel com dados de exemplo.

## 2. Checkout (Cakto; hoje `platform: 'none'`, botões só rastreiam)

Verificado na doc/central da Cakto em 13/12 (docs.cakto.com.br e ajuda.cakto.com.br):

1. **Produtos e ofertas (feito na Cakto, não no código).** 5 produtos (front, acelerador = Bumbum Sob Medida, barriga, cha, combo). Cada produto tem
   uma oferta por braço de preço (front 37/67, acelerador 67 (downsell 33,50), barriga 47, cha 14,90, combo 97). O link é
   `https://pay.cakto.com.br/<ID DA OFERTA>` (aba *Links* do produto). Colar em `checkout.links.cakto[produto][braço]` (#15).
2. **Cupom `METADE` (50%)**: criar UM só, no produto **Efeito Biquíni (front)**, valendo para as ofertas dele (R$37 `6qqyuyb`, que recebe o tráfego desde 19/12; R$47 `z3eh8ft`, de 13/12 a 19/12; R$67). A Cakto não aceita dois cupons com o mesmo nome, nem em produtos diferentes, e o site só usa o cupom no front (o código ignora cupom nos outros produtos). Por URL: `?coupon=METADE` (central, art. 61). Cupom inválido/vencido: checkout segue sem desconto.
   Se o comprador aplicar cupom, o desconto "Pix à vista"/"cartão à vista" do produto sai: **não ligue os dois**.
3. `checkout.platform = 'cakto'`. O site manda `utm_*`, `src` e `sck=<visitor_id>`; a Cakto devolve `utm_*` e `sck` no webhook
   (campos listados em docs.cakto.com.br/conceitos/webhooks). O webhook também traz `fbc` e `fbp` (conferido na doc em 13/12; vêm do navegador do comprador no checkout e podem vir vazios): o n8n usa os do payload e, se faltarem, recupera os do visitante pelo `sck`.
4. **Webhook** Cakto -> n8n `.../webhook/eb-cakto` (id 94725) com 18 eventos (lista em `docs/n8n-contratos.md`, assinados em 14/12). O `secret` vem no corpo e no header `X-Cakto-Signature`
   (HMAC-SHA256 de `{timestamp}.{corpo cru}`). O workflow atual confere só o `secret` do corpo (HTTPS obrigatório; a doc aceita); validar a assinatura exigiria
   `crypto` no Code node, que não verifiquei. A Cakto **não reenvia** se a resposta for não-2xx (só em erro de rede/timeout de 8 s): o webhook do n8n responde 200 na hora (modo "respond immediately") e os erros vão para `Escola · Alertas`.
5. **Upsell/downsell de 1 clique da Cakto:** configurado no painel do Efeito Biquíni (conferido em 14/12 por print): "página de obrigado personalizada ou upsell" = `https://escoladobumbum.com.br/upsell/`, upsell no mesmo parcelamento da compra principal, e redirecionar upsell ignorando falha de order bump. O chat de `/upsell/` usa os botões nativos da Cakto (`cakto-upsell-accept`) com as ofertas `46iuyhf` (R$ 67) e `p6iomc3` (R$ 33,50); se o script não carregar em 5 s cai no checkout comum. Segundo a central da Cakto, o 1 clique vale para cartão (crédito/débito) e também "após um Pix" (cobrança à vista). **Falta comprovar com compra real** (ver `teste-compra.md`), inclusive o que o botão mostra para quem pagou no Pix. Se ele não mostrar o QR Code na tela, o caminho é um endpoint no n8n com `payments_create` (credencial OAuth da Cakto com escopos `payments` e `orders`).
6. **Pixel/Meta NÃO configurar no produto da Cakto** (ela dispara os próprios eventos sem o nosso `event_id` e duplicaria). O Purchase sai só do n8n
   (`event_id = purchase_<id do pedido>`), ver #37.
7. **Redirect pós-pagamento com `?callback=`:** exige pedir liberação ao Compliance (`compliance@cakto.com.br`, assunto
   "Post Payment Redirect - Liberar Acesso") com URL no ar, e produto com upsell ignora o redirect. Por isso o site não usa `callback`.
8. **Acesso ao app (#36):** token = id do pedido na Cakto, validado por `Escola · Acesso ao app`. O envio do link ao comprador ainda precisa ser montado.
9. Redirect/página de obrigado do produto: apontar para `/upsell/` (front) e `/obrigado/` (demais) é configuração de painel (Upsell/Downsell > página).

## 3. Conteúdo (trocar mocks)

Cada caixa tracejada `PENDENTE #n` na página aponta para o item em `PENDENCIAS.md`.
Para esconder as etiquetas sem remover os mocks, use `showPendingLabels: false`.

- **Vídeos:** `videos.vturbAccount` + ids de `vsl1`/`vsl2`/`ritual` e o segundo do pitch (`pitchSeconds`).
  Com id preenchido, o `player.js` usa o smartplayer da vturb no lugar do mock.
- **Turma/vagas:** `turma.inicio`, `turma.vagasRestantes`. Hoje é mock, só para urgência.
- **Prova social:** `alunas`, `satisfacao` e os slots #6/#7. **Só com relato real e autorizado.**
- **Âncoras:** `ancoragem.academiaMes / creme / clinica` (#17). Sem número, a linha some.
- **Empresa:** `empresa.razao/cnpj/email/whatsapp` (#19/#20) e os textos de `legal/` (#30).

## 4. Deploy

Serviço `sites/bumbum-biquini` no Easypanel: fonte **git** (este repo, branch `main`) + `Dockerfile`.
URL: https://sites-bumbum-biquini.lyv8st.easypanel.host
GitHub Actions (`.github/workflows/deploy.yml`) a cada push: e2e → imagem `ghcr.io/mateus-mkt/bumbum-biquini` (reserva) →
webhook de deploy do Easypanel (secret `EASYPANEL_DEPLOY_HOOK`, #32) → smoke e2e contra a URL pública.
Push em outro branch roda só o teste. Build/deploy/smoke só na `main`.
Domínio próprio: apontar DNS e adicionar no serviço do Easypanel (#21). Um domínio próprio é importante para
cookies first-party (`_fbp`/`_fbc`/`eb_vid`) durarem no Safari.

---

## Ceticismo · riscos que continuam abertos

1. **A oferta sobe sem prova.** O beta só gera relato por volta de 27/12, e o Teste A é 18/12.
   Os slots de prova ficam como mock. Não preencha com relato inventado: é o tipo de coisa que derruba conta de anúncio.
2. **Copy afrouxada por decisão.** Headlines agressivas com "bumbum", antes/depois e promessa de prazo
   aumentam o risco de reprovação do anúncio **e da página de destino**. A flag `compliance.strict: true`
   esconde os blocos `.sensitive` com um clique. Deixe a versão estrita pronta como plano B.
3. **Sem expert = vácuo de autoridade.** O Murilo segura com CREF + referências. Aqui, a seção de referências (#29)
   está vazia de propósito: só entra estudo que você conferiu.
4. **Braço R$67:** em quiz low ticket tende a perder em conversão. Leia o teste por **receita por visitante**
   (inclui upsell), não por taxa de conversão, e com volume mínimo antes de decidir.
5. **CTA depende da VSL 2.** Se a retenção até o pitch for baixa, pouca gente vê a oferta. Acompanhe
   `vsl_progress`/`vsl_pitch` por ângulo e ajuste o `pitchSeconds` ou o tamanho do vídeo.
6. **Vagas/countdown são mock.** O número vem do config e não do estoque real. Se for usar no ar,
   mantenha coerente (não "resetar" para quem volta), senão a urgência vira descrédito.
7. **App sem login (mock).** Ver item 2.7 (#36): precisa de token antes de vender de verdade.
8. **Back-redirect** (`history.pushState`) funciona na maioria dos navegadores in-app, mas não em todos.
   O popup e a `/saida` são complemento, não garantia.
   O popup de 50% (com vídeo) abre em dois casos: clicar em voltar ou ficar 60 s sem tocar na tela. Teste com `?exit=1` na oferta (e `?fast` encurta os 60 s).
