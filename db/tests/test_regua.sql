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
  'offer', jsonb_build_object('id', 'z3eh8ft', 'price', 47), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'waiting_payment', 'paymentMethod', 'pix', 'amount', 47.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('0 min'), 'pix', jsonb_build_object('qrCode', '000201PIXDAPAULA')));

-- Ana: abandonou o checkout às 22:30 de ontem
select pg_temp.cakto('checkout_abandonment', jsonb_build_object('offer', jsonb_build_object('id', 'z3eh8ft', 'price', 47), 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'customerName', 'Ana', 'customerEmail', 'ana@exemplo.com', 'customerCellphone', '(31) 98765-0003', 'createdAt', pg_temp.iso('12 hours 30 min')));

-- Bia (compradora): pagou o front no Pix às 10:00
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-comp-1', 'customer', jsonb_build_object('name', 'Beatriz Lima', 'email', 'beatriz@exemplo.com', 'phone', '5511987650004'),
  'offer', jsonb_build_object('id', 'z3eh8ft', 'price', 47), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 47.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('0 min'), 'paidAt', pg_temp.iso('0 min')));

-- Inês: telefone inválido (sequência repetida); Tati: pedido de teste com telefone que não é de teste
select eb.ingest_form(jsonb_build_object('tipo', 'lead', 'source', 'quiz', 'phone', '11999999999', 'nome', 'Inês', 'email', 'ines@exemplo.com'));
select pg_temp.cakto('purchase_refused', jsonb_build_object('id', 'rt-tst-1', 'customer', jsonb_build_object('name', 'Tati', 'email', 'tati@teste.invalid', 'phone', '5511987650005'),
  'offer', jsonb_build_object('id', 'z3eh8ft', 'price', 47), 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'status', 'refused', 'paymentMethod', 'credit_card', 'amount', 47, 'createdAt', pg_temp.iso('0 min')));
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
select pg_temp.ok((pg_temp.env('ines@exemplo.com', 'p1_quebra')).motivo = 'telefone_invalido', 'telefone inválido pula');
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
select pg_temp.ok((select r->'acoes'->0->'mensagens'->0->'text'->>'body' from ent2) like '%R$ 2,24 por dia%', 'objeção preço: preço por dia do preço cheio');
select pg_temp.ok((select r->'acoes'->0->'mensagens'->0->'text'->>'body' from ent2) like '%/r/%', 'objeção preço: link rastreado');
select pg_temp.ok(eb.wa_entrada(jsonb_build_object('telefone', '5521987650002', 'wamid', 'wamid.in.2', 'payload', 'preco'))->>'repetido' = 'true', 'mesma mensagem 2x não responde 2x');

-- conversa aberta: o D1 19h sai como mensagem livre (grátis), não template
update eb.wa_entrada set recebido_em = pg_temp.at('1 day 8 hours') where wamid = 'wamid.in.2';
select eb.regua_tick(pg_temp.at('1 day 9 hours 5 min'));
select pg_temp.ok((pg_temp.env('paula@exemplo.com', 'p3_link_novo')).tipo = 'sessao', 'conversa aberta: passo vira mensagem livre');
select pg_temp.ok((pg_temp.env('paula@exemplo.com', 'p3_link_novo')).custo = 0, 'mensagem livre não custa');
-- mensagem livre mantém o botão do template: link vira cta_url (1 mensagem só) e as respostas rápidas viram instrução no rodapé
select pg_temp.ok((select jsonb_array_length(payload->'mensagens') from eb.wa_envios where id = (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).id) = 1, 'mensagem livre: 1 mensagem só (a régua manda mensagens[0])');
select pg_temp.ok((select payload->'mensagens'->0->'interactive'->>'type' from eb.wa_envios where id = (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).id) = 'cta_url', 'mensagem livre: botão de link (cta_url)');
select pg_temp.ok((select payload->'mensagens'->0->'interactive'->'action'->'parameters'->>'url' from eb.wa_envios where id = (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).id) like '%/r/%', 'mensagem livre: link rastreado no botão');
select pg_temp.ok((select payload->'mensagens'->0->'interactive'->'footer'->>'text' from eb.wa_envios where id = (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).id) like '%NÃO QUERO RECEBER%', 'mensagem livre: rodapé ensina a sair');
select pg_temp.ok(not exists (select 1 from eb.wa_textos t where t.categoria is not null and length('Responda ' || (select string_agg(upper(b->>'texto'), ' ou ') from jsonb_array_elements(t.botoes) b where b->>'tipo' = 'quick_reply')) > 60), 'rodapé cabe em 60 caracteres em todos os templates');
select pg_temp.ok((eb.wa_sessao_json((select t from eb.wa_textos t where chave = 'eb_quebra_2'), array['Ana','x','y','z'], null, 7))->0->'interactive'->>'type' = 'button', 'só respostas rápidas: botões de resposta');
select pg_temp.ok((eb.wa_sessao_json((select t from eb.wa_textos t where chave = 'eb_quebra_2'), array['Ana','x','y','z'], null, 7))->0->'interactive'->'action'->'buttons'->0->'reply'->>'id' = 'falar:7', 'botão de resposta leva gatilho:envio');
-- wamids: status da 2ª mensagem de uma resposta (áudio + texto) não vira "atendimento humano"
select eb.wa_resultado(jsonb_build_object('envio_id', (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).id, 'ok', true, 'wamid', 'wamid.A1', 'wamids', jsonb_build_array('wamid.A1', 'wamid.A2')));
update eb.wa_envios set criado_em = now() - interval '2 hours' where telefone = (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).telefone;
select pg_temp.ok((eb.wa_status(jsonb_build_object('status', 'read', 'wamid', 'wamid.A2', 'telefone', (pg_temp.env('paula@exemplo.com', 'p3_link_novo')).telefone)))->>'conhecido' = 'true', 'status da 2ª mensagem do envio é reconhecido (não vira atendimento humano)');

-- ---------- 7) último preço visto e link que vence ----------
select eb.regua_tick(pg_temp.at('2 days 9 hours 5 min'));   -- D2 19:05
select pg_temp.ok(coalesce((pg_temp.env('luana@exemplo.com', 'p2_final')).grupo, (pg_temp.env('luana@exemplo.com', 'p2_final')).template) = 'eb_metade_shot', 'viu o 50%: oferta final = metade + Shot');
select pg_temp.ok((pg_temp.env('luana@exemplo.com', 'p2_final')).oferta = 'metade_shot', 'oferta registrada');
create temp table lk as select * from eb.wa_links where id = (pg_temp.env('luana@exemplo.com', 'p2_final')).link_id;
select pg_temp.ok((select destino from lk) like 'https://pay.cakto.com.br/z3eh8ft?coupon=METADE&name=Luana%', 'Cakto com cupom e nome');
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
  'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'), 'status', 'paid', 'paymentMethod', 'pix', 'amount', 47.99, 'charged_fees', '0.99',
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
  'offer', jsonb_build_object('id', 'z3eh8ft', 'price', 47), 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'status', 'refused', 'paymentMethod', 'credit_card', 'amount', 47, 'createdAt', pg_temp.iso('3 days')));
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
  'offer', jsonb_build_object('id', 'z3eh8ft', 'price', 47), 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'), 'couponCode', 'METADE',
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 24.49, 'charged_fees', '0.99', 'paidAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));
select pg_temp.ok(eb.brindes('luana@exemplo.com') = '{cha}', 'Shot de presente liberado');
select pg_temp.ok(eb.brindes('paula@exemplo.com') = '{}', 'sem brinde p/ quem não recebeu a oferta');

-- ---------- 15) braço "compra": janela do site + abandono da Cakto 10 min depois = 1 régua só ----------
update eb.config set valor = 'dry_run' where chave = 'wa_modo';
select eb.ingest_form(jsonb_build_object('tipo', 'lead', 'source', 'compra', 'phone', '11987650006', 'nome', 'Carla', 'email', 'carla@exemplo.com'));
update eb.forms set recebido_em = pg_temp.at('4 days 1 hour') where nome = 'Carla';
select eb.regua_tick(pg_temp.at('4 days 1 hour 20 min'));
select pg_temp.cakto('checkout_abandonment', jsonb_build_object('offer', jsonb_build_object('id', 'z3eh8ft', 'price', 47), 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'customerName', 'Carla', 'customerEmail', 'carla@exemplo.com', 'customerCellphone', '11987650006', 'createdAt', pg_temp.iso('4 days 1 hour 25 min')));
select eb.regua_tick(pg_temp.at('4 days 1 hour 50 min'));
select pg_temp.ok((select count(*) from eb.wa_envios w join eb.contacts c using (contact_id) where c.email = 'carla@exemplo.com' and w.passo = 'p1_quebra') = 1,
  'janela do site + abandono da Cakto: 1 quebra-padrão só');
select pg_temp.ok((select count(*) from eb.wa_envios w join eb.contacts c using (contact_id) where c.email = 'carla@exemplo.com' and w.status = 'dry_run') = 1,
  'braço compra: o 1º contato saiu');

-- ---------- 16) redirecionador /r/<id> ----------
create temp table r16_lk as select eb.wa_novo_link(null, null, 'metade', 'https://pay.cakto.com.br/z3eh8ft?coupon=METADE&name=Ana', now() + interval '1 hour') m,
                               eb.wa_novo_link(null, null, 'downsell', 'https://pay.cakto.com.br/p6iomc3?email=a%40b.c', now() - interval '1 minute') d;
select pg_temp.ok(eb.r_resolver((select m from r16_lk), '200.1.1.1', 'Mozilla/5.0')->>'destino' like 'https://pay.cakto.com.br/z3eh8ft?coupon=METADE%', 'link no prazo → checkout com cupom');
select pg_temp.ok(eb.r_resolver((select m from r16_lk), '200.1.1.1', 'WhatsApp/2.24.1 A')->>'destino' like 'https://pay.cakto.com.br/%', 'prévia do WhatsApp segue o link');
select pg_temp.ok((select cliques from eb.wa_links where id = (select m from r16_lk)) = 1, 'prévia do WhatsApp não conta clique');
select pg_temp.ok(eb.r_resolver((select d from r16_lk))->>'destino' = 'https://pay.cakto.com.br/p6iomc3?email=a%40b.c', 'downsell vencido: abre a mesma oferta');
update eb.wa_links set vence_em = now() - interval '1 second' where id = (select m from r16_lk);
select pg_temp.ok(eb.r_resolver((select m from r16_lk))->>'destino' = 'https://pay.cakto.com.br/z3eh8ft?coupon=METADE&name=Ana', 'METADE vencida: continua com o cupom');
select pg_temp.ok((eb.r_resolver((select m from r16_lk))->>'vencido')::boolean, 'vencido fica registrado p/ análise');
select pg_temp.ok(eb.r_resolver('naoexiste')->>'destino' = 'https://escoladobumbum.com.br/oferta/', 'link desconhecido → oferta');
-- descadastro do e-mail: link assinado; abrir não descadastra (robô de e-mail), só o botão da página
create temp table r16_sx as select w.id, w.email from eb.wa_envios w where w.email is not null order by w.id limit 1;
select pg_temp.ok(eb.r_resolver(eb.sair_id((select id from r16_sx)))->>'destino' like '%/saiu/?k=sair-%', 'link do e-mail abre a página');
select pg_temp.ok(not exists (select 1 from eb.wa_supressao where chave = (select email from r16_sx)), 'abrir o link não descadastra');
select pg_temp.ok(eb.r_resolver('sairok-' || (select id from r16_sx) || '-0000000000')->>'destino' like '%/saiu/?ok=0', 'assinatura errada não descadastra');
select pg_temp.ok(eb.r_resolver('sairok-' || substr(eb.sair_id((select id from r16_sx)), 6), '200.1.1.1', 'Mozilla/5.0')->>'destino' like '%/saiu/?ok=1', 'botão descadastra');
select pg_temp.ok(exists (select 1 from eb.wa_supressao where chave = (select email from r16_sx) and canal = 'email'), 'e-mail suprimido');

-- ---------- 17) canal: Graph direta + espelho no Chatwoot só p/ compradoras ----------
select pg_temp.ok(eb.cfg('wa_envio_via') = 'graph' and eb.cfg('chatwoot_espelho') = 'compradoras', 'padrão: Graph direta, espelho só p/ compradoras');
select pg_temp.ok(eb.wa_espelho((select contact_id from eb.contacts where email = 'beatriz@exemplo.com'), 'beatriz@exemplo.com'), 'compradora: espelha');
select pg_temp.ok(not eb.wa_espelho((select contact_id from eb.contacts where email = 'carla@exemplo.com'), 'carla@exemplo.com'), 'lead (não comprou): não espelha');
select pg_temp.ok(not eb.wa_espelho(0, null), 'número desconhecido (contact 0): não espelha por padrão');
update eb.config set valor = 'nenhum' where chave = 'chatwoot_espelho';
select pg_temp.ok(not eb.wa_espelho((select contact_id from eb.contacts where email = 'beatriz@exemplo.com'), 'beatriz@exemplo.com'), 'espelho desligado');
update eb.config set valor = 'compradoras' where chave = 'chatwoot_espelho';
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
select pg_temp.ok((select count(*) from eb.wa_textos where categoria = 'marketing' and variante_de is null) = (select count(*) from eb.wa_textos where variante_de is not null), 'cada template de marketing tem exatamente 1 versão B');
select pg_temp.ok(not exists (select 1 from eb.wa_textos b join eb.wa_textos a on a.chave = b.variante_de
  where b.vars <> a.vars or b.botoes <> a.botoes or b.categoria <> a.categoria or b.header is distinct from a.header or b.chave <> a.chave || 'b'), 'B igual ao A em variáveis, botões, categoria, mídia');
select pg_temp.ok(not exists (select 1 from eb.wa_textos t where t.corpo ~ '^\{\{' or t.corpo ~ '\{\{[0-9]+\}\}\s*$' or length(t.corpo) > 1024), 'corpo: não começa/termina com variável, ≤ 1024');
select pg_temp.ok(not exists (select 1 from eb.wa_textos t where (select count(distinct m[1]) from regexp_matches(t.corpo, '\{\{([0-9]+)\}\}', 'g') m) <> cardinality(t.vars)), 'nº de {{n}} = nº de variáveis');
select pg_temp.ok(not exists (select 1 from eb.wa_textos t where t.categoria = 'marketing' and split_part(t.corpo, E'\n', 1) <> upper(split_part(t.corpo, E'\n', 1)) and t.chave not in ('eb_metade_shot')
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
  'offer', jsonb_build_object('id', 'z3eh8ft', 'price', 47), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'name', 'Efeito Biquíni'),
  'status', 'waiting_payment', 'paymentMethod', 'pix', 'amount', 47.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('12 hours 30 min'), 'pix', jsonb_build_object('qrCode', '000201PIXDALIA')));   -- 22:30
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
  'offer', jsonb_build_object('id', 'z3eh8ft', 'price', 47), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 47.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('23 hours'), 'paidAt', pg_temp.iso('23 hours')));
insert into eb.wa_supressao (chave, canal, motivo, detalhe) values ('5511987650011', 'whatsapp', 'optout', 'teste');
select eb.regua_tick(pg_temp.at('23 hours 10 min'));
select pg_temp.ok((pg_temp.env('olga@exemplo.com', 'b1_acesso')).status = 'dry_run', '20b) opt-out de marketing não barra o acesso (utilidade)');

-- 20c) compra antiga (1ª ativação): não manda "acesso liberado" dias depois
select pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'rt-old', 'customer', jsonb_build_object('name', 'Vera Velha', 'email', 'vera@exemplo.com', 'phone', '5511987650012'),
  'offer', jsonb_build_object('id', 'z3eh8ft', 'price', 47), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 47.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso('-9 days'), 'paidAt', pg_temp.iso('-9 days')));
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

do $$ begin raise notice 'RÉGUA: TODAS AS ASSERÇÕES OK'; end $$;
rollback;
