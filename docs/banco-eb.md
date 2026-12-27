# Banco `eb` · fonte da verdade da Escola

Postgres 17 no Easypanel, serviço **`sites/eb-db`** (sem porta pública; o n8n alcança por `sites_eb-db:5432`).
Banco `eb`, usuário `eb`. A senha fica no Easypanel e na credencial do n8n **`Postgres · Efeito Biquíni`**: nunca no repo.

Por que um banco próprio: o Pixel, o PostHog e a Utmify são de terceiros e cada um enxerga um pedaço. Aqui fica
**tudo**: cada evento do site, cada resposta do quiz, cada pedido da Cakto com todos os campos, cada abandono, cada
formulário, ligado à mesma pessoa. "Quando a conta cai você perde a mídia que pagou" (Ouro VTurb, p. 185-186):
a base continua sua. É daqui que sai a recuperação por dor (próxima etapa).

## Migrações

`db/migrations/001_eb.sql` (schema, funções, views, segmentos), `002_dash.sql` (consultas do `/dash`), `003_recuperacao.sql` (recuperação por WhatsApp, 15/12) `004_anamnese.sql` (ficha de anamnese obrigatória, 21/12), `005_acompanhamento.sql` (Bia e upsell, 25/12) e `006_upsell_vsl.sql` (upsell só VSL, 27/12).
Todas são **idempotentes** e se aplicam **em sequência 001 → 002 → 003 → 004 → 005 → 006** (a 001 refaz as views `seg_*`, por isso as apaga antes; testado 3 rodadas seguidas em banco limpo): rodar de novo só atualiza funções e views.

Para aplicar: workflow do n8n **`Escola · Migração do banco`** (`UyfMUJQFsreEchGM`, manual). Ele baixa os seis
arquivos do GitHub (hoje da `main`: uma migração nova só entra em produção depois do merge) (branch na URL dos nós "Baixar"), aplica e mostra a conferência (tabelas, views, config,
pedidos, alertas abertos). O nó Postgres do n8n estraga SQL com `$$`, por isso a migração passa por
`public.eb_exec(sql)` com o texto como parâmetro.

Testes: `db/tests/test_ingest.sql` roda dentro de uma transação desfeita (payloads no formato real da Cakto e do site).
`psql -d eb -f db/tests/test_ingest.sql` → `TODAS AS ASSERÇÕES OK`. `db/tests/test_regua.sql` (19 grupos: réguas, tetos, janela 24 h, A/B, `wa_humano`, dash) idem, com relógio simulado.

### 006 · upsell só VSL (27/12)
Liga com `select eb.vsl_lancar();` (grava `upsell_vsl_desde` = agora; 2ª chamada não muda a data). **Rollback completo = reverter o site E rodar `vsl_aplicar(false)`** (só um dos dois deixa a página e o banco em fluxos diferentes; quem comprou durante o fluxo novo nunca volta a ser trancada). Durante a migração a régua espera (`eb.config.migrando_desde`, no máximo 15 min). Desliga com `select eb.vsl_aplicar(false);` (devolve passos, textos e roteiro guardados em `upsell_vsl_antes` e volta a valer a ficha).
- **Acesso:** a régua `acesso` manda o e-mail `upsell_vsl_min` (15) minutos depois do front, para todas (WhatsApp só se o e-mail falhou ou não existe). Quem estava presa na ficha recebe na primeira rodada depois de ligar. O app abre antes se ela terminou o upsell (`upsell_fim`).
- **Réguas novas:** `video` (N1: comprou e não abriu a página), `bia_pix`, `bia_cartao` (pagamento da Bia que não passou). `downsell_ficha/d1_downsell` virou "Bia por R$ 47" para quem recusou.
- **WhatsApp e e-mail:** nunca no mesmo horário (`wa_passos.email_atraso`, `eb.email_quando`). O e-mail sempre vai, mesmo que ela tenha clicado ou respondido; só não vai se já comprou o que a mensagem vende, pediu reembolso, se descadastrou ou a oferta venceu. WhatsApp que falhou, não existe ou espera a Meta → e-mail na hora.
- **Templates novos** entram com `liberado = false` e saem só por e-mail; aprovou na Meta → `select eb.wa_ligar_novo('<chave>');` (sem chave: refaz os que já estão ligados).
- Teste: `db/tests/test_upsell_vsl.sql` e, com navegador, `tests/homolog-upsell.e2e.mjs`.

### 004 · ficha de anamnese obrigatória (21/12; desligada pela 006 em 27/12)
Liga com `anamnese_ativo = 'sim'` e `anamnese_desde = <data de corte>`. Compra do front depois do corte: **sem e-mail de acesso na compra** (`eb.ingest_order` marca `acesso_enviado_em`, mas não manda); a régua `ficha` manda o convite e os lembretes (2 h, D+1 10:00, D+3 10:00) até chegar a ficha (`eb.forms tipo='anamnese'`); a régua `liberado` manda o acesso (WhatsApp `eb_acesso` + e-mail) quando ela chega. Sem ficha, sem acesso (decisão de 21/12). Compras antes do corte: 1 convite (`convite`), app abre normal. Viu a oferta do complemento na ficha (R$ 67 e/ou o downsell) e não comprou: `downsell_ficha` em 90 min, com o preço de R$ 33,50.
Funções (definidas na **001**, para a 001 e a 003 nunca chamarem função inexistente; sem a config da 004 tudo devolve "desligado"): `eb.anamnese_desde()`, `eb.anamnese_fez(contact, email)` (casa também pelo `pedido` do link: ficha enviada com outro e-mail libera), `eb.ficha_obrigatoria(pedido)`, `eb.acesso_pela_ficha(pedido)` (front e order bump depois do corte não recebem o e-mail de acesso na compra), `eb.anamnese_status(email)` (ok | pendente | isenta | null), `eb.anamnese_info(email)` (situação + quiz, p/ o Escola · Acesso).
Régua (revisão de 21/12): a régua `compra` de quem comprou depois do corte **só começa quando a ficha chega** (t0 = hora da ficha; antes disso nada de oferta, D4, D5…). `liberado` sai 1x por pedido, para o contato da compra, e vai na frente das outras réguas; passo pulado não ocupa a vaga de "1 mensagem por pessoa por rodada"; `convite` vai por último, no máx. 40 por rodada, 08–22h. Opt-out de e-mail ("Sair") não barra os avisos essenciais (`eb.email_suprimido`). `downsell_ficha`: 1 por pessoa por dia.
**Pré-requisito:** `wa_modo = 'producao'` (o acesso depois da ficha sai pela régua). **Desligar a ficha** (`anamnese_ativo = 'nao'`) deixa sem acesso quem comprou depois do corte e não fez a ficha: libere com `update eb.orders set acesso_enviado_em = null where produto = 'front' and status = 'paid' and coalesce(pago_em, criado_em) >= '<data de corte>' and not eb.anamnese_fez(contact_id, email);` (a conciliação manda o e-mail de acesso).
**Ligar o WhatsApp** quando `eb_anamnese`, `eb_anamnese_lembrete`, `eb_anamnese_convite` e `eb_downsell_ficha` estiverem APPROVED: `update eb.wa_passos set whatsapp = true where regua in ('ficha', 'downsell_ficha'); update eb.wa_passos set ativo = true where regua = 'convite' and passo = 'c2_convite_wa';` (até lá os passos saem só por e-mail). Teste: `db/tests/test_anamnese.sql`.

## Tabelas

| tabela | o que guarda |
|---|---|
| `config` | `cakto_secret`, `pixel_id`, `test_event_code`, `graph_version` (v27.0), `dash_token`, `emails_teste`, `site_url`, `app_url` |
| `produtos` | id do produto na Cakto → slug do funil (front, acelerador, lista, barriga, cha, combo, lisinho, cadeira, dupla, vespera). `eb.produto_slug(produto)` resolve pelo id ou pelo nome; **null = não é da Escola** (a conta da Cakto tem produtos de outro negócio): a conciliação ignora e o webhook grava `desconhecido`, sem Purchase e sem e-mail de acesso |
| `visitors` | 1 linha por `visitor_id` (cookie `eb_vid`). **First-touch imutável** (`ft_*`: utm, fbclid, campanha/conjunto/anúncio, landing, referrer) e last-touch (`lt_*`, vazio nunca apaga). fbp/fbc, IP, UA, braço, ângulo, `is_bot`, `contact_id` |
| `events` | **todo** evento do site, append-only (dedupe por `event_id`), com props em jsonb |
| `quiz` | 1 linha por visitante: respostas, `nome` (só aqui), `dor_principal`, `dores[]`, última etapa, completou |
| `contacts` + `contact_visitors` | a pessoa (e-mail, telefone E.164, nome) e todos os aparelhos/visitantes dela |
| `orders` | 1 linha por pedido da Cakto: status, `parent_order`, `offer_type`, `valor_venda` (sem a taxa do comprador), `net` (comissão do produtor), taxas, parcelas, cupom, motivo/categoria da recusa, motivo do reembolso, **copia-e-cola e vencimento do Pix**, bandeira/final do cartão, UTMs, `sck`→`visitor_id`, fbc/fbp, datas, `acesso_enviado_em`, `is_test` |
| `order_events` | webhook cru (dedupe por pedido + evento + hash do corpo). Parcelamento Inteligente fica só aqui |
| `checkout_abandonments` | abandono com `visitor_id` tirado do `sck` da `checkoutUrl` |
| `forms` | ficha de garantia, chat do upsell, relatos, lead, opt-in |
| `capi_log` | cada envio à Meta: ok, status, `events_received`, `fbtrace_id`, erro |
| `alerts` | o que precisa de olho (aparece no `/dash`): webhook com secret errado, venda recuperada pela conciliação, CAPI recusando, e-mail de acesso que falhou, disputa, chargeback, parcela atrasada, workflow que quebrou |
| `sync_runs` | cada rodada da conciliação |

Sem CPF e sem endereço (minimização, LGPD).

**Recuperação por WhatsApp (003):** `wa_passos` (régua × passo × quando × template × oferta), `wa_textos` (copy e botões de cada template; `variante_de` marca o gancho B), `wa_respostas` (resposta automática por gatilho), `dor_textos` (cena/consequência/desejo por dor), `wa_envios` (cada mensagem: variante, grupo, status, custo, wamid), `wa_supressoes` (opt-out, número sem WhatsApp, reembolso), `wa_humano` (número atendido à mão no Chatwoot, 7 dias), `wa_qualidade` (nota/limite do número, 1x/dia), `wa_cliques` (`/r/<id>`). `contacts.wa_variante` guarda o braço do teste A × B. `contacts.wa_objecao`/`wa_objecoes` guardam a última objeção tocada e a lista em ordem; `wa_envios.objecao`/`origem_regua` marcam a resposta da conversa e a régua de onde veio o toque; `wa_respostas.objecao`/`espera` dizem o que é objeção rastreada e se leva pausa (`wa_espera_resposta`). Views: `v_wa_vendas` (vendas atribuídas por `src=wa_*` ou clique em 7 dias, com variante/grupo), `v_wa_ab`. `v_wa_objecoes` (uma linha por resposta de objeção, com clique, vendas e receita), `v_wa_conversao` (uma linha por envio: pagou o pedido do Pix/cartão depois, comprou em até 7 dias com ou sem clique, último toque antes da compra). Config: `wa_modo` (`desligado|dry_run|teste|producao`), `wa_janela`, `wa_teto_a/b`, `wa_audio_*`, `wa_video_prova`, `wa_verify_token`, `wa_app_secret`, `wa_custo_*`. O evento de captura A/B (`captura`) é copiado pelo `ingest_events` para `props.captura`.
**E-mail da régua (003, 16/12):** copy própria em `wa_textos.email_titulo/email_corpo/email_cta/email_ajuda/email_oferta` (B herda do A, título próprio); `wa_passos.email` (false = sem e-mail; `b1_acesso`); link próprio do e-mail (`wa_links.canal='email'`, `wa_envios.email_link_id/email_clicou_em`, `src=em_…`); `eb.wa_email_json(template, vars, link, envio)` monta o e-mail e `eb.email_html(jsonb)` o HTML (escape em tudo). `v_wa_vendas.canal` separa whatsapp × email. Config `wa_numero_ajuda`/`wa_ajuda_texto` (link `wa.me` de ajuda), `wa_img_prova_video` (quadro do vídeo no e-mail do `eb_prova`).

**Troca de número (003, 16/12):** a recuperação saiu do +55 31 95348-4636 (BM 3, phone `1539985175859820`, templates na conta `1145561491513075`) para o **+55 31 93621-0426** (BM Automato, phone `1437669646105585`, templates na conta `1814913213566340`). A migração troca `wa_phone_id`, `wa_waba_id`, `wa_numero_ajuda`, `chatwoot_inbox` (1→2) e `chatwoot_webhook` com `update … where valor=<antigo>` (não pisa em ajuste manual). Régua e entrada leem o `phone_id` do banco: a próxima troca é só no banco. Os botões de `eb_pix_pendente` mudaram de ordem (QUICK_REPLY "Já paguei" primeiro), igual ao template criado na conta nova.

## Funções (o n8n só chama)

| função | chamada por | faz |
|---|---|---|
| `eb.ingest_events(lote, ip, ua)` | `Escola · Coletor de eventos` | grava eventos, visitante, quiz; marca robô (faixas de IP da Meta, UA de robô/headless); devolve os eventos prontos para a CAPI (sem robô) |
| `eb.ingest_cakto(corpo)` | `Escola · Cakto → vendas + banco` | confere o secret; grava cru e normalizado; abandono com `sck`; devolve o que fazer (Purchase, e-mail de acesso) |
| `eb.ingest_order(pedido, evento, origem)` | as duas acima | upsert do pedido; Purchase e e-mail de acesso **1x por pedido** |
| `eb.utm_id(texto)` / `eb.utm_nome(texto)` | `ingest_events`, painel | UTM no padrão Utmify (`nome|id`): o id do Meta depois do último `|` (só dígitos, 5+) e o nome sem ele. Preenche `ft_/lt_campaign_id` (de `utm_campaign`), `adset_id` (de `utm_medium`) e `ad_id` (de `utm_content`) quando o site não manda o id separado; a migração completa os visitantes antigos |
| `eb.conciliar({results})` | `Escola · Conciliação Cakto` (30 em 30 min) | importa o que o webhook perdeu e corrige status; alerta |
| `eb.ingest_form(dados)` | `Escola · Lead, WhatsApp e relatos` | formulário ligado à pessoa |
| `eb.log_capi`, `eb.log_capi_lote`, `eb.acesso_falhou` | `Escola · Ações de venda`, coletor | resultado da Meta e do SES |
| `eb.dash_api({token,q,de,ate,email})` | `Escola · Painel` | confere o token e roda só consultas fixas (`resumo`, `funil` com telas do quiz por id, onde param e tempo por tela, `respostas` com cada opção × oferta/checkout/compra, `receita`, `segmentos`, `cliente`, `alertas`) |
| `eb.regua_tick()` | `Escola · Régua WhatsApp` (5 min) | decide quem recebe o quê (janela, teto, supressão, variante) e devolve a lista de envios + eventos do PostHog |
| `eb.wa_resultado`, `eb.wa_status`, `eb.wa_entrada` | régua e `Escola · WhatsApp entrada` | resultado do envio, status da Meta, mensagem recebida → ações (respostas automáticas, `repassar` ao Chatwoot) |
| `eb.r_resolver(json)` | `Escola · Redirecionador /r/id` | conta o clique (ignora prévia e robô) e devolve o destino do checkout |
| `eb.wa_qualidade_salvar`, `eb.wa_humano`, `eb.wa_bucket(contato)` | qualidade diária, Chatwoot, sorteio A/B | nota do número; número atendido à mão; braço A/B fixo por pessoa |
| `eb.dash_recuperacao(de, ate, testes)` | `eb.dash_api` (`q=recuperacao`) | régua × passo, taxa de resposta por template (`templates`, `botoes`), objeções (`objecoes`, `nao_escolheu`), ganchos A × B, número, supressões, falhas, captura A/B |
| `eb.alerta(origem, tipo, detalhe, severidade)` | todos, inclusive `Escola · Alertas de erro` | linha em `alerts` |

**Valor do Purchase = valor pago sem a taxa do comprador** (decisão do dono): `amount − charged_fees` no webhook;
na API de pedidos (que não traz `charged_fees`) `baseAmount − discount`.

**Compras de teste:** e-mails que batem com `config.emails_teste` (hoje `%mateusferrao%`) viram `is_test`. A view
`v_visitantes_teste` junta os visitantes de teste: ligados a pedido ou abandono de teste, a contato com e-mail de teste ou que
entraram com `?utm_source=teste`. O painel deixa tudo isso fora por padrão; o botão **🧪 Testes** do `/dash`
(`eb.dash(..., p_testes => true)`, `?testes=1` na API) inclui. Os segmentos de recuperação (`seg_*`) nunca incluem testes.

**Histórico anterior ao coletor (importado em 14/12):** o `/eb-collect` entrou no ar em 14/12 às 16:50. Os eventos de 13/12
até esse horário existiam só no PostHog e foram copiados para `eb.events` pela própria `eb.ingest_events` (2.418 eventos,
58 de robô; `funnel_version = 'posthog-import'`, `capi = false`: nada foi reenviado à Meta). O `event_id` é o mesmo do site,
então reimportar não duplica. O workflow temporário da importação foi arquivado.

## Views

- `v_quiz`, `v_cliente_360` (pessoa + dor + pedidos + bruto/líquido + abandonos), `v_funil_diario`, `v_receita_diaria`,
  `v_reembolso_por_dia`, `v_saude` (último webhook, última conciliação, erros CAPI, % robô).
- **Segmentos para a recuperação** (cada linha com nome, contato, `dor_principal` e o que falta):
  `seg_pix_pendente` (com copia-e-cola e vencimento), `seg_cartao_recusado` (motivo e categoria),
  `seg_checkout_abandonado`, `seg_comprou_sem_upsell`, `seg_reembolsou`.

## Consultas úteis

```sql
select * from eb.v_saude;
select * from eb.alerts where resolvido_em is null order by criado_em desc;
select dor_principal, count(*) from eb.quiz where completou group by 1 order by 2 desc;
select * from eb.seg_pix_pendente;
update eb.alerts set resolvido_em = now() where id = <id>;   -- marcar alerta como visto
```

## Retenção (definida pelo dono em 14/12)

Eventos e quiz sem compra nem contato: 24 meses (limpar com `delete from eb.events where ts < now() - interval '24 months'`; ainda manual, o primeiro dado elegível vence em 12/2028).
Pessoas e pedidos: enquanto houver obrigação legal/fiscal ou até pedido de exclusão (ver `site/legal/privacidade.html`).
Backup: **ainda não ligado**. Ligar o backup diário do serviço `eb-db` no Easypanel (PENDENCIAS).
