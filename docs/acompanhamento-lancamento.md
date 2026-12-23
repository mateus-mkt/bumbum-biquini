# Lançamento do Acelerador Bumbum Cheio (acompanhamento com a Bia)

Tudo abaixo está pronto no branch `claude/upsell-acompanhamento` e **desligado**. Só vira no dia do lançamento, depois de:
- a VSL nova pronta e revisada;
- os templates `eb_acomp_boas_vindas`, `eb_acomp_lembrete` e `eb_acomp_oferta` aprovados pela Meta.

## O que existe hoje (22/12)

| Peça | Onde | Estado |
|---|---|---|
| Telas da ficha: devolutiva curta, oferta, downsell, final | `site/assets/js/acomp-oferta.js`, `anamnese.js`, `anamnese.css` | branch, sem deploy |
| Aba Bia no app + Lanche da Cama | `app-main.js`, `produtos/lanche.js`, `app.css`, `app/index.html` | branch, sem deploy |
| Banco: acompanhamento, roteiro, decisão do robô, lembretes | `db/migrations/005_acompanhamento.sql` | não aplicado |
| Robô da Bia | n8n `Escola · Bia (robô do acompanhamento)` (YSL2MtZRs969ZHqh), cópia em `docs/n8n-acompanhamento/bia-robo.js` | criado, ninguém chama |
| Etiquetas no Chatwoot | n8n `Escola · Chatwoot triagem (etiquetas)` (tGs1IbpZ6KulKTJB), cópia em `docs/n8n-acompanhamento/chatwoot-triagem.js` | criado, desativado |
| Pix na tela com `?p=acomp` | código em `docs/n8n-acompanhamento/pix-na-tela/` | não aplicado no n8n |

Templates enviados à Meta em 22/12 (todos PENDING):

| Template | Id | Categoria |
|---|---|---|
| `eb_acomp_boas_vindas` | 2031085848164509 | utility |
| `eb_acomp_lembrete` | 2361483774634865 | utility |
| `eb_acomp_oferta` | 1874904006875283 | marketing (mensagem de 90 min) |

## Antes do dia (dono)
1. **Chave do Gemini no n8n.** A credencial "Google Gemini(PaLM) Api account" está com uma chave inválida (o Google respondeu `API_KEY_INVALID` em 22/12).
   - Troque a chave dentro do n8n. Não cole no chat.
   - **Obrigatório antes de ligar** (revisão 22/12): a reserva por palavras-chave erra frases comuns e só serve de rede de segurança.
2. **VSL.** Mandar o arquivo do vídeo (9:16), igual aos vídeos do quiz e da oferta do front. Ele vai para `site/assets/video/acomp.mp4`, com um quadro de capa (`acomp-poster.jpg`), e entra em `CONFIG.videos.acomp`:
   - `src` e `poster`;
   - `pitchSeconds`: o segundo em que o preço aparece no vídeo. Eu meço quando analisar a VSL.
   - Arquivos grandes deixam o site pesado: comprimir como os outros (os do front têm ~1–2 min). Se ela tiver 7 min, conferir o tamanho final.
3. **Quem atende a fila `humano` no Chatwoot** e em quanto tempo.
4. **Foto do perfil do WhatsApp:** um quadro da Bia dos vídeos.

## No dia (eu, nesta ordem)
1. Aplicar `005_acompanhamento.sql` no banco pelo workflow "Escola · Migração do banco", depois do merge.
2. **Banco:**
   - `select eb.acomp_lancar();` liga as vendas (`acomp_vendendo = true`) e grava `acomp_desde` = agora. Só conta compra de 4dks4u3/x7tv2b3 a partir daqui.
   - `chatwoot_hook_token` = token novo, aleatório (a linha já existe vazia depois da 005).
   - Anotar o `acomp_desde` devolvido: ele vai no código do Pix (passo 4).
3. **Cakto** (feito em 22/12, produto próprio, nada antigo foi renomeado):
   - produto **Acelerador Bumbum Cheio** `8a20c2b8-1fbb-4fab-af35-942ae815e624`: oferta `qtkoksn` R$ 97 (upsell, até 12x) e `tfjsxbn` R$ 47 "Acompanhamento com a Bia" (downsell, até 9x: a Cakto não deixa parcela abaixo de R$ 5). As 2 ofertas copiadas a mais ficaram desativadas;
   - o produto novo já está nos 2 webhooks (n8n `eb-cakto` e Utmify interno);
   - n8n "Escola · Cakto → vendas" (publicado): produto `8a20c2b8` → `acomp`, oferta `tfjsxbn` → `acompanhamento`. O login do app lê isso da tabela de vendas, então a aba Bia libera sem mexer no "Acesso ao app";
   - **falta:** capa do produto (foto 01 quadrada: subir pelo painel ou por link https depois do deploy do site);
   - **parcelas no 1 clique:** o front tem "upsell segue o parcelamento da compra principal" ligado. Quem pagou o front à vista no cartão paga o upsell à vista, mas a página mostra "12x de R$ 10,02". Decidir no lançamento: desligar essa opção e cobrar o upsell sempre em 12x, ou mudar o texto da versão cartão para "R$ 97 no mesmo cartão".
4. **n8n "Escola · Pix na tela":** colar os 3 códigos de `docs/n8n-acompanhamento/pix-na-tela/`, trocar `ACOMP_DESDE` (info.js e prep.js) pelo valor do passo 2, e publicar.
5. **n8n "Escola · Acesso ao app":** nada a mudar (o produto vem da tabela de vendas, item 3). Conferir no teste real que o login devolve `acomp` (ou `acompanhamento` no downsell).
   - **Os passos 4 e 9 vão juntos.** Site sem o código do Pix: todo Pix cai no checkout. Site antigo no ar: ele não conhece `acomp` e a aba Bia não existe.
6. **n8n "Escola · WhatsApp entrada":** novo ramo.
   - Quando `eb.wa_entrada` devolver `acomp`, chamar o sub-workflow da Bia (sem esperar).
   - **Publicar o workflow da Bia** antes: o "Execute Workflow" chama a versão publicada.
   - "Separar mensagens e status": guardar a legenda da foto (`m.image.caption`) em `texto`, hoje ela se perde como `[image]`.
   - Espelho no Chatwoot (`g7QuFoq7whrUIp2Y`): buscar o contato pelos 8 últimos dígitos, como o handoff da Bia já faz. Sem isso, número de 12 dígitos vira contato duplicado.
   - Testar primeiro com o número de teste.
7. **Chatwoot:**
   - criar as etiquetas;
   - criar os atributos de contato;
   - criar o webhook de conta `https://n8n.automato.pro/webhook/eb-chatwoot?k=<token>` (conversation_created, message_created, conversation_status_changed);
   - publicar o workflow de triagem.
   - **Nunca** ligar agent bot ou AutomatoAgents na caixa 2.
   - **Não salvar de novo** a caixa 2.
8. **Régua:**
   - ligar os passos `acompanhamento` (WhatsApp) só com os templates aprovados;
   - trocar o `downsell_ficha` para `eb_acomp_oferta` (bloco "dia do lançamento" da 005).
9. **Site:**
   - colar a VSL no config;
   - merge do PR;
   - deploy no Easypanel.
10. **Teste real com o número de teste:**
    - ficha → oferta → Pix de R$ 97 → acesso com a aba Bia liberada;
    - "Oi Bia" → dia 0 → foto → "senti na coxa" → ramo coxa;
    - "meu joelho está doendo muito" → humano no Chatwoot;
    - resolver a conversa → volta pro robô.
    - Reembolsar o Pix pelo painel da Cakto.

## Voltar atrás
- **Site:** `CONFIG.anamnese.acomp.ativo = false` volta para o complemento único (Sob Medida/Barriga a R$ 67) sem mexer no resto.
- **Robô:** tirar o ramo novo da entrada; as mensagens voltam a ir só pro Chatwoot.
- **Banco:** `update eb.config set valor = 'false' where chave = 'acomp_vendendo'` para de vender (troca do downsell de 90 min volta ao normal). **Não** limpar `acomp_desde`: isso tiraria a aba Bia de quem já pagou.

## Decisões de 22/12 (tarde) e pendências futuras
- **Robô:** 34 ramos no classificador (textos aprovados pelo dono). A reserva por palavras-chave foi reescrita e testada nas 271 frases da simulação: deixa 1 sem ramo (a anterior deixava 169). O robô recebe a última mensagem da Bia como contexto (`eb.acomp_contexto`), então "sim"/"já" depois de "Já fez?" conta como fez. A legenda de foto/vídeo é classificada (depende da entrada mandar a legenda: passo 6). Áudio pede por escrito e só passa para a equipe no 2º.
- **Dia 0:** nada fica sem resposta. Sem a foto do dia 0, o robô pede a foto de novo (no máximo 1 vez a cada 3 h). Quem não tem ficha é mandada preencher no app e recebe os lembretes às 8h até preencher; depois disso, o horário segue a ficha.
- **1 clique no cartão:** a Cakto repete o parcelamento do front (`upsellInstallmentsFollowMain`, decisão do dono). A tela mostra o valor cheio + "no mesmo cartão e no mesmo parcelamento da sua compra".
- **Home do app:** quem viu a oferta da Bia e não comprou vê o card da Bia no lugar do Kit de R$ 97. O Kit continua em Protocolos.
- **Pendência futura (dono, 22/12):** vender mais dias de acompanhamento depois do dia 7. Hoje "quero continuar"/"quanto custa" cai em `pergunta`; quando houver preço e texto, criar o ramo `mais_dias` e a oferta.

## Decisões de 23/12 (VSL v3)

- **VSL v3** (`Drive 1HxDkcMa66gwpaAsPmga02inIhAkxFaiW`, 8:59, horizontal 16:9): `site/assets/video/acomp.mp4?v=2` (960×540, 24,9 MB,
  faststart) e poster. Em relação à v2, a única fala nova é aos 6:24: "Quando o acompanhamento termina, você não fica de mãos vazias"
  (antes: "no fim dos 21 dias"). Imagens trocadas aos ~4:53 (tela do app), 6:07 (praia) e 6:24 (legenda). O preço segue aos 5:50
  ("de R$ 497 por R$ 97"), então a página continua abrindo aos 350 s.
- **Acompanhamento volta a 7 dias** (a VSL v3 não promete mais 21; o dono escolheu "7 de forma contida na página"). Lembretes a1..a7; dia 4 e
  dia 7 especiais; a 1ª resposta depois do lembrete a7 recebe o fechamento e conclui (o dia 8 até as 12h ainda conta como 7); depois,
  depoimento ou `pos_d7` ("o ritual e os bônus continuam no app") 1x. A versão de 21 dias, feita na mesma noite pela VSL v2, foi desfeita
  no 005, que apaga as linhas `dia7_depoimento`, `dia14`, `dia21*`, `*_d21` e os passos a8..a21 se estiverem no banco.
- **Texto na página da oferta** (aprovado: "lista + pergunta"): na pilha, "e a equipe do Efeito Biquíni, no seu WhatsApp, nos 7 dias que
  decidem tudo"; no FAQ, "Uma conversa curta por dia, durante os seus 7 dias de acompanhamento, no horário que você escolheu na ficha".
  As frases "dia 21" da página e da VSL falam do ritual (que é de 21 dias), não do acompanhamento.
- **Ramos novos do robô** (respostas que aparecem na VSL): `festa` / `festa_down`, `viagem`, `todo_dia`. "Sem vontade / preguiça" cai na versão
  curta (`nao_vai_conseguir`). A versão curta segue "de 1 minuto" (a VSL fala em 3; decisão do dono). Depois do fim, "vai me ajudar todo
  dia?" recebe o `pos_d7`.
- Ajustes vindos da simulação: no fechamento do dia 7, "não vi diferença 😔" recebe o `desanimada_d7` (não o pedido de depoimento) e
  conclui igual; depois do fim, "e agora, como continuo?" recebe o `pos_d7` 1x (antes ia para a equipe).
- Eventos: `acomp_lembrete {dia, canal}` em cada lembrete do dia; `acomp_dia7` no fechamento (os `acomp_dia14`/`acomp_dia21` saíram).
- **Atenção no fim de semana:** a VSL fala "7 da manhã de um domingo". O robô responde sempre; dor, saúde e reembolso vão para a equipe
  e dependem de alguém olhar o Chatwoot também no fim de semana.
- **Robô da Bia no n8n (desligado)**: prompt de 7 dias, ramos `festa`, `viagem` e `todo_dia` no Gemini e na reserva por palavras-chave
  (espelho em `docs/n8n-acompanhamento/bia-robo.js`).
- **Pendência futura (dono, 22/12) volta a valer:** vender mais dias de acompanhamento depois do dia 7.
- A VSL (2:20) diz "minha clone pessoal, treinada por mim"; se perguntarem "é robô?", a resposta segue "Aqui é a equipe da Bia 💚".
