with p as (select ($1::jsonb) j), t as (select j->>'tel' tel, eb.fone_wa(j->>'tel') telw, right(regexp_replace(coalesce(j->>'tel',''),'\D','','g'),8) t8, nullif(j->>'wamid','') wamid from p),
o as (select o.produto, o.nome, o.pago_em from eb.orders o, t where o.status = 'paid' and not coalesce(o.is_test, false) and t.t8 <> '' and right(regexp_replace(coalesce(o.telefone,''),'\D','','g'),8) = t.t8),
d0 as (select (date_trunc('day', now() at time zone 'America/Sao_Paulo')) at time zone 'America/Sao_Paulo' inicio),
ev as (select e.name, e.ts, e.props from eb.events e, t where e.name in ('ia_resposta', 'ia_limite') and e.props->>'telefone' = t.tel and e.ts > now() - interval '2 days')
select jsonb_build_object(
  'gv', coalesce(nullif(eb.cfg('graph_version'), ''), 'v23.0'), 'phone_id', eb.cfg('wa_phone_id'), 'app_url', coalesce(nullif(eb.cfg('app_url'), ''), 'https://escoladobumbum.com.br/app/'),
  'modelo', coalesce(nullif(eb.cfg('ia_modelo'), ''), 'google/gemini-2.5-flash-lite'), 'modelo_reserva', coalesce(nullif(eb.cfg('ia_modelo_reserva'), ''), 'google/gemini-3.1-flash-lite'),
  'max_dia', coalesce(nullif(eb.cfg('ia_max_respostas_dia'), '')::int, 20), 'max_brl_dia', coalesce(nullif(eb.cfg('ia_max_brl_dia'), '')::numeric, 2),
  'max_5min', coalesce(nullif(eb.cfg('ia_max_5min'), '')::int, 5), 'teto_brl_dia', coalesce(nullif(eb.cfg('ia_teto_brl_dia'), '')::numeric, 30), 'cambio', coalesce(nullif(eb.cfg('ia_cambio'), '')::numeric, 6),
  'bia_vendendo', coalesce(eb.cfg('acomp_vendendo'), '') = 'true',
  'contact_id', (select c0.contact_id from eb.contacts c0, t where eb.fone_wa(c0.telefone) = t.telw order by c0.contact_id limit 1),
  'compradora', exists (select 1 from o), 'produtos', coalesce((select jsonb_agg(distinct produto) from o), '[]'::jsonb),
  'nome', (select split_part(trim(nome), ' ', 1) from o where coalesce(nome, '') <> '' order by pago_em desc nulls last limit 1),
  'dias_compra', (select floor(extract(epoch from now() - min(pago_em)) / 86400)::int from o where produto = 'front'),
  'humano', exists (select 1 from eb.wa_humano h, t where h.telefone in (t.telw, t.tel) and h.ate > now()),
  'hoje_n', (select count(*) from ev, d0 where ev.name = 'ia_resposta' and ev.ts >= d0.inicio and coalesce(ev.props->>'fonte','') = 'ia'),
  'hoje_brl', (select coalesce(sum((ev.props->>'custo_brl')::numeric), 0) from ev, d0 where ev.ts >= d0.inicio),
  'n_5min', (select count(*) from ev where ev.name = 'ia_resposta' and ev.ts > now() - interval '5 minutes'),
  'limite_avisado', exists (select 1 from ev, d0 where ev.name = 'ia_limite' and ev.ts >= d0.inicio),
  'acesso_orientado', exists (select 1 from ev where ev.name = 'ia_resposta' and ev.props->>'motivo' ilike '%acesso%' and ev.ts > now() - interval '24 hours'),
  'global_brl', (select coalesce(sum((e.props->>'custo_brl')::numeric), 0) from eb.events e, d0 where e.name = 'ia_resposta' and e.ts >= d0.inicio),
  'historico', coalesce((select jsonb_agg(jsonb_build_object('quem', quem, 'texto', left(texto, 400)) order by ts) from (
      select * from (select e.recebido_em ts, 'ela' quem, e.texto from eb.wa_entrada e, t where e.telefone in (t.telw, t.tel) and coalesce(e.texto, '') not in ('', '[image]', '[audio]', '[video]', '[sticker]') and e.recebido_em > now() - interval '2 days' and e.wamid is distinct from t.wamid
        union all select ev.ts, 'assistente', ev.props->>'resposta' from ev where ev.name = 'ia_resposta') y order by ts desc limit 6) x), '[]'::jsonb)
) as c from t
