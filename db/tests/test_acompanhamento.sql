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
                     and j->'mensagens'->>2 = 'Recebi ✅ Amanhã é o seu dia 1. Te chamo amanhã 💚' and jsonb_array_length(j->'mensagens') = 3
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
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'tô desanimada', 'desanimada', 'wamid.b5b', '1 day 11 hours 13 min')->'mensagens'
                  = '["Ei, é normal sentir isso agora. O espelho é o último a mudar: primeiro o bumbum acorda, depois enche. Você já começou, e é isso que a maioria não faz. Amanhã eu te chamo de novo 💚"]'::jsonb,
                  '9) desanimada (1ª): texto de 23/12, sem contar dias');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'hoje não dá', 'nao_fez', 'wamid.b5c', '1 day 11 hours 13 min')->>'chave' = 'nao_vai_conseguir', '9) nao_fez → nao_vai_conseguir');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'vc é robô?', 'identidade', 'wamid.b6', '1 day 11 hours 14 min')->'mensagens'
                  = '["Sou a assistente da Bia, treinada no método dela 💚 E a equipe acompanha tudo comigo: quando precisa de uma pessoa, ela entra aqui na conversa."]'::jsonb, '9) identidade: assistente da Bia');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'asdf', 'outro', 'wamid.b7', '1 day 11 hours 15 min')->>'chave' = 'nao_entendeu_foto', '9) 1º não entendi (com a foto de hoje: pergunta onde sentiu)');
-- (2 min depois do 1º: um "não entendi" colado no anterior é mensagem picada, ver 27)
create temp table t_h as select pg_temp.dec('5511987652001', 'text', 'qwer', null, 'wamid.b8', '1 day 11 hours 17 min 10 sec') j;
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
-- dúvida genérica: pede para ela contar mais (23/12: não manda para o vídeo); a 2ª no mesmo dia → equipe
select pg_temp.ok((select j->>'chave' = 'pergunta' and j->'mensagens' = '["Me conta um pouquinho mais que eu te ajudo 💚"]'::jsonb
                   from (select pg_temp.dec('5511987652001', 'text', 'tenho uma dúvida', 'pergunta', 'wamid.b11b', '1 day 11 hours 21 min 30 sec') j) x), '9) dúvida → "me conta um pouquinho mais"');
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

-- 12) dia 7: fechamento só DEPOIS do lembrete a7; o dia 8 até as 12h ainda conta como 7; fechou → concluído
update eb.acompanhamento set lembretes = true where id = (pg_temp.ac('bruna@exemplo.com')).id;
select pg_temp.ok(pg_temp.dec('5511987652001', 'image', null, null, 'wamid.b17a', '7 days')->>'chave' = 'foto', '12) dia 7 antes do lembrete: foto normal, sem fechamento');
select pg_temp.entrada('5511987652001', 'wamid.b17', 'text', 'oi', '7 days 10 hours');
select pg_temp.tick('7 days 11 hours 1 min');
select pg_temp.ok((pg_temp.env('bruna@exemplo.com', 'a7_lembrete')).payload->'mensagens'->0->'text'->>'body'
                  = 'Dia 7! 🎉 Manda a foto de hoje do mesmo ângulo da do dia 0 e compara as duas: você nota alguma diferença?', '12) dia 7 especial (texto igual)');
select pg_temp.tick('7 days 23 hours');   -- dia 8, 09:00: ainda não encerra (ela treina à noite e responde de manhã)
select pg_temp.ok((pg_temp.ac('bruna@exemplo.com')).status = 'ativo', '12) dia 8 de manhã: ainda ativo');
create temp table t_f7 as select pg_temp.dec('5511987652001', 'image', null, null, 'wamid.b18', '7 days 23 hours 10 min') j;
select pg_temp.ok((select j->>'chave' = 'dia7_fechamento' and j->>'novo_status' = 'concluido' from t_f7)
                  and (pg_temp.ac('bruna@exemplo.com')).status = 'concluido' and eb.acomp_robo('5511987652001'), '12) fechamento na manhã do dia 8 e concluído (o robô ainda atende)');
select pg_temp.ok(exists (select 1 from eb.events e where e.name = 'acomp_dia7' and (e.props->>'contact_id')::bigint = (pg_temp.ac('bruna@exemplo.com')).contact_id),
                  '12) evento acomp_dia7 no fechamento');
-- depois do fechamento: a 1ª mensagem (o depoimento) recebe o "obrigada"; depois, só a caixa; dor/dúvida → equipe
select pg_temp.ok((select j->>'chave' = 'depoimento' and j->'mensagens' = '["Obrigada por dividir isso comigo, Bruna 🥹💚 Foi muito bom te acompanhar. O ritual e os seus bônus continuam no app pra sempre: https://escoladobumbum.com.br/app/"]'::jsonb
                   from (select pg_temp.dec('5511987652001', 'text', 'foi incrível, amei a semana', 'gostando', 'wamid.b19', '7 days 23 hours 15 min') j) x), '12) depoimento: obrigada');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'beijos', 'gostando', 'wamid.b19b', '7 days 23 hours 20 min')->>'motivo' = 'concluido', '12) depois do obrigada: só a caixa');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'posso fazer academia?', 'atividade', 'wamid.b19c', '7 days 23 hours 25 min')->>'chave' = 'atividade', '12) dúvida com resposta fixa depois do fim: responde');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'posso fazer à noite?', 'horario', 'wamid.b19c2', '7 days 23 hours 26 min')->>'chave' is distinct from 'horario',
                  '12) horário depois do fim: não responde "Hoje eu te chamo" (não há mais lembrete)');
select pg_temp.ok((select (j->>'handoff')::boolean and j->>'novo_status' = 'humano'
                   from (select pg_temp.dec('5511987652001', 'text', 'tô com dor nas costas', 'dor', 'wamid.b19d', '7 days 23 hours 30 min') j) x), '12) dor depois do fim: equipe');
create temp table t_dev12 as select eb.acomp_devolver('5511987652001') j;
select pg_temp.ok((select j->>'novo_status' = 'concluido' from t_dev12), '12) volta da equipe: concluído (teve o fechamento)');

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

-- 17) boas-vindas (UTILITY na Meta, 23/12): essencial como o lembrete (sai mesmo com o optout de marketing); só das 08:00 às 21:30;
--     até 3 dias depois do pagamento
select pg_temp.ok((select categoria = 'utility' and essencial from eb.wa_textos where chave = 'eb_acomp_boas_vindas')
                  and (select categoria = 'utility' and essencial from eb.wa_textos where chave = 'eb_acomp_lembrete'), '17) boas-vindas e lembrete: utilidade, essenciais');
insert into eb.wa_supressao (chave, canal, motivo) values ('5511987652013', 'whatsapp', 'optout');
select pg_temp.pedido('ac-nin-f', 'Nina Optout', 'nina@exemplo.com', '5511987652013', 'front', '5 hours');
select pg_temp.pedido('ac-nin-u', 'Nina Optout', 'nina@exemplo.com', '5511987652013', 'up', '5 hours');
select pg_temp.tick('5 hours 31 min');
select pg_temp.ok((pg_temp.env('nina@exemplo.com', 'a0_boas_vindas')).motivo is null and (pg_temp.env('nina@exemplo.com', 'a0_boas_vindas')).tipo = 'template'
                  and (pg_temp.env('nina@exemplo.com', 'a0_boas_vindas')).categoria = 'utility',
                  '17) optout de marketing ("Não quero receber" antes da compra): a boas-vindas (utilidade) sai');
-- "Parar lembretes" antes da boas-vindas: nada sai
select pg_temp.pedido('ac-qui-f', 'Quita Parou', 'quita@exemplo.com', '5511987652030', 'front', '5 hours');
select pg_temp.pedido('ac-qui-u', 'Quita Parou', 'quita@exemplo.com', '5511987652030', 'up', '5 hours');
update eb.acompanhamento set lembretes = false where id = (pg_temp.ac('quita@exemplo.com')).id;
select pg_temp.tick('5 hours 32 min');
select pg_temp.ok((pg_temp.env('quita@exemplo.com', 'a0_boas_vindas')).id is null, '17) "Parar lembretes": sem boas-vindas');
select pg_temp.pedido('ac-pau-f', 'Paula Tarde', 'paula@exemplo.com', '5511987652014', 'front', '1 hour 5 min');
select pg_temp.pedido('ac-pau-u', 'Paula Tarde', 'paula@exemplo.com', '5511987652014', 'up', '1 hour 5 min');
select pg_temp.tick('4 days 2 hours');
select pg_temp.ok((pg_temp.env('paula@exemplo.com', 'a0_boas_vindas')).motivo = 'atrasado', '17) mais de 3 dias depois do pagamento: pulado');
select pg_temp.pedido('ac-oli-f', 'Olivia Noite', 'olivia@exemplo.com', '5511987652015', 'front', '1 day 11 hours 45 min');
select pg_temp.pedido('ac-oli-u', 'Olivia Noite', 'olivia@exemplo.com', '5511987652015', 'up', '1 day 11 hours 45 min');   -- 21:45
select pg_temp.tick('1 day 12 hours 16 min');   -- 22:16
select pg_temp.ok((pg_temp.env('olivia@exemplo.com', 'a0_boas_vindas')).id is null, '17) pagou às 21h45: nada às 22h16 (depois das 21h30)');
select pg_temp.tick('2 days 1 min');   -- 10:01 do dia seguinte (mais de 3 h depois: ainda vale)
select pg_temp.ok((pg_temp.env('olivia@exemplo.com', 'a0_boas_vindas')).tipo = 'template' and (pg_temp.env('olivia@exemplo.com', 'a0_boas_vindas')).categoria = 'utility'
                  and (pg_temp.env('olivia@exemplo.com', 'a0_boas_vindas')).custo = eb.cfg('wa_custo_utilidade')::numeric,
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
-- digitou "parar" (gatilho sair da régua), aluna ativa: (23/12, dono) optout de marketing + lembretes desligados + vai ao robô como 'parar'
-- (responde o parar_lembretes, não o "Pronto. Não te mando mais mensagens por aqui.")
create temp table t_j10 as select pg_temp.entrada('5511987652011', 'wamid.j10', 'text', 'parar', '2 days 3 hours') j;
select pg_temp.ok(not (pg_temp.ac('jade@exemplo.com')).lembretes and exists (select 1 from eb.wa_supressao where chave = '5511987652011' and motivo = 'optout')
                  and (select j->'acomp'->>'ramo' = 'parar' and j->'acoes' = '[]'::jsonb from t_j10),
                  '18) "parar" digitado: optout de marketing, lembretes desligados, vai ao robô como parar (sem a resposta do "sair")');
select pg_temp.ok(pg_temp.dec('5511987652011', 'text', 'parar', 'parar', 'wamid.j10', '2 days 3 hours')->'mensagens'
                  = '["Combinado, paro os lembretes. Quando quiser falar comigo, é só mandar mensagem aqui 💚"]'::jsonb
              and pg_temp.dec('5511987652011', 'text', 'sair', null, 'wamid.j10s', '2 days 3 hours 1 min')->>'chave' = 'parar_lembretes',
                  '18) robô: "parar"/"sair" digitado (mesmo sem ramo) → parar_lembretes');
create temp table t_j10b as select pg_temp.dec('5511987652011', 'text', 'pode voltar a me lembrar', 'voltar_lembretes', 'wamid.j10b', '2 days 3 hours 5 min') j;
select pg_temp.ok((select j->>'chave' = 'voltar_lembretes' from t_j10b) and (pg_temp.ac('jade@exemplo.com')).lembretes
                  and exists (select 1 from eb.wa_supressao where chave = '5511987652011' and motivo = 'optout'),
                  '18) voltar_lembretes: lembretes de volta; o optout de marketing continua');
select pg_temp.ok((select (j->'acomp') is not null and j->'acomp'->'ramo' = 'null'::jsonb
                   from (select pg_temp.entrada('5511987652011', 'wamid.j10x', 'text', 'Parar lembretes', '2 days 3 hours 10 min') j) x),
                  '18) "Parar lembretes" digitado: vai ao robô');
select pg_temp.ok(pg_temp.dec('5511987652011', 'text', 'Parar lembretes', null, 'wamid.j10x', '2 days 3 hours 10 min')->>'chave' = 'parar_lembretes',
                  '18) robô: "Parar lembretes" (mesmo sem ramo) → parar_lembretes');
select pg_temp.ok(not (pg_temp.ac('jade@exemplo.com')).lembretes, '18) "Parar lembretes": lembretes desligados');
select pg_temp.dec('5511987652011', 'text', 'voltar lembretes', 'voltar_lembretes', 'wamid.j10c', '2 days 3 hours 15 min');
select pg_temp.ok((pg_temp.ac('jade@exemplo.com')).lembretes, '18) voltar de novo');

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
-- (23/12) e passa a ser downsell (sem Lanche da Cama / Manhã do Dia Importante)
select pg_temp.ok((select oferta = 'tfjsxbn' and pedido = 'ac-kel-d' from eb.acompanhamento where telefone = '5511987652012')
                  and pg_temp.dec('5511987652012', 'text', 'tem dieta?', 'dieta', 'wamid.k1', '5 hours 40 min')->'mensagens' @> '["Aqui a gente não passa dieta, viu? 💚 O foco é o ritual."]'::jsonb
                  and pg_temp.dec('5511987652012', 'text', 'cadê o lanche?', 'lanche', 'wamid.k2', '5 hours 41 min')->>'chave' = 'lanche_down'
                  and pg_temp.dec('5511987652012', 'text', 'tenho festa', 'festa', 'wamid.k3', '5 hours 42 min')->>'chave' = 'festa_down'
                  and (select oferta from eb.acompanhamento where telefone = '5511987652012') = 'tfjsxbn',
                  '19) upsell reembolsado com o downsell pago: robô trata como downsell (dieta_down, lanche_down, festa_down)');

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
                  = '["Pode sim 💚 O que importa é fazer todo dia. Amanhã eu te chamo de manhã, às 9h. Se quiser outro horário, me responde: manhã, almoço ou noite."]'::jsonb, '22) dúvida de horário no dia 0: horario_d0 ("Amanhã eu te chamo")');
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
                  and pg_temp.dec('5511987652020', 'text', 'oi', 'saudacao', 'wamid.m13b', '21 days 1 hour 8 min')->>'motivo' = 'ja_respondido'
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
-- "Não quero receber" (botão de uma régua de marketing) vindo da aluna: (23/12) só o optout de marketing, resposta de sempre, lembretes seguem
select pg_temp.ok((select not (j ? 'acomp') and j->'acoes'->0->'mensagens'->0->'text'->>'body' = 'Pronto. Não te mando mais mensagens por aqui.'
                   from (select pg_temp.entrada('5511987652020', 'wamid.m29', 'button', 'Não quero receber', '21 days 8 hours', 'sair:1') j) x)
                  and (pg_temp.ac('mia@exemplo.com')).lembretes, '22) "sair" de régua da aluna: optout de marketing, não vai ao robô');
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
                  = '["Recebi ✅ Hoje é o seu dia 1: daqui a pouco eu te chamo 💚"]'::jsonb, '22) foto do dia 0 depois da meia-noite (antes das 8h do lembrete): "hoje é o seu dia 1"');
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
                      = '["O Lanche da Cama é aquele presente de hoje à noite 🌙 Tá no app, na aba Bia: https://escoladobumbum.com.br/app/. É só uma receitinha de 2 minutos, se você quiser."]'::jsonb,
                  '22) downsell: dieta → "não passa dieta"; lanche → lanche_down (texto de 23/12)');
-- preencheu a ficha depois: o horário passa a valer sozinho (8h → 21h)
select pg_temp.ok(eb.acomp_horario((pg_temp.ac('nana@exemplo.com')).contact_id, 'nana@exemplo.com', (pg_temp.ac('nana@exemplo.com')).horario) = 'sem_ficha', '22) sem ficha: 8h');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'nana@exemplo.com', 'nome', 'Nana', 'objetivo', 'firme', 'horario', 'noite'));
select pg_temp.ok(eb.acomp_horario((pg_temp.ac('nana@exemplo.com')).contact_id, 'nana@exemplo.com', (pg_temp.ac('nana@exemplo.com')).horario) = 'noite', '22) ficha preenchida: segue a ficha');
-- festa no downsell (sem a Manhã do Dia Importante): festa_down
select pg_temp.ok((select j->>'chave' = 'festa_down'
                     and j->'mensagens' = '["Dia de festa tem roteiro 🎉 Se ainda não fez o ritual hoje, faz antes de se arrumar (na cama mesmo). E toda vez que levantar depois de muito tempo sentada, aperta o bumbum 5 vezes antes do primeiro passo. Vai arrasar!"]'::jsonb
                   from (select pg_temp.dec('5511987652021', 'text', 'tenho uma festa sábado, faço o quê?', 'festa', 'wamid.n6f', '27 days 0 hours 50 min') j) x)
                  and (pg_temp.ac('nana@exemplo.com')).falhas_entendimento = 0, '22) festa no downsell: festa_down');
-- dia 7 antes do lembrete a7 (aqui: antes das 21h): gostando de sempre (o gostando_d7 só depois do a7); desanimada do dia 7
select pg_temp.ok(pg_temp.dec('5511987652021', 'text', 'tô amando', 'gostando', 'wamid.n6', '27 days 1 hour')->'mensagens'
                  = '["Ahh que bom!! 🥰 É assim que começa. Continua que amanhã tem mais."]'::jsonb
              and pg_temp.dec('5511987652021', 'text', 'não vi mudança', 'desanimada', 'wamid.n7', '27 days 1 hour 1 min')->'mensagens'->>0
                  = 'Ei, é normal sentir isso agora. O espelho é o último a mudar: primeiro o bumbum acorda, depois enche. Você fez 7 dias, mais do que a maioria. Continua até o dia 21 💚',
                  '22) dia 7 antes do a7: gostando de sempre; desanimada_d7');
-- dia 8 depois das 12h, sem fechamento: 1ª mensagem → "acabou, o ritual e os bônus seguem no app" (1x); depois só a caixa; dúvida → equipe
create temp table t_n8 as select pg_temp.dec('5511987652021', 'text', 'oi', 'saudacao', 'wamid.n8', '28 days 3 hours') j;
select pg_temp.ok((select j->>'chave' = 'pos_d7' and j->>'novo_status' = 'concluido'
                     and j->'mensagens' = '["Oi, Nana! 💚 O seu acompanhamento comigo foi de 7 dias, mas o ritual segue no app: https://escoladobumbum.com.br/app/. Se bater dúvida de dor ou de saúde, me escreve que a equipe vê."]'::jsonb from t_n8),
                  '22) depois do dia 7: pos_d7 (texto de 23/12) 1x no dia');
select pg_temp.ok(pg_temp.dec('5511987652021', 'text', 'oi de novo', 'saudacao', 'wamid.n9', '28 days 4 hours')->>'motivo' = 'concluido'
                  and (pg_temp.dec('5511987652021', 'text', 'dá pra continuar? quanto custa?', 'pergunta', 'wamid.n10', '28 days 5 hours')->>'handoff')::boolean,
                  '22) depois: só a caixa; dúvida → equipe');
-- concluída há mais de 30 dias: o robô não atende mais (fluxo normal da caixa)
update eb.acompanhamento set status = 'concluido', inicio = now() - interval '40 days' where id = (pg_temp.ac('nana@exemplo.com')).id;
select pg_temp.ok(not eb.acomp_robo('5511987652021'), '22) concluída há mais de 30 dias: fora do robô');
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
-- Bruna (fechamento e "obrigada" no dia 8 de manhã): no dia 9, a 1ª mensagem recebe o "acabou, o ritual continua" 1x
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'bom dia bia! hoje faço sozinha?', 'saudacao', 'wamid.b30', '8 days 23 hours')->>'chave' = 'pos_d7'
                  and pg_temp.dec('5511987652001', 'image', null, null, 'wamid.b31', '9 days 11 hours')->>'motivo' = 'concluido', '22) dia 9: "acabou" 1x, depois a caixa');
-- 7 dias (a versão de 21 dias de 23/12 foi desfeita): roteiro e passos só até o dia 7
select pg_temp.ok(not exists (select 1 from eb.acomp_roteiro where chave in ('dia7_continuar', 'dia7_depoimento', 'dia14', 'dia21', 'dia21_fechamento', 'gostando_d21', 'desanimada_d21', 'pos_d21'))
                  and exists (select 1 from eb.acomp_roteiro where chave = 'pos_d7')
                  and (select count(*) from eb.wa_passos where regua = 'acompanhamento' and passo ~ '^a[0-9]+_lembrete$') = 7
                  and (select bool_and(template = 'eb_acomp_lembrete' and se_janela = 'sessao' and ignora_janela) from eb.wa_passos where regua = 'acompanhamento' and passo ~ '^a[0-9]+_lembrete$'),
                  '22) roteiro e passos de 7 dias (a1..a7), sem as linhas de 21 dias');
-- dia das respostas: só o dia 8 até as 12h conta como o dia anterior (7)
select pg_temp.ok(eb.acomp_dia_resp(pg_temp.at('2 hours'), pg_temp.at('8 days 1 hour')) = 7
                  and eb.acomp_dia_resp(pg_temp.at('2 hours'), pg_temp.at('8 days 3 hours')) = 8
                  and eb.acomp_dia_resp(pg_temp.at('2 hours'), pg_temp.at('3 days 1 hour')) = 3, '22) acomp_dia_resp: dia 8 de manhã = 7');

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

-- 26) Vera: no fechamento do dia 7, "não vi diferença 😔" recebe o desanimada_d7 (não o pedido de depoimento) e conclui igual;
--     depois do fim, "e agora, como continuo?" recebe o pos_d7 (1x), e a pergunta seguinte vai para a equipe
select pg_temp.pedido('ac-ver-f', 'Vera Dias', 'vera@exemplo.com', '5511987652025', 'front', '59 days 23 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'vera@exemplo.com', 'nome', 'Vera', 'objetivo', 'firme', 'horario', 'livre'));
select pg_temp.pedido('ac-ver-u', 'Vera Dias', 'vera@exemplo.com', '5511987652025', 'up', '60 days');
select pg_temp.ok(pg_temp.dec('5511987652025', 'text', 'oi', 'saudacao', 'wamid.v1', '60 days 1 hour')->>'chave' = 'd0', '26) Vera: dia 0');
insert into eb.acomp_log (acompanhamento_id, telefone, direcao, tipo, ramo, quem, texto, criado_em)
values ((pg_temp.ac('vera@exemplo.com')).id, '5511987652025', 'out', 'texto', 'a7_lembrete', 'robo', 'lembrete do dia 7', pg_temp.at('67 days 1 hour'));
create temp table t_v7 as select pg_temp.dec('5511987652025', 'text', 'não vi muita diferença 😔', 'desanimada', 'wamid.v7', '67 days 1 hour 10 min') j;
select pg_temp.ok((select j->>'chave' = 'dia7_fechamento' and j->>'novo_status' = 'concluido'
                     and j->'mensagens' = '["Ei, é normal sentir isso agora. O espelho é o último a mudar: primeiro o bumbum acorda, depois enche. Você fez 7 dias, mais do que a maioria. Continua até o dia 21 💚"]'::jsonb
                   from t_v7) and (pg_temp.ac('vera@exemplo.com')).status = 'concluido', '26) dia 7 (depois do a7): desanimada recebe o desanimada_d7 e conclui');
select pg_temp.ok(pg_temp.dec('5511987652025', 'text', 'e agora, como continuo?', 'pergunta', 'wamid.v22', '68 days 3 hours')->>'chave' = 'pos_d7',
                  '26) depois do fim: "e agora, como continuo?" → pos_d7');
select pg_temp.ok((select (j->>'handoff')::boolean and j->>'chave' = 'humano_equipe'
                   from (select pg_temp.dec('5511987652025', 'text', 'e depois disso, posso fazer com peso?', 'pergunta', 'wamid.v23', '68 days 4 hours') j) x),
                  '26) a pergunta seguinte (pos_d7 já foi): equipe');

-- 27) revisão de 23/12 (cada bloco falha na 005 anterior)
-- 27a) passagem para a equipe por saúde / dinheiro / dor NÃO volta sozinha em 24 h (a Bia mandou pausar); "não entendi" 2x volta
select pg_temp.pedido('ac-wan-f', 'Wanda Reis', 'wanda@exemplo.com', '5511987652031', 'front', '79 days 23 hours');
select pg_temp.pedido('ac-wan-u', 'Wanda Reis', 'wanda@exemplo.com', '5511987652031', 'up', '80 days');
select pg_temp.pedido('ac-xen-f', 'Xena Lopes', 'xena@exemplo.com', '5511987652032', 'front', '79 days 23 hours');
select pg_temp.pedido('ac-xen-u', 'Xena Lopes', 'xena@exemplo.com', '5511987652032', 'up', '80 days');
select pg_temp.pedido('ac-yar-f', 'Yara Melo', 'yara@exemplo.com', '5511987652033', 'front', '79 days 23 hours');
select pg_temp.pedido('ac-yar-u', 'Yara Melo', 'yara@exemplo.com', '5511987652033', 'up', '80 days');
select pg_temp.pedido('ac-zoe-f', 'Zoe Dantas', 'zoe@exemplo.com', '5511987652034', 'front', '79 days 23 hours');
select pg_temp.pedido('ac-zoe-u', 'Zoe Dantas', 'zoe@exemplo.com', '5511987652034', 'up', '80 days');
select pg_temp.dec('5511987652031', 'text', 'oi', 'saudacao', 'wamid.w1', '80 days 1 hour');
select pg_temp.dec('5511987652032', 'text', 'oi', 'saudacao', 'wamid.x1', '80 days 1 hour');
select pg_temp.dec('5511987652033', 'text', 'oi', 'saudacao', 'wamid.y1', '80 days 1 hour');
select pg_temp.dec('5511987652034', 'text', 'oi', 'saudacao', 'wamid.z1', '80 days 1 hour');
select pg_temp.ok((select (j->>'handoff')::boolean and j->>'humano_motivo' = 'saude'
                   from (select pg_temp.dec('5511987652031', 'text', 'tô grávida, posso continuar?', 'saude', 'wamid.w2', '81 days 1 hour') j) x)
              and (select (j->>'handoff')::boolean and j->>'humano_motivo' = 'reembolso'
                   from (select pg_temp.dec('5511987652032', 'text', 'quero meu dinheiro de volta', 'reembolso', 'wamid.x2', '81 days 1 hour') j) x)
              and (select (j->>'handoff')::boolean and j->>'humano_motivo' = 'dor'
                   from (select pg_temp.dec('5511987652034', 'image', 'meu joelho inchou', 'dor', 'wamid.z2', '81 days 1 hour') j) x),
                  '27a) saúde, reembolso e dor (legenda): equipe, com o motivo');
select pg_temp.ok((pg_temp.ac('wanda@exemplo.com')).humano_motivo = 'saude' and (pg_temp.ac('xena@exemplo.com')).humano_motivo = 'reembolso'
                  and (pg_temp.ac('zoe@exemplo.com')).humano_motivo = 'dor', '27a) motivo gravado na linha');
-- 27b) mensagem picada: 2 "não entendi" em 10 s → só a 1ª responde; não vai para a equipe
select pg_temp.ok(pg_temp.dec('5511987652033', 'text', 'Bia', 'nao_entendeu', 'wamid.y2', '82 days 1 hour')->>'chave' = 'nao_entendeu',
                  '27b) 1ª parte: "não entendi"');
create temp table t_y3 as select pg_temp.dec('5511987652033', 'text', 'uma coisa', 'nao_entendeu', 'wamid.y3', '82 days 1 hour 10 sec') j;
select pg_temp.ok((select not (j->>'responder')::boolean and j->>'motivo' = 'mensagem_picada' and not (j->>'handoff')::boolean from t_y3)
                  and (pg_temp.ac('yara@exemplo.com')).status = 'ativo' and (pg_temp.ac('yara@exemplo.com')).falhas_entendimento = 1,
                  '27b) 2ª parte 10 s depois: sem resposta, sem equipe, sem contar falha');
-- 27c) o contador zera quando muda o dia: o "não entendi" de ontem não soma com o de hoje
select pg_temp.ok((select j->>'chave' = 'nao_entendeu' and not (j->>'handoff')::boolean
                   from (select pg_temp.dec('5511987652033', 'text', 'hmm', 'nao_entendeu', 'wamid.y4', '83 days 1 hour') j) x)
                  and (pg_temp.ac('yara@exemplo.com')).falhas_entendimento = 1, '27c) dia seguinte: 1º "não entendi" do dia, sem equipe');
select pg_temp.ok((select (j->>'handoff')::boolean and j->>'humano_motivo' = 'nao_entendeu'
                   from (select pg_temp.dec('5511987652033', 'text', 'xyz', 'nao_entendeu', 'wamid.y5', '83 days 1 hour 5 min') j) x),
                  '27c) 2º no mesmo dia (5 min depois): equipe');
-- 24 h sem atendente: "não entendi" volta sozinha; saúde, reembolso e dor ficam com a equipe (alerta crítico 1x)
select pg_temp.tick('82 days 2 hours');
select pg_temp.tick('84 days 1 hour 6 min');
select pg_temp.ok((pg_temp.ac('yara@exemplo.com')).status = 'ativo' and (pg_temp.ac('yara@exemplo.com')).humano_motivo is null,
                  '27a) "não entendi" 2x: volta sozinha para o robô em 24 h');
select pg_temp.ok((pg_temp.ac('wanda@exemplo.com')).status = 'humano' and (pg_temp.ac('xena@exemplo.com')).status = 'humano'
                  and (pg_temp.ac('zoe@exemplo.com')).status = 'humano', '27a) saúde, reembolso e dor: NÃO voltam sozinhas (3 dias depois)');
select pg_temp.ok((select count(*) from eb.alerts where tipo = 'humano_sem_resposta' and severidade = 'critico' and detalhe like '%5511987652031 está com a equipe (saude)%') = 1
                  and (select count(*) from eb.alerts where tipo = 'humano_sem_resposta' and severidade = 'critico' and detalhe like '%5511987652032 está com a equipe (reembolso)%') = 1,
                  '27a) alerta crítico 1x por 24 h parada');
select pg_temp.ok(pg_temp.dec('5511987652031', 'text', 'oi?', 'saudacao', 'wamid.w3', '84 days 2 hours')->>'motivo' = 'humano', '27a) robô segue mudo');
create temp table t_w4 as select eb.acomp_devolver('5511987652031') j;
select pg_temp.ok((select j->>'novo_status' = 'ativo' from t_w4) and (pg_temp.ac('wanda@exemplo.com')).humano_motivo is null, '27a) só a equipe devolve (Chatwoot)');
select pg_temp.ok(eb.acomp_motivo_fixo('duvida') and eb.acomp_motivo_fixo('golpe_nao_comprou') and eb.acomp_motivo_fixo('cobranca')
                  and not eb.acomp_motivo_fixo('audio') and not eb.acomp_motivo_fixo('nao_entendeu') and not eb.acomp_motivo_fixo('pessoa')
                  and not eb.acomp_motivo_fixo(null), '27a) acomp_motivo_fixo');

-- 27d) boas-vindas e lembretes (régua acompanhamento) não derrubam o marketing da régua compra pelo espaçamento
select pg_temp.pedido('ac-ama-f', 'Amara Noite', 'amara@exemplo.com', '5511987652035', 'front', '84 days 12 hours');   -- 22:00
select pg_temp.pedido('ac-ama-d', 'Amara Noite', 'amara@exemplo.com', '5511987652035', 'down', '84 days 12 hours 5 min');
-- (wa_envios.criado_em é o relógio real; o espaçamento olha criado_em: aqui ele anda com o relógio simulado)
do $$ declare t interval := '84 days 12 hours 10 min'; begin
  while t <= '85 days 10 hours' loop
    perform pg_temp.tick(t);
    update eb.wa_envios set criado_em = pg_temp.at(t) where criado_em = now() and contact_id = (select contact_id from eb.contacts where email = 'amara@exemplo.com');
    t := t + interval '30 min';
  end loop; end $$;
select pg_temp.ok((pg_temp.env('amara@exemplo.com', 'a0_boas_vindas')).tipo = 'template', '27d) boas-vindas saiu (template)');
select pg_temp.ok((pg_temp.env('amara@exemplo.com', 'b2_plano')).status = 'dry_run' and (pg_temp.env('amara@exemplo.com', 'b2_plano')).motivo is null
                  and (pg_temp.env('amara@exemplo.com', 'b2_plano')).criado_em > (pg_temp.env('amara@exemplo.com', 'a0_boas_vindas')).criado_em,
                  '27d) b2_plano (marketing) sai 30 min depois da boas-vindas: a régua acompanhamento não conta no espaçamento');

-- 27e) dia 7 sem o lembrete a7 (ela tocou "Parar lembretes" / a7 pulado): a 1ª resposta do dia 7 depois do horário dela fecha
select pg_temp.pedido('ac-bet-f', 'Beta Sena', 'beta@exemplo.com', '5511987652036', 'front', '89 days 23 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'beta@exemplo.com', 'nome', 'Beta', 'objetivo', 'firme', 'horario', 'livre'));
select pg_temp.pedido('ac-bet-u', 'Beta Sena', 'beta@exemplo.com', '5511987652036', 'up', '90 days');
select pg_temp.pedido('ac-cid-f', 'Cida Paz', 'cida@exemplo.com', '5511987652037', 'front', '89 days 23 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'cida@exemplo.com', 'nome', 'Cida', 'objetivo', 'firme', 'horario', 'livre'));
select pg_temp.pedido('ac-cid-u', 'Cida Paz', 'cida@exemplo.com', '5511987652037', 'up', '90 days');
select pg_temp.pedido('ac-did-f', 'Dida Luz', 'dida@exemplo.com', '5511987652038', 'front', '89 days 23 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'dida@exemplo.com', 'nome', 'Dida', 'objetivo', 'firme', 'horario', 'livre'));
select pg_temp.pedido('ac-did-u', 'Dida Luz', 'dida@exemplo.com', '5511987652038', 'up', '90 days');
select pg_temp.dec('5511987652036', 'text', 'oi', 'saudacao', 'wamid.be1', '90 days 1 hour');
select pg_temp.dec('5511987652037', 'text', 'oi', 'saudacao', 'wamid.ci1', '90 days 1 hour');
select pg_temp.dec('5511987652038', 'text', 'oi', 'saudacao', 'wamid.di1', '90 days 1 hour');
select pg_temp.dec('5511987652036', 'button', 'acomp_parar:1', null, 'wamid.be2', '91 days 1 hour');   -- Beta: Parar lembretes
insert into eb.wa_envios (contact_id, regua, passo, ref, tipo, template, status, motivo, modo)   -- Cida: a7 pulado (n8n parado)
select (pg_temp.ac('cida@exemplo.com')).contact_id, 'acompanhamento', 'a7_lembrete', (pg_temp.ac('cida@exemplo.com')).id::text, 'nenhum', 'eb_acomp_lembrete', 'pulado', 'atrasado', 'dry_run';
-- dia 7 às 08:30 (antes das 09:00 dela): ainda não fecha
select pg_temp.ok(pg_temp.dec('5511987652036', 'image', null, null, 'wamid.be3', '96 days 22 hours 30 min')->>'chave' = 'foto', '27e) dia 7 antes do horário: foto normal');
select pg_temp.ok((select j->>'chave' = 'dia7_fechamento' and j->>'novo_status' = 'concluido'
                   from (select pg_temp.dec('5511987652036', 'text', 'fiz', 'fez', 'wamid.be4', '97 days 1 hour') j) x),
                  '27e) "Parar lembretes": a 1ª resposta do dia 7 depois do horário fecha');
select pg_temp.ok((select j->>'chave' = 'dia7_fechamento'
                   from (select pg_temp.dec('5511987652037', 'image', null, null, 'wamid.ci2', '97 days 1 hour') j) x), '27e) a7 pulado: fecha');
-- Dida: a7 ainda pode sair (dentro da tolerância de 3 h): regra de sempre, espera o a7
select pg_temp.ok(pg_temp.dec('5511987652038', 'image', null, null, 'wamid.di2', '97 days 1 hour')->>'chave' = 'foto', '27e) a7 ainda vem: não fecha antes dele');
select pg_temp.ok(pg_temp.dec('5511987652038', 'text', 'fiz', 'fez', 'wamid.di3', '97 days 3 hours 5 min')->>'chave' = 'dia7_fechamento',
                  '27e) a7 nunca saiu e passou da tolerância: fecha');

-- 27f) concluída que pede "voltar lembretes": pos_d7 (1x), não "Volto a te chamar"
select pg_temp.ok((select j->>'chave' = 'pos_d7' and j->'mensagens'->>0 like 'Oi, Beta! 💚 O seu acompanhamento comigo foi de 7 dias%'
                   from (select pg_temp.dec('5511987652036', 'text', 'pode voltar os lembretes', 'voltar_lembretes', 'wamid.be5', '98 days 3 hours') j) x),
                  '27f) concluída + voltar lembretes: pos_d7');
select pg_temp.ok(pg_temp.dec('5511987652036', 'text', 'voltar lembretes', 'voltar_lembretes', 'wamid.be6', '98 days 4 hours')->>'motivo' = 'concluido',
                  '27f) 2ª vez: só a caixa');

-- 27g) downsell da ficha: oferta do Sob Medida (site antigo, product acelerador) vista depois do lançamento continua com o downsell dele
update eb.config set valor = 'true' where chave = 'acomp_vendendo';
select pg_temp.pedido('ac-ele-f', 'Elen Velha', 'elen@exemplo.com', '5511987652039', 'front', '99 days 1 hour');
insert into eb.contact_visitors (contact_id, visitor_id) select contact_id, 'vis-elen-0001' from eb.contacts where email = 'elen@exemplo.com' on conflict do nothing;
update eb.orders set metodo = 'credit_card' where order_id = 'ac-ele-f';
-- (direto em eb.events: o ingest_events não aceita data no futuro do relógio real)
insert into eb.events (event_id, visitor_id, name, ts, page, props)
values ('ac-up-e', 'vis-elen-0001', 'upsell_offer_view', pg_temp.at('99 days 1 hour 10 min'), 'anamnese', jsonb_build_object('product', 'acelerador', 'page', 'anamnese', 'value', 67));
select pg_temp.tick('99 days 2 hours 41 min'); select pg_temp.tick('99 days 2 hours 47 min'); select pg_temp.tick('99 days 2 hours 53 min');
select pg_temp.ok((pg_temp.env('elen@exemplo.com', 'd1_downsell')).id is not null
                  and (pg_temp.env('elen@exemplo.com', 'd1_downsell')).template is distinct from 'eb_acomp_oferta'
                  and (pg_temp.env('elen@exemplo.com', 'd1_downsell')).oferta = 'downsell_acelerador', '27g) oferta acelerador: downsell do Sob Medida, não o do acompanhamento');

-- 27h) menores
select pg_temp.ok(not eb.acomp_registrar('5511987652033', null, 'texto', 'humano', 'x') and not eb.acomp_registrar('5511987652033', 'out', 'texto', null, 'x')
                  and eb.acomp_registrar('5511987652033', 'out', 'texto', 'humano', 'x'), '27h) acomp_registrar com direção/quem null: false');
insert into eb.wa_humano (telefone, ate, atualizado_em) values ('5511987652033', now() + interval '7 days' - interval '13 hours', now() - interval '13 hours')
on conflict (telefone) do update set ate = excluded.ate, atualizado_em = excluded.atualizado_em;
select pg_temp.ok(eb.wa_perfil('5511987652033')->'acompanhamento'->>'humano_manual' = 'false', '27h) wa_perfil: atendente há 13 h não é mais "humano" (12 h)');
update eb.wa_humano set ate = now() + interval '7 days' - interval '1 hour' where telefone = '5511987652033';
select pg_temp.ok(eb.wa_perfil('5511987652033')->'acompanhamento'->>'humano_manual' = 'true', '27h) wa_perfil: atendente há 1 h = humano');
delete from eb.wa_humano where telefone = '5511987652033';
select pg_temp.pedido('ac-fel-f', 'Fela Video', 'fela@exemplo.com', '5511987652040', 'front', '99 days 23 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'fela@exemplo.com', 'nome', 'Fela', 'objetivo', 'firme', 'horario', 'livre'));
select pg_temp.pedido('ac-fel-u', 'Fela Video', 'fela@exemplo.com', '5511987652040', 'up', '100 days');
select pg_temp.ok((select j->>'chave' = 'd0+video' and jsonb_array_length(j->'mensagens') = 3 and j->'mensagens'->>1 like 'Já li a sua ficha%'
                     and j->'mensagens'->>2 like 'Por aqui eu não consigo ver vídeo 🙈%' and j->>'novo_status' = 'ativo'
                   from (select pg_temp.dec('5511987652040', 'video', null, null, 'wamid.fe1', '100 days 1 hour') j) x),
                  '27h) vídeo como 1ª mensagem: boas-vindas + ficha + "não consigo ver vídeo" (não pede a foto como se nada tivesse chegado)');

-- 29) textos novos do robô aprovados pelo dono em 23/12 (noite)
-- Gina: upsell, ficha livre (09:00). Dia 0 = '110 days' + 1 h; dia 7 = '117 days'.
select pg_temp.pedido('ac-gin-f', 'Gina Prado', 'gina@exemplo.com', '5511987652041', 'front', '109 days 23 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'gina@exemplo.com', 'nome', 'Gina', 'objetivo', 'firme', 'horario', 'livre'));
select pg_temp.pedido('ac-gin-u', 'Gina Prado', 'gina@exemplo.com', '5511987652041', 'up', '110 days');
select pg_temp.pedido('ac-hil-d', 'Hilda Reis', 'hilda@exemplo.com', '5511987652042', 'down', '110 days');
select pg_temp.pedido('ac-ivy-f', 'Ivy Costa', 'ivy@exemplo.com', '5511987652043', 'front', '109 days 23 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'ivy@exemplo.com', 'nome', 'Ivy', 'objetivo', 'firme', 'horario', 'livre'));
select pg_temp.pedido('ac-ivy-u', 'Ivy Costa', 'ivy@exemplo.com', '5511987652043', 'up', '110 days');
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'oi', 'saudacao', 'wamid.g1', '110 days 1 hour')->>'chave' = 'd0'
              and pg_temp.dec('5511987652042', 'text', 'oi', 'saudacao', 'wamid.h1', '110 days 1 hour')->>'chave' = 'd0_sem_ficha'
              and pg_temp.dec('5511987652043', 'text', 'oi', 'saudacao', 'wamid.i1', '110 days 13 hours')->>'chave' = 'd0', '29) dia 0 de Gina, Hilda e Ivy');
-- 14) foto do dia 0 de madrugada (dia 1, 06:00, antes das 09:00 do lembrete): "Hoje é o seu dia 1" (upsell também)
select pg_temp.ok((select j->>'chave' = 'foto_d0_hoje' and j->'mensagens' = '["Recebi ✅ Hoje é o seu dia 1: daqui a pouco eu te chamo 💚"]'::jsonb
                   from (select pg_temp.dec('5511987652043', 'image', null, null, 'wamid.i2', '110 days 20 hours') j) x), '29.14) upsell: foto do dia 0 de madrugada');
-- 14) sem foto do dia 0, a 1ª foto do dia 1 DEPOIS do horário do lembrete (10:00 > 09:00) é a foto do dia 1, normal
select pg_temp.ok(pg_temp.dec('5511987652041', 'image', null, null, 'wamid.g2', '111 days')->>'chave' = 'foto', '29.14) depois do horário do lembrete do dia 1: foto normal');
-- 4) coxa: a 1ª como sempre; a 2ª no acompanhamento "Ainda na coxa?"
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'senti na coxa', 'coxa', 'wamid.g3', '111 days 1 hour')->>'chave' = 'coxa', '29.4) 1ª coxa');
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'coxa de novo 😩', 'coxa', 'wamid.g4', '112 days 1 hour')->'mensagens'
                  = '["Ainda na coxa? Vamos ajustar mais uma coisa 💪 Amanhã, além do calcanhar, aproxima um pouco os pés do bumbum e aperta o bumbum antes de subir, não só lá em cima. Me conta se mudou?"]'::jsonb,
                  '29.4) 2ª coxa: coxa_2');
-- 3) tecnica → "Vamos ver juntas"; a resposta seguinte cai no ramo de sempre
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'tô fazendo certo?', 'tecnica', 'wamid.g5', '112 days 2 hours')->'mensagens'
                  = '["Vamos ver juntas 💚 Quando você sobe na ponte, onde sente mais: no bumbum, na coxa ou na lombar? Pela sua resposta eu te digo o ajuste de amanhã."]'::jsonb
              and pg_temp.dec('5511987652041', 'text', 'no bumbum', 'bumbum', 'wamid.g6', '112 days 2 hours 1 min')->>'chave' = 'bumbum'
              and eb.acomp_ramo('tecnica') = 'tecnica' and eb.acomp_ramo('festa_comida') = 'festa_comida' and eb.acomp_ramo('acolher') = 'acolher',
                  '29.3) tecnica e a resposta seguinte');
-- 12) Plano Anti-Desistência: 2ª mensagem no upsell (nao_vai_conseguir, recomecar); downsell sem
select pg_temp.ok((select jsonb_array_length(j->'mensagens') = 2 and j->'mensagens'->>1 = 'E se bater vontade de largar, abre o seu Plano Anti-Desistência no app (aba Bia): ele é pra esse dia 💚'
                   from (select pg_temp.dec('5511987652041', 'text', 'hoje não vou conseguir', 'nao_fez', 'wamid.g7', '112 days 3 hours') j) x)
              and (select jsonb_array_length(j->'mensagens') = 2 and j->'mensagens'->>1 like 'E se bater vontade de largar%'
                   from (select pg_temp.dec('5511987652041', 'text', 'perdi ontem, recomeço?', 'recomecar', 'wamid.g8', '112 days 3 hours 5 min') j) x)
              and (select jsonb_array_length(j->'mensagens') = 1 and j->>'chave' = 'nao_vai_conseguir'
                   from (select pg_temp.dec('5511987652042', 'text', 'hoje não vou conseguir', 'nao_fez', 'wamid.h2', '112 days 3 hours') j) x),
                  '29.12) Plano Anti-Desistência só no upsell');
-- 6) gostando: dias 1–3 como sempre; dias 4–6 "que orgulho"
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'tô gostando', 'gostando', 'wamid.g9', '112 days 4 hours')->>'chave' = 'gostando'
              and pg_temp.dec('5511987652041', 'text', 'tô amando!', 'gostando', 'wamid.g10', '114 days 1 hour')->'mensagens'
                  = '["Ahh que orgulho!! 🥰 Você já passou da parte em que a maioria larga. Continua que amanhã tem mais."]'::jsonb, '29.6) gostando dia 2 e dia 4');
-- 7) acolher; 8) festa, festa_comida (up e down iguais), viagem, lombar_joelho
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'tá difícil, separei, obrigada por estar comigo', 'acolher', 'wamid.g11', '114 days 2 hours')->'mensagens'
                  = '["Obrigada por dividir isso comigo, Gina 💚 Que bom que esses 7 minutos estão sendo um momento seu. Eu tô aqui com você."]'::jsonb, '29.7) acolher');
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'tenho festa hoje', 'festa', 'wamid.g12', '114 days 3 hours')->'mensagens'
                  = '["Dia de festa tem roteiro 🎉 Se ainda não fez o ritual hoje, faz antes de se arrumar (na cama mesmo). E antes de se vestir, os 2 minutos de ativação da Manhã do Dia Importante, no seu app. Vai arrasar!"]'::jsonb
              and pg_temp.dec('5511987652041', 'text', 'na festa posso comer doce?', 'festa_comida', 'wamid.g13', '114 days 3 hours 1 min')->'mensagens'
                  = '["Aproveita a festa sem culpa 💚 Um dia de festa não apaga o seu esforço: o que conta é o ritual de amanhã de manhã, na cama, como sempre. Vai e se diverte!"]'::jsonb
              and pg_temp.dec('5511987652042', 'text', 'na festa posso beber?', 'festa_comida', 'wamid.h3', '114 days 3 hours 1 min')->>'chave' = 'festa_comida'
              and pg_temp.dec('5511987652041', 'text', 'vou viajar', 'viagem', 'wamid.g14', '114 days 3 hours 2 min')->'mensagens'
                  = '["Qualquer cama serve igualzinho 💚 Hotel, casa da mãe, sofá-cama… Se o colchão for muito mole, põe uma toalha dobrada embaixo do quadril. E faz no seu horário de sempre."]'::jsonb
              and pg_temp.dec('5511987652041', 'text', 'doeu um pouco o joelho', 'joelho', 'wamid.g15', '114 days 3 hours 3 min')->'mensagens'
                  = '["Obrigada por me contar 💚 Amanhã faz a ponte com os pés um pouco mais perto do bumbum e sobe só até onde ficar confortável. Se piorar, virar pontada ou não passar, para e me avisa."]'::jsonb,
                  '29.8) festa, festa_comida (up e down), viagem, lombar_joelho');
-- 5) desânimo: 1º acolhe; 2º em 24 h → equipe ("Eu li tudo, viu?"), motivo que volta sozinho
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'tô desanimada', 'desanimada', 'wamid.g16', '115 days 1 hour')->>'chave' = 'desanimada', '29.5) 1º desânimo');
select pg_temp.ok((select (j->>'handoff')::boolean and j->>'chave' = 'desanimada_equipe' and j->>'humano_motivo' = 'desanimada'
                     and j->'mensagens' = '["Eu li tudo, viu? 💚 Não é pra você fazer isso sozinha. Vou pedir pra alguém da equipe falar com você hoje."]'::jsonb
                   from (select pg_temp.dec('5511987652041', 'text', 'não sei se vou continuar', 'desanimada', 'wamid.g17', '115 days 2 hours') j) x)
                  and not eb.acomp_motivo_fixo('desanimada'), '29.5) 2º desânimo em 24 h: equipe, volta sozinha');
select eb.acomp_devolver('5511987652041');
-- 13) "oi??" depois do 💚 do dia: "Tô aqui"; no máximo 1x a cada 3 h
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'oi', 'saudacao', 'wamid.g18', '116 days 1 hour')->>'chave' = 'saudacao'
              and pg_temp.dec('5511987652041', 'text', 'oi', 'saudacao', 'wamid.g19', '116 days 1 hour 1 min')->>'chave' = 'ok'
              and pg_temp.dec('5511987652041', 'text', 'oi??', 'saudacao', 'wamid.g20', '116 days 1 hour 2 min')->'mensagens' = '["Tô aqui, Gina 💚 Me conta, o que você precisa?"]'::jsonb
              and pg_temp.dec('5511987652041', 'text', 'oi???', 'saudacao', 'wamid.g21', '116 days 1 hour 3 min')->>'motivo' = 'ja_respondido'
              and pg_temp.dec('5511987652041', 'text', 'oi', 'saudacao', 'wamid.g21b', '116 days 1 hour 4 min')->>'motivo' = 'ja_respondido',
                  '29.13) "oi??": Tô aqui (1x em 3 h); "oi" sem ? continua quieto');
-- 9) horário: texto com o horário dela; "noite" logo depois troca o horário (vale amanhã) e confirma; a 2ª pergunta no dia vira pergunta
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'posso fazer em outro horário?', 'horario', 'wamid.g22', '116 days 2 hours')->'mensagens'
                  = '["Pode sim 💚 O que importa é fazer todo dia. Hoje eu te chamo de manhã, às 9h. Se quiser outro horário, me responde: manhã, almoço ou noite."]'::jsonb,
                  '29.9) horario: texto com o rótulo do horário dela');
create temp table t_g23 as select pg_temp.dec('5511987652041', 'text', 'à noite', 'ok', 'wamid.g23', '116 days 2 hours 1 min') j;
select pg_temp.ok((select j->>'chave' = 'horario_ok' and j->'mensagens' = '["Combinado 💚 A partir de amanhã eu te chamo à noite, às 21h."]'::jsonb from t_g23)
                  and (pg_temp.ac('gina@exemplo.com')).horario_chat = 'noite' and (pg_temp.ac('gina@exemplo.com')).horario_ant = 'livre',
                  '29.9) "à noite" logo depois: grava o horário novo e confirma');
select pg_temp.ok(eb.acomp_horario_vigente(a.contact_id, 'gina@exemplo.com', a.horario, a.horario_chat, a.horario_chat_em, a.horario_ant, pg_temp.at('116 days 10 hours')) = 'livre'
                  and eb.acomp_horario_vigente(a.contact_id, 'gina@exemplo.com', a.horario, a.horario_chat, a.horario_chat_em, a.horario_ant, pg_temp.at('117 days')) = 'noite'
                  , '29.9) o horário novo vale a partir de amanhã') from pg_temp.ac('gina@exemplo.com') a;
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'e posso fazer de tarde?', 'horario', 'wamid.g24', '116 days 2 hours 5 min')->>'chave' = 'pergunta'
              and pg_temp.dec('5511987652041', 'text', 'noite', 'ok', 'wamid.g24b', '116 days 2 hours 6 min')->>'chave' is distinct from 'horario_ok',
                  '29.9) 2ª pergunta de horário no dia: segue como pergunta (e "noite" depois dela não troca nada)');
-- o lembrete do dia 7 sai no horário novo (21:00), não às 09:00
select pg_temp.tick('117 days 0 hours 1 min');
select pg_temp.ok((pg_temp.env('gina@exemplo.com', 'a7_lembrete')).id is null, '29.9) dia 7 às 10:01: o lembrete não sai mais às 9h');
select pg_temp.tick('117 days 11 hours 1 min');
select pg_temp.ok((pg_temp.env('gina@exemplo.com', 'a7_lembrete')).id is not null, '29.9) dia 7 às 21:01: lembrete no horário novo');
-- 11) dia 7 depois do a7: câimbra → resposta da câimbra + "E hoje fecha a sua semana 🎉…" (3 mensagens) e conclui
create temp table t_g25 as select pg_temp.dec('5511987652041', 'text', 'deu câimbra hoje', 'caimbra', 'wamid.g25', '117 days 11 hours 10 min') j;
select pg_temp.ok((select j->>'chave' = 'dia7_fechamento' and j->>'novo_status' = 'concluido' and jsonb_array_length(j->'mensagens') = 3
                     and j->'mensagens'->>0 like 'Ai, câimbra é chata né?%'
                     and j->'mensagens'->>2 = 'E hoje fecha a sua semana 🎉 Me conta em uma frase como foi? (Se você deixar, vira depoimento.)' from t_g25)
                  and (pg_temp.ac('gina@exemplo.com')).status = 'concluido', '29.11) dia 7 + câimbra: resposta + fechamento (conta como fechamento)');
-- 1) depois do fim: foto → pos_d7 (não o depoimento); de novo no mesmo dia → caixa; outro dia, botão "Fiz" → pos_d7; relato → depoimento
select pg_temp.ok((select j->>'chave' = 'pos_d7'
                     and j->'mensagens' = '["Oi, Gina! 💚 O seu acompanhamento comigo foi de 7 dias, mas o ritual segue no app: https://escoladobumbum.com.br/app/. Se bater dúvida de dor ou de saúde, me escreve que a equipe vê."]'::jsonb
                   from (select pg_temp.dec('5511987652041', 'image', null, null, 'wamid.g26', '117 days 11 hours 20 min') j) x), '29.1) foto depois do fechamento: pos_d7');
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'bom dia', 'saudacao', 'wamid.g27', '117 days 11 hours 30 min')->>'motivo' = 'concluido', '29.1) 2ª no mesmo dia: caixa');
select pg_temp.ok(pg_temp.dec('5511987652041', 'button', 'acomp_fiz:1', null, 'wamid.g28', '118 days 3 hours')->>'chave' = 'pos_d7', '29.1) outro dia, "Fiz": pos_d7 de novo (1x por dia)');
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'foi uma semana incrível, obrigada por tudo', 'gostando', 'wamid.g29', '118 days 3 hours 10 min')->>'chave' = 'depoimento'
              and pg_temp.dec('5511987652041', 'text', 'bom dia', 'saudacao', 'wamid.g30', '119 days 1 hour')->>'chave' = 'pos_d7',
                  '29.1) relato depois do fim: depoimento; no outro dia "bom dia" → pos_d7');
select pg_temp.ok(pg_temp.dec('5511987652041', 'text', 'oi', 'saudacao', 'wamid.g31', '119 days 2 hours')->>'motivo' = 'concluido', '29.1) e depois, a caixa');

-- 30) decisões do dono (23/12): horario_d0, horario_ok aprovado, "parar"/"sair" digitado
-- Jana: dia 0, pergunta de horário → horario_d0; "almoço" logo depois troca o horário (vale amanhã) e confirma
select pg_temp.pedido('ac-jan-f', 'Jana Rios', 'jana@exemplo.com', '5511987652044', 'front', '119 days 23 hours');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'jana@exemplo.com', 'nome', 'Jana', 'objetivo', 'firme', 'horario', 'livre'));
select pg_temp.pedido('ac-jan-u', 'Jana Rios', 'jana@exemplo.com', '5511987652044', 'up', '120 days');
select pg_temp.dec('5511987652044', 'text', 'oi', 'saudacao', 'wamid.ja1', '120 days 1 hour');
select pg_temp.ok((select j->>'chave' = 'horario_d0'
                     and j->'mensagens' = '["Pode sim 💚 O que importa é fazer todo dia. Amanhã eu te chamo de manhã, às 9h. Se quiser outro horário, me responde: manhã, almoço ou noite."]'::jsonb
                   from (select pg_temp.dec('5511987652044', 'text', 'posso fazer no almoço?', 'horario', 'wamid.ja2', '120 days 1 hour 5 min') j) x),
                  '30) dia 0: horario_d0');
select pg_temp.ok((select j->>'chave' = 'horario_ok' and j->'mensagens' = '["Combinado 💚 A partir de amanhã eu te chamo na hora do almoço, ao meio-dia."]'::jsonb
                   from (select pg_temp.dec('5511987652044', 'text', 'almoço', 'ok', 'wamid.ja3', '120 days 1 hour 6 min') j) x),
                  '30) depois do horario_d0, "almoço" troca o horário e confirma');
select pg_temp.ok((pg_temp.ac('jana@exemplo.com')).horario_chat = 'almoco'
                  and (select obs not like '%PENDENTE%' from eb.acomp_roteiro where chave = 'horario_ok'), '30) horário gravado; horario_ok aprovado');
-- Kira: aguardando (pagou, não escreveu) digita "sair": optout + lembretes desligados (sem boas-vindas) + parar_lembretes, sem começar o dia 0
select pg_temp.pedido('ac-kir-u', 'Kira Sol', 'kira@exemplo.com', '5511987652045', 'up', '120 days');
create temp table t_k1 as select pg_temp.entrada('5511987652045', 'wamid.k1x', 'text', 'Sair', '120 days 10 min') j;
select pg_temp.ok((select j->'acomp'->>'ramo' = 'parar' and j->'acoes' = '[]'::jsonb from t_k1) and not (pg_temp.ac('kira@exemplo.com')).lembretes
                  and exists (select 1 from eb.wa_supressao where chave = '5511987652045' and motivo = 'optout'), '30) aguardando + "Sair": optout e lembretes desligados');
select pg_temp.ok(pg_temp.dec('5511987652045', 'text', 'Sair', 'parar', 'wamid.k1x', '120 days 10 min')->>'chave' = 'parar_lembretes', '30) robô: parar_lembretes');
select pg_temp.ok((pg_temp.ac('kira@exemplo.com')).status = 'aguardando', '30) não começa o dia 0');
-- botão "Não quero receber" (payload sair:<envio>) de outra régua, aluna ativa (Jana): só o marketing, como antes
select pg_temp.ok((select not (j ? 'acomp') and j->'acoes'->0->'mensagens'->0->'text'->>'body' = 'Pronto. Não te mando mais mensagens por aqui.'
                   from (select pg_temp.entrada('5511987652044', 'wamid.ja4', 'button', 'Não quero receber', '120 days 2 hours', 'sair:1') j) x)
                  and (pg_temp.ac('jana@exemplo.com')).lembretes, '30) botão "Não quero receber" do marketing: só o marketing; lembretes seguem');
-- concluída (Bruna) digita "sair": o "sair" de sempre (não vai ao robô)
select pg_temp.ok((pg_temp.ac('bruna@exemplo.com')).status = 'concluido'
                  and (select not (j ? 'acomp') and j->'acoes'->0->'mensagens'->0->'text'->>'body' = 'Pronto. Não te mando mais mensagens por aqui.'
                       from (select pg_temp.entrada('5511987652001', 'wamid.bz1', 'text', 'sair', '120 days 3 hours') j) x),
                  '30) concluída + "sair": o "sair" de sempre');

do $$ begin raise notice 'ACOMPANHAMENTO: TODAS AS ASSERÇÕES OK'; end $$;
rollback;

-- 28) produção: 001 → 004 já com pedidos do produto novo (compra de teste antes da 005: entram pelo nome como 'acelerador', o Sob Medida),
--     depois SÓ a 005, 2x. Banco próprio (o runtests reaplica a 001 depois da 005, e a reclassificação "produto pelo id" da 001 esconderia o erro).
\set db_suite :DBNAME
drop database if exists eb_teste_pre005;
create database eb_teste_pre005;
\connect eb_teste_pre005
set client_min_messages = warning;
\o /dev/null
\ir ../migrations/001_eb.sql
\ir ../migrations/002_dash.sql
\ir ../migrations/003_recuperacao.sql
\ir ../migrations/004_anamnese.sql
update eb.config set valor = 'segredo-teste' where chave = 'cakto_secret';
select eb.ingest_cakto(jsonb_build_object('secret', 'segredo-teste', 'event', 'purchase_approved', 'data', jsonb_build_object('id', 'pre-up',
  'customer', jsonb_build_object('name', 'Dona Teste', 'email', 'dona@exemplo.com', 'phone', '5511987659999'),
  'offer', jsonb_build_object('id', 'qtkoksn', 'price', 97), 'offer_type', 'upsell',
  'product', jsonb_build_object('id', '8a20c2b8-1fbb-4fab-af35-942ae815e624', 'name', 'Acelerador Bumbum Cheio'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 97, 'createdAt', '2026-12-22T15:00:00Z', 'paidAt', '2026-12-22T15:00:00Z')));
select eb.ingest_cakto(jsonb_build_object('secret', 'segredo-teste', 'event', 'purchase_approved', 'data', jsonb_build_object('id', 'pre-down',
  'customer', jsonb_build_object('name', 'Dona Teste', 'email', 'dona@exemplo.com', 'phone', '5511987659999'),
  'offer', jsonb_build_object('id', 'tfjsxbn', 'price', 47), 'offer_type', 'downsell',
  'product', jsonb_build_object('id', '8a20c2b8-1fbb-4fab-af35-942ae815e624', 'name', 'Acelerador Bumbum Cheio'),
  'status', 'paid', 'paymentMethod', 'pix', 'amount', 47, 'createdAt', '2026-12-22T15:10:00Z', 'paidAt', '2026-12-22T15:10:00Z')));
\o
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FALHOU: %', msg; end if; end $$;
select pg_temp.ok((select string_agg(order_id || '=' || produto, ',' order by order_id) from eb.orders) = 'pre-down=acelerador,pre-up=acelerador',
                  '28) antes da 005: o produto novo entra como acelerador (o erro que a 005 precisa corrigir)');
\o /dev/null
\ir ../migrations/005_acompanhamento.sql
\o
select pg_temp.ok((select string_agg(order_id || '=' || produto, ',' order by order_id) from eb.orders) = 'pre-down=acompanhamento,pre-up=acomp'
                  and eb.acomp_produtos('dona@exemplo.com') = '{acomp}'
                  and not exists (select 1 from eb.acompanhamento), '28) 005 sobre 001–004 com pedidos: upsell → acomp, downsell → acompanhamento (sem criar acompanhamento)');
\o /dev/null
\ir ../migrations/005_acompanhamento.sql
\o
select pg_temp.ok((select string_agg(order_id || '=' || produto, ',' order by order_id) from eb.orders) = 'pre-down=acompanhamento,pre-up=acomp',
                  '28) 005 reaplicada: continua certo (idempotente)');
\connect :db_suite
drop database eb_teste_pre005;
do $$ begin raise notice 'ACOMPANHAMENTO 28 (banco 001→004 + pedidos → 005): OK'; end $$;
