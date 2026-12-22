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
3. **Cakto:**
   - renomear o produto lista para "Acompanhamento com a Bia";
   - **o produto acelerador** também vende o Sob Medida de R$ 67 (ofertas 46iuyhf/p6iomc3: app, chat /upsell, régua de compra b2–b4). Só renomear depois da decisão do dono sobre o Sob Medida;
   - conferir que a oferta 4dks4u3 custa R$ 97 e a x7tv2b3 custa R$ 47;
   - capa nova: foto 01, quadrada.
4. **n8n "Escola · Pix na tela":** colar os 3 códigos de `docs/n8n-acompanhamento/pix-na-tela/`, trocar `ACOMP_DESDE` (info.js e prep.js) pelo valor do passo 2, e publicar.
5. **n8n "Escola · Acesso ao app":** a consulta dos brindes passa a somar `eb.acomp_produtos($1)` aos produtos.
   - **Os passos 4, 5 e 9 vão juntos.** Site sem o código do Pix: todo Pix cai no checkout. Site sem o passo 5: a compradora continua vendo a oferta e a aba Bia fica trancada.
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
