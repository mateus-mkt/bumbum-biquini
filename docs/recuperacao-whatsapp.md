# Recuperação por WhatsApp e e-mail

Régua **automática**, sem atendimento humano para quem não comprou.
**Este arquivo é gerado** (`scripts/gerar-doc-recuperacao.py`) a partir das sementes de `db/migrations/003_recuperacao.sql`
(`eb.wa_textos`, `eb.wa_passos`, `eb.wa_respostas`, `eb.dor_textos`). Mudou a copy: mude a semente, rode o gerador e recrie o template na Meta
(texto aprovado não pode mudar sem nova revisão).

## Como funciona

- **Número:** +55 31 93621-0426 (BM Automato; `eb.config.wa_phone_id`/`wa_waba_id`) · nome exibido "Efeito Biquíni" · quem fala é a **Bia, do Efeito Biquíni**. O número antigo (+55 31 95348-4636) saiu da recuperação em 16/12 e voltou a falar direto com a caixa 1 do Chatwoot.
- **Quem decide é o banco.** O n8n chama `eb.regua_tick()` a cada 5 min e entrega o que ele devolve (workflow `Escola · Régua WhatsApp`). Funções em SQL, testadas em `db/tests/test_regua.sql`.
- **Envio: Graph API direta** (decisão do dono, 15/12: opção "Graph + espelho"; a Graph devolve o id do botão tocado e o status por mensagem).
- **Modos** (`eb.config.wa_modo`): `desligado` · `dry_run` (calcula e grava, não envia: padrão) · `teste` (envia só para `telefones_teste`) · `producao`.
- **Chatwoot** (`crm.automato.pro`, caixa **2** = número novo; `eb.config.chatwoot_inbox`): **toda pessoa que escreve texto livre cai na caixa e espera atendimento**, comprou ou não (decisão do dono, 16/12). Também vão para lá compradoras, números desconhecidos, telefones de teste e números que um atendente chamou à mão. O robô só cuida dos disparos e das respostas aos botões.
  O workflow `Escola · WhatsApp entrada` repassa o webhook da Meta ao Chatwoot, com os mesmos bytes e a mesma assinatura, quando `eb.wa_entrada`/`eb.wa_status` devolvem `repassar`.
  Tudo o que a régua e o robô enviam é espelhado lá para todos (`eb.config.chatwoot_espelho = todos`; `source_id` = id da Meta: o Chatwoot **não** reenvia), para o atendente ver o que a pessoa recebeu. Cada disparo cria (ou reusa) a conversa da pessoa na caixa 2.
  Mensagem enviada à mão pelo Chatwoot chega normalmente (o Chatwoot usa a própria credencial); o status volta ao Chatwoot pelo repasse e a resposta da pessoa também, por 7 dias (`eb.wa_humano`).
- **Janela de 24 h:** o toque no botão abre a janela; dentro dela as respostas saem como mensagem livre (grátis). Fora, só template.
- **Horário:** passos **agendados** (dia + hora, ex.: D1 19h) só saem das 8h às 22h (São Paulo; `eb.config.wa_janela`). Só a **1ª reação a uma ação recente** (Pix gerado, cartão recusado, abandono, lead sem checkout, acesso liberado, reembolso) e o **downsell** (o preço vence no dia) saem a qualquer horário (`wa_passos.ignora_janela`). A 2ª quebra e os demais esperam as 8h. **Tetos:** régua A (não comprou) até 3 templates de marketing em 72 h; régua B (comprou) até 4 em 21 dias.
- **Sai da régua:** comprou, "Não quero receber", número sem WhatsApp, reembolso.
- **Texto livre:** resposta automática com a lista de dúvidas. Não há pessoa lendo (decisão do dono).
- **Custo (config `wa_custo_marketing` / `wa_custo_utilidade`, usado só para estimar no /dash):** R$ 0,32 e R$ 0,035 por mensagem. Valor de referência: conferir a tabela oficial da Meta antes de confiar. Limite atual do número: TIER_250.

### Teste A × B dos ganchos (decisão do dono)
- A **primeira linha** de cada template de marketing, em CAIXA ALTA, tem duas versões. **A** = template principal; **B** = `<chave>b`. Resto do texto, botões e mídia iguais.
- Sorteio **50/50 por pessoa**, fixo (`eb.wa_bucket`, gravado em `eb.contacts.wa_variante`): a pessoa recebe a mesma versão em todos os passos. **Sem grupo de controle.** Utilidade (Pix, cartão, acesso, D21, reembolso) fica fora.
- **Rastreio:** `wa_envios.variante`/`grupo`; todo evento (`wa_scheduled`, `wa_sent`, `wa_delivered`, `wa_read`, `wa_reply`, `wa_link_click`) leva `variante` e `grupo`; o PostHog recebe `$set wa_variante`; o link leva `src=wa_<régua>_<passo>.A|.B` (Utmify → UTMs → agrupar por **src**).
- **Onde ver:** `/dash` → Recuperação por WhatsApp → "Teste A × B dos ganchos" (view `eb.v_wa_ab`). Decide a **receita por pessoa**; lido, toque e clique são guardas. Abaixo de 100 pessoas por lado o painel avisa "poucas pessoas".

### Utilidade em escada (17/12, decisão do dono)
- Utilidade custa menos que marketing. Meta: utilidade = **não promocional** e **específica do pedido/conta**. Utilidade julgada marketing é **aprovada como MARKETING** (sem rejeição). Uso indevido repetido gera aviso, depois limite e bloqueio de utilidade (risco aceito pelo dono).
- Cada passo de venda ganhou uma versão `eb_u_*` (degrau 1: sem gancho em caixa alta, sem "último"/"o link para de funcionar", sem foto de aluna; com o dado do pedido; **preço e oferta ficam**; "bumbum" vira 🍑). Os templates de marketing atuais ficam como **reserva**.
- `eb.wa_textos.liberado = false` até a Meta aprovar **como UTILITY**. Depois: `update eb.wa_textos set liberado = true where chave in (…)` e `select eb.wa_ligar_utilidade();` (troca o template dos passos e liga o D1 da Dupla / WhatsApp do D5). Passo apontado para um `eb_u_*` não liberado usa a reserva (`email_de`).
- Voltou MARKETING: fica desligado e desce um degrau com nome novo (`eb_u_x2`: sai preço/desconto/prazo; a oferta vai depois do toque ou no app). Degrau 3: só status do pedido + ação + botão neutro.
- **Essenciais** (`essencial`): Pix pendente, lembrete do Pix, cartão recusado (2), acesso, reembolso. Saem mesmo depois de "Não quero receber" e não contam no teto. Todo o resto, inclusive utilidade de venda, respeita "Não quero receber", teto e espaçamento (`eb.wa_conta_teto`; o D21 fica fora do teto).
- E-mail do passo: o mesmo do template de reserva (`email_de`, variáveis remapeadas por nome). Utilidade não tem teste A/B.

### Recuperação v2 (19/12, decisão do dono)
- Copy mais apelativa (dor, vergonha, lado sentimental) para a régua de quem **não comprou**: `eb_v2_<atual>` e `eb_v2_<atual>b` (16 templates de marketing, mesmas variáveis, botões e mídia). Urgência mantida.
- Cada um tem `substitui = <template atual>`. A régua escolhe o template de sempre (1º contato, presente, gancho A/B) e, no fim, troca pelo v2 se ele estiver `liberado`. O grupo do A/B passa a ser o A do v2.
- Nascem `liberado = false`. Quando estiverem APPROVED na Meta: `update eb.wa_textos set liberado = true where substitui is not null and chave in (…)`. Voltar: `liberado = false`. Reaplicar a migração não mexe em `liberado`.
- E-mail: continua o do template atual (`email_de`). Utilidade/essenciais e a régua de compradoras não mudam.
- Parada: nota do número amarela → `liberado = false` nos v2.

### Links
Todo botão de link passa por `escoladobumbum.com.br/r/<id>` (conta o clique; prévia do WhatsApp e robôs não contam) e leva ao checkout da Cakto **com nome, e-mail e telefone preenchidos**. Mantém as UTMs do anúncio e marca `src` + `sck=<visitor_id>`.
O link **não bloqueia** quem clica depois do prazo: abre a mesma oferta. O prazo citado na copy é **narrativo** (decisão do dono, 15/12; risco de CDC/Meta aceito).

### Áudio e vídeo
- Áudio: `ogg/opus` mono, enviado com `"voice": true` (nota de voz com a foto do perfil). mp3 aparece como arquivo de música. **Template não carrega áudio** (cabeçalho só aceita texto, imagem, vídeo e documento): o áudio só vai dentro da conversa aberta (24 h), depois que a pessoa toca num botão.
- **Voz = a da Bia do gerador de vídeo IA** (a mesma da VSL). O áudio é extraído de clipes de 8 s (Veo 3.1 Lite via OpenRouter, ~US$ 0,40 por clipe), juntados com ffmpeg e convertidos para opus. Arquivos em `site/assets/audio/wa/`; fontes em `docs/vsl/wa-amostras/`. URLs em `eb.config` `wa_audio_*` (só valem depois do deploy do site). Os áudios do TTS antigo (`gpt-audio`) saíram; sobram `pagamento` e `sob` (TTS, sem uso novo) até serem regravados.
- **Regras de copy dos áudios** (aprovadas pelo dono, 16/12): **sem número de preço em reais** (a oferta da conversa pode ser R$ 37 ou R$ 18,50 e o áudio é estático; o preço vai no texto que acompanha), **sem prazo** (áudio não tem data), **sem promessa de resultado** e sem a Bia dizendo que fez o ritual; garantia só como política de 7 dias; 1 objeção por áudio, abre com "Hmm, entendi".
- **Pausa de 30 s** (`eb.config.wa_espera_resposta`; 0 desliga) antes do áudio de resposta às objeções e ao `clique`, para a conversa parecer humana (áudio 1 pergunta: "Pode falar" → ela escolhe → ~30 s depois chega o "Hmm, entendi…"). `sair`, `pago`, "Me explica", `cartao` e `pix2` saem na hora. Quem espera é o node **Wait** do workflow `Escola · WhatsApp entrada` (campo `espera_seg` em cada ação).
- Vídeo do `eb_prova` (D1 do abandono): clipe novo da Bia, 16 s, conteúdo que a VSL não tem (aprovado 16/12; `site/assets/video/wa/prova.mp4`, `eb.config.wa_video_prova`).

### Rastreio das objeções e taxa de resposta por template
- **Objeção tocada:** cada toque numa objeção (`preco`, `funciona`, `confiavel`, `tempo`; `clique` = "multipla"; `cartao`/`pix2` = "pagamento") grava `eb.contacts.wa_objecao` (a última) e `wa_objecoes` (todas, em ordem, sem repetir), o envio da conversa (`wa_envios.objecao`, `origem_regua` = régua do botão tocado) e o evento `wa_reply` (`objecao`, `origem_regua`, `$set wa_objecao` no PostHog, para cohort). Compradora e número atendido à mão não entram.
- **"Não escolheu":** tocou em "Pode falar" e não escolheu nenhuma objeção em 24 h.
- **Onde ver:** `/dash` → Recuperação → "Objeções: o que trava" (view `eb.v_wa_objecoes`: pessoas, toques, % que clicou no link, vendas e receita por objeção × régua de origem × gancho A/B) e "Taxa de resposta por template" (entregues, lidas, **respostas** = tocou num botão ou escreveu depois do envio, cliques, vendas, custo, e o que tocaram: botão por botão). Taxas sobre as **entregues**; só conta o que foi como template da Meta. Abaixo de 100 entregues/pessoas o painel avisa "poucas pessoas".
- **Atribuição da resposta:** o toque em botão leva o id do envio (`gatilho:envio_id`); texto digitado vai ao último envio daquele número.

### Passos novos (Fase 2) e como ligar
Os dois passos novos foram **ligados** em 16/12 (`wa_passos.ativo = true`, modo teste; só enviam de verdade depois que o template for APPROVED). As duas trocas de template também foram feitas em 16/12, porque na conta do número novo os 33 templates estão em análise juntos (a migração 003 aplica; ajuste manual não é desfeito):
- `pix`/`p1b_lembrete` (~20 min): `eb_pix_lembrete` (utilidade) com o código do Pix e o botão "Me ajuda" → áudio `pix2` + código. Sem Pix válido (venceu), a resposta manda link novo, sem o áudio "Pix gerado".
- `clique`/`c1_clique` (20 min depois do 1º clique no link de checkout da régua, **1x a cada 48 h**): `eb_clique` (marketing, A/B no gancho) com "Me ajuda" → áudio `clique` + link preenchido. Não rouba a régua do Pix/abandono (passo extra). Pula se comprou, se gerou Pix/cartão recusado depois do clique ou se já recebeu há menos de 48 h.
- `pix`/`p3_link_novo` (D+1): `eb_link_novo_foto` (+ B `eb_link_novo_fotob`): mesmo texto/botões do `eb_link_novo`, com a **foto de aluna (JPG, nº 1 da LP) no cabeçalho** (`eb.config.wa_img_prova`).
- `cartao`: `eb_cartao_recusado2` ("Me ajuda" → áudio `cartao`: "o banco barra compra online sozinho; tenta pelo Pix" + link do Pix).

## Réguas e passos


### Checkout abandonado (`abandono`)

| Passo | Quando | Template (A) | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `p1_quebra` | +15 min | `eb_quebra_1` | marketing | pula | não | — |
| `p2_prova` | D1 10:00 | `eb_prova` | marketing | mensagem livre | sim | cheio |
| `p3_final` | D2 19:00 | `eb_metade` | marketing | mensagem livre | não | final · prazo 24h |

### Cartão recusado (`cartao`)

| Passo | Quando | Template (A) | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `p1_recusado` | +5 min | `eb_cartao_recusado2` | utility | mensagem livre | não | cheio |
| `p2_quebra` | +2 h | `eb_quebra_2` | marketing | pula | sim | — |
| `p3_final` | D2 19:00 | `eb_metade` | marketing | mensagem livre | não | final · prazo 24h |

### Clicou no link de checkout e não comprou (passo extra) (`clique`)

| Passo | Quando | Template (A) | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `c1_clique` | +20 min | `eb_clique` | marketing | mensagem livre | não | cheio |

### Comprou o front (`compra`)

| Passo | Quando | Template (A) | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `b1_acesso` | +0 min | `eb_acesso` | utility | mensagem livre | não | app |
| `b2_plano` | +30 min | `eb_falta_plano` | marketing | mensagem livre | não | upsell_chat |
| `b1b_bumps` | D1 19:00 | `eb_bumps` | marketing | mensagem livre | não | dupla · prazo 48h |
| `b4_d4` | D3 19:00 | `eb_d4` | marketing | mensagem livre | não | sob_medida |
| `b4b_erros` | D5 10:00 | `eb_d5_erros` | marketing | mensagem livre | não | — |
| `b5_barriga` | D7 19:00 | `eb_barriga` | marketing | mensagem livre | não | barriga · prazo 48h |
| `b6_kit` | D10 19:00 | `eb_kit5` | marketing | mensagem livre | não | kit |
| `b7_d21` | D21 10:00 | `eb_d21` | utility | mensagem livre | não | app |

### Recusou o Sob Medida no chat (`downsell`)

| Passo | Quando | Template (A) | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `b3_downsell` | +90 min | `eb_downsell` | marketing | mensagem livre | não | downsell · prazo meianoite |

### Lead do quiz sem checkout (braço A da captura) (`lead`)

| Passo | Quando | Template (A) | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `p1_quebra` | +20 min | `eb_quebra_1` | marketing | pula | não | — |
| `p2_final` | D2 19:00 | `eb_metade` | marketing | mensagem livre | não | final · prazo 24h |

### Pix gerado e não pago (`pix`)

| Passo | Quando | Template (A) | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `p1_pix` | +3 min | `eb_pix_pendente` | utility | mensagem livre | não | cheio |
| `p1b_lembrete` | +20 min | `eb_pix_lembrete` | utility | mensagem livre | não | cheio |
| `p2_quebra` | +40 min | `eb_quebra_2` | marketing | pula | sim | — |
| `p3_link_novo` | D1 19:00 | `eb_link_novo_foto` | marketing | mensagem livre | não | cheio |
| `p4_final` | D2 19:00 | `eb_metade` | marketing | mensagem livre | sim | final · prazo 24h |

### Pediu reembolso (`reembolso`)

| Passo | Quando | Template (A) | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |
|---|---|---|---|---|---|---|
| `r1_ajuda` | +10 min | `eb_reembolso` | utility | mensagem livre | não | app |

Regras que o código aplica em cima da tabela: o 1º contato de cada pessoa usa `eb_quebra_1` ("turma de hoje" só aí); depois, `eb_quebra_2`. A oferta `final` vira METADE, ou METADE + Shot de presente para quem já viu o popup de 50%.

## Templates da Meta

> **Front a R$ 37 (19/12).** O preço do front não fica mais escrito no código: `eb.config` (`front_oferta`, `front_preco`, `front_metade`) alimenta o link, o `{preco}` da conversa, as variáveis `preco_cheio`/`preco_metade` e os marcadores `{preco_cheio}`/`{preco_metade}` do e-mail. Os templates de "metade" abaixo (`eb_metade*`, `eb_u_metade*`, `eb_v2_metade*`) têm **"R$ 47 por R$ 23,50" escrito** e não são mais usados. Os substitutos são os `eb_v3_metade*` (copy do v2, preço em variável), em análise na Meta. Até serem aprovados, o passo final segue no WhatsApp com os `eb_metade*` (texto antigo; o link cobra R$ 18,50) e o e-mail já sai com R$ 37 → R$ 18,50. Ver PENDENCIAS #83.
>
> **Bumps e app mais baratos (19/12).** Lisinho R$ 37, Cadeira R$ 27, Shot e Véspera R$ 19,90, Dupla R$ 27 (de R$ 64), kit R$ 97 (separados R$ 217,90 com 5 programas, R$ 237,80 com 6). Os preços ficam em `eb.config` (`preco_*`), e o e-mail usa marcadores (`{preco_dupla}`, `{dupla_de}`, `{kit5_de}`, `{preco_lisinho}`…). Os templates abaixo com preço de produto escrito (`eb_bumps*` "R$ 84 / R$ 37", `eb_kit5*` "R$ 245", `eb_metade_lisinho*` "R$ 47", `eb_kit6*` "R$ 272", `eb_u_bumps`, `eb_u_kit`) seguem em uso até os substitutos com variável serem aprovados: `eb_v3_bumps(b)`, `eb_v3_kit5(b)`, `eb_v4_metade_lisinho(b)`, `eb_v4_metade_shot(b)`. Ver PENDENCIAS #84.

Na conta do número novo (93621-0426, conta de mensagens `1814913213566340`) os 33 foram recriados idênticos em 16/12. Na conta antiga, os 27 primeiros foram criados em 15/12, os 4 da Fase 2 (`eb_pix_lembrete`, `eb_cartao_recusado2`, `eb_clique`, `eb_cliqueb`) e os 2 com foto no cabeçalho (`eb_link_novo_foto`, `eb_link_novo_fotob`) em 16/12 (idioma `pt_BR`), todos **em revisão** (conferir com `whatsapp_biz_list_templates`). Variáveis `{{1}}`, `{{2}}`… na ordem; botão de link `https://escoladobumbum.com.br/r/{{N}}`. Nome na Meta = chave.


### `eb_acesso` · utility · essencial

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`

```
Oi, {{1}}. Seu acesso ao Efeito Biquíni está liberado (pedido #{{2}}).

Toque no botão pra abrir o app. Salve este número: é por aqui que você fala com a gente.
```

**Botões:** [Abrir o app] (link)

**E-mail** (assunto: Seu acesso ao Efeito Biquíni está liberado) · botão **Abrir o app**

- Título: **Seu acesso está liberado, {{1}}.**

```
Seu acesso ao Efeito Biquíni está liberado (pedido #{{2}}).
```

### `eb_barriga` · marketing

**Variáveis:** {{1}} = `nome`, {{2}} = `prazo`

**Versão A**

```
O BUMBUM ACORDOU. AGORA É A BARRIGA, {{1}}.

O Barriga de Biquíni é do mesmo jeito do ritual: poucos minutos, em casa, sem academia. R$ 47.

Entrando até {{2}}, o Shot Ativa Bumbum vai de presente.
```

**Versão B** (`eb_barrigab`)

```
O PRÓXIMO PASSO É A BARRIGA, {{1}}.

O Barriga de Biquíni é do mesmo jeito do ritual: poucos minutos, em casa, sem academia. R$ 47.

Entrando até {{2}}, o Shot Ativa Bumbum vai de presente.
```

**Botões:** [Quero a barriga] (link) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Agora o olho vai pra barriga) · botão **Quero a barriga**

- Versão A: **O bumbum acordou. Agora é a barriga, {{1}}.**

- Versão B: **O próximo passo é a barriga, {{1}}.**

```
O Barriga de Biquíni é do mesmo jeito do ritual: poucos minutos, em casa, sem academia. No app ele custa R$ 67; por esta mensagem, R$ 47.

Entrando até {{2}}, o Shot Ativa Bumbum vai de presente.
```

### `eb_bumps` · marketing

**Variáveis:** {{1}} = `nome`, {{2}} = `prazo`

**Versão A**

```
VOCÊ DEIXOU 2 COISAS NO CHECKOUT, {{1}}.

O bumbum vai acordar. Mas ele precisa ficar ligado o dia todo (Bumbum na Cadeira) e chegar lisinho no biquíni (Bumbum Lisinho).

No app os dois custam R$ 84. Até {{2}}, os dois por R$ 37.
```

**Versão B** (`eb_bumpsb`)

```
SEU BUMBUM AINDA DORME 8 HORAS POR DIA, {{1}}.

O ritual acorda ele de manhã. Mas ele precisa ficar ligado o dia todo (Bumbum na Cadeira) e chegar lisinho no biquíni (Bumbum Lisinho).

No app os dois custam R$ 84. Até {{2}}, os dois por R$ 37.
```

**Botões:** [Quero os dois] (link) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Você deixou 2 coisas no checkout) · botão **Quero os dois por R$ 37**

- Versão A: **Você deixou 2 coisas no checkout, {{1}}.**

- Versão B: **Seu bumbum ainda dorme 8 horas por dia, {{1}}.**

```
O ritual vai acordar o seu bumbum. Mas ele precisa de mais duas coisas pra aparecer no biquíni:

Ficar ligado o dia todo. Cada hora sentada, ele volta a dormir e a coxa assume. O Bumbum na Cadeira são 5 pausas de 1 minuto que você faz sentada, sem ninguém perceber.

Chegar lisinho na praia. Bolinha, manchinha e pele de lixa fazem você puxar a canga mesmo com o bumbum bonito. O Bumbum Lisinho é a rotina de 5 minutos no banho pra pele dele ficar lisinha e macia.

No app, os dois custam R$ 84. Até {{2}}, você leva os dois por R$ 37, liberados no mesmo app, na hora.
```

### `eb_cartao_recusado` · utility · essencial

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`, {{3}} = `produto`

```
Oi, {{1}}. O banco recusou o pagamento do seu pedido #{{2}} ({{3}}).

Isso acontece muito em compra online e não tem nada a ver com você. Pagamento pela Cakto.

Dá pra concluir pelo Pix em 1 minuto, no botão abaixo. Seus dados já vão preenchidos.
```

**Botões:** [Pagar no Pix] (link)

**E-mail** (assunto: O banco recusou o seu pagamento) · botão **Pagar no Pix**

- Título: **O banco recusou o pagamento, {{1}}.**

```
Pedido #{{2}} ({{3}}).

Isso acontece muito em compra online e não tem nada a ver com você. O pagamento é feito pela Cakto.

Dá pra concluir pelo Pix em 1 minuto. Seus dados já vão preenchidos.
```

### `eb_cartao_recusado2` · utility · essencial

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`, {{3}} = `produto`

```
Oi, {{1}}. O banco recusou o pagamento do seu pedido #{{2}} ({{3}}).

Isso acontece muito em compra online e não tem nada a ver com você. Pagamento pela Cakto.

Dá pra concluir pelo Pix em 1 minuto, no botão abaixo. Seus dados já vão preenchidos. Se travou, toca em Me ajuda.
```

**Botões:** [Pagar no Pix] (link) [Me ajuda] (resposta: `cartao`)

**E-mail** (assunto: O banco recusou o seu pagamento) · botão **Pagar no Pix** · link de ajuda: "Travou em alguma coisa? Fale com a Bia no WhatsApp"

- Título: **O banco recusou o pagamento, {{1}}.**

```
Pedido #{{2}} ({{3}}).

Isso acontece muito em compra online e não tem nada a ver com você. O pagamento é feito pela Cakto.

Dá pra concluir pelo Pix em 1 minuto. Seus dados já vão preenchidos.
```

### `eb_clique` · marketing

**Variáveis:** {{1}} = `nome`

**Versão A**

```
VOCÊ CHEGOU ATÉ O PAGAMENTO E PAROU, {{1}}.

Aqui é a Bia, do Efeito Biquíni. Normalmente é um de três: o valor, a dúvida se funciona ou o tempo.

São menos de R$ 3 por dia, 7 dias de garantia e 7 minutos na cama. Seu link já vai preenchido.

Toca em Me ajuda que eu te falo direto.
```

**Versão B** (`eb_cliqueb`)

```
FALTOU SÓ UM PASSO, {{1}}.

Aqui é a Bia, do Efeito Biquíni. Você chegou até o pagamento e parou. Normalmente é um de três: o valor, a dúvida se funciona ou o tempo.

São menos de R$ 3 por dia, 7 dias de garantia e 7 minutos na cama. Seu link já vai preenchido.

Toca em Me ajuda que eu te falo direto.
```

**Botões:** [Voltar ao pagamento] (link) [Me ajuda] (resposta: `clique`) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Você parou no pagamento) · botão **Voltar ao pagamento** · link de ajuda: "Quer conversar antes? Fale com a Bia no WhatsApp"

- Versão A: **Você chegou até o pagamento e parou, {{1}}.**

- Versão B: **Faltou só um passo, {{1}}.**

```
Aqui é a Bia, do Efeito Biquíni. Normalmente é um de três: o valor, a dúvida se funciona ou o tempo.

São menos de R$ 3 por dia, 7 dias de garantia e 7 minutos na cama. Seu link já vai preenchido.
```

### `eb_d21` · utility

**Variáveis:** {{1}} = `nome`

```
Oi, {{1}}. Hoje é o dia 21 do seu ritual.

Tira a foto de lado, no mesmo lugar e com a mesma roupa do dia 1, e compara no app. Depois me conta como ficou.
```

**Botões:** [Abrir o app] (link)

**E-mail** (assunto: Dia 21: hora da foto de comparação) · botão **Abrir o app** · link de ajuda: "Quer me contar como ficou? Fale com a Bia no WhatsApp"

- Título: **Dia 21: hora da foto de comparação, {{1}}.**

```
Hoje é o dia 21 do seu ritual.

Tire a foto de lado, no mesmo lugar e com a mesma roupa do dia 1, e compare no app. Depois me conta como ficou.
```

### `eb_d4` · marketing

**Variáveis:** {{1}} = `nome`

**Versão A**

```
DIA 4: É AQUI QUE MUITA GENTE LARGA, {{1}}.

Não é preguiça. Nos primeiros dias o corpo ainda não mostrou nada, e a cabeça desiste antes.

O Bumbum Sob Medida foi feito pra isso: plano ajustado ao seu corpo e 3 escudos extras pra um dia perdido não zerar a sua sequência. R$ 67.
```

**Versão B** (`eb_d4b`)

```
NÃO DESISTE NO DIA 4, {{1}}.

Não é preguiça. Nos primeiros dias o corpo ainda não mostrou nada, e a cabeça desiste antes.

O Bumbum Sob Medida foi feito pra isso: plano ajustado ao seu corpo e 3 escudos extras pra um dia perdido não zerar a sua sequência. R$ 67.
```

**Botões:** [Quero o Sob Medida] (link) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Hoje é o dia em que a maioria larga) · botão **Quero o Sob Medida**

- Versão A: **Dia 4: é aqui que muita gente larga, {{1}}.**

- Versão B: **Não desiste no dia 4, {{1}}.**

```
Não é preguiça. Nos primeiros dias o corpo ainda não mostrou nada, e a cabeça desiste antes.

O Bumbum Sob Medida foi feito pra isso: plano ajustado ao seu corpo e 3 escudos extras pra um dia perdido não zerar a sua sequência. R$ 67.
```

### `eb_d5_erros` · marketing

**Variáveis:** {{1}} = `nome`

**Versão A**

```
DIA 5: ANTES DE ACHAR QUE NÃO ESTÁ FUNCIONANDO, LEIA ISTO, {{1}}.

Quase nunca o problema é o ritual. É um destes 5 erros:

1. Esperar ver no espelho na 1ª semana. Ela é pra acordar o bumbum; o espelho vem com as semanas.
2. Fazer rápido. Devagar, apertando o bumbum 2 segundos lá em cima. Dor de verdade não é sinal de resultado: pare e me chame.
3. Pular o dia da preguiça. São 7 minutos, na cama.
4. Dormir pouco.
5. Quase nada de proteína no prato.

Qual desses é o seu? Me conta aqui que eu te ajudo a ajustar.
```

**Versão B** (`eb_d5_errosb`)

```
5 ERROS QUE APAGAM O SEU RESULTADO, {{1}}.

Quase nunca o problema é o ritual. É um destes 5 erros:

1. Esperar ver no espelho na 1ª semana. Ela é pra acordar o bumbum; o espelho vem com as semanas.
2. Fazer rápido. Devagar, apertando o bumbum 2 segundos lá em cima. Dor de verdade não é sinal de resultado: pare e me chame.
3. Pular o dia da preguiça. São 7 minutos, na cama.
4. Dormir pouco.
5. Quase nada de proteína no prato.

Qual desses é o seu? Me conta aqui que eu te ajudo a ajustar.
```

**Botões:** [Abrir o ritual de hoje] (link) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: 5 erros que apagam o resultado do ritual) · botão **Abrir o ritual de hoje** · link de ajuda: "Falar com a Bia no WhatsApp" · sem link no WhatsApp, o e-mail leva a oferta `app`

- Versão A: **{{1}}, antes de achar que não está funcionando, leia isto**

- Versão B: **5 erros que apagam o seu resultado, {{1}}**

```
Hoje é o seu 5º dia de ritual. É justo aqui que muita mulher desiste, e quase nunca o problema é o ritual: é um destes 5 erros. Todos têm conserto, e nenhum custa nada.

1. Esperar ver no espelho na 1ª semana. A 1ª semana é para acordar o bumbum: você começa a sentir ele trabalhando. O espelho vem com as semanas. Tire uma foto hoje e outra no dia 21, e compare as duas.

2. Fazer rápido. Rápido, o movimento vira exercício de coxa. Faça devagar, aperte o bumbum 2 segundos lá em cima e desça contando. Sentir o bumbum cansado é normal. Dor de verdade (fisgada, joelho, lombar) não é sinal de resultado: pare e me chame.

3. Pular o dia da preguiça. São 7 minutos e dá pra fazer na cama. Metade feita vale mais que dia pulado. Marque no app: ver a sequência ajuda a não largar.

4. Dormir pouco. O músculo se recupera enquanto você dorme. Noite curta, ritual rende menos.

5. Comer quase nada de proteína. Não é dieta e não tem meta de grama: só coloque uma proteína em cada refeição (ovo, frango, carne, peixe, feijão ou iogurte).

Qual desses é o seu? Me conta no WhatsApp que eu te ajudo a ajustar. E se ainda não fez o ritual de hoje, ele está aqui:
```

### `eb_downsell` · marketing

**Variáveis:** {{1}} = `nome`

**Versão A**

```
R$ 33,50 SÓ ATÉ MEIA-NOITE, {{1}}.

Sobre o Bumbum Sob Medida que você viu hoje no chat. Você disse não pros R$ 33,50 e eu entendo. Mas consegui segurar esse valor até meia-noite de hoje. Depois volta pra R$ 67.
```

**Versão B** (`eb_downsellb`)

```
VOCÊ DISSE NÃO. EU SEGUREI O PREÇO, {{1}}.

Sobre o Bumbum Sob Medida que você viu hoje no chat. Você disse não pros R$ 33,50 e eu entendo. Mas consegui segurar esse valor até meia-noite de hoje. Depois volta pra R$ 67.
```

**Botões:** [Quero por R$ 33,50] (link) [Me explica] (resposta: `explica_sob`) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Segurei os R$ 33,50 até meia-noite) · botão **Quero por R$ 33,50** · link de ajuda: "Ficou com alguma dúvida? Fale com a Bia no WhatsApp"

- Versão A: **R$ 33,50 só até meia-noite, {{1}}.**

- Versão B: **Você disse não. Eu segurei o preço, {{1}}.**

```
Sobre o Bumbum Sob Medida que você viu hoje no chat do site. Você disse não pros R$ 33,50 e eu entendo. Mas consegui segurar esse valor até meia-noite de hoje. Depois volta pra R$ 67.
```

### `eb_falta_plano` · marketing

**Variáveis:** {{1}} = `nome`

**Versão A**

```
SEU ACESSO ESTÁ LIBERADO, {{1}}. FALTA UMA ESCOLHA ANTES DO DIA 1.

Responder umas perguntinhas e montar o seu plano leva 1 minuto.
```

**Versão B** (`eb_falta_planob`)

```
O SEU RITUAL AINDA NÃO TEM O SEU PLANO, {{1}}.

Seu acesso está liberado. Responder umas perguntinhas e montar o seu plano leva 1 minuto.
```

**Botões:** [Montar meu plano] (link) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Falta montar o seu plano) · botão **Montar meu plano**

- Versão A: **Falta uma escolha antes do dia 1, {{1}}.**

- Versão B: **O seu ritual ainda não tem o seu plano, {{1}}.**

```
Seu acesso está liberado. Responder umas perguntinhas e montar o seu plano leva 1 minuto.
```

### `eb_kit` · marketing

**Variáveis:** {{1}} = `nome`

**Versão A**

```
DIA 10: R$ 31,90 DE ECONOMIA NO KIT, {{1}}.

Montei um kit: Bumbum Sob Medida + Barriga de Biquíni + Shot Ativa Bumbum. Separados dão R$ 128,90. No kit, R$ 97.
```

**Versão B** (`eb_kitb`)

```
O RESTO DO CORPO ENTRA JUNTO, {{1}}.

Montei um kit: Bumbum Sob Medida + Barriga de Biquíni + Shot Ativa Bumbum. Separados dão R$ 128,90. No kit, R$ 97.
```

**Botões:** [Quero o kit] (link) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Dia 10: o kit completo) · botão **Quero o kit**

- Versão A: **Dia 10: R$ 31,90 de economia no kit, {{1}}.**

- Versão B: **O resto do corpo entra junto, {{1}}.**

```
Montei um kit: Bumbum Sob Medida + Barriga de Biquíni + Shot Ativa Bumbum. Separados dão R$ 128,90. No kit, R$ 97.
```

### `eb_kit5` · marketing

**Variáveis:** {{1}} = `nome`

**Versão A**

```
5 PROGRAMAS. R$ 245 SEPARADOS. R$ 97 NO KIT, {{1}}.

Sob Medida + Barriga de Biquíni + Shot Ativa Bumbum + Bumbum na Cadeira + Bumbum Lisinho, tudo liberado no mesmo app, na hora.
```

**Versão B** (`eb_kit5b`)

```
O CORPO TODO PELO PREÇO DE 1 E MEIO, {{1}}.

Sob Medida + Barriga de Biquíni + Shot Ativa Bumbum + Bumbum na Cadeira + Bumbum Lisinho. Separados dão R$ 245. No kit, R$ 97, tudo liberado no mesmo app, na hora.
```

**Botões:** [Quero o kit] (link) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Dia 10: o kit completo) · botão **Quero o kit completo**

- Versão A: **5 programas. R$ 245 separados. R$ 97 no kit, {{1}}.**

- Versão B: **O corpo todo pelo preço de 1 e meio, {{1}}.**

```
Você já está no ritual. O kit junta tudo que vem depois dele, no mesmo app:

Bumbum Sob Medida: o seu plano, o diário de evolução e a lupa dos movimentos.
Barriga de Biquíni: 14 dias de hábitos e o Termômetro do Inchaço.
Shot Ativa Bumbum: o hábito da manhã que fecha o ritual.
Bumbum na Cadeira: 5 pausas de 1 minuto pra ele não dormir de novo no trabalho.
Bumbum Lisinho: a pele do bumbum lisinha pro biquíni.

Separados, R$ 245. No kit, R$ 97. Libera tudo na hora, com 7 dias de garantia.
```

### `eb_kit6` · marketing

**Variáveis:** {{1}} = `nome`

**Versão A**

```
6 PROGRAMAS. R$ 272 SEPARADOS. R$ 97 NO KIT, {{1}}.

🍑 Sob Medida + Barriga de Biquíni + Shot Ativa 🍑 + 🍑 na Cadeira + 🍑 Lisinho + Protocolo Véspera, tudo liberado no mesmo app, na hora.
```

**Versão B** (`eb_kit6b`)

```
O CORPO TODO, 6 PROGRAMAS, POR R$ 97, {{1}}.

🍑 Sob Medida + Barriga de Biquíni + Shot Ativa 🍑 + 🍑 na Cadeira + 🍑 Lisinho + Protocolo Véspera. Separados dão R$ 272. No kit, R$ 97, tudo liberado no mesmo app, na hora.
```

**Botões:** [Quero o kit] (link) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Dia 10: o kit completo) · botão **Quero o kit completo**

- Versão A: **6 programas. R$ 272 separados. R$ 97 no kit, {{1}}.**

- Versão B: **O corpo todo, 6 programas, por R$ 97, {{1}}.**

```
Você já está no ritual. O kit junta tudo que vem depois dele, no mesmo app:

Bumbum Sob Medida: o seu plano, o diário de evolução e a lupa dos movimentos.
Barriga de Biquíni: 14 dias de hábitos e o Termômetro do Inchaço.
Shot Ativa Bumbum: o hábito da manhã que fecha o ritual.
Bumbum na Cadeira: 5 pausas de 1 minuto pra ele não dormir de novo no trabalho.
Bumbum Lisinho: a pele do bumbum lisinha pro biquíni.
Protocolo Véspera: o roteiro da manhã de um dia importante, da roupa à pose da foto.

Separados, R$ 272. No kit, R$ 97. Libera tudo na hora, com 7 dias de garantia.
```

### `eb_link_novo` · marketing

**Variáveis:** {{1}} = `nome`

**Versão A**

```
O SEU PIX VENCEU, {{1}}. O RITUAL NÃO.

Gerei um link novo. Seus dados já vão preenchidos, é só escolher Pix ou cartão. Leva 1 minuto.
```

**Versão B** (`eb_link_novob`)

```
NÃO JOGA FORA O QUE VOCÊ JÁ COMEÇOU, {{1}}.

O seu Pix venceu, mas o ritual continua separado. Gerei um link novo. Seus dados já vão preenchidos, é só escolher Pix ou cartão. Leva 1 minuto.
```

**Botões:** [Abrir meu link] (link) [Pode falar] (resposta: `falar`) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Seu Pix venceu: aqui está um link novo) · botão **Abrir meu link** · link de ajuda: "Ficou com alguma dúvida? Fale com a Bia no WhatsApp"

- Versão A: **O seu Pix venceu, {{1}}. O ritual não.**

- Versão B: **Não joga fora o que você já começou, {{1}}.**

```
Seu Pix venceu, mas o seu ritual continua separado. Gerei um link novo: seus dados já vão preenchidos, é só escolher Pix ou cartão. Leva 1 minuto.
```

### `eb_link_novo_foto` · marketing

**Variáveis:** {{1}} = `nome`

**Versão A**

```
O SEU PIX VENCEU, {{1}}. O RITUAL NÃO.

Essa é uma aluna do ritual, na foto de cima. Cada corpo responde no seu tempo.

Gerei um link novo. Seus dados já vão preenchidos, é só escolher Pix ou cartão. Leva 1 minuto.
```

**Versão B** (`eb_link_novo_fotob`)

```
NÃO DEIXA UM PIX VENCIDO TE PARAR, {{1}}.

Essa é uma aluna do ritual, na foto de cima. Cada corpo responde no seu tempo.

Gerei um link novo. Seus dados já vão preenchidos, é só escolher Pix ou cartão. Leva 1 minuto.
```

**Botões:** [Abrir meu link] (link) [Pode falar] (resposta: `falar`) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Seu Pix venceu: aqui está um link novo) · botão **Abrir meu link** · link de ajuda: "Ficou com alguma dúvida? Fale com a Bia no WhatsApp"

- Versão A: **O seu Pix venceu, {{1}}. O ritual não.**

- Versão B: **Não deixa um Pix vencido te parar, {{1}}.**

```
Essa é uma aluna do ritual, na foto acima. Cada corpo responde no seu tempo.

Gerei um link novo. Seus dados já vão preenchidos: é só escolher Pix ou cartão. Leva 1 minuto.
```

### `eb_metade` · marketing

**Variáveis:** {{1}} = `nome`, {{2}} = `consequencia`, {{3}} = `prazo`

**Versão A**

```
ÚLTIMA MENSAGEM: METADE DO PREÇO, {{1}}.

{{2}}

Liberei o Efeito Biquíni de R$ 47 por R$ 23,50. Vale até {{3}}. Depois disso o link para de funcionar.
```

**Versão B** (`eb_metadeb`)

```
VAI DEIXAR O ESPELHO DECIDIR POR VOCÊ DE NOVO, {{1}}?

{{2}}

Liberei o Efeito Biquíni de R$ 47 por R$ 23,50. Vale até {{3}}. Depois disso o link para de funcionar.
```

**Botões:** [Quero pela metade] (link) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Última mensagem: pela metade até amanhã) · botão **Quero pela metade**

- Versão A: **Última mensagem: metade do preço, {{1}}.**

- Versão B: **Vai deixar o espelho decidir por você de novo, {{1}}?**

```
{{2}}

Liberei o Efeito Biquíni de R$ 47 por R$ 23,50. Vale até {{3}}. Depois disso o link para de funcionar.
```

### `eb_metade_lisinho` · marketing

**Variáveis:** {{1}} = `nome`, {{2}} = `consequencia`, {{3}} = `prazo`

**Versão A**

```
METADE DO PREÇO + UM PRESENTE DE R$ 47, {{1}}.

{{2}}

Efeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Bumbum Lisinho vai de presente (no app ele custa R$ 47). Depois disso o link para de funcionar.
```

**Versão B** (`eb_metade_lisinhob`)

```
TEM UM PRESENTE DE R$ 47 COM O SEU NOME, {{1}}.

{{2}}

Efeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Bumbum Lisinho vai de presente (no app ele custa R$ 47). Depois disso o link para de funcionar.
```

**Botões:** [Quero com o presente] (link) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Última mensagem: metade do preço + presente) · botão **Quero com o presente**

- Versão A: **Metade do preço + um presente de R$ 47, {{1}}.**

- Versão B: **Tem um presente de R$ 47 com o seu nome, {{1}}.**

```
{{2}}

Efeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Bumbum Lisinho vai de presente: a rotina de 5 minutos no banho pra pele do bumbum chegar lisinha no biquíni (no app ele custa R$ 47). Depois disso o link para de funcionar.
```

### `eb_metade_shot` · marketing

**Variáveis:** {{1}} = `nome`, {{2}} = `consequencia`, {{3}} = `prazo`

**Versão A**

```
METADE DO PREÇO + UM PRESENTE, {{1}}.

{{2}}

Efeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Shot Ativa Bumbum de presente (ele custa R$ 14,90). Depois disso o link para de funcionar.
```

**Versão B** (`eb_metade_shotb`)

```
SEU PRESENTE ESTÁ GUARDADO, {{1}}.

{{2}}

Efeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Shot Ativa Bumbum de presente (ele custa R$ 14,90). Depois disso o link para de funcionar.
```

**Botões:** [Quero com o presente] (link) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Última mensagem: metade do preço + presente) · botão **Quero com o presente**

- Versão A: **Metade do preço + um presente, {{1}}.**

- Versão B: **Seu presente está guardado, {{1}}.**

```
{{2}}

Efeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Shot Ativa Bumbum de presente (ele custa R$ 14,90). Depois disso o link para de funcionar.
```

### `eb_pix_lembrete` · utility · essencial

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`, {{3}} = `produto`, {{4}} = `pix`

```
Oi, {{1}}. O seu Pix do pedido #{{2}} ({{3}}) ainda está aguardando pagamento.

O código está aqui embaixo, é só copiar e colar no app do seu banco:

{{4}}

Se travou em alguma coisa, toca em Me ajuda.
```

**Botões:** [Pagar agora] (link) [Me ajuda] (resposta: `pix2`)

**E-mail** (assunto: Seu Pix ainda está aguardando pagamento) · botão **Pagar agora** · link de ajuda: "Travou em alguma coisa? Fale com a Bia no WhatsApp"

- Título: **Seu Pix ainda está aguardando, {{1}}.**

```
O Pix do seu pedido #{{2}} ({{3}}) continua aguardando pagamento.

O código está aqui, é só copiar e colar no app do seu banco:

{{4}}

Se preferir cartão, use o botão abaixo.
```

### `eb_pix_pendente` · utility · essencial

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`, {{3}} = `produto`, {{4}} = `pix`

```
Oi, {{1}}. O Pix do seu pedido #{{2}} ({{3}}) foi gerado e ainda não foi pago.

Pagamento pela Cakto. É só copiar o código abaixo e colar no app do seu banco:

{{4}}

Se preferir cartão, toque no botão.
```

**Botões:** [Já paguei] (resposta: `pago`) [Pagar agora] (link)

**E-mail** (assunto: Seu Pix ainda não foi pago) · botão **Pagar agora**

- Título: **Seu Pix está esperando, {{1}}.**

```
O Pix do seu pedido #{{2}} ({{3}}) foi gerado e ainda não foi pago.

É só copiar o código abaixo e colar no app do seu banco (Pix copia e cola). O pagamento é feito pela Cakto.

{{4}}

Prefere pagar com cartão? Use o botão abaixo.
```

### `eb_prova` · marketing · vídeo no topo

**Variáveis:** {{1}} = `nome`, {{2}} = `cena`

**Versão A**

```
ASSISTE ISSO ANTES DE DESISTIR DO SEU BUMBUM, {{1}}.

Gravei esse vídeo pra quem fez o teste, como você. {{2}}

Não é genética e não é falta de treino: o seu bumbum dormiu de tanto você ficar sentada. São 7 minutos na cama, antes de levantar.

Seu acesso continua separado no botão.
```

**Versão B** (`eb_provab`)

```
VOCÊ PRECISA VER ISSO ANTES DE DESISTIR, {{1}}.

Gravei esse vídeo pra quem fez o teste, como você. {{2}}

Não é genética e não é falta de treino: o seu bumbum dormiu de tanto você ficar sentada. São 7 minutos na cama, antes de levantar.

Seu acesso continua separado no botão.
```

**Botões:** [Quero meu ritual] (link) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Gravei isso pensando em você) · botão **Quero meu ritual** · link de ajuda: "Ficou com alguma dúvida? Fale com a Bia no WhatsApp"

- Versão A: **Assiste isso antes de desistir do seu bumbum, {{1}}.**

- Versão B: **Você precisa ver isso antes de desistir, {{1}}.**

```
Clique na imagem acima para assistir (são 16 segundos).

Gravei esse vídeo pra quem fez o teste, como você. {{2}}

Não é genética e não é falta de treino: o seu bumbum dormiu de tanto você ficar sentada. São 7 minutos na cama, antes de levantar.

O seu acesso continua separado para você.
```

### `eb_quebra_1` · marketing

**Variáveis:** {{1}} = `nome`, {{2}} = `contexto`, {{3}} = `cena`

**Versão A**

```
O PROBLEMA NÃO É O SEU BUMBUM, {{1}}.

Aqui é a Bia, do Efeito Biquíni. {{2}}

{{3}}

A vaga na turma de hoje fica guardada até meia-noite. Preciso te falar uma coisa. Está aí?
```

**Versão B** (`eb_quebra_1b`)

```
ISSO NÃO ERA PRA FICAR PELA METADE, {{1}}.

Aqui é a Bia, do Efeito Biquíni. {{2}}

{{3}}

A vaga na turma de hoje fica guardada até meia-noite. Preciso te falar uma coisa. Está aí?
```

**Botões:** [Pode falar] (resposta: `falar`) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Seu ritual ficou salvo) · botão **Voltar para o meu ritual** · link de ajuda: "Ficou com alguma dúvida? Fale com a Bia no WhatsApp" · sem link no WhatsApp, o e-mail leva a oferta `cheio`

- Versão A: **O problema não é o seu bumbum, {{1}}.**

- Versão B: **Isso não era pra ficar pela metade, {{1}}.**

```
Aqui é a Bia, do Efeito Biquíni. {{2}}

{{3}}

A vaga na turma de hoje fica guardada até meia-noite. Seus dados já vão preenchidos no link: é só voltar e terminar.
```

### `eb_quebra_2` · marketing

**Variáveis:** {{1}} = `nome`, {{2}} = `contexto`

**Versão A**

```
NÃO DEIXA ISSO PRA DEPOIS, {{1}}.

Aqui é a Bia, do Efeito Biquíni.

{{2}}

Preciso te falar uma coisa rapidinho. Está aí?
```

**Versão B** (`eb_quebra_2b`)

```
SEU PEDIDO TRAVOU NO CAMINHO, {{1}}.

Aqui é a Bia, do Efeito Biquíni.

{{2}}

Preciso te falar uma coisa rapidinho. Está aí?
```

**Botões:** [Pode falar] (resposta: `falar`) [Não quero receber] (resposta: `sair`)

**E-mail** (assunto: Seu pedido ainda está separado) · botão **Voltar para o meu pedido** · link de ajuda: "Ficou com alguma dúvida? Fale com a Bia no WhatsApp" · sem link no WhatsApp, o e-mail leva a oferta `cheio`

- Versão A: **Não deixa isso pra depois, {{1}}.**

- Versão B: **Seu pedido travou no caminho, {{1}}.**

```
Aqui é a Bia, do Efeito Biquíni.

{{2}}

Seus dados já vão preenchidos no link: é só voltar e terminar.
```

### `eb_reembolso` · utility · essencial

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`

```
Oi, {{1}}. Recebemos o pedido de reembolso do pedido #{{2}}. Ele segue normalmente, você não precisa fazer mais nada.

Se o problema foi tempo ou dúvida sobre o ritual, a versão de 1 minuto está no app. Se quiser, me conta o motivo respondendo aqui.
```

**Botões:** [Abrir o app] (link)

**E-mail** (assunto: Recebemos o seu pedido de reembolso) · botão **Abrir o app** · link de ajuda: "Quer me contar o motivo? Fale com a Bia no WhatsApp"

- Título: **Recebemos o seu pedido de reembolso, {{1}}.**

```
Recebemos o pedido de reembolso do pedido #{{2}}. Ele segue normalmente, você não precisa fazer mais nada.

Se o problema foi tempo ou dúvida sobre o ritual, a versão de 1 minuto está no app. Se quiser, me conta o motivo.
```

### `eb_u_barriga` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_barriga` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `prazo`

```
Oi, {{1}}. Hoje fecha a semana 1 do seu ritual: o seu 🍑 já está acordando. O próximo passo é a barriga.

O Barriga de Biquíni é do mesmo jeito do ritual: poucos minutos, em casa, sem academia. R$ 47. Até {{2}}, o Shot Ativa 🍑 vai junto, sem custo.
```

**Botões:** [Quero a barriga] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_bumps` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_bumps` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `prazo`

```
Oi, {{1}}. Dois itens que apareceram no seu checkout ficaram de fora do pedido.

O ritual acorda o seu 🍑 de manhã. Mas ele precisa ficar ligado o dia todo (🍑 na Cadeira: 5 pausas de 1 minuto, sentada) e chegar lisinho no biquíni (🍑 Lisinho: 5 minutos no banho).

No app os dois custam R$ 84. Até {{2}}, você pode adicionar os dois por R$ 37.
```

**Botões:** [Adicionar os dois] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_clique` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_clique` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`

```
Oi, {{1}}. Aqui é a Bia, do Efeito Biquíni. Você abriu o link de pagamento, mas o pedido não foi concluído.

Normalmente é um de três: o valor, a dúvida se funciona ou o tempo. São menos de R$ 3 por dia, 7 dias de garantia e 7 minutos na cama. Seus dados ficaram salvos no link.

Toca em Me ajuda que eu te falo direto.
```

**Botões:** [Voltar ao pagamento] (link) [Me ajuda] (resposta: `clique`) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_d21` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_d21` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`

```
Oi, {{1}}. Hoje é o dia 21 do seu ritual (pedido #{{2}}). Você chegou até o fim. 🎉

Tire a foto de lado, no mesmo lugar e com a mesma roupa do dia 1, e compare no app. A diferença que o espelho do dia a dia esconde aparece lado a lado.
```

**Botões:** [Abrir o app] (link)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_d4` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_d4` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`

```
Oi, {{1}}. Amanhã é o dia 4 do seu ritual, e é aqui que muita gente larga. Não é preguiça: nos primeiros dias o corpo ainda não mostrou nada, e a cabeça desiste antes.

Pra não perder a sequência, o 🍑 Sob Medida ajusta o plano ao seu corpo e dá 3 escudos extras pra um dia perdido não zerar tudo. R$ 67, no app.
```

**Botões:** [Ver o Sob Medida] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_d5` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_d5_erros` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`

```
Oi, {{1}}. Dia 5 do seu ritual: se parecer que não está funcionando, quase nunca o problema é o ritual. É um destes 5 erros:

1. Esperar ver no espelho na 1ª semana. Ela é pra acordar o 🍑; o espelho vem com as semanas.
2. Fazer rápido. Devagar, apertando o 🍑 2 segundos lá em cima. Dor de verdade não é sinal de resultado: pare e me chame.
3. Pular o dia da preguiça. São 7 minutos, na cama.
4. Dormir pouco.
5. Quase nada de proteína no prato.

Qual desses é o seu? Me conta aqui que eu te ajudo a ajustar.
```

**Botões:** [Abrir o ritual de hoje] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_downsell` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_downsell` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`

```
Oi, {{1}}. Sobre o 🍑 Sob Medida que você viu hoje no chat, depois da sua compra. Você disse não e eu entendo.

Ele ajusta o ritual ao seu corpo e te dá 3 escudos pra um dia perdido não zerar a sua sequência. O valor de R$ 33,50 fica disponível pra você até meia-noite de hoje. Depois volta pra R$ 67.
```

**Botões:** [Quero por R$ 33,50] (link) [Me explica] (resposta: `explica_sob`) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_kit` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_kit5` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`

```
Oi, {{1}}. Hoje é o dia 10 do seu ritual. O 🍑 acordou; o resto do corpo pode vir junto.

Os outros programas do app estão num kit: 🍑 Sob Medida + Barriga de Biquíni + Shot Ativa 🍑 + 🍑 na Cadeira + 🍑 Lisinho. Separados dão R$ 245. No kit, R$ 97, tudo liberado no mesmo app, na hora.
```

**Botões:** [Quero o kit] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_link_novo` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_link_novo_foto` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`

```
Oi, {{1}}. O Pix do seu pedido #{{2}} venceu. O seu ritual, não.

Gerei um link novo com os seus dados já preenchidos. É só escolher Pix ou cartão, leva 1 minuto. Amanhã cedo, antes de levantar, você já pode fazer o dia 1.
```

**Botões:** [Abrir meu link] (link) [Pode falar] (resposta: `falar`) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_metade` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_metade` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `consequencia`, {{3}} = `prazo`

```
Oi, {{1}}. Sobre o seu pedido do Efeito Biquíni que ficou em aberto: {{2}}

Pra o dinheiro não ser o motivo, o valor do seu pedido foi atualizado de R$ 47 para R$ 23,50, válido até {{3}}. É o mesmo ritual de 21 dias, com a garantia de 7 dias.
```

**Botões:** [Concluir pelo novo valor] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_metade_lisinho` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_metade_lisinho` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `consequencia`, {{3}} = `prazo`

```
Oi, {{1}}. Sobre o seu pedido do Efeito Biquíni que ficou em aberto: {{2}}

Pra o dinheiro não ser o motivo, o valor do seu pedido foi atualizado de R$ 47 para R$ 23,50, com o 🍑 Lisinho incluído (a rotina de 5 minutos no banho pra pele chegar lisinha no biquíni). Esse valor vale até {{3}}, no botão abaixo.
```

**Botões:** [Concluir com o Lisinho] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_metade_shot` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_metade_shot` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `consequencia`, {{3}} = `prazo`

```
Oi, {{1}}. Sobre o seu pedido do Efeito Biquíni que ficou em aberto: {{2}}

Pra o dinheiro não ser o motivo, o valor do seu pedido foi atualizado de R$ 47 para R$ 23,50, com o Shot Ativa 🍑 incluído (o hábito da manhã que fecha o ritual). Esse valor vale até {{3}}, no botão abaixo.
```

**Botões:** [Concluir com o Shot] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_plano` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_falta_plano` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`

```
Oi, {{1}}. Seu acesso ao Efeito Biquíni (pedido #{{2}}) está liberado. ✅

Falta uma escolha antes do dia 1: responder umas perguntinhas pra montar o seu plano, no seu horário e do jeito do seu corpo. Leva 1 minuto.
```

**Botões:** [Montar meu plano] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_prova` · utility · vídeo no topo · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_prova` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `cena`

```
Oi, {{1}}. Gravei esse vídeo pra quem fez o Teste do 🍑 Adormecido, como você. {{2}}

Não é genética e não é falta de treino: o seu 🍑 dormiu de tanto você ficar sentada. São 7 minutos na cama, antes de levantar.

O resultado do seu teste e o seu ritual de 21 dias continuam salvos no botão abaixo.
```

**Botões:** [Ver meu ritual] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_quebra_1` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_quebra_1` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `contexto`, {{3}} = `cena`

```
Oi, {{1}}. Aqui é a Bia, do Efeito Biquíni. Seu pedido ficou em aberto no pagamento. {{2}}

O problema não é o seu 🍑. Me diz uma coisa: {{3}}

Não é genética e não é falta de treino: ele dormiu de tanto você ficar sentada. Posso te falar uma coisa?
```

**Botões:** [Pode falar] (resposta: `falar`) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_u_quebra_2` · utility · **aguardando aprovação como UTILITY** (desligado)

Versão de utilidade de `eb_quebra_2` (o e-mail é o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `pedido`, {{3}} = `produto`, {{4}} = `contexto`

```
Oi, {{1}}. Aqui é a Bia, do Efeito Biquíni. Seu pedido #{{2}} ({{3}}) ainda está aguardando pagamento.

{{4}}

São 7 minutos na cama, antes de levantar, pra acordar o seu 🍑. Não deixa isso pra depois: posso te ajudar a concluir?
```

**Botões:** [Pode falar] (resposta: `falar`) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_v2_clique` · marketing · **v2, substitui `eb_clique`** · **aguardando aprovação na Meta** (desligado)

Versão nova (19/12, copy de dor/vergonha) de `eb_clique`: entra no lugar dele quando `liberado` (o e-mail continua o dele).

**Variáveis:** {{1}} = `nome`

**Versão A**

```
VOCÊ CHEGOU NA PORTA E VOLTOU, {{1}}.

Aqui é a Bia. Eu sei o que passou na sua cabeça: "e se eu pagar e não funcionar comigo também?". Isso é a vergonha de quem já tentou de tudo falando por você.

São menos de R$ 3 por dia, 7 dias de garantia e 7 minutos na cama. Se não for pra você, você pede o dinheiro de volta.

Toca em Me ajuda que eu te explico.
```

**Versão B** (`eb_v2_cliqueb`)

```
O QUE TE FEZ DESISTIR NO ÚLTIMO SEGUNDO, {{1}}?

Aqui é a Bia. Eu sei o que passou na sua cabeça: "e se eu pagar e não funcionar comigo também?". Isso é a vergonha de quem já tentou de tudo falando por você.

São menos de R$ 3 por dia, 7 dias de garantia e 7 minutos na cama. Se não for pra você, você pede o dinheiro de volta.

Toca em Me ajuda que eu te explico.
```

**Botões:** [Voltar ao pagamento] (link) [Me ajuda] (resposta: `clique`) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_v2_link_novo_foto` · marketing · **v2, substitui `eb_link_novo_foto`** · **aguardando aprovação na Meta** (desligado)

Versão nova (19/12, copy de dor/vergonha) de `eb_link_novo_foto`: entra no lugar dele quando `liberado` (o e-mail continua o dele).

**Variáveis:** {{1}} = `nome`

**Versão A**

```
ELA TAMBÉM ACHAVA QUE NÃO TINHA JEITO, {{1}}.

Essa é uma aluna do ritual, na foto de cima. Cada corpo responde no seu tempo, mas o dela só começou a mudar no dia em que ela parou de adiar.

Seu Pix venceu. Gerei um link novo com os seus dados preenchidos: Pix ou cartão, leva 1 minuto.
```

**Versão B** (`eb_v2_link_novo_fotob`)

```
QUANTO TEMPO MAIS VOCÊ VAI SÓ OLHAR A FOTO DAS OUTRAS, {{1}}?

Essa é uma aluna do ritual, na foto de cima. Cada corpo responde no seu tempo, mas o dela só começou a mudar no dia em que ela parou de adiar.

Seu Pix venceu. Gerei um link novo com os seus dados preenchidos: Pix ou cartão, leva 1 minuto.
```

**Botões:** [Abrir meu link] (link) [Pode falar] (resposta: `falar`) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_v2_metade` · marketing · **v2, substitui `eb_metade`** · **aguardando aprovação na Meta** (desligado)

Versão nova (19/12, copy de dor/vergonha) de `eb_metade`: entra no lugar dele quando `liberado` (o e-mail continua o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `consequencia`, {{3}} = `prazo`

**Versão A**

```
É A ÚLTIMA VEZ QUE EU TE CHAMO, {{1}}.

{{2}}

Eu não quero ver você se escondendo de novo. Por isso liberei o Efeito Biquíni de R$ 47 por R$ 23,50. Vale até {{3}}. Depois disso o link para de funcionar.

Se mesmo assim você deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.
```

**Versão B** (`eb_v2_metadeb`)

```
VOCÊ VAI MESMO ESCOLHER CONTINUAR COM VERGONHA, {{1}}?

{{2}}

Eu não quero ver você se escondendo de novo. Por isso liberei o Efeito Biquíni de R$ 47 por R$ 23,50. Vale até {{3}}. Depois disso o link para de funcionar.

Se mesmo assim você deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.
```

**Botões:** [Quero pela metade] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_v2_metade_lisinho` · marketing · **v2, substitui `eb_metade_lisinho`** · **aguardando aprovação na Meta** (desligado)

Versão nova (19/12, copy de dor/vergonha) de `eb_metade_lisinho`: entra no lugar dele quando `liberado` (o e-mail continua o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `consequencia`, {{3}} = `prazo`

**Versão A**

```
ÚLTIMA CHANCE DE PARAR DE SE ESCONDER, {{1}}. E COM PRESENTE.

{{2}}

Efeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Bumbum Lisinho vai de presente (no app ele custa R$ 47): 5 minutos no banho pra você parar de puxar a canga por causa da pele. Depois disso o link para de funcionar.

Se deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.
```

**Versão B** (`eb_v2_metade_lisinhob`)

```
VOCÊ MERECE MAIS DO QUE UMA CANGA AMARRADA, {{1}}.

{{2}}

Efeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Bumbum Lisinho vai de presente (no app ele custa R$ 47): 5 minutos no banho pra você parar de puxar a canga por causa da pele. Depois disso o link para de funcionar.

Se deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.
```

**Botões:** [Quero com o presente] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_v2_metade_shot` · marketing · **v2, substitui `eb_metade_shot`** · **aguardando aprovação na Meta** (desligado)

Versão nova (19/12, copy de dor/vergonha) de `eb_metade_shot`: entra no lugar dele quando `liberado` (o e-mail continua o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `consequencia`, {{3}} = `prazo`

**Versão A**

```
ÚLTIMA CHANCE DE PARAR DE SE ESCONDER, {{1}}. E COM PRESENTE.

{{2}}

Efeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Shot Ativa Bumbum vai de presente (ele custa R$ 14,90). Depois disso o link para de funcionar.

Se deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.
```

**Versão B** (`eb_v2_metade_shotb`)

```
SEU PRESENTE ESTÁ GUARDADO. VOCÊ NÃO, {{1}}?

{{2}}

Efeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Shot Ativa Bumbum vai de presente (ele custa R$ 14,90). Depois disso o link para de funcionar.

Se deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.
```

**Botões:** [Quero com o presente] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_v2_prova` · marketing · vídeo no topo · **v2, substitui `eb_prova`** · **aguardando aprovação na Meta** (desligado)

Versão nova (19/12, copy de dor/vergonha) de `eb_prova`: entra no lugar dele quando `liberado` (o e-mail continua o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `cena`

**Versão A**

```
ASSISTE ANTES DE ACEITAR QUE O SEU BUMBUM É ASSIM MESMO, {{1}}.

Gravei esse vídeo pra você. {{2}}

Ninguém te contou, mas não é genética e não é preguiça: o seu bumbum dormiu de tanto você ficar sentada. E cada mês que passa, você se acostuma um pouco mais a se esconder.

Ainda dá pra acordar ele. 7 minutos na cama, antes de levantar. Seu acesso está separado no botão.
```

**Versão B** (`eb_v2_provab`)

```
ATÉ QUANDO VOCÊ VAI ACHAR QUE ISSO É NORMAL, {{1}}?

Gravei esse vídeo pra você. {{2}}

Ninguém te contou, mas não é genética e não é preguiça: o seu bumbum dormiu de tanto você ficar sentada. E cada mês que passa, você se acostuma um pouco mais a se esconder.

Ainda dá pra acordar ele. 7 minutos na cama, antes de levantar. Seu acesso está separado no botão.
```

**Botões:** [Quero meu ritual] (link) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_v2_quebra_1` · marketing · **v2, substitui `eb_quebra_1`** · **aguardando aprovação na Meta** (desligado)

Versão nova (19/12, copy de dor/vergonha) de `eb_quebra_1`: entra no lugar dele quando `liberado` (o e-mail continua o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `contexto`, {{3}} = `cena`

**Versão A**

```
ATÉ QUANDO VOCÊ VAI SE ESCONDER, {{1}}?

Aqui é a Bia, do Efeito Biquíni. {{2}}

{{3}}

Eu sei como é ter vergonha do próprio corpo e fingir que não liga. Você foi até o fim do teste porque, lá no fundo, cansou disso.

A vaga na turma de hoje fica guardada até meia-noite. Não deixa a vergonha ganhar de novo hoje. Posso te falar uma coisa?
```

**Versão B** (`eb_v2_quebra_1b`)

```
VOCÊ NÃO MERECE MAIS UM VERÃO COM VERGONHA, {{1}}.

Aqui é a Bia, do Efeito Biquíni. {{2}}

{{3}}

Eu sei como é ter vergonha do próprio corpo e fingir que não liga. Você foi até o fim do teste porque, lá no fundo, cansou disso.

A vaga na turma de hoje fica guardada até meia-noite. Não deixa a vergonha ganhar de novo hoje. Posso te falar uma coisa?
```

**Botões:** [Pode falar] (resposta: `falar`) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

### `eb_v2_quebra_2` · marketing · **v2, substitui `eb_quebra_2`** · **aguardando aprovação na Meta** (desligado)

Versão nova (19/12, copy de dor/vergonha) de `eb_quebra_2`: entra no lugar dele quando `liberado` (o e-mail continua o dele).

**Variáveis:** {{1}} = `nome`, {{2}} = `contexto`

**Versão A**

```
VOCÊ PAROU A UM PASSO DE SE LIBERTAR DISSO, {{1}}.

Aqui é a Bia, do Efeito Biquíni. {{2}}

Cada vez que você deixa pra depois é mais um dia puxando a blusa pra baixo, desviando do espelho, escolhendo roupa pelo que ela esconde.

Me dá 1 minuto antes de desistir de você de novo?
```

**Versão B** (`eb_v2_quebra_2b`)

```
QUANTAS VEZES VOCÊ JÁ DESISTIU DE VOCÊ, {{1}}?

Aqui é a Bia, do Efeito Biquíni. {{2}}

Cada vez que você deixa pra depois é mais um dia puxando a blusa pra baixo, desviando do espelho, escolhendo roupa pelo que ela esconde.

Me dá 1 minuto antes de desistir de você de novo?
```

**Botões:** [Pode falar] (resposta: `falar`) [Não quero receber] (resposta: `sair`)

**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).

## E-mails sem WhatsApp

Passos com `wa_passos.whatsapp = false`: saem **só por e-mail** (sem template na Meta, sem custo de WhatsApp, fora do teto e do espaçamento). O `regua_tick` devolve `so_email: true` e `mensagens: []`; o n8n manda só o e-mail. Pula: sem e-mail, e-mail descadastrado, reembolso pedido/feito e passo vencido há mais de 1 dia (compra antiga na 1ª ativação).

## Respostas automáticas (dentro da janela de 24 h)

| Gatilho | Áudio (`eb.config`) | Texto | Oferta | Objeção rastreada | Pausa |
|---|---|---|---|---|---|
| `cartao` | `wa_audio_cartao` | {nome}, o banco às vezes barra compra online sozinho. Pelo Pix é na hora e os seus dados já vão preenchidos:<br>{link} | final_conversa | pagamento | — |
| `clique` | `wa_audio_clique` | {nome}, é um desses três? O valor, a dúvida se funciona ou o tempo.<br><br>Seu link, já preenchido, é só escolher Pix ou cartão:<br>{link} | final_conversa | multipla | 30 s |
| `confiavel` | `wa_audio_confiavel` | O pagamento é pela Cakto, a plataforma de pagamento. O acesso chega na hora, no seu e-mail.<br><br>E tem garantia de 7 dias: não gostou, pede o dinheiro de volta, sem perguntas.<br><br>Seu link:<br>{link} | final_conversa | confiavel | 30 s |
| `entrar` | — | Aqui está. Os seus dados já vão preenchidos, é só escolher Pix ou cartão:<br>{link} | final_conversa | — | — |
| `explica_sob` | `wa_audio_sob` | O Sob Medida ajusta o ritual ao seu corpo e te dá 3 escudos extras pra um dia perdido não zerar a sua sequência.<br><br>R$ 33,50 até meia-noite:<br>{link} | downsell_conversa | — | — |
| `falar` | `wa_audio_falar` | {nome}, o que te travou?<br><br>Escolhe aqui embaixo que eu te respondo agora. | — | — | — |
| `funciona` | `wa_audio_funciona` | Funciona porque não é exercício de academia. É acordar o músculo que dormiu de tanto você ficar sentada: 7 minutos na cama, antes de levantar.<br><br>Por isso funciona mesmo pra quem já agachou muito e só viu a coxa crescer.<br><br>Seu link:<br>{link} | final_conversa | funciona | 30 s |
| `pago` | — | Se você acabou de pagar, o acesso chega no seu e-mail em alguns minutos. Se não chegar, responde aqui com o seu e-mail. | — | — | — |
| `pix2` | `wa_audio_pix2` | {nome}, aqui está o código do seu Pix. É só copiar e colar no app do banco:<br><br>{pix} | — | pagamento | — |
| `pix2_novo` | — | {nome}, o seu Pix venceu. Gerei um link novo, com os seus dados já preenchidos:<br>{link} | final_conversa | pagamento | — |
| `preco` | `wa_audio_preco` | Dá {preco_dia} por dia nos 21 dias. Menos que um café.<br><br>E tem garantia de 7 dias: se não sentir o bumbum acordar, devolvemos 100% do seu dinheiro.<br><br>Seu link, com os seus dados já preenchidos:<br>{link} | final_conversa | preco | 30 s |
| `sair` | — | Pronto. Não te mando mais mensagens por aqui. | — | — | — |
| `tempo` | `wa_audio_tempo` | São 7 minutos. Na cama, antes de levantar. Sem roupa de academia e sem sair de casa.<br><br>Se dá tempo de escovar os dentes, dá tempo do ritual.<br><br>Seu link:<br>{link} | final_conversa | tempo | 30 s |
| `texto` | — | {nome}, aqui é um canal automático e eu não consigo ler mensagens. Escolhe uma opção aqui embaixo que eu te respondo na hora: | — | — | — |

A lista de dúvidas (Preço · Funciona pra mim? · É confiável? · Sem tempo) leva `gatilho:envio_id` em cada linha. Compradora: só "sair" e "Me explica" são automáticos; o resto vai ao Chatwoot. **Texto livre de qualquer pessoa** (lead, desconhecido, compradora) não recebe resposta do robô: vai ao Chatwoot (atendimento humano padrão); a linha `texto` acima fica sem uso.

## Cena da dor (quem respondeu o quiz)

Usada em `{{cena}}`, `{{consequencia}}`, `{{desejo}}`. "Tábua/reta" só para quem marcou `piada`.

| Dor | Cena | Consequência | Desejo |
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

Frases curtas, fala natural. A Bia **nunca** diz que fez o ritual (`docs/vsl/briefing.md`). Voz = Bia do gerador de vídeo (mesma da VSL). Só o dono avalia voz e naturalidade (quem escreve não ouve).

1. **`wa_audio_falar`** (8 s): "Vi que você fez o teste e parou. Foi o preço, a dúvida ou o tempo? Toca embaixo, eu te falo direto."
2. **`wa_audio_preco`** (16 s): "Hmm, entendi. Faz a conta: mais um ano escondendo o bumbum sai bem mais caro. São menos de três reais por dia. E se não for pra você, tem sete dias pra pedir o dinheiro de volta. O link tá aqui."
3. **`wa_audio_funciona`** (16 s): "Hmm, entendi. Vou ser direta: se agachar mais pesado resolvesse, já tinha resolvido. O seu bumbum dormiu de tanto você ficar sentada. E ninguém te ensinou a acordar ele primeiro. O ritual faz isso, na cama, em sete minutos. O link tá aqui."
4. **`wa_audio_confiavel`** (14 s): "Hmm, entendi. O pagamento é pela Cakto, uma plataforma grande de pagamento, e o acesso chega no seu e-mail na hora. E você tem sete dias de garantia: não gostou, pede o dinheiro de volta."
5. **`wa_audio_tempo`** (8 s): "Hmm, entendi. São sete minutos, na cama, antes de levantar. Se dá tempo de escovar os dentes, dá tempo do ritual."
6. **`wa_audio_clique`** (16 s): "Você chegou até o pagamento e parou. Normalmente é um de três: o valor, a dúvida se funciona ou o tempo. São menos de três reais por dia, sete dias de garantia, e sete minutos na cama. O link tá aqui, já preenchido."
7. **`wa_audio_cartao`** (8 s): "Seu cartão não passou. Às vezes o banco barra compra online sozinho. Tenta pelo Pix: é na hora."
8. **`wa_audio_pix2`** (8 s): "Seu Pix tá gerado, só falta colar no app do banco. Leva um minuto. O código tá na mensagem aí em cima."

## E-mail

Cada passo sai também por e-mail (AWS SES, remetente "Bia · Efeito Biquíni"), mas **com copy própria**: o e-mail não é o texto do WhatsApp. Sem "toca em", sem "Me ajuda" como botão, sem "Está aí?".
- **Formato:** HTML (`eb.email_html`): título, parágrafos, botão colorido (o link da oferta), código do Pix em caixa de copiar e colar, foto/quadro do vídeo quando o template tem mídia, assinatura e rodapé de saída. Tudo com escape.
- **Ajuda:** onde há, é um link `wa.me/<número da Bia>?text=Me ajuda` (abre o WhatsApp com a frase pronta; o robô responde conforme a régua do último envio).
- **Link próprio:** o botão do e-mail tem link `/r/<id>` de canal `email` (`src=em_<régua>_<passo>[.A|.B]`, `utm_source=email` quando não há UTM de anúncio). Clique e venda do e-mail aparecem separados do WhatsApp no `/dash` (`wa_envios.email_clicou_em`); clique no e-mail **não** dispara a régua `clique` por WhatsApp.
- **"Quebra" (abre conversa no WhatsApp, sem link):** o e-mail leva o botão da oferta (`email_oferta`).
- **Versão B:** mesmo corpo do A, título próprio (gancho do teste A/B).
- **Cascata (17/12):** nos passos de marketing não urgentes o e-mail **não sai junto** com o WhatsApp: fica `email_status = 'agendado'` e sai `wa_passos.email_atraso` depois (3 h; fora da janela 08–22h vai para as 8h), como 2º toque. Não sai (`email_status = 'pulado'`, `email_motivo`) se nesse meio-tempo ela clicou no link do WhatsApp, respondeu, comprou, pediu/teve reembolso, descadastrou o e-mail ou o link venceu. WhatsApp com falha (envio ou status `failed`) → o e-mail agendado sai na rodada seguinte. Quem não tem WhatsApp utilizável (sem telefone, inválido, `sem_whatsapp`) recebe o passo **só por e-mail, na hora**. O link do e-mail é criado no disparo. No n8n o item da cascata vem com `so_email: true` e `cascata: true`. Urgentes (1ª reação, Pix, cartão, acesso, downsell, utilidade e o D5) seguem com o e-mail junto.
- **Acesso liberado** (`compra/b1_acesso`): sem e-mail espelho (`wa_passos.email = false`); a pessoa já recebe o e-mail de acesso da compra.
- **Rodapé:**

```
Não quer mais receber e-mails? Sair da lista → https://escoladobumbum.com.br/r/sair-<envio>-<assinatura>
```
O link abre `/saiu/`; o descadastro só acontece no clique do botão (robô de e-mail não descadastra ninguém). Descadastrar o e-mail **não** desliga o WhatsApp, e vice-versa.
- **Prévia:** `docs/emails-recuperacao.png` (galeria de todos os e-mails, versões A e B).
- **Funil visual:** `docs/funil-recuperacao-1-nao-compradoras.png`, `-2-compradoras.png` e `-3-escada-botoes-regras.png`, gerados por `scripts/gerar-funil-recuperacao.py` (banco + `docs/wa-status-meta.json`; atualizar o status da Meta antes de gerar).

## Operação

**Workflows no n8n** (`docs/n8n-contratos.md`): `Escola · Régua WhatsApp (recuperação)`, `Escola · WhatsApp entrada (webhook da Meta)`, `Escola · Redirecionador /r/id`, `Escola · Progresso (ritual no servidor)`, `Escola · Qualidade do número (diário)`, `Escola · Espelho no Chatwoot (sub-workflow)`. Banco: `Escola · Migração do banco` aplica 001, 002 e 003.

**Checklist de go-live** (nada disso foi feito em 15/12):
1. Merge na `main` (deploy do Easypanel: `/r/`, áudios, vídeo) e migração 003 aplicada no banco real.
2. Nome exibido "Efeito Biquíni" aprovado na Meta; templates **APPROVED** (conferir `whatsapp_biz_list_templates`; tratar REJECTED/reclassificado).
3. Cakto: recuperação nativa **desligada** nos 6 produtos (senão a pessoa recebe duas mensagens).
4. Preencher `eb.config.wa_app_secret` (App Secret do app da Meta). Vazio = o workflow de entrada ignora o webhook e alerta.
5. Rotacionar o token do WhatsApp e apagar as execuções vazadas do n8n (291968, 292011, 292012).
6. `wa_modo = 'teste'`: enviar só para o 31 99481-1420 e rodar a matriz de testes (matriz de testes: `docs/teste-recuperacao.md`).
7. Apontar o webhook do número (override no próprio número, `POST /{phone_id}`) para `https://n8n.automato.pro/webhook/eb-whatsapp` (token em `eb.config.wa_verify_token`) e confirmar que mensagem enviada à mão pelo Chatwoot ainda chega e que o status volta.
8. Só então `wa_modo = 'producao'`. Monitorar a nota do número todo dia (`/dash`); se cair para amarelo, pausar primeiro a régua `lead` (`eb.wa_passos.ativo = false`), depois `abandono`.

