with p as (select ($1::jsonb) j),
ins as (insert into eb.wa_envios (contact_id, telefone, regua, passo, ref, tipo, status, modo, custo)
  select coalesce((j->>'contact_id')::bigint, 0), eb.fone_wa(j->>'telefone'), 'conversa', 'ia', coalesce(nullif(j->>'wamid', ''), 'ia_' || md5(random()::text)), 'sessao', 'pendente', eb.cfg('wa_modo'), 0 from p
  on conflict (contact_id, regua, ref, passo) do nothing returning id)
select (select id from ins) envio_id, j->>'telefone' telefone, j->>'gv' gv, j->>'phone_id' phone_id, j->>'resposta' resposta from p
