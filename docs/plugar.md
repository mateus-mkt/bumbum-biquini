# Plugar · o que trocar para ir ao ar

Quase tudo fica em **`site/assets/js/config.js`**. Itens com `#n` estão detalhados em `PENDENCIAS.md`.

## 1. Rastreamento (ligar)

1. Preencher os IDs: `tracking.meta.pixelId` (#22), `tracking.gtm.id` (#24), `tracking.posthog.key` (#25),
   `tracking.clarity.id` (#26) e `tracking.utmify.enabled = true` (#27).
2. Trocar `tracking.mode` de `'mock'` para `'live'`. Só então os scripts externos carregam.
3. Criar os webhooks no n8n (`docs/n8n-contratos.md`) e colar as URLs em `CONFIG.n8n` (#23/#28).
   O **token da CAPI fica só no n8n**, nunca no site ou no repositório.
4. Testar com `?debug=1`: o painel mostra cada evento e o payload de cada destino.
   No Meta, usar o *Test Events* (código de teste passado pelo n8n) e conferir o dedupe Pixel × CAPI.
5. **Utmify:** o snippet em `adapters/utmify.js` foi escrito de memória. **Conferir com o painel da Utmify**
   antes de ligar. A venda entra na Utmify pela integração nativa da plataforma de checkout, não pelo site.
6. **GTM:** se for usar o GTM para disparar Pixel/Clarity, **não** preencha esses IDs no config,
   senão os eventos duplicam. Escolha um caminho só: direto (padrão deste repo) ou via GTM.

## 2. Checkout (hoje: `platform: 'none'`, botões só rastreiam)

1. Escolher a plataforma e preencher `checkout.links[plataforma][produto][braço]` (#15).
   São 4 produtos × 2 braços, e cupom não muda link.
2. **Conferir o nome do parâmetro de cupom** em `checkout.couponParam`. Os valores atuais **não foram
   verificados**. Se a plataforma não aceitar cupom por URL, criar links/ofertas separados para 50% (`METADE`) e 20% (`VINTE`).
   A escada de saída usa os dois: 1º sinal de saída = popup 20%, 2º = popup 50%, depois `/saida` (50%).
3. `checkout.platform = '<plataforma>'`.
4. Configurar na plataforma: postback/webhook → `n8n.postback`, integração Utmify e
   **redirect pós-compra** → `/upsell/` (front) e `/obrigado/` (upsell/downsell).
5. **Dedupe do Purchase no mundo real (falta fazer):** no mock, o `event_id` nasce no site e vai junto.
   Com plataforma real, o jeito confiável é **derivar o id do pedido dos dois lados**
   (`event_id = "purchase_" + transaction_id`): o n8n usa o id do postback, e o site lê o id que a plataforma
   devolve na URL de redirect. Isso depende de como a plataforma escolhida monta o redirect, então
   `fireBrowserPurchases()` em `assets/js/purchase.js` precisa desse ajuste quando a plataforma for definida (#37).
6. **Upsell one-click** só funciona com cartão e com a função de one-click da plataforma. Pix (~maioria no low ticket)
   cai no checkout normal. Por isso o app tem as ofertas trancadas e o WhatsApp D+7 entra como rota de upsell.
7. Liberar acesso ao app: hoje é `localStorage` (`entitlements.js`, mock). No real, o n8n precisa gerar um link
   de acesso por compra (ex.: `/app/?t=<token>`) e o app validar esse token. **Sem isso, o app é aberto para qualquer um.**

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
   Os sinais de saída extras (mouse no topo, trocar de aba, rolar rápido pra cima) cobrem quem não usa o botão voltar. Teste com `?exit=1` (abre o 20%) e `?exit=2` (abre o 50%) na oferta.
