# Lançamento do Acelerador Bumbum Cheio (acompanhamento com a Bia)

> **27/12:** roteiro do lançamento de 25/12 (com ficha). O fluxo atual é o upsell só VSL: ver a seção 006 de `docs/banco-eb.md`.

Tudo abaixo está pronto no branch `claude/upsell-acompanhamento` e **desligado**. A VSL v3 já está no site da branch e os 3 templates foram
aprovados pela Meta em 23/12. Só vira no dia do lançamento, com o "pode lançar" do dono.

## O que existe hoje (23/12, depois da revisão)

| Peça | Onde | Estado |
|---|---|---|
| Telas da ficha: devolutiva curta, oferta com a VSL v3, downsell, final | `site/assets/js/acomp-oferta.js`, `anamnese.js`, `anamnese.css` | branch, sem deploy |
| Aba Bia no app + Lanche da Cama | `app-main.js`, `produtos/lanche.js`, `app.css`, `app/index.html` | branch, sem deploy |
| Banco: acompanhamento, roteiro, decisão do robô, lembretes | `db/migrations/005_acompanhamento.sql` | não aplicado (é inerte até o `eb.acomp_lancar()`) |
| Robô da Bia | n8n `Escola · Bia (robô do acompanhamento)` (YSL2MtZRs969ZHqh), cópia em `docs/n8n-acompanhamento/bia-robo.json` | criado, desligado, ninguém chama |
| Etiquetas no Chatwoot | n8n `Escola · Chatwoot triagem (etiquetas)` (tGs1IbpZ6KulKTJB), cópia em `docs/n8n-acompanhamento/chatwoot-triagem.js` | criado, desativado |
| Pix na tela com `?p=acomp` | código em `docs/n8n-acompanhamento/pix-na-tela/` | não aplicado no n8n |

Templates (APPROVED pela Meta em 23/12):

| Template | Id | Categoria na Meta |
|---|---|---|
| `eb_acomp_boas_vindas` | 2031085848164509 | utility (a Meta trocou de marketing para utility) |
| `eb_acomp_lembrete` | 2361483774634865 | utility |
| `eb_acomp_oferta` | 1874904006875283 | marketing (mensagem de 90 min) |

## Antes do dia (dono)
1. **Chave do Gemini no n8n** (credencial "Google Gemini(PaLM) Api account", hoje inválida). Trocar dentro do n8n, nunca no chat.
   Sem ela o robô funciona pela reserva por palavras-chave (toda mensagem é respondida), mas erra mais frases. Recomendado trocar antes.
2. **Quem atende a fila `humano` no Chatwoot**, em quanto tempo e no fim de semana (a VSL fala em "7 da manhã de um domingo").
3. **Foto do perfil do WhatsApp:** um quadro da Bia dos vídeos.
4. **Capa do produto na Cakto** (hoje é cópia da do Sob Medida).

## Lançado em 25/12 (≈11h40–12h00 de Brasília), com o "pode lançar" do dono

| Passo | Feito |
|---|---|
| Robô da Bia trocado do Gemini para o OpenRouter (Gemini 2.5 Flash-Lite, reserva 3.1), mesma credencial da atendente IA | ✅ (8/8 frases de teste no ramo certo) |
| 1. Banco: 005 aplicada (workflow de migração, agora 001→005 da `main`) e 002 reaplicada | ✅ |
| 2. `eb.acomp_lancar()`: `acomp_desde` = 2026-12-25 14:43:21 UTC, `acomp_vendendo` = true; 3 templates `eb_acomp_*` liberados; 8 passos da régua `acompanhamento` ligados; `chatwoot_hook_token` gerado no banco | ✅ |
| 4. Pix na tela com `?p=acomp` (3 códigos) publicado | ✅ |
| 5. Entrada do WhatsApp: ramo `r.acomp` → robô da Bia (uma execução por mensagem); legenda de foto/vídeo em `texto`; espelho no Chatwoot busca pelos 8 últimos dígitos | ✅ |
| 6. Chatwoot: 15 etiquetas, 5 atributos de contato, webhook de conta → triagem (publicada). Caixa 2 sem mudança, sem agent bot | ✅ |
| 8. Merge do #58 + deploy pelo GitHub Actions (teste, imagem, Easypanel) | ✅ |
| Oferta: o "voltar" do celular vale como "Não" e abre o downsell (pedido do dono, 25/12) | ✅ |
| 9. Teste real com compra de verdade (Pix de R$ 97 pelo número de teste) | ⏳ depende de uma compra real (dono ou a primeira compradora) |

## No dia (eu, nesta ordem)
A ordem importa: o banco e o n8n vão primeiro; o site novo entra por último, quando tudo que ele chama já existe.

1. **Banco: aplicar a 005 da branch, antes do merge.**
   - O workflow "Escola · Migração do banco" (UyfMUJQFsreEchGM) só tem os nós 001→004, baixados da `main`.
     Acrescentar "Baixar 005" + "Aplicar 005" apontando para o commit da branch e rodar. A 005 não muda nada visível enquanto o `acomp_lancar()` não roda.
   - Conferir: `select eb.acomp_lancar` existe; `eb.wa_textos` tem os 3 `eb_acomp_*`; `eb.wa_passos` tem a0..a7 (desligados).
   - **Por que antes:** a 005 redefine `eb.wa_entrada` e `eb.regua_tick`. Depois do merge, trocar a URL do nó para a `main` e deixar o nó 005
     no workflow de vez; senão uma reexecução dele volta essas funções às versões da 003 e a Bia e os lembretes param sem erro.
2. **Banco: ligar.**
   - `select eb.acomp_lancar();` grava `acomp_desde` = agora e `acomp_vendendo = true`. Anotar o retorno.
     (A régua `downsell_ficha` só trata como acompanhamento a oferta com produto `acomp`/`acompanhamento`/`bia`; quem viu o Sob Medida no site antigo
     neste intervalo continua recebendo o downsell certo.)
   - `update eb.wa_textos set liberado = true where chave in ('eb_acomp_boas_vindas', 'eb_acomp_lembrete', 'eb_acomp_oferta');` (os 3 aprovados).
   - `chatwoot_hook_token` = token novo, aleatório (a linha já existe vazia depois da 005).
3. **Cakto** (feito em 22/12): produto **Acelerador Bumbum Cheio** `8a20c2b8-1fbb-4fab-af35-942ae815e624`, ofertas `qtkoksn` R$ 97 (upsell, até 12x) e
   `tfjsxbn` R$ 47 (downsell, até 9x). Já nos 2 webhooks; o n8n "Escola · Cakto → vendas" mapeia `8a20c2b8` → `acomp` e `tfjsxbn` → `acompanhamento`.
   - **Parcelas no 1 clique:** o front segue o parcelamento da compra principal (até 12x), e a `tfjsxbn` aceita no máximo 9x. Quem pagou o front em
     10x/11x pode ter o 1 clique do downsell recusado. Testar no teste real (passo 9) e, se recusar, desligar "upsell segue o parcelamento".
4. **n8n "Escola · Pix na tela":** colar os 3 códigos de `docs/n8n-acompanhamento/pix-na-tela/` e publicar (o `ACOMP_DESDE` já está fixo em 22/12).
5. **n8n "Escola · WhatsApp entrada":** novo ramo, só depois de **publicar o workflow da Bia** (o Execute Workflow chama a versão publicada).
   - Quando `eb.wa_entrada` devolver `acomp`, chamar a Bia **uma execução por mensagem** (Execute Workflow com "Run once for each item", sem esperar):
     a Bia lê só o primeiro item (`$('Mensagem da aluna').first()`).
   - Passar `telefone`, `tipo`, `texto`, `payload`, `wamid`, `ramo` (o que a entrada já decidiu, ex. "sair").
   - "Separar mensagens e status": guardar a legenda da foto (`m.image.caption`) em `texto` (hoje ela se perde como `[image]`).
   - Espelho no Chatwoot (`g7QuFoq7whrUIp2Y`): buscar o contato pelos 8 últimos dígitos, como o handoff da Bia já faz. Sem isso, número de 12 dígitos
     vira contato duplicado e a passagem para a equipe não acha a conversa.
   - Testar primeiro com o número de teste.
   - **Atendente IA (ligada em 24/12):** a entrada já tem o filtro `Texto livre p/ atendente IA?`, que chama a atendente das compradoras.
     Ele já ignora `r.acomp`, então quem está no acompanhamento não recebe resposta dupla. O ramo novo da Bia sai do mesmo
     `Tratar mensagem (wa_entrada)` (que agora devolve `r` e `body`). Conferir no teste real que a aluna recebe só a resposta da Bia.
     Depois de lançar, `eb.config acomp_vendendo = true` também liga na atendente a frase que oferece a Bia (aprovada em 24/12).
6. **Chatwoot:**
   - criar as etiquetas e os atributos de contato;
   - criar o webhook de conta `https://n8n.automato.pro/webhook/eb-chatwoot?k=<token>` (conversation_created, message_created, conversation_status_changed);
   - publicar o workflow de triagem.
   - **Nunca** ligar agent bot ou AutomatoAgents na caixa 2. **Não salvar de novo** a caixa 2.
7. **Régua:** ligar os passos `acompanhamento` (WhatsApp) e trocar o `downsell_ficha` para `eb_acomp_oferta` (bloco "dia do lançamento" da 005).
8. **Site:** merge do PR #58 e deploy no Easypanel (`deployAppService sites/bumbum-biquini`). Conferir o `config.js` publicado e a página `/anamnese/`.
   Depois do merge: trocar a URL do nó 005 do workflow de migração para a `main` (passo 1) e reaplicar a 002 (painel) pelo mesmo workflow.
9. **Teste real com o número de teste:**
    - ficha → oferta → Pix de R$ 97 → acesso com a aba Bia liberada; recarregar a página com o Pix aberto (volta o Pix, não o vídeo);
    - "Oi Bia" → dia 0 → foto → "senti na coxa" → ramo coxa;
    - "meu joelho está doendo muito" → humano no Chatwoot (etiqueta e conversa aberta);
    - resolver a conversa → volta pro robô;
    - conferir em `eb.wa_envios` que a resposta da Bia ficou `enviado` (não `pendente`): é o registro que impede o robô de se calar.
    - Reembolsar o Pix pelo painel da Cakto e conferir que a Bia pausa e o app tira o acesso.

## Voltar atrás
Do mais rápido ao completo:
1. **Parar de vender:** `update eb.config set valor = 'false' where chave = 'acomp_vendendo'` e `CONFIG.anamnese.acomp.ativo = false` no site
   (volta para o complemento único Sob Medida/Barriga a R$ 67) + deploy. Os dois juntos: um sem o outro manda oferta e downsell que não combinam.
   **Não** limpar `acomp_desde`: isso tiraria a aba Bia de quem já pagou.
2. **Parar os lembretes:** `update eb.wa_passos set ativo = false where regua = 'acompanhamento'`.
3. **Parar o robô:** tirar o ramo `acomp` da entrada (as mensagens voltam a ir só pro Chatwoot) e despublicar a Bia e a triagem do Chatwoot;
   apagar o webhook de conta do Chatwoot.
4. **Cakto:** desativar as ofertas `qtkoksn` e `tfjsxbn`.
Quem já pagou continua com o direito: atender pelo Chatwoot.

## Decisões de 22/12 (tarde) e pendências futuras
- **Robô:** 34 ramos no classificador (textos aprovados pelo dono). A reserva por palavras-chave foi reescrita e testada nas 271 frases da simulação: deixa 1 sem ramo (a anterior deixava 169). O robô recebe a última mensagem da Bia como contexto (`eb.acomp_contexto`), então "sim"/"já" depois de "Já fez?" conta como fez. A legenda de foto/vídeo é classificada (depende da entrada mandar a legenda: passo 6). Áudio pede por escrito e só passa para a equipe no 2º.
- **Dia 0:** nada fica sem resposta. Sem a foto do dia 0, o robô pede a foto de novo (no máximo 1 vez a cada 3 h). Quem não tem ficha é mandada preencher no app e recebe os lembretes às 8h até preencher; depois disso, o horário segue a ficha.
- **1 clique no cartão:** a Cakto repete o parcelamento do front (`upsellInstallmentsFollowMain`, decisão do dono). A tela mostra o valor cheio + "no mesmo cartão e no mesmo parcelamento da sua compra".
- **Home do app:** quem viu a oferta da Bia e não comprou vê o card da Bia no lugar do Kit de R$ 97. O Kit continua em Protocolos.
- **Pendência futura (dono, 22/12):** vender mais dias de acompanhamento depois do dia 7. Hoje "quero continuar"/"quanto custa" cai em `pergunta`; quando houver preço e texto, criar o ramo `mais_dias` e a oferta.

## Decisões de 23/12 (VSL v3)

- **VSL v3** (`Drive 1HxDkcMa66gwpaAsPmga02inIhAkxFaiW`, 8:59, horizontal 16:9): `site/assets/video/acomp.mp4?v=3` (960×540, 24,9 MB,
  faststart) e poster. Em relação à v2, a única fala nova é aos 6:24: "Quando o acompanhamento termina, você não fica de mãos vazias"
  (antes: "no fim dos 21 dias"). Imagens trocadas aos ~4:53 (tela do app), 6:07 (praia) e 6:24 (legenda). O preço segue aos 5:50
  ("de R$ 497 por R$ 97"), então a página continua abrindo aos 350 s.
- **Acompanhamento volta a 7 dias** (o dono escolheu "7 de forma contida na página"). A revisão de 23/12 mostrou que a VSL v3 ainda diz "todo dia até
  o seu bumbum encher" (2:27, 6:07), "a qualquer hora" (5:24) e "daqui a 21 dias… alguém ao seu lado" (8:25); o dono decidiu manter a VSL e os 7 dias assim. Lembretes a1..a7; dia 4 e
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
  (espelho em `docs/n8n-acompanhamento/bia-robo.json`).
- **Pendência futura (dono, 22/12) volta a valer:** vender mais dias de acompanhamento depois do dia 7.
- A VSL (2:20) diz "minha clone pessoal, treinada por mim"; se perguntarem "é robô?", a resposta segue "Aqui é a equipe da Bia 💚".
