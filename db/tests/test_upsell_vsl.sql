-- Teste do upsell só com o vídeo (006). Banco DESCARTÁVEL com 001 → 006 aplicados:
--   psql -d eb_teste -v ON_ERROR_STOP=1 -f db/tests/test_upsell_vsl.sql
-- Transação desfeita no fim; relógio simulado (eb.regua_tick(p_agora)). b0 = ontem às 10:00 de São Paulo = hora do corte.
\set ON_ERROR_STOP 1
begin;
update eb.config set valor = 'segredo-teste' where chave = 'cakto_secret';
update eb.config set valor = '%@teste.invalid' where chave = 'emails_teste';
update eb.config set valor = 'dry_run' where chave = 'wa_modo';
update eb.config set valor = 'https://escoladobumbum.com.br' where chave = 'site_url';
update eb.wa_passos set apos = '15 min' where regua = 'pix' and passo = 'p1_pix';   -- como em produção
update eb.wa_textos set liberado = true where chave in ('eb_acomp_oferta', 'eb_v3_bumps', 'eb_v3_bumpsb', 'eb_v3_kit5', 'eb_v3_kit5b');

create temp table t_base as select (((now() at time zone 'America/Sao_Paulo')::date - 1) + time '10:00') at time zone 'America/Sao_Paulo' b0;
create or replace function pg_temp.at(p interval) returns timestamptz language sql stable as $$ select b0 + p from t_base $$;
create or replace function pg_temp.iso(p interval) returns text language sql stable as $$ select to_char(pg_temp.at(p) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') $$;
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FALHOU: %', msg; end if; end $$;
-- pedido no webhook. p_tipo: front | up | down | dupla | barriga | lisinho | bump. Visitante da pessoa = vis-<nome>-0001 (vem no sck)
create or replace function pg_temp.pedido(p_id text, p_nome text, p_tipo text, p_q interval, p_ev text default 'purchase_approved', p_exp interval default null,
                                          p_tel text default null, p_email text default null) returns jsonb language sql as $$
  select (eb.ingest_cakto(jsonb_build_object('secret', 'segredo-teste', 'event', p_ev, 'data', jsonb_strip_nulls(jsonb_build_object(
    'id', p_id, 'sck', 'vis-' || p_nome || '-0001',
    'customer', jsonb_build_object('name', p_nome || ' Silva', 'email', coalesce(p_email, p_nome || '@exemplo.com'),
                                   'phone', coalesce(nullif(p_tel, '-'), case when p_tel is null then '55119876' || lpad((abs(hashtext(p_nome)) % 100000)::text, 5, '0') end)),
    'offer', jsonb_build_object('id', case p_tipo when 'front' then '6qqyuyb' when 'up' then 'qtkoksn' when 'down' then 'tfjsxbn' when 'dupla' then '34bzue3' when 'barriga' then '34vuznk' else 'zz' end),
    'offer_type', case p_tipo when 'up' then 'upsell' when 'down' then 'downsell' when 'bump' then 'orderbump' else 'main' end,
    'product', (case p_tipo when 'front' then '{"id":"307c4f62-5de7-4575-b01e-a0a437c0dc6c"}' when 'dupla' then '{"id":"d","name":"Lisinho + Cadeira"}'
                  when 'barriga' then '{"id":"b","name":"Barriga de Biquíni"}' when 'lisinho' then '{"id":"l","name":"Bumbum Lisinho"}' when 'bump' then '{"id":"l","name":"Bumbum Lisinho"}'
                  else '{"id":"8a20c2b8-1fbb-4fab-af35-942ae815e624","name":"Acelerador Bumbum Cheio"}' end)::jsonb,
    'status', case p_ev when 'purchase_approved' then 'paid' when 'pix_gerado' then 'waiting_payment' when 'purchase_refused' then 'refused' when 'refund' then 'refunded' when 'refund_requested' then 'refund_requested' end,
    'paymentMethod', case when p_ev = 'purchase_refused' then 'credit_card' else 'pix' end, 'amount', 37.99, 'charged_fees', '0.99',
    'createdAt', pg_temp.iso(p_q), 'paidAt', case when p_ev = 'purchase_approved' then pg_temp.iso(p_q) end,
    'pix', case when p_exp is not null then jsonb_build_object('qrCode', 'PIXCODE-' || p_id, 'expirationDate', pg_temp.iso(p_exp)) end)))))->'itens'->0
$$;
create or replace function pg_temp.ev(p_nome text, p_name text, p_ts timestamptz, p jsonb default '{}') returns void language sql as $$
  insert into eb.events (event_id, visitor_id, name, ts, page, props) values (p_nome || p_name || p_ts, 'vis-' || p_nome || '-0001', p_name, p_ts, 'upsell', p || '{"fluxo":"vsl"}') $$;
create or replace function pg_temp.env(p_nome text, p_passo text) returns eb.wa_envios language sql stable as $$
  select w.* from eb.wa_envios w join eb.contacts c using (contact_id) where c.email = p_nome || '@exemplo.com' and w.passo = p_passo order by w.id desc limit 1 $$;
create or replace function pg_temp.cid(p_nome text) returns bigint language sql stable as $$ select contact_id from eb.contacts where email = p_nome || '@exemplo.com' $$;
-- cada saída com a hora simulada e o canal
create temp table t_saida (q interval, quem text, passo text, wa boolean, em boolean, e jsonb);
create or replace function pg_temp.tick(p interval) returns void language plpgsql as $$
declare j jsonb; begin
  j := eb.regua_tick(pg_temp.at(p));
  update eb.wa_envios set criado_em = pg_temp.at(p) where criado_em = now();   -- espaçamento e teto olham criado_em: hora simulada
  insert into t_saida select p, split_part(c.email, '@', 1), x->>'passo', x->>'telefone' is not null, x->'email'->>'para' is not null, x
    from jsonb_array_elements(j->'envios') x join eb.wa_envios w on w.id = (x->>'envio_id')::bigint join eb.contacts c on c.contact_id = w.contact_id;
end $$;
create or replace function pg_temp.anda(p_de interval, p_ate interval, p_passo interval) returns void language plpgsql as $$
declare q interval := p_de; begin while q <= p_ate loop perform pg_temp.tick(q); q := q + p_passo; end loop; end $$;
create or replace function pg_temp.wa(p_nome text, p_passo text) returns interval language sql stable as $$ select min(q) from t_saida where quem = p_nome and passo = p_passo and wa $$;
create or replace function pg_temp.em(p_nome text, p_passo text) returns interval language sql stable as $$ select min(q) from t_saida where quem = p_nome and passo = p_passo and em $$;
create or replace function pg_temp.destino(p_nome text, p_passo text, p_canal text) returns text language sql stable as $$
  select l.destino from eb.wa_links l where l.envio_id = (pg_temp.env(p_nome, p_passo)).id and l.canal = p_canal limit 1 $$;
create or replace function pg_temp.mail(p_nome text, p_passo text) returns jsonb language sql stable as $$ select e->'email' from t_saida where quem = p_nome and passo = p_passo and em limit 1 $$;

update eb.config set valor = 'sim' where chave = 'anamnese_ativo';
update eb.config set valor = pg_temp.iso('-6 days') where chave = 'anamnese_desde';
update eb.config set valor = pg_temp.iso('-6 days') where chave = 'acomp_desde';
update eb.config set valor = 'true' where chave = 'acomp_vendendo';

-- ---------- 1) DESLIGADO: nada muda; ligar e desligar devolve tudo ----------
create temp table antes as select 'p' k, regua || '/' || passo c, to_jsonb(p) v from eb.wa_passos p union all select 't', chave, to_jsonb(t) from eb.wa_textos t
  union all select 'r', chave, to_jsonb(r) from eb.acomp_roteiro r;
create or replace function pg_temp.agora_igual() returns boolean language sql as $$
  select not exists (select 1 from antes a full join (select 'p' k, regua || '/' || passo c, to_jsonb(p) v from eb.wa_passos p union all select 't', chave, to_jsonb(t) from eb.wa_textos t
    union all select 'r', chave, to_jsonb(r) from eb.acomp_roteiro r) d using (k, c) where a.v is distinct from d.v and split_part(c, '/', 1) not in ('video', 'bia_pix', 'bia_cartao')) $$;
select pg_temp.ok(eb.vsl_desde() is null, '1) nasce desligado');
select pg_temp.pedido('ficha0', 'zilda', 'front', '-5 days');
select pg_temp.ok(eb.anamnese_info('zilda@exemplo.com')->>'status' = 'pendente', '1) desligado: vale a ficha');
select pg_temp.ok((eb.vsl_aplicar(true)->>'ok')::boolean is false and pg_temp.agora_igual(), '1) aplicar sem corte não faz nada');
create temp table lig as select eb.vsl_lancar() j;
select pg_temp.ok((select (j->>'ligado')::boolean from lig) and not pg_temp.agora_igual(), '1) ligou');
create temp table corte as select eb.vsl_desde() d;
select eb.vsl_lancar();
select pg_temp.ok(eb.vsl_desde() = (select d from corte), '1) ligar de novo não muda o corte');
create temp table desl as select eb.vsl_aplicar(false) j;
select pg_temp.ok((select (j->>'devolvido')::boolean from desl) and eb.vsl_desde() is null and pg_temp.agora_igual(), '1) desligar devolve passos, textos e roteiro');
select pg_temp.ok(eb.wa_destino('anamnese', 1, null, null, 'a@b.co', null, 'x', 'y', 'ref1') like '%/anamnese/%', '1) desligado de novo: link antigo');
select pg_temp.ok(eb.anamnese_info('zilda@exemplo.com')->>'status' = 'ok' and not eb.ficha_obrigatoria('ficha0'), '1) desligado de novo: quem já tinha o app aberto não volta a ser trancada');

-- antes do corte: Presa pagou e nunca fez a ficha; Feita fez e já recebeu o acesso
select pg_temp.pedido('presa1', 'presa', 'front', '-5 days');
select pg_temp.pedido('feita1', 'feita', 'front', '-5 days');
insert into eb.forms (tipo, contact_id, email, payload, recebido_em) select 'anamnese', pg_temp.cid('feita'), 'feita@exemplo.com', '{"horario":"noite","area":"gluteo"}', pg_temp.at('-5 days');
insert into eb.wa_envios (contact_id, email, regua, passo, ref, tipo, template, status, modo, email_status, criado_em)
  select pg_temp.cid('feita'), 'feita@exemplo.com', 'liberado', 'l1_acesso', 'feita1', 'email', 'eb_acesso', 'enviado', 'producao', 'enviado', pg_temp.at('-5 days');

select eb.vsl_lancar();
update eb.config set valor = pg_temp.iso('0') where chave = 'upsell_vsl_desde';

-- ---------- 2) porta do app (usa o relógio real) ----------
create or replace function pg_temp.real(p interval) returns interval language sql stable as $$ select now() + p - b0 from t_base $$;   -- "p atrás/à frente de agora" no relógio b0
select pg_temp.ok(not (pg_temp.pedido('hoje1', 'hoje', 'front', pg_temp.real('-3 min'))->>'enviar_acesso')::boolean, '2) front novo: sem acesso na hora');
select pg_temp.ok(not (pg_temp.pedido('hoje1b', 'hoje', 'bump', pg_temp.real('-3 min'))->>'enviar_acesso')::boolean, '2) bump: junto com o front');
select pg_temp.ok(not (pg_temp.pedido('hoje2', 'hoje', 'up', pg_temp.real('-1 min'))->>'enviar_acesso')::boolean, '2) Bia comprada nos 15 min: espera o e-mail do front');
select pg_temp.ok((pg_temp.pedido('presa9', 'presa', 'barriga', pg_temp.real('-1 min'))->>'enviar_acesso')::boolean, '2) outro produto de quem já é aluna: acesso na hora');
select pg_temp.ok((pg_temp.pedido('velha1', 'velha', 'front', '-20 days')->>'enviar_acesso')::boolean, '2) venda antiga achada só agora: acesso na hora');
select pg_temp.ok((select x->>'status' = 'video' and (x->>'ate')::timestamptz between now() + interval '11 min' and now() + interval '13 min' and not (x->>'viu')::boolean
                   from (select eb.anamnese_info('HOJE@exemplo.com') x) y), '2) app: espera até 15 min da compra; ainda não abriu o vídeo');
select pg_temp.ev('hoje', 'upsell_view', now());
select pg_temp.ok((eb.anamnese_info('hoje@exemplo.com')->>'viu')::boolean and eb.anamnese_info('hoje@exemplo.com')->>'status' = 'video', '2) abriu a página: viu, mas ainda espera');
select pg_temp.ev('hoje', 'upsell_fim', now(), '{"comprou":"up"}');
select pg_temp.ok(eb.anamnese_info('hoje@exemplo.com')->>'status' = 'ok', '2) terminou o upsell: abre na hora');
select pg_temp.pedido('quinze1', 'quinze', 'front', pg_temp.real('-16 min'));
select pg_temp.ok(eb.anamnese_info('quinze@exemplo.com')->>'status' = 'ok' and eb.anamnese_info('quinze@exemplo.com')->>'viu' = 'false', '2) 16 min: abre, com o convite para ver o vídeo');
select pg_temp.pedido('presa2', 'presa', 'front', pg_temp.real('-1 min'));
select pg_temp.ok(eb.anamnese_info('presa@exemplo.com')->>'status' = 'ok' and not (eb.anamnese_info('presa@exemplo.com') ? 'viu'), '2) aluna antiga que comprou de novo não fica trancada');
select pg_temp.ok(eb.anamnese_info('ninguem@exemplo.com')->>'status' is null, '2) sem compra: sem status');
-- abriu o vídeo em outro navegador (visitante novo): o e-mail do aparelho (who) liga as pontas
select pg_temp.pedido('outra1', 'outra', 'front', pg_temp.real('-2 min'));
select eb.ingest_events(jsonb_build_object('who', '{"email":"Outra@exemplo.com"}'::jsonb, 'events', jsonb_build_array(jsonb_build_object('event_id', 'ev-outra-1', 'name', 'upsell_view',
  'ts', (extract(epoch from now()) * 1000)::bigint, 'visitor_id', 'vis-navegador-novo', 'page', 'upsell', 'props', '{"fluxo":"vsl"}'::jsonb))), '200.1.1.1', 'Mozilla/5.0 (iPhone)');
select pg_temp.ok((eb.anamnese_info('outra@exemplo.com')->>'viu')::boolean
                  and exists (select 1 from eb.contact_visitors where contact_id = pg_temp.cid('outra') and visitor_id = 'vis-navegador-novo'), '2) outro navegador: viu e liga o visitante à pessoa');
delete from eb.wa_envios; delete from eb.orders where order_id in ('hoje1', 'hoje1b', 'hoje2', 'presa9', 'presa2', 'velha1', 'quinze1', 'outra1');
insert into eb.wa_envios (contact_id, email, regua, passo, ref, tipo, template, status, modo, email_status, criado_em)
  select pg_temp.cid('feita'), 'feita@exemplo.com', 'liberado', 'l1_acesso', 'feita1', 'email', 'eb_acesso', 'enviado', 'producao', 'enviado', pg_temp.at('-5 days');

-- ---------- 3) simulação com os templates novos AINDA em análise ----------
select pg_temp.pedido('sumiu1', 'sumiu', 'front', '1 hour');
select pg_temp.anda('0', '1 hour 20 min', '5 min');
select pg_temp.ok(pg_temp.em('presa', 'a1_acesso') = '0' and pg_temp.wa('presa', 'a1_acesso') is null, '3) Presa (sem ficha, sem acesso): e-mail de acesso na 1ª rodada');
select pg_temp.ok(pg_temp.env('feita', 'a1_acesso') is null or (pg_temp.env('feita', 'a1_acesso')).id is null, '3) Feita já tinha recebido: não repete');
select pg_temp.ok((pg_temp.env('zilda', 'a1_acesso')).status = 'dry_run', '3) Zilda (pendente na ficha): também recebe');
select pg_temp.ok(pg_temp.em('sumiu', 'v1_video') = '1 hour 5 min' and pg_temp.wa('sumiu', 'v1_video') is null, '3) N1 em análise na Meta: só o e-mail, na hora');
select pg_temp.ok(pg_temp.em('sumiu', 'a1_acesso') = '1 hour 15 min' and pg_temp.wa('sumiu', 'a1_acesso') is null and pg_temp.env('sumiu', 'a2_whatsapp') is null
                  or (pg_temp.env('sumiu', 'a2_whatsapp')).id is null, '3) acesso: e-mail aos 15 min, sem WhatsApp');
select pg_temp.ok(pg_temp.mail('sumiu', 'a1_acesso')->>'assunto' = 'Seu acesso ao Efeito Biquíni está liberado' and pg_temp.mail('sumiu', 'a1_acesso')->>'titulo' = 'Chegou a hora, Sumiu. O seu app está aberto. 💚'
                  and pg_temp.mail('sumiu', 'a1_acesso')->>'html' not like '%ficha%' and pg_temp.mail('sumiu', 'a1_acesso')->>'html' like '%Lanche da Cama%', '3) texto novo do acesso, sem citar a ficha');
select pg_temp.ok(pg_temp.destino('sumiu', 'v1_video', 'email') like 'https://escoladobumbum.com.br/upsell/?e=sumiu%40exemplo.com&t=sumiu1&%', '3) N1 abre o vídeo com o e-mail');
select pg_temp.ok(not exists (select 1 from eb.wa_envios where regua in ('ficha', 'convite', 'liberado', 'downsell') and email <> 'feita@exemplo.com')
                  and not exists (select 1 from eb.wa_envios where passo in ('b1_acesso', 'b2_plano')), '3) ficha, convite, liberado e "falta o plano" não saem mais');

-- ---------- 4) templates aprovados ----------
select pg_temp.ok(not (eb.wa_ligar_novo('eb_qualquer')->>'ok')::boolean, '4) só os 5 templates novos');
select eb.wa_ligar_novo(x) from unnest(array['eb_video', 'eb_v2_acomp_oferta', 'eb_d4_bia', 'eb_v4_bumps', 'eb_v2_barriga']) x;
select pg_temp.ok((select count(*) from eb.wa_passos where regua = 'compra' and (passo, template) in (('b1b_bumps', 'eb_v4_bumps'), ('b4_d4', 'eb_d4_bia'), ('b5_barriga', 'eb_v2_barriga'))) = 3, '4) passos apontam para os novos');

select pg_temp.pedido('ana1', 'ana', 'front', '2 hours');            -- não abre o vídeo; clica e responde no WhatsApp
select pg_temp.pedido('viu1', 'viu', 'front', '2 hours');            -- abre e recusa
select pg_temp.pedido('pix1', 'pix', 'front', '2 hours');            -- gera Pix da Bia (60 min) e não paga
select pg_temp.pedido('pix2', 'pix', 'up', '2 hours 20 min', 'pix_gerado', '3 hours 20 min');
select pg_temp.pedido('paga1', 'paga', 'front', '2 hours');          -- gera Pix da Bia, recebe o WhatsApp e paga antes do e-mail
select pg_temp.pedido('paga2', 'paga', 'down', '2 hours 20 min', 'pix_gerado', '26 hours');
select pg_temp.pedido('cartao1', 'cartao', 'front', '2 hours');      -- cartão recusado no R$ 47
select pg_temp.pedido('cartao2', 'cartao', 'down', '2 hours 20 min', 'purchase_refused');
select pg_temp.pedido('quica1', 'quica', 'front', '2 hours', 'purchase_approved', null, null, null);   -- e-mail de acesso falha
select pg_temp.pedido('pediu1', 'pediu', 'front', '2 hours');        -- pede reembolso em 5 min
select pg_temp.pedido('pediu1', 'pediu', 'front', '2 hours', 'refund_requested');
select pg_temp.pedido('semzap1', 'semzap', 'front', '2 hours');      -- "não quero receber" no WhatsApp
insert into eb.wa_supressao (chave, canal, motivo) select telefone, 'whatsapp', 'optout' from eb.contacts where email = 'semzap@exemplo.com';
select pg_temp.pedido('semmail1', 'semmail', 'front', '2 hours');    -- saiu da lista de e-mail
insert into eb.wa_supressao (chave, canal, motivo) values ('semmail@exemplo.com', 'email', 'optout');
select pg_temp.pedido('lead1', 'lead', 'front', '2 hours', 'pix_gerado', '3 hours');   -- não compradora: Pix do front de 60 min
select pg_temp.pedido('lead2', 'leadlongo', 'front', '2 hours', 'pix_gerado', '26 hours');
select pg_temp.ev(n, 'upsell_view', pg_temp.at('2 hours 1 min')) from unnest(array['viu', 'pix', 'paga', 'cartao', 'quica', 'pediu', 'semzap', 'semmail']) n;
select pg_temp.ev(n, 'downsell_offer_view', pg_temp.at('2 hours 10 min'), '{"product":"acomp","value":47}') from unnest(array['viu', 'pix', 'cartao', 'semzap']) n;
select pg_temp.anda('2 hours', '2 hours 15 min', '5 min');
select eb.wa_resultado(jsonb_build_object('envio_id', (pg_temp.env('quica', 'a1_acesso')).id, 'ok', false, 'canal', 'email'));
update eb.wa_envios set status = 'lido', clicou_em = pg_temp.at('2 hours 10 min'), respondeu_em = pg_temp.at('2 hours 11 min') where id = (pg_temp.env('ana', 'v1_video')).id;
select pg_temp.anda('2 hours 20 min', '2 hours 50 min', '5 min');
select pg_temp.pedido('paga2', 'paga', 'down', '2 hours 50 min');
select pg_temp.anda('2 hours 55 min', '12 hours', '5 min');

-- N1
select pg_temp.ok(pg_temp.wa('ana', 'v1_video') = '2 hours 5 min' and pg_temp.em('ana', 'v1_video') = '5 hours 5 min', '5) N1: WhatsApp em até 5 min; e-mail 3 h depois, mesmo clicando e respondendo');
select pg_temp.ok((pg_temp.env('viu', 'v1_video')).motivo = 'viu_o_video', '5) abriu o vídeo: sem N1');
select pg_temp.ok((select payload::text like '%ajuda_ficha%' and payload::text like '%sair%' from eb.wa_envios where id = (pg_temp.env('ana', 'v1_video')).id), '5) botões da N1');
-- acesso
select pg_temp.ok((select count(*) from unnest(array['ana', 'viu', 'pix', 'paga', 'cartao', 'quica', 'semzap']) n where pg_temp.em(n, 'a1_acesso') = '2 hours 15 min') = 7, '6) acesso por e-mail aos 15 min para todas');
select pg_temp.ok(pg_temp.wa('quica', 'a2_whatsapp') = '2 hours 25 min' and pg_temp.wa('ana', 'a2_whatsapp') is null, '6) e-mail falhou: acesso pelo WhatsApp; quem recebeu o e-mail não leva outro');
select pg_temp.ok(pg_temp.wa('semmail', 'a2_whatsapp') is not null or pg_temp.em('semmail', 'a1_acesso') is not null, '6) saiu da lista de e-mail: o acesso (essencial) chega assim mesmo');
select pg_temp.ok(pg_temp.em('pediu', 'a1_acesso') is null and pg_temp.wa('pediu', 'a2_whatsapp') is null, '6) pediu reembolso: sem acesso');
-- Pix e cartão da Bia
select pg_temp.ok(pg_temp.wa('pix', 'x1_pix') = '2 hours 35 min' and pg_temp.em('pix', 'x1_pix') between '2 hours 50 min' and '3 hours 10 min', '7) Pix da Bia: WhatsApp aos 15 min; e-mail depois, antes de o Pix de 60 min vencer');
select pg_temp.ok((pg_temp.env('pix', 'x1_pix')).payload::text like '%PIXCODE-pix2%' and (pg_temp.env('pix', 'x1_pix')).payload::text like '%Acelerador Bumbum Cheio%'
                  and pg_temp.destino('pix', 'x1_pix', 'whatsapp') like 'https://pay.cakto.com.br/qtkoksn?%email=pix%40exemplo.com%', '7) código do Pix, produto e checkout da oferta de R$ 97');
select pg_temp.ok(pg_temp.wa('paga', 'x1_pix') = '2 hours 35 min' and pg_temp.em('paga', 'x1_pix') is null and (pg_temp.env('paga', 'x1_pix')).email_motivo = 'comprou', '7) pagou a Bia: o e-mail não vai');
select pg_temp.ok(pg_temp.wa('cartao', 'x1_recusado') = '2 hours 25 min' and pg_temp.em('cartao', 'x1_recusado') = '3 hours 25 min'
                  and pg_temp.destino('cartao', 'x1_recusado', 'whatsapp') like 'https://pay.cakto.com.br/tfjsxbn?%', '7) cartão recusado: 5 min; e-mail 1 h depois; checkout de R$ 47');
-- E1
select pg_temp.ok(pg_temp.wa('viu', 'd1_downsell') = '3 hours 40 min' and pg_temp.em('viu', 'd1_downsell') = '5 hours 40 min', '8) E1: 90 min depois da oferta; e-mail 2 h depois');
select pg_temp.ok((pg_temp.env('viu', 'd1_downsell')).template = 'eb_v2_acomp_oferta' and (pg_temp.mail('viu', 'd1_downsell'))->>'titulo' = 'Foi você que disse não, ou foi o medo, Viu?'
                  and pg_temp.mail('viu', 'd1_downsell')->>'html' like '%R$ 47 até meia-noite%R$ 97 de novo%'
                  and pg_temp.destino('viu', 'd1_downsell', 'whatsapp') like 'https://escoladobumbum.com.br/upsell/?e=viu%40exemplo.com&etapa=downsell&%', '8) E1 novo, preços e link da tela de R$ 47');
select pg_temp.ok((pg_temp.env('pix', 'd1_downsell')).motivo = 'recebeu_pix_cartao' and (pg_temp.env('cartao', 'd1_downsell')).motivo = 'recebeu_pix_cartao', '8) quem recebeu Pix/cartão da Bia não leva a E1');
select pg_temp.ok(pg_temp.em('semzap', 'd1_downsell') = '3 hours 40 min' and pg_temp.wa('semzap', 'd1_downsell') is null, '8) "não quero receber" no WhatsApp: a E1 vai por e-mail na hora');
-- quem não comprou
select pg_temp.ok(pg_temp.wa('leadlongo', 'p1_pix') = '2 hours 15 min' and pg_temp.em('leadlongo', 'p1_pix') = '3 hours 15 min', '9) Pix do front: e-mail 1 h depois do WhatsApp');
select pg_temp.ok(pg_temp.em('lead', 'p1_pix') between '2 hours 30 min' and '2 hours 50 min', '9) Pix de 60 min: o e-mail sai antes de vencer');

-- ---------- 5) dias seguintes ----------
select pg_temp.anda('12 hours', '33 hours', '1 hour');                                     -- até D1 19h
update eb.wa_envios set status = 'lido', clicou_em = pg_temp.at('33 hours') where passo = 'b1b_bumps' and clicou_em is null;   -- todas clicam
select pg_temp.pedido('ana3', 'ana', 'barriga', '34 hours');                               -- Ana compra OUTRA coisa
select pg_temp.pedido('viu3', 'viu', 'dupla', '34 hours');                                 -- Viu compra o que a E3 vende
select pg_temp.anda('34 hours', '49 hours', '1 hour');
select pg_temp.ok(pg_temp.wa('ana', 'b1b_bumps') = '33 hours' and pg_temp.em('ana', 'b1b_bumps') = '46 hours', '10) E3: D1 19h; e-mail 8h da manhã seguinte, mesmo tendo clicado e comprado outra coisa');
select pg_temp.ok((pg_temp.env('viu', 'b1b_bumps')).email_motivo = 'comprou' and pg_temp.em('viu', 'b1b_bumps') is null, '10) comprou os dois: sem o e-mail deles');
select pg_temp.ok(pg_temp.em('semzap', 'b1b_bumps') = '33 hours' and pg_temp.wa('semzap', 'b1b_bumps') is null, '10) sem WhatsApp: o e-mail vai no lugar, na hora');
select pg_temp.ok(pg_temp.wa('semmail', 'b1b_bumps') = '33 hours' and pg_temp.em('semmail', 'b1b_bumps') is null, '10) saiu da lista de e-mail: só WhatsApp');
select pg_temp.anda('80 hours', '94 hours', '30 min');                                     -- D3
select pg_temp.ok(pg_temp.wa('viu', 'b4_d4') = '81 hours' and pg_temp.em('viu', 'b4_d4') = '83 hours 30 min' and (pg_temp.env('viu', 'b4_d4')).template = 'eb_d4_bia'
                  and pg_temp.destino('viu', 'b4_d4', 'email') like 'https://escoladobumbum.com.br/upsell/?%etapa=downsell%', '11) dia 4: a Bia, 19h; e-mail 21h30 do mesmo dia');
select pg_temp.ok((select vence_em from eb.wa_links where envio_id = (pg_temp.env('viu', 'b4_d4')).id and canal = 'whatsapp') = pg_temp.at('86 hours'), '11) vale até a meia-noite daquele dia');
select pg_temp.ok((pg_temp.env('paga', 'b4_d4')).motivo = 'ja_tem', '11) quem tem a Bia não recebe a oferta dela');
select pg_temp.anda('119 hours', '121 hours', '1 hour');                                   -- D5 10h
select pg_temp.ok(pg_temp.em('viu', 'b4b_erros') = '120 hours' and pg_temp.wa('viu', 'b4b_erros') is null, '12) 5 erros: só e-mail');
select pg_temp.anda('176 hours', '191 hours', '1 hour');                                   -- D7 19h → D8 8h
select pg_temp.ok(pg_temp.wa('viu', 'b5_barriga') = '177 hours' and pg_temp.em('viu', 'b5_barriga') = '190 hours', '12) Barriga: D7 19h; e-mail 8h');
select pg_temp.ok((pg_temp.env('ana', 'b5_barriga')).motivo = 'ja_tem', '12) Ana já tem a Barriga');
select pg_temp.anda('248 hours', '263 hours', '1 hour');
select pg_temp.ok(pg_temp.wa('viu', 'b6_kit') = '249 hours' and pg_temp.em('viu', 'b6_kit') = '262 hours', '12) kit: D10 19h; e-mail 8h (E1, E3, dia 4 e Barriga não estouram o teto)');
select pg_temp.anda('503 hours', '505 hours', '1 hour');
select pg_temp.ok(pg_temp.em('viu', 'b7_d21') = '504 hours' and pg_temp.wa('viu', 'b7_d21') is null, '12) foto do D21: só e-mail');
-- regra do dono: nunca os dois ao mesmo tempo
select pg_temp.ok(not exists (select 1 from t_saida where wa and em), '13) WhatsApp e e-mail nunca saem na mesma hora: ' || coalesce((select string_agg(quem || '/' || passo, ', ') from t_saida where wa and em), ''));
-- e o e-mail sempre vai: todo WhatsApp de venda tem o seu e-mail, menos nos casos permitidos
select pg_temp.ok(not exists (select 1 from t_saida s join eb.wa_envios w on w.id = (s.e->>'envio_id')::bigint where s.wa and w.passo <> 'a2_whatsapp'
                                and not exists (select 1 from t_saida x where x.em and x.quem = s.quem and x.passo = s.passo)
                                and coalesce(w.email_motivo, '') not in ('comprou', 'vencido', 'suprimido', 'reembolso') and w.email_status not in ('suprimido', 'agendado')),
                  '13) todo WhatsApp tem o seu e-mail depois');

-- ---------- 6) conversa com a Bia: horário da tela 6 ----------
select pg_temp.ok((select horario from eb.acompanhamento where contact_id = pg_temp.cid('paga')) is null and eb.acomp_horario(pg_temp.cid('paga'), 'paga@exemplo.com', null) = 'sem_ficha', '14) Paga não escolheu horário');
select pg_temp.ok((eb.acomp_textos('d0_sem_ficha', (select a from eb.acompanhamento a where contact_id = pg_temp.cid('paga')), 0))[2] = 'Vou te chamar todo dia às 8h. Se quiser outro horário, me responde: manhã, almoço ou noite.', '14) d0 sem horário');
select eb.ingest_form('{"tipo":"bia_horario","horario":"noite","email":"paga@exemplo.com","visitor_id":"vis-paga-0001"}');
select pg_temp.ok(eb.acomp_horario(pg_temp.cid('paga'), 'paga@exemplo.com', null) = 'noite'
                  and (eb.acomp_textos('d0', (select a from eb.acompanhamento a where contact_id = pg_temp.cid('paga')), 0))[2] = 'Combinado: vou te chamar todo dia à noite, às 21h. 💚', '14) d0 com o horário escolhido');
select eb.ingest_form('{"tipo":"bia_horario","horario":"xx","email":"paga@exemplo.com","visitor_id":"vis-paga-0001"}');
select pg_temp.ok(eb.acomp_horario(pg_temp.cid('paga'), 'paga@exemplo.com', null) = 'noite', '14) valor desconhecido não vale');

-- ---------- 15) revisão independente (27/12) ----------
-- com o vídeo ligado, nenhum passo ativo pode mandar os dois canais juntos (inclusive o quiz sem compra e o lembrete do Pix)
select pg_temp.ok(not exists (select 1 from eb.wa_passos where whatsapp and email and email_atraso is null and ativo
                    and regua in ('pix', 'cartao', 'abandono', 'lead', 'compra', 'downsell_ficha', 'video', 'bia_pix', 'bia_cartao')),
                  '15) passo com os dois canais juntos: ' || coalesce((select string_agg(regua || '/' || passo, ', ') from eb.wa_passos where whatsapp and email and email_atraso is null and ativo), ''));
delete from t_saida;
-- b1 = 600 h depois do corte, num horário limpo; Dupla compra o front 2x em 3 min; Downf compra o front por uma oferta 'downsell'; Falha não recebe o e-mail
select pg_temp.pedido('du1', 'duda', 'front', '600 hours'); select pg_temp.pedido('du2', 'duda', 'front', '600 hours 3 min');
select pg_temp.pedido('of1', 'olga', 'front', '600 hours'); update eb.orders set offer_type = 'downsell' where order_id = 'of1';
select pg_temp.pedido('fa1', 'fabi', 'front', '600 hours', 'purchase_approved', null, '-');
select pg_temp.pedido('dv1', 'dora', 'front', '600 hours'); select pg_temp.pedido('dv2', 'dora', 'up', '600 hours 5 min'); select pg_temp.pedido('dv2', 'dora', 'up', '600 hours 5 min', 'refund');
select pg_temp.anda('600 hours', '600 hours 20 min', '5 min');
select pg_temp.ok((select count(*) from t_saida where quem = 'duda' and passo = 'a1_acesso') = 1 and (select count(*) from t_saida where quem = 'duda' and passo = 'v1_video' and wa) = 1, '15) comprou 2x: 1 acesso e 1 vídeo');
select pg_temp.ok(pg_temp.em('olga', 'a1_acesso') = '600 hours 15 min', '15) front vendido com offer_type downsell também recebe o acesso');
create temp table falha as select eb.wa_resultado(jsonb_build_object('envio_id', (pg_temp.env('fabi', 'a1_acesso')).id, 'canal', 'email', 'ok', false, 'erro', '{"message":"recusado"}'::jsonb)) j;
select pg_temp.ok(exists (select 1 from eb.alerts where tipo = 'email_acesso_falhou' and severidade = 'critico'), '15) acesso não saiu: alerta crítico');
select pg_temp.anda('600 hours 25 min', '601 hours 30 min', '5 min');
select pg_temp.ok((select count(*) from t_saida where quem = 'fabi' and passo = 'a3_email' and em) = 1 and not exists (select 1 from t_saida where quem = 'duda' and passo = 'a3_email'), '15) 2ª tentativa do acesso só para quem falhou');
select pg_temp.anda('633 hours', '633 hours', '1 hour'); select pg_temp.anda('646 hours', '646 hours', '1 hour'); select pg_temp.anda('681 hours', '684 hours', '30 min');
select pg_temp.ok((select count(*) from t_saida where quem = 'duda' and passo = 'b1b_bumps' and em) = 1 and (select count(*) from t_saida where quem = 'duda' and passo = 'b4_d4' and em) = 1, '15) comprou 2x: a régua da compra é uma só');
select pg_temp.ok((pg_temp.env('dora', 'b4_d4')).motivo = 'devolveu_a_bia', '15) devolveu a Bia: não recebe a oferta dela de novo');
-- desligar não tranca quem comprou com o vídeo ligado
select pg_temp.pedido('ro1', 'rosa', 'front', now() - pg_temp.at('0') - interval '5 min');
select pg_temp.ok(eb.anamnese_info('rosa@exemplo.com')->>'status' = 'video' and eb.acesso_pela_ficha('ro1'), '16) Rosa comprou agora, vídeo ligado');
select eb.vsl_aplicar(false);
select pg_temp.ok(eb.anamnese_info('rosa@exemplo.com')->>'status' = 'ok' and not eb.ficha_obrigatoria('ro1') and eb.acesso_pela_ficha('ro1'), '16) desligou: app aberto, sem ficha');
delete from t_saida; select pg_temp.anda(now() - pg_temp.at('0'), now() - pg_temp.at('0') + interval '30 min', '5 min');
select pg_temp.ok((select count(*) from t_saida where quem = 'rosa' and passo = 'a1_acesso' and em) = 1 and not exists (select 1 from t_saida where quem = 'rosa' and passo like 'f%'), '16) desligou: o acesso ainda chega e ninguém cobra ficha');
-- trava da reaplicação
update eb.config set valor = clock_timestamp()::text where chave = 'migrando_desde';
select pg_temp.ok((eb.regua_tick(now())->>'migrando')::boolean, '17) migração em andamento: a régua espera');
update eb.config set valor = '' where chave = 'migrando_desde';
select pg_temp.ok(eb.regua_tick(now())->>'migrando' is null, '17) terminou: a régua volta');

select 'test_upsell_vsl: tudo certo' resultado;
rollback;
