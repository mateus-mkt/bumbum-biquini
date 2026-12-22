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
-- pedido: tipo front | up (4dks4u3) | down (x7tv2b3) | sob (Sob Medida, 46iuyhf) | lista (lista por outra oferta)
create or replace function pg_temp.pedido(p_id text, p_nome text, p_email text, p_tel text, p_tipo text, p_quando interval, p_status text default 'paid') returns jsonb language sql as $$
  select (pg_temp.cakto(case p_status when 'paid' then 'purchase_approved' when 'refunded' then 'refund' else p_status end, jsonb_build_object('id', p_id,
    'customer', jsonb_build_object('name', p_nome, 'email', p_email, 'phone', p_tel),
    'offer', jsonb_build_object('id', case p_tipo when 'front' then '6qqyuyb' when 'up' then '4dks4u3' when 'down' then 'x7tv2b3' when 'sob' then '46iuyhf' else 'zzlista' end,
                                'price', case p_tipo when 'front' then 37 when 'up' then 97 when 'down' then 47 else 67 end),
    'offer_type', case p_tipo when 'front' then 'main' when 'down' then 'downsell' else 'upsell' end,
    'product', jsonb_build_object('id', case p_tipo when 'front' then '307c4f62-5de7-4575-b01e-a0a437c0dc6c' when 'up' then 'b1b5c306-eea0-4e62-abba-77f2e6699758'
                                   when 'sob' then 'b1b5c306-eea0-4e62-abba-77f2e6699758' else 'cce22fa8-a216-48a3-b8f7-3fdc35ff4640' end),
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

-- 1) desligado (acomp_desde vazio): a compra do 4dks4u3 / x7tv2b3 não cria acompanhamento nem dá o slug
select pg_temp.pedido('ac-ana-f', 'Ana Antes', 'ana@exemplo.com', '5511987652008', 'front', '-1 day');
select pg_temp.pedido('ac-ana-u', 'Ana Antes', 'ana@exemplo.com', '5511987652008', 'up', '-1 day');
select pg_temp.pedido('ac-ivo-d', 'Ivone Antes', 'ivone@exemplo.com', '5511987652010', 'down', '-1 day');
select pg_temp.ok((select count(*) from eb.acompanhamento) = 0 and not eb.tem_acompanhamento('ana@exemplo.com')
                  and eb.acomp_produtos('ivone@exemplo.com') = '{}', '1) desligado: nenhum acompanhamento');
select pg_temp.ok(not (eb.wa_perfil('5511987652008')->'produtos' ? 'acompanhamento') and eb.wa_perfil('5511987652008')->'acompanhamento' = 'null'::jsonb,
                  '1) desligado: wa_perfil sem o slug');
select pg_temp.ok(eb.acomp_desde() is null and not eb.acomp_robo('5511987652008'), '1) desligado: robô não age');

-- 2) lançamento: acomp_lancar liga e renomeia os produtos (só rótulo). Corte simulado em b0.
select eb.acomp_lancar();
update eb.config set valor = pg_temp.iso('0 min') where chave = 'acomp_desde';
select pg_temp.ok((select nome from eb.produtos where slug = 'acelerador') = 'Acelerador Bumbum Cheio'
                  and (select nome from eb.produtos where slug = 'lista') = 'Acompanhamento com a Bia', '2) produtos renomeados');
select pg_temp.ok(not eb.tem_acompanhamento('ana@exemplo.com') and eb.acomp_produtos('ivone@exemplo.com') = '{}'
                  and (select count(*) from eb.acompanhamento) = 0, '2) compras das 2 ofertas ANTES do lançamento não contam');
-- pedido antigo reprocessado depois do lançamento (webhook de reembolso, conciliação) também não cria
select pg_temp.pedido('ac-ana-u', 'Ana Antes', 'ana@exemplo.com', '5511987652008', 'up', '-1 day', 'refunded');
select pg_temp.pedido('ac-ana-u2', 'Ana Antes', 'ana@exemplo.com', '5511987652008', 'up', '-2 days');
select pg_temp.ok((pg_temp.ac('ana@exemplo.com')).id is null, '2) pedido antigo reprocessado: continua sem acompanhamento');
select pg_temp.pedido('ac-old-s', 'Olga Sob', 'olga@exemplo.com', '5511987652009', 'sob', '5 min');
select pg_temp.pedido('ac-old-l', 'Olga Sob', 'olga@exemplo.com', '5511987652009', 'lista', '6 min');
select pg_temp.ok((pg_temp.ac('olga@exemplo.com')).id is null and not eb.tem_acompanhamento('olga@exemplo.com'),
                  '2) Sob Medida (46iuyhf) e lista por outra oferta, depois do lançamento: não viram acompanhamento');
select pg_temp.ok((eb.wa_perfil('5511987652009')->'produtos') = '["acelerador", "lista"]'::jsonb, '2) e continuam com os produtos de sempre');

-- 3) upsell pago depois do lançamento → acompanhamento aguardando, horário da ficha
select pg_temp.pedido('ac-bru-f', 'Bruna Lima', 'bruna@exemplo.com', '5511987652001', 'front', '10 min');
select eb.ingest_form(jsonb_build_object('tipo', 'anamnese', 'email', 'bruna@exemplo.com', 'nome', 'Bruna', 'pedido', 'ac-bru-f',
       'objetivo', 'firme', 'horario', 'noite'));
select pg_temp.pedido('ac-bru-u', 'Bruna Lima', 'bruna@exemplo.com', '5511987652001', 'up', '30 min');
select pg_temp.ok((pg_temp.ac('bruna@exemplo.com')).status = 'aguardando' and (pg_temp.ac('bruna@exemplo.com')).horario = 'noite'
                  and (pg_temp.ac('bruna@exemplo.com')).oferta = '4dks4u3' and (pg_temp.ac('bruna@exemplo.com')).telefone = '5511987652001',
                  '3) upsell pago: aguardando, horário noite');
select pg_temp.ok(eb.tem_acompanhamento('BRUNA@exemplo.com') and eb.acomp_produtos('bruna@exemplo.com') = '{acomp}'
                  and eb.wa_tem((pg_temp.ac('bruna@exemplo.com')).contact_id, 'bruna@exemplo.com', '{acompanhamento}'), '3) acomp_produtos = {acomp}, tem e wa_tem');
-- número sem o 9 (12 dígitos, como o wa_id da Meta às vezes chega)
select pg_temp.ok(eb.wa_perfil('551187652001')->'produtos' = '["acelerador", "acompanhamento", "front"]'::jsonb
                  and (eb.wa_perfil('551187652001')->>'comprador')::boolean
                  and eb.wa_perfil('551187652001')->'acompanhamento'->>'status' = 'aguardando'
                  and (eb.wa_perfil('551187652001')->'acompanhamento'->>'robo')::boolean, '3) wa_perfil pelas 2 variantes do número');
select pg_temp.ok(eb.acomp_hora('noite') = '21:00' and eb.acomp_hora('acordar') = '06:30' and eb.acomp_hora('almoco') = '12:00'
                  and eb.acomp_hora('livre') = '09:00' and eb.acomp_hora(null) = '09:00' and eb.acomp_hora('xyz') = '09:00', '3) horários do lembrete');

-- 4) downsell (produto da antiga lista) → só 'acompanhamento', nunca 'lista'
select pg_temp.pedido('ac-car-f', 'Carla Souza', 'carla@exemplo.com', '5511987652002', 'front', '35 min');
select pg_temp.pedido('ac-car-d', 'Carla Souza', 'carla@exemplo.com', '5511987652002', 'down', '40 min');
select pg_temp.ok(eb.wa_perfil('5511987652002')->'produtos' = '["acompanhamento", "front"]'::jsonb and (pg_temp.ac('carla@exemplo.com')).oferta = 'x7tv2b3'
                  and eb.acomp_produtos('carla@exemplo.com') = '{acompanhamento}', '4) downsell: produtos [acompanhamento, front]');
select pg_temp.ok(eb.wa_perfil('5511999990000')->>'comprador' = 'false' and eb.wa_perfil('5511999990000')->'acompanhamento' = 'null'::jsonb
                  and eb.wa_perfil(null)->>'comprador' = 'false', '4) número desconhecido');

-- 5) entrada: aluna do acompanhamento → `acomp`, sem resposta automática, vai à caixa; compradora comum continua igual
select pg_temp.pedido('ac-dor-f', 'Dora Front', 'dora@exemplo.com', '5511987652003', 'front', '45 min');
create temp table t_in as select pg_temp.entrada('5511987652001', 'wamid.b1', 'text', 'Oi Bia, quero começar meu acompanhamento', '2 hours') j;
select pg_temp.ok((select j->'acomp' = jsonb_build_object('telefone', '5511987652001', 'tipo', 'text', 'texto', 'Oi Bia, quero começar meu acompanhamento',
                     'payload', null, 'wamid', 'wamid.b1') and (j->>'repassar')::boolean and j->'acoes' = '[]'::jsonb from t_in), '5) wa_entrada devolve acomp e repassa');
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
-- 7b) a 1ª coisa é a foto (Carla, sem ficha): boas-vindas + ficha + "recebi"
select pg_temp.ok((select j->'mensagens'->>0 like 'Oii, Carla!%' and j->'mensagens'->>1 like '%o seu melhor horário é de manhã, às 9h.%'
                     and j->'mensagens'->>2 like 'Recebi ✅%' and jsonb_array_length(j->'mensagens') = 3
                   from (select pg_temp.dec('5511987652002', 'image', null, null, 'wamid.c1', '3 hours') j) x), '7b) começou pela foto');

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
-- Carla (sem ficha → 09:00): às 21h o lembrete do dia 1 já passou da tolerância (3 h) → pulado, nada fora de hora
select pg_temp.ok((pg_temp.env('carla@exemplo.com', 'a1_lembrete')).motivo = 'atrasado', '8) Carla (09:00) às 21h: atrasado');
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
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'asdf', 'outro', 'wamid.b7', '1 day 11 hours 15 min')->>'chave' = 'nao_entendeu', '9) 1º não entendi');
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
select pg_temp.ok(pg_temp.dec('5511987652001', 'button', 'Preciso de ajuda', null, 'wamid.b11', '1 day 11 hours 21 min')->>'novo_status' = 'humano', '9) Preciso de ajuda → equipe');
select eb.acomp_devolver('5511987652001');
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'tenho uma dúvida', 'duvida', 'wamid.b11b', '1 day 11 hours 21 min')->>'novo_status' = 'humano', '9) dúvida → equipe');
select eb.acomp_devolver('5511987652001');
-- atendente chamou à mão (wa_humano): o robô fica mudo mesmo com status ativo
insert into eb.wa_humano (telefone, ate) values ('5511987652001', pg_temp.at('2 days'));
select pg_temp.ok(pg_temp.dec('5511987652001', 'text', 'oi', 'gostando', 'wamid.b12', '1 day 11 hours 22 min')->>'motivo' = 'humano_manual', '9) wa_humano: mudo');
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

-- 12) dia 7: lembrete especial, fechamento na 1ª resposta, depois volta ao normal; dia 8 encerra
update eb.acompanhamento set lembretes = true where id = (pg_temp.ac('bruna@exemplo.com')).id;
select pg_temp.entrada('5511987652001', 'wamid.b17', 'text', 'oi', '7 days 10 hours');
select pg_temp.tick('7 days 11 hours 1 min');
select pg_temp.ok((pg_temp.env('bruna@exemplo.com', 'a7_lembrete')).payload->'mensagens'->0->'text'->>'body' like 'Dia 7! 🎉%', '12) dia 7 especial');
select pg_temp.ok(pg_temp.dec('5511987652001', 'image', null, null, 'wamid.b18', '7 days 11 hours 10 min')->>'chave' = 'dia7_fechamento', '12) fechamento do dia 7');
select pg_temp.ok(pg_temp.dec('5511987652001', 'image', null, null, 'wamid.b19', '7 days 11 hours 11 min')->>'chave' = 'foto', '12) só 1 fechamento');
select pg_temp.tick('8 days 11 hours 1 min');
select pg_temp.ok((pg_temp.ac('bruna@exemplo.com')).status = 'concluido' and not eb.acomp_robo('5511987652001'), '12) dia 8: concluído');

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
    'visitor_id', 'vis-fabi-0001', 'page', 'anamnese', 'attribution', '{}'::jsonb, 'props', jsonb_build_object('product', 'acelerador', 'page', 'anamnese', 'value', 97))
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
    'visitor_id', 'vis-gabi-0001', 'page', 'anamnese', 'attribution', '{}'::jsonb, 'props', jsonb_build_object('product', 'bia', 'page', 'anamnese', 'value', 47)),
  jsonb_build_object('event_id', 'ac-dw-h', 'name', 'downsell_offer_view', 'ts', extract(epoch from pg_temp.at('3 hours 10 min')) * 1000,
    'visitor_id', 'vis-hana-0001', 'page', 'anamnese', 'attribution', '{}'::jsonb, 'props', jsonb_build_object('product', 'bia', 'page', 'anamnese', 'value', 47))
)), '200.1.1.9', 'Mozilla/5.0 (iPhone)');
select pg_temp.tick('4 hours 41 min'); select pg_temp.tick('4 hours 47 min'); select pg_temp.tick('4 hours 53 min'); select pg_temp.tick('4 hours 59 min');
select pg_temp.ok((pg_temp.env('gabi@exemplo.com', 'd1_downsell')).tipo = 'template'
                  and (pg_temp.env('gabi@exemplo.com', 'd1_downsell')).payload->'mensagens'->0->'template'->>'name' = 'eb_acomp_oferta', '16) aprovado: template no WhatsApp');
select pg_temp.ok((pg_temp.env('hana@exemplo.com', 'd1_downsell')).motivo = 'ja_tem', '16) já comprou o downsell: pulado');

do $$ begin raise notice 'ACOMPANHAMENTO: TODAS AS ASSERÇÕES OK'; end $$;
rollback;
