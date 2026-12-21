-- Teste da ficha de anamnese obrigatória (004). Banco DESCARTÁVEL com 001 → 004 aplicados:
--   psql -d eb_teste -v ON_ERROR_STOP=1 -f db/tests/test_anamnese.sql
-- Transação desfeita no fim; relógio simulado (eb.regua_tick(p_agora)).
\set ON_ERROR_STOP 1
begin;
update eb.config set valor = 'segredo-teste' where chave = 'cakto_secret';
update eb.config set valor = '%@teste.invalid' where chave = 'emails_teste';
update eb.config set valor = 'dry_run' where chave = 'wa_modo';
update eb.config set valor = 'https://escoladobumbum.com.br' where chave = 'site_url';

create temp table t_base as select (((now() at time zone 'America/Sao_Paulo')::date - 1) + time '10:00') at time zone 'America/Sao_Paulo' b0;
create or replace function pg_temp.at(p interval) returns timestamptz language sql stable as $$ select b0 + p from t_base $$;
create or replace function pg_temp.iso(p interval) returns text language sql stable as
$$ select to_char(pg_temp.at(p) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') $$;
create or replace function pg_temp.cakto(ev text, d jsonb) returns jsonb language sql as
$$ select eb.ingest_cakto(jsonb_build_object('secret', 'segredo-teste', 'event', ev, 'data', d)) $$;
create or replace function pg_temp.compra(p_id text, p_nome text, p_email text, p_tel text, p_quando interval) returns jsonb language sql as $$
  select (pg_temp.cakto('purchase_approved', jsonb_build_object('id', p_id, 'customer', jsonb_build_object('name', p_nome, 'email', p_email, 'phone', p_tel),
    'offer', jsonb_build_object('id', '6qqyuyb', 'price', 37), 'offer_type', 'main', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
    'status', 'paid', 'paymentMethod', 'pix', 'amount', 37.99, 'charged_fees', '0.99', 'createdAt', pg_temp.iso(p_quando), 'paidAt', pg_temp.iso(p_quando))))->'itens'->0
$$;
create or replace function pg_temp.env(p_email text, p_passo text) returns eb.wa_envios language sql stable as $$
  select w.* from eb.wa_envios w join eb.contacts c using (contact_id) where c.email = p_email and w.passo = p_passo order by w.id desc limit 1
$$;
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FALHOU: %', msg; end if; end $$;
create temp table t_tick (j jsonb);
create or replace function pg_temp.tick(p interval) returns jsonb language plpgsql as $$
declare j jsonb; begin j := eb.regua_tick(pg_temp.at(p)); insert into t_tick values (j); return j; end $$;
create or replace function pg_temp.saiu(p_email text, p_passo text) returns jsonb language sql stable as $$
  select e from t_tick, jsonb_array_elements(j->'envios') e where e->>'passo' = p_passo and e->'email'->>'para' = p_email order by 1 limit 1
$$;

-- 1) desligada: compra antiga (antes do corte) recebe o e-mail de acesso na hora, como sempre
select pg_temp.ok((pg_temp.compra('an-old-1', 'Olívia Antiga', 'olivia@exemplo.com', '5511987651001', '-2 days')->>'enviar_acesso')::boolean,
                  '1) ficha desligada: e-mail de acesso sai na compra');
select pg_temp.ok(eb.anamnese_desde() is null and eb.anamnese_status('olivia@exemplo.com') is null, '1) desligada: sem data de corte nem situação');

-- liga com corte em b0
update eb.config set valor = 'sim' where chave = 'anamnese_ativo';
update eb.config set valor = pg_temp.iso('0 min') where chave = 'anamnese_desde';

-- 2) compra depois do corte: SEM e-mail de acesso na compra (marcado como tratado), situação pendente
select pg_temp.ok(not (pg_temp.compra('an-new-1', 'Fernanda Nova', 'fernanda@exemplo.com', '5511987651002', '1 hour')->>'enviar_acesso')::boolean,
                  '2) ficha obrigatória: sem e-mail de acesso na compra');
select pg_temp.ok((select acesso_enviado_em is not null from eb.orders where order_id = 'an-new-1'), '2) pedido marcado: a conciliação não manda o acesso depois');
select pg_temp.ok(eb.ficha_obrigatoria('an-new-1') and not eb.ficha_obrigatoria('an-old-1'), '2) ficha obrigatória só na compra depois do corte');
select pg_temp.ok(eb.anamnese_status('fernanda@exemplo.com') = 'pendente' and eb.anamnese_status('olivia@exemplo.com') = 'isenta'
                  and eb.anamnese_status('ninguem@exemplo.com') is null, '2) situação: pendente / isenta / sem compra');

-- 3) régua: convite da ficha só por e-mail (WhatsApp desligado até APPROVED); o "acesso liberado" da compra fica de fora
select pg_temp.tick('1 hour 1 min'); select pg_temp.tick('1 hour 7 min'); select pg_temp.tick('1 hour 13 min');
select pg_temp.ok((pg_temp.env('fernanda@exemplo.com', 'b1_acesso')).id is null and (pg_temp.env('fernanda@exemplo.com', 'b1b_bumps')).id is null,
                  '3) régua da compra parada até a ficha (nada de acesso nem oferta para quem ainda não abriu o app)');
select pg_temp.ok((pg_temp.env('fernanda@exemplo.com', 'f1_convite')).tipo = 'email' and (pg_temp.env('fernanda@exemplo.com', 'f1_convite')).status = 'dry_run',
                  '3) f1_convite saiu só por e-mail');
select pg_temp.ok(pg_temp.saiu('fernanda@exemplo.com', 'f1_convite')->'email'->>'titulo' = 'Falta 1 passo pro seu acesso, Fernanda.'
                  and pg_temp.saiu('fernanda@exemplo.com', 'f1_convite')->'email'->>'assunto' = 'Falta 1 passo pro seu acesso',
                  '3) e-mail E1 com nome no título');
select pg_temp.ok((select l.destino from eb.wa_links l where l.id = (pg_temp.env('fernanda@exemplo.com', 'f1_convite')).email_link_id)
                  like 'https://escoladobumbum.com.br/anamnese/?e=fernanda%40exemplo.com&t=an-new-1&%', '3) link do e-mail abre a ficha com e-mail e pedido');
-- 1 mensagem por pessoa por rodada: a compra antiga ainda tem passos da régua de compra na fila (em produção eles já existem)
select pg_temp.tick('1 hour 19 min'); select pg_temp.tick('1 hour 25 min'); select pg_temp.tick('1 hour 31 min');
select pg_temp.ok((pg_temp.env('olivia@exemplo.com', 'c1_convite')).tipo = 'email', '3) compra antiga: convite (c1) por e-mail');
select pg_temp.ok((pg_temp.env('olivia@exemplo.com', 'c2_convite_wa')).id is null, '3) convite do WhatsApp (c2) desligado');

-- 4) lembrete em 2 h (só e-mail)
select pg_temp.tick('3 hours 2 min');
select pg_temp.ok((pg_temp.env('fernanda@exemplo.com', 'f2_lembrete')).tipo = 'email', '4) f2_lembrete em 2 h por e-mail');

-- 5) enviou a ficha: situação ok, acesso liberado (WhatsApp eb_acesso já aprovado + e-mail), lembretes param
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'fernanda@exemplo.com', 'nome', 'Fernanda', 'visitor_id', 'vis-fernanda-001',
       'objetivo', 'barriga', 'texto', 'nada'));
update eb.forms set recebido_em = pg_temp.at('5 hours') where tipo = 'anamnese';
select pg_temp.ok(eb.anamnese_status('fernanda@exemplo.com') = 'ok' and not eb.ficha_obrigatoria('an-new-1'), '5) ficha enviada: ok');
select pg_temp.tick('5 hours 1 min');
select pg_temp.ok((pg_temp.env('fernanda@exemplo.com', 'l1_acesso')).tipo = 'template' and (pg_temp.env('fernanda@exemplo.com', 'l1_acesso')).template = 'eb_acesso',
                  '5) acesso liberado pelo WhatsApp (eb_acesso)');
select pg_temp.ok(pg_temp.saiu('fernanda@exemplo.com', 'l1_acesso')->'email'->>'titulo' like 'Ficha recebida. Seu acesso está liberado, Fernanda.%', '5) e o e-mail do acesso');
select pg_temp.ok(pg_temp.saiu('fernanda@exemplo.com', 'l1_acesso') is not null, '5) acesso sai já no 1º tick depois da ficha');
select pg_temp.tick('5 hours 7 min');
select pg_temp.ok((pg_temp.env('fernanda@exemplo.com', 'b1_acesso')).motivo = 'via_ficha', '5) régua da compra começa na ficha (b1_acesso via_ficha)');
select pg_temp.tick('1 day 2 hours');
select pg_temp.ok((pg_temp.env('fernanda@exemplo.com', 'f3_lembrete')).motivo = 'fez_ficha', '5) lembrete D+1 pulado: fez_ficha');
-- conciliação depois da ficha não manda o e-mail de acesso de novo
select pg_temp.ok(not (pg_temp.compra('an-new-1', 'Fernanda Nova', 'fernanda@exemplo.com', '5511987651002', '1 hour')->>'enviar_acesso')::boolean,
                  '5) reprocessar o pedido não duplica o acesso');

-- 6) recusou o complemento E o downsell na ficha → downsell por e-mail em 90 min, pelo produto recusado
select eb.ingest_events(jsonb_build_object('events', jsonb_build_array(
  jsonb_build_object('event_id', 'an-ds-1', 'name', 'downsell_offer_view', 'ts', extract(epoch from pg_temp.at('5 hours')) * 1000,
    'visitor_id', 'vis-fernanda-001', 'page', 'anamnese', 'attribution', '{}'::jsonb, 'props', jsonb_build_object('product', 'barriga', 'page', 'anamnese', 'value', 33.5))
)), '200.1.1.9', 'Mozilla/5.0 (iPhone)');
select pg_temp.tick('6 hours 31 min');
select pg_temp.ok((pg_temp.env('fernanda@exemplo.com', 'd1_downsell')).tipo = 'email' and (pg_temp.env('fernanda@exemplo.com', 'd1_downsell')).oferta = 'downsell_barriga',
                  '6) downsell da Barriga por e-mail');
select pg_temp.ok((pg_temp.env('fernanda@exemplo.com', 'd1_downsell')).payload->'vals' = '["Fernanda", "Barriga de Biquíni", "33,50", "67"]'::jsonb,
                  '6) variáveis: nome, produto, preço com desconto e cheio');
select pg_temp.ok((select l.destino from eb.wa_links l where l.id = (pg_temp.env('fernanda@exemplo.com', 'd1_downsell')).email_link_id) like 'https://pay.cakto.com.br/s6k6bqr?%',
                  '6) link para a oferta de R$ 33,50 da Barriga');

-- 6b) viu SÓ a oferta de R$ 67 (sem chegar ao downsell) e não comprou: também recebe o downsell em 90 min
select pg_temp.compra('an-new-4', 'Iara Nova', 'iara@exemplo.com', '5511987651004', '5 hours');
insert into eb.contact_visitors (contact_id, visitor_id) select contact_id, 'vis-iara-001' from eb.contacts where email = 'iara@exemplo.com' on conflict do nothing;
select eb.ingest_events(jsonb_build_object('events', jsonb_build_array(
  jsonb_build_object('event_id', 'an-up-4', 'name', 'upsell_offer_view', 'ts', extract(epoch from pg_temp.at('6 hours')) * 1000,
    'visitor_id', 'vis-iara-001', 'page', 'anamnese', 'attribution', '{}'::jsonb, 'props', jsonb_build_object('product', 'acelerador', 'page', 'anamnese', 'value', 67))
)), '200.1.1.9', 'Mozilla/5.0 (iPhone)');
select pg_temp.tick('7 hours 31 min'); select pg_temp.tick('7 hours 37 min'); select pg_temp.tick('7 hours 43 min');
select pg_temp.ok((pg_temp.env('iara@exemplo.com', 'd1_downsell')).oferta = 'downsell_acelerador', '6b) só viu os R$ 67: downsell do Sob Medida em 90 min');

-- 7) ligar o WhatsApp (templates APPROVED): o próximo lembrete sai pelos dois canais
select pg_temp.compra('an-new-2', 'Gabi Nova', 'gabi@exemplo.com', '5511987651003', '1 day');
update eb.wa_passos set whatsapp = true where regua in ('ficha', 'downsell_ficha');
select pg_temp.tick('1 day 1 min');
select pg_temp.ok((pg_temp.env('gabi@exemplo.com', 'f1_convite')).tipo = 'template' and (pg_temp.env('gabi@exemplo.com', 'f1_convite')).email_status = 'pendente',
                  '7) com o WhatsApp ligado: convite por template + e-mail');
select pg_temp.ok((pg_temp.env('gabi@exemplo.com', 'f1_convite')).payload->'vals' = '["Gabi", "an-new-2", "Efeito Biquíni"]'::jsonb, '7) variáveis do eb_anamnese');

-- 7b) order bump da compra nova não manda o e-mail de acesso antes da ficha
select pg_temp.ok(not (pg_temp.cakto('purchase_approved', jsonb_build_object('id', 'an-bump-2', 'customer', jsonb_build_object('name', 'Gabi Nova', 'email', 'gabi@exemplo.com', 'phone', '5511987651003'),
    'offer', jsonb_build_object('id', 'xx', 'price', 17), 'offer_type', 'orderbump', 'product', jsonb_build_object('id', '307c4f62-5de7-4575-b01e-a0a437c0dc6c'),
    'status', 'paid', 'paymentMethod', 'pix', 'amount', 17, 'charged_fees', '0', 'createdAt', pg_temp.iso('1 day'), 'paidAt', pg_temp.iso('1 day')))->'itens'->0->>'enviar_acesso')::boolean,
  '7b) order bump antes da ficha: sem e-mail de acesso');

-- 7c) ficha enviada com OUTRO e-mail, mas com o pedido do link: libera o acesso da compra
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'gabi.outro@exemplo.com', 'nome', 'Gabi', 'pedido', 'an-new-2', 'objetivo', 'empinado'));
update eb.forms set recebido_em = pg_temp.at('1 day 30 min') where tipo = 'anamnese' and email = 'gabi.outro@exemplo.com';
select pg_temp.ok(eb.anamnese_status('gabi@exemplo.com') = 'ok', '7c) ficha casada pelo pedido: situação ok');
select pg_temp.tick('1 day 31 min');
select pg_temp.ok((pg_temp.env('gabi@exemplo.com', 'l1_acesso')).ref = 'an-new-2' and (pg_temp.env('gabi@exemplo.com', 'l1_acesso')).email = 'gabi@exemplo.com',
                  '7c) acesso liberado para o e-mail da compra');

-- 7d) clicou "sair" num e-mail antigo: o convite da ficha (essencial) sai mesmo assim
select pg_temp.compra('an-new-3', 'Helena Nova', 'helena@exemplo.com', null, '1 day 1 hour');
insert into eb.wa_supressao (chave, canal, motivo) values ('helena@exemplo.com', 'email', 'optout');
select pg_temp.tick('1 day 1 hour 2 min');
select pg_temp.ok((pg_temp.env('helena@exemplo.com', 'f1_convite')).status = 'dry_run', '7d) opt-out de e-mail não barra o convite da ficha');

-- 8) info para o app/ficha: situação + quiz
insert into eb.quiz (visitor_id, nome, respostas, completou) values ('vis-fernanda-001', 'Fernanda', '{"formato": "achatado", "evita": ["praia"]}', true)
on conflict (visitor_id) do update set respostas = excluded.respostas, completou = true;
select pg_temp.ok(eb.anamnese_info('fernanda@exemplo.com')->>'status' = 'ok' and eb.anamnese_info('fernanda@exemplo.com')->'quiz'->'r'->>'formato' = 'achatado',
                  '8) anamnese_info devolve situação e quiz');

-- 9) data de corte inválida = desligado (nunca trava o acesso)
update eb.config set valor = 'ontem' where chave = 'anamnese_desde';
select pg_temp.ok(eb.anamnese_desde() is null and not eb.ficha_obrigatoria('an-new-2'), '9) corte inválido = desligado');

do $$ begin raise notice 'ANAMNESE: TODAS AS ASSERÇÕES OK'; end $$;
rollback;
