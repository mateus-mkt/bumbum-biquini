-- Quem o robô da Bia atende (22/12): imprime uma tabela por tipo de compradora e CONFERE (23/12): robo/recebe_bot = t só para upsell e
-- downsell novos, pagos e sem reembolso.
-- Teste do acompanhamento com a Bia (005). Banco DESCARTÁVEL com 001 → 005 aplicados:
--   psql -d eb_teste -v ON_ERROR_STOP=1 -f db/tests/test_acompanhamento.sql
-- Transação desfeita no fim; relógio simulado (eb.regua_tick(p_agora), eb.acomp_decidir(..., p_agora)).
-- b0 = ontem 10:00 em São Paulo; "dia 1" das alunas = hoje.
\set ON_ERROR_STOP 1
begin;
update eb.config set valor = 'segredo-teste' where chave = 'cakto_secret';
update eb.config set valor = '%@teste.invalid' where chave = 'emails_teste';
update eb.config set valor = 'dry_run' where chave = 'wa_modo';
update eb.config set valor = 'https://escoladobumbum.com.br' where chave = 'site_url';
update eb.config set valor = 'nao' where chave = 'anamnese_ativo';
update eb.config set valor = '' where chave = 'acomp_desde';

create temp table t_base as select (((now() at time zone 'America/Sao_Paulo')::date - 1) + time '10:00') at time zone 'America/Sao_Paulo' b0;
create or replace function pg_temp.at(p interval) returns timestamptz language sql stable as $$ select b0 + p from t_base $$;
create or replace function pg_temp.iso(p interval) returns text language sql stable as
$$ select to_char(pg_temp.at(p) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') $$;
create or replace function pg_temp.cakto(ev text, d jsonb) returns jsonb language sql as
$$ select eb.ingest_cakto(jsonb_build_object('secret', 'segredo-teste', 'event', ev, 'data', d)) $$;
-- pedido: tipo front | up (qtkoksn) | down (tfjsxbn), os 2 no produto novo 8a20c2b8 "Acelerador Bumbum Cheio"
--         | sob (Sob Medida, 46iuyhf) | lista (lista por outra oferta) | up_old (4dks4u3, Sob Medida) | down_old (x7tv2b3, Mercado do Bumbum)
create or replace function pg_temp.pedido(p_id text, p_nome text, p_email text, p_tel text, p_tipo text, p_quando interval, p_status text default 'paid') returns jsonb language sql as $$
  select (pg_temp.cakto(case p_status when 'paid' then 'purchase_approved' when 'refunded' then 'refund' else p_status end, jsonb_build_object('id', p_id,
    'customer', jsonb_build_object('name', p_nome, 'email', p_email, 'phone', p_tel),
    'offer', jsonb_build_object('id', case p_tipo when 'front' then '6qqyuyb' when 'up' then 'qtkoksn' when 'down' then 'tfjsxbn' when 'sob' then '46iuyhf'
                                                  when 'up_old' then '4dks4u3' when 'down_old' then 'x7tv2b3' else 'zzlista' end,
                                'price', case p_tipo when 'front' then 37 when 'up' then 97 when 'up_old' then 97 when 'down' then 47 when 'down_old' then 47 else 67 end),
    'offer_type', case p_tipo when 'front' then 'main' when 'down' then 'downsell' when 'down_old' then 'downsell' else 'upsell' end,
    'product', jsonb_build_object('id', case p_tipo when 'front' then '307c4f62-5de7-4575-b01e-a0a437c0dc6c' when 'up' then '8a20c2b8-1fbb-4fab-af35-942ae815e624'
                                   when 'down' then '8a20c2b8-1fbb-4fab-af35-942ae815e624'
                                   when 'sob' then 'b1b5c306-eea0-4e62-abba-77f2e6699758' when 'up_old' then 'b1b5c306-eea0-4e62-abba-77f2e6699758'
                                   else 'cce22fa8-a216-48a3-b8f7-3fdc35ff4640' end, 'name', case p_tipo when 'up' then 'Acelerador Bumbum Cheio' when 'down' then 'Acelerador Bumbum Cheio' else null end),
    'status', p_status, 'paymentMethod', 'pix', 'amount', 97, 'charged_fees', '0', 'createdAt', pg_temp.iso(p_quando), 'paidAt', pg_temp.iso(p_quando))))->'itens'->0
$$;
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FALHOU: %', msg; end if; end $$;
create or replace function pg_temp.ac(p_email text) returns eb.acompanhamento language sql stable as $$
  select a.* from eb.acompanhamento a join eb.contacts c using (contact_id) where c.email = p_email
$$;
create or replace function pg_temp.env(p_email text, p_passo text) returns eb.wa_envios language sql stable as $$
  select w.* from eb.wa_envios w join eb.contacts c using (contact_id) where c.email = p_email and w.passo = p_passo order by w.id desc limit 1
$$;
create temp table t_tick (j jsonb);
create or replace function pg_temp.tick(p interval) returns jsonb language plpgsql as $$
declare j jsonb; begin j := eb.regua_tick(pg_temp.at(p)); insert into t_tick values (j); return j; end $$;
create or replace function pg_temp.dec(p_tel text, p_tipo text, p_texto text, p_ramo text, p_wamid text, p interval) returns jsonb language sql as
$$ select eb.acomp_decidir(p_tel, p_tipo, p_texto, p_ramo, p_wamid, pg_temp.at(p)) $$;
-- mensagem dela no webhook (abre a janela de 24 h na hora simulada)
create or replace function pg_temp.entrada(p_tel text, p_wamid text, p_tipo text, p_texto text, p interval, p_payload text default null) returns jsonb language plpgsql as $$
declare j jsonb;
begin
  j := eb.wa_entrada(jsonb_build_object('telefone', p_tel, 'wamid', p_wamid, 'tipo', p_tipo, 'texto', p_texto, 'payload', p_payload, 'origem', 'meta'));
  update eb.wa_entrada set recebido_em = pg_temp.at(p) where wamid = p_wamid;
  return j;
end $$;
-- ===== Bloqueio do robô: só quem comprou o acompanhamento (depois do lançamento) recebe resposta =====
select eb.acomp_lancar();
update eb.config set valor = (pg_temp.at('-1 hour'))::text where chave = 'acomp_desde';
-- compras
select pg_temp.pedido('ped-front', 'Fernanda Front', 'fernanda@exemplo.com', '5511900000001', 'front', '0 min');
select pg_temp.pedido('ped-sob', 'Sofia Sob', 'sofia@exemplo.com', '5511900000002', 'front', '0 min');
select pg_temp.pedido('ped-sob2', 'Sofia Sob', 'sofia@exemplo.com', '5511900000002', 'sob', '5 min');
select pg_temp.pedido('ped-old', 'Olga Antiga', 'olga@exemplo.com', '5511900000003', 'front', '0 min');
select pg_temp.pedido('ped-old2', 'Olga Antiga', 'olga@exemplo.com', '5511900000003', 'up_old', '5 min');
select pg_temp.pedido('ped-dold', 'Dalva Antiga', 'dalva@exemplo.com', '5511900000004', 'down_old', '5 min');
select pg_temp.pedido('ped-up', 'Ursula Up', 'ursula@exemplo.com', '5511900000005', 'front', '0 min');
select pg_temp.pedido('ped-up2', 'Ursula Up', 'ursula@exemplo.com', '5511900000005', 'up', '5 min');
select pg_temp.pedido('ped-dn', 'Diana Down', 'diana@exemplo.com', '5511900000006', 'front', '0 min');
select pg_temp.pedido('ped-dn2', 'Diana Down', 'diana@exemplo.com', '5511900000006', 'down', '5 min');
select pg_temp.pedido('ped-ref', 'Rita Reemb', 'rita@exemplo.com', '5511900000007', 'up', '5 min');
select pg_temp.pedido('ped-ref', 'Rita Reemb', 'rita@exemplo.com', '5511900000007', 'up', '30 min', 'refunded');
select pg_temp.pedido('ped-pix', 'Paula Pix', 'paula@exemplo.com', '5511900000008', 'up', '5 min', 'waiting_payment');

-- resultado por tipo de compradora (impresso e conferido)
create temp table t_bl as
select 1 n, 'Lead (nunca comprou)' quem, eb.acomp_robo('5511900000009') robo, (pg_temp.entrada('5511900000009','w9','text','oi bia, quero começar', '1 hour')) ? 'acomp' recebe_bot, coalesce(array_to_string(eb.acomp_produtos('lead@exemplo.com'),','),'') app
union all select 2, 'Só front', eb.acomp_robo('5511900000001'), pg_temp.entrada('5511900000001','w1','text','oi bia', '1 hour') ? 'acomp', array_to_string(eb.acomp_produtos('fernanda@exemplo.com'),',')
union all select 3, 'Front + Sob Medida 67', eb.acomp_robo('5511900000002'), pg_temp.entrada('5511900000002','w2','text','oi bia', '1 hour') ? 'acomp', array_to_string(eb.acomp_produtos('sofia@exemplo.com'),',')
union all select 4, 'Oferta antiga 4dks4u3', eb.acomp_robo('5511900000003'), pg_temp.entrada('5511900000003','w3','text','oi bia', '1 hour') ? 'acomp', array_to_string(eb.acomp_produtos('olga@exemplo.com'),',')
union all select 5, 'Oferta antiga x7tv2b3', eb.acomp_robo('5511900000004'), pg_temp.entrada('5511900000004','w4','text','oi bia', '1 hour') ? 'acomp', array_to_string(eb.acomp_produtos('dalva@exemplo.com'),',')
union all select 6, 'Upsell novo R$97', eb.acomp_robo('5511900000005'), pg_temp.entrada('5511900000005','w5','text','oi bia', '1 hour') ? 'acomp', array_to_string(eb.acomp_produtos('ursula@exemplo.com'),',')
union all select 7, 'Downsell novo R$47', eb.acomp_robo('5511900000006'), pg_temp.entrada('5511900000006','w6','text','oi bia', '1 hour') ? 'acomp', array_to_string(eb.acomp_produtos('diana@exemplo.com'),',')
union all select 8, 'Upsell reembolsado', eb.acomp_robo('5511900000007'), pg_temp.entrada('5511900000007','w7','text','oi bia', '1 hour') ? 'acomp', array_to_string(eb.acomp_produtos('rita@exemplo.com'),',')
union all select 9, 'Pix gerado, não pago', eb.acomp_robo('5511900000008'), pg_temp.entrada('5511900000008','w8','text','oi bia', '1 hour') ? 'acomp', array_to_string(eb.acomp_produtos('paula@exemplo.com'),',');

\pset format unaligned
\pset fieldsep ' | '
select quem, robo, recebe_bot, app from t_bl order by n;
select 'produto gravado nos pedidos:' x, string_agg(order_id || '=' || produto, ', ' order by order_id) from eb.orders where order_id like 'ped-%';
\pset format aligned

-- esperado: robô e `acomp` só para upsell e downsell novos, pagos e sem reembolso; o app recebe acomp (upsell) / acompanhamento (downsell)
select pg_temp.ok(not robo and not recebe_bot and app = '', quem || ': robô fora') from t_bl where n in (1, 2, 3, 4, 5, 8, 9);
select pg_temp.ok(robo and recebe_bot and app = 'acomp', quem || ': robô atende, app acomp') from t_bl where n = 6;
select pg_temp.ok(robo and recebe_bot and app = 'acompanhamento', quem || ': robô atende, app acompanhamento') from t_bl where n = 7;
select pg_temp.ok((select count(*) from t_bl) = 9, 'as 9 linhas');
select pg_temp.ok((select string_agg(order_id || '=' || produto, ',' order by order_id) from eb.orders where order_id like 'ped-%')
                  = 'ped-dn=front,ped-dn2=acompanhamento,ped-dold=lista,ped-front=front,ped-old=front,ped-old2=acelerador,ped-pix=acomp,ped-ref=acomp,ped-sob=front,ped-sob2=acelerador,ped-up=front,ped-up2=acomp',
                  'slug gravado em cada pedido');
do $$ begin raise notice 'BLOQUEIO DO ROBÔ: TODAS AS ASSERÇÕES OK'; end $$;
rollback;
