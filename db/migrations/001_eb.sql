-- ============================================================
-- Escola · banco próprio (fonte da verdade do rastreamento)
-- Postgres 17 no Easypanel (serviço sites/eb-db, banco "eb").
-- Idempotente: pode rodar de novo sem perder dados.
-- Regras de negócio da ingestão ficam AQUI (funções eb.ingest_*); o n8n só recebe, valida a
-- origem e chama as funções. Ver docs/banco-eb.md.
-- ============================================================
create schema if not exists eb;

-- ---------- Configuração (segredos ficam aqui, não nos nós do n8n) ----------
create table if not exists eb.config (
  chave       text primary key,
  valor       text,
  descricao   text,
  atualizado_em timestamptz not null default now()
);
insert into eb.config (chave, valor, descricao) values
  ('cakto_secret', '', 'secret do webhook da Cakto (94725). Vazio = descarta tudo (falha fechado)'),
  ('pixel_id', '29533713639628194', 'Pixel Meta do Efeito Biquíni'),
  ('test_event_code', '', 'código do Test Events da Meta (vazio em produção)'),
  ('app_url', 'https://escoladobumbum.com.br/app/', 'URL do app (link de acesso)'),
  ('site_url', 'https://escoladobumbum.com.br', 'URL do site (event_source_url padrão)'),
  ('emails_teste', '', 'padrões ILIKE separados por vírgula: pedidos desses e-mails viram is_test'),
  ('graph_version', 'v27.0', 'versão da Graph API da Meta usada na CAPI (v27.0 = mais nova em 14/12/2026; a v24.0 já avisa depreciação)'),
  ('dash_token', '', 'token que o nginx do /dash manda no header X-Dash-Token (mesmo valor de DASH_N8N_TOKEN)')
on conflict (chave) do nothing;

-- versão antiga gravada na 1ª migração → sobe para a atual
update eb.config set valor = 'v27.0', atualizado_em = now() where chave = 'graph_version' and valor in ('', 'v21.0', 'v24.0');

create or replace function eb.cfg(p_chave text) returns text language sql stable as
$$ select coalesce((select valor from eb.config where chave = p_chave), '') $$;

-- ---------- Produtos (id do produto na Cakto → slug do funil) ----------
create table if not exists eb.produtos (
  produto_cakto text primary key,
  slug          text not null,
  nome          text not null
);
insert into eb.produtos values
  ('307c4f62-5de7-4575-b01e-a0a437c0dc6c', 'front',      'Efeito Biquíni'),
  ('b1b5c306-eea0-4e62-abba-77f2e6699758', 'acelerador', 'Bumbum Sob Medida'),
  ('cce22fa8-a216-48a3-b8f7-3fdc35ff4640', 'lista',      'Mercado do Bumbum'),
  ('149d8c75-571d-4fd7-b10f-57ff31d59f8f', 'barriga',    'Barriga de Biquíni'),
  ('85e53768-fc1b-43eb-8e1c-2910746b0d71', 'cha',        'Shot Ativa Bumbum'),
  ('3e916d27-e108-49c3-9e29-e1d5ce2273b6', 'combo',      'Kit Biquíni Completo'),
  ('4d9eed01-df66-46c6-a1ac-937a06cd16cf', 'lisinho',    'Bumbum Lisinho'),
  ('9d8cd5cf-af17-4999-8c0e-891f71d0b2ca', 'cadeira',    'Bumbum na Cadeira'),
  ('843928ff-7211-4c2a-8075-64f18a14ef5e', 'dupla',      'Dupla Bumbum Lisinho + Cadeira'),
  ('2172f928-118f-4c9a-ac22-19591653fa60', 'vespera',    'Protocolo Véspera')
  -- (19/12) A conta da Cakto também tem produtos de OUTRO negócio (Palavras Certas, Preparada para o Sim, Filtro do Sim).
  -- Produto fora desta tabela e sem nome reconhecível (eb.produto_slug) não é venda da Escola: a conciliação ignora,
  -- e o webhook grava como 'desconhecido', sem Purchase, sem e-mail de acesso e sem régua.
on conflict (produto_cakto) do update set slug = excluded.slug, nome = excluded.nome;

-- ---------- Utilitários ----------
create or replace function eb.sha256(p text) returns text language sql immutable as
$$ select case when p is null or p = '' then null else encode(sha256(convert_to(p, 'UTF8')), 'hex') end $$;

create or replace function eb.txt(p jsonb, p_max int default 300) returns text language sql immutable as
$$ select nullif(left(btrim(regexp_replace(case when p is null or jsonb_typeof(p) = 'null' then '' when jsonb_typeof(p) = 'string' then p #>> '{}' else p::text end, '[<>]', '', 'g')), p_max), '') $$;

create or replace function eb.num(p jsonb) returns numeric language plpgsql immutable as $$
begin
  if p is null or jsonb_typeof(p) = 'null' then return null; end if;
  return nullif(p #>> '{}', '')::numeric;
exception when others then return null;
end $$;

-- UTM no padrão Utmify ("nome|id"): id numérico depois do último "|" e o nome sem ele
create or replace function eb.utm_id(p text) returns text language sql immutable as
$$ select left(substring(coalesce(p, '') from '\|\s*([0-9]{5,30})\s*$'), 40) $$;

create or replace function eb.utm_nome(p text) returns text language sql immutable as
$$ select nullif(btrim(regexp_replace(coalesce(p, ''), '\|\s*[0-9]{5,30}\s*$', '')), '') $$;

create or replace function eb.ts(p jsonb) returns timestamptz language plpgsql immutable as $$
begin
  if p is null or jsonb_typeof(p) = 'null' or (p #>> '{}') = '' then return null; end if;
  if jsonb_typeof(p) = 'number' then
    -- epoch em ms (site) ou s
    return to_timestamp(case when (p #>> '{}')::numeric > 1e11 then (p #>> '{}')::numeric / 1000 else (p #>> '{}')::numeric end);
  end if;
  return (p #>> '{}')::timestamptz;
exception when others then return null;
end $$;

create or replace function eb.fone(p text) returns text language sql immutable as $$
  select case
    when d = '' then null
    when length(d) in (10, 11) then '55' || d
    when length(d) between 12 and 13 and d like '55%' then d
    else d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') d) x
$$;

-- robôs: rastreador/revisão de anúncio da Meta (faixas públicas do AS32934) + UA de robô/headless (inclui o smoke e2e)
create or replace function eb.is_bot(p_ip text, p_ua text) returns boolean language plpgsql immutable as $$
declare v inet;
begin
  if coalesce(p_ua, '') ~* '(facebookexternalhit|facebot|facebookcatalog|meta-externalagent|bot\y|crawler|spider|headlesschrome|lighthouse|preview)' then
    return true;
  end if;
  begin v := split_part(coalesce(p_ip, ''), ',', 1)::inet; exception when others then return false; end;
  return v <<= any (array['66.220.144.0/20','69.63.176.0/20','69.171.224.0/19','173.252.64.0/18','31.13.24.0/21',
                          '31.13.64.0/18','157.240.0.0/16','129.134.0.0/16','204.15.20.0/22','2a03:2880::/32']::inet[]);
end $$;

create or replace function eb.is_test_email(p_email text) returns boolean language sql stable as $$
  select coalesce(p_email, '') <> '' and exists (
    select 1 from unnest(string_to_array(eb.cfg('emails_teste'), ',')) pat
    where btrim(pat) <> '' and lower(p_email) ilike btrim(pat))
$$;

-- ---------- Alertas (também aparecem no /dash) ----------
create table if not exists eb.alerts (
  id          bigserial primary key,
  origem      text not null,
  tipo        text not null,
  severidade  text not null default 'aviso',   -- info | aviso | critico
  detalhe     text,
  criado_em   timestamptz not null default now(),
  resolvido_em timestamptz
);
create index if not exists alerts_criado on eb.alerts (criado_em desc);

create or replace function eb.alerta(p_origem text, p_tipo text, p_detalhe text, p_sev text default 'aviso')
returns bigint language sql as $$
  insert into eb.alerts (origem, tipo, detalhe, severidade) values (p_origem, p_tipo, left(p_detalhe, 2000), coalesce(p_sev, 'aviso'))
  returning id
$$;

-- ---------- Pessoas ----------
create table if not exists eb.contacts (
  contact_id  bigserial primary key,
  email       text unique,
  telefone    text,
  nome        text,
  origem      text,
  criado_em   timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists contacts_tel on eb.contacts (telefone);

create table if not exists eb.visitors (
  visitor_id  text primary key,
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  -- first-touch (nunca sobrescrito; só preenche o que estiver vazio)
  ft_source text, ft_medium text, ft_campaign text, ft_content text, ft_term text, ft_utm_id text,
  ft_fbclid text, ft_campaign_id text, ft_adset_id text, ft_ad_id text, ft_placement text, ft_src text,
  ft_landing text, ft_referrer text, ft_ts timestamptz,
  -- last-touch (valor vazio nunca apaga o anterior)
  lt_source text, lt_medium text, lt_campaign text, lt_content text, lt_term text,
  lt_fbclid text, lt_campaign_id text, lt_adset_id text, lt_ad_id text, lt_src text,
  fbp text, fbc text, ip text, ua text,
  arm text, angle text,
  is_bot boolean not null default false,
  contact_id bigint references eb.contacts(contact_id),
  ultimo_evento text, ultima_pagina text,
  eventos int not null default 0
);
create index if not exists visitors_contact on eb.visitors (contact_id);
create index if not exists visitors_first on eb.visitors (first_seen);

create table if not exists eb.contact_visitors (
  contact_id  bigint not null references eb.contacts(contact_id),
  visitor_id  text not null,
  origem      text,
  criado_em   timestamptz not null default now(),
  primary key (contact_id, visitor_id)
);
create index if not exists cv_visitor on eb.contact_visitors (visitor_id);

-- liga e-mail/telefone/nome a uma pessoa e (se houver) ao visitante. Devolve contact_id.
create or replace function eb.link_contact(p_email text, p_tel text, p_nome text, p_visitor text, p_origem text)
returns bigint language plpgsql as $$
declare v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
        v_tel text := eb.fone(p_tel);
        v_nome text := nullif(left(btrim(coalesce(p_nome, '')), 120), '');
        v_id bigint;
begin
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_email := null; end if;
  if v_email is null and v_tel is null then
    if p_visitor is not null then select contact_id into v_id from eb.visitors where visitor_id = p_visitor; end if;
    return v_id;
  end if;
  if v_email is not null then select contact_id into v_id from eb.contacts where email = v_email; end if;
  if v_id is null and v_tel is not null then
    select contact_id into v_id from eb.contacts where telefone = v_tel and (v_email is null or email is null) order by contact_id limit 1;
  end if;
  if v_id is null then
    insert into eb.contacts (email, telefone, nome, origem) values (v_email, v_tel, v_nome, p_origem)
    on conflict (email) do update set atualizado_em = now()
    returning contact_id into v_id;
  else
    update eb.contacts set email = coalesce(email, v_email), telefone = coalesce(v_tel, telefone),
      nome = case when length(coalesce(v_nome, '')) > length(coalesce(nome, '')) then v_nome else nome end,  -- nome mais completo vence
      atualizado_em = now() where contact_id = v_id;
  end if;
  if nullif(p_visitor, '') is not null then
    insert into eb.contact_visitors (contact_id, visitor_id, origem) values (v_id, p_visitor, p_origem) on conflict do nothing;
    update eb.visitors set contact_id = coalesce(contact_id, v_id) where visitor_id = p_visitor;
  end if;
  return v_id;
end $$;

-- ---------- Eventos do site (log append-only de TODOS os eventos) ----------
create table if not exists eb.events (
  event_id    text primary key,
  visitor_id  text,
  session_id  text,
  name        text not null,
  ts          timestamptz not null,
  recebido_em timestamptz not null default now(),
  page        text,
  url         text,
  referrer    text,
  arm         text,
  angle       text,
  funnel_version text,
  utm_source  text, utm_campaign text, utm_content text,
  props       jsonb,
  ip          text,
  ua          text,
  is_bot      boolean not null default false,
  capi        boolean not null default false
);
create index if not exists events_visitor on eb.events (visitor_id, ts);
create index if not exists events_name on eb.events (name, ts);
create index if not exists events_ts on eb.events (ts);

-- ---------- Quiz (1 linha por visitante) ----------
create table if not exists eb.quiz (
  visitor_id    text primary key,
  nome          text,
  respostas     jsonb not null default '{}',
  dor_principal text,
  dores         text[],
  ultima_etapa  int,
  ultima_etapa_id text,
  total_etapas  int,
  completou     boolean not null default false,
  iniciado_em   timestamptz,
  completou_em  timestamptz,
  atualizado_em timestamptz not null default now()
);

-- ---------- Formulários (ficha de garantia, respostas do chat, relatos, lead) ----------
create table if not exists eb.forms (
  id          bigserial primary key,
  tipo        text not null,
  visitor_id  text,
  contact_id  bigint references eb.contacts(contact_id),
  email       text,
  telefone    text,
  nome        text,
  payload     jsonb,
  recebido_em timestamptz not null default now()
);
create index if not exists forms_tipo on eb.forms (tipo, recebido_em);

-- ---------- Pedidos da Cakto ----------
create table if not exists eb.orders (
  order_id      text primary key,          -- data.id da Cakto
  ref_id        text,
  parent_order  text,
  offer_type    text,                      -- main | upsell | downsell | orderbump
  produto       text,                      -- slug do funil (eb.produtos)
  produto_cakto text,
  produto_nome  text,
  oferta_id     text,
  oferta_nome   text,
  status        text,                      -- paid | waiting_payment | refused | refunded | chargedback | canceled ...
  metodo        text,
  base_amount   numeric(12,2),
  discount      numeric(12,2),
  amount        numeric(12,2),             -- o que o comprador pagou (inclui taxa do comprador)
  charged_fees  numeric(12,2),             -- taxa paga pelo comprador (ex.: Pix R$ 0,99)
  fees          numeric(12,2),             -- taxa da Cakto sobre o produtor
  valor_venda   numeric(12,2),             -- amount − charged_fees (vai p/ Meta/Utmify)
  net           numeric(12,2),             -- líquido do produtor (commissions)
  installments  int,
  cupom         text,
  recusa_motivo text,
  recusa_categoria text,
  refund_reason text,
  refund_request jsonb,
  pix_code      text,
  pix_expira    timestamptz,
  cartao_bandeira text,
  cartao_final  text,
  utm_source text, utm_medium text, utm_campaign text, utm_content text, utm_term text, src text,
  sck           text,
  visitor_id    text,
  fbc text, fbp text,
  checkout_url  text,
  contact_id    bigint references eb.contacts(contact_id),
  email         text,
  telefone      text,
  nome          text,
  criado_em     timestamptz,
  pago_em       timestamptz,
  reembolsado_em timestamptz,
  chargeback_em timestamptz,
  cancelado_em  timestamptz,
  ultimo_evento text,
  origem        text,                      -- webhook | conciliacao
  acesso_enviado_em timestamptz,
  is_test       boolean not null default false,
  recebido_em   timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists orders_email on eb.orders (email);
create index if not exists orders_visitor on eb.orders (visitor_id);
create index if not exists orders_status on eb.orders (status, criado_em);
create index if not exists orders_parent on eb.orders (parent_order);
create index if not exists orders_contact on eb.orders (contact_id);
-- hora do último webhook que mexeu no pedido: a conciliação não desfaz uma mudança recente do webhook (19/12)
alter table eb.orders add column if not exists ultimo_evento_em timestamptz;

create table if not exists eb.order_events (
  id          bigserial primary key,
  order_id    text not null,
  evento      text not null,
  origem      text not null default 'webhook',
  payload     jsonb not null,
  payload_md5 text not null,
  recebido_em timestamptz not null default now(),
  unique (order_id, evento, payload_md5)
);
create index if not exists oe_order on eb.order_events (order_id, recebido_em);

create table if not exists eb.checkout_abandonments (
  id          text primary key,
  nome        text,
  email       text,
  telefone    text,
  oferta_id   text,
  oferta_nome text,
  produto     text,
  valor       numeric(12,2),
  checkout_url text,
  sck         text,
  visitor_id  text,
  contact_id  bigint references eb.contacts(contact_id),
  criado_em   timestamptz,
  recebido_em timestamptz not null default now(),
  is_test     boolean not null default false
);
create index if not exists ab_email on eb.checkout_abandonments (email, criado_em);

-- ---------- Meta CAPI: prova de envio ----------
create table if not exists eb.capi_log (
  id          bigserial primary key,
  event_id    text,
  event_name  text,
  origem      text,                         -- site | cakto
  ok          boolean,
  status      int,
  events_received int,
  fbtrace_id  text,
  erro        text,
  enviado_em  timestamptz not null default now()
);
create index if not exists capi_event on eb.capi_log (event_id);
create index if not exists capi_quando on eb.capi_log (enviado_em desc);

-- ---------- Conciliação com a Cakto ----------
create table if not exists eb.sync_runs (
  id          bigserial primary key,
  iniciado_em timestamptz not null default now(),
  terminado_em timestamptz,
  lidos       int, inseridos int, atualizados int,
  erro        text
);

-- ============================================================
-- INGESTÃO: eventos do site
-- p_batch = { events: [ evt ] }, evt = envelope de track.js (+ capi, meta, private)
-- Devolve { recebidos, novos, capi: [ evento pronto pra Graph API ] } (só novos, não-robô, capi=true)
-- ============================================================
create or replace function eb.ingest_events(p_batch jsonb, p_ip text, p_ua text)
returns jsonb language plpgsql as $$
declare
  e jsonb; a jsonb; f jsonb; p jsonb; v_id text; v_name text; v_ts timestamptz; v_bot boolean;
  v_new int := 0; v_total int := 0; v_ins int; capi jsonb := '[]'::jsonb; ud jsonb; vis record;
  v_ip text := nullif(split_part(coalesce(p_ip, ''), ',', 1), '');
begin
  v_bot := eb.is_bot(v_ip, p_ua);
  -- evento e formulário do MESMO visitante chegam juntos (clique em comprar + lead): sem isto os dois travam um ao outro (deadlock) e o lead se perde
  perform pg_advisory_xact_lock(hashtext('eb:v:' || x.v)) from (select distinct eb.txt(ev->'visitor_id', 80) v from jsonb_array_elements(coalesce(p_batch->'events', '[]'::jsonb)) ev) x
    where x.v ~ '^[A-Za-z0-9_-]{8,80}$' order by x.v;
  for e in select * from jsonb_array_elements(coalesce(p_batch->'events', '[]'::jsonb)) loop
    v_total := v_total + 1;
    v_id := eb.txt(e->'visitor_id', 80);
    v_name := eb.txt(e->'name', 60);
    if v_name is null or eb.txt(e->'event_id', 80) is null then continue; end if;
    if v_id is not null and v_id !~ '^[A-Za-z0-9_-]{8,80}$' then v_id := null; end if;
    v_ts := coalesce(eb.ts(e->'ts'), now());
    if v_ts > now() + interval '1 day' or v_ts < now() - interval '30 days' then v_ts := now(); end if;
    a := coalesce(e->'attribution', '{}'::jsonb);
    f := coalesce(a->'first', '{}'::jsonb);
    p := coalesce(e->'props', '{}'::jsonb) - 'user_data';
    -- braço do A/B de captura (quiz | compra) vem no topo do evento: guarda em props p/ medir receita por visitante (/dash)
    if eb.txt(e->'captura', 10) in ('quiz', 'compra') then p := p || jsonb_build_object('captura', eb.txt(e->'captura', 10)); end if;
    if p ? 'captura' and coalesce(p->>'captura', '') not in ('quiz', 'compra') then p := p - 'captura'; end if;

    insert into eb.events (event_id, visitor_id, session_id, name, ts, page, url, referrer, arm, angle, funnel_version,
                           utm_source, utm_campaign, utm_content, props, ip, ua, is_bot, capi)
    values (eb.txt(e->'event_id', 80), v_id, eb.txt(e->'session_id', 80), v_name, v_ts, eb.txt(e->'page', 40),
            eb.txt(e->'url', 1000), eb.txt(e->'referrer', 1000), eb.txt(e->'arm', 10), eb.txt(e->'angle', 40),
            eb.txt(e->'funnel_version', 40), eb.txt(a->'utm_source', 150), eb.txt(a->'utm_campaign', 250),
            eb.txt(a->'utm_content', 250), p, v_ip, left(p_ua, 400), v_bot, coalesce((e->>'capi')::boolean, false))
    on conflict (event_id) do nothing;
    get diagnostics v_ins = row_count;
    if v_ins = 0 then continue; end if;   -- reenvio do mesmo evento: ignora
    v_new := v_new + 1;
    if v_id is null then continue; end if;

    -- visitante: first-touch só preenche vazio; last-touch não apaga com vazio
    insert into eb.visitors as vv (visitor_id, first_seen, last_seen,
      ft_source, ft_medium, ft_campaign, ft_content, ft_term, ft_utm_id, ft_fbclid, ft_campaign_id, ft_adset_id, ft_ad_id,
      ft_placement, ft_src, ft_landing, ft_referrer, ft_ts,
      lt_source, lt_medium, lt_campaign, lt_content, lt_term, lt_fbclid, lt_campaign_id, lt_adset_id, lt_ad_id, lt_src,
      fbp, fbc, ip, ua, arm, angle, is_bot, ultimo_evento, ultima_pagina, eventos)
    values (v_id, v_ts, v_ts,
      eb.txt(f->'utm_source',150), eb.txt(f->'utm_medium',150), eb.txt(f->'utm_campaign',250), eb.txt(f->'utm_content',250),
      eb.txt(f->'utm_term',250), eb.txt(f->'utm_id',100), eb.txt(f->'fbclid',300), coalesce(eb.txt(f->'campaign_id',40), eb.utm_id(f->>'utm_campaign')),
      coalesce(eb.txt(f->'adset_id',40), eb.utm_id(f->>'utm_medium')), coalesce(eb.txt(f->'ad_id',40), eb.utm_id(f->>'utm_content')), eb.txt(f->'placement',80), eb.txt(f->'src',150),
      eb.txt(f->'landing',300), eb.txt(f->'referrer',500), eb.ts(f->'ts'),
      eb.txt(a->'utm_source',150), eb.txt(a->'utm_medium',150), eb.txt(a->'utm_campaign',250), eb.txt(a->'utm_content',250),
      eb.txt(a->'utm_term',250), eb.txt(a->'fbclid',300), coalesce(eb.txt(a->'campaign_id',40), eb.utm_id(a->>'utm_campaign')),
      coalesce(eb.txt(a->'adset_id',40), eb.utm_id(a->>'utm_medium')), coalesce(eb.txt(a->'ad_id',40), eb.utm_id(a->>'utm_content')), eb.txt(a->'src',150),
      eb.txt(a->'fbp',200), eb.txt(a->'fbc',400), v_ip, left(p_ua, 400), eb.txt(e->'arm',10), eb.txt(e->'angle',40),
      v_bot, v_name, eb.txt(e->'page',40), 1)
    on conflict (visitor_id) do update set
      first_seen = least(vv.first_seen, excluded.first_seen),
      last_seen = greatest(vv.last_seen, excluded.last_seen),
      ft_source = coalesce(vv.ft_source, excluded.ft_source), ft_medium = coalesce(vv.ft_medium, excluded.ft_medium),
      ft_campaign = coalesce(vv.ft_campaign, excluded.ft_campaign), ft_content = coalesce(vv.ft_content, excluded.ft_content),
      ft_term = coalesce(vv.ft_term, excluded.ft_term), ft_utm_id = coalesce(vv.ft_utm_id, excluded.ft_utm_id),
      ft_fbclid = coalesce(vv.ft_fbclid, excluded.ft_fbclid), ft_campaign_id = coalesce(vv.ft_campaign_id, excluded.ft_campaign_id),
      ft_adset_id = coalesce(vv.ft_adset_id, excluded.ft_adset_id), ft_ad_id = coalesce(vv.ft_ad_id, excluded.ft_ad_id),
      ft_placement = coalesce(vv.ft_placement, excluded.ft_placement), ft_src = coalesce(vv.ft_src, excluded.ft_src),
      ft_landing = coalesce(vv.ft_landing, excluded.ft_landing), ft_referrer = coalesce(vv.ft_referrer, excluded.ft_referrer),
      ft_ts = coalesce(vv.ft_ts, excluded.ft_ts),
      lt_source = coalesce(excluded.lt_source, vv.lt_source), lt_medium = coalesce(excluded.lt_medium, vv.lt_medium),
      lt_campaign = coalesce(excluded.lt_campaign, vv.lt_campaign), lt_content = coalesce(excluded.lt_content, vv.lt_content),
      lt_term = coalesce(excluded.lt_term, vv.lt_term), lt_fbclid = coalesce(excluded.lt_fbclid, vv.lt_fbclid),
      lt_campaign_id = coalesce(excluded.lt_campaign_id, vv.lt_campaign_id), lt_adset_id = coalesce(excluded.lt_adset_id, vv.lt_adset_id),
      lt_ad_id = coalesce(excluded.lt_ad_id, vv.lt_ad_id), lt_src = coalesce(excluded.lt_src, vv.lt_src),
      fbp = coalesce(excluded.fbp, vv.fbp), fbc = coalesce(excluded.fbc, vv.fbc),
      ip = coalesce(excluded.ip, vv.ip), ua = coalesce(excluded.ua, vv.ua),
      arm = coalesce(excluded.arm, vv.arm), angle = coalesce(excluded.angle, vv.angle),
      is_bot = vv.is_bot or excluded.is_bot,
      ultimo_evento = case when excluded.last_seen >= vv.last_seen then excluded.ultimo_evento else vv.ultimo_evento end,
      ultima_pagina = case when excluded.last_seen >= vv.last_seen then excluded.ultima_pagina else vv.ultima_pagina end,
      eventos = vv.eventos + 1;

    -- quiz
    if v_name in ('quiz_start', 'quiz_step_view', 'quiz_answer', 'quiz_complete') then
      insert into eb.quiz (visitor_id, iniciado_em) values (v_id, v_ts) on conflict (visitor_id) do nothing;
      if v_name = 'quiz_start' then
        update eb.quiz set iniciado_em = least(coalesce(iniciado_em, v_ts), v_ts), atualizado_em = now() where visitor_id = v_id;
      elsif v_name = 'quiz_step_view' then
        update eb.quiz set
          ultima_etapa_id = case when coalesce((p->>'step')::int, 0) >= coalesce(ultima_etapa, -1) then eb.txt(p->'id', 40) else ultima_etapa_id end,
          ultima_etapa = greatest(coalesce(ultima_etapa, -1), coalesce((p->>'step')::int, 0)),
          total_etapas = coalesce((p->>'total')::int, total_etapas), atualizado_em = now()
        where visitor_id = v_id;
      elsif v_name = 'quiz_answer' and eb.txt(p->'id', 40) is not null and p->>'id' <> 'nome' then
        update eb.quiz set respostas = respostas || jsonb_build_object(p->>'id', p->'value'), atualizado_em = now() where visitor_id = v_id;
      elsif v_name = 'quiz_complete' then
        update eb.quiz set
          respostas = respostas || coalesce(case when jsonb_typeof(p->'answers') = 'object' then p->'answers' end, '{}'::jsonb),
          dor_principal = coalesce(eb.txt(p->'dor', 40), dor_principal),
          dores = coalesce((select array_agg(x) from jsonb_array_elements_text(case when jsonb_typeof(p->'dores') = 'array' then p->'dores' else '[]' end) x), dores),
          nome = coalesce(eb.txt(e->'private'->'nome', 60), nome),
          completou = true, completou_em = coalesce(completou_em, v_ts), atualizado_em = now()
        where visitor_id = v_id;
      end if;
    end if;

    -- CAPI (só novos, não-robô, marcados pelo site)
    if coalesce((e->>'capi')::boolean, false) and not v_bot and eb.txt(e->'meta'->'event_name', 60) is not null then
      select fbp, fbc into vis from eb.visitors where visitor_id = v_id;
      ud := jsonb_strip_nulls(jsonb_build_object(
        'external_id', jsonb_build_array(eb.sha256(v_id)),
        'fbp', coalesce(eb.txt(a->'fbp', 200), vis.fbp),
        'fbc', coalesce(eb.txt(a->'fbc', 400), vis.fbc),
        'client_ip_address', v_ip,
        'client_user_agent', left(p_ua, 400),
        'country', jsonb_build_array(eb.sha256('br')),
        'ph', case when jsonb_typeof(e->'props'->'user_data'->'ph') = 'array' then e->'props'->'user_data'->'ph' end,
        'em', case when jsonb_typeof(e->'props'->'user_data'->'em') = 'array' then e->'props'->'user_data'->'em' end));
      capi := capi || jsonb_build_object(
        'event_name', e->'meta'->>'event_name',
        'event_id', e->>'event_id',
        'event_time', extract(epoch from v_ts)::bigint,
        'event_source_url', eb.txt(e->'url', 1000),
        'action_source', 'website',
        'user_data', ud,
        'custom_data', coalesce(e->'meta'->'custom_data', '{}'::jsonb));
    end if;
  end loop;
  -- e-mail já conhecido no aparelho (login do app, chat): liga o visitante do lote à pessoa
  if eb.txt(p_batch->'who'->'email', 120) is not null and not v_bot then
    select x.vid into v_id from (select eb.txt(ev->'visitor_id', 80) vid from jsonb_array_elements(coalesce(p_batch->'events', '[]'::jsonb)) ev) x
      where x.vid ~ '^[A-Za-z0-9_-]{8,80}$' limit 1;
    if v_id is not null and not exists (select 1 from eb.contact_visitors cv join eb.contacts c using (contact_id)
                                         where cv.visitor_id = v_id and c.email = lower(p_batch->'who'->>'email')) then
      perform eb.link_contact(p_batch->'who'->>'email', null, null, v_id, 'site');
    end if;
  end if;
  return jsonb_build_object('recebidos', v_total, 'novos', v_new, 'robo', v_bot, 'capi', capi);
end $$;

-- ============================================================
-- INGESTÃO: formulários (eb-form: ficha_garantia, chat_upsell, relato, lead, whatsapp)
-- ============================================================
create or replace function eb.ingest_form(p jsonb) returns jsonb language plpgsql as $$
declare v_tipo text; v_vid text; v_email text; v_tel text; v_nome text; v_cid bigint; v_id bigint;
begin
  v_tipo := coalesce(eb.txt(p->'tipo', 40),
    case when p ? 'day' then 'relato' when p ? 'phone' then 'lead' when p ? 'orders' then 'whatsapp' end, 'desconhecido');
  v_vid := eb.txt(p->'visitor_id', 80);
  if v_vid is not null and v_vid !~ '^[A-Za-z0-9_-]{8,80}$' then v_vid := null; end if;
  if v_vid is not null then perform pg_advisory_xact_lock(hashtext('eb:v:' || v_vid)); end if;   -- mesma trava do ingest_events (evita deadlock)
  v_email := lower(eb.txt(coalesce(p->'email', p->'e'), 120));
  v_tel := eb.fone(eb.txt(coalesce(p->'phone', p->'telefone'), 30));
  v_nome := eb.txt(p->'nome', 120);
  v_cid := eb.link_contact(v_email, v_tel, v_nome, v_vid, 'form:' || v_tipo);
  insert into eb.forms (tipo, visitor_id, contact_id, email, telefone, nome, payload)
  values (v_tipo, v_vid, v_cid, v_email, v_tel, v_nome, p) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'tipo', v_tipo, 'contact_id', v_cid);
end $$;

-- ============================================================
-- INGESTÃO: Cakto (webhook e conciliação)
-- ============================================================
-- evento derivado do status (conciliação: a API devolve o pedido, não o evento)
create or replace function eb.evento_do_status(p_status text) returns text language sql immutable as $$
  select case p_status
    when 'paid' then 'purchase_approved' when 'authorized' then 'purchase_approved'
    when 'waiting_payment' then 'pix_gerado' when 'refused' then 'purchase_refused'
    when 'refunded' then 'refund' when 'chargedback' then 'chargeback'
    when 'canceled' then 'pix_expirado' when 'expired' then 'pix_expirado'
    when 'refund_requested' then 'refund_requested' when 'MED' then 'chargeback' when 'prechargeback' then 'chargeback'
    else coalesce(p_status, 'desconhecido') end
$$;

-- slug do funil pelo produto da Cakto: id em eb.produtos; senão o nome (produto novo ainda sem id); null = não é da Escola
create or replace function eb.produto_slug(p jsonb) returns text language sql stable as $$
  select coalesce((select slug from eb.produtos where produto_cakto = eb.txt(p->'id', 80)),
    case
      when n like '%lisinho%' and n like '%cadeira%' then 'dupla'
      when n ~ '(combo|kit biqu)' then 'combo'
      when n like '%lisinho%' then 'lisinho'
      when n like '%cadeira%' then 'cadeira'
      when n ~ 'v[eé]spera' then 'vespera'
      when n ~ '(chá|chas|shot ativa)' then 'cha'
      when n ~ '(acelerador|sob medida)' then 'acelerador'
      when n like '%barriga%' then 'barriga'
      when n ~ '(mercado do bumbum)' then 'lista'
      when n ~ 'efeito biqu' then 'front'
    end)
  from (select lower(coalesce(p->>'name', '')) n) x
$$;

-- grava/atualiza 1 pedido. Devolve a linha nova + flags do que fazer (CAPI, e-mail de acesso).
create or replace function eb.ingest_order(d jsonb, p_evento text, p_origem text default 'webhook')
returns jsonb language plpgsql as $$
declare
  v_id text := eb.txt(d->'id', 80);
  v_cust jsonb := coalesce(d->'customer', '{}'::jsonb);
  v_prod jsonb := coalesce(d->'product', '{}'::jsonb);
  v_off jsonb := coalesce(d->'offer', '{}'::jsonb);
  v_slug text; v_nome_prod text; v_email text; v_tel text; v_vid text; v_cid bigint;
  v_amount numeric; v_cf numeric; v_base numeric; v_disc numeric; v_venda numeric; v_net numeric;
  v_existia boolean; v_status_antes text; o eb.orders; v_capi boolean := false; v_acesso boolean := false;
  v_ins_ev int;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'motivo', 'sem_id'); end if;

  insert into eb.order_events (order_id, evento, origem, payload, payload_md5)
  values (v_id, p_evento, p_origem, d, md5(d::text)) on conflict do nothing;
  get diagnostics v_ins_ev = row_count;
  -- webhook repetido (a Cakto reenvia em timeout; o mesmo corpo de novo): não reaplica nada. Sem isso um pix_gerado
  -- reenviado depois do purchase_approved voltava o pedido a "aguardando" e a régua do Pix mandava "seu Pix está esperando".
  if v_ins_ev = 0 and p_origem = 'webhook' and exists (select 1 from eb.orders where order_id = v_id) then
    return jsonb_build_object('ok', true, 'order_id', v_id, 'evento', p_evento, 'duplicado', true, 'novo_evento', false,
      'existia', true, 'enviar_capi', false, 'enviar_acesso', false);
  end if;

  v_slug := eb.produto_slug(v_prod);
  select nome into v_nome_prod from eb.produtos where produto_cakto = eb.txt(v_prod->'id', 80);
  if v_nome_prod is null then
    perform eb.alerta('cakto', 'produto_desconhecido', 'produto ' || coalesce(v_prod->>'id', '?') || ' (' || coalesce(v_prod->>'name', '?') || ') mapeado como '
      || coalesce(v_slug, 'desconhecido (sem Purchase, sem acesso): cadastrar em eb.produtos'), case when v_slug is null then 'critico' else 'aviso' end);
    v_slug := coalesce(v_slug, 'desconhecido');
  end if;

  v_email := lower(eb.txt(v_cust->'email', 120));
  v_tel := eb.fone(eb.txt(v_cust->'phone', 30));
  v_vid := eb.txt(d->'sck', 80);
  if v_vid is null and eb.txt(d->'checkoutUrl', 2000) is not null then
    v_vid := nullif(substring(d->>'checkoutUrl' from '[?&]sck=([A-Za-z0-9_-]{8,80})'), '');
  end if;
  if v_vid is not null and v_vid !~ '^[A-Za-z0-9_-]{8,80}$' then v_vid := null; end if;

  v_amount := eb.num(d->'amount');
  v_cf := eb.num(d->'charged_fees');
  v_base := eb.num(d->'baseAmount');
  v_disc := coalesce(eb.num(d->'discount'), 0);
  -- webhook traz charged_fees (taxa do comprador, ex.: Pix R$ 0,99); a API de pedidos não → usa base − desconto
  v_venda := coalesce(case when v_cf is not null then v_amount - v_cf end, v_base - v_disc, v_amount, eb.num(v_off->'price'));
  select sum(coalesce(eb.num(c->'totalAmount'), eb.num(c->'commissionValue'))) into v_net
    from jsonb_array_elements(case when jsonb_typeof(d->'commissions') = 'array' then d->'commissions' else '[]' end) c
    where coalesce(c->>'type', c->'type'->>'value', 'producer') in ('producer', 'coproducer');

  select true, status into v_existia, v_status_antes from eb.orders where order_id = v_id;
  v_existia := coalesce(v_existia, false);
  v_cid := eb.link_contact(v_email, v_tel, eb.txt(v_cust->'name', 120), v_vid, 'cakto');

  insert into eb.orders as oo (order_id, ref_id, parent_order, offer_type, produto, produto_cakto, produto_nome, oferta_id, oferta_nome,
    status, metodo, base_amount, discount, amount, charged_fees, fees, valor_venda, net, installments, cupom,
    recusa_motivo, recusa_categoria, refund_reason, refund_request, pix_code, pix_expira, cartao_bandeira, cartao_final,
    utm_source, utm_medium, utm_campaign, utm_content, utm_term, src, sck, visitor_id, fbc, fbp, checkout_url,
    contact_id, email, telefone, nome, criado_em, pago_em, reembolsado_em, chargeback_em, cancelado_em,
    ultimo_evento, origem, is_test, ultimo_evento_em)
  values (v_id, eb.txt(d->'refId', 40), eb.txt(d->'parent_order', 80), eb.txt(d->'offer_type', 20), v_slug,
    eb.txt(v_prod->'id', 80), coalesce(eb.txt(v_prod->'name', 200), v_nome_prod), eb.txt(v_off->'id', 40), eb.txt(v_off->'name', 200),
    eb.txt(d->'status', 40), eb.txt(d->'paymentMethod', 40), v_base, v_disc, v_amount, coalesce(v_cf, 0), eb.num(d->'fees'), v_venda, v_net,
    (eb.num(d->'installments'))::int, eb.txt(d->'couponCode', 60),
    eb.txt(d->'reason', 300), eb.txt(d->'refusal_category', 80), eb.txt(d->'refund_reason', 500),
    case when jsonb_typeof(d->'refundRequest') = 'object' then d->'refundRequest' end,
    eb.txt(d->'pix'->'qrCode', 2000), eb.ts(d->'pix'->'expirationDate'),
    eb.txt(coalesce(d->'card'->'brand', d->'card'->'cardBrand'), 30), eb.txt(coalesce(d->'card'->'lastDigits', d->'card'->'last4'), 8),
    eb.txt(d->'utm_source', 150), eb.txt(d->'utm_medium', 150), eb.txt(d->'utm_campaign', 250), eb.txt(d->'utm_content', 250),
    eb.txt(d->'utm_term', 250), eb.txt(d->'src', 150), eb.txt(d->'sck', 80), v_vid, eb.txt(d->'fbc', 400), eb.txt(d->'fbp', 200),
    eb.txt(d->'checkoutUrl', 2000), v_cid, v_email, v_tel, eb.txt(v_cust->'name', 120),
    eb.ts(d->'createdAt'), eb.ts(d->'paidAt'), eb.ts(d->'refundedAt'), eb.ts(d->'chargedbackAt'), eb.ts(d->'canceledAt'),
    p_evento, p_origem, eb.is_test_email(v_email), case when p_origem = 'webhook' then clock_timestamp() end)
  on conflict (order_id) do update set
    ref_id = coalesce(excluded.ref_id, oo.ref_id), parent_order = coalesce(excluded.parent_order, oo.parent_order),
    offer_type = coalesce(excluded.offer_type, oo.offer_type),
    produto = case when excluded.produto <> 'desconhecido' then excluded.produto else oo.produto end,
    produto_cakto = coalesce(excluded.produto_cakto, oo.produto_cakto),
    -- precedência: pago não volta a aguardando/expirado/recusado; reembolsado/chargeback não voltam a aguardando;
    -- a conciliação (retrato de até 30 min atrás) não desfaz o que o webhook mudou nos últimos 40 min
    status = case
      when excluded.status is null then oo.status
      when oo.status in ('paid', 'authorized') and excluded.status in ('waiting_payment', 'canceled', 'expired', 'refused') then oo.status
      when oo.status in ('refunded', 'chargedback') and excluded.status in ('waiting_payment', 'canceled', 'expired', 'refused', 'refund_requested') then oo.status
      when excluded.origem = 'conciliacao' and oo.status is distinct from excluded.status and oo.ultimo_evento_em > clock_timestamp() - interval '40 minutes' then oo.status
      else excluded.status end,
    metodo = coalesce(excluded.metodo, oo.metodo),
    base_amount = coalesce(excluded.base_amount, oo.base_amount), discount = coalesce(excluded.discount, oo.discount),
    amount = coalesce(excluded.amount, oo.amount), charged_fees = coalesce(excluded.charged_fees, oo.charged_fees),
    fees = coalesce(excluded.fees, oo.fees),
    -- a API de pedidos (conciliação) não traz a taxa do comprador: não sobrescreve o valor que o webhook já calculou
    valor_venda = case when excluded.origem = 'conciliacao' and oo.valor_venda is not null then oo.valor_venda else coalesce(excluded.valor_venda, oo.valor_venda) end,
    net = coalesce(excluded.net, oo.net), installments = coalesce(excluded.installments, oo.installments),
    cupom = coalesce(excluded.cupom, oo.cupom), recusa_motivo = coalesce(excluded.recusa_motivo, oo.recusa_motivo),
    recusa_categoria = coalesce(excluded.recusa_categoria, oo.recusa_categoria),
    refund_reason = coalesce(excluded.refund_reason, oo.refund_reason), refund_request = coalesce(excluded.refund_request, oo.refund_request),
    pix_code = coalesce(excluded.pix_code, oo.pix_code), pix_expira = coalesce(excluded.pix_expira, oo.pix_expira),
    cartao_bandeira = coalesce(excluded.cartao_bandeira, oo.cartao_bandeira), cartao_final = coalesce(excluded.cartao_final, oo.cartao_final),
    utm_source = coalesce(oo.utm_source, excluded.utm_source), utm_medium = coalesce(oo.utm_medium, excluded.utm_medium),
    utm_campaign = coalesce(oo.utm_campaign, excluded.utm_campaign), utm_content = coalesce(oo.utm_content, excluded.utm_content),
    utm_term = coalesce(oo.utm_term, excluded.utm_term), src = coalesce(oo.src, excluded.src),
    sck = coalesce(oo.sck, excluded.sck), visitor_id = coalesce(oo.visitor_id, excluded.visitor_id),
    fbc = coalesce(excluded.fbc, oo.fbc), fbp = coalesce(excluded.fbp, oo.fbp), checkout_url = coalesce(excluded.checkout_url, oo.checkout_url),
    contact_id = coalesce(oo.contact_id, excluded.contact_id), email = coalesce(excluded.email, oo.email),
    telefone = coalesce(excluded.telefone, oo.telefone), nome = coalesce(excluded.nome, oo.nome),
    criado_em = coalesce(oo.criado_em, excluded.criado_em), pago_em = coalesce(excluded.pago_em, oo.pago_em),
    reembolsado_em = coalesce(excluded.reembolsado_em, oo.reembolsado_em), chargeback_em = coalesce(excluded.chargeback_em, oo.chargeback_em),
    cancelado_em = coalesce(excluded.cancelado_em, oo.cancelado_em),
    -- conciliação nunca rebaixa o último evento de um pedido que o webhook já atualizou
    ultimo_evento = case when excluded.origem = 'conciliacao' and oo.status = excluded.status then oo.ultimo_evento else excluded.ultimo_evento end,
    is_test = oo.is_test or excluded.is_test,
    ultimo_evento_em = case when excluded.origem = 'webhook' then clock_timestamp() else oo.ultimo_evento_em end,
    atualizado_em = now()
  returning * into o;

  -- conciliação achou venda que o webhook não trouxe
  if p_origem = 'conciliacao' and not o.is_test and (not v_existia or v_status_antes is distinct from o.status) then
    perform eb.alerta('conciliacao', case when v_existia then 'status_corrigido' else 'pedido_recuperado' end,
      'pedido ' || o.order_id || ' (' || o.produto || ', ' || coalesce(o.status, '?') || ', R$ ' || coalesce(o.valor_venda::text, '?') || ')' ||
      case when v_existia then ' status antes: ' || coalesce(v_status_antes, '?') else ' não tinha chegado pelo webhook' end,
      case when o.status = 'paid' then 'critico' else 'aviso' end);
  end if;

  -- Purchase: só pago, com valor, sem CAPI ok anterior
  v_capi := o.status = 'paid' and coalesce(o.valor_venda, 0) > 0 and eb.cfg('pixel_id') <> '' and o.produto <> 'desconhecido'
            and coalesce(o.pago_em, now()) > now() - interval '7 days'   -- a Meta recusa evento com mais de 7 dias (conciliação manual de 90 dias)
            and not exists (select 1 from eb.capi_log where event_id = 'purchase_' || o.order_id and ok);
  -- e-mail de acesso: 1x por pedido pago (marca antes de mandar; eb.acesso_falhou desfaz).
  -- Ficha de anamnese obrigatória (004, 21/12): front (e bump) pago depois do corte não recebe o acesso aqui (eb.acesso_pela_ficha); a régua `ficha`
  -- manda o convite e a régua `liberado` manda o acesso quando a ficha chega. Marca como tratado para a conciliação não mandar depois.
  if o.status = 'paid' and o.email is not null and o.acesso_enviado_em is null and o.produto <> 'desconhecido' then
    update eb.orders set acesso_enviado_em = now() where order_id = o.order_id;
    v_acesso := not coalesce(eb.acesso_pela_ficha(o.order_id), false);
  end if;

  return jsonb_build_object('ok', true, 'order_id', o.order_id, 'evento', p_evento, 'status', o.status, 'produto', o.produto,
    'novo_evento', v_ins_ev > 0, 'existia', v_existia, 'enviar_capi', v_capi, 'enviar_acesso', v_acesso,
    'acesso', case when v_acesso then jsonb_build_object('email', o.email, 'nome', o.nome, 'produto', o.produto,
                    'link', eb.cfg('app_url') || '?t=' || o.order_id) end,
    'capi', case when v_capi then eb.capi_purchase(o.order_id) end);
end $$;

-- corpo do Purchase pronto p/ a Graph API (valor = valor_venda, sem a taxa do comprador)
create or replace function eb.capi_purchase(p_order text) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'event_name', 'Purchase',
    'event_id', 'purchase_' || o.order_id,
    'event_time', extract(epoch from coalesce(o.pago_em, now()))::bigint,
    'action_source', 'website',
    'event_source_url', coalesce(o.checkout_url, eb.cfg('site_url') || '/oferta/'),
    'user_data', jsonb_strip_nulls(jsonb_build_object(
      'em', case when o.email is not null then jsonb_build_array(eb.sha256(o.email)) end,
      'ph', case when o.telefone is not null then jsonb_build_array(eb.sha256(o.telefone)) end,
      'fn', case when o.nome is not null then jsonb_build_array(eb.sha256(lower(split_part(btrim(o.nome), ' ', 1)))) end,
      'external_id', case when o.visitor_id is not null then jsonb_build_array(eb.sha256(o.visitor_id)) end,
      'country', jsonb_build_array(eb.sha256('br')),
      'fbp', coalesce(o.fbp, v.fbp), 'fbc', coalesce(o.fbc, v.fbc),
      'client_ip_address', v.ip, 'client_user_agent', v.ua)),
    'custom_data', jsonb_build_object('currency', 'BRL', 'value', o.valor_venda, 'content_ids', jsonb_build_array(o.produto),
      'content_type', 'product', 'order_id', o.order_id, 'offer_type', o.offer_type))
  from eb.orders o left join eb.visitors v on v.visitor_id = o.visitor_id
  where o.order_id = p_order
$$;

create or replace function eb.acesso_falhou(p_order text, p_erro text) returns void language plpgsql as $$
begin
  update eb.orders set acesso_enviado_em = null where order_id = p_order;
  perform eb.alerta('cakto', 'email_acesso_falhou', 'pedido ' || p_order || ' sem e-mail de acesso (reenviar): ' || coalesce(p_erro, ''), 'critico');
end $$;

-- webhook da Cakto: { secret, event, data } (data objeto ou lista)
create or replace function eb.ingest_cakto(p_body jsonb) returns jsonb language plpgsql as $$
declare v_ev text := eb.txt(p_body->'event', 60); d jsonb; r jsonb; out jsonb := '[]'::jsonb; v_ab text; v_vid text; v_email text; v_cid bigint;
begin
  if eb.cfg('cakto_secret') = '' or coalesce(p_body->>'secret', '') <> eb.cfg('cakto_secret') then
    perform eb.alerta('cakto', 'webhook_descartado', 'secret ' || case when p_body ? 'secret' then 'não confere' else 'ausente' end || ' · evento=' || coalesce(v_ev, '?'), 'critico');
    return jsonb_build_object('ok', false, 'motivo', 'secret');
  end if;
  for d in select * from jsonb_array_elements(case when jsonb_typeof(p_body->'data') = 'array' then p_body->'data' else jsonb_build_array(p_body->'data') end) loop
    if d is null or jsonb_typeof(d) <> 'object' then continue; end if;
    if v_ev = 'checkout_abandonment' then
      v_email := lower(eb.txt(d->'customerEmail', 120));
      v_vid := nullif(substring(coalesce(d->>'checkoutUrl', '') from '[?&]sck=([A-Za-z0-9_-]{8,80})'), '');
      v_ab := 'ab_' || md5(coalesce(v_email, '') || '|' || coalesce(d->'offer'->>'id', '') || '|' || coalesce(d->>'createdAt', ''));
      v_cid := eb.link_contact(v_email, d->>'customerCellphone', d->>'customerName', v_vid, 'cakto:abandono');
      insert into eb.checkout_abandonments (id, nome, email, telefone, oferta_id, oferta_nome, produto, valor, checkout_url, sck, visitor_id, contact_id, criado_em, is_test)
      values (v_ab, eb.txt(d->'customerName', 120), v_email, eb.fone(d->>'customerCellphone'), eb.txt(d->'offer'->'id', 40),
              eb.txt(d->'offer'->'name', 200), coalesce(eb.produto_slug(d->'product'), 'desconhecido'),
              eb.num(d->'offer'->'price'), eb.txt(d->'checkoutUrl', 2000), v_vid, v_vid, v_cid, coalesce(eb.ts(d->'createdAt'), now()),
              eb.is_test_email(v_email))
      on conflict (id) do nothing;
      insert into eb.order_events (order_id, evento, payload, payload_md5) values (v_ab, v_ev, d, md5(d::text)) on conflict do nothing;
      out := out || jsonb_build_object('ok', true, 'order_id', v_ab, 'evento', v_ev, 'enviar_capi', false, 'enviar_acesso', false);
    elsif v_ev like 'smart\_installment\_%' then
      -- Parcelamento Inteligente: payload sem contrato publicado. Guarda cru (sem criar pedido); a conciliação mantém o status do pedido.
      v_ab := coalesce(eb.txt(d->'order_id', 80), eb.txt(d->'order'->'id', 80), eb.txt(d->'parent_order', 80), eb.txt(d->'id', 80), 'parc_' || md5(d::text));
      insert into eb.order_events (order_id, evento, payload, payload_md5) values (v_ab, v_ev, d, md5(d::text)) on conflict do nothing;
      if v_ev in ('smart_installment_late', 'smart_installment_refused', 'smart_installment_canceled') then
        perform eb.alerta('cakto', 'parcelamento', replace(v_ev, 'smart_installment_', 'parcela ') || ' · pedido ' || v_ab, 'aviso');
      end if;
      out := out || jsonb_build_object('ok', true, 'order_id', v_ab, 'evento', v_ev, 'enviar_capi', false, 'enviar_acesso', false);
    else
      r := eb.ingest_order(d, v_ev, 'webhook');
      out := out || r;
      if v_ev = 'purchase_email_failed' then
        perform eb.alerta('cakto', 'email_cakto_falhou', 'a Cakto não conseguiu mandar o e-mail da compra ' || coalesce(d->>'id', '?'), 'aviso');
      elsif v_ev = 'dispute_defense_requested' then
        perform eb.alerta('cakto', 'disputa', 'disputa aberta no pedido ' || coalesce(d->>'id', '?') || ': defender no painel da Cakto', 'critico');
      elsif v_ev = 'chargeback' then
        perform eb.alerta('cakto', 'chargeback', 'chargeback/MED no pedido ' || coalesce(d->>'id', '?'), 'critico');
      end if;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'evento', v_ev, 'itens', out);
end $$;

create or replace function eb.log_capi(p_event_id text, p_event_name text, p_origem text, p_status int, p_resp jsonb)
returns void language plpgsql as $$
declare v_ok boolean := coalesce(eb.num(p_resp->'events_received'), 0) > 0;
begin
  insert into eb.capi_log (event_id, event_name, origem, ok, status, events_received, fbtrace_id, erro)
  values (p_event_id, p_event_name, p_origem, v_ok, p_status, (eb.num(p_resp->'events_received'))::int,
          eb.txt(coalesce(p_resp->'fbtrace_id', p_resp->'error'->'fbtrace_id'), 80),
          case when not v_ok then left(coalesce(p_resp->'error'->>'message', p_resp::text), 1000) end);
  if not v_ok then
    perform eb.alerta('capi', 'capi_recusou', coalesce(p_event_name, '?') || ' ' || coalesce(p_event_id, '?') || ': ' || left(coalesce(p_resp->'error'->>'message', p_resp::text), 500),
      case when p_event_name = 'Purchase' then 'critico' else 'aviso' end);
  end if;
end $$;

-- CAPI em lote (site): 1 resposta da Graph API para N eventos
create or replace function eb.log_capi_lote(p jsonb) returns void language plpgsql as $$
declare e jsonb; v_ok boolean := coalesce(eb.num(p->'resp'->'events_received'), 0) > 0;
begin
  for e in select * from jsonb_array_elements(coalesce(p->'eventos', '[]'::jsonb)) loop
    insert into eb.capi_log (event_id, event_name, origem, ok, status, events_received, fbtrace_id, erro)
    values (e->>'event_id', e->>'event_name', coalesce(p->>'origem', 'site'), v_ok, (eb.num(p->'status'))::int,
            (eb.num(p->'resp'->'events_received'))::int, eb.txt(coalesce(p->'resp'->'fbtrace_id', p->'resp'->'error'->'fbtrace_id'), 80),
            case when not v_ok then left(coalesce(p->'resp'->'error'->>'message', (p->'resp')::text), 1000) end);
  end loop;
  if not v_ok then
    perform eb.alerta('capi', 'capi_recusou', 'lote de ' || jsonb_array_length(coalesce(p->'eventos', '[]'::jsonb)) || ' evento(s) do site: ' ||
      left(coalesce(p->'resp'->'error'->>'message', (p->'resp')::text), 500), 'aviso');
  end if;
end $$;

-- conciliação: p = { results: [pedido da API /public_api/orders/], erro? }
create or replace function eb.conciliar(p jsonb) returns jsonb language plpgsql as $$
declare d jsonb; r jsonb; v_run bigint; n int := 0; ins int := 0; upd int := 0; acoes jsonb := '[]'::jsonb;
begin
  insert into eb.sync_runs default values returning id into v_run;
  if eb.txt(p->'erro', 500) is not null then
    update eb.sync_runs set terminado_em = now(), erro = eb.txt(p->'erro', 500) where id = v_run;
    perform eb.alerta('conciliacao', 'conciliacao_falhou', eb.txt(p->'erro', 500), 'aviso');
    return jsonb_build_object('ok', false, 'itens', '[]'::jsonb);
  end if;
  for d in select * from jsonb_array_elements(case when jsonb_typeof(p->'results') = 'array' then p->'results' else '[]' end) loop
    n := n + 1;
    -- só reprocessa o que falta ou mudou de status (não reescreve o que o webhook já trouxe igual)
    if exists (select 1 from eb.orders where order_id = d->>'id' and status = d->>'status') then continue; end if;
    -- a conta da Cakto tem produtos de outro negócio: pedido de produto que não é da Escola não entra (nem Purchase, nem e-mail)
    if eb.produto_slug(d->'product') is null then continue; end if;
    r := eb.ingest_order(d, eb.evento_do_status(d->>'status'), 'conciliacao');
    if (r->>'existia')::boolean then upd := upd + 1; else ins := ins + 1; end if;
    if (r->>'enviar_capi')::boolean or (r->>'enviar_acesso')::boolean then acoes := acoes || r; end if;
  end loop;
  update eb.sync_runs set terminado_em = now(), lidos = n, inseridos = ins, atualizados = upd where id = v_run;
  return jsonb_build_object('ok', true, 'lidos', n, 'inseridos', ins, 'atualizados', upd, 'itens', acoes);
end $$;

-- API do painel: confere o token (header X-Dash-Token) e só aceita as consultas conhecidas
create or replace function eb.dash_api(p jsonb) returns jsonb language plpgsql stable as $$
declare v_q text := coalesce(p->>'q', 'resumo'); v_de date; v_ate date;
begin
  if eb.cfg('dash_token') = '' or coalesce(p->>'token', '') <> eb.cfg('dash_token') then
    return jsonb_build_object('status', 401, 'body', jsonb_build_object('erro', 'não autorizado'));
  end if;
  if v_q not in ('resumo', 'funil', 'respostas', 'receita', 'segmentos', 'cliente', 'alertas') then
    return jsonb_build_object('status', 400, 'body', jsonb_build_object('erro', 'consulta desconhecida'));
  end if;
  begin v_de := nullif(p->>'de', '')::date; exception when others then v_de := null; end;
  begin v_ate := nullif(p->>'ate', '')::date; exception when others then v_ate := null; end;
  if v_de is not null and v_ate is not null and v_ate - v_de > 400 then v_de := v_ate - 400; end if;
  return jsonb_build_object('status', 200, 'body', eb.dash(v_q, v_de, v_ate, left(p->>'email', 120), coalesce(p->>'testes', '') = '1'));
end $$;

-- ============================================================
-- VIEWS
-- ============================================================
create or replace view eb.v_quiz as
select q.visitor_id, q.nome, q.dor_principal, q.dores, q.completou, q.ultima_etapa, q.ultima_etapa_id, q.total_etapas,
  q.iniciado_em, q.completou_em,
  q.respostas->>'idade' idade, q.respostas->>'horas' horas, q.respostas->>'filhos' filhos, q.respostas->>'treina' treina,
  q.respostas->>'agacha' agacha, q.respostas->>'escada' escada, q.respostas->>'formato' formato, q.respostas->>'calca' calca,
  q.respostas->>'biquini' biquini, q.respostas->'evita' evita, q.respostas->>'ouviu' ouviu, q.respostas->'tentou' tentou,
  q.respostas->>'obj_agacha' obj_agacha, q.respostas->>'tempo' tempo, q.respostas->>'acorda' acorda,
  q.respostas->>'antes' antes, q.respostas->'desejo' desejo, q.respostas->>'topa' topa, q.respostas
from eb.quiz q;

-- 1 linha por pessoa conhecida
create or replace view eb.v_cliente_360 as
select c.contact_id, c.email, c.telefone, coalesce(c.nome, q.nome) nome, c.criado_em,
  q.dor_principal, q.dores, q.respostas quiz,
  vis.ft_source, vis.ft_campaign, vis.ft_content, vis.arm, vis.angle, vis.first_seen, vis.last_seen,
  coalesce(o.pedidos_pagos, 0) pedidos_pagos, coalesce(o.bruto, 0) bruto, coalesce(o.liquido, 0) liquido,
  o.produtos_pagos, o.ultimo_pedido_em, o.reembolsos,
  (select count(*) from eb.checkout_abandonments ab where ab.contact_id = c.contact_id) abandonos
from eb.contacts c
left join lateral (
  select v.* from eb.contact_visitors cv join eb.visitors v using (visitor_id)
  where cv.contact_id = c.contact_id order by v.first_seen limit 1) vis on true
left join lateral (
  select qq.* from eb.contact_visitors cv join eb.quiz qq using (visitor_id)
  where cv.contact_id = c.contact_id order by qq.completou desc, qq.atualizado_em desc limit 1) q on true
left join lateral (
  select count(*) filter (where status = 'paid') pedidos_pagos,
    sum(valor_venda) filter (where status = 'paid') bruto, sum(net) filter (where status = 'paid') liquido,
    array_agg(distinct produto) filter (where status = 'paid') produtos_pagos,
    max(coalesce(pago_em, criado_em)) ultimo_pedido_em,
    count(*) filter (where status in ('refunded', 'chargedback')) reembolsos
  from eb.orders oo where oo.contact_id = c.contact_id) o on true;

-- funil diário (só visitantes humanos), por braço/ângulo/criativo
create or replace view eb.v_funil_diario as
with ev as (
  select (e.ts at time zone 'America/Sao_Paulo')::date dia, e.visitor_id, e.name, e.page, e.props,
         coalesce(v.arm, e.arm) arm, coalesce(v.angle, e.angle) angle, coalesce(v.ft_content, v.lt_content, e.utm_content) criativo
  from eb.events e left join eb.visitors v using (visitor_id) where not e.is_bot)
select dia, arm, angle, criativo,
  count(distinct visitor_id) filter (where name = 'page_view' and page = 'quiz') quiz_visitas,
  count(distinct visitor_id) filter (where name = 'quiz_start') quiz_inicio,
  count(distinct visitor_id) filter (where name = 'quiz_complete') quiz_fim,
  count(distinct visitor_id) filter (where name = 'offer_view') oferta,
  count(distinct visitor_id) filter (where name = 'vsl_pitch' and props->>'vsl' = 'vsl2') pitch,
  count(distinct visitor_id) filter (where name in ('cta_click', 'exit_offer_click')) checkout_clique,
  count(distinct visitor_id) filter (where name = 'exit_offer_view') saida_popup
from ev group by 1, 2, 3, 4;

create or replace view eb.v_receita_diaria as
select (coalesce(o.pago_em, o.criado_em) at time zone 'America/Sao_Paulo')::date dia, o.produto, coalesce(nullif(o.offer_type, ''), 'main') offer_type,
  o.metodo, o.utm_source, o.utm_campaign, o.utm_content, v.arm, v.angle,
  count(*) filter (where o.status = 'paid') pagos,
  sum(o.valor_venda) filter (where o.status = 'paid') bruto,
  sum(o.net) filter (where o.status = 'paid') liquido,
  count(*) filter (where o.status in ('refunded', 'chargedback')) devolvidos,
  sum(o.valor_venda) filter (where o.status in ('refunded', 'chargedback')) devolvido_valor,
  count(*) filter (where o.status = 'waiting_payment') pendentes,
  count(*) filter (where o.status = 'refused') recusados
from eb.orders o left join eb.visitors v using (visitor_id)
where not o.is_test
group by 1, 2, 3, 4, 5, 6, 7, 8, 9;

create or replace view eb.v_reembolso_por_dia as
select o.produto, (extract(epoch from (coalesce(o.reembolsado_em, o.chargeback_em) - o.pago_em)) / 86400)::int dias_ate_devolver,
  count(*) qtd, sum(o.valor_venda) valor
from eb.orders o
where o.status in ('refunded', 'chargedback') and o.pago_em is not null and not o.is_test
group by 1, 2;

create or replace view eb.v_saude as
select
  (select max(recebido_em) from eb.order_events where origem = 'webhook') ultimo_webhook_cakto,
  (select max(recebido_em) from eb.events) ultimo_evento_site,
  (select max(terminado_em) from eb.sync_runs where erro is null) ultima_conciliacao_ok,
  (select erro from eb.sync_runs order by id desc limit 1) ultima_conciliacao_erro,
  (select count(*) from eb.alerts where severidade = 'critico' and resolvido_em is null and criado_em > now() - interval '7 days') alertas_criticos,
  (select count(*) from eb.alerts where resolvido_em is null and criado_em > now() - interval '24 hours') alertas_24h,
  (select count(*) from eb.capi_log where not ok and enviado_em > now() - interval '24 hours') capi_erros_24h,
  (select count(*) from eb.capi_log where ok and enviado_em > now() - interval '24 hours') capi_ok_24h,
  (select round(100.0 * count(*) filter (where is_bot) / nullif(count(*), 0), 1) from eb.visitors where first_seen > now() - interval '7 days') pct_robo_7d;

-- ---------- Segmentos prontos para a recuperação (próxima sessão) ----------
-- dor_principal vem do quiz do visitante do pedido (ou de qualquer visitante da mesma pessoa)
create or replace function eb.dor_de(p_visitor text, p_contact bigint) returns text language sql stable as $$
  select coalesce(
    (select dor_principal from eb.quiz where visitor_id = p_visitor),
    (select q.dor_principal from eb.contact_visitors cv join eb.quiz q using (visitor_id)
      where cv.contact_id = p_contact and q.dor_principal is not null order by q.atualizado_em desc limit 1))
$$;

drop view if exists eb.seg_pix_pendente;   -- a 003 muda as colunas: reaplicar 001→003 não pode falhar
create view eb.seg_pix_pendente as
select o.order_id, o.nome, o.email, o.telefone, o.produto, o.oferta_nome, o.valor_venda, o.pix_code, o.pix_expira,
  o.criado_em, eb.dor_de(o.visitor_id, o.contact_id) dor_principal, o.utm_content
from eb.orders o
where o.status = 'waiting_payment' and o.metodo = 'pix' and not o.is_test
  and not exists (select 1 from eb.orders p where p.email = o.email and p.produto = o.produto and p.status = 'paid' and p.pago_em >= o.criado_em);

drop view if exists eb.seg_cartao_recusado;   -- a 003 muda as colunas: reaplicar 001→003 não pode falhar
create view eb.seg_cartao_recusado as
select o.order_id, o.nome, o.email, o.telefone, o.produto, o.oferta_id, o.valor_venda, o.recusa_motivo, o.recusa_categoria,
  o.criado_em, eb.dor_de(o.visitor_id, o.contact_id) dor_principal, o.utm_content
from eb.orders o
where o.status = 'refused' and not o.is_test
  and not exists (select 1 from eb.orders p where p.email = o.email and p.produto = o.produto and p.status = 'paid' and p.pago_em >= o.criado_em);

drop view if exists eb.seg_checkout_abandonado;   -- a 003 muda as colunas: reaplicar 001→003 não pode falhar
create view eb.seg_checkout_abandonado as
select a.id, a.nome, a.email, a.telefone, a.produto, a.oferta_id, a.valor, a.checkout_url, a.criado_em,
  eb.dor_de(a.visitor_id, a.contact_id) dor_principal
from eb.checkout_abandonments a
where not a.is_test
  and not exists (select 1 from eb.orders p where p.email = a.email and p.produto = a.produto and p.status = 'paid' and coalesce(p.pago_em, p.criado_em) >= a.criado_em);

create or replace view eb.seg_comprou_sem_upsell as
select o.order_id, o.nome, o.email, o.telefone, o.metodo, o.pago_em, eb.dor_de(o.visitor_id, o.contact_id) dor_principal
from eb.orders o
where o.produto = 'front' and o.status = 'paid' and not o.is_test
  and not exists (select 1 from eb.orders u where u.email = o.email and u.produto in ('acelerador', 'combo') and u.status = 'paid');

create or replace view eb.seg_reembolsou as
select o.order_id, o.nome, o.email, o.telefone, o.produto, o.valor_venda, o.refund_reason, o.pago_em, o.reembolsado_em,
  eb.dor_de(o.visitor_id, o.contact_id) dor_principal
from eb.orders o where o.status in ('refunded', 'chargedback') and not o.is_test;

-- ---------- Produto pelo id (19/12): Lisinho/Cadeira/Dupla/Véspera gravados antes do id entrar em eb.produtos ----------
update eb.orders o set produto = p.slug from eb.produtos p where p.produto_cakto = o.produto_cakto and o.produto is distinct from p.slug;

-- ---------- Reclassificação (roda a cada migração): e-mails de teste mudaram → marca pedidos e resolve avisos ----------
update eb.orders set is_test = true where not is_test and eb.is_test_email(email);
update eb.checkout_abandonments set is_test = true where not is_test and eb.is_test_email(email);
update eb.alerts a set resolvido_em = now()
where a.resolvido_em is null and a.origem = 'conciliacao'
  and exists (select 1 from eb.orders o where o.is_test and a.detalhe like '%' || o.order_id || '%');

-- ---------- Ids do anúncio vindos das UTMs "nome|id" (Utmify): preenche só o que está vazio ----------
update eb.visitors set
  ft_campaign_id = coalesce(ft_campaign_id, eb.utm_id(ft_campaign)), ft_adset_id = coalesce(ft_adset_id, eb.utm_id(ft_medium)),
  ft_ad_id = coalesce(ft_ad_id, eb.utm_id(ft_content)),
  lt_campaign_id = coalesce(lt_campaign_id, eb.utm_id(lt_campaign)), lt_adset_id = coalesce(lt_adset_id, eb.utm_id(lt_medium)),
  lt_ad_id = coalesce(lt_ad_id, eb.utm_id(lt_content))
where (ft_campaign_id is null and eb.utm_id(ft_campaign) is not null) or (ft_adset_id is null and eb.utm_id(ft_medium) is not null)
   or (ft_ad_id is null and eb.utm_id(ft_content) is not null) or (lt_campaign_id is null and eb.utm_id(lt_campaign) is not null)
   or (lt_adset_id is null and eb.utm_id(lt_medium) is not null) or (lt_ad_id is null and eb.utm_id(lt_content) is not null);

-- ============================================================
-- FICHA DE ANAMNESE (21/12): funções usadas por eb.ingest_order e eb.regua_tick (config, textos e passos na 004).
-- Ficam aqui para a 001 e a 003 nunca chamarem função inexistente. Sem as linhas de config da 004, tudo devolve "desligado".
-- ============================================================
-- data de corte (null = ficha desligada)
create or replace function eb.anamnese_desde() returns timestamptz language plpgsql stable as $$
begin
  if eb.cfg('anamnese_ativo') <> 'sim' or coalesce(eb.cfg('anamnese_desde'), '') = '' then return null; end if;
  return eb.cfg('anamnese_desde')::timestamptz;
exception when others then return null;   -- data mal preenchida = desligado (nunca trava o acesso)
end $$;

-- ---------- Upsell só com o vídeo (27/12; config, textos e passos na 006) ----------
-- data de corte (null = desligado: vale a ficha). Compra a partir daqui cai no vídeo e recebe o acesso por e-mail eb.vsl_min() minutos depois.
create or replace function eb.vsl_desde() returns timestamptz language plpgsql stable as $$
begin
  return nullif(eb.cfg('upsell_vsl_desde'), '')::timestamptz;
exception when others then return null;
end $$;
create or replace function eb.vsl_min() returns int language plpgsql stable as $$
begin
  return coalesce(nullif(eb.cfg('upsell_vsl_min'), '')::int, 15);
exception when others then return 15;
end $$;
-- último período em que o vídeo esteve ligado ({desde, ate}, gravado por eb.vsl_aplicar(false)): quem comprou até `ate` nunca viu a ficha,
-- então, com a ficha de volta, não é trancada nem cobrada por ela
create or replace function eb.vsl_passou(p_em timestamptz) returns boolean language plpgsql stable as $$
begin
  return coalesce(p_em <= (nullif(eb.cfg('upsell_vsl_ultimo'), '')::jsonb->>'ate')::timestamptz, false);
exception when others then return false;
end $$;
-- migração reaplicada com o vídeo ligado: da 001 à 006 a régua antiga fica no ar por instantes. A 001 levanta esta trava e a 006 baixa
-- (vence sozinha em 15 min); eb.regua_tick não faz nada enquanto ela estiver de pé.
create or replace function eb.migrando() returns boolean language plpgsql stable as $$
begin
  return coalesce(nullif(eb.cfg('migrando_desde'), '')::timestamptz > clock_timestamp() - interval '15 minutes', false);
exception when others then return false;
end $$;
-- ela abriu a página do vídeo desde p_desde? (o coletor manda o e-mail do aparelho em `who`: outro navegador também é ligado à pessoa).
-- 10 min de folga: o Pix confirma na página antes de o webhook dar a hora do pagamento.
create or replace function eb.vsl_viu(p_contact bigint, p_desde timestamptz) returns boolean language sql stable as $$
  select exists (select 1 from eb.contact_visitors cv join eb.events e using (visitor_id)
                 where cv.contact_id = p_contact and e.name in ('upsell_view', 'vsl_play') and e.page = 'upsell' and e.ts >= p_desde - interval '10 minutes')
$$;
-- terminou o upsell (comprou ou recusou a última oferta) desde p_desde?
create or replace function eb.vsl_fim(p_contact bigint, p_desde timestamptz) returns boolean language sql stable as $$
  select exists (select 1 from eb.contact_visitors cv join eb.events e using (visitor_id)
                 where cv.contact_id = p_contact and e.name = 'upsell_fim' and e.ts >= p_desde - interval '10 minutes')
$$;

-- já enviou a ficha?
-- casa pelo contato, pelo e-mail ou pelo pedido do link (ficha enviada com outro e-mail ou em outro aparelho)
create or replace function eb.anamnese_fez(p_contact bigint, p_email text) returns boolean language sql stable as $$
  select exists (select 1 from eb.forms f where f.tipo = 'anamnese'
                 and ((p_contact is not null and f.contact_id = p_contact) or (p_email is not null and lower(f.email) = lower(p_email))
                      or (f.payload->>'pedido' is not null and exists (select 1 from eb.orders o where o.order_id = f.payload->>'pedido'
                            and ((p_contact is not null and o.contact_id = p_contact) or (p_email is not null and o.email = lower(p_email)))))))
$$;

-- este pedido precisa da ficha antes do acesso? (front pago depois do corte, sem ficha)
create or replace function eb.ficha_obrigatoria(p_order text) returns boolean language plpgsql stable as $$
declare o eb.orders; v_desde timestamptz := eb.anamnese_desde();
begin
  if v_desde is null then return false; end if;
  select * into o from eb.orders where order_id = p_order;
  return o.order_id is not null and o.produto = 'front' and coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump')
     and coalesce(o.pago_em, o.criado_em, now()) >= v_desde and not eb.vsl_passou(coalesce(o.pago_em, o.criado_em, now()))
     and not eb.anamnese_fez(o.contact_id, o.email);
end $$;

-- e-mail de acesso da compra (eb.ingest_order) fica para a ficha? Com a ficha ligada e o pedido pago depois do corte:
-- front → sempre (a régua `ficha` convida e a `liberado` manda o acesso quando a ficha chega; se a ficha chegou antes do pedido, a `liberado` também cobre);
-- order bump / outro produto → enquanto ela não enviou a ficha (senão o e-mail do bump entregaria o app antes da ficha).
-- (27/12) upsell só com o vídeo ligado (006): quem segura o acesso é o RELÓGIO, não a ficha. Front e bump → a régua `acesso` manda o e-mail
-- eb.vsl_min() minutos depois da compra; outro produto comprado no vídeo só espera se o front dela ainda está nesses minutos.
-- A Bia nunca manda "seu acesso ao Efeito Biquíni" para quem já tem o front: quem dá as boas-vindas é a régua do acompanhamento.
create or replace function eb.acesso_pela_ficha(p_order text) returns boolean language plpgsql stable as $$
declare o eb.orders; v_desde timestamptz := eb.anamnese_desde(); v_st text; v_vsl timestamptz := eb.vsl_desde(); v_pago timestamptz;
begin
  if v_vsl is not null then
    select * into o from eb.orders where order_id = p_order;
    if o.order_id is null then return false; end if;
    v_pago := coalesce(o.pago_em, o.criado_em, now());
    if o.produto = 'front' or coalesce(o.offer_type, '') = 'orderbump' then
      return v_pago >= least(v_desde, v_vsl) and v_pago > now() - interval '2 days';   -- venda achada tarde demais para a régua (que olha 3 dias): manda na hora
    end if;
    if o.produto in ('acomp', 'acompanhamento') and exists (select 1 from eb.orders f where f.produto = 'front' and f.status = 'paid'
         and (f.contact_id = o.contact_id or f.email = o.email)) then return true; end if;
    return exists (select 1 from eb.orders f where f.produto = 'front' and f.status = 'paid' and (f.contact_id = o.contact_id or f.email = o.email)
                     and coalesce(f.pago_em, f.criado_em) >= v_vsl and coalesce(f.pago_em, f.criado_em) > now() - make_interval(mins => eb.vsl_min()))
       and not exists (select 1 from eb.orders f where f.produto = 'front' and f.status = 'paid' and (f.contact_id = o.contact_id or f.email = o.email)
                     and coalesce(f.pago_em, f.criado_em) <= now() - make_interval(mins => eb.vsl_min()));
  end if;
  if v_desde is null then return false; end if;
  select * into o from eb.orders where order_id = p_order;
  if o.order_id is null or coalesce(o.pago_em, o.criado_em, now()) < v_desde then return false; end if;
  if eb.vsl_passou(coalesce(o.pago_em, o.criado_em, now())) then   -- comprou com o vídeo ligado e o pedido só chegou depois: a régua `acesso` ainda cuida
    return o.produto = 'front' and coalesce(o.pago_em, o.criado_em, now()) > now() - interval '2 days';
  end if;
  if o.produto = 'front' and coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump') then
    return not eb.anamnese_fez(o.contact_id, o.email)
        or exists (select 1 from eb.forms f where f.tipo = 'anamnese' and f.recebido_em > now() - interval '2 days'
                   and (f.contact_id = o.contact_id or lower(f.email) = o.email or f.payload->>'pedido' = o.order_id));
  end if;
  v_st := eb.anamnese_status(o.email);
  return v_st = 'pendente' or (v_st is null and coalesce(o.offer_type, '') = 'orderbump');   -- bump que chegou antes do front
end $$;

-- situação da compradora para o app: ok (enviou) | pendente (compra depois do corte, sem ficha → app bloqueado) |
-- isenta (comprou antes do corte, sem ficha → app abre com o cartão do convite) | null (sem compra do front ou ficha desligada)
create or replace function eb.anamnese_status(p_email text) returns text language plpgsql stable as $$
declare v_desde timestamptz := eb.anamnese_desde(); v_cid bigint; v_ult timestamptz;
begin
  if v_desde is null or p_email is null then return null; end if;
  select contact_id into v_cid from eb.contacts where email = lower(p_email);
  if eb.anamnese_fez(v_cid, p_email) then return 'ok'; end if;
  select max(coalesce(o.pago_em, o.criado_em)) into v_ult from eb.orders o
  where (o.email = lower(p_email) or (v_cid is not null and o.contact_id = v_cid)) and o.produto = 'front' and o.status = 'paid'
    and coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump');
  if v_ult is null then return null; end if;
  if v_ult >= v_desde and eb.vsl_passou(v_ult) then return 'ok'; end if;   -- comprou com o vídeo ligado: nunca teve ficha
  return case when v_ult >= v_desde then 'pendente' else 'isenta' end;
end $$;

-- o que o app e a ficha precisam (Escola · Acesso): situação + respostas do quiz (a ficha não pergunta de novo, mesmo em outro aparelho)
-- (27/12) upsell só com o vídeo ligado: status 'video' + `ate` (hora em que o app abre) nos primeiros eb.vsl_min() minutos da 1ª compra,
-- enquanto ela não termina o upsell; depois 'ok'. `viu` = já abriu a página do vídeo (só para compra depois do corte: false → tela 9 do app).
create or replace function eb.anamnese_info(p_email text) returns jsonb language plpgsql stable as $$
declare v_cid bigint; q eb.quiz; v_vsl timestamptz := eb.vsl_desde(); v_pago timestamptz; v_ate timestamptz; v_r jsonb;
begin
  select contact_id into v_cid from eb.contacts where email = lower(p_email);
  if v_cid is not null then
    select qz.* into q from eb.contact_visitors cv join eb.quiz qz using (visitor_id)
    where cv.contact_id = v_cid order by qz.completou desc, qz.atualizado_em desc limit 1;
  end if;
  if v_vsl is not null then
    select min(coalesce(o.pago_em, o.criado_em)) into v_pago from eb.orders o
    where (o.email = lower(p_email) or (v_cid is not null and o.contact_id = v_cid)) and o.produto = 'front' and o.status = 'paid';
    v_ate := v_pago + make_interval(mins => eb.vsl_min());
    v_r := case when v_pago is null then jsonb_build_object('status', null)
                when v_pago >= v_vsl and v_ate > now() and not eb.vsl_fim(v_cid, v_pago) then
                  jsonb_build_object('status', 'video', 'ate', to_char(v_ate at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
                else jsonb_build_object('status', 'ok') end
           || case when v_pago >= v_vsl then jsonb_build_object('viu', eb.vsl_viu(v_cid, v_pago)) else '{}'::jsonb end;
    return v_r || jsonb_build_object('desde', v_vsl,
      'quiz', case when q.visitor_id is not null then jsonb_build_object('nome', q.nome, 'r', q.respostas) end);
  end if;
  return jsonb_build_object('status', eb.anamnese_status(p_email), 'desde', eb.anamnese_desde(),
    'quiz', case when q.visitor_id is not null then jsonb_build_object('nome', q.nome, 'r', q.respostas) end);
end $$;

-- trava da régua durante a reaplicação (ver eb.migrando); a 006 baixa
insert into eb.config (chave, valor, descricao) values ('migrando_desde', case when eb.vsl_desde() is not null then clock_timestamp()::text else '' end,
  'interno: migração em andamento com o vídeo ligado (a régua espera; a 006 limpa, vence em 15 min)')
on conflict (chave) do update set valor = excluded.valor, atualizado_em = now();
