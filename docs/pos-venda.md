# Pós-venda e recuperação: copy pronta por evento

Base: seção 9 da oferta + Ouro VTurb (funil de métricas / hacks e ofertas). Copy escrita pela equipe, **revisar antes de subir** (PENDENCIAS #38).

## Por que assim (VTurb)

- **Pix mata o upsell one-click.** ~80% do low ticket paga no Pix, e quem paga no Pix sai da página e não volta para o upsell (Davi Meurer, Matheus Matuta, Thiago Roas). A saída é pôr pontos de ascensão **fora** do checkout: onboarding no WhatsApp, e-mail pós-compra, banner na área de membros e CTA dentro das aulas. Isso **triplicou** a conversão de upsell (Davi Meurer).
  - No app: abas Prato/Barriga trancadas com 🔒, banner por dia do ritual e página de oferta in-app.
  - Aqui: as mensagens dos dias 7, 10 e 21.
- **Upsell abre parabenizando e explicando o que ela comprou.** Sem isso ela acha que o que comprou não funciona e o reembolso sobe (João Campos, Bruno Tassitani).
- **Loop de upsell:** cada oferta resolve o problema criado pela anterior (André Victor). Bumbum acorda → prato enche → barriga.
- **Recuperação é lucro puro sobre tráfego já pago:** +15% a +40% de faturamento.
  - Funil separado **por evento**: Pix gerado, cartão recusado, carrinho, reembolso.
  - SMS 2–3 min depois do Pix gerado levou a conversão do Pix de ~55% para 75% (Jeoacas).
  - Carrinho: 4 e-mails + 1 WhatsApp a partir de 15 min; o 1º e-mail converte ~1 em 10 (Mateus Dias).
  - Cartão recusado converte 80–90% com contato rápido (Morgana Kayser).
- **Áudio** da pessoa sobe a taxa de resposta no WhatsApp de ~40% para 65% (Luiz Filippe). Se gravarem áudio da narradora, trocar o texto por áudio nas mensagens marcadas 🎙️.

## Regras de envio

- WhatsApp **API oficial**. Categorias: **utilidade** (acesso, lembrete, Pix, cartão) ≈ R$0,035 e **marketing** (upsell) ≈ R$0,3217 (valores da oferta).
- **Máximo de 3 mensagens de marketing por compradora** (oferta §9): D+0 1–2 h, D7 e D21. D10 só sai se ela não respondeu nem clicou no D7.
- Todo WhatsApp termina com `Responda PARE pra não receber mais.` Não é aviso: é regra da Meta para a API. Sem isso o número é bloqueado.
- Variáveis:
  - `{{nome}}`: primeiro nome
  - `{{link_app}}`: link do app com `?t=TOKEN`
  - `{{link_pix}}`, `{{link_checkout}}`, `{{cupom}}`
  - `{{dor}}`: frase "chega" da dor principal, quando vier do quiz
- E-mail: 3 por evento (oferta §9: "3 e-mails por evento").

## Tabela de gatilhos (n8n)

| # | Evento (postback normalizado) | Quando | Canal | Categoria | Para quando |
|---|---|---|---|---|---|
| 1 | `purchase_approved` (front) | na hora | WA + e-mail | utilidade | — |
| 2 | `purchase_approved` (front) | 21h do mesmo dia | WA | utilidade | — |
| 3 | front aprovado e sem upsell aprovado | 1–2 h depois | WA + e-mail | marketing | comprou acelerador ou lista |
| 4 | ritual diário | horário de acordar | WA | utilidade | opt-in "receber meu ritual" |
| 5 | dia 3 | 12h | WA | utilidade | — |
| 6 | dia 7 sem upsell | 12h | WA + e-mail | marketing | comprou acelerador ou lista |
| 7 | dia 10 sem upsell e sem clique no D7 | 12h | WA + e-mail | marketing | idem |
| 8 | dia 14 | 12h | e-mail | — | — |
| 9 | dia 21 sem barriga | 9h | WA + e-mail | marketing | comprou barriga |
| 10 | `pix_generated` sem pagar | 2–3 min · 30 min · 24 h | SMS/WA + e-mail | utilidade | `purchase_approved` |
| 11 | `card_refused` | 5–15 min | WA + e-mail | utilidade | `purchase_approved` |
| 12 | `cart_abandoned` | 15 min · 1 h · 24 h · 48 h (+ WA em 1 h) | e-mail + WA | marketing | `purchase_approved` |
| 13 | `refund_requested` | na hora | WA com pessoa | — | — |

Os dias saem de `startedAt` do acesso (dia 1 = dia da compra).

---

## 1. Compra aprovada: acesso (na hora)

**WhatsApp (utilidade)**
> {{nome}}, deu certo! 🎉 Seu Efeito Biquíni está liberado.
>
> 👉 Seu app: {{link_app}}
>
> Lá dentro: o resultado do seu teste, o ritual de 7 minutos guiado por voz e os 3 bônus.
>
> Hoje à noite, deixa o celular do lado da cama. Amanhã, ANTES de levantar, aperta play. Seu bumbum acorda amanhã.
>
> Responda PARE pra não receber mais.

**E-mail 1 (na hora)** · Assunto: `Seu bumbum acorda amanhã (acesso aqui dentro)`
> {{nome}}, acabou o tempo de esconder o bumbum.
>
> Seu acesso ao app Efeito Biquíni: **{{link_app}}**
>
> Salva esse link. No celular, toca em "Adicionar à tela inicial" pra ele virar app.
>
> **Como começar:**
> 1. Hoje à noite: celular do lado da cama.
> 2. Amanhã cedo, ANTES de levantar: abre o app e aperta ▶ Começar meu ritual. Eu falo cada movimento no seu ouvido.
> 3. No dia 3, repara na escada.
>
> Te vejo amanhã de manhã.

**E-mail 2 (+1 dia, 7h)** · Assunto: `Já fez o de hoje?`
> Bom dia, {{nome}}. Ainda na cama? Perfeito. Não levanta ainda: {{link_app}}
> 7 minutos. É o tempo que você ia passar no celular.

**E-mail 3 (+2 dias, 7h)** · Assunto: `Amanhã é o dia 3 (repara na escada)`
> Amanhã é o dia em que a maioria sente pela primeira vez: subindo a escada, o bumbum trabalhando.
> Faz o ritual de hoje pra chegar lá: {{link_app}}

## 2. Lembrete da noite (21h do dia da compra)

**WhatsApp (utilidade)**
> {{nome}}, celular do lado da cama? 📱🛏️
> Amanhã, antes de levantar: {{link_app}} → ▶ Começar meu ritual.
> São 7 minutos. Seu bumbum acorda amanhã.
> Responda PARE pra não receber mais.

## 3. Recusou o upsell (1–2 h depois) · marketing 1/3

**WhatsApp** 🎙️
> {{nome}}, parabéns de novo pelo Efeito Biquíni. Amanhã o seu bumbum começa a acordar.
>
> Mas preciso te falar uma coisa que quase ninguém conta: **músculo acordado sem o prato certo fica acordado… e vazio.** E se você come mais "pra dar volume", quem enche é a barriga.
>
> O **Prato Que Empina** te dá o cardápio pronto de 21 dias, a lista de compras e 10 receitas rápidas. Entra como nova aba no seu app.
>
> 👉 {{link_checkout_acelerador}}
>
> Responda PARE pra não receber mais.

**E-mail 1** · Assunto: `O ritual acorda. O prato enche.` (mesmo texto + 3 bullets do Prato Que Empina)

**E-mail 2 (+1 dia)** · Assunto: `Por que a coxa cresce e o bumbum não (parte 2)`
> Você já sabe a parte 1: o bumbum dormiu de tanto ficar sentada. A parte 2 é o prato. Sem proteína em toda refeição, o bumbum acordado não tem com o que encher. O Prato Que Empina resolve isso com a mão, sem balança: {{link_checkout_acelerador}}

**E-mail 3 (+2 dias)** · Assunto: `Só a lista, então?`
> Se o cardápio pronto não é pra você, leva só a **Mercado do Bumbum**: o que enche o bumbum e o que vai direto pra barriga, por {{preco_lista}}. {{link_checkout_lista}}

## 4. Ritual diário (horário de acordar · utilidade · só com opt-in)

**WhatsApp** (gira entre 4 textos)
> Bom dia, {{nome}}. Não levanta ainda. ▶ {{link_app}}

> Dia {{dia}} de 21. 7 minutos e o seu bumbum acorda pro dia. ▶ {{link_app}}

> Ainda na cama? É agora. ▶ {{link_app}}

> {{nome}}, sua sequência está em {{streak}} dias. Não quebra hoje. ▶ {{link_app}}

Rodapé fixo: `Responda PARE pra não receber mais.`

## 5. Dia 3 (12h · utilidade)

**WhatsApp**
> {{nome}}, dia 3! 🍑 Hoje, subindo a escada: sentiu o bumbum ou a coxa?
> Responde lá no app (leva 10 segundos): {{link_app}}
> Responda PARE pra não receber mais.

## 6. Dia 7 sem upsell (12h) · marketing 2/3

**WhatsApp** 🎙️
> {{nome}}, uma semana! 🔥 Sentiu o bumbum acordar?
>
> **Agora é encher.** O ritual acordou o músculo. O que faz ele preencher a calça é o prato. E é aqui que a maioria trava: come mais pra dar volume e enche a barriga.
>
> O Prato Que Empina já está esperando dentro do seu app, na aba 🍽️ Prato: {{link_app}}#prato
>
> Responda PARE pra não receber mais.

**E-mail 1** · Assunto: `Sentiu o bumbum acordar? Agora é encher`

**E-mail 2 (+1 dia)** · Assunto: `A calça jeans já veste diferente?` (prova: relatos autorizados do check-in do dia 7)

**E-mail 3 (+2 dias)** · Assunto: `Seu cardápio de amanhã (amostra grátis)`
> Mostra o dia 8 do cardápio. "Os outros 20 estão no Prato Que Empina."

## 7. Dia 10 sem upsell (12h) · só se não clicou no D7

**WhatsApp**
> {{nome}}, dia 10. O cardápio pronto não é pra você? Tudo bem.
> Mas não deixa o bumbum acordar e a barriga encher no lugar dele. A **Mercado do Bumbum** é só o essencial: o que enche o bumbum e o que vai pra barriga, por {{preco_lista}}.
> 👉 {{link_app}}#oferta/lista
> Responda PARE pra não receber mais.

**E-mails 1–3:** mesmo eixo (lista "vai pra barriga" como amostra no e-mail 2).

## 8. Dia 14 (e-mail)

Assunto: `Legging e short ainda sobram atrás?`
> Semana 2 completa. Responde o check-in do dia 14 no app: {{link_app}}
> Semana 3 a descida fica mais lenta. É a semana de encher.

## 9. Dia 21 sem Barriga (9h) · marketing 3/3

**WhatsApp** 🎙️
> {{nome}}, DIA 21. 🎉 Você fez o que quase ninguém faz.
>
> Tira a foto de costas com a mesma calça do dia 1 e compara. Seu bumbum acordou.
>
> E agora vem a pergunta que toda mulher faz no dia 21: **"e a barriga?"** Quando você se olha de biquíni, o olho vai direto pra barriga estufada. E a maior parte dela nem é gordura: é inchaço.
>
> O **Barriga de Biquíni** desincha em 14 dias, com uma respiração feita na cama logo depois do seu ritual. Já está liberado no seu app: {{link_app}}#barriga
>
> Responda PARE pra não receber mais.

**E-mail 1** · Assunto: `Dia 21: compara a foto`

**E-mail 2 (+1 dia)** · Assunto: `Não é gordura. É inchaço.`

**E-mail 3 (+3 dias)** · Assunto: `Fecha amanhã` (só se houver prazo real)

## 10. Pix gerado e não pago (utilidade)

**SMS/WA 2–3 min**
> {{nome}}, seu Pix do Efeito Biquíni está pronto. Copia e cola aqui: {{link_pix}}
> Assim que cair, o app abre na hora.

**WA 30 min**
> {{nome}}, seu Pix expira em breve e a sua vaga na turma de hoje volta pra fila. Paga aqui: {{link_pix}}

**WA/e-mail 24 h**
> Seu Pix expirou. Mas eu segurei uma condição pra você: **{{cupom}} = 50% OFF** por 24 h (o mesmo da saída, nenhuma recuperação passa de 50%). {{link_checkout}}

**E-mails:** os mesmos três momentos, assunto `Seu Pix está esperando` → `Seu Pix expira hoje` → `Seu Pix expirou (mas guardei 50% pra você)`.

## 11. Cartão recusado (5–15 min · utilidade)

**WhatsApp**
> {{nome}}, o banco recusou o seu cartão (acontece muito com compra online). Pra não perder a vaga, deixei um Pix pronto: {{link_pix}}
> Cai na hora e o app abre na hora.
> Responda PARE pra não receber mais.

**E-mails 1–3:** `Seu cartão foi recusado (o Pix já está pronto)` → `Ainda dá tempo` → `Última tentativa`.

## 12. Carrinho abandonado (4 e-mails + 1 WhatsApp · cupom só no fim)

- **E-mail 1 (15 min)** · `Esqueceu alguma coisa, {{nome}}?` → link do checkout + 1 linha do mecanismo.
- **WhatsApp (1 h)** → "Seu resultado do teste está salvo: bumbum ADORMECIDO. Falta 1 passo pra acordar ele: {{link_checkout}}".
- **E-mail 2 (1 h)** · `Por que a coxa cresce e o bumbum não` → mecanismo.
- **E-mail 3 (24 h)** · `Ela também achava que era genética` → prova (fotos/relatos autorizados).
- **E-mail 4 (48 h)** · `50% OFF por 24 horas` → cupom METADE, prazo real de 24 h.

## 13. Pedido de reembolso (na hora · pessoa)

> Oi, {{nome}}! Aqui é a [nome da pessoa do suporte]. Recebi o seu pedido e vou resolver agora.
> Só me conta uma coisa (ajuda muito a gente): o que não funcionou pra você?

- Devolver sem discussão (garantia de 7 dias).
- Se o motivo for "não sei fazer" ou "não sinto no bumbum", oferecer ajuda no ritual **antes** de processar, sem condicionar a devolução.
- Registrar o motivo na planilha.
