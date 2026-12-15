# Recuperação por WhatsApp (e e-mail espelho)

Régua **automática**, sem atendimento humano para quem não comprou. Substitui `docs/pos-venda.md`.
Tudo o que está aqui espelha as sementes de `db/migrations/003_recuperacao.sql` (tabelas `eb.wa_textos`, `eb.wa_passos`, `eb.wa_respostas`, `eb.dor_textos`).
**Mudou o texto aqui, muda no banco (e no template da Meta).** Os textos dos templates da Meta não podem mudar depois de aprovados sem nova revisão.

## Como funciona

- **Número:** +55 31 95348-4636 · nome exibido "Efeito Biquíni" · quem fala é a **Bia, do Efeito Biquíni**.
- **Envio: Graph API direta** (decidido em 15/12 depois do teste de canal: o Chatwoot perde o id do botão e não mostra o custo por mensagem; a Graph entrega os dois). O n8n chama `eb.regua_tick()` a cada 5 min e envia o que o banco devolve.
- **Chatwoot** (`crm.automato.pro`) fica só para **compradoras e números desconhecidos**:
  - o n8n repassa o webhook da Meta ao Chatwoot, com os mesmos bytes e cabeçalhos, quando `eb.wa_entrada` devolve `repassar: true`;
  - tudo que a régua envia a uma compradora é espelhado lá (`POST /conversations/{id}/messages` com `message_type: outgoing` e `source_id` = id da Meta, para o Chatwoot não reenviar). Controlado por `eb.config.chatwoot_espelho` (`compradoras` | `todos` | `nenhum`).
  - **Lead que não comprou não entra na inbox** (vira ruído sem ninguém para atender).
- **Janela de 24 h:** o toque no botão abre a janela. Dentro dela, as respostas saem como mensagem livre (grátis); fora dela, só template. Passo marcado `sessao` vira mensagem livre se a janela estiver aberta; `pula` é pulado.
- **Horário:** 09h às 21h (São Paulo). Passo fora do horário espera o próximo.
- **Tetos:** régua A (não comprou) até 3 templates de marketing em 72 h; régua B (comprou) até 4 em 21 dias, com 20 h de intervalo.
- **Sai da régua:** comprou, "Não quero receber", número sem WhatsApp, reembolso.
- **Texto livre:** resposta automática com os botões ("aqui é um canal automático…"). Não há pessoa lendo (decisão do dono: low ticket, sem time).

### Limites da Meta que a copy respeita
- Corpo do template não começa nem termina com variável. Máximo de 1024 caracteres. Botão de resposta rápida: até 20 caracteres no texto.
- Primeira linha neutra (aparece na tela bloqueada): "Oi, {nome}." Nada de dor na primeira linha.
- Templates de **utilidade** só para o que é transacional (pedido, Pix, cartão, acesso, D21, reembolso). O resto é **marketing** (custo estimado: marketing R$ 0,32 · utilidade R$ 0,035; confira a tabela oficial da Meta).

### Links
Todo botão de link passa por `escoladobumbum.com.br/r/<id>` (conta o clique) e leva ao checkout da Cakto **com nome, e-mail e telefone preenchidos**. Mantém as UTMs do anúncio de origem e marca a recuperação em `src=wa_<régua>_<passo>` + `sck=<visitor_id>` (Utmify → UTMs → agrupar por **src**).
O link **não bloqueia** quem clica depois do prazo: abre a mesma oferta. O prazo citado na copy é **narrativo** (decisão do dono, 15/12).

### Áudios
- **Formato:** `ogg/opus`, mono, 16 kHz, enviado com `"voice": true` (aparece como nota de voz com a foto, igual a uma pessoa). mp3 aparece como arquivo de música.
  `ffmpeg -i entrada.mp3 -c:a libopus -b:a 24k -ar 16000 -ac 1 saida.ogg`
- **Voz da Bia** (quem não comprou) e **voz do ritual** (compradoras). Roteiros abaixo. Os URLs ficam em `eb.config` (`wa_audio_*`).

## Réguas e passos

### Pix gerado e não pago (`pix`)

| Passo | Quando | Template | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `p1_pix` | +3 min | `eb_pix_pendente` | utility | mensagem livre | não | cheio |
| `p2_quebra` | +40 min | `eb_quebra_2` | marketing | pula | sim | — |
| `p3_link_novo` | D1 19:00 | `eb_link_novo` | marketing | mensagem livre | não | cheio |
| `p4_final` | D2 19:00 | `eb_metade` | marketing | mensagem livre | sim | final · prazo 24h |

### Cartão recusado (`cartao`)

| Passo | Quando | Template | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `p1_recusado` | +5 min | `eb_cartao_recusado` | utility | mensagem livre | não | cheio |
| `p2_quebra` | +2 h | `eb_quebra_2` | marketing | pula | sim | — |
| `p3_final` | D2 19:00 | `eb_metade` | marketing | mensagem livre | não | final · prazo 24h |

### Checkout abandonado (`abandono`)

| Passo | Quando | Template | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `p1_quebra` | +15 min | `eb_quebra_1` | marketing | pula | não | — |
| `p2_prova` | D1 10:00 | `eb_prova` | marketing | mensagem livre | sim | cheio |
| `p3_final` | D2 19:00 | `eb_metade` | marketing | mensagem livre | não | final · prazo 24h |

### Lead do quiz sem checkout (braço A) (`lead`)

| Passo | Quando | Template | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `p1_quebra` | +20 min | `eb_quebra_1` | marketing | pula | não | — |
| `p2_final` | D2 19:00 | `eb_metade` | marketing | mensagem livre | não | final · prazo 24h |

### Comprou o front (`compra`)

| Passo | Quando | Template | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `b1_acesso` | +0 min | `eb_acesso` | utility | mensagem livre | não | app |
| `b2_plano` | +30 min | `eb_falta_plano` | marketing | mensagem livre | não | upsell_chat |
| `b4_d4` | D3 19:00 | `eb_d4` | marketing | mensagem livre | não | sob_medida |
| `b5_barriga` | D7 19:00 | `eb_barriga` | marketing | mensagem livre | não | barriga · prazo 48h |
| `b6_kit` | D10 19:00 | `eb_kit` | marketing | mensagem livre | não | kit |
| `b7_d21` | D21 10:00 | `eb_d21` | utility | mensagem livre | não | app |

### Recusou o Sob Medida no chat (`downsell`)

| Passo | Quando | Template | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `b3_downsell` | +90 min | `eb_downsell` | marketing | mensagem livre | não | downsell · prazo meianoite |

### Pediu reembolso (`reembolso`)

| Passo | Quando | Template | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `r1_ajuda` | +10 min | `eb_reembolso` | utility | mensagem livre | não | app |

## Templates da Meta

Variáveis: `{{1}}`, `{{2}}`… na ordem. Nome do template = nome da chave. Idioma `pt_BR`.

### `eb_quebra_1` · marketing

**Variáveis:** {{1}} = `nome`, {{2}} = `contexto`, {{3}} = `cena`

```
Oi, {{1}}. Aqui é a Bia, do Efeito Biquíni. {{2}}

{{3}}

Sua vaga na turma de hoje fica guardada até meia-noite. Preciso te falar uma coisa sobre isso. Está aí?
```

**Botões:** [Pode falar] (resposta: `falar`) [Não quero receber] (resposta: `sair`)

**Assunto do e-mail espelho:** Seu ritual ficou salvo

### `eb_prova` · marketing

**Topo:** video (vídeo da Bia, 15–30 s, `eb.config.wa_video_prova`)

**Variáveis:** {{1}} = `nome`, {{2}} = `cena`

```
Oi, {{1}}. Gravei esse vídeo pensando no que você me contou no teste.

{{2}}

Não é genética e não é falta de treino. O seu bumbum dormiu de tanto você ficar sentada. São 7 minutos na cama, antes de levantar.

Seu acesso continua separado no botão.
```

**Botões:** [Quero meu ritual] → link [Não quero receber] (resposta: `sair`)

**Assunto do e-mail espelho:** Gravei isso pensando em você

### `eb_metade` · marketing

**Variáveis:** {{1}} = `nome`, {{2}} = `consequencia`, {{3}} = `prazo`

```
Oi, {{1}}. Última mensagem sobre o seu ritual.

{{2}}

Consegui liberar o Efeito Biquíni pela metade: de R$ 47 por R$ 23,50. Vale até {{3}}. Depois disso o link para de funcionar.
```

**Botões:** [Quero pela metade] → link [Não quero receber] (resposta: `sair`)

**Assunto do e-mail espelho:** Última mensagem: pela metade até amanhã

### `eb_cartao_recusado` · utility

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`, {{3}} = `produto`

```
Oi, {{1}}. O banco recusou o pagamento do seu pedido #{{2}} ({{3}}).

Isso acontece muito em compra online e não tem nada a ver com você. Pagamento pela Cakto.

Dá pra concluir pelo Pix em 1 minuto, no botão abaixo. Seus dados já vão preenchidos.
```

**Botões:** [Pagar no Pix] → link

**Assunto do e-mail espelho:** O banco recusou o seu pagamento

### `eb_quebra_2` · marketing

**Variáveis:** {{1}} = `nome`, {{2}} = `contexto`

```
Oi, {{1}}. Aqui é a Bia, do Efeito Biquíni.

{{2}}

Preciso te falar uma coisa rapidinho. Está aí?
```

**Botões:** [Pode falar] (resposta: `falar`) [Não quero receber] (resposta: `sair`)

**Assunto do e-mail espelho:** Seu pedido ainda está separado

### `eb_acesso` · utility

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`

```
Oi, {{1}}. Seu acesso ao Efeito Biquíni está liberado (pedido #{{2}}).

Toque no botão pra abrir o app. Salve este número: é por aqui que você fala com a gente.
```

**Botões:** [Abrir o app] → link

**Assunto do e-mail espelho:** Seu acesso ao Efeito Biquíni está liberado

### `eb_falta_plano` · marketing

**Variáveis:** {{1}} = `nome`

```
Oi, {{1}}. Seu ritual está liberado.

Falta uma coisa antes do dia 1: montar o seu plano. São poucas perguntinhas e leva 1 minuto.
```

**Botões:** [Montar meu plano] → link [Não quero receber] (resposta: `sair`)

**Assunto do e-mail espelho:** Falta montar o seu plano

### `eb_d4` · marketing

**Variáveis:** {{1}} = `nome`

```
Oi, {{1}}. Hoje é o dia em que a maioria larga o ritual.

Não é preguiça. Nos primeiros dias o corpo ainda não mostrou nada, e a cabeça desiste antes.

O Bumbum Sob Medida foi feito pra isso: plano ajustado ao seu corpo e 3 escudos extras pra um dia perdido não zerar a sua sequência. R$ 67.
```

**Botões:** [Quero o Sob Medida] → link [Não quero receber] (resposta: `sair`)

**Assunto do e-mail espelho:** Hoje é o dia em que a maioria larga

### `eb_barriga` · marketing

**Variáveis:** {{1}} = `nome`, {{2}} = `prazo`

```
Oi, {{1}}. O bumbum acordou. Agora o olho vai pra barriga.

O Barriga de Biquíni é do mesmo jeito do ritual: poucos minutos, em casa, sem academia. R$ 47.

Entrando até {{2}}, o Shot Ativa Bumbum vai de presente.
```

**Botões:** [Quero a barriga] → link [Não quero receber] (resposta: `sair`)

**Assunto do e-mail espelho:** Agora o olho vai pra barriga

### `eb_kit` · marketing

**Variáveis:** {{1}} = `nome`

```
Oi, {{1}}. Dia 10 do seu ritual.

Quem chega aqui quer o resto do corpo junto. Montei um kit: Bumbum Sob Medida + Barriga de Biquíni + Shot Ativa Bumbum. Separados dão R$ 128,90. No kit, R$ 97.
```

**Botões:** [Quero o kit] → link [Não quero receber] (resposta: `sair`)

**Assunto do e-mail espelho:** Dia 10: o kit completo

### `eb_d21` · utility

**Variáveis:** {{1}} = `nome`

```
Oi, {{1}}. Hoje é o dia 21 do seu ritual.

Tira a foto de lado, no mesmo lugar e com a mesma roupa do dia 1, e compara no app. Depois me conta como ficou.
```

**Botões:** [Abrir o app] → link

**Assunto do e-mail espelho:** Dia 21: hora da foto de comparação

### `eb_downsell` · marketing

**Variáveis:** {{1}} = `nome`

```
Oi, {{1}}. Sobre o Bumbum Sob Medida que você viu hoje no chat.

Você disse não pros R$ 33,50. Eu entendo. Mas consegui segurar esse valor até meia-noite de hoje. Depois volta pra R$ 67.
```

**Botões:** [Quero por R$ 33,50] → link [Me explica] (resposta: `explica_sob`) [Não quero receber] (resposta: `sair`)

**Assunto do e-mail espelho:** Segurei os R$ 33,50 até meia-noite

### `eb_pix_pendente` · utility

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`, {{3}} = `produto`, {{4}} = `pix`

```
Oi, {{1}}. O Pix do seu pedido #{{2}} ({{3}}) foi gerado e ainda não foi pago.

Pagamento pela Cakto. É só copiar o código abaixo e colar no app do seu banco:

{{4}}

Se preferir cartão, toque no botão.
```

**Botões:** [Pagar agora] → link [Já paguei] (resposta: `pago`)

**Assunto do e-mail espelho:** Seu Pix ainda não foi pago

### `eb_link_novo` · marketing

**Variáveis:** {{1}} = `nome`

```
Oi, {{1}}. O Pix do seu pedido venceu, mas o seu ritual continua separado.

Gerei um link novo. Seus dados já vão preenchidos, é só escolher Pix ou cartão.
```

**Botões:** [Abrir meu link] → link [Pode falar] (resposta: `falar`) [Não quero receber] (resposta: `sair`)

**Assunto do e-mail espelho:** Seu Pix venceu: aqui está um link novo

### `eb_reembolso` · utility

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`

```
Oi, {{1}}. Recebemos o pedido de reembolso do pedido #{{2}}. Ele segue normalmente, você não precisa fazer mais nada.

Se o problema foi tempo ou dúvida sobre o ritual, a versão de 1 minuto está no app. Se quiser, me conta o motivo respondendo aqui.
```

**Botões:** [Abrir o app] → link

**Assunto do e-mail espelho:** Recebemos o seu pedido de reembolso

## Respostas automáticas (dentro da janela de 24 h)

Disparadas pelo toque no botão ou na lista. `{link}` = link da oferta (passa por `/r/<id>`), `{preco}`, `{preco_dia}`, `{cena}`, `{desejo}`, `{nome}` vêm do banco.

| Gatilho | Áudio antes (voz da Bia) | Texto |
|---|---|---|
| `confiavel` | `wa_audio_confiavel` | O pagamento é pela Cakto, a plataforma de pagamento. O acesso chega na hora, no seu e-mail.<br><br>E tem garantia de 7 dias: não gostou, pede o dinheiro de volta, sem perguntas.<br><br>Seu link:<br>{link} |
| `entrar` | — | Aqui está. Os seus dados já vão preenchidos, é só escolher Pix ou cartão:<br>{link} |
| `explica_sob` | `wa_audio_sob` | O Sob Medida ajusta o ritual ao seu corpo e te dá 3 escudos extras pra um dia perdido não zerar a sua sequência.<br><br>R$ 33,50 até meia-noite:<br>{link} |
| `falar` | `wa_audio_falar` | {nome}, o que te travou?<br><br>Escolhe aqui embaixo que eu te respondo agora. (+ lista de objeções) |
| `funciona` | `wa_audio_funciona` | Funciona porque não é exercício de academia. É acordar o músculo que dormiu de tanto você ficar sentada: 7 minutos na cama, antes de levantar.<br><br>Por isso funciona mesmo pra quem já agachou muito e só viu a coxa crescer.<br><br>Seu link:<br>{link} |
| `pago` | — | Se você acabou de pagar, o acesso chega no seu e-mail em alguns minutos. Se não chegar, responde aqui com o seu e-mail. |
| `preco` | `wa_audio_preco` | Dá {preco_dia} por dia nos 21 dias. Menos que um café.<br><br>E tem garantia de 7 dias: se não sentir o bumbum acordar, devolvemos 100% do seu dinheiro.<br><br>Seu link, com os seus dados já preenchidos:<br>{link} |
| `sair` | — | Pronto. Não te mando mais mensagens por aqui. |
| `tempo` | `wa_audio_tempo` | São 7 minutos. Na cama, antes de levantar. Sem roupa de academia e sem sair de casa.<br><br>Se dá tempo de escovar os dentes, dá tempo do ritual.<br><br>Seu link:<br>{link} |
| `texto` | — | {nome}, aqui é um canal automático e eu não consigo ler mensagens. Escolhe uma opção aqui embaixo que eu te respondo na hora: (+ lista de objeções) |

A **lista** de objeções (botão "Escolha um item"): Preço · Funciona pra mim? · É confiável? · Sem tempo. O id de cada linha é `gatilho:envio_id`, então a resposta já sabe de qual envio veio.

## Cena da dor por quem respondeu o quiz

Usada em `{{cena}}` / `{{consequencia}}` / `{{desejo}}`. Pergunta e consequência passam melhor na revisão da Meta do que a afirmação seca. "Tábua/reta" só para quem marcou `piada`.

| Dor | Cena (pergunta) | Consequência | Desejo |
|---|---|---|---|
| `academia` | Você ainda treina escondida no canto da academia, de blusa comprida? | Se nada mudar, você continua pagando academia e vendo só a coxa crescer. | treinar sem vergonha de quem está atrás |
| `bonita` | Você ainda desvia o olho quando passa pelo espelho? | Se nada mudar, o espelho continua sendo o lugar que você evita. | se olhar no espelho e gostar do que vê |
| `escada` | Você ainda deixa todo mundo subir a escada na sua frente? | Se nada mudar, você continua escolhendo onde ficar pra ninguém olhar o seu bumbum. | subir a escada na frente sem pensar nisso |
| `foto` | Você ainda apaga toda foto em que aparece de costas? | Se nada mudar, vai ser mais um verão sem nenhuma foto sua de biquíni. | postar a foto de costas sem apagar |
| `luz` | Você ainda pede pra apagar a luz antes de tirar a roupa? | Se nada mudar, a luz continua apagada e você continua se escondendo de quem quer te ver. | deixar a luz acesa e se sentir desejada |
| `piada` | Você ainda ri junto quando alguém faz piada de "tábua" ou "reta"? | Se nada mudar, a piada continua, e você continua rindo junto. | ouvir um elogio no lugar da piada |
| `praia` | Você ainda passa o dia de praia com a canga amarrada, esperando todo mundo entrar no mar pra levantar? | Se nada mudar, o Carnaval vai ser de canga amarrada de novo. | tirar a canga e andar na areia sem pensar em quem está atrás |
| `roupa` | Você ainda puxa a blusa pra baixo toda vez que levanta da cadeira? | Se nada mudar, a legging continua sobrando atrás e a blusa comprida continua sendo o seu uniforme. | vestir jeans e legging que ficam cheios atrás |

## Roteiros de áudio

**Regras:** frases curtas, fala natural, sem conector de texto ("portanto", "além disso"). A Bia **nunca** diz que fez o ritual (`docs/vsl/briefing.md`). Até 25 s cada. Teto de gasto de geração de voz: US$ 5 (mostrar o custo antes de gerar).

### Voz da Bia (quem não comprou)
1. **`wa_audio_falar`** (toque em "Pode falar"): "Oi, aqui é a Bia, do Efeito Biquíni. Eu vi que você fez o teste e deixou o seu ritual separado. Eu só queria entender o que te travou. Escolhe aqui embaixo que eu te respondo agora."
2. **`wa_audio_preco`**: "É a dúvida mais comum, e eu entendo. Divide o valor por 21 dias e dá menos que um café por dia. E se você não sentir o bumbum acordar, devolvemos tudo em 7 dias. Seu link já está aqui embaixo."
3. **`wa_audio_funciona`**: "Funciona porque não é exercício de academia. O seu bumbum dormiu de tanto você ficar sentada. O ritual acorda esse músculo, na cama, antes de levantar. Por isso funciona até pra quem já agachou muito e só viu a coxa crescer."
4. **`wa_audio_confiavel`**: "O pagamento é pela Cakto, que é uma plataforma de pagamento grande. O acesso chega na hora no seu e-mail. E você tem 7 dias de garantia. Não gostou, pede o dinheiro de volta, sem pergunta nenhuma."
5. **`wa_audio_tempo`**: "São sete minutos. Na cama, antes de levantar. Sem roupa de academia, sem sair de casa. Se dá tempo de escovar os dentes, dá tempo do ritual."
6. **`wa_audio_pagamento`** (Pix/cartão): "Se o Pix ou o cartão deu problema, não se preocupa, acontece muito. O link que eu mandei já leva seus dados preenchidos. Pix leva um minuto."

### Voz do ritual (compradoras, `nova`; `scripts/ritual-audio.py`)
7. **`wa_audio_sob`** (downsell): "Eu sei que você disse não pro Sob Medida hoje. Eu consegui segurar o valor de trinta e cinco reais e cinquenta centavos até a meia-noite. Se fizer sentido pra você, o link está aqui embaixo."

## E-mail espelho

Cada passo sai também por e-mail (AWS SES), com o mesmo texto do template, o botão em forma de link, o rodapé "Bia · Efeito Biquíni" e o link de descadastro:

```
Não quer mais receber e-mails? https://escoladobumbum.com.br/r/sair-<envio>-<assinatura>
```
O link abre uma página com um botão (`/saiu/`); o descadastro só acontece no clique, para robô de e-mail não descadastrar ninguém. Descadastrar o e-mail **não** desliga o WhatsApp, e vice-versa.

## Criar os templates na Meta

Pela ferramenta do WhatsApp (`whatsapp_biz_create_template`) ou pelo WhatsApp Manager, um por vez, com os textos acima. O botão de link usa `https://escoladobumbum.com.br/r/{{N}}` (N = número da próxima variável do corpo) com exemplo `a1b2c3d4e5`. Botões de resposta rápida levam o `payload` `gatilho:envio_id` **no envio** (não na criação do template).
Teste feito em 15/12 com `eb_teste_canal` (vídeo + 2 respostas + 1 link): ver `PENDENCIAS.md`.
