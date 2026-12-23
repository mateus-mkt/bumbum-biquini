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

-- 0) produto novo: slugs pela oferta; o nome "Acelerador Bumbum Cheio" nunca cai no Sob Medida ('acelerador')
select pg_temp.ok(eb.produto_slug('{"id": "8a20c2b8-1fbb-4fab-af35-942ae815e624"}') = 'acomp'
                  and eb.produto_slug('{"id": "id-novo-sem-cadastro", "name": "Acelerador Bumbum Cheio"}') = 'acomp'
                  and eb.produto_slug('{"name": "Acompanhamento com a Bia"}') = 'acomp'
                  and eb.produto_slug('{"name": "Bumbum Sob Medida"}') = 'acelerador'
                  and (select nome from eb.produtos where produto_cakto = '8a20c2b8-1fbb-4fab-af35-942ae815e624') = 'Acelerador Bumbum Cheio'
                  and (select nome from eb.produtos where slug = 'acelerador') = 'Bumbum Sob Medida'
                  and (select nome from eb.produtos where slug = 'lista') = 'Mercado do Bumbum', '0) produto_slug do produto novo; nada renomeado');

-- 1) desligado (acomp_desde vazio): compra das ofertas novas (teste do dono) dá o produto, mas não cria acompanhamento nem liga o robô
select pg_temp.pedido('ac-ana-f', 'Ana Antes', 'ana@exemplo.com', '5511987652008', 'front', '-1 day');
select pg_temp.pedido('ac-ana-u', 'Ana Antes', 'ana@exemplo.com', '5511987652008', 'up', '-1 day');
select pg_temp.pedido('ac-ivo-d', 'Ivone Antes', 'ivone@exemplo.com', '5511987652010', 'down', '-1 day');
select pg_temp.ok((select produto from eb.orders where order_id = 'ac-ana-u') = 'acomp' and (select produto from eb.orders where order_id = 'ac-ivo-d') = 'acompanhamento',
                  '1) eb.orders.produto: qtkoksn → acomp, tfjsxbn → acompanhamento');
select pg_temp.ok((select count(*) from eb.acompanhamento) = 0 and eb.acomp_produtos('ana@exemplo.com') = '{acomp}'
                  and eb.acomp_produtos('ivone@exemplo.com') = '{acompanhamento}', '1) desligado: nenhum acompanhamento, mas o conteúdo pago vale');
select pg_temp.ok(eb.wa_perfil('5511987652008')->'acompanhamento' = 'null'::jsonb, '1) desligado: wa_perfil sem acompanhamento');
select pg_temp.ok(eb.acomp_desde() is null and not eb.acomp_robo('5511987652008'), '1) desligado: robô não age');

-- 2) lançamento: acomp_lancar liga a venda e grava o corte. Corte simulado em b0.
-- ofertas antigas (4dks4u3 no Sob Medida, x7tv2b3 no Mercado do Bumbum) antes do lançamento: nunca viram acompanhamento
select pg_temp.pedido('ac-vel-u', 'Vera Velha', 'vera@exemplo.com', '5511987652017', 'up_old', '-3 hours');
select pg_temp.pedido('ac-vel-d', 'Vera Velha', 'vera@exemplo.com', '5511987652017', 'down_old', '-2 hours');
select eb.acomp_lancar();
update eb.config set valor = pg_temp.iso('0 min') where chave = 'acomp_desde';
select pg_temp.ok((select nome from eb.produtos where slug = 'acelerador') = 'Bumbum Sob Medida'
                  and (select nome from eb.produtos where slug = 'lista') = 'Mercado do Bumbum'
                  and eb.cfg('acomp_oferta_up') = 'qtkoksn' and eb.cfg('acomp_oferta_down') = 'tfjsxbn', '2) nada renomeado; ofertas novas configuradas');
select pg_temp.ok(eb.acomp_vendendo() and eb.cfg('chatwoot_hook_token') = '' and exists (select 1 from eb.config where chave = 'chatwoot_hook_token'),
                  '2) lançamento liga a venda (acomp_vendendo) e a chave chatwoot_hook_token existe');
select pg_temp.ok((select count(*) from eb.acompanhamento) = 0, '2) compras das 2 ofertas ANTES do lançamento não criam acompanhamento');
-- pedido antigo reprocessado depois do lançamento (webhook de reembolso, conciliação) também não cria
select pg_temp.pedido('ac-ana-u', 'Ana Antes', 'ana@exemplo.com', '5511987652008', 'up', '-1 day', 'refunded');
select pg_temp.pedido('ac-ana-u2', 'Ana Antes', 'ana@exemplo.com', '5511987652008', 'up', '-2 days');
select pg_temp.ok((pg_temp.ac('ana@exemplo.com')).id is null, '2) pedido antigo reprocessado: continua sem acompanhamento');
select pg_temp.pedido('ac-old-s', 'Olga Sob', 'olga@exemplo.com', '5511987652009', 'sob', '5 min');
select pg_temp.pedido('ac-old-l', 'Olga Sob', 'olga@exemplo.com', '5511987652009', 'lista', '6 min');
select pg_temp.ok((pg_temp.ac('olga@exemplo.com')).id is null and not eb.tem_acompanhamento('olga@exemplo.com'),
                  '2) Sob Medida (46iuyhf) e lista por outra oferta, depois do lançamento: não viram acompanhamento');
select pg_temp.ok((eb.wa_perfil('5511987652009')->'produtos') = '["acelerador", "lista"]'::jsonb, '2) e continuam com os produtos de sempre');
-- ofertas antigas DEPOIS do lançamento (a oferta continua à venda no Sob Medida / Mercado do Bumbum): nunca viram acompanhamento
select pg_temp.pedido('ac-vel-u2', 'Vera Velha', 'vera@exemplo.com', '5511987652017', 'up_old', '7 min');
select pg_temp.pedido('ac-vel-d2', 'Vera Velha', 'vera@exemplo.com', '5511987652017', 'down_old', '8 min');
select pg_temp.ok((pg_temp.ac('vera@exemplo.com')).id is null and eb.acomp_produtos('vera@exemplo.com') = '{}' and not eb.tem_acompanhamento('vera@exemplo.com')
                  and (eb.wa_perfil('5511987652017')->'produtos') = '["acelerador", "lista"]'::jsonb
                  and not eb.acomp_robo('5511987652017'), '2) 4dks4u3 / x7tv2b3 antes e depois do lançamento: sem acompanhamento');

-- 3) upsell pago depois do lançamento → acompanhamento aguardando, horário da ficha
select pg_temp.pedido('ac-bru-f', 'Bruna Lima', 'bruna@exemplo.com', '5511987652001', 'front', '10 min');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'bruna@exemplo.com', 'nome', 'Bruna', 'pedido', 'ac-bru-f',
       'objetivo', 'firme', 'horario', 'noite'));
select pg_temp.pedido('ac-bru-u', 'Bruna Lima', 'bruna@exemplo.com', '5511987652001', 'up', '30 min');
select pg_temp.ok((pg_temp.ac('bruna@exemplo.com')).status = 'aguardando' and (pg_temp.ac('bruna@exemplo.com')).horario = 'noite'
                  and (pg_temp.ac('bruna@exemplo.com')).oferta = 'qtkoksn' and (pg_temp.ac('bruna@exemplo.com')).telefone = '5511987652001',
                  '3) upsell pago: aguardando, horário noite');
select pg_temp.ok(eb.tem_acompanhamento('BRUNA@exemplo.com') and eb.acomp_produtos('bruna@exemplo.com') = '{acomp}'
                  and eb.wa_tem((pg_temp.ac('bruna@exemplo.com')).contact_id, 'bruna@exemplo.com', '{acompanhamento}'), '3) acomp_produtos = {acomp}, tem e wa_tem');
-- ja_tem da régua de compra: quem tem o upsell ('acomp') já tem o Sob Medida (b2/b3/b4: {acelerador,combo}), a barriga (b5) e o kit (b6)
select pg_temp.ok(eb.wa_tem((pg_temp.ac('bruna@exemplo.com')).contact_id, 'bruna@exemplo.com', '{acelerador,combo}')
                  and eb.wa_tem((pg_temp.ac('bruna@exemplo.com')).contact_id, 'bruna@exemplo.com', '{barriga,combo}')
                  and eb.wa_tem((pg_temp.ac('bruna@exemplo.com')).contact_id, 'bruna@exemplo.com', '{acelerador,barriga,combo}')
                  and (select produto from eb.orders where order_id = 'ac-bru-u') = 'acomp', '3) upsell conta como ja_tem do Sob Medida e da barriga');
-- número sem o 9 (12 dígitos, como o wa_id da Meta às vezes chega)
select pg_temp.ok(eb.wa_perfil('551187652001')->'produtos' = '["acomp", "acompanhamento", "front"]'::jsonb
                  and (eb.wa_perfil('551187652001')->>'comprador')::boolean
                  and eb.wa_perfil('551187652001')->'acompanhamento'->>'status' = 'aguardando'
                  and (eb.wa_perfil('551187652001')->'acompanhamento'->>'robo')::boolean, '3) wa_perfil pelas 2 variantes do número');
select pg_temp.ok(eb.acomp_hora('noite') = '21:00' and eb.acomp_hora('acordar') = '06:30' and eb.acomp_hora('almoco') = '12:00'
                  and eb.acomp_hora('livre') = '09:00' and eb.acomp_hora(null) = '09:00' and eb.acomp_hora('xyz') = '09:00', '3) horários do lembrete');

-- 4) downsell (tfjsxbn, mesmo produto do upsell) → só 'acompanhamento', nunca 'acomp'
select pg_temp.pedido('ac-car-f', 'Carla Souza', 'carla@exemplo.com', '5511987652002', 'front', '35 min');
select pg_temp.pedido('ac-car-d', 'Carla Souza', 'carla@exemplo.com', '5511987652002', 'down', '40 min');
select pg_temp.ok(eb.wa_perfil('5511987652002')->'produtos' = '["acompanhamento", "front"]'::jsonb and (pg_temp.ac('carla@exemplo.com')).oferta = 'tfjsxbn'
                  and eb.acomp_produtos('carla@exemplo.com') = '{acompanhamento}', '4) downsell: produtos [acompanhamento, front]');
select pg_temp.ok((select produto from eb.orders where order_id = 'ac-car-d') = 'acompanhamento'
                  and not eb.wa_tem((pg_temp.ac('carla@exemplo.com')).contact_id, 'carla@exemplo.com', '{acelerador,combo}')
                  and not eb.wa_tem((pg_temp.ac('carla@exemplo.com')).contact_id, 'carla@exemplo.com', '{acomp}'), '4) downsell não tem o Sob Medida nem o acomp');
-- reclassificação da 001 ("produto pelo id", reaplicada a cada deploy) não volta o downsell para 'acomp'
update eb.orders o set produto = p.slug from eb.produtos p where p.produto_cakto = o.produto_cakto and o.order_id = 'ac-car-d';
select pg_temp.ok((select produto from eb.orders where order_id = 'ac-car-d') = 'acompanhamento', '4) reclassificação mantém acompanhamento');
select pg_temp.ok(eb.wa_perfil('5511999990000')->>'comprador' = 'false' and eb.wa_perfil('5511999990000')->'acompanhamento' = 'null'::jsonb
                  and eb.wa_perfil(null)->>'comprador' = 'false', '4) número desconhecido');

-- 5) entrada: aluna do acompanhamento → `acomp`, sem resposta automática, vai à caixa; compradora comum continua igual
select pg_temp.pedido('ac-dor-f', 'Dora Front', 'dora@exemplo.com', '5511987652003', 'front', '45 min');
create temp table t_in as select pg_temp.entrada('5511987652001', 'wamid.b1', 'text', 'Oi Bia, quero começar meu acompanhamento', '2 hours') j;
select pg_temp.ok((select j->'acomp' = jsonb_build_object('telefone', '5511987652001', 'tipo', 'text', 'texto', 'Oi Bia, quero começar meu acompanhamento',
                     'payload', null, 'wamid', 'wamid.b1', 'ramo', null) and (j->>'repassar')::boolean and j->'acoes' = '[]'::jsonb from t_in), '5) wa_entrada devolve acomp e repassa');
select pg_temp.ok(not (pg_temp.entrada('5511987652003', 'wamid.d1', 'text', 'oi', '2 hours') ? 'acomp'), '5) compradora sem acompanhamento: sem acomp');

-- 6) 1ª mensagem: começa o dia 0 (3 mensagens, marcadores preenchidos)
create temp table t_d0 as select pg_temp.dec('5511987652001', 'text', 'Oi Bia, quero começar meu acompanhamento', 'outro', 'wamid.b1', '2 hours') j;
select pg_temp.ok((select (j->>'responder')::boolean and j->>'novo_status' = 'ativo' and j->>'chave' = 'd0' and jsonb_array_length(j->'mensagens') = 3
                     and j->>'nome' = 'Bruna' and (j->>'dia')::int = 0 and (j->>'contact_id')::bigint = (pg_temp.ac('bruna@exemplo.com')).contact_id from t_d0), '6) dia 0: 3 mensagens');
select pg_temp.ok((select j->'mensagens'->>0 = 'Oii, Bruna! 💚 Que bom te ver aqui. A partir de agora a gente vai junto, todo dia, até você pegar o jeito.'
                     and j->'mensagens'->>1 = 'Já li a sua ficha: você quer um bumbum firme, sem flacidez e o seu melhor horário é à noite, às 21h. Vou te chamar nesse horário, combinado?'
                   from t_d0), '6) nome, objetivo e horário da ficha');
select pg_temp.ok((pg_temp.ac('bruna@exemplo.com')).status = 'ativo' and (pg_temp.ac('bruna@exemplo.com')).inicio = pg_temp.at('2 hours'), '6) ativo, início = 1ª mensagem');
select pg_temp.ok((pg_temp.env('bruna@exemplo.com', 'r_d0')).status = 'dry_run' and (pg_temp.env('bruna@exemplo.com', 'r_d0')).regua = 'acompanhamento'
                  and (select (j->>'envio_id')::bigint from t_d0) = (pg_temp.env('bruna@exemplo.com', 'r_d0')).id, '6) resposta registrada em wa_envios');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'Oi Bia', 'outro', 'wamid.b1', '2 hours')->>'motivo' = 'repetido', '6) mesmo wamid 2x: não responde 2x');
select pg_temp.ok((select count(*) from eb.acomp_log l where l.acompanhamento_id = (pg_temp.ac('bruna@exemplo.com')).id) = 4, '6) log: 1 entrada + 3 saídas');

-- 7) foto do dia 0
select pg_temp.ok(pg_temp.dec('5511987652001', 'image', null, null, 'wamid.b2', '2 hours 5 min')->'mensagens'
                  = '["Recebi ✅ Amanhã é o seu dia 1. E hoje à noite não esquece do seu Lanche da Cama 🌙"]'::jsonb, '7) foto do dia 0');
-- 7b) a 1ª coisa é a foto (Carla, downsell SEM ficha): boas-vindas + "preenche a ficha no app, te chamo às 8h" + "recebi" sem o Lanche da Cama
select pg_temp.ok((select j->'mensagens'->>0 like 'Oii, Carla!%'
                     and j->'mensagens'->>1 = 'Antes de tudo, preenche rapidinho a sua ficha no app (leva 1 minutinho): https://escoladobumbum.com.br/app/ Assim eu já sei o seu objetivo e o melhor horário pra te chamar. Até lá, te chamo todo dia às 8h, combinado?'
                     and j->'mensagens'->>2 = 'Recebi ✅ Amanhã é o seu dia 1. Te chamo no seu horário 💚' and jsonb_array_length(j->'mensagens') = 3
                     and j->>'chave' = 'd0_sem_ficha'
                   from (select pg_temp.dec('5511987652002', 'image', null, null, 'wamid.c1', '3 hours') j) x), '7b) começou pela foto (downsell sem ficha)');
select pg_temp.ok(eb.acomp_horario((pg_temp.ac('carla@exemplo.com')).contact_id, 'carla@exemplo.com', (pg_temp.ac('carla@exemplo.com')).horario) = 'sem_ficha'
                  and eb.acomp_hora('sem_ficha') = '08:00', '7b) sem ficha: lembrete às 8h');

-- 8) lembretes: passos desligados não saem
select pg_temp.tick('1 day 11 hours 1 min');
select pg_temp.ok((pg_temp.env('bruna@exemplo.com', 'a1_lembrete')).id is null and (pg_temp.env('carla@exemplo.com', 'a1_lembrete')).id is null,
                  '8) passos desligados: nenhum lembrete');
update eb.wa_passos set ativo = true, whatsapp = true where regua = 'acompanhamento';
select pg_temp.tick('1 day 10 hours 59 min');   -- 20:59: ainda não é a hora dela (21:00)
select pg_temp.ok((pg_temp.env('bruna@exemplo.com', 'a1_lembrete')).id is null, '8) antes das 21h: nada');
select pg_temp.tick('1 day 11 hours 1 min');   -- 21:01
select pg_temp.ok((pg_temp.env('bruna@exemplo.com', 'a1_lembrete')).tipo = 'template' and (pg_temp.env('bruna@exemplo.com', 'a1_lembrete')).template = 'eb_acomp_lembrete'
                  and (pg_temp.env('bruna@exemplo.com', 'a1_lembrete')).payload->'vals' = '["Bruna", "1"]'::jsonb, '8) dia 1 às 21h: template (janela fechada)');
select pg_temp.ok((select count(*) from t_tick, jsonb_array_elements(j->'envios') e where e->>'regua' = 'acompanhamento' and e->>'passo' = 'a1_lembrete') = 1,
                  '8) o lembrete sai no lote do eb.regua_tick');
select pg_temp.ok((pg_temp.env('bruna@exemplo.com', 'a1_lembrete')).payload->'mensagens'->0->'template'->'components' @>
                  jsonb_build_array(jsonb_build_object('sub_type', 'quick_reply', 'index', '2', 'parameters',
                    jsonb_build_array(jsonb_build_object('type', 'payload', 'payload', 'acomp_parar:' || (pg_temp.env('bruna@exemplo.com', 'a1_lembrete')).id)))),
                  '8) botão "Parar lembretes" com payload acomp_parar');
select pg_temp.ok((pg_temp.ac('bruna@exemplo.com')).dia = 1, '8) dia 1');
select pg_temp.ok(exists (select 1 from eb.events e where e.name = 'acomp_lembrete' and e.props->>'dia' = '1' and e.props->>'canal' = 'template'
                            and (e.props->>'contact_id')::bigint = (pg_temp.ac('bruna@exemplo.com')).contact_id), '8) evento acomp_lembrete {dia 1, canal template}');
-- Carla (sem ficha → 08:00): às 21h o lembrete do dia 1 já passou da tolerância (3 h) → pulado, nada fora de hora
select pg_temp.ok((pg_temp.env('carla@exemplo.com', 'a1_lembrete')).motivo = 'atrasado', '8) Carla (08:00) às 21h: atrasado');
select pg_temp.tick('1 day 11 hours 7 min');
select pg_temp.ok((select count(*) from eb.wa_envios w join eb.contacts c using (contact_id) where c.email = 'bruna@exemplo.com' and w.passo = 'a1_lembrete') = 1,
                  '8) não duplica');

-- 9) botões e ramos
select pg_temp.ok(pg_temp.dec('5511987652001', 'button', 'acomp_fiz:1', null, 'wamid.b3', '1 day 11 hours 10 min')->'mensagens' = '["Boa! Me manda a foto de hoje 📸"]'::jsonb, '9) Fiz');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'já fiz', 'fez', 'wamid.b3b', '1 day 11 hours 10 min')->>'chave' = 'fiz', '9) "fez" sem foto: pede a foto');
select pg_temp.ok(pg_temp.dec('5511987652001', 'image', null, null, 'wamid.b4', '1 day 11 hours 12 min')->'mensagens'
                  = '["Recebi! 🔥 Me conta: onde você sentiu mais hoje, e o que está achando até agora?"]'::jsonb, '9) foto do dia 1');
select pg_temp.ok(jsonb_array_length(pg_temp.dec('5511987652001', 'text', 'senti mais na coxa', 'coxa', 'wamid.b5', '1 day 11 hours 13 min')->'mensagens') = 2, '9) coxa: 2 mensagens');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'tô desanimada', 'desanimada', 'wamid.b5b', '1 day 11 hours 13 min')->'mensagens'->>0 like '%Você já fez 1 dia, mais do que a maioria%', '9) {n} = dia (singular no dia 1)');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'hoje não dá', 'nao_fez', 'wamid.b5c', '1 day 11 hours 13 min')->>'chave' = 'nao_vai_conseguir', '9) nao_fez → nao_vai_conseguir');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'vc é robô?', 'identidade', 'wamid.b6', '1 day 11 hours 14 min')->'mensagens'
                  = '["Aqui é a equipe da Bia 💚 A gente te acompanha pelo método, todo dia."]'::jsonb, '9) identidade');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'asdf', 'outro', 'wamid.b7', '1 day 11 hours 15 min')->>'chave' = 'nao_entendeu_foto', '9) 1º não entendi (com a foto de hoje: pergunta onde sentiu)');
create temp table t_h as select pg_temp.dec('5511987652001', 'text', 'qwer', null, 'wamid.b8', '1 day 11 hours 16 min') j;
select pg_temp.ok((select (j->>'handoff')::boolean and j->>'novo_status' = 'humano' and j->'mensagens' = '["Vou ver isso com a equipe agora e já te retorno, tá? 💚"]'::jsonb from t_h)
                  and (pg_temp.ac('bruna@exemplo.com')).status = 'humano', '9) 2º não entendi: equipe');
select pg_temp.ok(not (pg_temp.dec('5511987652001', 'text', 'oi?', 'outro', 'wamid.b9', '1 day 11 hours 17 min')->>'responder')::boolean
                  and not eb.acomp_robo('5511987652001'), '9) com a equipe: robô mudo');
select pg_temp.ok(not (pg_temp.entrada('5511987652001', 'wamid.b9x', 'text', 'alô', '1 day 11 hours 17 min') ? 'acomp'), '9) com a equipe: wa_entrada sem acomp');
insert into eb.wa_humano (telefone, ate) values ('5511987652001', now() + interval '7 days');
create temp table t_dev as select eb.acomp_devolver('551187652001') j;   -- (funções stable não enxergam a mudança feita no mesmo comando)
select pg_temp.ok((select j->>'novo_status' = 'ativo' from t_dev) and (pg_temp.ac('bruna@exemplo.com')).falhas_entendimento = 0
                  and not exists (select 1 from eb.wa_humano where telefone = '5511987652001') and eb.acomp_robo('5511987652001'), '9) resolvida no Chatwoot: volta ao robô');
select pg_temp.ok((select (j->>'handoff')::boolean and j->'mensagens'->>0 like 'Entendi. Vou ver isso com a equipe%' from
                     (select pg_temp.dec('5511987652001', 'text', 'meu joelho dói muito', 'dor', 'wamid.b10', '1 day 11 hours 20 min') j) x), '9) dor → equipe');
select eb.acomp_devolver('5511987652001');
-- "Preciso de ajuda": o robô pergunta o que houve; se não entender a resposta (24 h) → equipe na hora
select pg_temp.ok((select j->>'chave' = 'ajuda' and j->>'novo_status' = 'ativo' and j->'mensagens' = '["Claro! Me conta o que aconteceu que eu te ajudo 💚"]'::jsonb
                   from (select pg_temp.dec('5511987652001', 'button', 'Preciso de ajuda', null, 'wamid.b11', '1 day 11 hours 21 min') j) x), '9) Preciso de ajuda → pergunta o que houve');
select pg_temp.ok((select (j->>'handoff')::boolean and j->>'chave' = 'humano_equipe'
                   from (select pg_temp.dec('5511987652001', 'text', 'é que deu um negócio aqui', 'outro', 'wamid.b11a', '1 day 11 hours 22 min') j) x),
                  '9) ajuda + não entendi → equipe na hora');
select eb.acomp_devolver('5511987652001');
-- dúvida genérica: responde com o app; a 2ª no mesmo dia → equipe
select pg_temp.ok((select j->>'chave' = 'pergunta' and j->'mensagens'->>0 like '%https://escoladobumbum.com.br/app/%'
                   from (select pg_temp.dec('5511987652001', 'text', 'tenho uma dúvida', 'pergunta', 'wamid.b11b', '1 day 11 hours 21 min 30 sec') j) x), '9) dúvida → resposta com o app');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'e a outra dúvida', 'pergunta', 'wamid.b11c', '1 day 11 hours 21 min 40 sec')->>'novo_status' = 'humano', '9) 2ª dúvida no dia → equipe');
select eb.acomp_devolver('5511987652001');
-- atendente chamou à mão (wa_humano, 7 dias): para a aluna vale 12 h desde a última mensagem do atendente
insert into eb.wa_humano (telefone, ate) values ('5511987652001', pg_temp.at('1 day 11 hours') + interval '7 days');   -- atendente às 21:00
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'oi', 'gostando', 'wamid.b12', '1 day 11 hours 22 min')->>'motivo' = 'humano_manual', '9) wa_humano: mudo');
select pg_temp.ok(eb.acomp_humano_ativo('5511987652001', pg_temp.at('1 day 22 hours 59 min'))
                  and not eb.acomp_humano_ativo('5511987652001', pg_temp.at('1 day 23 hours 1 min')), '9) wa_humano de aluna: 12 h');
delete from eb.wa_humano where telefone = '5511987652001';

-- 10) dia 2 com a conversa aberta: o texto do roteiro como sessão
select pg_temp.entrada('5511987652001', 'wamid.b13', 'text', 'bom dia', '2 days 10 hours');
select pg_temp.tick('2 days 11 hours 1 min');
select pg_temp.ok((pg_temp.env('bruna@exemplo.com', 'a2_lembrete')).tipo = 'sessao'
                  and (pg_temp.env('bruna@exemplo.com', 'a2_lembrete')).payload->'mensagens'->0->'text'->>'body'
                      = 'Boa noite, Bruna! 🌙 Dia 2. Já fez o seu ritual? Quando terminar, me manda a foto de hoje 📸', '10) dia 2: check-in por sessão (horário noite: Boa noite)');
-- dia 3: o n8n só volta às 00:30 do dia 4 → o lembrete do dia 3 não sai mais (só o dia corrente conta)
select pg_temp.tick('3 days 14 hours 30 min');
select pg_temp.ok((pg_temp.env('bruna@exemplo.com', 'a3_lembrete')).id is null, '10) o lembrete do dia 3 não sai no dia 4');
-- dia 4 especial
select pg_temp.entrada('5511987652001', 'wamid.b14', 'text', 'oi', '4 days 10 hours');
select pg_temp.tick('4 days 11 hours 1 min');
select pg_temp.ok((pg_temp.env('bruna@exemplo.com', 'a4_lembrete')).payload->'mensagens'->0->'text'->>'body' like 'Dia 4, Bruna. Vou te contar um segredo%', '10) dia 4 especial');

-- 11) Parar lembretes: resposta e nenhum lembrete depois (o robô continua respondendo)
create temp table t_parar as select pg_temp.dec('5511987652001', 'button', 'acomp_parar:99', null, 'wamid.b15', '4 days 11 hours 5 min') j;
select pg_temp.ok((select j->'mensagens' = '["Combinado, paro os lembretes. Quando quiser falar comigo, é só mandar mensagem aqui 💚"]'::jsonb from t_parar)
                  and not (pg_temp.ac('bruna@exemplo.com')).lembretes, '11) Parar lembretes');
select pg_temp.tick('5 days 11 hours 1 min');
select pg_temp.ok((pg_temp.env('bruna@exemplo.com', 'a5_lembrete')).id is null, '11) sem lembrete do dia 5');
select pg_temp.ok((pg_temp.dec('5511987652001', 'text', 'tô amando', 'gostando', 'wamid.b16', '5 days 12 hours')->>'responder')::boolean, '11) robô segue respondendo');

-- 12) dia 7 = fim da 1ª SEMANA (não encerra mais): fechamento só DEPOIS do lembrete a7 (o dia 8 antes das 12h e antes do a8 ainda conta como 7);
--     segue ativo; a mensagem seguinte recebe o dia7_depoimento 1x; depois, o fluxo normal (gostando_d7 / desanimada_d7)
update eb.acompanhamento set lembretes = true where id = (pg_temp.ac('bruna@exemplo.com')).id;
select pg_temp.ok(pg_temp.dec('5511987652001', 'image', null, null, 'wamid.b17a', '7 days')->>'chave' = 'foto', '12) dia 7 antes do lembrete: foto normal, sem fechamento');
select pg_temp.entrada('5511987652001', 'wamid.b17', 'text', 'oi', '7 days 10 hours');
select pg_temp.tick('7 days 11 hours 1 min');
select pg_temp.ok((pg_temp.env('bruna@exemplo.com', 'a7_lembrete')).payload->'mensagens'->0->'text'->>'body'
                  = 'Dia 7! 🎉 Manda a foto de hoje do mesmo ângulo da do dia 0 e compara as duas: você nota alguma diferença?', '12) dia 7 especial (texto igual)');
select pg_temp.tick('7 days 23 hours');   -- dia 8, 09:00: ativo (agora vai até o dia 21)
select pg_temp.ok((pg_temp.ac('bruna@exemplo.com')).status = 'ativo', '12) dia 8 de manhã: ativo');
create temp table t_f7 as select pg_temp.dec('5511987652001', 'image', null, null, 'wamid.b18', '7 days 23 hours 10 min') j;
select pg_temp.ok((select j->>'chave' = 'dia7_fechamento' and j->>'novo_status' = 'ativo' and (j->>'dia')::int = 7
                     and j->'mensagens' = '["Você chegou até aqui, e isso já muda tudo. Me conta em uma frase como foi essa semana? (Se você deixar, vira depoimento.)"]'::jsonb from t_f7)
                  and (pg_temp.ac('bruna@exemplo.com')).status = 'ativo' and eb.acomp_robo('5511987652001'),
                  '12) dia7_fechamento na manhã do dia 8 (antes do a8): NÃO conclui, segue ativo');
select pg_temp.ok(exists (select 1 from eb.events e where e.name = 'acomp_dia7' and (e.props->>'contact_id')::bigint = (pg_temp.ac('bruna@exemplo.com')).contact_id),
                  '12) evento acomp_dia7 no fechamento da semana');
create temp table t_d7d as select pg_temp.dec('5511987652001', 'text', 'foi incrível, amei a semana', 'gostando', 'wamid.b19', '7 days 23 hours 15 min') j;
select pg_temp.ok((select j->>'chave' = 'dia7_depoimento' and j->>'novo_status' = 'ativo'
                     and j->'mensagens' = '["Obrigada por dividir isso comigo, Bruna 🥹💚 1ª semana fechada! Agora começa a parte em que o bumbum começa a aparecer. Amanhã eu te chamo no seu horário."]'::jsonb
                   from t_d7d), '12) mensagem depois do fechamento: dia7_depoimento');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'tô amando', 'gostando', 'wamid.b19b', '7 days 23 hours 20 min')->'mensagens'
                  = '["Ahh que bom!! 🥰 1ª semana fechada. Bora pra semana 2, que agora é que fica bom."]'::jsonb, '12) depois do depoimento (1x): gostando_d7');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'mas não vi mudança', 'desanimada', 'wamid.b19e', '7 days 23 hours 22 min')->'mensagens'
                  = '["Ei, é normal sentir isso agora. O espelho é o último a mudar: primeiro o bumbum acorda, depois enche. Você fez 7 dias, mais do que a maioria. Bora pra semana 2 💚"]'::jsonb,
                  '12) desanimada_d7');
select pg_temp.ok((select count(*) from eb.acomp_log l where l.acompanhamento_id = (pg_temp.ac('bruna@exemplo.com')).id and l.ramo = 'dia7_depoimento') = 1, '12) dia7_depoimento só 1x');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'posso fazer à noite?', 'horario', 'wamid.b19c', '7 days 23 hours 25 min')->>'chave' = 'horario', '12) dúvida com resposta fixa: responde');
select pg_temp.ok((select (j->>'handoff')::boolean and j->>'novo_status' = 'humano'
                   from (select pg_temp.dec('5511987652001', 'text', 'tô com dor nas costas', 'dor', 'wamid.b19d', '7 days 23 hours 30 min') j) x), '12) dor: equipe');
create temp table t_dev12 as select eb.acomp_devolver('5511987652001') j;
select pg_temp.ok((select j->>'novo_status' = 'ativo' from t_dev12), '12) volta da equipe: ativo (o fechamento do dia 7 não encerra)');
select pg_temp.ok((select j->>'chave' = 'gostando' and (j->>'dia')::int = 8
                   from (select pg_temp.dec('5511987652001', 'text', 'amando', 'gostando', 'wamid.b19f', '8 days 3 hours') j) x), '12) dia 8 à tarde: dia 8, resposta normal');

-- 13) boas-vindas: pagou e não escreveu → template eb_acomp_boas_vindas em 30 min
select pg_temp.pedido('ac-eli-f', 'Elisa Rocha', 'elisa@exemplo.com', '5511987652004', 'front', '1 day 9 hours 50 min');
select pg_temp.pedido('ac-eli-u', 'Elisa Rocha', 'elisa@exemplo.com', '5511987652004', 'up', '1 day 10 hours');
select pg_temp.tick('1 day 10 hours 29 min');
select pg_temp.ok((pg_temp.env('elisa@exemplo.com', 'a0_boas_vindas')).id is null, '13) antes de 30 min: nada');
select pg_temp.tick('1 day 10 hours 31 min');
select pg_temp.ok((pg_temp.env('elisa@exemplo.com', 'a0_boas_vindas')).template = 'eb_acomp_boas_vindas' and (pg_temp.env('elisa@exemplo.com', 'a0_boas_vindas')).tipo = 'template'
                  and (pg_temp.env('elisa@exemplo.com', 'a0_boas_vindas')).payload->'vals' = '["Elisa"]'::jsonb, '13) boas-vindas em 30 min');
-- "Não quero receber" (optout de marketing) não barra o acompanhamento
insert into eb.wa_supressao (chave, canal, motivo) values ('5511987652004', 'whatsapp', 'optout');
select pg_temp.ok(eb.acomp_robo('5511987652004'), '13) optout de marketing: robô continua');

-- 14) reembolso → pausado (robô e lembretes param)
select pg_temp.pedido('ac-car-d', 'Carla Souza', 'carla@exemplo.com', '5511987652002', 'down', '40 min', 'refunded');
select pg_temp.ok((pg_temp.ac('carla@exemplo.com')).status = 'pausado' and not eb.tem_acompanhamento('carla@exemplo.com')
                  and not (eb.wa_perfil('5511987652002')->'produtos' ? 'acompanhamento'), '14) reembolso: pausado e sem o slug');
select pg_temp.ok(pg_temp.dec('5511987652002', 'text', 'oi', 'gostando', 'wamid.c2', '1 day 12 hours')->>'motivo' = 'pausado', '14) robô mudo');

-- 15) pedido sem contato (sem e-mail e sem telefone): o gatilho não quebra a gravação
select pg_temp.ok((pg_temp.pedido('ac-sem-c', null, null, null, 'up', '1 hour')->>'ok')::boolean
                  and not exists (select 1 from eb.alerts where tipo = 'gatilho_falhou'), '15) pedido sem contato: grava normal');

-- 16) downsell da ficha depois do lançamento: oferta nova (eb_acomp_oferta), só e-mail até o APPROVED, link para /anamnese/ (etapa=downsell)
select pg_temp.pedido('ac-fab-f', 'Fabiana Melo', 'fabi@exemplo.com', '5511987652005', 'front', '3 hours');
insert into eb.contact_visitors (contact_id, visitor_id) select contact_id, 'vis-fabi-0001' from eb.contacts where email = 'fabi@exemplo.com' on conflict do nothing;
select eb.ingest_events(jsonb_build_object('events', jsonb_build_array(
  jsonb_build_object('event_id', 'ac-up-f', 'name', 'upsell_offer_view', 'ts', extract(epoch from pg_temp.at('3 hours 10 min')) * 1000,
    'visitor_id', 'vis-fabi-0001', 'page', 'anamnese', 'attribution', '{}'::jsonb, 'props', jsonb_build_object('product', 'acomp', 'page', 'anamnese', 'value', 97))
)), '200.1.1.9', 'Mozilla/5.0 (iPhone)');
select pg_temp.tick('4 hours 41 min'); select pg_temp.tick('4 hours 47 min'); select pg_temp.tick('4 hours 53 min');
select pg_temp.ok((pg_temp.env('fabi@exemplo.com', 'd1_downsell')).template = 'eb_acomp_oferta' and (pg_temp.env('fabi@exemplo.com', 'd1_downsell')).tipo = 'email'
                  and (pg_temp.env('fabi@exemplo.com', 'd1_downsell')).oferta = 'downsell_acompanhamento', '16) downsell da ficha: eb_acomp_oferta, só e-mail');
select pg_temp.ok((pg_temp.env('fabi@exemplo.com', 'd1_downsell')).payload->'vals' = '["Fabiana", "47", "97"]'::jsonb, '16) variáveis: nome, 47, 97');
select pg_temp.ok((select l.destino from eb.wa_links l where l.id = (pg_temp.env('fabi@exemplo.com', 'd1_downsell')).email_link_id)
                  like 'https://escoladobumbum.com.br/anamnese/?e=fabi%40exemplo.com&etapa=downsell&%sck=vis-fabi-0001', '16) link: /anamnese/ na tela do downsell');
select pg_temp.ok((select e->'email'->>'titulo' = 'Segurei a sua vaga até meia-noite, Fabiana.' and e->'email'->>'assunto' = 'Segurei a sua vaga até meia-noite'
                     and e->'email'->'paragrafos'->>2 = 'Consegui segurar a sua vaga por R$ 47 até meia-noite de hoje. Depois volta pra R$ 97.'
                     and e->'email'->'cta'->>'texto' = 'Quero minha vaga'
                   from t_tick, jsonb_array_elements(j->'envios') e where e->>'passo' = 'd1_downsell' and e->'email'->>'para' = 'fabi@exemplo.com'), '16) e-mail aprovado');
-- APPROVED + WhatsApp do passo ligado: sai o template
update eb.wa_textos set liberado = true where chave = 'eb_acomp_oferta';
update eb.wa_passos set whatsapp = true where regua = 'downsell_ficha';
select pg_temp.pedido('ac-gab-f', 'Gabi Nunes', 'gabi@exemplo.com', '5511987652006', 'front', '3 hours');
insert into eb.contact_visitors (contact_id, visitor_id) select contact_id, 'vis-gabi-0001' from eb.contacts where email = 'gabi@exemplo.com' on conflict do nothing;
update eb.orders set metodo = 'credit_card' where order_id = 'ac-gab-f';   -- cartão: sem o b2_plano (marketing) antes, que seguraria o downsell por espaçamento (20 h)
select pg_temp.pedido('ac-han-f', 'Hana Dias', 'hana@exemplo.com', '5511987652007', 'front', '3 hours');
insert into eb.contact_visitors (contact_id, visitor_id) select contact_id, 'vis-hana-0001' from eb.contacts where email = 'hana@exemplo.com' on conflict do nothing;
select pg_temp.pedido('ac-han-d', 'Hana Dias', 'hana@exemplo.com', '5511987652007', 'down', '3 hours 12 min');
select eb.ingest_events(jsonb_build_object('events', jsonb_build_array(
  jsonb_build_object('event_id', 'ac-dw-g', 'name', 'downsell_offer_view', 'ts', extract(epoch from pg_temp.at('3 hours 10 min')) * 1000,
    'visitor_id', 'vis-gabi-0001', 'page', 'anamnese', 'attribution', '{}'::jsonb, 'props', jsonb_build_object('product', 'acomp', 'page', 'anamnese', 'value', 47)),
  jsonb_build_object('event_id', 'ac-dw-h', 'name', 'downsell_offer_view', 'ts', extract(epoch from pg_temp.at('3 hours 10 min')) * 1000,
    'visitor_id', 'vis-hana-0001', 'page', 'anamnese', 'attribution', '{}'::jsonb, 'props', jsonb_build_object('product', 'acomp', 'page', 'anamnese', 'value', 47))
)), '200.1.1.9', 'Mozilla/5.0 (iPhone)');
select pg_temp.tick('4 hours 41 min'); select pg_temp.tick('4 hours 47 min'); select pg_temp.tick('4 hours 53 min'); select pg_temp.tick('4 hours 59 min');
select pg_temp.ok((pg_temp.env('gabi@exemplo.com', 'd1_downsell')).tipo = 'template'
                  and (pg_temp.env('gabi@exemplo.com', 'd1_downsell')).payload->'mensagens'->0->'template'->>'name' = 'eb_acomp_oferta', '16) aprovado: template no WhatsApp');
select pg_temp.ok((pg_temp.env('hana@exemplo.com', 'd1_downsell')).motivo = 'ja_tem', '16) já comprou o downsell: pulado');

-- 16b) o site repete o upsell_offer_view (recarga, volta pelo app): o eb_acomp_oferta sai no máximo 1x na vida por pessoa
select eb.ingest_events(jsonb_build_object('events', jsonb_build_array(
  jsonb_build_object('event_id', 'ac-up-f2', 'name', 'upsell_offer_view', 'ts', extract(epoch from pg_temp.at('1 day 3 hours')) * 1000,
    'visitor_id', 'vis-fabi-0001', 'page', 'anamnese', 'attribution', '{}'::jsonb, 'props', jsonb_build_object('product', 'acomp', 'page', 'anamnese', 'value', 97))
)), '200.1.1.9', 'Mozilla/5.0 (iPhone)');
select pg_temp.tick('1 day 4 hours 41 min'); select pg_temp.tick('1 day 4 hours 47 min'); select pg_temp.tick('1 day 4 hours 53 min');
select pg_temp.ok((select count(*) from eb.wa_envios w join eb.contacts c using (contact_id) where c.email = 'fabi@exemplo.com' and w.template = 'eb_acomp_oferta') = 1,
                  '16b) oferta vista de novo no dia seguinte: nenhum downsell novo');

-- 17) boas-vindas (agora MARKETING): respeita o optout; só das 08:00 às 21:30; até 3 dias depois do pagamento
select pg_temp.ok((select categoria = 'marketing' and not essencial from eb.wa_textos where chave = 'eb_acomp_boas_vindas')
                  and (select categoria = 'utility' and essencial from eb.wa_textos where chave = 'eb_acomp_lembrete'), '17) boas-vindas marketing, lembrete utilidade');
insert into eb.wa_supressao (chave, canal, motivo) values ('5511987652013', 'whatsapp', 'optout');
select pg_temp.pedido('ac-nin-f', 'Nina Optout', 'nina@exemplo.com', '5511987652013', 'front', '5 hours');
select pg_temp.pedido('ac-nin-u', 'Nina Optout', 'nina@exemplo.com', '5511987652013', 'up', '5 hours');
select pg_temp.tick('5 hours 31 min');
select pg_temp.ok((pg_temp.env('nina@exemplo.com', 'a0_boas_vindas')).motivo = 'suprimido', '17) optout: sem boas-vindas (marketing)');
select pg_temp.pedido('ac-pau-f', 'Paula Tarde', 'paula@exemplo.com', '5511987652014', 'front', '1 hour 5 min');
select pg_temp.pedido('ac-pau-u', 'Paula Tarde', 'paula@exemplo.com', '5511987652014', 'up', '1 hour 5 min');
select pg_temp.tick('4 days 2 hours');
select pg_temp.ok((pg_temp.env('paula@exemplo.com', 'a0_boas_vindas')).motivo = 'atrasado', '17) mais de 3 dias depois do pagamento: pulado');
select pg_temp.pedido('ac-oli-f', 'Olivia Noite', 'olivia@exemplo.com', '5511987652015', 'front', '1 day 11 hours 45 min');
select pg_temp.pedido('ac-oli-u', 'Olivia Noite', 'olivia@exemplo.com', '5511987652015', 'up', '1 day 11 hours 45 min');   -- 21:45
select pg_temp.tick('1 day 12 hours 16 min');   -- 22:16
select pg_temp.ok((pg_temp.env('olivia@exemplo.com', 'a0_boas_vindas')).id is null, '17) pagou às 21h45: nada às 22h16 (depois das 21h30)');
select pg_temp.tick('2 days 1 min');   -- 10:01 do dia seguinte (mais de 3 h depois: ainda vale)
select pg_temp.ok((pg_temp.env('olivia@exemplo.com', 'a0_boas_vindas')).tipo = 'template' and (pg_temp.env('olivia@exemplo.com', 'a0_boas_vindas')).categoria = 'marketing'
                  and (pg_temp.env('olivia@exemplo.com', 'a0_boas_vindas')).custo = eb.cfg('wa_custo_marketing')::numeric,
                  '17) boas-vindas na manhã seguinte (não atrasado)');

-- 18) Jade: tipos de mensagem, rajada de fotos, botão de outra régua, passagem para a equipe e volta automática, lembrete com atendente, "parar"
select pg_temp.pedido('ac-jad-f', 'Jade Alves', 'jade@exemplo.com', '5511987652011', 'front', '5 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'jade@exemplo.com', 'nome', 'Jade', 'objetivo', 'empinado', 'horario', 'almoco'));
select pg_temp.pedido('ac-jad-u', 'Jade Alves', 'jade@exemplo.com', '5511987652011', 'up', '5 hours 5 min');
select pg_temp.ok(not (pg_temp.entrada('5511987652011', 'wamid.j0', 'button', 'Pode falar', '6 hours', 'falar:1') ? 'acomp'), '18) botão de outra régua: fluxo de sempre');
select pg_temp.ok(pg_temp.entrada('5511987652011', 'wamid.j0b', 'button', 'Fiz', '6 hours', 'acomp_fiz:1') ? 'acomp', '18) botão acomp_*: vai para o robô');
select pg_temp.ok(pg_temp.dec('5511987652011', 'text', 'Oi Bia', 'outro', 'wamid.j1', '6 hours')->>'chave' = 'd0', '18) começa o dia 0');
create temp table t_j2 as select pg_temp.dec('5511987652011', 'text', 'combinado!', 'outro', 'wamid.j2', '6 hours 1 min') j;
select pg_temp.ok((select j->>'chave' = 'ok' and j->'mensagens' = '["💚"]'::jsonb from t_j2) and (pg_temp.ac('jade@exemplo.com')).falhas_entendimento = 0,
                  '18) dia 0: "combinado" logo depois das boas-vindas → 💚, sem contar falha');
select pg_temp.ok(pg_temp.dec('5511987652011', 'image', null, null, 'wamid.j3', '6 hours 2 min')->>'chave' = 'foto_d0', '18) 1ª foto: resposta');
select pg_temp.ok(pg_temp.dec('5511987652011', 'image', null, null, 'wamid.j3b', '6 hours 3 min')->>'motivo' = 'rajada', '18) 2ª foto 1 min depois (rajada): sem resposta');
select pg_temp.ok(pg_temp.dec('5511987652011', 'image', null, null, 'wamid.j3c', '6 hours 7 min')->'mensagens' = '["Recebi essa também ✅"]'::jsonb, '18) outra foto no mesmo dia: "recebi essa também"');
select pg_temp.ok(pg_temp.dec('5511987652011', 'video', null, null, 'wamid.j4', '6 hours 7 min 30 sec')->'mensagens'
                  = '["Por aqui eu não consigo ver vídeo 🙈 Me conta por escrito: onde você sentiu mais, no bumbum, na coxa ou na lombar?"]'::jsonb, '18) vídeo: pede por escrito');
select pg_temp.ok(pg_temp.dec('5511987652011', 'document', null, null, 'wamid.j5', '6 hours 8 min')->>'chave' = 'documento', '18) documento: pede por escrito');
select pg_temp.ok(pg_temp.dec('5511987652011', 'reaction', '❤️', null, 'wamid.j6', '6 hours 9 min')->>'motivo' = 'ignorado'
                  and pg_temp.dec('5511987652011', 'sticker', null, null, 'wamid.j7', '6 hours 9 min')->>'motivo' = 'ignorado'
                  and pg_temp.dec('5511987652011', 'location', null, null, 'wamid.j8', '6 hours 9 min')->>'motivo' = 'ignorado', '18) reação/figurinha/outros: ignorados');
select pg_temp.ok((pg_temp.ac('jade@exemplo.com')).ultima_resposta_em = pg_temp.at('6 hours 8 min') and (pg_temp.ac('jade@exemplo.com')).falhas_entendimento = 0,
                  '18) ignorados não mudam nada');
select pg_temp.ok(pg_temp.dec('5511987652011', 'audio', null, 'ajuda', 'wamid.j9a', '6 hours 19 min')->'mensagens'
                  = '["Ai, por aqui eu não consigo ouvir áudio 🙈 Me escreve rapidinho?"]'::jsonb, '18) 1º áudio: pede por escrito');
create temp table t_j9 as select pg_temp.dec('5511987652011', 'audio', null, 'audio', 'wamid.j9', '6 hours 20 min') j;
select pg_temp.ok((select (j->>'handoff')::boolean from t_j9) and (pg_temp.ac('jade@exemplo.com')).humano_desde = pg_temp.at('6 hours 20 min'), '18) 2º áudio em 24 h → equipe');
select pg_temp.tick('8 hours 19 min');
select pg_temp.ok(not exists (select 1 from eb.alerts where tipo = 'humano_sem_resposta'), '18) antes de 2 h: sem alerta');
select pg_temp.tick('8 hours 21 min'); select pg_temp.tick('8 hours 27 min');
select pg_temp.ok((select count(*) from eb.alerts where tipo = 'humano_sem_resposta') = 1, '18) 2 h sem atendente: 1 alerta (uma vez só)');
-- o atendente respondeu às 9h (Chatwoot): a volta automática conta 24 h a partir daí
insert into eb.wa_humano (telefone, ate, atualizado_em) values ('5511987652011', pg_temp.at('7 days 9 hours'), pg_temp.at('9 hours'))
on conflict (telefone) do update set ate = excluded.ate, atualizado_em = excluded.atualizado_em;
select eb.acomp_registrar('5511987652011', 'out', 'texto', 'humano', 'Oi Jade, aqui é da equipe!');
update eb.acomp_log set criado_em = pg_temp.at('9 hours') where quem = 'humano' and texto = 'Oi Jade, aqui é da equipe!';
select pg_temp.tick('1 day 6 hours 21 min');
select pg_temp.ok((pg_temp.ac('jade@exemplo.com')).status = 'humano', '18) 24 h da passagem, mas atendente falou há menos de 24 h: continua com a equipe');
select pg_temp.tick('1 day 9 hours 1 min');
select pg_temp.ok((pg_temp.ac('jade@exemplo.com')).status = 'ativo' and not exists (select 1 from eb.wa_humano where telefone = '5511987652011'),
                  '18) 24 h sem atendente: volta sozinha para o robô e limpa o wa_humano');
-- atendente falando com ela (wa_humano das últimas 12 h): sem lembrete; saiu o atendente → o lembrete do dia sai (dentro da tolerância)
insert into eb.wa_humano (telefone, ate, atualizado_em) values ('5511987652011', pg_temp.at('2 days 1 hour') + interval '7 days', pg_temp.at('2 days 1 hour'));
select pg_temp.tick('2 days 2 hours 1 min');   -- 12:01 do dia 2 (almoço)
select pg_temp.ok((pg_temp.env('jade@exemplo.com', 'a2_lembrete')).id is null, '18) com atendente: sem lembrete');
delete from eb.wa_humano where telefone = '5511987652011';
select pg_temp.tick('2 days 2 hours 5 min');
select pg_temp.ok((pg_temp.env('jade@exemplo.com', 'a2_lembrete')).status = 'dry_run'
                  and (pg_temp.env('jade@exemplo.com', 'a2_lembrete')).payload->'vals' = '["Jade", "2"]'::jsonb, '18) sem atendente: lembrete do dia 2');
-- digitou "parar" (gatilho sair da régua): optout de marketing E para os lembretes
create temp table t_j10 as select pg_temp.entrada('5511987652011', 'wamid.j10', 'text', 'parar', '2 days 3 hours') j;
select pg_temp.ok(not (pg_temp.ac('jade@exemplo.com')).lembretes and exists (select 1 from eb.wa_supressao where chave = '5511987652011' and motivo = 'optout')
                  and (select j->'acomp'->>'ramo' = 'parar' and j->'acoes' = '[]'::jsonb from t_j10),
                  '18) "parar" digitado: optout de marketing, lembretes desligados e vai ao robô como parar (sem a resposta do "sair")');
select pg_temp.ok(pg_temp.dec('5511987652011', 'text', 'parar', null, 'wamid.j10', '2 days 3 hours')->>'chave' = 'parar_lembretes', '18) robô: "parar" (mesmo sem ramo) → parar_lembretes');
create temp table t_j10b as select pg_temp.dec('5511987652011', 'text', 'pode voltar a me lembrar', 'voltar_lembretes', 'wamid.j10b', '2 days 3 hours 5 min') j;
select pg_temp.ok((select j->>'chave' = 'voltar_lembretes' from t_j10b) and (pg_temp.ac('jade@exemplo.com')).lembretes, '18) voltar_lembretes: lembretes de volta');

-- 19) mesmo telefone em 2 contatos (e-mails diferentes no downsell e no upsell): 1 acompanhamento, oferta sobe para o upsell
select pg_temp.pedido('ac-kel-f', 'Kelly Um', 'kelly.um@exemplo.com', '5511987652012', 'front', '5 hours');
select pg_temp.pedido('ac-kel-d', 'Kelly Um', 'kelly.um@exemplo.com', '5511987652012', 'down', '5 hours 10 min');
select pg_temp.pedido('ac-kel-u', 'Kelly Dois', 'kelly.dois@exemplo.com', '5511987652012', 'up', '5 hours 20 min');
select pg_temp.ok((select count(*) from eb.contacts where telefone = '5511987652012') = 2
                  and (select count(*) from eb.acompanhamento where telefone = '5511987652012') = 1
                  and (select oferta from eb.acompanhamento where telefone = '5511987652012') = 'qtkoksn'
                  and eb.acomp_produtos('kelly.dois@exemplo.com') = '{acomp}', '19) 1 acompanhamento por telefone, oferta do upsell');
select pg_temp.pedido('ac-kel-u', 'Kelly Dois', 'kelly.dois@exemplo.com', '5511987652012', 'up', '5 hours 20 min', 'refunded');
select pg_temp.ok((select status from eb.acompanhamento where telefone = '5511987652012') <> 'pausado', '19) reembolso do upsell com o downsell pago: continua');

-- 20) parar de vender (rollback): quem pagou mantém o direito; a oferta 'acomp' vista na ficha não gera mais downsell
update eb.config set valor = 'false' where chave = 'acomp_vendendo';
select pg_temp.ok(eb.tem_acompanhamento('bruna@exemplo.com') and eb.acomp_produtos('bruna@exemplo.com') = '{acomp}' and eb.acomp_desde() is not null,
                  '20) rollback da venda não tira o acompanhamento de quem pagou');
select pg_temp.pedido('ac-lar-f', 'Lara Depois', 'lara@exemplo.com', '5511987652016', 'front', '5 hours');
insert into eb.contact_visitors (contact_id, visitor_id) select contact_id, 'vis-lara-0001' from eb.contacts where email = 'lara@exemplo.com' on conflict do nothing;
update eb.orders set metodo = 'credit_card' where order_id = 'ac-lar-f';
select eb.ingest_events(jsonb_build_object('events', jsonb_build_array(
  jsonb_build_object('event_id', 'ac-up-l', 'name', 'upsell_offer_view', 'ts', extract(epoch from pg_temp.at('5 hours 10 min')) * 1000,
    'visitor_id', 'vis-lara-0001', 'page', 'anamnese', 'attribution', '{}'::jsonb, 'props', jsonb_build_object('product', 'acomp', 'page', 'anamnese', 'value', 97))
)), '200.1.1.9', 'Mozilla/5.0 (iPhone)');
select pg_temp.tick('6 hours 41 min'); select pg_temp.tick('6 hours 47 min'); select pg_temp.tick('6 hours 53 min');
select pg_temp.ok((pg_temp.env('lara@exemplo.com', 'd1_downsell')).id is null, '20) fora de venda: sem downsell da oferta nova');

-- 21) acomp_devolver: {ok, acompanhamento: true, status_antes, novo_status, contact_id} só para aluna; {ok, acompanhamento: false} para os outros
select pg_temp.ok(eb.acomp_devolver('5511987652003') = '{"ok": true, "acompanhamento": false}'::jsonb
                  and (eb.acomp_devolver('5511987652011')->>'acompanhamento')::boolean, '21) acomp_devolver: acompanhamento true só para aluna');

-- 22) rodada 2 (textos aprovados 22/12): responder sozinho o máximo possível
-- Mia: upsell, ficha (livre 09:00). Dia 0 = '20 days' + 1 h (11:05).
select pg_temp.pedido('ac-mia-f', 'Mia Prado', 'mia@exemplo.com', '5511987652020', 'front', '19 days 23 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'mia@exemplo.com', 'nome', 'Mia', 'objetivo', 'empinado', 'horario', 'livre'));
select pg_temp.pedido('ac-mia-u', 'Mia Prado', 'mia@exemplo.com', '5511987652020', 'up', '20 days');
create temp table t_m1 as select pg_temp.dec('5511987652020', 'text', 'isso é golpe?', 'golpe', 'wamid.m1', '20 days 1 hour') j;
select pg_temp.ok((select j->>'chave' = 'golpe' and j->'mensagens'->>0 like 'Não é golpe não, pode ficar tranquila 💚%' from t_m1)
                  and (pg_temp.ac('mia@exemplo.com')).status = 'aguardando', '22) "é golpe?" na 1ª mensagem: responde e não começa o dia 0');
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'oi', 'saudacao', 'wamid.m2', '20 days 1 hour 5 min')->>'chave' = 'd0', '22) começa o dia 0');
create temp table t_m3 as select pg_temp.dec('5511987652020', 'text', 'consegui entrar, obrigada! e agora?', 'gostando', 'wamid.m3', '20 days 1 hour 6 min') j;
select pg_temp.ok((select j->'mensagens' = '["💚"]'::jsonb from t_m3) and (pg_temp.ac('mia@exemplo.com')).falhas_entendimento = 0,
                  '22) dia 0 sem foto, "amei/e agora?" logo depois das boas-vindas: 💚 (nunca "amanhã tem mais")');
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'ok', 'ok', 'wamid.m3b', '20 days 1 hour 7 min')->>'motivo' = 'dia0_conversa', '22) e depois, quieto');
create temp table t_m4 as select pg_temp.dec('5511987652020', 'text', 'fiz!', 'fez', 'wamid.m4', '20 days 4 hours 10 min') j;
select pg_temp.ok((select j->'mensagens' = '["Oii, Mia! 💚 Tô aqui. Quando puder, me manda a foto de costas do seu dia 0 📸"]'::jsonb from t_m4)
                  and (pg_temp.ac('mia@exemplo.com')).falhas_entendimento = 0, '22) dia 0 sem foto, 3 h depois ("fiz"): pede a foto (sem contar falha)');
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'tá', 'ok', 'wamid.m4b', '20 days 4 hours 11 min')->>'motivo' = 'dia0_conversa', '22) pedido da foto: 1x a cada 3 h');
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'posso fazer à noite?', 'horario', 'wamid.m5', '20 days 4 hours 15 min')->'mensagens'
                  = '["Pode fazer no horário que for melhor pra você, de manhã ou à noite. O que importa é fazer todo dia 💚"]'::jsonb, '22) dúvida real no dia 0: responde');
select pg_temp.ok(pg_temp.dec('5511987652020', 'image', null, null, 'wamid.m6', '20 days 5 hours')->>'chave' = 'foto_d0', '22) foto do dia 0');
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'blz', 'ok', 'wamid.m8', '20 days 5 hours 6 min')->>'motivo' = 'ja_respondido', '22) ok: 💚 1x por dia (já saiu hoje)');
create temp table t_m9 as select pg_temp.dec('5511987652020', 'text', 'hmm', 'outro', 'wamid.m9', '20 days 5 hours 10 min') j;
select pg_temp.ok((select j->'mensagens' = '["Não entendi direitinho 🙈 Me conta de novo com outras palavras?"]'::jsonb from t_m9)
                  and (pg_temp.ac('mia@exemplo.com')).falhas_entendimento = 1, '22) dia 0 com a foto: "não entendi" genérico (conta falha)');
select pg_temp.ok((select j->>'dia' = '0' and (j->>'foto_hoje')::boolean and j->>'ultima_bia' = 'Não entendi direitinho 🙈 Me conta de novo com outras palavras?'
                     and j->>'status' = 'ativo' and j->>'oferta' = 'up'
                   from (select eb.acomp_contexto('551187652020', pg_temp.at('20 days 5 hours 11 min')) j) x)
                  and eb.acomp_contexto('5511999990000') = '{"dia": null, "status": null, "oferta": null, "foto_hoje": false, "ultima_bia": "", "ultima_bia_em": null}'::jsonb,
                  '22) acomp_contexto (número de 12 dígitos; desconhecido = vazio)');
-- dia 1
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'Oi Bia, quero começar meu acompanhamento', 'comecar', 'wamid.m10', '21 days 1 hour')->'mensagens'
                  = '["Oi, Mia! Você já começou 💚 Hoje é o seu dia 1. Já fez o ritual? Quando terminar, me manda a foto 📸"]'::jsonb, '22) frase de começar de novo: dia N');
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'bom dia', 'saudacao', 'wamid.m11', '21 days 1 hour 1 min')->'mensagens'
                  = '["Oii, Mia! 💚 Tô aqui. Já fez o ritual de hoje? Quando terminar, me manda a foto 📸"]'::jsonb, '22) saudação sem a foto de hoje');
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'vou fazer agora', 'vai_fazer', 'wamid.m11b', '21 days 1 hour 2 min')->'mensagens'
                  = '["Combinado! 💪 Quando terminar, me manda a foto 📸"]'::jsonb, '22) vai fazer');
create temp table t_m12 as select pg_temp.dec('5511987652020', 'image', 'senti mais na coxa', 'coxa', 'wamid.m12', '21 days 1 hour 5 min') j;
select pg_temp.ok((select j->'mensagens'->>0 = 'Recebi! 🔥' and j->'mensagens'->>1 like 'Isso é super comum agora%' and jsonb_array_length(j->'mensagens') = 3
                     and j->>'legenda' = 'coxa' and j->>'ramo' = 'foto' from t_m12), '22) foto com legenda: "Recebi!" + resposta da coxa');
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'oi', 'saudacao', 'wamid.m13', '21 days 1 hour 6 min')->'mensagens' = '["💚"]'::jsonb
                  and pg_temp.dec('5511987652020', 'text', 'oi??', 'saudacao', 'wamid.m13b', '21 days 1 hour 8 min')->>'motivo' = 'ja_respondido'
                  and pg_temp.dec('5511987652020', 'text', 'fiz', 'fez', 'wamid.m14', '21 days 1 hour 9 min')->'mensagens' = '["Boa!! 🔥 Me conta: onde você sentiu mais hoje?"]'::jsonb,
                  '22) "oi" repetido em 3 h: 💚 1x, depois quieto; "fiz" com a foto de hoje não pede a foto de novo');
select pg_temp.ok(pg_temp.dec('5511987652020', 'video', 'senti no bumbum', 'bumbum', 'wamid.m15', '21 days 2 hours')->>'chave' = 'bumbum', '22) vídeo com legenda de região: só a resposta');
select pg_temp.ok((select (j->>'handoff')::boolean and j->>'chave' = 'humano' and jsonb_array_length(j->'mensagens') = 1
                   from (select pg_temp.dec('5511987652020', 'image', 'doeu muito o joelho', 'dor', 'wamid.m16', '21 days 3 hours') j) x), '22) foto com legenda de dor: equipe');
select eb.acomp_devolver('5511987652020');
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'não senti nada', 'nao_sentiu', 'wamid.m17', '21 days 4 hours')->>'chave' = 'nao_sentiu'
              and pg_temp.dec('5511987652020', 'text', 'tô toda dolorida', 'dolorido', 'wamid.m18', '21 days 4 hours 1 min')->'mensagens'->>0 like 'Músculo dolorido nos primeiros dias é normal%'
              and pg_temp.dec('5511987652020', 'text', 'tô menstruada', 'menstruada', 'wamid.m19', '21 days 4 hours 2 min')->'mensagens'->>0 like 'Pode fazer sim, se você estiver se sentindo bem%'
              and pg_temp.dec('5511987652020', 'text', 'perdi ontem, recomeço?', 'recomecar', 'wamid.m20', '21 days 4 hours 3 min')->'mensagens'->>0 like 'Não precisa recomeçar 💚%'
              and pg_temp.dec('5511987652020', 'text', 'quando vejo resultado?', 'resultado', 'wamid.m21', '21 days 4 hours 4 min')->'mensagens'->>0 like 'Cada corpo responde no seu tempo 💚%'
              and pg_temp.dec('5511987652020', 'text', 'posso fazer academia?', 'atividade', 'wamid.m22', '21 days 4 hours 5 min')->'mensagens'->>0 like 'Pode sim! 💚 Academia%'
              and pg_temp.dec('5511987652020', 'text', 'quem vê a foto?', 'foto_duvida', 'wamid.m23', '21 days 4 hours 6 min')->'mensagens'->>0 like 'A foto é só pra você comparar depois%'
              and pg_temp.dec('5511987652020', 'text', 'tem dieta?', 'dieta', 'wamid.m24', '21 days 4 hours 7 min')->'mensagens'->>0 like '%no app tem o Lanche da Cama%'
              and pg_temp.dec('5511987652020', 'text', 'cadê o lanche?', 'lanche', 'wamid.m25', '21 days 4 hours 8 min')->'mensagens'->>0 like 'O Lanche da Cama tá no app 🌙%',
                  '22) respostas fixas (upsell)');
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'como entro no app?', 'acesso', 'wamid.m26', '21 days 5 hours')->'mensagens'
                  = '["Tá tudo no app: https://escoladobumbum.com.br/app/ 💚 Entra com o e-mail que você usou na compra. Lá ficam os vídeos do ritual e os seus bônus."]'::jsonb,
                  '22) acesso: link do app');
select pg_temp.ok((pg_temp.dec('5511987652020', 'text', 'não consegui entrar', 'acesso', 'wamid.m27', '21 days 6 hours')->>'handoff')::boolean, '22) 2º acesso em 24 h: equipe');
select eb.acomp_devolver('5511987652020');
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'tô grávida, posso?', 'saude', 'wamid.m28', '21 days 7 hours')->'mensagens'
                  = '["Vou ver isso com a equipe agora e já te retorno, tá? Até lá, melhor pausar o ritual 💚"]'::jsonb, '22) saúde: equipe, pausar o ritual');
select eb.acomp_devolver('5511987652020');
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'boa tarde', 'saudacao', 'wamid.m28b', '21 days 7 hours 30 min')->'mensagens'
                  = '["Oii, Mia! 💚 O de hoje já tá feito, viu? Descansa que amanhã eu te chamo."]'::jsonb, '22) "oi" 3 h depois, com a foto de hoje: saudacao_feito');
-- câimbra e outra região (textos aprovados 22/12)
select pg_temp.ok(pg_temp.dec('5511987652020', 'text', 'deu câimbra na perna', 'caimbra', 'wamid.m40', '21 days 7 hours 40 min')->'mensagens'
                  = '["Ai, câimbra é chata né? 🙈 Se der de novo, para na hora, estica a perna devagar e respira que ela passa.", "Amanhã começa o ritual com calma, sem pressa nos primeiros movimentos. Se ela voltar sempre ou doer muito, me avisa 💚"]'::jsonb
              and pg_temp.dec('5511987652020', 'text', 'senti na panturrilha', 'outra_regiao', 'wamid.m41', '21 days 7 hours 41 min')->'mensagens'
                  = '["Sentir um pouco em outros lugares no começo é normal: o corpo ainda tá aprendendo o movimento 💚", "Amanhã, foca em apertar bem o bumbum lá em cima da ponte e empurrar o chão pelo calcanhar. Se virar dor, me avisa."]'::jsonb
              and (select falhas_entendimento from eb.acompanhamento where id = (pg_temp.ac('mia@exemplo.com')).id) = 0,
                  '22) câimbra e outra região: respostas aprovadas, sem contar falha');
select pg_temp.ok((select j->>'chave' = 'outra_regiao' from (select pg_temp.dec('5511987652020', 'video', 'senti no ombro', 'outra_regiao', 'wamid.m42', '21 days 7 hours 42 min') j) x),
                  '22) vídeo com legenda de outra região: só a resposta');
-- "Não quero receber" (botão de uma régua de marketing) vindo da aluna: vai ao robô como parar
select pg_temp.ok(pg_temp.entrada('5511987652020', 'wamid.m29', 'button', 'Não quero receber', '21 days 8 hours', 'sair:1')->'acomp'->>'ramo' = 'parar',
                  '22) "sair" de régua da aluna: robô (parar)');
-- 2ª câimbra em 3 dias ("se ela voltar sempre") → equipe com o texto de dor
select pg_temp.ok((select (j->>'handoff')::boolean and j->>'chave' = 'humano' from
                     (select pg_temp.dec('5511987652020', 'text', 'deu câimbra de novo', 'caimbra', 'wamid.m43', '22 days 1 hour') j) x), '22) 2ª câimbra em 3 dias: equipe');
select eb.acomp_devolver('5511987652020');

-- Nana: downsell SEM ficha. "Não lembro de ter comprado" na 1ª mensagem → equipe sem começar
select pg_temp.pedido('ac-nan-d', 'Nana Dias', 'nana@exemplo.com', '5511987652021', 'down', '20 days');
create temp table t_n1 as select pg_temp.dec('5511987652021', 'text', 'não lembro de ter comprado isso', 'golpe_nao_comprou', 'wamid.n1', '20 days 1 hour') j;
select pg_temp.ok((select (j->>'handoff')::boolean from t_n1) and (pg_temp.ac('nana@exemplo.com')).inicio is null, '22) não comprou?: equipe, sem dia 0');
create temp table t_n1d as select eb.acomp_devolver('5511987652021') j;
select pg_temp.ok((select j->>'novo_status' = 'aguardando' from t_n1d), '22) volta como aguardando');
select pg_temp.ok(pg_temp.dec('5511987652021', 'text', 'oi', 'saudacao', 'wamid.n2', '20 days 2 hours')->>'chave' = 'd0_sem_ficha', '22) sem ficha: d0_sem_ficha');
-- foto do dia 0 de madrugada (dia 1, 05:00, antes do lembrete a1): ainda é a do dia 0
select pg_temp.ok(pg_temp.dec('5511987652021', 'image', null, null, 'wamid.n3', '20 days 19 hours')->'mensagens'
                  = '["Recebi ✅ Amanhã é o seu dia 1. Te chamo no seu horário 💚"]'::jsonb, '22) foto do dia 0 depois da meia-noite');
-- a foto do dia 0 de madrugada NÃO é a do ritual do dia 1: o "Fiz" ainda pede a foto de hoje (revisão 22/12)
select pg_temp.ok(pg_temp.dec('5511987652021', 'button', 'acomp_fiz:1', null, 'wamid.n3b', '20 days 21 hours')->'mensagens' = '["Boa! Me manda a foto de hoje 📸"]'::jsonb,
                  '22) botão "Fiz" no dia 1 com só a foto do dia 0 (madrugada): pede a foto de hoje');
select pg_temp.dec('5511987652021', 'image', null, null, 'wamid.n3d', '20 days 21 hours 5 min');
select pg_temp.ok(pg_temp.dec('5511987652021', 'button', 'acomp_fiz:1', null, 'wamid.n3e', '20 days 21 hours 10 min')->'mensagens' = '["Boa!! 🔥 Me conta: onde você sentiu mais hoje?"]'::jsonb,
                  '22) botão "Fiz" depois da foto de hoje: não pede a foto de novo');
select pg_temp.ok(pg_temp.dec('5511987652021', 'text', 'sim', 'ok', 'wamid.n3c', '20 days 21 hours 30 min')->'mensagens' = '["💚"]'::jsonb,
                  '22) "sim" com foto de hoje: 💚');
select pg_temp.ok(pg_temp.dec('5511987652021', 'text', 'tem dieta?', 'dieta', 'wamid.n4', '21 days 2 hours')->'mensagens' = '["Aqui a gente não passa dieta, viu? 💚 O foco é o ritual."]'::jsonb
                  and pg_temp.dec('5511987652021', 'text', 'o que é esse lanche da cama?', 'lanche', 'wamid.n5', '21 days 2 hours 1 min')->'mensagens'
                      = '["Aqui a gente não passa dieta, viu? 💚 O foco é o ritual."]'::jsonb, '22) downsell: dieta e Lanche da Cama → "não passa dieta" (sem citar o Lanche)');
select pg_temp.ok(not exists (select 1 from eb.acomp_log l where l.acompanhamento_id = (pg_temp.ac('nana@exemplo.com')).id and l.direcao = 'out' and l.texto like '%Lanche%'),
                  '22) downsell: nenhuma mensagem fala do Lanche da Cama');
-- preencheu a ficha depois: o horário passa a valer sozinho (8h → 21h)
select pg_temp.ok(eb.acomp_horario((pg_temp.ac('nana@exemplo.com')).contact_id, 'nana@exemplo.com', (pg_temp.ac('nana@exemplo.com')).horario) = 'sem_ficha', '22) sem ficha: 8h');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'nana@exemplo.com', 'nome', 'Nana', 'objetivo', 'firme', 'horario', 'noite'));
select pg_temp.ok(eb.acomp_horario((pg_temp.ac('nana@exemplo.com')).contact_id, 'nana@exemplo.com', (pg_temp.ac('nana@exemplo.com')).horario) = 'noite', '22) ficha preenchida: segue a ficha');
-- dia 7 sem o lembrete a7 (aqui: o tick não rodou): gostando/desanimada do dia 7 (fim da 1ª semana, "bora pra semana 2")
select pg_temp.ok(pg_temp.dec('5511987652021', 'text', 'tô amando', 'gostando', 'wamid.n6', '27 days 1 hour')->'mensagens'
                  = '["Ahh que bom!! 🥰 1ª semana fechada. Bora pra semana 2, que agora é que fica bom."]'::jsonb
              and pg_temp.dec('5511987652021', 'text', 'não vi mudança', 'desanimada', 'wamid.n7', '27 days 1 hour 1 min')->'mensagens'->>0
                  = 'Ei, é normal sentir isso agora. O espelho é o último a mudar: primeiro o bumbum acorda, depois enche. Você fez 7 dias, mais do que a maioria. Bora pra semana 2 💚',
                  '22) dia 7: gostando_d7 e desanimada_d7 (textos novos)');
-- dia 8 depois das 12h: o acompanhamento continua (vai até o dia 21): resposta normal, sem "acabou"
create temp table t_n8 as select pg_temp.dec('5511987652021', 'text', 'oi', 'saudacao', 'wamid.n8', '28 days 3 hours') j;
select pg_temp.ok((select j->>'chave' = 'saudacao' and j->>'novo_status' = 'ativo' and (j->>'dia')::int = 8 from t_n8)
                  and (pg_temp.ac('nana@exemplo.com')).status = 'ativo', '22) dia 8: segue ativo (sem pos_d7)');
-- festa no downsell (sem a Manhã do Dia Importante): festa_down
select pg_temp.ok((select j->>'chave' = 'festa_down'
                     and j->'mensagens' = '["Dia de festa tem roteiro 🎉 Faz o ritual completo de manhã, antes de levantar. E toda vez que levantar depois de muito tempo sentada, aperta o bumbum 5 vezes antes do primeiro passo. Vai arrasar!"]'::jsonb
                   from (select pg_temp.dec('5511987652021', 'text', 'tenho uma festa sábado, faço o quê?', 'festa', 'wamid.n8f', '28 days 3 hours 5 min') j) x)
                  and (pg_temp.ac('nana@exemplo.com')).falhas_entendimento = 0, '22) festa no downsell: festa_down');
-- 1ª mensagem já é uma dúvida: boas-vindas + ficha + a resposta
select pg_temp.pedido('ac-rit-f', 'Rita Luz', 'rita@exemplo.com', '5511987652022', 'front', '19 days 23 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'rita@exemplo.com', 'nome', 'Rita', 'objetivo', 'firme', 'horario', 'acordar'));
select pg_temp.pedido('ac-rit-u', 'Rita Luz', 'rita@exemplo.com', '5511987652022', 'up', '20 days');
select pg_temp.ok((select j->>'chave' = 'd0+acesso' and jsonb_array_length(j->'mensagens') = 3 and j->'mensagens'->>1 like 'Já li a sua ficha%'
                     and j->'mensagens'->>2 like 'Tá tudo no app: %'
                   from (select pg_temp.dec('5511987652022', 'text', 'comprei e não sei entrar no app', 'acesso', 'wamid.r1', '20 days 1 hour') j) x),
                  '22) 1ª mensagem = acesso: boas-vindas + ficha + link do app');
-- "sim" / "já" solto no dia 1 (o classificador sem contexto manda ok/outro): depois do lembrete de hoje e sem foto → é o "fiz"
insert into eb.acomp_log (acompanhamento_id, telefone, direcao, tipo, ramo, quem, texto, criado_em)
values ((pg_temp.ac('rita@exemplo.com')).id, '5511987652022', 'out', 'texto', 'a1_lembrete', 'robo', 'Bom dia, Rita! ☀️ Dia 1. Já fez o seu ritual?', pg_temp.at('20 days 20 hours 30 min'));
select pg_temp.ok(pg_temp.dec('5511987652022', 'text', 'sim', 'ok', 'wamid.r2', '20 days 21 hours')->'mensagens' = '["Boa! Me manda a foto de hoje 📸"]'::jsonb
              and pg_temp.dec('5511987652022', 'text', 'já fiz', 'outro', 'wamid.r3', '20 days 21 hours 1 min')->>'chave' = 'fiz',
                  '22) "sim"/"já fiz" depois do lembrete, sem foto: pede a foto');
select pg_temp.ok(pg_temp.dec('5511987652022', 'image', null, null, 'wamid.r4', '20 days 21 hours 5 min')->>'chave' = 'foto'
              and pg_temp.dec('5511987652022', 'text', 'já', 'outro', 'wamid.r5', '20 days 21 hours 10 min')->'mensagens' = '["💚"]'::jsonb
              and pg_temp.dec('5511987652022', 'text', 's', 'ok', 'wamid.r6', '20 days 21 hours 11 min')->>'motivo' = 'ja_respondido'
              and (select falhas_entendimento from eb.acompanhamento where id = (pg_temp.ac('rita@exemplo.com')).id) = 0,
                  '22) com a foto de hoje: "já" → 💚 (1x), nunca "não entendi"');
select pg_temp.ok(pg_temp.dec('5511987652022', 'text', 'sim', 'ok', 'wamid.r7', '21 days 15 hours')->'mensagens' = '["💚"]'::jsonb,
                  '22) "sim" no dia 2 antes do lembrete e sem pergunta da Bia: 💚');
select pg_temp.ok(eb.acomp_ramo('dor') = 'humano' and eb.acomp_ramo('reembolso') = 'equipe' and eb.acomp_ramo('duvida') = 'equipe' and eb.acomp_ramo('pergunta') = 'pergunta' and eb.acomp_ramo('xyz') = 'nao_entendeu'
                  and eb.acomp_ramo(null) is null and eb.acomp_ramo(' Saudacao ') = 'saudacao'
                  and eb.acomp_ramo('caimbra') = 'caimbra' and eb.acomp_ramo('outra_regiao') = 'outra_regiao'
                  and eb.acomp_ramo('festa') = 'festa' and eb.acomp_ramo('viagem') = 'viagem' and eb.acomp_ramo('todo_dia') = 'todo_dia', '22) acomp_ramo');
select pg_temp.ok(not exists (select 1 from eb.acomp_roteiro where chave in ('dia7_continuar', 'pos_d7'))
                  and (select count(*) from eb.wa_passos where regua = 'acompanhamento' and passo ~ '^a[0-9]+_lembrete$') = 21
                  and (select bool_and(template = 'eb_acomp_lembrete' and se_janela = 'sessao' and ignora_janela) from eb.wa_passos where regua = 'acompanhamento' and passo ~ '^a[0-9]+_lembrete$'),
                  '22) roteiro sem dia7_continuar/pos_d7; passos a1..a21 iguais');
-- dia das respostas: só o dia 22 até as 12h conta como o dia anterior (21)
select pg_temp.ok(eb.acomp_dia_resp(pg_temp.at('2 hours'), pg_temp.at('22 days 1 hour')) = 21
                  and eb.acomp_dia_resp(pg_temp.at('2 hours'), pg_temp.at('22 days 3 hours')) = 22
                  and eb.acomp_dia_resp(pg_temp.at('2 hours'), pg_temp.at('8 days 1 hour')) = 8, '22) acomp_dia_resp: dia 22 de manhã = 21');

-- 23) Bruna (upsell, noite 21h): lembretes dos dias 8 a 21 (check-in; dia 14 e dia 21 especiais; nada no 22), festa/viagem/todo_dia
--     no meio, e o fim do dia 21: fechamento → concluido → depoimento → pos_d21 1x → caixa
create or replace function pg_temp.dias(p_de int, p_ate int) returns void language plpgsql as $$
begin
  for n in p_de..p_ate loop
    perform pg_temp.entrada('5511987652001', 'wamid.bw' || n, 'text', 'oi', (n || ' days 10 hours')::interval);   -- conversa aberta: sessão
    perform pg_temp.tick((n || ' days 11 hours 1 min')::interval);
  end loop;
end $$;
create or replace function pg_temp.lembrete(n int) returns text language sql stable as $$
  select (pg_temp.env('bruna@exemplo.com', 'a' || n || '_lembrete')).payload->'mensagens'->0->'text'->>'body'
$$;
select pg_temp.dias(8, 10);
-- dia 10: "vai me ajudar todo dia?" depois do lembrete, e o "sim" seguinte ainda é o "fiz" (lembrete de 2 dígitos: a10_lembrete)
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'vai me ajudar todo dia mesmo?', 'todo_dia', 'wamid.b40', '10 days 11 hours 5 min')->'mensagens'
                  = '["Vou sim! 💚 Todo dia eu te chamo no seu horário, e sempre que bater uma dúvida é só me escrever aqui."]'::jsonb, '23) todo_dia num dia normal');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'sim', 'ok', 'wamid.b41', '10 days 11 hours 6 min')->'mensagens' = '["Boa! Me manda a foto de hoje 📸"]'::jsonb,
                  '23) "sim" depois do lembrete do dia 10 (sem foto): pede a foto');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'sábado tenho casamento', 'festa', 'wamid.b42', '10 days 11 hours 8 min')->'mensagens'
                  = '["Dia de festa tem roteiro 🎉 Faz o ritual completo de manhã, antes de levantar. E antes de se vestir, os 2 minutos de ativação da Manhã do Dia Importante, no seu app. Vai arrasar!"]'::jsonb,
                  '23) festa no upsell');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'vou viajar, e agora?', 'viagem', 'wamid.b43', '10 days 11 hours 9 min')->'mensagens'
                  = '["Cama de hotel serve igualzinho 💚 Se o colchão for muito mole, põe uma toalha dobrada embaixo do quadril. E faz no seu horário de sempre."]'::jsonb,
                  '23) viagem');
select pg_temp.ok((pg_temp.ac('bruna@exemplo.com')).falhas_entendimento = 0 and (pg_temp.ac('bruna@exemplo.com')).status = 'ativo', '23) festa/viagem/todo_dia: sem falha, segue ativo');
select pg_temp.dias(11, 21);
select pg_temp.ok((select bool_and(coalesce(pg_temp.lembrete(n) = 'Boa noite, Bruna! 🌙 Dia ' || n || '. Já fez o seu ritual? Quando terminar, me manda a foto de hoje 📸', false))
                   from generate_series(8, 20) n where n <> 14), '23) dias 8 a 20 (menos o 14): check-in por sessão');
select pg_temp.ok(pg_temp.lembrete(14) = 'Dia 14, Bruna! 🔥 Duas semanas sem largar: a maioria nunca chega aqui. Faz o ritual e me manda a foto de hoje, do mesmo ângulo da do dia 0.',
                  '23) dia 14 especial');
select pg_temp.ok(pg_temp.lembrete(21) = 'Dia 21! 🎉 Você chegou no fim. Manda a foto de hoje do mesmo ângulo da do dia 0 e compara as duas: olha o que você construiu.',
                  '23) dia 21 especial');
select pg_temp.ok((pg_temp.ac('bruna@exemplo.com')).dia = 21 and (pg_temp.ac('bruna@exemplo.com')).status = 'ativo', '23) dia 21, ativo');
select pg_temp.ok((select count(*) from eb.events e where e.name = 'acomp_dia14' and (e.props->>'contact_id')::bigint = (pg_temp.ac('bruna@exemplo.com')).contact_id) = 1
                  and exists (select 1 from eb.events e where e.name = 'acomp_lembrete' and e.props->>'dia' = '14' and e.props->>'canal' = 'sessao'
                                and (e.props->>'contact_id')::bigint = (pg_temp.ac('bruna@exemplo.com')).contact_id)
                  and (select count(*) from eb.events e where e.name = 'acomp_lembrete' and (e.props->>'contact_id')::bigint = (pg_temp.ac('bruna@exemplo.com')).contact_id)
                      = (select count(*) from eb.wa_envios w where w.contact_id = (pg_temp.ac('bruna@exemplo.com')).contact_id and w.regua = 'acompanhamento'
                           and w.passo ~ '^a[0-9]+_lembrete$' and w.status <> 'pulado'),
                  '23) eventos: acomp_lembrete por lembrete (dia 14 por sessão) e acomp_dia14 1x');
-- dia 21 antes do lembrete: gostando_d21 / desanimada_d21 (Nana, abaixo); aqui: a 1ª resposta DEPOIS do a21 → dia21_fechamento → concluido
create temp table t_f21 as select pg_temp.dec('5511987652001', 'image', null, null, 'wamid.b50', '21 days 11 hours 20 min') j;
select pg_temp.ok((select j->>'chave' = 'dia21_fechamento' and j->>'novo_status' = 'concluido' and (j->>'dia')::int = 21
                     and j->'mensagens' = '["Bruna, você fez os 21 dias 🥹 Isso é de quem não larga mais. Me conta em uma frase como foi pra você? (Se você deixar, vira depoimento.)"]'::jsonb
                   from t_f21)
                  and (pg_temp.ac('bruna@exemplo.com')).status = 'concluido' and (pg_temp.ac('bruna@exemplo.com')).dia = 21 and eb.acomp_robo('5511987652001'),
                  '23) dia21_fechamento → concluido (o robô ainda atende)');
select pg_temp.ok(exists (select 1 from eb.events e where e.name = 'acomp_dia21' and (e.props->>'contact_id')::bigint = (pg_temp.ac('bruna@exemplo.com')).contact_id),
                  '23) evento acomp_dia21');
select pg_temp.ok((select j->>'chave' = 'depoimento'
                     and j->'mensagens' = '["Obrigada por dividir isso comigo, Bruna 🥹💚 Foi muito bom te acompanhar. O ritual e os seus bônus continuam no app pra sempre: https://escoladobumbum.com.br/app/"]'::jsonb
                   from (select pg_temp.dec('5511987652001', 'text', 'foram os melhores 21 dias', 'gostando', 'wamid.b51', '21 days 11 hours 30 min') j) x), '23) depoimento: obrigada + app');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'beijos', 'gostando', 'wamid.b52', '21 days 11 hours 35 min')->>'motivo' = 'concluido', '23) depois do obrigada: só a caixa');
select pg_temp.tick('22 days 11 hours 1 min');
select pg_temp.ok(not exists (select 1 from eb.wa_envios w where w.contact_id = (pg_temp.ac('bruna@exemplo.com')).contact_id and w.regua = 'acompanhamento'
                                and w.passo in ('a22_lembrete', 'a21_lembrete') and w.criado_em > pg_temp.at('22 days'))
                  and (select count(*) from eb.wa_envios w where w.contact_id = (pg_temp.ac('bruna@exemplo.com')).contact_id and w.passo = 'a21_lembrete') = 1,
                  '23) dia 22: nenhum lembrete');
create temp table t_b23 as select pg_temp.dec('5511987652001', 'text', 'bom dia bia! hoje faço sozinha?', 'saudacao', 'wamid.b53', '22 days 23 hours') j;
select pg_temp.ok((select j->>'chave' = 'pos_d21'
                     and j->'mensagens' = '["Oii, Bruna! 💚 O seu acompanhamento de 21 dias terminou, mas o ritual e os bônus continuam no app: https://escoladobumbum.com.br/app/. Segue firme!"]'::jsonb
                   from t_b23), '23) outro dia depois do fim: pos_d21');
select pg_temp.ok(pg_temp.dec('5511987652001', 'image', null, null, 'wamid.b54', '23 days 11 hours')->>'motivo' = 'concluido'
                  and pg_temp.dec('5511987652001', 'text', 'vai me ajudar todo dia?', 'todo_dia', 'wamid.b55', '23 days 11 hours 10 min')->>'motivo' = 'concluido',
                  '23) pos_d21 1x, depois a caixa');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'vou viajar', 'viagem', 'wamid.b56', '23 days 11 hours 20 min')->>'chave' = 'viagem', '23) depois do fim: viagem tem resposta fixa');
select pg_temp.ok((select (j->>'handoff')::boolean from (select pg_temp.dec('5511987652001', 'text', 'tô com dor', 'dor', 'wamid.b57', '23 days 11 hours 30 min') j) x),
                  '23) dor depois do fim: equipe');
create temp table t_dev23 as select eb.acomp_devolver('5511987652001') j;
select pg_temp.ok((select j->>'novo_status' = 'concluido' from t_dev23), '23) volta da equipe: concluído (teve o fechamento do dia 21)');
-- robô: 30 dias contados do FIM (o dia21_fechamento), não do início
update eb.acompanhamento set inicio = now() - interval '50 days' where id = (pg_temp.ac('bruna@exemplo.com')).id;
update eb.acomp_log set criado_em = now() - interval '25 days' where acompanhamento_id = (pg_temp.ac('bruna@exemplo.com')).id and ramo = 'dia21_fechamento';
select pg_temp.ok(eb.acomp_robo('5511987652001'), '23) concluída há 25 dias (início há 50): robô ainda atende');
update eb.acomp_log set criado_em = now() - interval '31 days' where acompanhamento_id = (pg_temp.ac('bruna@exemplo.com')).id and ramo = 'dia21_fechamento';
select pg_temp.ok(not eb.acomp_robo('5511987652001'), '23) concluída há 31 dias: fora do robô');

-- 24) Nana (downsell, sem o lembrete a21) e Mia: dia 22 antes das 12h = 21; depois das 12h → concluido
select pg_temp.ok(pg_temp.dec('5511987652021', 'text', 'amei esses dias', 'gostando', 'wamid.n20', '42 days 1 hour')->'mensagens'
                  = '["Ahh que bom!! 🥰 Foi muito bom te acompanhar nesses 21 dias."]'::jsonb
              and pg_temp.dec('5511987652021', 'text', 'não vi mudança', 'desanimada', 'wamid.n21', '42 days 1 hour 1 min')->'mensagens'
                  = '["Ei, é normal sentir isso. O espelho é o último a mudar. Você fez 21 dias, mais do que quase todo mundo. Continua com o ritual no app, que o bumbum segue enchendo 💚"]'::jsonb
              and (pg_temp.ac('nana@exemplo.com')).status = 'ativo',
                  '24) dia 22 às 11h ainda é o 21: gostando_d21 e desanimada_d21, segue ativo');
select pg_temp.tick('42 days 1 hour 5 min');
select pg_temp.ok((pg_temp.ac('mia@exemplo.com')).status = 'ativo', '24) tick no dia 22 antes das 12h: Mia ainda ativa');
create temp table t_n22 as select pg_temp.dec('5511987652021', 'text', 'oi', 'saudacao', 'wamid.n22', '42 days 3 hours') j;
select pg_temp.ok((select j->>'chave' = 'pos_d21' and j->>'novo_status' = 'concluido' and j->'mensagens'->>0 like 'Oii, Nana! 💚 O seu acompanhamento de 21 dias terminou%' from t_n22)
                  and (pg_temp.ac('nana@exemplo.com')).dia = 21, '24) dia 22 depois das 12h, sem fechamento: concluido + pos_d21 1x');
select pg_temp.ok(pg_temp.dec('5511987652021', 'text', 'oi de novo', 'saudacao', 'wamid.n23', '42 days 4 hours')->>'motivo' = 'concluido'
                  and (pg_temp.dec('5511987652021', 'text', 'dá pra continuar? quanto custa?', 'pergunta', 'wamid.n24', '42 days 5 hours')->>'handoff')::boolean,
                  '24) depois: só a caixa; dúvida → equipe');
select pg_temp.tick('42 days 3 hours 5 min');
select pg_temp.ok((pg_temp.ac('mia@exemplo.com')).status = 'concluido' and (pg_temp.ac('mia@exemplo.com')).dia = 21, '24) tick no dia 22 depois das 12h: Mia concluída');
-- sem fechamento: o fim é o início + 21 dias (concluída há 24 dias → robô ainda atende; há 39 → não)
update eb.acompanhamento set status = 'concluido', inicio = now() - interval '45 days' where id = (pg_temp.ac('nana@exemplo.com')).id;
select pg_temp.ok(eb.acomp_robo('5511987652021'), '24) fim (início + 21) há 24 dias: robô ainda atende');
update eb.acompanhamento set inicio = now() - interval '60 days' where id = (pg_temp.ac('nana@exemplo.com')).id;
select pg_temp.ok(not eb.acomp_robo('5511987652021'), '24) fim há 39 dias: fora do robô');

-- 25) dia 0: festa / viagem / todo_dia respondem (e nunca são "não entendi"), sem quebrar a janela de 3 h do pedido da foto
select pg_temp.pedido('ac-tai-f', 'Tais Reis', 'tais@exemplo.com', '5511987652023', 'front', '49 days 23 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'tais@exemplo.com', 'nome', 'Tais', 'objetivo', 'firme', 'horario', 'livre'));
select pg_temp.pedido('ac-tai-u', 'Tais Reis', 'tais@exemplo.com', '5511987652023', 'up', '50 days');
select pg_temp.ok(pg_temp.dec('5511987652023', 'text', 'oi', 'saudacao', 'wamid.t1', '50 days 1 hour')->>'chave' = 'd0', '25) Tais: dia 0');
select pg_temp.ok(pg_temp.dec('5511987652023', 'text', 'vai me ajudar todo dia mesmo?', 'todo_dia', 'wamid.t2', '50 days 1 hour 5 min')->'mensagens'
                  = '["Vou sim! 💚 Todo dia eu te chamo no seu horário, e sempre que bater uma dúvida é só me escrever aqui."]'::jsonb
              and pg_temp.dec('5511987652023', 'text', 'e se eu viajar?', 'viagem', 'wamid.t3', '50 days 1 hour 6 min')->>'chave' = 'viagem'
              and pg_temp.dec('5511987652023', 'text', 'tenho festa amanhã', 'festa', 'wamid.t4', '50 days 1 hour 7 min')->>'chave' = 'festa'
              and (pg_temp.ac('tais@exemplo.com')).falhas_entendimento = 0, '25) dia 0 sem foto: todo_dia, viagem e festa respondem, sem falha');
select pg_temp.ok(pg_temp.dec('5511987652023', 'text', 'oi', 'saudacao', 'wamid.t5', '50 days 1 hour 10 min')->'mensagens' = '["💚"]'::jsonb,
                  '25) e o "oi" dentro das 3 h das boas-vindas continua 💚 (janela intacta)');
select pg_temp.pedido('ac-uma-f', 'Uma Lins', 'uma@exemplo.com', '5511987652024', 'front', '49 days 23 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'uma@exemplo.com', 'nome', 'Uma', 'objetivo', 'firme', 'horario', 'livre'));
select pg_temp.pedido('ac-uma-u', 'Uma Lins', 'uma@exemplo.com', '5511987652024', 'up', '50 days');
select pg_temp.ok((select j->>'chave' = 'd0+todo_dia' and jsonb_array_length(j->'mensagens') = 3 and j->'mensagens'->>2 like 'Vou sim! 💚%' and j->>'novo_status' = 'ativo'
                   from (select pg_temp.dec('5511987652024', 'text', 'oi, vai me ajudar todo dia mesmo?', 'todo_dia', 'wamid.u1', '50 days 1 hour') j) x),
                  '25) 1ª mensagem = todo_dia: boas-vindas + ficha + resposta');
select pg_temp.ok(pg_temp.dec('5511987652024', 'text', 'oi', 'saudacao', 'wamid.u2', '50 days 1 hour 5 min')->>'chave' = 'saudacao_d0',
                  '25) depois do d0+todo_dia (sem pedir a foto): o "oi" pede a foto');

-- 26) Vera: no dia do fechamento (dia 7 e dia 21), "não vi diferença 😔" recebe o texto de desânimo do dia (não o pedido de depoimento);
--     depois do fim, "e agora, como continuo?" recebe o pos_d21 (1x), e a pergunta seguinte vai para a equipe
select pg_temp.pedido('ac-ver-f', 'Vera Dias', 'vera@exemplo.com', '5511987652025', 'front', '59 days 23 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'vera@exemplo.com', 'nome', 'Vera', 'objetivo', 'firme', 'horario', 'livre'));
select pg_temp.pedido('ac-ver-u', 'Vera Dias', 'vera@exemplo.com', '5511987652025', 'up', '60 days');
select pg_temp.ok(pg_temp.dec('5511987652025', 'text', 'oi', 'saudacao', 'wamid.v1', '60 days 1 hour')->>'chave' = 'd0', '26) Vera: dia 0');
insert into eb.acomp_log (acompanhamento_id, telefone, direcao, tipo, ramo, quem, texto, criado_em)
values ((pg_temp.ac('vera@exemplo.com')).id, '5511987652025', 'out', 'texto', 'a7_lembrete', 'robo', 'lembrete do dia 7', pg_temp.at('67 days 1 hour'));
create temp table t_v7 as select pg_temp.dec('5511987652025', 'text', 'não vi muita diferença 😔', 'desanimada', 'wamid.v7', '67 days 1 hour 10 min') j;
select pg_temp.ok((select j->>'chave' = 'dia7_fechamento' and j->>'novo_status' = 'ativo'
                     and j->'mensagens' = '["Ei, é normal sentir isso agora. O espelho é o último a mudar: primeiro o bumbum acorda, depois enche. Você fez 7 dias, mais do que a maioria. Bora pra semana 2 💚"]'::jsonb
                   from t_v7), '26) dia 7 (depois do a7): desanimada recebe o desanimada_d7, e o fechamento da semana conta');
insert into eb.acomp_log (acompanhamento_id, telefone, direcao, tipo, ramo, quem, texto, criado_em)
values ((pg_temp.ac('vera@exemplo.com')).id, '5511987652025', 'out', 'texto', 'a21_lembrete', 'robo', 'lembrete do dia 21', pg_temp.at('81 days 1 hour'));
create temp table t_v21 as select pg_temp.dec('5511987652025', 'text', 'não vi muita diferença 😔', 'desanimada', 'wamid.v21', '81 days 1 hour 10 min') j;
select pg_temp.ok((select j->>'chave' = 'dia21_fechamento' and j->>'novo_status' = 'concluido'
                     and j->'mensagens' = '["Ei, é normal sentir isso. O espelho é o último a mudar. Você fez 21 dias, mais do que quase todo mundo. Continua com o ritual no app, que o bumbum segue enchendo 💚"]'::jsonb
                   from t_v21) and (pg_temp.ac('vera@exemplo.com')).status = 'concluido', '26) dia 21: desanimada recebe o desanimada_d21 e conclui');
select pg_temp.ok(pg_temp.dec('5511987652025', 'text', 'e agora, como continuo?', 'pergunta', 'wamid.v22', '82 days 3 hours')->>'chave' = 'pos_d21',
                  '26) depois do fim: "e agora, como continuo?" → pos_d21');
select pg_temp.ok((select (j->>'handoff')::boolean and j->>'chave' = 'humano_equipe'
                   from (select pg_temp.dec('5511987652025', 'text', 'e depois disso, posso fazer com peso?', 'pergunta', 'wamid.v23', '82 days 4 hours') j) x),
                  '26) a pergunta seguinte (pos_d21 já foi): equipe');

do $$ begin raise notice 'ACOMPANHAMENTO: TODAS AS ASSERÇÕES OK'; end $$;
rollback;
