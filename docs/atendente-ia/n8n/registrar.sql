with p as (select ($1::jsonb) j),
ins as (insert into eb.events (event_id, name, ts, props) select 'ia:' || coalesce(nullif(j->>'wamid', ''), md5(random()::text)) || ':' || (extract(epoch from clock_timestamp()) * 1000)::bigint, j->>'evento', now(),
          jsonb_build_object('telefone', j->>'telefone', 'entrada', j->>'entrada', 'resposta', j->>'resposta', 'equipe', (j->>'equipe')::boolean, 'motivo', j->>'motivo', 'fonte', j->>'fonte',
            'modelo', j->>'modelo', 'custo_brl', coalesce((j->>'custo_brl')::numeric, 0), 'tokens_in', (j->>'tokens_in')::int, 'tokens_out', (j->>'tokens_out')::int, 'oferta_bia', (j->>'oferta_bia')::boolean,
            'enviado', (j->>'enviado')::boolean, 'wamid_saida', j->>'wamid_saida', 'erro_api', j->>'erro_api') from p returning 1),
hum as (insert into eb.wa_humano (telefone, ate) select eb.fone_wa(j->>'telefone'), now() + interval '12 hours' from p where (j->>'equipe')::boolean
          on conflict (telefone) do update set ate = greatest(eb.wa_humano.ate, excluded.ate), atualizado_em = now() returning 1),
res as (select eb.wa_resultado(jsonb_build_object('envio_id', (j->>'envio_id')::bigint, 'canal', 'whatsapp', 'ok', coalesce((j->>'enviado')::boolean, false),
            'wamid', nullif(j->>'wamid_saida', ''), 'wamids', case when coalesce(j->>'wamid_saida', '') <> '' then jsonb_build_array(j->>'wamid_saida') else '[]'::jsonb end,
            'erro', case when coalesce((j->>'enviado')::boolean, false) then null else jsonb_build_object('code', coalesce((j->>'erro_code')::int, 0), 'message', coalesce(j->>'erro_msg', 'falha no envio da IA')) end)) r
          from p where coalesce(j->>'envio_id', '') <> '')
select (select count(*) from ins) gravou, (select count(*) from hum) humano, (select r->>'ok' from res) resultado
