-- ============================================================
-- Painel /dash: UMA função, consultas fixas (o navegador nunca manda SQL).
-- eb.dash(q, de, ate, email, testes) → jsonb. q: resumo | funil | respostas | receita | segmentos | cliente | alertas
-- Período em datas de São Paulo. Robôs ficam sempre de fora. Testes (pedidos is_test e os visitantes ligados a eles,
-- e-mails de teste e ?utm_source=teste) ficam de fora, a não ser com testes = true (botão "Testes" do /dash).
-- Os segmentos de recuperação nunca incluem testes.
-- ============================================================
-- visitantes de teste: ligados a pedido/abandono de teste, a contato com e-mail de teste ou que vieram com ?utm_source=teste
create or replace view eb.v_visitantes_teste as
select visitor_id from eb.orders where is_test and visitor_id is not null
union select visitor_id from eb.checkout_abandonments where is_test and visitor_id is not null
union select cv.visitor_id from eb.contact_visitors cv join eb.contacts c using (contact_id) where eb.is_test_email(c.email)
union select visitor_id from eb.events
      where visitor_id is not null and (lower(coalesce(utm_source, '')) = 'teste' or url ilike '%utm_source=teste%');

drop function if exists eb.dash(text, date, date, text);
create or replace function eb.dash(p_q text, p_de date, p_ate date, p_email text default null, p_testes boolean default false)
returns jsonb language plpgsql stable as $$
declare
  vt text[] := case when p_testes then '{}'::text[] else array(select visitor_id from eb.v_visitantes_teste) end;
  de timestamptz := (coalesce(p_de, (now() at time zone 'America/Sao_Paulo')::date - 6)::timestamp) at time zone 'America/Sao_Paulo';
  ate timestamptz := ((coalesce(p_ate, (now() at time zone 'America/Sao_Paulo')::date) + 1)::timestamp) at time zone 'America/Sao_Paulo';
  r jsonb;
begin
  if p_q = 'resumo' then
    with ev as (
      select e.visitor_id, e.name, e.page, e.props from eb.events e
      where e.ts >= de and e.ts < ate and not e.is_bot and e.visitor_id is not null and not (e.visitor_id = any(vt))),
    pg as (select * from eb.orders where (p_testes or not is_test) and status = 'paid' and coalesce(pago_em, criado_em) >= de and coalesce(pago_em, criado_em) < ate),
    fr as (select distinct email from pg where produto = 'front' and email is not null)
    select jsonb_build_object(
      'periodo', jsonb_build_object('de', de, 'ate', ate),
      'visitantes', (select count(distinct visitor_id) from ev),
      'quiz_visitas', (select count(distinct visitor_id) from ev where name = 'page_view' and page = 'quiz'),
      'quiz_inicio', (select count(distinct visitor_id) from ev where name = 'quiz_start'),
      'quiz_fim', (select count(distinct visitor_id) from ev where name = 'quiz_complete'),
      'oferta', (select count(distinct visitor_id) from ev where name = 'offer_view'),
      'play_vsl2', (select count(distinct visitor_id) from ev where name = 'vsl_play' and props->>'vsl' = 'vsl2'),
      'pitch_vsl2', (select count(distinct visitor_id) from ev where name = 'vsl_pitch' and props->>'vsl' = 'vsl2'),
      'checkout_clique', (select count(distinct visitor_id) from ev where name in ('cta_click', 'exit_offer_click')),
      'abandonos', (select count(*) from eb.checkout_abandonments where (p_testes or not is_test) and criado_em >= de and criado_em < ate),
      'pix_gerados', (select count(*) from eb.orders where (p_testes or not is_test) and metodo = 'pix' and criado_em >= de and criado_em < ate),
      'pix_pagos', (select count(*) from eb.orders where (p_testes or not is_test) and metodo = 'pix' and status in ('paid', 'refunded', 'chargedback') and criado_em >= de and criado_em < ate),
      'cartao_tentativas', (select count(*) from eb.orders where (p_testes or not is_test) and metodo = 'credit_card' and criado_em >= de and criado_em < ate),
      'cartao_recusados', (select count(*) from eb.orders where (p_testes or not is_test) and metodo = 'credit_card' and status = 'refused' and criado_em >= de and criado_em < ate),
      'compradoras', (select count(*) from fr),
      'pedidos_pagos', (select count(*) from pg),
      'bruto', (select coalesce(sum(valor_venda), 0) from pg),
      'liquido', (select coalesce(sum(net), 0) from pg),
      'bump', (select count(distinct email) from pg where produto in ('cha', 'lisinho', 'cadeira') and offer_type is distinct from 'upsell' and email in (select email from fr)),   -- levou ao menos 1 bump (17/12: 3 bumps)
      'bump_cha', (select count(distinct email) from pg where produto = 'cha' and email in (select email from fr)),
      'bump_lisinho', (select count(distinct email) from pg where produto = 'lisinho' and email in (select email from fr)),
      'bump_cadeira', (select count(distinct email) from pg where produto = 'cadeira' and email in (select email from fr)),
      -- 22/12: Acelerador Bumbum Cheio (produto próprio na Cakto): 'acomp' = upsell R$ 97 (qtkoksn), 'acompanhamento' = downsell R$ 47 (tfjsxbn)
      'upsell', (select count(distinct email) from pg where (produto in ('acelerador', 'combo') and offer_type is distinct from 'downsell' or produto = 'acomp') and email in (select email from fr)),
      'downsell', (select count(distinct email) from pg where (produto = 'acelerador' and (offer_type = 'downsell' or oferta_id = 'p6iomc3') or produto = 'acompanhamento') and email in (select email from fr)),
      'devolvidos', (select count(*) from eb.orders where (p_testes or not is_test) and status in ('refunded', 'chargedback') and coalesce(reembolsado_em, chargeback_em) >= de and coalesce(reembolsado_em, chargeback_em) < ate),
      'devolvido_valor', (select coalesce(sum(valor_venda), 0) from eb.orders where (p_testes or not is_test) and status in ('refunded', 'chargedback') and coalesce(reembolsado_em, chargeback_em) >= de and coalesce(reembolsado_em, chargeback_em) < ate),
      'saude', (select to_jsonb(s) from eb.v_saude s)
    ) into r;

  elsif p_q = 'funil' then
    with ev as (
      select (e.ts at time zone 'America/Sao_Paulo')::date dia, e.visitor_id, e.name, e.page, e.props,
             coalesce(v.angle, e.angle) angle, coalesce(v.arm, e.arm) arm,
             coalesce(eb.utm_nome(coalesce(v.ft_content, v.lt_content, e.utm_content)), '(sem utm)') criativo
      from eb.events e left join eb.visitors v using (visitor_id)
      where e.ts >= de and e.ts < ate and not e.is_bot and e.visitor_id is not null and not (e.visitor_id = any(vt))),
    vend as (
      select o.visitor_id, sum(o.valor_venda) bruto, bool_or(o.produto = 'front') front
      from eb.orders o where (p_testes or not o.is_test) and o.status = 'paid' and coalesce(o.pago_em, o.criado_em) >= de and coalesce(o.pago_em, o.criado_em) < ate
      group by 1),
    agg as (
      select g, chave,
        count(distinct visitor_id) filter (where name = 'page_view' and page = 'quiz') visitas,
        count(distinct visitor_id) filter (where name = 'quiz_start') inicio,
        count(distinct visitor_id) filter (where name = 'quiz_complete') fim,
        count(distinct visitor_id) filter (where name = 'offer_view') oferta,
        count(distinct visitor_id) filter (where name = 'vsl_pitch' and props->>'vsl' = 'vsl2') pitch,
        count(distinct visitor_id) filter (where name in ('cta_click', 'exit_offer_click')) checkout,
        count(distinct visitor_id) filter (where name = 'offer_view' and visitor_id in (select visitor_id from vend where front)) compras,
        (select coalesce(sum(bruto), 0) from vend where vend.visitor_id in (select x.visitor_id from ev x where
           case g when 'dia' then x.dia::text when 'angulo' then coalesce(x.angle, '-') when 'braco' then coalesce(x.arm, '-') else x.criativo end = agg0.chave)) receita
      from (select *, unnest(array['dia', 'angulo', 'braco', 'criativo']) g,
                   unnest(array[dia::text, coalesce(angle, '-'), coalesce(arm, '-'), criativo]) chave from ev) agg0
      group by g, chave)
    select jsonb_build_object(
      'por', (select jsonb_object_agg(g, linhas) from (
                select g, jsonb_agg(to_jsonb(agg) - 'g' order by case when g = 'dia' then chave end, visitas desc) linhas from agg group by g) t),
      -- por TELA (id), não por número: as telas visíveis mudam conforme as respostas. parou_aqui = última tela de quem não terminou.
      'etapas_quiz', (select coalesce(jsonb_agg(jsonb_build_object('step', step, 'id', id, 'visitantes', n, 'parou_aqui', parou,
                        'seg_mediana', seg) order by step, id), '[]') from (
                select sv.id, min(sv.step) step, count(distinct sv.visitor_id) n,
                  (select count(*) from eb.quiz q where not q.completou and q.ultima_etapa_id = sv.id
                     and q.visitor_id in (select x.visitor_id from ev x where x.name = 'quiz_step_view')) parou,
                  round((percentile_cont(0.5) within group (order by sv.seg) filter (where sv.seg between 0 and 600))::numeric, 1) seg
                from (select e2.visitor_id, e2.props->>'id' id, (e2.props->>'step')::int step,
                        extract(epoch from (lead(e2.ts) over (partition by e2.visitor_id order by e2.ts) - e2.ts)) seg
                      from eb.events e2
                      where e2.name = 'quiz_step_view' and e2.ts >= de and e2.ts < ate and not e2.is_bot and e2.visitor_id is not null and not (e2.visitor_id = any(vt))) sv
                where sv.id is not null
                group by sv.id) s),
      'abandono_quiz', (select jsonb_build_object(
                  'intercept', count(distinct visitor_id) filter (where name = 'quiz_abandon_intercept'),
                  'recuperou', count(distinct visitor_id) filter (where name = 'quiz_abandon_recovered')) from ev),
      'vsl', (select coalesce(jsonb_agg(jsonb_build_object('vsl', vsl, 'marco', marco, 'visitantes', n) order by vsl, ordem), '[]') from (
                select props->>'vsl' vsl,
                  case name when 'vsl_play' then 'play' when 'vsl_progress' then (props->>'pct') || '%' when 'vsl_pitch' then 'pitch' else 'fim' end marco,
                  case name when 'vsl_play' then 0 when 'vsl_progress' then (props->>'pct')::int when 'vsl_pitch' then 90 else 100 end ordem,
                  count(distinct visitor_id) n
                from ev where name in ('vsl_play', 'vsl_progress', 'vsl_pitch', 'vsl_end') group by 1, 2, 3) v),
      -- chat do upsell/downsell: cada etapa (pergunta ou card), quantas viram, responderam, tempo até responder e onde saíram
      'etapas_chat', (select coalesce(jsonb_agg(jsonb_build_object('step', st, 'ordem', ordem, 'viram', viram, 'responderam', resp,
                        'seg_mediana', segm, 'pararam_aqui', parou) order by ordem, st), '[]') from (
                select x.st, min(x.n) ordem,
                  count(distinct x.visitor_id) filter (where x.name = 'chat_step_view') viram,
                  count(distinct x.visitor_id) filter (where x.name = 'chat_step') resp,
                  round((percentile_cont(0.5) within group (order by x.seg) filter (where x.name = 'chat_step'))::numeric, 1) segm,
                  count(distinct x.visitor_id) filter (where x.name = 'chat_leave' and not x.respondeu and x.resultado = '') parou
                from (select name, visitor_id,
                        case when name = 'chat_leave' then props->>'ultima_etapa' else coalesce(props->>'etapa', props->>'step') end st,
                        nullif(props->>'n', '')::numeric n, nullif(props->>'seg_resposta', '')::numeric seg,
                        coalesce((props->>'respondeu')::boolean, false) respondeu, coalesce(props->>'resultado', '') resultado
                      from ev where name in ('chat_step_view', 'chat_step', 'chat_leave')) x
                where x.st is not null group by x.st) c),
      'chat', (select jsonb_build_object(
                  'abriram', count(distinct visitor_id) filter (where name = 'upsell_view'),
                  'viram_oferta', count(distinct visitor_id) filter (where name = 'upsell_offer_view'),
                  'aceitaram_oferta', count(distinct visitor_id) filter (where name = 'upsell_accept'),
                  'pix_pago_oferta', count(distinct visitor_id) filter (where name = 'upsell_pix_pago'),
                  'viram_downsell', count(distinct visitor_id) filter (where name = 'downsell_offer_view'),
                  'aceitaram_downsell', count(distinct visitor_id) filter (where name = 'downsell_accept'),
                  'pix_pago_downsell', count(distinct visitor_id) filter (where name = 'downsell_pix_pago'),
                  'foram_pro_app', count(distinct visitor_id) filter (where name = 'upsell_to_app')) from ev),
      'saida', (select jsonb_build_object(
                  'sinal', count(distinct visitor_id) filter (where name = 'exit_signal'),
                  'popup', count(distinct visitor_id) filter (where name = 'exit_offer_view'),
                  'clique', count(distinct visitor_id) filter (where name = 'exit_offer_click')) from ev)
    ) into r;

  elsif p_q = 'respostas' then
    -- cada opção de cada pergunta: quantas escolheram e quantas dessas chegaram à oferta, ao checkout e compraram o front
    with q as (
      select q.visitor_id, q.respostas, q.completou from eb.quiz q join eb.visitors v using (visitor_id)
      where not v.is_bot and not (q.visitor_id = any(vt)) and coalesce(q.iniciado_em, q.atualizado_em) >= de and coalesce(q.iniciado_em, q.atualizado_em) < ate),
    resp as (
      select q.visitor_id, kv.key pergunta,
        case when jsonb_typeof(kv.value) = 'array' then a.v else kv.value #>> '{}' end opcao
      from q cross join lateral jsonb_each(q.respostas) kv
      left join lateral jsonb_array_elements_text(case when jsonb_typeof(kv.value) = 'array' then kv.value else '[]' end) a(v) on true
      where kv.key not in ('nome') and (jsonb_typeof(kv.value) <> 'array' or a.v is not null)),
    alc as (
      select e.visitor_id, bool_or(e.name = 'offer_view') oferta, bool_or(e.name in ('cta_click', 'exit_offer_click')) checkout
      from eb.events e where e.visitor_id in (select visitor_id from q) and e.name in ('offer_view', 'cta_click', 'exit_offer_click') group by 1),
    cmp as (select distinct visitor_id from eb.orders where (p_testes or not is_test) and status = 'paid' and produto = 'front' and visitor_id in (select visitor_id from q)),
    tot as (select pergunta, count(distinct visitor_id) n from resp group by 1)
    select jsonb_build_object(
      'respondentes', (select count(*) from q),
      'completaram', (select count(*) from q where completou),
      'perguntas', (select coalesce(jsonb_object_agg(pergunta, linhas), '{}') from (
        select r.pergunta, jsonb_agg(jsonb_build_object('opcao', r.opcao, 'qtd', r.qtd, 'pct', round(100.0 * r.qtd / nullif(t.n, 0), 1),
                 'oferta', r.oferta, 'checkout', r.checkout, 'compras', r.compras) order by r.qtd desc) linhas
        from (select resp.pergunta, coalesce(resp.opcao, '(vazio)') opcao, count(distinct resp.visitor_id) qtd,
                count(distinct resp.visitor_id) filter (where alc.oferta) oferta,
                count(distinct resp.visitor_id) filter (where alc.checkout) checkout,
                count(distinct resp.visitor_id) filter (where cmp.visitor_id is not null) compras
              from resp left join alc using (visitor_id) left join cmp using (visitor_id)
              group by 1, 2) r join tot t using (pergunta)
        group by r.pergunta) x)
    ) into r;

  elsif p_q = 'receita' then
    with o as (select o.*, v.angle, v.arm from eb.orders o left join eb.visitors v using (visitor_id)
               where (p_testes or not o.is_test) and coalesce(o.pago_em, o.criado_em) >= de and coalesce(o.pago_em, o.criado_em) < ate)
    select jsonb_build_object(
      'dia', (select coalesce(jsonb_agg(x order by x->>'dia'), '[]') from (select jsonb_build_object('dia', (coalesce(pago_em, criado_em) at time zone 'America/Sao_Paulo')::date,
                'pagos', count(*) filter (where status = 'paid'), 'bruto', coalesce(sum(valor_venda) filter (where status = 'paid'), 0),
                'liquido', coalesce(sum(net) filter (where status = 'paid'), 0)) x from o group by (coalesce(pago_em, criado_em) at time zone 'America/Sao_Paulo')::date) d),
      'produto', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('produto', produto, 'tipo', coalesce(nullif(offer_type, ''), 'main'),
                'pagos', count(*) filter (where status = 'paid'), 'bruto', coalesce(sum(valor_venda) filter (where status = 'paid'), 0),
                'liquido', coalesce(sum(net) filter (where status = 'paid'), 0), 'pendentes', count(*) filter (where status = 'waiting_payment'),
                'recusados', count(*) filter (where status = 'refused'), 'devolvidos', count(*) filter (where status in ('refunded', 'chargedback'))) x
                from o group by produto, coalesce(nullif(offer_type, ''), 'main')) p),
      'metodo', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('metodo', coalesce(metodo, '-'), 'total', count(*),
                'pagos', count(*) filter (where status in ('paid', 'refunded', 'chargedback')), 'bruto', coalesce(sum(valor_venda) filter (where status = 'paid'), 0)) x from o group by metodo) m),
      'criativo', (select coalesce(jsonb_agg(x order by (x->>'bruto')::numeric desc), '[]') from (select jsonb_build_object('criativo', coalesce(eb.utm_nome(utm_content), '(sem utm)'),
                'ad_id', eb.utm_id(utm_content), 'campanha', eb.utm_nome(max(utm_campaign)), 'pagos', count(*) filter (where status = 'paid'), 'bruto', coalesce(sum(valor_venda) filter (where status = 'paid'), 0),
                'liquido', coalesce(sum(net) filter (where status = 'paid'), 0)) x from o group by utm_content) c),
      'braco', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('braco', coalesce(arm, '-'), 'angulo', coalesce(angle, '-'),
                'pagos', count(*) filter (where status = 'paid'), 'bruto', coalesce(sum(valor_venda) filter (where status = 'paid'), 0)) x from o group by arm, angle) b),
      'cupom', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('cupom', coalesce(cupom, '(sem)'), 'pagos', count(*) filter (where status = 'paid'),
                'bruto', coalesce(sum(valor_venda) filter (where status = 'paid'), 0)) x from o group by cupom) cu),
      'reembolso_dias', (select coalesce(jsonb_agg(to_jsonb(rr) order by rr.dias_ate_devolver), '[]') from eb.v_reembolso_por_dia rr),
      'recusas', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('categoria', coalesce(recusa_categoria, '-'), 'motivo', max(recusa_motivo), 'qtd', count(*)) x
                from o where status = 'refused' group by recusa_categoria) rc)
    ) into r;

  elsif p_q = 'segmentos' then
    select jsonb_build_object(
      'pix_pendente', (select jsonb_build_object('total', count(*), 'linhas', coalesce(jsonb_agg(to_jsonb(s) - 'pix_code' - 'rn' order by s.criado_em desc) filter (where rn <= 100), '[]'))
                       from (select *, row_number() over (order by criado_em desc) rn from eb.seg_pix_pendente) s),
      'cartao_recusado', (select jsonb_build_object('total', count(*), 'linhas', coalesce(jsonb_agg(to_jsonb(s) - 'rn' order by s.criado_em desc) filter (where rn <= 100), '[]'))
                       from (select *, row_number() over (order by criado_em desc) rn from eb.seg_cartao_recusado) s),
      'checkout_abandonado', (select jsonb_build_object('total', count(*), 'linhas', coalesce(jsonb_agg(to_jsonb(s) - 'checkout_url' - 'rn' order by s.criado_em desc) filter (where rn <= 100), '[]'))
                       from (select *, row_number() over (order by criado_em desc) rn from eb.seg_checkout_abandonado) s),
      'comprou_sem_upsell', (select jsonb_build_object('total', count(*), 'linhas', coalesce(jsonb_agg(to_jsonb(s) - 'rn' order by s.pago_em desc) filter (where rn <= 100), '[]'))
                       from (select *, row_number() over (order by pago_em desc) rn from eb.seg_comprou_sem_upsell) s),
      'reembolsou', (select jsonb_build_object('total', count(*), 'linhas', coalesce(jsonb_agg(to_jsonb(s) - 'rn' order by s.reembolsado_em desc) filter (where rn <= 100), '[]'))
                       from (select *, row_number() over (order by reembolsado_em desc nulls last) rn from eb.seg_reembolsou) s),
      'dores', (select coalesce(jsonb_object_agg(coalesce(dor_principal, '(sem quiz)'), n), '{}') from (
                  select dor_principal, count(*) n from eb.quiz where completou and not (visitor_id = any(vt)) and completou_em >= de and completou_em < ate group by 1) d)
    ) into r;

  elsif p_q = 'cliente' then
    if coalesce(btrim(p_email), '') = '' then return jsonb_build_object('erro', 'informe o e-mail'); end if;
    with c as (select * from eb.contacts where email = lower(btrim(p_email))),
    vs as (select visitor_id from eb.contact_visitors where contact_id in (select contact_id from c)
           union select visitor_id from eb.orders where email = lower(btrim(p_email)) and visitor_id is not null)
    select jsonb_build_object(
      'pessoa', (select to_jsonb(x) from eb.v_cliente_360 x where x.contact_id in (select contact_id from c)),
      'visitantes', (select coalesce(jsonb_agg(to_jsonb(v) - 'ip' - 'ua' order by v.first_seen), '[]') from eb.visitors v where v.visitor_id in (select visitor_id from vs)),
      'quiz', (select coalesce(jsonb_agg(to_jsonb(q)), '[]') from eb.v_quiz q where q.visitor_id in (select visitor_id from vs)),
      'pedidos', (select coalesce(jsonb_agg(to_jsonb(o) - 'pix_code' order by o.criado_em), '[]') from eb.orders o where o.email = lower(btrim(p_email))),
      'abandonos', (select coalesce(jsonb_agg(to_jsonb(a) order by a.criado_em), '[]') from eb.checkout_abandonments a where a.email = lower(btrim(p_email))),
      'formularios', (select coalesce(jsonb_agg(jsonb_build_object('tipo', f.tipo, 'quando', f.recebido_em, 'payload', f.payload) order by f.recebido_em), '[]')
                      from eb.forms f where f.contact_id in (select contact_id from c)),
      'jornada', (select coalesce(jsonb_agg(jsonb_build_object('ts', e.ts, 'evento', e.name, 'pagina', e.page, 'props', e.props) order by e.ts), '[]')
                  from (select * from eb.events where visitor_id in (select visitor_id from vs) order by ts desc limit 300) e)
    ) into r;

  elsif p_q = 'alertas' then
    select jsonb_build_object(
      'saude', (select to_jsonb(s) from eb.v_saude s),
      'alertas', (select coalesce(jsonb_agg(to_jsonb(a) order by a.criado_em desc), '[]') from (select * from eb.alerts order by criado_em desc limit 150) a),
      'conciliacoes', (select coalesce(jsonb_agg(to_jsonb(s) order by s.id desc), '[]') from (select * from eb.sync_runs order by id desc limit 20) s),
      'capi', (select coalesce(jsonb_agg(jsonb_build_object('evento', event_name, 'origem', origem, 'ok', ok_n, 'erro', erro_n)), '[]') from (
                select event_name, origem, count(*) filter (where ok) ok_n, count(*) filter (where not ok) erro_n
                from eb.capi_log where enviado_em > now() - interval '7 days' group by 1, 2) c)
    ) into r;
  else
    r := jsonb_build_object('erro', 'consulta desconhecida');
  end if;
  return r;
end $$;
