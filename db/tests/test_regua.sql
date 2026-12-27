-- Teste da régua de recuperação (rodar num banco DESCARTÁVEL com 001, 002 e 003 aplicados):
--   psql -d eb_teste -v ON_ERROR_STOP=1 -f db/migrations/001_eb.sql -f db/migrations/002_dash.sql \
--        -f db/migrations/003_recuperacao.sql -f db/tests/test_regua.sql
-- Tudo dentro de uma transação desfeita no fim. O relógio é simulado (eb.regua_tick(p_agora)).
-- Telefones fictícios (DDD 11/21/31, 9 + 8 dígitos). Payloads no formato do webhook da Cakto.
\set ON_ERROR_STOP 1
begin;
update eb.config set valor = 'segredo-teste' where chave = 'cakto_secret';
update eb.config set valor = '%@teste.invalid' where chave = 'emails_teste';
update eb.config set valor = 'dry_run' where chave = 'wa_modo';
update eb.config set valor = '5521977776666' where chave = 'telefones_teste';
update eb.config set valor = 'https://escoladobumbum.com.br' where chave = 'site_url';

create temp table t_base as   -- ontem 10:00 em São Paulo
select (((now() at time zone 'America/Sao_Paulo')::date - 1) + time '10:00') at time zone 'America/Sao_Paulo' b0;

create or replace function pg_temp.at(p interval) returns timestamptz language sql stable as $$ select b0 + p from t_base $$;
create or replace function pg_temp.iso(p interval) returns text language sql stable as
$$ select to_char(pg_temp.at(p) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') $$;
create or replace function pg_temp.cakto(ev text, d jsonb) returns jsonb language sql as
$$ select eb.ingest_cakto(jsonb_build_object('secret', 'segredo-teste', 'event', ev, 'data', d)) $$;
create or replace function pg_temp.env(p_email text, p_passo text) returns eb.wa_envios language sql stable as $$
  select w.* from eb.wa_envios w join eb.contacts c using (contact_id) where c.email = p_email and w.passo = p_passo order by w.id desc limit 1
$$;
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FALHOU: %', msg; end if; end $$;
-- 18/12: a migração liga uma vez a fase 3 + D5 (templates aprovados). Confere e volta ao estado da semente p/ testar a mecânica passo a passo.
select pg_temp.ok((select ativo from eb.wa_passos where regua = 'compra' and passo = 'b1b_bumps') and eb.cfg('wa_presente_final') = 'lisinho'
                  and (select template from eb.wa_passos where regua = 'compra' and passo = 'b6_kit') = 'eb_kit5'
                  and (select whatsapp from eb.wa_passos where regua = 'compra' and passo = 'b4b_erros') and eb.cfg('fase3_ligada_em') <> '',
                  '0) migração ligou D1 da Dupla, Kit 5, presente Lisinho e WhatsApp do D5 (uma vez)');
update eb.wa_passos set ativo = false where regua = 'compra' and passo = 'b1b_bumps';
update eb.wa_passos set template = 'eb_kit' where regua = 'compra' and passo = 'b6_kit';
update eb.config set valor = 'cha' where chave = 'wa_presente_final';
update eb.wa_passos set whatsapp = false where regua = 'compra' and passo = 'b4b_erros';
-- 20/12: a migração libera uma vez os 10 eb_v2_* aprovados (os 6 de "metade" não). Confere e volta a desligar p/ o resto do teste.
select pg_temp.ok((select count(*) from eb.wa_textos where chave like 'eb\_v2\_%' and liberado) = 10
                  and not exists (select 1 from eb.wa_textos where chave like 'eb\_v2\_metade%' and (liberado or substitui is not null))
                  and (select count(*) from eb.wa_textos where (chave like 'eb\_v3\_%' or chave like 'eb\_v4\_%') and liberado) = 10
                  and not exists (select 1 from eb.wa_textos where (chave like 'eb\_v3\_metade\_lisinho%' or chave like 'eb\_v3\_metade\_shot%') and liberado)
                  and eb.cfg('v2_liberado_em') <> '' and eb.cfg('precos_var_liberado_em') <> '',
                  '0) migração liberou os 10 eb_v2_* e os 10 de preço em variável (uma vez); v2 de metade e v3 de presente seguem desligados');
update eb.wa_textos set liberado = false where chave like 'eb\_v2\_%' or chave like 'eb\_v3\_%' or chave like 'eb\_v4\_%';
-- 19/12 (front a R$ 37): oferta do front em eb.config; o passo final ("metade") segue no WhatsApp e no e-mail.
select pg_temp.ok(eb.cfg('front37_em') <> '' and eb.cfg('front37_wa_em') <> '' and eb.cfg('front_oferta') = '6qqyuyb'
                  and not exists (select 1 from eb.wa_passos where template = 'eb_metade' and (not whatsapp or not ativo or not email))
                  and (select count(*) from eb.wa_passos where template = 'eb_metade') = 4,
                  '0) front a R$ 37: os 4 passos finais ativos, no WhatsApp e no e-mail');

-- ---------- pessoas ----------
-- Luana: fez o quiz (dor luz), viu o popup de 50%, deixou o WhatsApp no fim do quiz (braço A)
select eb.ingest_events(jsonb_build_object('events', jsonb_build_array(
  jsonb_build_object('event_id', 'rt-l1', 'name', 'page_view', 'ts', extract(epoch from pg_temp.at('-1 min')) * 1000, 'visitor_id', 'vis-luana-0001', 'page', 'quiz',
    'attribution', jsonb_build_object('utm_source', 'FB', 'utm_campaign', 'camp|1202', 'utm_medium', 'cj|1203', 'utm_content', 'ad|1204', 'utm_term', 'Instagram_Reels')),
  jsonb_build_object('event_id', 'rt-l2', 'name', 'quiz_complete', 'ts', extract(epoch from pg_temp.at('0 min')) * 1000, 'visitor_id', 'vis-luana-0001', 'page', 'quiz',
    'attribution', '{}'::jsonb, 'props', jsonb_build_object('dor', 'luz', 'dores', jsonb_build_array('luz')), 'private', jsonb_build_object('nome', 'luana')),
  jsonb_build_object('event_id', 'rt-l3', 'name', 'exit_offer_view', 'ts', extract(epoch from pg_temp.at('2 min')) * 1000, 'visitor_id', 'vis-luana-0001', 'page', 'oferta', 'attribution', '{}'::jsonb)
)), '200.1.1.1', 'Mozilla/5.0 (iPhone)');
select eb.ingest_form(jsonb_build_object('tipo', 'lead', 'source', 'quiz', 'phone', '11987650001', 'nome', 'Luana', 'visitor_id', 'vis-luana-0001'));
update eb.forms set recebido_em = pg_temp.at('0 min') where nome = 'Luana';
update eb.contacts set email = 'luana@exemplo.com' where telefone = '5511987650001';

-- Paula: gerou Pix às 10:00 (sem quiz)
select pg_temp.cakto('pix_gerado', jsonb_build_object('id', 'rt-pix-1', 'customer', jsonb_build_object('name', 'Paula Souza', 'email', 'paula@exemplo.com', 'phone', '5521987650002'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'waiting_payment', 'paymentMethod', 'pix', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('0 min'), 'pix', jsonb_build_object('qrCode', '000201PIXDAPAULA')));

-- Ana: abandonou o checkout às 22:30 de ontem
select pg_temp.cakto('checkout_abandonment', jsonb_build_object('offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'customerName', 'Ana', 'customerEmail', 'ana@exemplo.com', 'customerCellphone', '(31) 98765-0003', 'createdAt', pg_temp.iso('12 hours 30 min')));

-- Bia (compradora): pagou o front no Pix às 10:00
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-comp-1', 'customer', jsonb_build_object('name', 'Beatriz Lima', 'email', 'beatriz@exemplo.com', 'phone', '5511987650004'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('0 min'), 'paidAt', pg_temp.iso('0 min')));

-- Inês: telefone inválido (sequência repetida); Tati: pedido de teste com telefone que não é de teste
select eb.ingest_form(jsonb_build_object('tipo', 'lead', 'source', 'quiz', 'phone', '11999999999', 'nome', 'Inês', 'email', 'ines@exemplo.com'));
select pg_temp.cakto('purchase_refused', jsonb_build_object('id', 'rt-tst-1', 'customer', jsonb_build_object('name', 'Tati', 'email', 'tati@teste.invalid', 'phone', '5511987650005'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'status', 'refused', 'paymentMethod', 'credit_card', 'amount', 37, 'createdAt', pg_temp.iso('0 min')));
update eb.forms set recebido_em = pg_temp.at('0 min') where nome = 'Inês';

-- ---------- 1) +2 min: nada ainda ----------
select pg_temp.ok((select coalesce(array_agg(x->>'passo'), '{}') from jsonb_array_elements(eb.regua_tick(pg_temp.at('2 min'))->'envios') x) = '{b1_acesso}',
  '+2 min: só o acesso da compradora (Pix vence no +3)');

-- ---------- 2) +5 min: Pix (utilidade, com o código) e o acesso da compradora ----------
create temp table r5 as select eb.regua_tick(pg_temp.at('5 min')) r;
select pg_temp.ok((pg_temp.env('paula@exemplo.com', 'p1_pix')).status = 'dry_run', 'Pix: passo 1 reservado em dry_run');
select pg_temp.ok((pg_temp.env('paula@exemplo.com', 'p1_pix')).payload::text like '%000201PIXDAPAULA%', 'Pix: copia-e-cola na mensagem');
select pg_temp.ok((pg_temp.env('paula@exemplo.com', 'p1_pix')).categoria = 'utility', 'Pix: template de utilidade');
select pg_temp.ok(coalesce((pg_temp.env('beatriz@exemplo.com', 'b1_acesso')).grupo, (pg_temp.env('beatriz@exemplo.com', 'b1_acesso')).template) = 'eb_acesso', 'compradora: acesso');
select pg_temp.ok((select count(*) from eb.wa_envios w join eb.contacts c using (contact_id) where c.email = 'tati@teste.invalid') = 0, 'pedido de teste fora');
select pg_temp.ok((select (x->>'enviar')::boolean from r5, jsonb_array_elements(r->'envios') x limit 1) = false, 'dry_run não manda enviar');
select pg_temp.ok((select r->'posthog'->>'api_key' from r5) like 'phc_%', 'lote do PostHog com a chave');
select pg_temp.ok(exists (select 1 from eb.events where name = 'wa_scheduled' and visitor_id is not distinct from (pg_temp.env('paula@exemplo.com', 'p1_pix')).visitor_id), 'jornada: wa_scheduled');

-- ---------- 3) +25 min: lead do quiz (1ª mensagem com a cena da dor dela) ; inválido pula ----------
select eb.regua_tick(pg_temp.at('25 min'));
select pg_temp.ok(coalesce((pg_temp.env('luana@exemplo.com', 'p1_quebra')).grupo, (pg_temp.env('luana@exemplo.com', 'p1_quebra')).template) = 'eb_quebra_1', 'lead: 1ª mensagem = eb_quebra_1');
select pg_temp.ok((pg_temp.env('luana@exemplo.com', 'p1_quebra')).payload::text like '%apagar a luz%', 'lead: cena da dor luz');
select pg_temp.ok((pg_temp.env('luana@exemplo.com', 'p1_quebra')).payload::text like '%Luana%', 'lead: nome');
select pg_temp.ok((pg_temp.env('ines@exemplo.com', 'p1_quebra')).motivo is null and (pg_temp.env('ines@exemplo.com', 'p1_quebra')).tipo = 'email'
                  and (pg_temp.env('ines@exemplo.com', 'p1_quebra')).telefone is null and (pg_temp.env('ines@exemplo.com', 'p1_quebra')).email_status = 'dry_run' is not true
                  and (pg_temp.env('ines@exemplo.com', 'p1_quebra')).email_link_id is not null, 'telefone inválido com e-mail: o passo sai só por e-mail, na hora');
select pg_temp.ok(eb.fone_valido('5531987650003') and not eb.fone_valido('5520987650003') and not eb.fone_valido('553187650003'), 'validação do servidor');
select pg_temp.ok(eb.fone_wa('553187650003') = '5531987650003', 'wa_id sem o 9 volta com o 9');

-- ---------- 4) +45 min: quebra do Pix (sem toque) ; +35 min a compradora que pagou no Pix e não viu o chat ----------
select eb.regua_tick(pg_temp.at('45 min'));
select pg_temp.ok(coalesce((pg_temp.env('paula@exemplo.com', 'p2_quebra')).grupo, (pg_temp.env('paula@exemplo.com', 'p2_quebra')).template) = 'eb_quebra_2', 'Pix: quebra-padrão no +40');
select pg_temp.ok(coalesce((pg_temp.env('beatriz@exemplo.com', 'b2_plano')).grupo, (pg_temp.env('beatriz@exemplo.com', 'b2_plano')).template) = 'eb_falta_plano', 'compradora Pix sem chat: falta o plano');
select pg_temp.ok((select destino from eb.wa_links where id = (pg_temp.env('beatriz@exemplo.com', 'b2_plano')).link_id) like '%/upsell/?email=beatriz%40exemplo.com%', 'link do /upsell/ com e-mail');

-- ---------- 4b) abandono às 22:30 → reação a ação recente: a 1ª mensagem sai às 22:45, mesmo fora da janela 08–22h ----------
select eb.regua_tick(pg_temp.at('12 hours 45 min'));
select pg_temp.ok(coalesce((pg_temp.env('ana@exemplo.com', 'p1_quebra')).grupo, (pg_temp.env('ana@exemplo.com', 'p1_quebra')).template) = 'eb_quebra_1', 'abandono 22:30: 1ª mensagem sai às 22:45 (reação a ação recente ignora a janela)');
select pg_temp.ok(eb.local(eb.wa_na_janela(pg_temp.at('12 hours 45 min')))::time = '08:00', 'janela: 22:45 → 8:00');
select eb.regua_tick(pg_temp.at('23 hours 5 min'));
select pg_temp.ok(coalesce((pg_temp.env('ana@exemplo.com', 'p1_quebra')).grupo, (pg_temp.env('ana@exemplo.com', 'p1_quebra')).template) = 'eb_quebra_1', 'abandono: continua com a mesma 1ª mensagem (sem duplicar)');
select pg_temp.ok((pg_temp.env('ana@exemplo.com', 'p1_quebra')).payload::text like '%Seu ritual ficou separado%', 'abandono: contexto certo');

-- os testes 5-8 conferem o texto das respostas: sem áudio (o grupo 19 testa com áudio)
create temp table cfg_audio as select chave, valor from eb.config where chave like 'wa\_audio\_%';
update eb.config set valor = '' where chave like 'wa\_audio\_%';

-- ---------- 5) Paula toca "Pode falar": respostas automáticas e conversa aberta ----------
create temp table ent as select eb.wa_entrada(jsonb_build_object('telefone', '552187650002', 'wamid', 'wamid.in.1', 'tipo', 'button',
  'payload', 'falar:' || (pg_temp.env('paula@exemplo.com', 'p2_quebra')).id, 'texto', 'Pode falar', 'origem', 'meta')) r;
update eb.wa_entrada set recebido_em = pg_temp.at('50 min') where wamid = 'wamid.in.1';
select pg_temp.ok((select r->'acoes'->0->'mensagens'->0->>'type' from ent) = 'interactive', '"Pode falar" → lista de dúvidas (sem áudio configurado)');
select pg_temp.ok((pg_temp.env('paula@exemplo.com', 'p2_quebra')).respondeu_em is not null, 'toque registrado no envio');
select pg_temp.ok(exists (select 1 from eb.events where name = 'wa_reply' and props->>'gatilho' = 'falar'), 'jornada: wa_reply');
create temp table ent2 as select eb.wa_entrada(jsonb_build_object('telefone', '5521987650002', 'wamid', 'wamid.in.2', 'tipo', 'interactive', 'payload', 'preco', 'origem', 'meta')) r;
select pg_temp.ok((select r->'acoes'->0->'mensagens'->0->'text'->>'body' from ent2) like '%R$ 1,76 por dia%', 'objeção preço: preço por dia do preço cheio');
select pg_temp.ok((select r->'acoes'->0->'mensagens'->0->'text'->>'body' from ent2) like '%/r/%', 'objeção preço: link rastreado');
select pg_temp.ok(eb.wa_entrada(jsonb_build_object('telefone', '5521987650002', 'wamid', 'wamid.in.2', 'payload', 'preco'))->>'repetido' = 'true', 'mesma mensagem 2x não responde 2x');

-- conversa aberta: o D1 19h sai como mensagem livre (grátis), não template
update eb.wa_entrada set recebido_em = pg_temp.at('1 day 8 hours') where wamid = 'wamid.in.2';
select eb.regua_tick(pg_temp.at('1 day 9 hours 5 min'));
select pg_temp.ok((pg_temp.env('paula@exemplo.com', 'p3_link_novo')).tipo = 'sessao', 'conversa aberta: passo vira mensagem livre');
select pg_temp.ok((pg_temp.env('paula@exemplo.com', 'p3_link_novo')).custo = 0, 'mensagem livre não custa');
-- mensagem livre: link + respostas rápidas = botões de RESPOSTA (opções só pelo botão), link no fim do corpo, SEM rodapé; só link = cta_url
select pg_temp.ok((select jsonb_array_length(payload->'mensagens') from eb.wa_envios where id = (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).id) = 1, 'mensagem livre: 1 mensagem só (a régua manda mensagens[0])');
select pg_temp.ok((select payload->'mensagens'->0->'interactive'->>'type' from eb.wa_envios where id = (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).id) = 'button', 'mensagem livre: opções viram botões de resposta');
select pg_temp.ok((select payload->'mensagens'->0->'interactive'->'body'->>'text' from eb.wa_envios where id = (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).id) like '%/r/%', 'mensagem livre: link rastreado no fim do corpo');
select pg_temp.ok((select payload->'mensagens'->0->'interactive'->'footer' is null from eb.wa_envios where id = (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).id), 'mensagem livre: sem rodapé');
select pg_temp.ok((select exists (select 1 from jsonb_array_elements(payload->'mensagens'->0->'interactive'->'action'->'buttons') b where b->'reply'->>'id' like 'sair:%')
                   from eb.wa_envios where id = (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).id), 'mensagem livre: "Não quero receber" sempre é botão');
select pg_temp.ok((eb.wa_sessao_json((select t from eb.wa_textos t where chave = 'eb_acesso'), array['Ana', 'x'], 'https://x/r/abc', 7))->0->'interactive'->>'type' = 'cta_url'
                  and (eb.wa_sessao_json((select t from eb.wa_textos t where chave = 'eb_acesso'), array['Ana', 'x'], 'https://x/r/abc', 7))->0->'interactive' ? 'footer' = false, 'só link: botão de link, sem rodapé');
select pg_temp.ok(not exists (select 1 from eb.wa_textos t where t.categoria is not null and t.botoes @> '[{"tipo":"url"}]' and jsonb_array_length(eb.wa_sessao_json(t, array['Ana','a','b','c','d'], 'https://escoladobumbum.com.br/r/abcdef1234', 7)) <> 1), 'todos os templates com link geram 1 mensagem livre');
select pg_temp.ok((eb.wa_sessao_json((select t from eb.wa_textos t where chave = 'eb_quebra_2'), array['Ana','x','y','z'], null, 7))->0->'interactive'->>'type' = 'button', 'só respostas rápidas: botões de resposta');
select pg_temp.ok((eb.wa_sessao_json((select t from eb.wa_textos t where chave = 'eb_quebra_2'), array['Ana','x','y','z'], null, 7))->0->'interactive'->'action'->'buttons'->0->'reply'->>'id' = 'falar:7', 'botão de resposta leva gatilho:envio');
-- foto/vídeo do cabeçalho do template também vai na mensagem livre (16/12)
select pg_temp.ok((eb.wa_sessao_json((select t from eb.wa_textos t where chave = 'eb_link_novo_fotob'), array['Ana'], 'https://x/r/abc', 7))->0->'interactive'->'header'
                  = jsonb_build_object('type', 'image', 'image', jsonb_build_object('link', eb.cfg('wa_img_prova'))), 'mensagem livre: foto do cabeçalho vai junto');
select pg_temp.ok((eb.wa_sessao_json((select t from eb.wa_textos t where chave = 'eb_prova'), array['Ana', 'x'], 'https://x/r/abc', 7))->0->'interactive'->'header'
                  = jsonb_build_object('type', 'video', 'video', jsonb_build_object('link', eb.cfg('wa_video_prova'))), 'mensagem livre: vídeo do cabeçalho vai junto');
select pg_temp.ok(not ((eb.wa_sessao_json((select t from eb.wa_textos t where chave = 'eb_acesso'), array['Ana', 'x'], 'https://x/r/abc', 7))->0->'interactive' ? 'header'), 'mensagem livre sem mídia: sem cabeçalho');
select pg_temp.ok(not exists (select 1 from eb.wa_textos t where t.header in ('image', 'video')
                    and (eb.wa_sessao_json(t, array['Ana','a','b','c','d'], 'https://x/r/abc', 7))->0 #>> '{interactive,header,type}' is distinct from t.header), 'todo template com mídia leva a mídia na mensagem livre');
-- wamids: status da 2ª mensagem de uma resposta (áudio + texto) não vira "atendimento humano"
select eb.wa_resultado(jsonb_build_object('envio_id', (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).id, 'ok', true, 'wamid', 'wamid.A1', 'wamids', jsonb_build_array('wamid.A1', 'wamid.A2')));
update eb.wa_envios set criado_em = now() - interval '2 hours' where telefone = (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).telefone;
select pg_temp.ok((eb.wa_status(jsonb_build_object('status', 'read', 'wamid', 'wamid.A2', 'telefone', (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).telefone)))->>'conhecido' = 'true', 'status da 2ª mensagem do envio é reconhecido (não vira atendimento humano)');

-- ---------- 7) último preço visto e link que vence ----------
select eb.regua_tick(pg_temp.at('2 days 9 hours 5 min'));   -- D2 19:05
select pg_temp.ok(coalesce((pg_temp.env('luana@exemplo.com', 'p2_final')).grupo, (pg_temp.env('luana@exemplo.com', 'p2_final')).template) = 'eb_metade_shot', 'viu o 50%: oferta final = metade + Shot');
select pg_temp.ok((pg_temp.env('luana@exemplo.com', 'p2_final')).oferta = 'metade_shot', 'oferta registrada');
create temp table lk as select * from eb.wa_links where id = (pg_temp.env('luana@exemplo.com', 'p2_final')).link_id;
select pg_temp.ok((select destino from lk) like 'https://pay.cakto.com.br/6qqyuyb?coupon=METADE&name=Luana%', 'Cakto com cupom e nome');
select pg_temp.ok((select destino from lk) like '%phone=11987650001%', 'telefone pré-preenchido (sem 55)');
select pg_temp.ok((select destino from lk) like '%utm_campaign=camp%7C1202%' and (select destino from lk) like '%utm_term=Instagram_Reels%', 'UTMs do anúncio mantidas');
select pg_temp.ok((select destino from lk) like '%src=wa_lead_p2_final%' and (select destino from lk) like '%sck=vis-luana-0001%', 'src marca a recuperação; sck = visitor_id');
select pg_temp.ok((select vence_em from lk) is not null, 'oferta de metade vence');
select pg_temp.ok((eb.wa_clique((select id from lk), '200.1.1.9', 'Mozilla/5.0 (iPhone)'))->>'vencido' = 'false', 'clique dentro do prazo');
select pg_temp.ok((pg_temp.env('luana@exemplo.com', 'p2_final')).clicou_em is not null, 'clique registrado no envio');
update eb.wa_links set vence_em = now() - interval '1 min' where id = (select id from lk);
select pg_temp.ok((eb.wa_clique((select id from lk), '200.1.1.9', 'Mozilla/5.0'))->>'destino' like '%coupon=METADE%', 'vencido: continua com o cupom (sem bloqueio)');
select pg_temp.ok((eb.wa_clique((select id from lk), '173.252.70.1', 'facebookexternalhit/1.1'))->>'robo' = 'true', 'prévia do WhatsApp não conta clique');
select pg_temp.ok((select cliques from eb.wa_links where id = (select id from lk)) = 2, '2 cliques humanos');

-- ---------- 8) opt-out ----------
select eb.wa_entrada(jsonb_build_object('telefone', '5531987650003', 'wamid', 'wamid.in.3', 'tipo', 'button', 'texto', 'Não quero receber', 'origem', 'chatwoot'));
select pg_temp.ok(exists (select 1 from eb.wa_supressao where chave = '5531987650003' and motivo = 'optout'), 'opt-out pelo texto do botão (Chatwoot)');
select eb.regua_tick(pg_temp.at('2 days 9 hours 10 min'));
select pg_temp.ok(coalesce((pg_temp.env('ana@exemplo.com', 'p3_final')).motivo, 'suprimido') in ('suprimido', 'atrasado'), 'suprimida não recebe');

-- ---------- 9) comprou → sai da régua A ----------
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-pix-1', 'customer', jsonb_build_object('email', 'paula@exemplo.com'),
  'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'), 'status', 'paid', 'paymentMethod', 'pix', 'amount', 37.99, 'charged_fees', '0.99',
  'paidAt', pg_temp.iso('2 days 9 hours'), 'src', 'wa_pix_p3_link_novo'));
select eb.regua_tick(pg_temp.at('2 days 9 hours 15 min'));
select pg_temp.ok(coalesce((pg_temp.env('paula@exemplo.com', 'p4_final')).status, 'nenhum') in ('nenhum', 'pulado'), 'comprou: oferta final não sai');
select pg_temp.ok(exists (select 1 from eb.v_wa_vendas where order_id = 'rt-pix-1' and atribuicao = 'src' and regua = 'pix'), 'venda recuperada atribuída (src)');

-- ---------- 10) status da Meta e erro "sem WhatsApp" ----------
update eb.wa_envios set wamid = 'wamid.out.1', status = 'enviado' where id = (pg_temp.env('beatriz@exemplo.com', 'b1_acesso')).id;
select eb.wa_status('{"wamid":"wamid.out.1","status":"read"}');
select pg_temp.ok((pg_temp.env('beatriz@exemplo.com', 'b1_acesso')).status = 'lido', 'status lido');
select eb.wa_resultado(jsonb_build_object('envio_id', (pg_temp.env('beatriz@exemplo.com', 'b2_plano')).id, 'ok', false, 'erro', jsonb_build_object('code', 131026, 'message', 'Message undeliverable')));
select pg_temp.ok(not exists (select 1 from eb.wa_supressao where chave = '5511987650004'), '131026 na 1ª vez: não suprime (pode ser passageiro)');
select eb.wa_resultado(jsonb_build_object('envio_id', (pg_temp.env('beatriz@exemplo.com', 'b1_acesso')).id, 'ok', false, 'erro', jsonb_build_object('code', 131026, 'message', 'Message undeliverable')));
select pg_temp.ok(exists (select 1 from eb.wa_supressao where chave = '5511987650004' and motivo = 'sem_whatsapp'), '131026 na 2ª vez → suprime o número');

-- ---------- 11) modo teste: só o telefone de teste ----------
update eb.config set valor = 'teste' where chave = 'wa_modo';
select pg_temp.cakto('purchase_refused', jsonb_build_object('id', 'rt-tst-2', 'customer', jsonb_build_object('name', 'Dono', 'email', 'dono@teste.invalid', 'phone', '5521977776666'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'status', 'refused', 'paymentMethod', 'credit_card', 'amount', 37, 'createdAt', pg_temp.iso('3 days')));
create temp table rt as select eb.regua_tick(pg_temp.at('3 days 10 min')) r;
select pg_temp.ok((select count(*) from rt, jsonb_array_elements(r->'envios') x) = 1, 'modo teste: 1 envio');
select pg_temp.ok((select x->>'telefone' from rt, jsonb_array_elements(r->'envios') x) = '5521977776666', 'modo teste: só o telefone de teste (mesmo com pedido de teste)');
select pg_temp.ok((select (x->>'enviar')::boolean from rt, jsonb_array_elements(r->'envios') x), 'modo teste: envia de verdade');

-- ---------- 12) teto de templates de marketing (A) ----------
select pg_temp.ok((select count(*) from eb.wa_envios w join eb.contacts c using (contact_id)
  where c.email = 'luana@exemplo.com' and w.tipo = 'template' and w.categoria = 'marketing' and w.status <> 'pulado') <= 3, 'teto A respeitado');

-- ---------- 13) progresso no servidor ----------
select eb.progresso_salvar('{"e":"Beatriz@exemplo.com","programa":"ritual","dia":3,"done":true}');
select pg_temp.ok(eb.progresso_ler('beatriz@exemplo.com')->'days' ? 'ritual:3', 'progresso salvo e lido');

-- ---------- 14) brinde: pagou com METADE depois da oferta metade_shot ----------
update eb.wa_envios set status = 'enviado', enviado_em = now() - interval '1 hour' where id = (pg_temp.env('luana@exemplo.com', 'p2_final')).id;
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-luana-1', 'customer', jsonb_build_object('name', 'Luana', 'email', 'luana@exemplo.com', 'phone', '5511987650001'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'), 'couponCode', 'METADE',
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 24.49, 'charged_fees', '0.99', 'paidAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));
select pg_temp.ok(eb.brindes('luana@exemplo.com') = '{cha}', 'Shot de presente liberado');
select pg_temp.ok(eb.brindes('paula@exemplo.com') = '{}', 'sem brinde p/ quem não recebeu a oferta');

-- ---------- 15) braço "compra": janela do site + abandono da Cakto 10 min depois = 1 régua só ----------
update eb.config set valor = 'dry_run' where chave = 'wa_modo';
select eb.ingest_form(jsonb_build_object('tipo', 'lead', 'source', 'compra', 'phone', '11987650006', 'nome', 'Carla', 'email', 'carla@exemplo.com'));
update eb.forms set recebido_em = pg_temp.at('4 days 1 hour') where nome = 'Carla';
select eb.regua_tick(pg_temp.at('4 days 1 hour 20 min'));
select pg_temp.cakto('checkout_abandonment', jsonb_build_object('offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'customerName', 'Carla', 'customerEmail', 'carla@exemplo.com', 'customerCellphone', '11987650006', 'createdAt', pg_temp.iso('4 days 1 hour 25 min')));
select eb.regua_tick(pg_temp.at('4 days 1 hour 50 min'));
select pg_temp.ok((select count(*) from eb.wa_envios w join eb.contacts c using (contact_id) where c.email = 'carla@exemplo.com' and w.passo = 'p1_quebra') = 1,
  'janela do site + abandono da Cakto: 1 quebra-padrão só');
select pg_temp.ok((select count(*) from eb.wa_envios w join eb.contacts c using (contact_id) where c.email = 'carla@exemplo.com' and w.status = 'dry_run') = 1,
  'braço compra: o 1º contato saiu');

-- ---------- 16) redirecionador /r/<id> ----------
create temp table r16_lk as select eb.wa_novo_link(null, null, 'metade', 'https://pay.cakto.com.br/6qqyuyb?coupon=METADE&name=Ana', now() + interval '1 hour') m,
                               eb.wa_novo_link(null, null, 'downsell', 'https://pay.cakto.com.br/p6iomc3?email=a%40b.c', now() - interval '1 minute') d;
select pg_temp.ok(eb.r_resolver((select m from r16_lk), '200.1.1.1', 'Mozilla/5.0')->>'destino' like 'https://pay.cakto.com.br/6qqyuyb?coupon=METADE%', 'link no prazo → checkout com cupom');
select pg_temp.ok(eb.r_resolver((select m from r16_lk), '200.1.1.1', 'WhatsApp/2.24.1 A')->>'destino' like 'https://pay.cakto.com.br/%', 'prévia do WhatsApp segue o link');
select pg_temp.ok((select cliques from eb.wa_links where id = (select m from r16_lk)) = 1, 'prévia do WhatsApp não conta clique');
select pg_temp.ok(eb.r_resolver((select d from r16_lk))->>'destino' = 'https://pay.cakto.com.br/p6iomc3?email=a%40b.c', 'downsell vencido: abre a mesma oferta');
update eb.wa_links set vence_em = now() - interval '1 second' where id = (select m from r16_lk);
select pg_temp.ok(eb.r_resolver((select m from r16_lk))->>'destino' = 'https://pay.cakto.com.br/6qqyuyb?coupon=METADE&name=Ana', 'METADE vencida: continua com o cupom');
select pg_temp.ok((eb.r_resolver((select m from r16_lk))->>'vencido')::boolean, 'vencido fica registrado p/ análise');
select pg_temp.ok(eb.r_resolver('naoexiste')->>'destino' = 'https://escoladobumbum.com.br/oferta/', 'link desconhecido → oferta');
-- descadastro do e-mail: link assinado; abrir não descadastra (robô de e-mail), só o botão da página
create temp table r16_sx as select w.id, w.email from eb.wa_envios w where w.email is not null order by w.id limit 1;
select pg_temp.ok(eb.r_resolver(eb.sair_id((select id from r16_sx)))->>'destino' like '%/saiu/?k=sair-%', 'link do e-mail abre a página');
select pg_temp.ok(not exists (select 1 from eb.wa_supressao where chave = (select email from r16_sx)), 'abrir o link não descadastra');
select pg_temp.ok(eb.r_resolver('sairok-' || (select id from r16_sx) || '-0000000000')->>'destino' like '%/saiu/?ok=0', 'assinatura errada não descadastra');
select pg_temp.ok(eb.r_resolver('sairok-' || substr(eb.sair_id((select id from r16_sx)), 6), '200.1.1.1', 'Mozilla/5.0')->>'destino' like '%/saiu/?ok=1', 'botão descadastra');
select pg_temp.ok(exists (select 1 from eb.wa_supressao where chave = (select email from r16_sx) and canal = 'email'), 'e-mail suprimido');

-- ---------- 17) canal: Graph direta + espelho no Chatwoot (padrão: todos, 16/12) ----------
select pg_temp.ok(eb.cfg('wa_envio_via') = 'graph' and eb.cfg('chatwoot_espelho') = 'todos', 'padrão: Graph direta, espelho p/ todos');
select pg_temp.ok(eb.wa_espelho((select contact_id from eb.contacts where email = 'carla@exemplo.com'), 'carla@exemplo.com'), 'todos: lead (não comprou) espelha');
update eb.config set valor = 'compradoras' where chave = 'chatwoot_espelho';
select pg_temp.ok(eb.wa_espelho((select contact_id from eb.contacts where email = 'beatriz@exemplo.com'), 'beatriz@exemplo.com'), 'compradoras: compradora espelha');
select pg_temp.ok(not eb.wa_espelho((select contact_id from eb.contacts where email = 'carla@exemplo.com'), 'carla@exemplo.com'), 'compradoras: lead (não comprou) não espelha');
select pg_temp.ok(not eb.wa_espelho(0, null), 'compradoras: número desconhecido (contact 0) não espelha');
update eb.config set valor = 'nenhum' where chave = 'chatwoot_espelho';
select pg_temp.ok(not eb.wa_espelho((select contact_id from eb.contacts where email = 'beatriz@exemplo.com'), 'beatriz@exemplo.com'), 'espelho desligado');
update eb.config set valor = 'todos' where chave = 'chatwoot_espelho';
-- entrada: lead conhecido não é repassado ao Chatwoot; compradora e desconhecido, sim; BSUID guardado
create temp table r17 as select
  eb.wa_entrada(jsonb_build_object('telefone', '5511987650006', 'wamid', 'wamid.in17a', 'tipo', 'interactive', 'payload', 'preco:0', 'texto', 'Preço', 'bsuid', 'BR.111')) lead,
  eb.wa_entrada(jsonb_build_object('telefone', (select telefone from eb.contacts where email = 'beatriz@exemplo.com'), 'wamid', 'wamid.in17c', 'tipo', 'text', 'texto', 'oi, tenho uma dúvida')) compradora,
  eb.wa_entrada(jsonb_build_object('telefone', '5511900000099', 'wamid', 'wamid.in17b', 'tipo', 'text', 'texto', 'oi, quem é?', 'bsuid', 'BR.222')) desconhecido;
select pg_temp.ok(not (select (lead->>'repassar')::boolean from r17), 'lead conhecido (não comprou): NÃO repassa ao Chatwoot');
select pg_temp.ok((select (compradora->>'repassar')::boolean from r17), 'compradora: repassa ao Chatwoot');
select pg_temp.ok((select wa_bsuid from eb.contacts where email = 'carla@exemplo.com') = 'BR.111', 'BSUID do lead guardado no contato');
select pg_temp.ok((select (desconhecido->>'repassar')::boolean from r17), 'número desconhecido: repassa ao Chatwoot (humano)');
select pg_temp.ok((select bsuid from eb.wa_entrada where wamid = 'wamid.in17b') = 'BR.222', 'BSUID guardado na entrada');

-- ---------- 18) teste A/B dos ganchos: sorteio sticky + rastreio da variante ----------
-- 50/50 pela fórmula do sorteio (sem grupo de controle): 2000 contatos sintéticos ficam perto de 1000/1000
select pg_temp.ok((select count(*) filter (where get_byte(decode(md5(n::text || '|ganchos'), 'hex'), 0) % 2 = 0) from generate_series(1, 2000) n) between 900 and 1100, 'sorteio ~50/50');
-- todo template de marketing (A) tem B com as mesmas variáveis e botões, e respeita as regras da Meta (corpo não começa/termina com variável, ≤ 1024)
-- exceção: eb_downsell_ficha (004, ficha de anamnese), eb_acomp_oferta e eb_acomp_boas_vindas (005, acompanhamento; a Meta recategorizou a boas-vindas p/ MARKETING)
--   e os 5 da 006 (upsell só com o vídeo) nasceram sem teste A/B
select pg_temp.ok((select count(*) from eb.wa_textos where categoria = 'marketing' and variante_de is null and chave not in ('eb_downsell_ficha', 'eb_acomp_oferta', 'eb_acomp_boas_vindas',
  'eb_video', 'eb_v2_acomp_oferta', 'eb_d4_bia', 'eb_v4_bumps', 'eb_v2_barriga')) = (select count(*) from eb.wa_textos where variante_de is not null), 'cada template de marketing tem exatamente 1 versão B');
select pg_temp.ok(not exists (select 1 from eb.wa_textos b join eb.wa_textos a on a.chave = b.variante_de
  where b.vars <> a.vars or b.botoes <> a.botoes or b.categoria <> a.categoria or b.header is distinct from a.header or b.chave <> a.chave || 'b'), 'B igual ao A em variáveis, botões, categoria, mídia');
select pg_temp.ok(not exists (select 1 from eb.wa_textos t where t.corpo ~ '^\{\{' or t.corpo ~ '\{\{[0-9]+\}\}\s*$' or length(t.corpo) > 1024), 'corpo: não começa/termina com variável, ≤ 1024');
select pg_temp.ok(not exists (select 1 from eb.wa_textos t where (select count(distinct m[1]) from regexp_matches(t.corpo, '\{\{([0-9]+)\}\}', 'g') m) <> cardinality(t.vars)), 'nº de {{n}} = nº de variáveis');
select pg_temp.ok(not exists (select 1 from eb.wa_textos t where t.categoria = 'marketing' and split_part(t.corpo, E'\n', 1) <> upper(split_part(t.corpo, E'\n', 1)) and t.chave not in ('eb_metade_shot', 'eb_acomp_boas_vindas')
  and regexp_replace(split_part(t.corpo, E'\n', 1), '\{\{[0-9]+\}\}|R\$ ?[0-9,]+', '', 'g') ~ '[a-zà-ú]'), '1ª linha de todo template de marketing em CAIXA ALTA');
-- envios: variante coerente, sticky por pessoa e gravada no contato
select pg_temp.ok(not exists (select 1 from eb.wa_envios w where w.grupo is not null and (w.variante not in ('A', 'B') or w.template <> w.grupo || case w.variante when 'B' then 'b' else '' end)), 'envio: variante e template coerentes');
select pg_temp.ok(not exists (select 1 from eb.wa_envios w where w.grupo is null and w.variante is not null and w.regua <> 'conversa'), 'sem teste → sem variante');
select pg_temp.ok(not exists (select contact_id from eb.wa_envios where variante is not null group by 1 having count(distinct variante) > 1), 'pessoa não troca de variante');
select pg_temp.ok(not exists (select 1 from eb.wa_envios w join eb.contacts c using (contact_id) where w.variante is not null and w.regua <> 'conversa' and c.wa_variante is distinct from w.variante), 'variante gravada no contato');
select pg_temp.ok(not exists (select 1 from eb.wa_envios w where w.categoria = 'utility' and w.variante is not null), 'utilidade (Pix, cartão, acesso…) não entra no teste');
select pg_temp.ok(exists (select 1 from eb.events where name = 'wa_scheduled' and props->>'variante' in ('A', 'B') and props->>'grupo' is not null and props->'$set'->>'wa_variante' is not null), 'evento da jornada leva variante + grupo + $set');
-- link: variante no src (filtro na Utmify) e clique leva a variante
select pg_temp.ok(eb.wa_destino('metade', null, null, 'Ana', 'ana@exemplo.com', '5511999999999', 'pix', 'p4_final', null, 'B') like '%src=wa_pix_p4_final.B%', 'src com variante');
select pg_temp.ok(eb.wa_destino('metade', null, null, 'Ana', 'ana@exemplo.com', '5511999999999', 'pix', 'p4_final', null) like '%src=wa_pix_p4_final' || '&%' or eb.wa_destino('metade', null, null, 'Ana', 'ana@exemplo.com', '5511999999999', 'pix', 'p4_final', null) like '%src=wa_pix_p4_final', 'sem teste → src sem sufixo');
-- venda: src com variante → view de vendas separa passo e variante; comparação A × B soma lido/clique/venda
update eb.orders set src = 'wa_pix_p3_link_novo.B' where order_id = 'rt-pix-1';
select pg_temp.ok((select passo from eb.v_wa_vendas where order_id = 'rt-pix-1') = 'p3_link_novo' and (select variante from eb.v_wa_vendas where order_id = 'rt-pix-1') = 'B', 'venda: passo e variante lidos do src');
create temp table r18 as select id, grupo, variante from eb.wa_envios where grupo = 'eb_quebra_2' and variante is not null and status = 'dry_run' order by id limit 1;
update eb.wa_envios set status = 'lido', entregue_em = now(), lido_em = now(), clicou_em = now() where id = (select id from r18);
select pg_temp.ok((select lidos from eb.v_wa_ab where grupo = 'eb_quebra_2' and variante = (select variante from r18)) = 1
  and (select cliques from eb.v_wa_ab where grupo = 'eb_quebra_2' and variante = (select variante from r18)) = 1, 'v_wa_ab: lido e clique por variante');

-- ---------- 19) mensagens à mão pelo Chatwoot + painel Recuperação ----------
-- status de wamid que não é da régua = atendente chamou o número: repassa o status e a resposta dele volta p/ a inbox por 7 dias
-- status que chega antes do wa_resultado gravar o wamid (envio nosso recente ao mesmo número) NÃO é atendimento humano
select pg_temp.ok((eb.wa_status(jsonb_build_object('status', 'delivered', 'wamid', 'wamid.AINDA.NAO', 'telefone', '5511987650006'))->>'adiado')::boolean
  and not exists (select 1 from eb.wa_humano where telefone = '5511987650006'), 'status adiantado (envio recente do mesmo número): não vira humano');
update eb.wa_envios set criado_em = now() - interval '2 hours' where telefone = '5511987650006';
create temp table r19 as select eb.wa_status(jsonb_build_object('status', 'delivered', 'wamid', 'wamid.MANUAL.1', 'telefone', '5511987650006')) humano;
select pg_temp.ok((select (humano->>'repassar')::boolean and not (humano->>'conhecido')::boolean from r19), 'status de wamid desconhecido: repassa ao Chatwoot');
select pg_temp.ok(exists (select 1 from eb.wa_humano where telefone = '5511987650006' and ate > now() + interval '6 days'), 'número atendido à mão fica 7 dias em wa_humano');
select pg_temp.ok((eb.wa_entrada(jsonb_build_object('telefone', '5511987650006', 'wamid', 'wamid.in19a', 'tipo', 'text', 'texto', 'obrigada!')))->>'repassar' = 'true', 'resposta de quem o atendente chamou volta ao Chatwoot (lead conhecido)');
select pg_temp.ok(jsonb_array_length((eb.wa_entrada(jsonb_build_object('telefone', '5511987650006', 'wamid', 'wamid.in19x', 'tipo', 'text', 'texto', 'pode me ajudar com meu acesso?')))->'acoes') = 0, 'número atendido à mão: robô não responde por cima do atendente');
update eb.wa_humano set ate = now() - interval '1 minute' where telefone = '5511987650006';
select pg_temp.ok((eb.wa_entrada(jsonb_build_object('telefone', '5511987650006', 'wamid', 'wamid.in19b', 'tipo', 'text', 'texto', 'oi de novo')))->>'repassar' = 'true', 'texto livre de lead: vai pro Chatwoot (mesmo fluxo da compradora)');
select pg_temp.ok(jsonb_array_length((eb.wa_entrada(jsonb_build_object('telefone', '5511987650006', 'wamid', 'wamid.in19b2', 'tipo', 'text', 'texto', 'quanto custa?')))->'acoes') = 0, 'texto livre de lead: robô não responde');
select pg_temp.ok((eb.wa_entrada(jsonb_build_object('telefone', '5511987650006', 'wamid', 'wamid.in19b3', 'tipo', 'interactive', 'payload', 'preco:0', 'texto', 'Preço')))->>'repassar' = 'false', 'depois dos 7 dias, botão de lead volta ao automático (sem Chatwoot)');
-- telefone de teste: sempre repassa (e as respostas automáticas continuam)
update eb.config set valor = '5511987650006' where chave = 'telefones_teste';
select pg_temp.ok((eb.wa_entrada(jsonb_build_object('telefone', '5511987650006', 'wamid', 'wamid.in19c', 'tipo', 'interactive', 'payload', 'preco:0', 'texto', 'Preço')))->>'repassar' = 'true', 'telefone de teste: repassa');
select pg_temp.ok(jsonb_array_length((eb.wa_entrada(jsonb_build_object('telefone', '5511987650006', 'wamid', 'wamid.in19d', 'tipo', 'interactive', 'payload', 'tempo:0', 'texto', 'Sem tempo')))->'acoes') = 1, 'telefone de teste: resposta automática continua');
-- com áudio configurado, a resposta abre com a nota de voz e depois vem o texto/lista
update eb.config set valor = 'https://escoladobumbum.com.br/assets/audio/wa/' || substr(chave, 10) || '.ogg' where chave like 'wa\_audio\_%';
select pg_temp.ok(eb.cfg('wa_audio_falar') like 'https://%.ogg', 'áudio da Bia configurado (ogg)');
select pg_temp.ok((select r->'acoes'->0->'mensagens'->0->>'type' from (select eb.wa_entrada(jsonb_build_object('telefone', '5511987650006', 'wamid', 'wamid.in19e', 'tipo', 'interactive', 'payload', 'falar:1', 'texto', 'Pode falar')) r) x) = 'audio', 'com áudio: a resposta abre com a nota de voz');
select pg_temp.ok((select r->'acoes'->0->'mensagens'->0->'audio'->>'voice' from (select eb.wa_entrada(jsonb_build_object('telefone', '5511987650006', 'wamid', 'wamid.in19f', 'tipo', 'interactive', 'payload', 'funciona:1', 'texto', 'Funciona?')) r) x) = 'true', 'áudio sai como nota de voz (voice:true)');
select pg_temp.ok(eb.cfg('wa_verify_token') <> '' and eb.cfg('wa_app_secret') = '', 'webhook: token de verificação gerado; segredo do app vazio até o dono preencher');
-- painel: a régua aparece com os números do teste (testes = true inclui is_test)
select pg_temp.ok(jsonb_array_length(eb.dash_recuperacao(current_date - 400, current_date + 1, true)->'regua') > 0, 'dash: régua × passo com dados');
select pg_temp.ok(exists (select 1 from jsonb_array_elements(eb.dash_recuperacao(current_date - 400, current_date + 1, true)->'regua') e where e->>'regua' = 'pix' and (e->>'agendadas')::int > 0), 'dash: Pix com envios agendados');
select pg_temp.ok(jsonb_typeof(eb.dash_recuperacao(current_date - 400, current_date + 1, true)->'ganchos') = 'array', 'dash: ganchos A × B (array)');
select pg_temp.ok(eb.dash_recuperacao()->>'modo' = 'dry_run', 'dash: mostra o modo da régua');

-- ---------- 20) correções da revisão independente (15/12) ----------
update eb.config set valor = '' where chave = 'telefones_teste' and false;
-- 20a) janela 08–22h: só a 1ª reação (ignora_janela) e o downsell saem fora dela; 2ª quebra e passos agendados esperam
select pg_temp.cakto('pix_gerado', jsonb_build_object('id', 'rt-late', 'customer', jsonb_build_object('name', 'Lia Tarde', 'email', 'lia@exemplo.com', 'phone', '5511987650010'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'waiting_payment', 'paymentMethod', 'pix', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('12 hours 30 min'), 'pix', jsonb_build_object('qrCode', '000201PIXDALIA')));   -- 22:30
select eb.regua_tick(pg_temp.at('12 hours 35 min'));   -- 22:35, fora da janela
select pg_temp.ok((pg_temp.env('lia@exemplo.com', 'p1_pix')).status = 'dry_run', '20a) Pix 22:30 → p1_pix (1ª reação) sai às 22:35, fora da janela');
select eb.regua_tick(pg_temp.at('13 hours 20 min'));   -- 23:20: a 2ª quebra venceria 23:10, mas é fora da janela
select pg_temp.ok((pg_temp.env('lia@exemplo.com', 'p2_quebra')).id is null, '20a) 2ª quebra (23:10) NÃO sai de noite');
select eb.regua_tick(pg_temp.at('22 hours 5 min'));    -- 08:05 do dia seguinte
select pg_temp.ok(coalesce((pg_temp.env('lia@exemplo.com', 'p2_quebra')).grupo, (pg_temp.env('lia@exemplo.com', 'p2_quebra')).template) = 'eb_quebra_2', '20a) 2ª quebra vai para as 08:05 do dia seguinte');
select pg_temp.ok(eb.local(eb.wa_passo_due((select p from eb.wa_passos p where regua = 'pix' and passo = 'p1_pix'), pg_temp.at('17 hours'), null))::time = '03:03', '20a) 1ª reação às 03:00 vence às 03:03');
select pg_temp.ok(eb.local(eb.wa_passo_due((select p from eb.wa_passos p where regua = 'pix' and passo = 'p2_quebra'), pg_temp.at('17 hours'), null))::time = '08:00', '20a) 2ª quebra às 03:40 é empurrada para as 08:00');
update eb.wa_passos set hora = '07:00' where regua = 'pix' and passo = 'p3_link_novo';
select pg_temp.ok(eb.local(eb.wa_passo_due((select p from eb.wa_passos p where regua = 'pix' and passo = 'p3_link_novo'), pg_temp.at('0'), null))::time = '08:00', '20a) passo agendado para 07:00 é empurrado para 08:00');
update eb.wa_passos set hora = '23:00' where regua = 'pix' and passo = 'p3_link_novo';
select pg_temp.ok(eb.local(eb.wa_passo_due((select p from eb.wa_passos p where regua = 'pix' and passo = 'p3_link_novo'), pg_temp.at('0'), null))::date = eb.local(pg_temp.at('0'))::date + 2, '20a) passo agendado para 23:00 vai para as 08:00 do dia seguinte');
update eb.wa_passos set hora = '19:00' where regua = 'pix' and passo = 'p3_link_novo';
select pg_temp.ok((select ignora_janela from eb.wa_passos where regua = 'downsell' and passo = 'b3_downsell'), '20a) downsell sai fora do horário (o preço vence no dia)');

-- 20b) "Não quero receber" (marketing) não barra o acesso (utilidade)
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-opt', 'customer', jsonb_build_object('name', 'Olga Opt', 'email', 'olga@exemplo.com', 'phone', '5511987650011'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('23 hours'), 'paidAt', pg_temp.iso('23 hours')));
insert into eb.wa_supressao (chave, canal, motivo, detalhe) values ('5511987650011', 'whatsapp', 'optout', 'teste');
select eb.regua_tick(pg_temp.at('23 hours 10 min'));
select pg_temp.ok((pg_temp.env('olga@exemplo.com', 'b1_acesso')).status = 'dry_run', '20b) opt-out de marketing não barra o acesso (utilidade)');

-- 20c) compra antiga (1ª ativação): não manda "acesso liberado" dias depois
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-old', 'customer', jsonb_build_object('name', 'Vera Velha', 'email', 'vera@exemplo.com', 'phone', '5511987650012'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('-9 days'), 'paidAt', pg_temp.iso('-9 days')));
select eb.regua_tick(pg_temp.at('23 hours 20 min'));
select pg_temp.ok((pg_temp.env('vera@exemplo.com', 'b1_acesso')).motivo = 'atrasado', '20c) compra de 9 dias atrás: b1_acesso pulado como atrasado');

-- 20d) envio reservado que ninguém confirmou em 15 min vira falha com alerta
update eb.wa_envios set status = 'pendente', modo = 'teste', criado_em = pg_temp.at('22 hours') where id = (pg_temp.env('lia@exemplo.com', 'p1_pix')).id;
select eb.regua_tick(pg_temp.at('23 hours 30 min'));
select pg_temp.ok((pg_temp.env('lia@exemplo.com', 'p1_pix')).status = 'falhou' and exists (select 1 from eb.alerts where tipo = 'envio_sem_resultado'), '20d) pendente sem resultado vira falhou + alerta');

-- 20e) captura inválida vinda do cliente não vira braço
select eb.ingest_events(jsonb_build_object('events', jsonb_build_array(jsonb_build_object('event_id', 'rt-cap-x', 'name', 'page_view', 'ts', extract(epoch from now()) * 1000,
  'visitor_id', 'vis-captura-x1', 'page', 'quiz', 'attribution', '{}'::jsonb, 'props', jsonb_build_object('captura', 'LIXO')))), '200.1.1.9', 'Mozilla/5.0 (iPhone)');
select pg_temp.ok(not exists (select 1 from eb.events where event_id = 'rt-cap-x' and props ? 'captura'), '20e) props.captura inválida é descartada');

-- 20f) assinatura do webhook da Meta calculada no banco (segredo nunca vai ao n8n)
update eb.config set valor = 'segredo123' where chave = 'wa_app_secret';
select pg_temp.ok((eb.wa_assinatura(jsonb_build_object('corpo', '{"a":"olá 😀"}', 'assinatura',
  'sha256=' || encode(hmac(convert_to('{"a":"olá 😀"}', 'UTF8'), 'segredo123'::bytea, 'sha256'), 'hex')))->>'ok')::boolean, '20f) assinatura válida confere (com acento e emoji)');
select pg_temp.ok(not (eb.wa_assinatura(jsonb_build_object('corpo', '{"a":1}', 'assinatura', 'sha256=00'))->>'ok')::boolean, '20f) assinatura errada não confere');
select pg_temp.ok(not (eb.wa_assinatura(jsonb_build_object('corpo', '{"a":1}'))->>'ok')::boolean, '20f) sem assinatura não confere');
update eb.config set valor = '' where chave = 'wa_app_secret';
select pg_temp.ok(not (eb.wa_assinatura(jsonb_build_object('corpo', 'x', 'assinatura', 'sha256=00'))->>'configurado')::boolean, '20f) segredo vazio = não configurado');

-- ---------- 21) Fase 2: rastreio de objeções, pausa, respostas novas (clique/cartão/Pix) ----------
select eb.ingest_form(jsonb_build_object('tipo', 'lead', 'source', 'quiz', 'phone', '11987650020', 'nome', 'Obi Objeção', 'email', 'obi@exemplo.com'));
create temp table t21 as select c.contact_id cid from eb.contacts c where c.email = 'obi@exemplo.com';
create temp table t21e as
  with e as (insert into eb.wa_envios (contact_id, telefone, regua, passo, ref, tipo, template, categoria, status, modo)
             select cid, '5511987650020', 'abandono', 'p1_quebra', 'manual-obi', 'template', 'eb_quebra_1', 'marketing', 'entregue', 'dry_run' from t21 returning id)
  select id from e;
-- 21a) toque em "Preço": grava a objeção no contato, no envio da conversa (com a régua de origem) e no evento (PostHog)
create temp table r21a as select eb.wa_entrada(jsonb_build_object('telefone', '5511987650020', 'wamid', 'wamid.o1', 'tipo', 'interactive', 'payload', 'preco:' || (select id from t21e), 'texto', 'Preço')) r;
select pg_temp.ok((select r->'acoes'->0->>'espera_seg' from r21a) = '30', '21a) objeção: resposta sai com pausa de 30 s (espera_seg)');
select pg_temp.ok((select wa_objecao from eb.contacts where contact_id = (select cid from t21)) = 'preco'
  and (select wa_objecoes from eb.contacts where contact_id = (select cid from t21)) = '{preco}', '21a) contato guarda a última objeção e a lista');
select pg_temp.ok((select objecao || '/' || origem_regua from eb.wa_envios where contact_id = (select cid from t21) and regua = 'conversa' and passo = 'preco') = 'preco/abandono', '21a) envio da conversa guarda objeção e régua de origem');
select pg_temp.ok((select props->>'objecao' = 'preco' and props->>'origem_regua' = 'abandono' and props->'$set'->>'wa_objecao' = 'preco' from eb.events
                    where event_id = 'wa_in_' || (select id from eb.wa_entrada where wamid = 'wamid.o1')), '21a) evento wa_reply leva objecao + origem_regua + $set wa_objecao');
-- repetido não duplica; outra objeção entra na lista em ordem; a última muda
select eb.wa_entrada(jsonb_build_object('telefone', '5511987650020', 'wamid', 'wamid.o1', 'tipo', 'interactive', 'payload', 'preco:1', 'texto', 'Preço'));   -- mesmo wamid (reenvio da Meta)
select eb.wa_entrada(jsonb_build_object('telefone', '5511987650020', 'wamid', 'wamid.o2', 'tipo', 'interactive', 'payload', 'funciona:' || (select id from t21e), 'texto', 'Funciona pra mim?'));
select eb.wa_entrada(jsonb_build_object('telefone', '5511987650020', 'wamid', 'wamid.o3', 'tipo', 'interactive', 'payload', 'preco:' || (select id from t21e), 'texto', 'Preço'));
select pg_temp.ok((select wa_objecoes from eb.contacts where contact_id = (select cid from t21)) = '{preco,funciona}' and (select wa_objecao from eb.contacts where contact_id = (select cid from t21)) = 'preco', '21a) reenvio não duplica; lista em ordem, sem repetir');
-- "falar", "sair" e "pago" não são objeção e saem na hora; pausa configurável (0 desliga)
select pg_temp.ok((select (eb.wa_entrada(jsonb_build_object('telefone', '5511987650020', 'wamid', 'wamid.o4', 'tipo', 'interactive', 'payload', 'falar:1', 'texto', 'Pode falar')))->'acoes'->0->>'espera_seg') = '0'
  and (select wa_objecoes from eb.contacts where contact_id = (select cid from t21)) = '{preco,funciona}', '21a) falar: sem pausa e não conta como objeção');
select pg_temp.ok((select (eb.wa_entrada(jsonb_build_object('telefone', '5511987650020', 'wamid', 'wamid.o5', 'tipo', 'interactive', 'payload', 'pago:1', 'texto', 'Já paguei')))->'acoes'->0->>'espera_seg') = '0', '21a) pago: sem pausa');
update eb.config set valor = '0' where chave = 'wa_espera_resposta';
select pg_temp.ok((select (eb.wa_entrada(jsonb_build_object('telefone', '5511987650020', 'wamid', 'wamid.o6', 'tipo', 'interactive', 'payload', 'tempo:1', 'texto', 'Não tenho tempo')))->'acoes'->0->>'espera_seg') = '0', '21a) wa_espera_resposta = 0 desliga a pausa');
update eb.config set valor = '30' where chave = 'wa_espera_resposta';
-- objeção de compradora não entra no rastreio (vai pro Chatwoot)
select pg_temp.ok((select (eb.wa_entrada(jsonb_build_object('telefone', '5511987650004', 'wamid', 'wamid.o7', 'tipo', 'interactive', 'payload', 'preco:1', 'texto', 'Preço')))->>'chatwoot') = 'true'
  and (select wa_objecao from eb.contacts where telefone = '5511987650004') is null, '21a) compradora: não conta como objeção');

-- 21b) respostas novas: clique (multipla, com pausa), cartão (pagamento, sem pausa, link), Pix (código do Pix; sem Pix válido, link novo)
create temp table r21b as select eb.wa_entrada(jsonb_build_object('telefone', '5511987650020', 'wamid', 'wamid.c1', 'tipo', 'interactive', 'payload', 'clique:' || (select id from t21e), 'texto', 'Me ajuda')) r;
select pg_temp.ok((select r->'acoes'->0->'mensagens'->0->>'type' = 'audio' and r->'acoes'->0->>'espera_seg' = '30' and r->'acoes'->0->'mensagens'->1->'text'->>'body' like '%/r/%' from r21b), '21b) clique: áudio + texto com link, pausa de 30 s');
select pg_temp.ok((select wa_objecoes from eb.contacts where contact_id = (select cid from t21)) = '{preco,funciona,tempo,multipla}', '21b) clique conta como objeção "multipla"');
create temp table r21c as select eb.wa_entrada(jsonb_build_object('telefone', '5511987650020', 'wamid', 'wamid.c2', 'tipo', 'interactive', 'payload', 'cartao:' || (select id from t21e), 'texto', 'Me ajuda')) r;
select pg_temp.ok((select r->'acoes'->0->'mensagens'->0->>'type' = 'audio' and r->'acoes'->0->>'espera_seg' = '0' and r->'acoes'->0->'mensagens'->1->'text'->>'body' like '%/r/%' from r21c), '21b) cartão: áudio + link do Pix, sem pausa');
create temp table r21d as select eb.wa_entrada(jsonb_build_object('telefone', '5511987650020', 'wamid', 'wamid.c3', 'tipo', 'interactive', 'payload', 'pix2:' || (select id from t21e), 'texto', 'Me ajuda')) r;
select pg_temp.ok((select jsonb_array_length(r->'acoes'->0->'mensagens') = 1 and r->'acoes'->0->'mensagens'->0->'text'->>'body' like '%venceu%' and r->'acoes'->0->'mensagens'->0->'text'->>'body' like '%/r/%'
                   and r->'acoes'->0->'mensagens'->0->'text'->>'body' not like '%{pix}%' from r21d), '21b) Pix sem Pix válido: link novo, sem áudio de "Pix gerado"');
select pg_temp.cakto('pix_gerado', jsonb_build_object('id', 'rt-pia', 'customer', jsonb_build_object('name', 'Pia Pix', 'email', 'pia@exemplo.com', 'phone', '5511987650021'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'waiting_payment', 'paymentMethod', 'pix', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('0 min'), 'pix', jsonb_build_object('qrCode', '000201PIXDAPIA')));
update eb.orders set pix_expira = now() + interval '1 day' where order_id = 'rt-pia';
create temp table r21e as select eb.wa_entrada(jsonb_build_object('telefone', '5511987650021', 'wamid', 'wamid.p1', 'tipo', 'interactive', 'payload', 'pix2:1', 'texto', 'Me ajuda')) r;
select pg_temp.ok((select r->'acoes'->0->'mensagens'->0->>'type' = 'audio' and r->'acoes'->0->'mensagens'->1->'text'->>'body' like '%000201PIXDAPIA%' and r->'acoes'->0->>'espera_seg' = '0' from r21e), '21b) Pix: áudio + código do Pix, sem pausa');
update eb.orders set pix_expira = now() - interval '1 hour' where order_id = 'rt-pia';
select pg_temp.ok((select (eb.wa_entrada(jsonb_build_object('telefone', '5511987650021', 'wamid', 'wamid.p2', 'tipo', 'interactive', 'payload', 'pix2:1', 'texto', 'Me ajuda')))->'acoes'->0->'mensagens'->0->'text'->>'body' like '%venceu%'), '21b) Pix vencido: link novo');
update eb.orders set pix_expira = now() + interval '1 day' where order_id = 'rt-pia';

-- 21c) "Me ajuda" digitado (rodapé da mensagem livre): o gatilho vem da régua do último envio
select eb.regua_tick(pg_temp.at('5 min'));   -- Pia: p1_pix
select pg_temp.ok((pg_temp.env('pia@exemplo.com', 'p1_pix')).id is not null, '21c) Pia recebe p1_pix');
select eb.wa_entrada(jsonb_build_object('telefone', '5511987650021', 'wamid', 'wamid.p3', 'tipo', 'text', 'texto', 'Me ajuda'));
select pg_temp.ok((select gatilho from eb.wa_entrada where wamid = 'wamid.p3') = 'pix2', '21c) "Me ajuda" digitado após mensagem do Pix → gatilho pix2');
select eb.wa_entrada(jsonb_build_object('telefone', '5511987650020', 'wamid', 'wamid.p4', 'tipo', 'text', 'texto', 'me ajuda'));
select pg_temp.ok((select gatilho from eb.wa_entrada where wamid = 'wamid.p4') = 'falar', '21c) "Me ajuda" digitado após o quebra do abandono → falar');

-- 21d) passo p1b_lembrete (Pix, ~20 min): nasce desligado; ligado, sai entre o p1_pix e a 2ª quebra, com "Me ajuda" → pix2
select pg_temp.ok(not (select ativo from eb.wa_passos where regua = 'pix' and passo = 'p1b_lembrete') and not (select ativo from eb.wa_passos where regua = 'clique' and passo = 'c1_clique'), '21d) passos novos nascem desligados');
select eb.regua_tick(pg_temp.at('25 min'));
select pg_temp.ok((pg_temp.env('pia@exemplo.com', 'p1b_lembrete')).id is null, '21d) desligado: não sai');
update eb.wa_passos set ativo = true where (regua, passo) in (('pix', 'p1b_lembrete'), ('clique', 'c1_clique'));
select eb.regua_tick(pg_temp.at('26 min'));
select pg_temp.ok((pg_temp.env('pia@exemplo.com', 'p1b_lembrete')).template = 'eb_pix_lembrete' and (pg_temp.env('pia@exemplo.com', 'p1b_lembrete')).status = 'dry_run'
                  and (pg_temp.env('pia@exemplo.com', 'p1b_lembrete')).categoria = 'utility', '21d) ligado: eb_pix_lembrete (utilidade) aos 20 min');
select pg_temp.ok((select payload->'mensagens'->0->'template'->'components' @> '[{"type":"button","sub_type":"quick_reply","parameters":[{"type":"payload"}]}]'::jsonb
                   and payload::text like '%000201PIXDAPIA%' and payload::text like '%pix2:%' from eb.wa_envios where id = (pg_temp.env('pia@exemplo.com', 'p1b_lembrete')).id), '21d) lembrete leva o código do Pix e o botão "Me ajuda" (pix2:<envio>)');
select eb.regua_tick(pg_temp.at('45 min'));
select pg_temp.ok((pg_temp.env('pia@exemplo.com', 'p2_quebra')).id is not null, '21d) a 2ª quebra continua depois do lembrete (ordem reajustada)');
select pg_temp.ok((select array_agg(passo order by ordem) from eb.wa_passos where regua = 'pix') = '{p1_pix,p1b_lembrete,p2_quebra,p3_link_novo,p4_final}', '21d) ordem dos passos do Pix');

-- 21e) clique no link de checkout e não comprou (20 min, 1x por 48 h) — passo extra, não rouba a régua do Pix
select eb.ingest_form(jsonb_build_object('tipo', 'lead', 'source', 'quiz', 'phone', '11987650022', 'nome', 'Cly Clique', 'email', 'cly@exemplo.com'));
create temp table t21f as select c.contact_id cid from eb.contacts c where c.email = 'cly@exemplo.com';
update eb.forms set recebido_em = pg_temp.at('-10 days') where email = 'cly@exemplo.com';   -- fora da régua do lead: isola o passo do clique
create or replace function pg_temp.clique(p_cid bigint, p_ref text, p_quando interval) returns text language plpgsql as $$
declare v_env bigint; v_link text;
begin
  insert into eb.wa_envios (contact_id, telefone, regua, passo, ref, tipo, template, categoria, oferta, status, modo)
  values (p_cid, '5511987650022', 'pix', 'p1_pix', p_ref, 'template', 'eb_pix_pendente', 'utility', 'cheio', 'entregue', 'dry_run') returning id into v_env;
  v_link := eb.wa_novo_link(v_env, p_cid, 'cheio', 'https://pay.cakto.com.br/6qqyuyb', null);
  perform eb.wa_clique(v_link, '200.2.2.2', 'Mozilla/5.0 (iPhone)');
  update eb.wa_links set primeiro_clique = pg_temp.at(p_quando) where id = v_link;
  return v_link;
end $$;
select pg_temp.clique((select cid from t21f), 'clk-1', '2 hours');
select eb.regua_tick(pg_temp.at('2 hours 10 min'));   -- 10 min depois do clique: ainda não
select pg_temp.ok((pg_temp.env('cly@exemplo.com', 'c1_clique')).id is null, '21e) clique: antes de 20 min não sai');
select eb.regua_tick(pg_temp.at('2 hours 25 min'));
select pg_temp.ok((pg_temp.env('cly@exemplo.com', 'c1_clique')).status = 'dry_run' and (pg_temp.env('cly@exemplo.com', 'c1_clique')).grupo = 'eb_clique'
                  and (pg_temp.env('cly@exemplo.com', 'c1_clique')).categoria = 'marketing' and (pg_temp.env('cly@exemplo.com', 'c1_clique')).link_id is not null, '21e) clique: 20 min depois, eb_clique (A/B) com link');
select pg_temp.clique((select cid from t21f), 'clk-2', '3 hours');
select eb.regua_tick(pg_temp.at('3 hours 25 min'));
select pg_temp.ok((select count(*) from eb.wa_envios where contact_id = (select cid from t21f) and passo = 'c1_clique' and status = 'dry_run') = 1
  and (select motivo from eb.wa_envios where contact_id = (select cid from t21f) and passo = 'c1_clique' and ref = (select 'clk_' || id from eb.wa_links where envio_id = (select id from eb.wa_envios where ref = 'clk-2'))) = 'recente', '21e) 2º clique dentro de 48 h: pulado (recente)');
select pg_temp.clique((select cid from t21f), 'clk-3', '4 days 2 hours');
select eb.regua_tick(pg_temp.at('4 days 2 hours 25 min'));
select eb.regua_tick(pg_temp.at('4 days 2 hours 25 min'));   -- 1 mensagem por pessoa por rodada: o passo do clique pode esperar a rodada seguinte
select pg_temp.ok((select count(*) from eb.wa_envios where contact_id = (select cid from t21f) and passo = 'c1_clique' and status = 'dry_run') = 2, '21e) depois de 48 h libera de novo');
-- comprou depois do clique: não manda
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-cly', 'customer', jsonb_build_object('name', 'Cly Clique', 'email', 'cly@exemplo.com', 'phone', '5511987650022'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('5 days'), 'paidAt', pg_temp.iso('5 days')));
select pg_temp.clique((select cid from t21f), 'clk-4', '6 days 2 hours');
select eb.regua_tick(pg_temp.at('6 days 2 hours 25 min'));
select eb.regua_tick(pg_temp.at('6 days 2 hours 25 min'));   -- 1 mensagem por pessoa por rodada: o passo do clique pode esperar a rodada seguinte
select pg_temp.ok((select count(*) from eb.wa_envios where contact_id = (select cid from t21f) and passo = 'c1_clique' and status = 'dry_run') = 2, '21e) quem comprou não recebe o passo do clique');
-- clicou e gerou Pix depois: a régua do Pix cuida
select eb.ingest_form(jsonb_build_object('tipo', 'lead', 'source', 'quiz', 'phone', '11987650023', 'nome', 'Gil Gerou', 'email', 'gil@exemplo.com'));
create temp table t21g as select c.contact_id cid from eb.contacts c where c.email = 'gil@exemplo.com';
update eb.forms set recebido_em = pg_temp.at('-10 days') where email = 'gil@exemplo.com';
insert into eb.wa_envios (contact_id, telefone, regua, passo, ref, tipo, template, categoria, oferta, status, modo)
  select cid, '5511987650023', 'pix', 'p1_pix', 'clk-g', 'template', 'eb_pix_pendente', 'utility', 'cheio', 'entregue', 'dry_run' from t21g;
select eb.wa_clique(eb.wa_novo_link((select id from eb.wa_envios where ref = 'clk-g'), (select cid from t21g), 'cheio', 'https://pay.cakto.com.br/6qqyuyb', null), '200.2.2.2', 'Mozilla/5.0 (iPhone)');
update eb.wa_links set primeiro_clique = pg_temp.at('8 days') where envio_id = (select id from eb.wa_envios where ref = 'clk-g');
select pg_temp.cakto('pix_gerado', jsonb_build_object('id', 'rt-gil', 'customer', jsonb_build_object('name', 'Gil Gerou', 'email', 'gil@exemplo.com', 'phone', '5511987650023'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'waiting_payment', 'paymentMethod', 'pix', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('8 days 5 min'), 'pix', jsonb_build_object('qrCode', '000201PIXDOGIL')));
select eb.regua_tick(pg_temp.at('8 days 30 min'));
select eb.regua_tick(pg_temp.at('8 days 30 min'));   -- 1 mensagem por pessoa por rodada: o passo do clique pode esperar a rodada seguinte
select pg_temp.ok((select motivo from eb.wa_envios where contact_id = (select cid from t21g) and passo = 'c1_clique') = 'em_outra_regua', '21e) gerou Pix depois do clique: passo do clique pulado (em_outra_regua)');
-- o passo do clique não rouba a régua do Pix: Pia clicou e continuou na régua do Pix
select eb.wa_clique(eb.wa_novo_link((select id from eb.wa_envios where id = (pg_temp.env('pia@exemplo.com', 'p1_pix')).id), (select contact_id from eb.contacts where email = 'pia@exemplo.com'), 'cheio', 'https://pay.cakto.com.br/6qqyuyb', null), '200.2.2.2', 'Mozilla/5.0 (iPhone)');
select pg_temp.ok(exists (select 1 from eb.wa_passos where regua = 'pix' and passo = 'p3_link_novo' and ativo), '21e) régua do Pix segue com todos os passos');

-- 21f) taxa de resposta por template + botões tocados + objeções no painel
update eb.wa_envios set status = 'entregue', entregue_em = now(), respondeu_em = now() where id = (pg_temp.env('pia@exemplo.com', 'p1_pix')).id;
update eb.wa_entrada set envio_id = (pg_temp.env('pia@exemplo.com', 'p1_pix')).id where wamid = 'wamid.p3';
create temp table d21 as select eb.dash_recuperacao(current_date - 400, current_date + 1, true) d;
select pg_temp.ok((select (x->>'respostas')::int >= 1 and (x->>'entregues')::int >= 1 and (x->>'taxa_resposta')::numeric > 0 from d21, jsonb_array_elements(d->'templates') x where x->>'template' = 'eb_pix_pendente'), '21f) dash: taxa de resposta por template');
select pg_temp.ok(exists (select 1 from d21, jsonb_array_elements(d->'botoes') x where x->>'template' = 'eb_pix_pendente' and x->>'gatilho' = 'pix2'), '21f) dash: botões tocados por template');
select pg_temp.ok(exists (select 1 from d21, jsonb_array_elements(d->'objecoes') x where x->>'objecao' = 'preco' and x->>'origem_regua' = 'abandono' and (x->>'toques')::int >= 2)
  and exists (select 1 from d21, jsonb_array_elements(d->'objecoes') x where x->>'objecao' = 'multipla'), '21f) dash: objeções por régua de origem');
select pg_temp.ok(jsonb_typeof((select d->'nao_escolheu' from d21)) = 'object' and (select (d->'nao_escolheu'->>'falaram')::int from d21) >= 1, '21f) dash: "não escolheu" (tocou Pode falar)');
update eb.config set valor = '5511987650020' where chave = 'telefones_teste';   -- Obi vira "telefone de teste"
select pg_temp.ok(not exists (select 1 from jsonb_array_elements(eb.dash_recuperacao(current_date - 400, current_date + 1, false)->'objecoes') x where x->>'origem_regua' = 'abandono')
  and exists (select 1 from jsonb_array_elements(eb.dash_recuperacao(current_date - 400, current_date + 1, true)->'objecoes') x where x->>'origem_regua' = 'abandono'), '21f) dash: telefone de teste fora quando testes = false');
update eb.config set valor = '5511987650006' where chave = 'telefones_teste';
select pg_temp.ok((select count(*) from eb.v_wa_objecoes) >= 5 and not exists (select 1 from eb.v_wa_objecoes where objecao is null), '21f) v_wa_objecoes só tem respostas com objeção');
-- 21h) foto real de aluna (nº 1 da LP) na resposta "Funciona pra mim?": entre o áudio e o texto; só nessa resposta; vazio = sem foto
create temp table r21h as select eb.wa_entrada(jsonb_build_object('telefone', '5511987650020', 'wamid', 'wamid.f1', 'tipo', 'interactive', 'payload', 'funciona:' || (select id from t21e), 'texto', 'Funciona pra mim?')) r;
select pg_temp.ok((select r->'acoes'->0->'mensagens'->0->>'type' = 'audio' and r->'acoes'->0->'mensagens'->1->>'type' = 'image' and r->'acoes'->0->'mensagens'->2->>'type' = 'text'
                   and r->'acoes'->0->'mensagens'->1->'image'->>'link' like 'https://%/assets/img/wa/prova.jpg' from r21h), '21h) funciona: áudio + foto (JPG) + texto');
select pg_temp.ok(not exists (select 1 from jsonb_array_elements((select r->'acoes'->0->'mensagens' from r21h)) m where m->>'type' = 'image' and (m->'image'->>'link') !~ '\.(jpg|jpeg|png)$'), '21h) imagem em formato aceito pelo WhatsApp (JPG/PNG)');
select pg_temp.ok((select count(*) from eb.wa_respostas where imagem_cfg is not null) = 1, '21h) só a resposta "funciona" leva foto');
update eb.config set valor = '' where chave = 'wa_img_prova';
select pg_temp.ok((select jsonb_array_length(eb.wa_entrada(jsonb_build_object('telefone', '5511987650020', 'wamid', 'wamid.f2', 'tipo', 'interactive', 'payload', 'funciona:1', 'texto', 'Funciona pra mim?'))->'acoes'->0->'mensagens')) = 2, '21h) sem URL configurada: só áudio + texto');
-- 3 templates novos (+ B do clique): regras da Meta
-- 21i) foto no CABEÇALHO do template (eb_link_novo_foto + B): corpo da Graph API leva header image com o JPG; o Pix D+1 usa desde 16/12
update eb.config set valor = 'https://escoladobumbum.com.br/assets/img/wa/prova.jpg' where chave = 'wa_img_prova';
select pg_temp.ok((select c->'parameters'->0->>'type' = 'image' and c->'parameters'->0->'image'->>'link' like 'https://%/prova.jpg'
                   from jsonb_array_elements(eb.wa_template_json((select t from eb.wa_textos t where chave = 'eb_link_novo_foto'), array['Ana'], 'https://x/r/abc', 1)->'template'->'components') c
                   where c->>'type' = 'header'), '21i) template com foto: header image + link JPG no corpo da Graph API');
select pg_temp.ok((select count(*) from eb.wa_textos where chave in ('eb_link_novo_foto', 'eb_link_novo_fotob') and header = 'image' and categoria = 'marketing') = 2
                  and (select variante_de from eb.wa_textos where chave = 'eb_link_novo_fotob') = 'eb_link_novo_foto'
                  and (select template from eb.wa_passos where regua = 'pix' and passo = 'p3_link_novo') = 'eb_link_novo_foto', '21i) foto no cabeçalho: A + B existem e o Pix D+1 usa (troca de 16/12)');
select pg_temp.ok((select template from eb.wa_passos where regua = 'cartao' and passo = 'p1_recusado') = 'eb_cartao_recusado2', '21i) cartão recusado usa o template com "Me ajuda" (troca de 16/12)');
-- 22) CONVERSÃO POR TEMPLATE (independe de clique): pagou o pedido do Pix/cartão depois? comprou qualquer coisa depois (7 dias)? último toque?
select eb.ingest_form(jsonb_build_object('tipo', 'lead', 'source', 'quiz', 'phone', '11987650030', 'nome', 'Vera Conv', 'email', 'vera@exemplo.com'));
select eb.ingest_form(jsonb_build_object('tipo', 'lead', 'source', 'quiz', 'phone', '11987650031', 'nome', 'Wes Conv', 'email', 'wes@exemplo.com'));
select eb.ingest_form(jsonb_build_object('tipo', 'lead', 'source', 'quiz', 'phone', '11987650032', 'nome', 'Xena Conv', 'email', 'xena@exemplo.com'));
select eb.ingest_form(jsonb_build_object('tipo', 'lead', 'source', 'quiz', 'phone', '11987650033', 'nome', 'Yan Conv', 'email', 'yan@exemplo.com'));
select eb.ingest_form(jsonb_build_object('tipo', 'lead', 'source', 'quiz', 'phone', '11987650034', 'nome', 'Zed Conv', 'email', 'zed@exemplo.com'));
create temp table t22 as select email, contact_id cid from eb.contacts where email in ('vera@exemplo.com', 'wes@exemplo.com', 'xena@exemplo.com', 'yan@exemplo.com', 'zed@exemplo.com');
-- Vera: Pix gerado → p1_pix (3 min) → p1b_lembrete (25 min) → pagou o MESMO pedido 2 h depois, sem clicar em nada
insert into eb.orders (order_id, contact_id, email, status, metodo, offer_type, produto, valor_venda, criado_em, pago_em)
  select 'cv-vera', cid, email, 'paid', 'pix', 'main', 'efeito-biquini', 37, pg_temp.at('100 days'), pg_temp.at('100 days 2 hours') from t22 where email = 'vera@exemplo.com';
insert into eb.wa_envios (contact_id, email, telefone, regua, passo, ref, tipo, template, categoria, variante, status, enviado_em, entregue_em)
  select cid, email, '5511987650030', 'pix', 'p1_pix', 'cv-vera', 'template', 'eb_pix_pendente', 'utility', null, 'entregue', pg_temp.at('100 days 3 min'), pg_temp.at('100 days 3 min') from t22 where email = 'vera@exemplo.com'
  union all select cid, email, '5511987650030', 'pix', 'p1b_lembrete', 'cv-vera', 'template', 'eb_pix_lembrete', 'utility', null, 'lido', pg_temp.at('100 days 25 min'), pg_temp.at('100 days 25 min') from t22 where email = 'vera@exemplo.com';
-- Wes: Pix nunca pago
insert into eb.orders (order_id, contact_id, email, status, metodo, offer_type, produto, valor_venda, criado_em)
  select 'cv-wes', cid, email, 'waiting_payment', 'pix', 'main', 'efeito-biquini', 37, pg_temp.at('100 days') from t22 where email = 'wes@exemplo.com';
insert into eb.wa_envios (contact_id, email, telefone, regua, passo, ref, tipo, template, categoria, status, enviado_em, entregue_em)
  select cid, email, '5511987650031', 'pix', 'p1_pix', 'cv-wes', 'template', 'eb_pix_pendente', 'utility', 'entregue', pg_temp.at('100 days 3 min'), pg_temp.at('100 days 3 min') from t22 where email = 'wes@exemplo.com';
-- Xena: pagou ANTES do envio (não conta)
insert into eb.orders (order_id, contact_id, email, status, metodo, offer_type, produto, valor_venda, criado_em, pago_em)
  select 'cv-xena', cid, email, 'paid', 'pix', 'main', 'efeito-biquini', 37, pg_temp.at('100 days'), pg_temp.at('100 days 1 min') from t22 where email = 'xena@exemplo.com';
insert into eb.wa_envios (contact_id, email, telefone, regua, passo, ref, tipo, template, categoria, status, enviado_em, entregue_em)
  select cid, email, '5511987650032', 'pix', 'p1_pix', 'cv-xena', 'template', 'eb_pix_pendente', 'utility', 'entregue', pg_temp.at('100 days 3 min'), pg_temp.at('100 days 3 min') from t22 where email = 'xena@exemplo.com';
-- Yan: abandono (sem pedido) → comprou 1 dia depois, sem clicar
insert into eb.wa_envios (contact_id, email, telefone, regua, passo, ref, tipo, template, categoria, variante, grupo, status, enviado_em, entregue_em)
  select cid, email, '5511987650033', 'abandono', 'p1_quebra', 'ab-yan', 'template', 'eb_quebra_1', 'marketing', 'A', 'eb_quebra_1', 'lido', pg_temp.at('100 days'), pg_temp.at('100 days') from t22 where email = 'yan@exemplo.com';
insert into eb.orders (order_id, contact_id, email, status, metodo, offer_type, produto, valor_venda, criado_em, pago_em)
  select 'cv-yan', cid, email, 'paid', 'cartao', 'main', 'efeito-biquini', 37, pg_temp.at('101 days'), pg_temp.at('101 days') from t22 where email = 'yan@exemplo.com';
-- Zed: comprou 9 dias depois (fora da janela de 7 dias)
insert into eb.wa_envios (contact_id, email, telefone, regua, passo, ref, tipo, template, categoria, variante, grupo, status, enviado_em, entregue_em)
  select cid, email, '5511987650034', 'abandono', 'p1_quebra', 'ab-zed', 'template', 'eb_quebra_1', 'marketing', 'B', 'eb_quebra_1', 'lido', pg_temp.at('100 days'), pg_temp.at('100 days') from t22 where email = 'zed@exemplo.com';
insert into eb.orders (order_id, contact_id, email, status, metodo, offer_type, produto, valor_venda, criado_em, pago_em)
  select 'cv-zed', cid, email, 'paid', 'cartao', 'main', 'efeito-biquini', 37, pg_temp.at('109 days'), pg_temp.at('109 days') from t22 where email = 'zed@exemplo.com';
create temp table cv22 as select cv.*, t.email from eb.v_wa_conversao cv join t22 t on t.cid = cv.contact_id;
select pg_temp.ok((select pagou_pedido and compras = 1 and receita = 37 and min_ate_pagar between 110 and 125 from cv22 where email = 'vera@exemplo.com' and passo = 'p1_pix'), '22) Pix pago depois do envio, sem clique: pagou_pedido + compra + minutos até pagar');
select pg_temp.ok((select not ultimo_toque from cv22 where email = 'vera@exemplo.com' and passo = 'p1_pix') and (select ultimo_toque from cv22 where email = 'vera@exemplo.com' and passo = 'p1b_lembrete'), '22) último toque = o lembrete (soma sem duplicar); o 1º envio é só "assistência"');
select pg_temp.ok((select not pagou_pedido and compras = 0 and not ultimo_toque from cv22 where email = 'wes@exemplo.com'), '22) Pix nunca pago: sem conversão');
select pg_temp.ok((select not pagou_pedido and compras = 0 from cv22 where email = 'xena@exemplo.com'), '22) pagou ANTES do envio não conta');
select pg_temp.ok((select not tem_pedido and not pagou_pedido and compras = 1 and compras_front = 1 and receita = 37 and ultimo_toque from cv22 where email = 'yan@exemplo.com'), '22) template sem pedido (abandono): comprou depois, sem clique, conta como compra em 7 dias');
select pg_temp.ok((select compras = 0 from cv22 where email = 'zed@exemplo.com'), '22) compra 9 dias depois: fora da janela de 7 dias');
create temp table d22 as select eb.dash_recuperacao(current_date - 400, current_date + 1, true) d;
select pg_temp.ok((select (x->>'pagaram_pedido')::int >= 1 and (x->>'com_pedido')::int >= 3 and (x->>'taxa_pagou_pedido')::numeric > 0 and (x->>'compraram_7d')::int >= 1 and (x->>'receita_7d')::numeric >= 37
                          from d22, jsonb_array_elements(d->'templates') x where x->>'template' = 'eb_pix_pendente'), '22) dash por template: pagaram o pedido, taxa, compraram em 7 dias, receita');
select pg_temp.ok((select (x->>'compraram_ultimo_toque')::int >= 1 and (x->>'receita_ultimo_toque')::numeric >= 37 from d22, jsonb_array_elements(d->'templates') x where x->>'template' = 'eb_pix_lembrete'), '22) dash por template: último toque (sem duplicar) no lembrete do Pix');
select pg_temp.ok((select (x->>'compraram_7d')::int >= 1 and (x->>'min_mediana_ate_compra') is not null from d22, jsonb_array_elements(d->'templates') x where x->>'template' = 'eb_quebra_1' and x->>'variante' = 'A'), '22) dash por template (abandono, versão A): comprou depois, mediana de minutos');
select pg_temp.ok((select (x->>'pagaram_pedido')::int >= 1 and (x->>'compraram_7d')::int >= 1 from d22, jsonb_array_elements(d->'regua') x where x->>'regua' = 'pix' and x->>'passo' = 'p1_pix'), '22) dash régua × passo: conversão por passo');

-- 23) UTMs do link: sem origem conhecida ganha UTMs da recuperação (template/variante/passo); com anúncio mantém as do anúncio; src e sck sempre
select pg_temp.ok((select u like '%utm_source=whatsapp%' and u like '%utm_medium=recuperacao%' and u like '%utm_campaign=pix%' and u like '%utm_content=eb_pix_pendenteb.B%' and u like '%utm_term=p1_pix%' and u like '%src=wa_pix_p1_pix.B%'
                   from (select eb.wa_destino('cheio', null, 'vis-sem-utm-23', 'Ana', 'ana23@exemplo.com', '5511987650040', 'pix', 'p1_pix', 'r23', 'B') u) z), '23) UTMs: sem origem = whatsapp / recuperacao / régua / template.variante / passo');
select pg_temp.ok((select u like '%utm_content=eb_quebra_1.A%' and u like '%utm_campaign=abandono%' from (select eb.wa_destino('cheio', null, 'vis-sem-utm-23', 'Ana', 'ana23@exemplo.com', '5511987650040', 'abandono', 'p1_quebra', 'r23', 'A') u) z), '23) UTMs: template da versão A');
select pg_temp.ok((select u like '%utm_source=FB%' and u not like '%utm_medium=recuperacao%' and u like '%src=wa_pix_p1_pix%' and u like '%sck=' || v.visitor_id || '%'
                   from (select visitor_id from eb.visitors where lt_source is not null or ft_source is not null limit 1) v,
                        lateral (select eb.wa_destino('cheio', null, v.visitor_id, 'Ana', 'ana23@exemplo.com', '5511987650040', 'pix', 'p1_pix', 'r23', null) u) z), '23) UTMs: veio de anúncio = mantém as UTMs do anúncio (src e sck marcam a recuperação)');
select pg_temp.ok((select count(*) from eb.wa_textos where chave in ('eb_pix_lembrete', 'eb_cartao_recusado2', 'eb_clique', 'eb_cliqueb')) = 4
  and not exists (select 1 from eb.wa_textos where chave in ('eb_pix_lembrete', 'eb_cartao_recusado2', 'eb_clique', 'eb_cliqueb') and jsonb_array_length(botoes) > 3), '21g) templates novos existem (≤ 3 botões)');

-- 24) E-MAIL: copy própria (não é o texto do WhatsApp), botão HTML, link próprio (canal email), sem "Me ajuda"/botão de chat
-- 24a) todo template (menos o de acesso e os 2 do acompanhamento da 005, que não saem por e-mail) vira e-mail sem nenhuma referência a botão/chat do WhatsApp e com CTA
create temp table t24v as
select t.chave, t.variante_de, j
from eb.wa_textos t, lateral eb.wa_email_json(t, array_fill('Valor'::text, array[greatest(coalesce(array_length(t.vars, 1), 0), 1)]), 'https://escoladobumbum.com.br/r/abc123', 1) j
where t.chave not in ('eb_acesso', 'eb_acomp_boas_vindas', 'eb_acomp_lembrete');
select pg_temp.ok((select count(*) from t24v) >= 30, '24a) todos os templates geram e-mail (' || (select count(*) from t24v) || ')');
select pg_temp.ok(not exists (select 1 from eb.wa_textos t where t.chave not in ('eb_acesso', 'eb_acomp_boas_vindas', 'eb_acomp_lembrete') and coalesce(t.email_corpo, (select coalesce(a.email_corpo, (select r.email_corpo from eb.wa_textos r where r.chave = a.variante_de)) from eb.wa_textos a where a.chave = coalesce(t.email_de, t.variante_de))) is null),
  '24a) todo template tem copy de e-mail própria (B herda do A; utilidade usa a do template de reserva)');
select pg_temp.ok(not exists (select 1 from t24v where j->>'html' ~* 'toca em|toque em|toque no|me ajuda|responda|aqui embaixo|está aí|salve este número|respondendo aqui|neste chat|nesse chat|quick'),
  '24a) nenhum e-mail fala em botão/chat do WhatsApp: ' || coalesce((select string_agg(chave, ',') from t24v where j->>'html' ~* 'toca em|toque em|toque no|me ajuda|responda|aqui embaixo|está aí|salve este número|respondendo aqui|neste chat|nesse chat|quick'), ''));
select pg_temp.ok(not exists (select 1 from t24v where j->'cta'->>'url' is distinct from 'https://escoladobumbum.com.br/r/abc123' or coalesce(j->'cta'->>'texto', '') = '' or coalesce(j->>'titulo', '') = ''
                              or jsonb_array_length(j->'paragrafos') < 1 or j->>'html' not like '%/r/sair-1-%'), '24a) todo e-mail tem título, parágrafo, botão com o link e link de saída');
select pg_temp.ok(not exists (select 1 from t24v where j->>'html' like '%{{%' or j->>'html' like '%}}%'), '24a) nenhuma variável {{n}} sobra no e-mail');
-- B: mesmo corpo/botão (herdados), título próprio (é o gancho do teste A/B)
select pg_temp.ok(not exists (select 1 from eb.wa_textos b join eb.wa_textos a on a.chave = b.variante_de
                              where b.email_de is null and (b.email_titulo is null or b.email_titulo = a.email_titulo or b.email_corpo is not null)), '24a) versão B: título próprio e corpo herdado do A');
-- ajuda = link wa.me com "Me ajuda" já digitado; só nos templates que têm esse link
select pg_temp.ok((select j->>'html' like '%href="https://wa.me/5531936210426?text=Me%20ajuda"%' from t24v where chave = 'eb_clique'), '24a) link de ajuda: wa.me do número da Bia com "Me ajuda" digitado');
select pg_temp.ok((select j->>'html' not like '%wa.me%' from t24v where chave = 'eb_metade'), '24a) e-mail sem link de ajuda não tem wa.me');
-- Pix em caixa própria; vídeo = quadro com link; foto no topo
select pg_temp.ok((select j->'paragrafos' @> '[{"pix": "Valor"}]'::jsonb and j->>'html' like '%word-break:break-all%' from t24v where chave = 'eb_pix_pendente'), '24a) código do Pix em caixa de copiar e colar');
select pg_temp.ok((select j->>'html' like '%prova-video.jpg%' and j->>'html' like '%href="https://escoladobumbum.com.br/assets/video/wa/prova.mp4"%' from t24v where chave = 'eb_prova'), '24a) eb_prova: quadro do vídeo com link');
select pg_temp.ok((select j->>'html' like '%assets/img/wa/prova.jpg%' from t24v where chave = 'eb_link_novo_foto'), '24a) eb_link_novo_foto: foto da aluna no topo');

-- 24b) pessoa nova (nome com HTML): Pix gerado → e-mail do p1_pix com link PRÓPRIO do e-mail
select pg_temp.cakto('pix_gerado', jsonb_build_object('id', 'rt-eva', 'customer', jsonb_build_object('name', 'Ze<script>alert(1)</script>', 'email', 'eva@exemplo.com', 'phone', '5511987650030'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'waiting_payment', 'paymentMethod', 'pix', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('0 min'), 'pix', jsonb_build_object('qrCode', '000201PIXEVA')));
update eb.orders set pix_expira = now() + interval '1 day' where order_id = 'rt-eva';
create temp table t24t as select eb.regua_tick(pg_temp.at('5 min')) r;
create temp table t24e as select e->'email' em, e->>'passo' passo from t24t, jsonb_array_elements(r->'envios') e where e->>'telefone' = '5511987650030';
select pg_temp.ok((select em->>'para' = 'eva@exemplo.com' and em->>'html' like '%000201PIXEVA%' and em->>'html' like '%Pagar agora%' and em->>'html' not like '%<script%'
                   and em->>'link_id' is not null from t24e where passo = 'p1_pix'), '24b) e-mail do Pix: código, botão, nome sem HTML (o cadastro já limpa o nome)');
select pg_temp.ok(eb.email_html(jsonb_build_object('titulo', '<script>alert(1)</script>', 'paragrafos', jsonb_build_array('a <b>x</b> & "y"', jsonb_build_object('pix', '<i>1</i>')),
                    'cta', jsonb_build_object('texto', '<u>ir</u>', 'url', 'https://x.com/?a=1&b="2"')))
                  !~ '<script|<b>|<i>|<u>' and eb.email_html(jsonb_build_object('titulo', '<script>')) like '%&lt;script&gt;%', '24b) email_html escapa título, texto, Pix, botão e URL');
select pg_temp.ok((select e.email_link_id = (select em->>'link_id' from t24e where passo = 'p1_pix') and e.link_id is distinct from e.email_link_id and l.canal = 'email' and w.canal = 'whatsapp'
                   and l.destino like '%src=em\_pix\_p1_pix%' and l.destino like '%utm_source=email%' and w.destino like '%src=wa\_pix\_p1_pix%' and w.destino like '%utm_source=whatsapp%'
                   from eb.wa_envios e join eb.wa_links l on l.id = e.email_link_id join eb.wa_links w on w.id = e.link_id where e.id = (pg_temp.env('eva@exemplo.com', 'p1_pix')).id),
  '24b) link do e-mail é próprio (canal email, src=em_…, utm_source=email); o do WhatsApp segue o dele');
-- clique no e-mail: grava email_clicou_em, não clicou_em, e NÃO dispara a régua "clique" por WhatsApp
select eb.wa_clique((select em->>'link_id' from t24e where passo = 'p1_pix'), '200.1.1.9', 'Mozilla/5.0 (iPhone)');
select pg_temp.ok((select email_clicou_em is not null and clicou_em is null from eb.wa_envios where id = (pg_temp.env('eva@exemplo.com', 'p1_pix')).id), '24b) clique no e-mail: email_clicou_em, não clicou_em');
select pg_temp.ok((select props->>'via' = 'email' from eb.events where name = 'wa_link_click' and props->>'link' = (select em->>'link_id' from t24e where passo = 'p1_pix') limit 1), '24b) evento wa_link_click leva via=email');
update eb.wa_links set primeiro_clique = pg_temp.at('6 min') where id = (select em->>'link_id' from t24e where passo = 'p1_pix');
update eb.wa_passos set ativo = true where regua = 'clique' and passo = 'c1_clique';
create temp table t24u as select eb.regua_tick(pg_temp.at('27 min')) r;
select eb.regua_tick(pg_temp.at('28 min'));   -- 1 mensagem por pessoa por rodada: o passo do clique (se valesse) sairia na rodada seguinte
select pg_temp.ok((pg_temp.env('eva@exemplo.com', 'c1_clique')).id is null, '24b) clique no e-mail não dispara a régua "clique" do WhatsApp');
-- Pix lembrete (ligado): e-mail com o link de ajuda do WhatsApp
select pg_temp.ok((select e->'email'->>'html' like '%wa.me/5531936210426%' and e->'email'->>'html' like '%000201PIXEVA%'
                   from (select jsonb_array_elements(r->'envios') e from t24u) z where e->>'passo' = 'p1b_lembrete' and e->>'telefone' = '5511987650030'), '24b) lembrete do Pix: código + link de ajuda no WhatsApp');
-- a venda recuperada pelo e-mail é atribuída ao canal e-mail (src=em_…)
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-eva2', 'customer', jsonb_build_object('name', 'Ze', 'email', 'eva@exemplo.com', 'phone', '5511987650030'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('2 hours'), 'paidAt', pg_temp.iso('2 hours'),
  'sck', 'vis-eva-24', 'utm_source', null, 'src', 'em_pix_p1_pix.A'));
select pg_temp.ok((select canal = 'email' and regua = 'pix' and passo = 'p1_pix' and variante = 'A' from eb.v_wa_vendas where order_id = 'rt-eva2'), '24b) venda com src=em_… é do canal e-mail (régua/passo/variante lidos do src)');

-- 24c) "quebra" só abre conversa no WhatsApp (sem link), mas o e-mail leva o botão (oferta email_oferta)
select pg_temp.ok(exists (select 1 from eb.wa_envios w where w.passo = 'p1_quebra' and w.email is not null and w.link_id is null and w.email_link_id is not null), '24c) quebra: WhatsApp sem link, e-mail com botão');
-- 24d) acesso liberado não espelha e-mail (o e-mail de acesso da compra já existe)
select pg_temp.ok(not (select email from eb.wa_passos where regua = 'compra' and passo = 'b1_acesso')
                  and not exists (select 1 from eb.wa_envios where passo = 'b1_acesso' and email_link_id is not null)
                  and (select count(*) from eb.wa_envios where passo = 'b1_acesso') > 0
                  and not exists (select 1 from eb.wa_envios where passo = 'b1_acesso' and email_status is not null), '24d) b1_acesso: sem e-mail espelho');

-- ---------- 25) número novo (+55 31 93621-0426, BM Automato) ----------
select pg_temp.ok(eb.cfg('wa_phone_id') = '1437669646105585' and eb.cfg('wa_waba_id') = '1814913213566340'
                  and eb.cfg('wa_numero_ajuda') = '5531936210426', '25) config aponta para o número novo');
select pg_temp.ok(eb.cfg('chatwoot_inbox') = '2' and eb.cfg('chatwoot_webhook') = 'https://crm.automato.pro/webhooks/whatsapp/+5531936210426',
                  '25) repasse e espelho vão para a caixa 2 do Chatwoot (número novo)');
-- eb_pix_pendente na conta nova: "Já paguei" (índice 0) antes do link (índice 1)
with t as (select eb.wa_template_json(x, array['Ana','P1','Efeito Biquíni','000201PIX'], 'abc123', 99) as j from eb.wa_textos x where x.chave = 'eb_pix_pendente')
select pg_temp.ok((select count(*) from t, jsonb_array_elements(j->'template'->'components') c
                    where (c->>'sub_type' = 'quick_reply' and c->>'index' = '0' and c->'parameters'->0->>'payload' = 'pago:99')
                       or (c->>'sub_type' = 'url' and c->>'index' = '1' and c->'parameters'->0->>'text' = 'abc123')) = 2,
                  '25) eb_pix_pendente: botões na ordem do template novo (resposta rápida 0, link 1)');

-- ---------- 26) Fase 3 (17/12): bumps Lisinho/Cadeira, D1 da Dupla, teto 5, presente final = Lisinho, Kit com 5 ----------
update eb.config set valor = 'dry_run' where chave = 'wa_modo';
select pg_temp.ok(eb.cfg('wa_teto_b') = '5', '26) teto da compradora = 5');
select pg_temp.ok(not (select ativo from eb.wa_passos where regua = 'compra' and passo = 'b1b_bumps'), '26) D1 da Dupla nasce desligado (até o APPROVED)');
update eb.wa_passos set ativo = true where regua = 'compra' and passo = 'b1b_bumps';
-- Gabi: só o front (cartão). Helena: front + os 2 bumps novos (produtos ainda sem id em eb.produtos: o nome resolve o slug)
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-gabi-1', 'customer', jsonb_build_object('name', 'Gabi Souza', 'email', 'gabi@exemplo.com', 'phone', '5511987650041'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'paid', 'paymentMethod', 'credit_card', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('6 days'), 'paidAt', pg_temp.iso('6 days')));
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-hel-1', 'customer', jsonb_build_object('name', 'Helena Dias', 'email', 'helena@exemplo.com', 'phone', '5511987650042'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'paid', 'paymentMethod', 'credit_card', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('6 days'), 'paidAt', pg_temp.iso('6 days')));
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-hel-2', 'customer', jsonb_build_object('name', 'Helena Dias', 'email', 'helena@exemplo.com', 'phone', '5511987650042'),
  'offer', jsonb_build_object('id', 'bumpLIS', 'price', 19.9), 'offer_type', 'orderbump', 'parent_order', 'rt-hel-1', 'product', jsonb_build_object('id', 'novo-lisinho', 'name', 'Bumbum Lisinho'),
  'status', 'paid', 'paymentMethod', 'credit_card', 'amount', 19.9, 'createdAt', pg_temp.iso('6 days'), 'paidAt', pg_temp.iso('6 days')));
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-hel-3', 'customer', jsonb_build_object('name', 'Helena Dias', 'email', 'helena@exemplo.com', 'phone', '5511987650042'),
  'offer', jsonb_build_object('id', 'bumpCAD', 'price', 14.9), 'offer_type', 'orderbump', 'parent_order', 'rt-hel-1', 'product', jsonb_build_object('id', 'novo-cadeira', 'name', 'Bumbum na Cadeira'),
  'status', 'paid', 'paymentMethod', 'credit_card', 'amount', 14.9, 'createdAt', pg_temp.iso('6 days'), 'paidAt', pg_temp.iso('6 days')));
select pg_temp.ok((select produto from eb.orders where order_id = 'rt-hel-2') = 'lisinho' and (select produto from eb.orders where order_id = 'rt-hel-3') = 'cadeira', '26) produto novo sem id: o nome resolve o slug');
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-dupla-x', 'customer', jsonb_build_object('email', 'x@teste.invalid'),
  'offer', jsonb_build_object('id', 'dup', 'price', 27), 'product', jsonb_build_object('id', 'novo-dupla', 'name', 'Bumbum Lisinho + Bumbum na Cadeira'), 'status', 'paid', 'amount', 27));
select pg_temp.ok((select produto from eb.orders where order_id = 'rt-dupla-x') = 'dupla', '26) a Dupla (nome com os dois) vira "dupla"');
select eb.regua_tick(pg_temp.at('6 days 5 min'));     -- acesso
select eb.regua_tick(pg_temp.at('6 days 40 min'));    -- b2_plano: cartão, pula
select eb.regua_tick(pg_temp.at('7 days 9 hours 5 min'));   -- D1 19:05
select pg_temp.ok(coalesce((pg_temp.env('gabi@exemplo.com', 'b1b_bumps')).grupo, (pg_temp.env('gabi@exemplo.com', 'b1b_bumps')).template) = 'eb_bumps', '26) D1 19h: a Dupla sai p/ quem não levou os bumps');
select pg_temp.ok((pg_temp.env('gabi@exemplo.com', 'b1b_bumps')).oferta = 'dupla' and (pg_temp.env('gabi@exemplo.com', 'b1b_bumps')).status = 'dry_run', '26) oferta dupla registrada');
select pg_temp.ok((select destino from eb.wa_links where id = (pg_temp.env('gabi@exemplo.com', 'b1b_bumps')).link_id) like 'https://pay.cakto.com.br/%email=gabi%40exemplo.com%', '26) link da Dupla na Cakto, com os dados');
select pg_temp.ok((select vence_em from eb.wa_links where id = (pg_temp.env('gabi@exemplo.com', 'b1b_bumps')).link_id) is not null, '26) a Dupla vence (48 h)');
select pg_temp.ok((pg_temp.env('helena@exemplo.com', 'b1b_bumps')).status = 'pulado' and (pg_temp.env('helena@exemplo.com', 'b1b_bumps')).motivo = 'ja_tem', '26) quem levou os 2 bumps não recebe a Dupla');
-- teto 5: a 6ª mensagem de marketing em 21 dias não sai
select pg_temp.ok(eb.cfg('wa_teto_b')::int = 5, '26) teto 5 configurado');
-- Kit com 5 (template trocado depois do APPROVED): textos e conta batem
select pg_temp.ok((select corpo like '%R$ 245%' and corpo like '%Bumbum Lisinho%' and corpo like '%Bumbum na Cadeira%' from eb.wa_textos where chave = 'eb_kit5'), '26) eb_kit5 cita os 5 e R$ 245');
select pg_temp.ok((select count(*) from eb.wa_textos where chave in ('eb_bumps', 'eb_bumpsb', 'eb_metade_lisinho', 'eb_metade_lisinhob', 'eb_kit5', 'eb_kit5b')) = 6, '26) 6 templates novos (A e B)');
select pg_temp.ok((select email_corpo like '%R$ 67%' from eb.wa_textos where chave = 'eb_barriga'), '26) e-mail do D7 com a âncora do app (R$ 67)');
-- presente final: Shot (padrão) → Lisinho pela config
select pg_temp.ok(eb.wa_oferta_final((select contact_id from eb.contacts where email = 'luana@exemplo.com'), 'luana@exemplo.com') = 'metade_shot', '26) presente padrão continua o Shot');
update eb.config set valor = 'lisinho' where chave = 'wa_presente_final';
select pg_temp.ok(eb.wa_oferta_final((select contact_id from eb.contacts where email = 'luana@exemplo.com'), 'luana@exemplo.com') = 'metade_lisinho', '26) presente = Lisinho pela config');
select pg_temp.ok(eb.wa_destino('metade_lisinho', null::bigint, null::text, null::text, null::text, null::text, 'pix', 'p4_final', null::text) like 'https://pay.cakto.com.br/6qqyuyb?coupon=METADE%', '26) metade_lisinho = front com METADE');
-- brinde: pagou com METADE depois da metade_lisinho → Lisinho (e não o Shot)
update eb.wa_envios set oferta = 'metade_lisinho' where id = (pg_temp.env('luana@exemplo.com', 'p2_final')).id;
select pg_temp.ok(eb.brindes('luana@exemplo.com') = '{lisinho}', '26) Lisinho de presente liberado');
update eb.wa_envios set oferta = 'metade_shot' where id = (pg_temp.env('luana@exemplo.com', 'p2_final')).id;
select pg_temp.ok(eb.brindes('luana@exemplo.com') = '{cha}', '26) link antigo (metade_shot) continua dando o Shot');
update eb.config set valor = 'cha' where chave = 'wa_presente_final';
update eb.wa_passos set ativo = false where regua = 'compra' and passo = 'b1b_bumps';

-- ---------- 27) D5 da compradora: e-mail "5 erros" (só e-mail, sem WhatsApp) ----------
select pg_temp.ok((select not whatsapp and email and ativo and dia = 5 and hora = '10:00' from eb.wa_passos where regua = 'compra' and passo = 'b4b_erros'), '27) D5 é só e-mail, ligado, dia 5 às 10h');
select pg_temp.ok((select email_titulo is not null and email_corpo like '%1. %5. %' and email_corpo like '%pare e me chame%' and email_oferta = 'app'
                   from eb.wa_textos where chave = 'eb_d5_erros'), '27) texto com os 5 erros, a regra da dor e o link do app');
-- Iris: pediu reembolso; Jade: comprou há tempo (1ª ativação do passo); Kira: comprou sem e-mail
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-iris-1', 'customer', jsonb_build_object('name', 'Iris Lima', 'email', 'iris@exemplo.com', 'phone', '5511987650043'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'paid', 'paymentMethod', 'credit_card', 'amount', 37.99, 'createdAt', pg_temp.iso('6 days'), 'paidAt', pg_temp.iso('6 days')));
select pg_temp.cakto('refund_requested', jsonb_build_object('id', 'rt-iris-1', 'customer', jsonb_build_object('name', 'Iris Lima', 'email', 'iris@exemplo.com', 'phone', '5511987650043'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'paid', 'paymentMethod', 'credit_card', 'amount', 37.99, 'createdAt', pg_temp.iso('6 days'), 'paidAt', pg_temp.iso('6 days')));
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-jade-1', 'customer', jsonb_build_object('name', 'Jade Rocha', 'email', 'jade@exemplo.com', 'phone', '5511987650044'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'paid', 'paymentMethod', 'credit_card', 'amount', 37.99, 'createdAt', pg_temp.iso('-3 days'), 'paidAt', pg_temp.iso('-3 days')));
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-kira-1', 'customer', jsonb_build_object('name', 'Kira Alves', 'phone', '5511987650045'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'paid', 'paymentMethod', 'credit_card', 'amount', 37.99, 'createdAt', pg_temp.iso('6 days'), 'paidAt', pg_temp.iso('6 days')));
-- Helena: descadastrou o e-mail
insert into eb.wa_supressao (chave, canal, motivo, detalhe) values ('helena@exemplo.com', 'email', 'optout', 'teste');
-- D5 às 10:05 (compra no D0 = "6 days"): várias rodadas, 1 mensagem por pessoa por rodada
create temp table r27 (r jsonb);
insert into r27 select eb.regua_tick(pg_temp.at('11 days 5 min'));
insert into r27 select eb.regua_tick(pg_temp.at('11 days 6 min'));
insert into r27 select eb.regua_tick(pg_temp.at('11 days 7 min'));
insert into r27 select eb.regua_tick(pg_temp.at('11 days 8 min'));
insert into r27 select eb.regua_tick(pg_temp.at('11 days 9 min'));
select pg_temp.ok((pg_temp.env('gabi@exemplo.com', 'b4b_erros')).tipo = 'email' and (pg_temp.env('gabi@exemplo.com', 'b4b_erros')).status = 'dry_run'
                  and (pg_temp.env('gabi@exemplo.com', 'b4b_erros')).custo = 0 and (pg_temp.env('gabi@exemplo.com', 'b4b_erros')).telefone is null
                  and (pg_temp.env('gabi@exemplo.com', 'b4b_erros')).email_status = 'pendente', '27) D5: envio tipo email, sem custo e sem telefone');
select pg_temp.ok((pg_temp.env('gabi@exemplo.com', 'b4b_erros')).link_id is null
                  and (select destino from eb.wa_links where id = (pg_temp.env('gabi@exemplo.com', 'b4b_erros')).email_link_id) like eb.cfg('app_url') || '%', '27) só link de e-mail, levando ao app');
select pg_temp.ok((select count(*) from r27, jsonb_array_elements(r->'envios') x
                   where x->>'passo' = 'b4b_erros' and (x->>'so_email')::boolean and jsonb_array_length(x->'mensagens') = 0 and x->>'telefone' is null
                     and not (x->>'espelho')::boolean and x->'email'->>'para' = 'gabi@exemplo.com'
                     and (x->'email'->>'titulo' like 'Gabi, antes de achar%' or x->'email'->>'titulo' = '5 erros que apagam o seu resultado, Gabi') and jsonb_array_length(x->'email'->'paragrafos') = 7) = 1, '27) n8n recebe so_email, e-mail pronto e nenhuma mensagem de WhatsApp');
select pg_temp.ok((select count(*) from r27, jsonb_array_elements(r->'envios') x where x->>'passo' <> 'b4b_erros' and coalesce((x->>'so_email')::boolean, true)) = 0, '27) os outros passos seguem com so_email = false');
select pg_temp.ok((pg_temp.env('helena@exemplo.com', 'b4b_erros')).status = 'pulado' and (pg_temp.env('helena@exemplo.com', 'b4b_erros')).motivo = 'suprimido', '27) e-mail descadastrado: pula');
select pg_temp.ok((pg_temp.env('iris@exemplo.com', 'b4b_erros')).status = 'pulado' and (pg_temp.env('iris@exemplo.com', 'b4b_erros')).motivo = 'pediu_reembolso', '27) pediu reembolso: não recebe');
select pg_temp.ok((pg_temp.env('jade@exemplo.com', 'b4b_erros')).status = 'pulado' and (pg_temp.env('jade@exemplo.com', 'b4b_erros')).motivo = 'atrasado', '27) compra antiga: não recebe o "dia 5" atrasado');
select pg_temp.ok((select w.motivo from eb.wa_envios w join eb.contacts c using (contact_id) where c.telefone = '5511987650045' and w.passo = 'b4b_erros') = 'sem_email', '27) sem e-mail: pula');
-- resultado do SES: o status do envio só e-mail acompanha o do e-mail
select eb.wa_resultado(jsonb_build_object('envio_id', (pg_temp.env('gabi@exemplo.com', 'b4b_erros')).id, 'canal', 'email', 'ok', true));
select pg_temp.ok((pg_temp.env('gabi@exemplo.com', 'b4b_erros')).status = 'enviado' and (pg_temp.env('gabi@exemplo.com', 'b4b_erros')).email_status = 'enviado'
                  and (pg_temp.env('gabi@exemplo.com', 'b4b_erros')).enviado_em is not null, '27) SES ok → envio enviado');
-- não conta no teto nem no espaçamento do WhatsApp
select pg_temp.ok(not exists (select 1 from eb.wa_envios where passo = 'b4b_erros' and tipo in ('template', 'sessao')), '27) só e-mail: não entra no teto de marketing do WhatsApp (o teto conta tipo template)');

-- ---------- 28) e-mail em cascata: 2º toque 3 h depois, só p/ quem não agiu no WhatsApp ----------
select pg_temp.ok((select email_atraso = interval '3 hours' from eb.wa_passos where regua = 'abandono' and passo = 'p2_prova')
                  and (select email_atraso is null from eb.wa_passos where regua = 'pix' and passo = 'p1_pix')
                  and (select email_atraso is null from eb.wa_passos where regua = 'compra' and passo = 'b4b_erros')
                  and (select email_atraso is null from eb.wa_passos where regua = 'downsell' and passo = 'b3_downsell'), '28) atraso só nos passos de marketing não urgentes');
-- Lara (segue o fluxo), Mia (clica no WhatsApp), Nina (compra), Odete (WhatsApp falha): abandonam o checkout às 10:00 do "dia 40"
select pg_temp.cakto('checkout_abandonment', jsonb_build_object('offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'customerName', n, 'customerEmail', lower(n) || '@exemplo.com', 'customerCellphone', t, 'createdAt', pg_temp.iso('40 days')))
from (values ('Lara', '11987650051'), ('Mia', '11987650052'), ('Nina', '11987650053'), ('Odete', '11987650054')) v(n, t);
select eb.regua_tick(pg_temp.at('40 days 20 min'));   -- 1ª quebra (+15 min): reação imediata, e-mail junto
select pg_temp.ok((pg_temp.env('lara@exemplo.com', 'p1_quebra')).email_status = 'pendente' and (pg_temp.env('lara@exemplo.com', 'p1_quebra')).email_em is null, '28) 1ª reação: e-mail junto (sem cascata)');
create temp table r28 (r jsonb);
insert into r28 select eb.regua_tick(pg_temp.at('41 days 5 min'));   -- D1 10:05: prova
select pg_temp.ok((pg_temp.env('lara@exemplo.com', 'p2_prova')).email_status = 'agendado'
                  and (pg_temp.env('lara@exemplo.com', 'p2_prova')).email_em = pg_temp.at('41 days 3 hours 5 min')
                  and (pg_temp.env('lara@exemplo.com', 'p2_prova')).email_link_id is null, '28) passo de marketing: e-mail agendado p/ 3 h depois, sem link ainda');
select pg_temp.ok((select count(*) from r28, jsonb_array_elements(r->'envios') x where x->>'passo' = 'p2_prova' and x->>'telefone' like '551198765005%' and x->'email' = 'null'::jsonb) = 4,
                  '28) o n8n recebe só o WhatsApp agora (email nulo)');
-- Mia clica no link do WhatsApp; Nina compra; o WhatsApp da Odete falha
update eb.wa_envios set clicou_em = pg_temp.at('41 days 1 hour') where id = (pg_temp.env('mia@exemplo.com', 'p2_prova')).id;
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-nina-1', 'customer', jsonb_build_object('name', 'Nina', 'email', 'nina@exemplo.com', 'phone', '5511987650053'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 37.99, 'createdAt', pg_temp.iso('41 days 1 hour'), 'paidAt', pg_temp.iso('41 days 1 hour')));
select eb.wa_resultado(jsonb_build_object('envio_id', (pg_temp.env('odete@exemplo.com', 'p2_prova')).id, 'canal', 'whatsapp', 'ok', false, 'erro', jsonb_build_object('code', 131000, 'message', 'falha')));
select pg_temp.ok((pg_temp.env('odete@exemplo.com', 'p2_prova')).email_em <= now(), '28) WhatsApp falhou: o e-mail agendado vai já');
delete from r28;
insert into r28 select eb.regua_tick(pg_temp.at('41 days 10 min'));
select pg_temp.ok((select count(*) from r28, jsonb_array_elements(r->'envios') x where (x->>'envio_id')::bigint = (pg_temp.env('odete@exemplo.com', 'p2_prova')).id
                   and (x->>'so_email')::boolean and (x->>'cascata')::boolean and x->'email'->>'para' = 'odete@exemplo.com') = 1, '28) Odete: e-mail sai na rodada seguinte à falha');
-- 13:10: Lara recebe o e-mail; Mia (clicou) e Nina (comprou) não
delete from r28;
insert into r28 select eb.regua_tick(pg_temp.at('41 days 3 hours 10 min'));
select pg_temp.ok((select count(*) from r28, jsonb_array_elements(r->'envios') x where (x->>'envio_id')::bigint = (pg_temp.env('lara@exemplo.com', 'p2_prova')).id
                   and (x->>'so_email')::boolean and (x->>'cascata')::boolean and jsonb_array_length(x->'mensagens') = 0 and x->>'telefone' is null
                   and x->'email'->>'para' = 'lara@exemplo.com' and x->'email'->>'html' like '%/r/%' and x->'email'->>'titulo' is not null) = 1, '28) Lara: 2º toque por e-mail 3 h depois, sem WhatsApp de novo');
select pg_temp.ok((select e.email_status = 'pendente' and l.canal = 'email' and l.destino like '%src=em\_abandono\_p2\_prova%'
                   from eb.wa_envios e join eb.wa_links l on l.id = e.email_link_id where e.id = (pg_temp.env('lara@exemplo.com', 'p2_prova')).id), '28) link próprio do e-mail (canal email, src=em_…)');
select pg_temp.ok((pg_temp.env('mia@exemplo.com', 'p2_prova')).email_status = 'pulado' and (pg_temp.env('mia@exemplo.com', 'p2_prova')).email_motivo = 'clicou', '28) clicou no WhatsApp: sem e-mail');
select pg_temp.ok((pg_temp.env('nina@exemplo.com', 'p2_prova')).email_status = 'pulado' and (pg_temp.env('nina@exemplo.com', 'p2_prova')).email_motivo = 'comprou', '28) comprou: sem e-mail');
select eb.wa_resultado(jsonb_build_object('envio_id', (pg_temp.env('lara@exemplo.com', 'p2_prova')).id, 'canal', 'email', 'ok', true));
select pg_temp.ok((pg_temp.env('lara@exemplo.com', 'p2_prova')).email_status = 'enviado' and (pg_temp.env('lara@exemplo.com', 'p2_prova')).status in ('dry_run', 'enviado'), '28) SES ok: e-mail enviado, status do WhatsApp intacto');
-- D2 19:05: o e-mail cairia às 22:05 → vai p/ 08:00 do dia seguinte (janela)
select eb.regua_tick(pg_temp.at('42 days 9 hours 5 min'));
select pg_temp.ok(eb.local((pg_temp.env('lara@exemplo.com', 'p3_final')).email_em) = (eb.local(pg_temp.at('43 days'))::date + time '08:00'), '28) e-mail fora da janela vai às 8h');

-- 29) UTILIDADE EM ESCADA (17/12): eb_u_* só entram liberados; e-mail = o do template de reserva; "não quero receber" e teto valem p/ utilidade de venda
select pg_temp.ok((select count(*) from eb.wa_textos where chave like 'eb\_u\_%' and categoria = 'utility' and not liberado and email_de is not null) = 16, '29) 16 eb_u_* de utilidade, desligados, com e-mail de reserva');
-- 8 desde 21/12: + eb_anamnese e eb_anamnese_lembrete (convite e lembrete da ficha obrigatória: sem eles a compradora fica sem acesso)
select pg_temp.ok((select count(*) from eb.wa_textos where essencial and chave not like 'eb\_acomp\_%') = 8 and (select bool_and(essencial) from eb.wa_textos where chave in ('eb_anamnese', 'eb_anamnese_lembrete')) and (select essencial from eb.wa_textos where chave = 'eb_acesso') and not (select essencial from eb.wa_textos where chave = 'eb_d21'), '29) só os 8 avisos são essenciais');
select pg_temp.ok((select corpo from eb.wa_textos where chave = 'eb_u_quebra_1') !~ '\{\{[0-9]+\}\}$' and (select corpo from eb.wa_textos where chave = 'eb_u_quebra_1') !~ '^\{\{'
                  and not exists (select 1 from eb.wa_textos where chave like 'eb\_u\_%' and corpo ~ '\}\}\s*\{\{'), '29) formato da Meta: corpo não começa/termina em variável, nem variáveis coladas');
select pg_temp.ok(not exists (select 1 from eb.wa_textos where chave like 'eb\_u\_%' and corpo ~* 'bumbum'), '29) eb_u_*: "bumbum" virou 🍑');
-- e-mail da utilidade = e-mail da reserva, com as variáveis remapeadas por nome
select pg_temp.ok((eb.wa_email_json((select t from eb.wa_textos t where chave = 'eb_u_quebra_2'), array['Ana', 'PED9', 'Efeito Biquíni', 'Contexto X'], 'https://x/r/1', 1))->>'html'
                  = (eb.wa_email_json((select t from eb.wa_textos t where chave = 'eb_quebra_2'), array['Ana', 'Contexto X'], 'https://x/r/1', 1))->>'html', '29) e-mail do eb_u_quebra_2 = e-mail do eb_quebra_2 (vars por nome)');
select pg_temp.ok(eb.wa_conta_teto('eb_u_plano', 'utility') and eb.wa_conta_teto('eb_kit', 'marketing') and not eb.wa_conta_teto('eb_acesso', 'utility')
                  and not eb.wa_conta_teto('eb_u_d21', 'utility') and not eb.wa_conta_teto('eb_d21', 'utility'), '29) teto conta marketing e utilidade de venda; não conta avisos nem o D21');
-- nada liberado: nada troca
select pg_temp.ok(eb.wa_ligar_utilidade() = '[]'::jsonb, '29) sem template liberado, nenhum passo troca');
-- passo apontado p/ eb_u_* ainda não liberado (ajuste manual): a régua usa a reserva
update eb.wa_passos set template = 'eb_u_d4' where regua = 'compra' and passo = 'b4_d4';
select pg_temp.ok(true, '29) (passo b4_d4 apontado p/ eb_u_d4 desligado)');
-- libera alguns (como se aprovados como UTILITY) e liga
update eb.wa_textos set liberado = true where chave in ('eb_u_plano', 'eb_u_metade', 'eb_u_metade_lisinho', 'eb_u_quebra_2', 'eb_u_bumps');
create temp table l29 as select eb.wa_ligar_utilidade() j;
select pg_temp.ok((select jsonb_array_length(j) from l29) = 8, '29) liga 8 passos (plano, 4 finais, 2 quebras, bumps): (' || (select j::text from l29) || ')');
select pg_temp.ok((select ativo and template = 'eb_u_bumps' from eb.wa_passos where regua = 'compra' and passo = 'b1b_bumps')
                  and (select template from eb.wa_passos where regua = 'abandono' and passo = 'p3_final') = 'eb_u_metade'
                  and (select template from eb.wa_passos where regua = 'abandono' and passo = 'p1_quebra') = 'eb_quebra_1', '29) passos trocados (D1 da Dupla ligado); o não liberado fica na reserva');
select pg_temp.ok(eb.wa_ligar_utilidade() = '[]'::jsonb, '29) ligar de novo não troca nada (idempotente)');
update eb.wa_passos set ativo = false where regua = 'compra' and passo = 'b1b_bumps';   -- fora do escopo do resto do teste

-- 29a) compradoras: Uma (normal) recebe o plano de utilidade com o nº do pedido; Olívia ("não quero receber") recebe o acesso, mas não o plano
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-uma', 'customer', jsonb_build_object('name', 'Uma Util', 'email', 'uma@exemplo.com', 'phone', '5511987650060'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 37.99, 'createdAt', pg_temp.iso('60 days'), 'paidAt', pg_temp.iso('60 days')));
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-oli', 'customer', jsonb_build_object('name', 'Olívia Opt', 'email', 'olivia@exemplo.com', 'phone', '5511987650061'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 37.99, 'createdAt', pg_temp.iso('60 days'), 'paidAt', pg_temp.iso('60 days')));
insert into eb.wa_supressao (chave, canal, motivo, detalhe) values ('5511987650061', 'whatsapp', 'optout', 'teste');
select eb.regua_tick(pg_temp.at('60 days 5 min'));
select eb.regua_tick(pg_temp.at('60 days 40 min'));
select pg_temp.ok((pg_temp.env('uma@exemplo.com', 'b2_plano')).template = 'eb_u_plano' and (pg_temp.env('uma@exemplo.com', 'b2_plano')).categoria = 'utility'
                  and (pg_temp.env('uma@exemplo.com', 'b2_plano')).status = 'dry_run'
                  and (pg_temp.env('uma@exemplo.com', 'b2_plano')).payload->'vals' = '["Uma", "rt-uma"]'::jsonb, '29a) plano de utilidade sai com nome e nº do pedido');
select pg_temp.ok((pg_temp.env('uma@exemplo.com', 'b2_plano')).payload->'mensagens'->0->'template'->>'name' = 'eb_u_plano', '29a) Graph API recebe o template eb_u_plano');
select pg_temp.ok((pg_temp.env('olivia@exemplo.com', 'b1_acesso')).status = 'dry_run', '29a) "não quero receber": acesso (essencial) continua saindo');
select pg_temp.ok((pg_temp.env('olivia@exemplo.com', 'b2_plano')).motivo = 'suprimido', '29a) "não quero receber": utilidade de venda é barrada');
-- D3: b4_d4 aponta p/ eb_u_d4 não liberado → sai a reserva eb_d4 (marketing)
select eb.regua_tick(pg_temp.at('63 days 9 hours 5 min'));
select pg_temp.ok((pg_temp.env('uma@exemplo.com', 'b4_d4')).template in ('eb_d4', 'eb_d4b'), '29a) passo em eb_u_* não liberado usa a reserva: ' || coalesce((pg_temp.env('uma@exemplo.com', 'b4_d4')).template, 'nada'));
update eb.wa_passos set template = 'eb_d4' where regua = 'compra' and passo = 'b4_d4';

-- 29b) cartão recusado com cupom METADE (já viu a metade): 2ª quebra = eb_u_quebra_2 (com pedido); final = presente
--      presente Shot: eb_u_metade_shot não liberado → reserva eb_metade_shot (marketing); presente Lisinho liberado → eb_u_metade_lisinho
select pg_temp.cakto('purchase_refused', jsonb_build_object('id', 'rt-cida', 'customer', jsonb_build_object('name', 'Cida Card', 'email', 'cida@exemplo.com', 'phone', '5511987650062'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'refused', 'paymentMethod', 'credit_card', 'amount', 18.5, 'couponCode', 'METADE', 'createdAt', pg_temp.iso('70 days')));
select eb.regua_tick(pg_temp.at('70 days 5 min'));
select eb.regua_tick(pg_temp.at('70 days 2 hours 5 min'));
select pg_temp.ok((pg_temp.env('cida@exemplo.com', 'p2_quebra')).template = 'eb_u_quebra_2'
                  and (pg_temp.env('cida@exemplo.com', 'p2_quebra')).payload->'vals'->>1 = 'rt-cida', '29b) 2ª quebra de utilidade cita o pedido: ' || coalesce((pg_temp.env('cida@exemplo.com', 'p2_quebra')).template, 'nada'));
update eb.config set valor = 'cha' where chave = 'wa_presente_final';
select eb.regua_tick(pg_temp.at('72 days 9 hours 5 min'));
select pg_temp.ok((pg_temp.env('cida@exemplo.com', 'p3_final')).template in ('eb_metade_shot', 'eb_metade_shotb') and (pg_temp.env('cida@exemplo.com', 'p3_final')).oferta = 'metade_shot',
                  '29b) presente Shot: eb_u_metade_shot não liberado → reserva de marketing: ' || coalesce((pg_temp.env('cida@exemplo.com', 'p3_final')).template, 'nada'));
select pg_temp.cakto('purchase_refused', jsonb_build_object('id', 'rt-cora', 'customer', jsonb_build_object('name', 'Cora Card', 'email', 'cora@exemplo.com', 'phone', '5511987650063'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'refused', 'paymentMethod', 'credit_card', 'amount', 18.5, 'couponCode', 'METADE', 'createdAt', pg_temp.iso('80 days')));
select eb.regua_tick(pg_temp.at('80 days 5 min'));
select eb.regua_tick(pg_temp.at('80 days 2 hours 5 min'));
update eb.config set valor = 'lisinho' where chave = 'wa_presente_final';
select eb.regua_tick(pg_temp.at('82 days 9 hours 5 min'));
select pg_temp.ok((pg_temp.env('cora@exemplo.com', 'p3_final')).template = 'eb_u_metade_lisinho' and (pg_temp.env('cora@exemplo.com', 'p3_final')).categoria = 'utility'
                  and (pg_temp.env('cora@exemplo.com', 'p3_final')).variante is null, '29b) presente Lisinho liberado: eb_u_metade_lisinho (utilidade, sem A/B): ' || coalesce((pg_temp.env('cora@exemplo.com', 'p3_final')).template, 'nada'));
select pg_temp.ok((select count(*) from eb.wa_envios w join eb.contacts c using (contact_id) where c.email = 'cora@exemplo.com' and w.status = 'dry_run'
                   and eb.wa_conta_teto(w.template, w.categoria)) = 2, '29b) teto da Cora conta 2ª quebra e final de utilidade (não o aviso do cartão)');

-- 31) todo passo cujo template tem botão de link precisa de oferta (senão a Meta recusa: falta o parâmetro do botão). Era o D5.
select pg_temp.ok(not exists (select 1 from eb.wa_passos p join eb.wa_textos t on t.chave = p.template
                              where p.oferta is null and exists (select 1 from jsonb_array_elements(t.botoes) b where b->>'tipo' = 'url')),
  '31) passo com botão de link sem oferta: ' || coalesce((select string_agg(p.regua || '/' || p.passo, ', ') from eb.wa_passos p join eb.wa_textos t on t.chave = p.template
                              where p.oferta is null and exists (select 1 from jsonb_array_elements(t.botoes) b where b->>'tipo' = 'url')), ''));

-- 30) RECUPERAÇÃO v2 (19/12): templates novos nascem desligados; liberados, trocam o template escolhido (A/B e presente incluídos); e-mail continua o atual
-- (os 5 templates da 006 têm nome parecido e regra própria, em test_upsell_vsl.sql: fora desta conta)
delete from eb.wa_textos where chave in ('eb_video', 'eb_v2_acomp_oferta', 'eb_d4_bia', 'eb_v4_bumps', 'eb_v2_barriga');
select pg_temp.ok((select count(*) from eb.wa_textos where chave like 'eb\_v2\_%') = 16
                  and (select count(*) from eb.wa_textos where chave like 'eb\_v2\_%' and substitui is not null) = 10
                  and not exists (select 1 from eb.wa_textos where chave like 'eb\_v2\_metade%' and substitui is not null)
                  and not exists (select 1 from eb.wa_textos v join eb.wa_textos o on o.chave = v.substitui
                                  where v.chave like 'eb\_v2\_%' and (v.liberado or v.categoria <> 'marketing' or v.vars <> o.vars or v.botoes <> o.botoes
                                     or v.header is distinct from o.header or v.header_cfg is distinct from o.header_cfg)),
                  '30a) 16 eb_v2_* desligados; os 10 sem preço substituem com as mesmas variáveis, botões e mídia; os 6 de "metade" (R$ 47 escrito) não substituem nada');
select pg_temp.ok((select count(*) from eb.wa_textos where chave like 'eb\_v3\_metade%' and substitui is not null) = 2
                  and (select count(*) from eb.wa_textos where chave like 'eb\_v3\_metade%' and substitui is null) = 4
                  and (select count(*) from eb.wa_textos where (chave like 'eb\_v3\_%' or chave like 'eb\_v4\_%') and substitui is not null and not liberado and categoria = 'marketing') = 10
                  and (select count(distinct substitui) from eb.wa_textos where substitui is not null) = (select count(*) from eb.wa_textos where substitui is not null)
                  and not exists (select 1 from eb.wa_textos v join eb.wa_textos o on o.chave = v.substitui
                                  where (v.chave like 'eb\_v3\_%' or v.chave like 'eb\_v4\_%') and (v.botoes <> o.botoes or v.header is distinct from o.header
                                     or not (v.vars @> o.vars)
                                     or not (v.vars <@ (o.vars || '{preco_cheio,preco_metade,preco_lisinho,preco_shot,preco_dupla,preco_kit,dupla_de,kit5_de}'::text[]))
                                     or v.corpo ~ 'R\$ ?[0-9]' or v.email_de is distinct from o.chave)),
                  '30a) 10 templates de preço em variável (eb_v3_metade/b, eb_v3_bumps/b, eb_v3_kit5/b, eb_v4_metade_*) desligados: mesmas variáveis + preço, nenhum R$ escrito, mesmos botões, e-mail do atual; os v3 de presente não substituem; nunca 2 versões pro mesmo template');
select pg_temp.ok(not exists (select 1 from eb.wa_envios where template like 'eb\_v2\_%'), '30a) desligados, nenhum envio usou v2');
update eb.wa_textos set liberado = false where chave like 'eb\_u\_%';   -- volta a utilidade p/ a reserva de marketing (o v2 troca o de marketing)
update eb.wa_textos set liberado = true where substitui is not null;
select pg_temp.cakto('purchase_refused', jsonb_build_object('id', 'rt-vg30', 'customer', jsonb_build_object('name', 'Vânia Vergonha', 'email', 'vergonha30@exemplo.com', 'phone', '5511987650097'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'refused', 'paymentMethod', 'credit_card', 'amount', 37, 'createdAt', pg_temp.iso('90 days')));
select eb.regua_tick(pg_temp.at('90 days 5 min'));
create temp table t30q as select eb.regua_tick(pg_temp.at('90 days 2 hours 5 min')) r;
select pg_temp.ok((pg_temp.env('vergonha30@exemplo.com', 'p1_recusado')).template = 'eb_cartao_recusado2', '30b) utilidade (cartão recusado) não muda: ' || coalesce((select string_agg(passo||'='||template||'/'||status||'/'||coalesce(motivo,''), ', ') from eb.wa_envios w join eb.contacts c using (contact_id) where c.email = 'vergonha30@exemplo.com'), 'nada'));
select pg_temp.ok((pg_temp.env('vergonha30@exemplo.com', 'p2_quebra')).template in ('eb_v2_quebra_2', 'eb_v2_quebra_2b')
                  and (pg_temp.env('vergonha30@exemplo.com', 'p2_quebra')).grupo = 'eb_v2_quebra_2'
                  and (pg_temp.env('vergonha30@exemplo.com', 'p2_quebra')).template = case (pg_temp.env('vergonha30@exemplo.com', 'p2_quebra')).variante when 'B' then 'eb_v2_quebra_2b' else 'eb_v2_quebra_2' end,
                  '30b) 2ª quebra liberada: v2 do mesmo gancho (A/B), grupo = A do v2: ' || coalesce((pg_temp.env('vergonha30@exemplo.com', 'p2_quebra')).template, 'nada'));
select pg_temp.ok((select e->'mensagens'->0->'template'->>'name' like 'eb\_v2\_quebra\_2%' from t30q, jsonb_array_elements(r->'envios') e where e->>'telefone' = '5511987650097'),
                  '30b) a mensagem para a Meta leva o nome do template v2');
select eb.regua_tick(pg_temp.at('92 days 9 hours 5 min'));
select pg_temp.ok((pg_temp.env('vergonha30@exemplo.com', 'p3_final')).template
                       = case when (pg_temp.env('vergonha30@exemplo.com', 'p3_final')).oferta = 'metade' then 'eb_v3_' else 'eb_v4_' end || (pg_temp.env('vergonha30@exemplo.com', 'p3_final')).oferta
                       || case (pg_temp.env('vergonha30@exemplo.com', 'p3_final')).variante when 'B' then 'b' else '' end,
                  '30c) oferta final: v3/v4 (preço em variável) da oferta escolhida (presente e gancho): ' || coalesce((pg_temp.env('vergonha30@exemplo.com', 'p3_final')).template, 'nada') || ' / ' || coalesce((pg_temp.env('vergonha30@exemplo.com', 'p3_final')).oferta, ''));
select pg_temp.ok(eb.wa_email_json(t, array['Vera', 'Se nada mudar…', 'amanhã'], 'https://escoladobumbum.com.br/r/x', 1)->>'html' like '%Depois disso o link para de funcionar%'
                  and eb.wa_email_json(t, array['Vera', 'Se nada mudar…', 'amanhã'], 'https://escoladobumbum.com.br/r/x', 1)->>'html' not like '%ninguém te deu a chance%', '30d) e-mail do v2 = copy de e-mail do template atual')
  from eb.wa_textos t where t.chave = 'eb_v2_metade_lisinhob';
update eb.wa_textos set liberado = false where substitui is not null;

-- 31) FRONT A R$ 37 (19/12): link, {preco}, variáveis de preço do v3 e e-mail com o preço novo; passo final só por e-mail até a aprovação
select pg_temp.ok(eb.wa_destino('cheio', null, null, null, null, null, 'pix', 'p1_pix', null) like 'https://pay.cakto.com.br/6qqyuyb?%'
                  and eb.wa_destino('metade', null, null, null, null, null, 'pix', 'p4_final', null) like 'https://pay.cakto.com.br/6qqyuyb?coupon=METADE%',
                  '31a) recuperação aponta pra oferta do front em eb.config (6qqyuyb), cheia e com METADE');
select pg_temp.ok(eb.reais(37) = 'R$ 37' and eb.reais(18.5) = 'R$ 18,50' and eb.reais(eb.front_preco(true)) = 'R$ 18,50', '31b) formato do preço');
select pg_temp.ok(eb.wa_email_json(t, array['Vera', 'Se nada mudar…', 'amanhã às 19h'], 'https://escoladobumbum.com.br/r/x', 1)->>'html' like '%de R$ 37 por R$ 18,50%'
                  and eb.wa_email_json(t, array['Vera', 'Se nada mudar…', 'amanhã às 19h'], 'https://escoladobumbum.com.br/r/x', 1)->>'html' not like '%23,50%'
                  and eb.wa_email_json(t, array['Vera', 'Se nada mudar…', 'amanhã às 19h'], 'https://escoladobumbum.com.br/r/x', 1)::text not like '%{preco%',
                  '31c) e-mail da metade com o preço novo (sem marcador sobrando)')
  from eb.wa_textos t where t.chave = 'eb_metadeb';
select pg_temp.ok(not exists (select 1 from eb.wa_textos where email_corpo ~ 'R\$ 47 por|R\$ 23,50|Biquíni por R\$'), '31c) nenhum e-mail com o preço antigo do front');
-- passo final só por e-mail (whatsapp = false, se o dono pausar): sai o e-mail com o preço novo, nenhum template
update eb.wa_textos set liberado = false where substitui is not null;
update eb.wa_passos set whatsapp = false where template in ('eb_metade', 'eb_u_metade');
select pg_temp.cakto('purchase_refused', jsonb_build_object('id', 'rt-fr31', 'customer', jsonb_build_object('name', 'Fátima Front', 'email', 'front31@exemplo.com', 'phone', '5511987650098'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'refused', 'paymentMethod', 'credit_card', 'amount', 37, 'createdAt', pg_temp.iso('120 days')));
select eb.regua_tick(pg_temp.at('120 days 5 min'));
select eb.regua_tick(pg_temp.at('120 days 2 hours 5 min'));
create temp table t31 as select eb.regua_tick(pg_temp.at('122 days 9 hours 5 min')) r;
select pg_temp.ok((pg_temp.env('front31@exemplo.com', 'p3_final')).tipo = 'email' and (pg_temp.env('front31@exemplo.com', 'p3_final')).link_id is null
                  and (pg_temp.env('front31@exemplo.com', 'p3_final')).email_link_id is not null,
                  '31d) passo final sai só por e-mail: ' || coalesce((pg_temp.env('front31@exemplo.com', 'p3_final')).tipo, 'nada'));
select pg_temp.ok((select destino from eb.wa_links where id = (pg_temp.env('front31@exemplo.com', 'p3_final')).email_link_id) like 'https://pay.cakto.com.br/6qqyuyb?coupon=METADE%',
                  '31d) link do e-mail: oferta de R$ 37 com METADE');
select pg_temp.ok((select e->'email'->>'html' like '%R$ 18,50%' and e->'email'->>'html' not like '%23,50%' and e->>'so_email' = 'true'
                     from t31, jsonb_array_elements(r->'envios') e where e->>'envio_id' = (pg_temp.env('front31@exemplo.com', 'p3_final')).id::text),
                  '31d) e-mail com R$ 18,50 e nenhuma mensagem de WhatsApp');
-- depois da aprovação: liberado + WhatsApp religado → template v3 com o preço nas variáveis
update eb.wa_textos set liberado = true where substitui is not null and (chave like 'eb\_v3\_metade%' or chave like 'eb\_v4\_metade%');
update eb.wa_passos set whatsapp = true where template in ('eb_metade', 'eb_u_metade');
select pg_temp.cakto('purchase_refused', jsonb_build_object('id', 'rt-fr31b', 'customer', jsonb_build_object('name', 'Flávia Front', 'email', 'front31b@exemplo.com', 'phone', '5511987650099'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'refused', 'paymentMethod', 'credit_card', 'amount', 37, 'createdAt', pg_temp.iso('130 days')));
select eb.regua_tick(pg_temp.at('130 days 5 min'));
select eb.regua_tick(pg_temp.at('130 days 2 hours 5 min'));
create temp table t31b as select eb.regua_tick(pg_temp.at('132 days 9 hours 5 min')) r;
select pg_temp.ok((pg_temp.env('front31b@exemplo.com', 'p3_final')).template ~ '^eb_v[34]_metade',
                  '31e) aprovado: passo final usa o v3/v4: ' || coalesce((pg_temp.env('front31b@exemplo.com', 'p3_final')).template, 'nada'));
select pg_temp.ok((select (e->'mensagens'->0->'template'->>'name') ~ '^eb_v[34]_metade'
                          and (e->'mensagens'->0->'template'->'components')::text like '%R$ 18,50%'
                          and (e->'mensagens'->0->'template'->'components')::text not like '%23,50%'
                     from t31b, jsonb_array_elements(r->'envios') e where e->>'envio_id' = (pg_temp.env('front31b@exemplo.com', 'p3_final')).id::text),
                  '31e) mensagem pra Meta: template v3/v4 com R$ 18,50 nas variáveis');
update eb.wa_textos set liberado = false where substitui is not null;

-- 32) BUMPS E APP MAIS BARATOS (19/12): preços em eb.config; e-mails já com o preço novo; templates novos com o preço nas variáveis
select pg_temp.ok(eb.preco_var('dupla_de') = 'R$ 64' and eb.preco_var('preco_dupla') = 'R$ 27' and eb.preco_var('preco_lisinho') = 'R$ 37'
                  and eb.preco_var('preco_shot') = 'R$ 19,90' and eb.preco_var('kit5_de') = 'R$ 217,90' and eb.preco_var('kit6_de') = 'R$ 237,80'
                  and eb.preco_var('preco_kit') = 'R$ 97' and eb.preco_var('nome') is null,
                  '32a) preços de eb.config: Dupla de R$ 64 por R$ 27, Lisinho R$ 37, Shot R$ 19,90, kit de R$ 217,90 (5) / R$ 237,80 (6)');
select pg_temp.ok(not exists (select 1 from eb.wa_textos where coalesce(email_corpo, '') || coalesce(email_titulo, '') || coalesce(email_cta, '')
                              ~ 'R\$ 84|R\$ 245|R\$ 272|R\$ 14,90|R\$ 24,90|custa R\$ 47|presente de R\$ 47|os dois por R\$ 37'),
                  '32b) nenhum e-mail com o preço antigo de bump ou do app');
select pg_temp.ok(j::text like '%R$ 64%' and j::text like '%os dois por R$ 27%' and j::text not like '%R$ 84%' and j::text not like '%{%_de}%' and j::text not like '%{preco%',
                  '32b) e-mail da Dupla: de R$ 64 por R$ 27 (corpo e botão)')
  from (select eb.wa_email_json(t, array['Vera', 'amanhã às 19h'], 'https://escoladobumbum.com.br/r/x', 1) j from eb.wa_textos t where t.chave = 'eb_bumps') x;
select pg_temp.ok(j::text like '%R$ 217,90%' and j::text like '%R$ 97%' and j::text not like '%R$ 245%', '32b) e-mail do kit: R$ 217,90 separados')
  from (select eb.wa_email_json(t, array['Vera'], 'https://escoladobumbum.com.br/r/x', 1) j from eb.wa_textos t where t.chave = 'eb_kit5') x;
select pg_temp.ok(j::text like '%presente de R$ 37%' and j::text like '%custa R$ 37%' and j::text not like '%R$ 47%', '32b) e-mail do presente Lisinho: R$ 37')
  from (select eb.wa_email_json(t, array['Vera', 'Se nada mudar…', 'amanhã às 19h'], 'https://escoladobumbum.com.br/r/x', 1) j from eb.wa_textos t where t.chave = 'eb_metade_lisinho') x;
-- compradora sem os bumps: com o eb_v3_bumps liberado, o D1 sai com "R$ 64" e "R$ 27" nas variáveis
update eb.wa_passos set ativo = true where regua = 'compra' and passo = 'b1b_bumps';
update eb.wa_textos set liberado = true where chave in ('eb_v3_bumps', 'eb_v3_bumpsb');
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-du32', 'customer', jsonb_build_object('name', 'Duda Dupla', 'email', 'dupla32@exemplo.com', 'phone', '5511987650096'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'paid', 'paymentMethod', 'credit_card', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('140 days'), 'paidAt', pg_temp.iso('140 days')));
select eb.regua_tick(pg_temp.at('140 days 5 min'));
select eb.regua_tick(pg_temp.at('140 days 40 min'));
create temp table t32 as select eb.regua_tick(pg_temp.at('141 days 9 hours 5 min')) r;
select pg_temp.ok((pg_temp.env('dupla32@exemplo.com', 'b1b_bumps')).template in ('eb_v3_bumps', 'eb_v3_bumpsb'),
                  '32c) D1 da Dupla com o v3 liberado: ' || coalesce((pg_temp.env('dupla32@exemplo.com', 'b1b_bumps')).template, 'nada'));
select pg_temp.ok((select (e->'mensagens'->0->'template'->'components')::text like '%R$ 64%'
                          and (e->'mensagens'->0->'template'->'components')::text like '%R$ 27%'
                     from t32, jsonb_array_elements(r->'envios') e where e->>'envio_id' = (pg_temp.env('dupla32@exemplo.com', 'b1b_bumps')).id::text),
                  '32c) mensagem pra Meta: R$ 64 e R$ 27 nas variáveis');
update eb.wa_textos set liberado = false where substitui is not null;
update eb.wa_passos set ativo = false where regua = 'compra' and passo = 'b1b_bumps';

-- 33) teste de preço 37 × 47 (23/12): cada pessoa recebe o preço do próprio braço
update eb.config set valor = '' where chave = 'ab47_desde';
-- Clara: Pix pendente na oferta de R$ 47 (z3eh8ft) · Bruna: só passou pelo site, no braço 47 · Lia: Pix na oferta de R$ 37
select pg_temp.cakto('pix_gerado', jsonb_build_object('id', 'rt-p47', 'customer', jsonb_build_object('name', 'Clara Quarenta', 'email', 'clara47@exemplo.com', 'phone', '5511987650147'),
  'offer', jsonb_build_object('id', 'z3eh8ft', 'price', 47), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'waiting_payment', 'paymentMethod', 'pix', 'amount', 47.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('150 days'), 'pix', jsonb_build_object('qrCode', '000201PIXCLARA')));
select pg_temp.cakto('pix_gerado', jsonb_build_object('id', 'rt-p37', 'customer', jsonb_build_object('name', 'Lia Trinta', 'email', 'lia37@exemplo.com', 'phone', '5511987650137'),
  'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'waiting_payment', 'paymentMethod', 'pix', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('150 days'), 'pix', jsonb_build_object('qrCode', '000201PIXLIA')));
insert into eb.contacts (nome, email, telefone) values ('Bruna Site', 'bruna47@exemplo.com', '5511987650247');
insert into eb.visitors (visitor_id, first_seen, last_seen, arm) values ('v-bruna47', pg_temp.at('150 days'), pg_temp.at('150 days'), '47');
insert into eb.contact_visitors (contact_id, visitor_id) select contact_id, 'v-bruna47' from eb.contacts where email = 'bruna47@exemplo.com';
create temp table t33 as select (select contact_id from eb.contacts where email = 'clara47@exemplo.com') clara,
  (select contact_id from eb.contacts where email = 'bruna47@exemplo.com') bruna, (select contact_id from eb.contacts where email = 'lia37@exemplo.com') lia;
select pg_temp.ok(eb.front_arm(clara) = '37' and eb.front_arm(bruna) = '37' and eb.front_link(false, clara) = 'https://pay.cakto.com.br/6qqyuyb',
                  '33) teste desligado (ab47_desde vazio): todo mundo no 37') from t33;
update eb.config set valor = (pg_temp.at('100 days'))::text where chave = 'ab47_desde';
select pg_temp.ok(eb.front_arm(clara) = '47' and eb.front_arm(bruna) = '47' and eb.front_arm(lia) = '37' and eb.front_arm(null) = '37',
                  '33) braço: pedido z3eh8ft → 47, visitante 47 → 47, pedido 6qqyuyb → 37') from t33;
select pg_temp.ok(eb.front_preco(false, clara) = 47 and eb.front_preco(true, clara) = 23.5 and eb.front_preco(false, lia) = 37 and eb.front_preco(true, lia) = 18.5,
                  '33) preço por braço: 47 / 23,50 e 37 / 18,50') from t33;
select pg_temp.ok(eb.front_link(true, clara) = 'https://pay.cakto.com.br/z3eh8ft_1532179?coupon=METADE' and eb.front_link(false, lia) = 'https://pay.cakto.com.br/6qqyuyb',
                  '33) link por braço') from t33;
select pg_temp.ok(eb.preco_var('preco_cheio', bruna) = 'R$ 47' and eb.preco_var('preco_metade', bruna) = 'R$ 23,50' and eb.preco_var('preco_metade', lia) = 'R$ 18,50'
                  and eb.preco_var('preco_kit', bruna) = 'R$ 97' and eb.preco_var('preco_cheio') = 'R$ 37',
                  '33) variáveis dos templates por braço') from t33;
select pg_temp.ok(eb.precos_txt('de {preco_cheio} por {preco_metade}, kit {preco_kit}', clara) = 'de R$ 47 por R$ 23,50, kit R$ 97', '33) marcadores do e-mail por braço') from t33;
select pg_temp.ok(eb.wa_destino('metade', clara, null, 'Clara Quarenta', 'clara47@exemplo.com', '5511987650147', 'pix', 'p1_pix', 'rt-p47') like 'https://pay.cakto.com.br/z3eh8ft_1532179?coupon=METADE&%'
                  and eb.wa_destino('cheio', lia, null, 'Lia Trinta', 'lia37@exemplo.com', '5511987650137', 'pix', 'p1_pix', 'rt-p37') like 'https://pay.cakto.com.br/6qqyuyb?%',
                  '33) link rastreado da recuperação vai pra oferta do braço') from t33;
-- venda paga → evento 'purchase' p/ o PostHog (1x), com o braço pela oferta e o valor
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-p47', 'customer', jsonb_build_object('name', 'Clara Quarenta', 'email', 'clara47@exemplo.com', 'phone', '5511987650147'),
  'offer', jsonb_build_object('id', 'z3eh8ft', 'price', 47), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 47.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('150 days'), 'paidAt', pg_temp.iso('150 days 5 min')));
create temp table t33t as select eb.regua_tick(pg_temp.at('150 days 6 min')) r;
select pg_temp.ok(exists (select 1 from t33t, jsonb_array_elements(r->'posthog'->'batch') e
                          where e->>'event' = 'purchase' and e->'properties'->>'order_id' = 'rt-p47' and e->'properties'->>'arm' = '47'
                            and (e->'properties'->>'value')::numeric = 47 and e->'properties'->>'product' = 'front'),
                  '33) venda paga vira purchase no PostHog (braço 47, R$ 47)');
create temp table t33u as select eb.regua_tick(pg_temp.at('150 days 7 min')) r;
select pg_temp.ok(not exists (select 1 from t33u, jsonb_array_elements(coalesce(r->'posthog'->'batch', '[]')) e where e->'properties'->>'order_id' = 'rt-p47'),
                  '33) purchase sai 1 vez só');
-- visitante 47 de antes do teste não conta
update eb.visitors set last_seen = pg_temp.at('50 days') where visitor_id = 'v-bruna47';
select pg_temp.ok(eb.front_arm(bruna) = '37', '33) visitante 47 visto antes do início do teste → 37') from t33;
update eb.config set valor = '' where chave = 'ab47_desde';

do $$ begin raise notice 'RÉGUA: TODAS AS ASSERÇÕES OK'; end $$;
rollback;
