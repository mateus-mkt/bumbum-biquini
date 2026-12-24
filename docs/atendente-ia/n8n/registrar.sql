with p as (select ($1::jsonb) j),
ins as (insert into eb.events (event_id, name, ts, props) select 'ia:' || coalesce(nullif(j->>'wamid', ''), md5(random()::text)) || ':' || (extract(epoch from clock_timestamp()) * 1000)::bigint, j->>'evento', now(),
          jsonb_build_object('telefone', j->>'telefone', 'entrada', j->>'entrada', 'resposta', j->>'resposta', 'equipe', (j->>'equipe')::boolean, 'motivo', j->>'motivo', 'fonte', j->>'fonte',
            'modelo', j->>'modelo', 'custo_brl', coalesce((j->>'custo_brl')::numeric, 0), 'tokens_in', (j->>'tokens_in')::int, 'tokens_out', (j->>'tokens_out')::int, 'oferta_bia', (j->>'oferta_bia')::boolean,
            'enviado', (j->>'enviado')::boolean, 'wamid_saida', j->>'wamid_saida', 'erro_api', j->>'erro_api') from p returning 1),
hum as (insert into eb.wa_humano (telefone, ate) select j->>'telefone', now() + interval '12 hours' from p where (j->>'equipe')::boolean
          on conflict (telefone) do update set ate = greatest(eb.wa_humano.ate, excluded.ate), atualizado_em = now() returning 1)
select (select count(*) from ins) gravou, (select count(*) from hum) humano
