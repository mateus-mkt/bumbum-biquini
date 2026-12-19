# Roteiro da compra de teste

Objetivo: provar o que nenhum teste automático prova (webhook real, Purchase, e-mail, app com token, upsell/downsell 1-clique).
Quem paga é o dono (Pix). Quem confere é o Claude, no n8n e na Cakto.

## Antes de pagar (uma vez, no painel da Cakto)
1. Produto **Efeito Biquíni** → aba Upsell/Downsell → ligar "página de agradecimento personalizada ou upsell" com `https://escoladobumbum.com.br/upsell/`.
2. Produtos **Acelerador (Bumbum Sob Medida)**, **Barriga**, **Shot** e **Combo**: URL de obrigado/upsell `https://escoladobumbum.com.br/obrigado/`.
3. Nenhum produto com **Pixel Meta** configurado (senão o Purchase duplica com o do n8n).
4. Conferir que o upsell (Bumbum Sob Medida (slug `acelerador`) R$ 67, oferta `46iuyhf`) e o downsell (R$ 33,50, oferta `p6iomc3`) estão ativos, e que o cupom `METADE` (50%, só no front) vale para a oferta do front R$ 47 (`z3eh8ft`).
5. Cadastro/verificação da aba Financeiro da conta Cakto concluído (senão o checkout responde "produto ainda não está disponível para venda").

## O teste
Fluxo completo (recomendado): abrir `https://escoladobumbum.com.br/` no celular, fazer o quiz até a oferta, tocar no botão de compra e pagar o Pix da oferta **R$ 37** (`6qqyuyb`; R$ 37,99 com a taxa da Cakto).
Atalho (só webhook/e-mail/app): `https://pay.cakto.com.br/6qqyuyb?sck=teste-compra-001&utm_source=teste`.

Depois de pagar: aceitar ou recusar o upsell, ver o downsell e a página de obrigado. Abrir o link do e-mail no celular.
Para testar o 1-clique do upsell e do downsell é preciso pagar de verdade (cupom 100% não guarda meio de pagamento).

Roteiro sugerido (use e-mails diferentes, ex. `+pix` e `+cartao`; reembolsar depois):
1. **Pix:** front no Pix (com `METADE` = R$ 18,50) → no upsell deve aparecer o **nosso** cartão com QR Code (R$ 67) e, no n8n, uma execução de `eb-pix-info`. Não pague; toque em "Agora não" → QR do downsell (R$ 33,50) → pague → `/obrigado/`.
2. **Cartão:** front no cartão → upsell com o botão 1-clique da Cakto; ao voltar do checkout pelo "Voltar" o botão não pode ficar em "processando".

## O que o Claude confere
| # | O quê | Onde |
|---|---|---|
| a | webhook chegou e rodou sem erro | n8n, execuções de `Escola · Cakto → vendas + Purchase CAPI`; Cakto, histórico de entregas do webhook 94725 |
| b | venda gravada (pedido, produto, valor, `visitor_id` = `sck`) | tabela `Escola · Vendas` |
| c | Purchase aceito pela Meta | resposta da CAPI `events_received:1`; no Gerenciador de Eventos, Purchase com `event_id purchase_<pedido>` (só o dono vê) |
| d | e-mail de acesso entregue | caixa de entrada do comprador de teste; execução do nó SES |
| e | app libera o produto | `eb-acesso?t=<pedido>` → `ok:true, products:['front']`; abrir `/app/?t=<pedido>` |
| e2 | tela de entrada e recuperação | abrir `/app/` numa aba anônima: deve mostrar a tela de entrada (não o app); pedir o link pelo e-mail da compra: chega e-mail novo (`Escola · Recuperar acesso`); pedir 2x seguidas: só o primeiro envia |
| f | upsell/downsell | aceitar o upsell gera 2º pedido (Sob Medida) e novo e-mail. Quando a cobrança sai pelo **nosso Pix** (`eb-pix-info`), a venda chega com `tipo_oferta: main`, não `upsell`/`downsell` (só o 1-clique da Cakto usa esses tipos); o app deve liberar o produto novo (`eb-acesso` devolve `front` + `acelerador`) |
| g | alertas | `Escola · Alertas` sem linha nova (ignorar as 2 linhas `TESTE`) |
| h | rastreio do funil | PostHog (`cta_click`, `quiz_step_view`…) e eventos CAPI do clique |

## Se algo falhar
- Webhook não chegou: Cakto → Apps/Webhooks → histórico; reenviar o evento (doc da Cakto: "Reenviar Evento do Webhook").
- Purchase recusado: ver linha `purchase_capi_recusou` em `Escola · Alertas` (traz a resposta da Meta).
- E-mail não saiu: linha `email_acesso_falhou`; reenviar à mão o link `/app/?t=<pedido>`.
- Depois do teste: pedir reembolso do Pix de teste no painel (garantia de 7 dias). O reembolso dispara `refund`: `eb-acesso` passa a responder `ok:false` e o app perde o acesso na próxima abertura (conferir também que `Escola · Recuperar acesso` deixa de mandar e-mail).
- O acesso é **por produto**: cada pedido (front, Sob Medida) vale até ter o seu `refund`. Um e-mail de teste só perde o app quando todos os pedidos dele estão reembolsados (reembolsar o front e o Sob Medida separadamente). Confira com `eb-acesso?e=<e-mail>` → `{ok:false}`. Pix de teste não pago expira sozinho em 24 h.
- **Só o front reembolsado** (Sob Medida/Barriga/Shot ainda pagos): o app abre, mas Home, Treinos e os bônus do ritual mostram "Ritual bloqueado" com botão "Voltar ao ritual" (checkout do front), o contador "Dia X de 21" some, e a pessoa entra direto no produto que ainda tem. Os produtos pagos à parte continuam abertos.

## Valores esperados no Pix (teste de 14/12 passou)
A Cakto soma ao comprador a **Taxa de serviço de R$ 0,99** em cada venda (conta, `fees_retrieve` → `customerFees`; reembolsável). Por isso o webhook traz `amount` e `valor` com R$ 0,99 a mais que a oferta:
| Oferta | Preço da oferta | Pix cobrado |
|---|---|---|
| Front com cupom `METADE` (`6qqyuyb`, desde 19/12) | R$ 18,50 | R$ 19,49 |
| Front (`6qqyuyb`, desde 19/12) | R$ 37 | R$ 37,99 |
| Sob Medida (`46iuyhf`) | R$ 67,00 | R$ 67,99 |
| Sob Medida downsell (`p6iomc3`) | R$ 33,50 | R$ 34,49 |

Resultado do teste: webhook ok, 2 vendas gravadas, Purchase aceito pela Meta (`events_received: 1`), e-mail de acesso aceito pelo SES, `eb-acesso` → `front` + `acelerador`, `Escola · Alertas` sem linha nova. A coluna `capi_enviado` de `Escola · Vendas` continua `false` mesmo com o Purchase aceito (a linha é gravada antes do envio); conferir pela execução do n8n, não por ela.
