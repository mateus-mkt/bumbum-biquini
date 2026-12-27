-- ============================================================
-- Escola · Acompanhamento com a Bia no WhatsApp (upsell novo, 22/12). Idempotente; aplicar depois da 001 → 002 → 003 → 004.
-- DURAÇÃO: 7 dias. (23/12: passou a 21 dias pela VSL v2; na mesma noite a VSL v3 tirou os 21 dias e o dono voltou para 7.)
-- O dia 7 encerra: a 1ª resposta depois do lembrete a7 recebe o fechamento → concluido (o dia 8 até as 12h ainda conta como 7).
--   Se o a7 não vai sair (ela tocou "Parar lembretes", passo a7 desligado ou a7 pulado), vale a 1ª resposta do dia 7 depois do horário dela.
-- NÃO APLICAR EM PRODUÇÃO antes da liberação (VSL nova revisada + deploy do site). Plano: "Upsell novo: Acelerador Bumbum Cheio", 2a–2e e 7.
-- Roteiro aprovado em 22/12 (textos finais; o plano manda copiar para docs/acompanhamento-roteiro.md) → eb.acomp_roteiro.
--
-- O que tem aqui:
--   · produto PRÓPRIO na Cakto (22/12, decisão do dono): "Acelerador Bumbum Cheio" (8a20c2b8-1fbb-4fab-af35-942ae815e624), com 2 ofertas:
--       qtkoksn R$ 97 (upsell: tudo)  → eb.orders.produto = 'acomp'           (o app expande em acompanhamento + lanche + acelerador + barriga + véspera)
--       tfjsxbn R$ 47 (downsell)      → eb.orders.produto = 'acompanhamento'  (só o acompanhamento; gatilho orders_acomp_produto troca o slug pela oferta)
--     Nada é renomeado: Sob Medida (acelerador, 46iuyhf/4dks4u3/gqnkamg) e Mercado do Bumbum (lista, x7tv2b3) ficam como estão e NUNCA
--     dão acompanhamento. O direito vale para as 2 ofertas novas pagas a partir de eb.config.acomp_desde (eb.acomp_desde / eb.acomp_pedido).
--   · eb.acompanhamento (1 por pessoa), criado por GATILHO em eb.orders (pago → aguardando; reembolso/chargeback → pausado): o workflow
--     de vendas da Cakto não muda.
--   · eb.wa_perfil(telefone) para a triagem do Chatwoot; eb.acomp_produtos(email) / eb.tem_acompanhamento(email) para o Escola · Acesso.
--   · robô: eb.acomp_robo(telefone) (eb.wa_entrada chama e devolve `acomp`), eb.acomp_contexto(telefone) (o n8n chama ANTES do
--     classificador: última fala da Bia, dia, foto de hoje), eb.acomp_decidir(...) (o n8n chama depois do classificador),
--     eb.acomp_devolver(telefone) (conversa resolvida no Chatwoot), eb.acomp_registrar(...) (log da resposta humana).
--     Rodada 2 (22/12, textos aprovados): responde sozinho o máximo possível; equipe só em último caso (ver eb.acomp_decidir).
--     Contrato com o n8n (rodada 2): `acomp.ramo` = 'parar' quando a aluna aguardando/ativa DIGITOU parar/sair (optout de marketing +
--     lembretes desligados; usar no lugar do classificador), senão null; o BOTÃO "Não quero receber" de outra régua é só optout de
--     marketing e não vai ao robô; áudio → ramo 'audio'; foto/vídeo/arquivo COM legenda → tipo da mídia + ramo da legenda; ramos novos
--     em eb.acomp_ramo.
--   · conteúdo como dado: eb.acomp_roteiro (textos aprovados, com {nome} {objetivo} {horario} {n} {app_url}) e eb.acomp_rotulos (rótulos
--     e o HORÁRIO DO LEMBRETE de cada resposta da ficha: um lugar só; sem ficha = 'sem_ficha' 8h até ela preencher, eb.acomp_horario).
--   · lembretes: régua `acompanhamento` em eb.wa_passos (a0 boas-vindas, a1..a7 lembrete do dia) montada por eb.acomp_tick(p_agora),
--     que o eb.regua_tick chama no início de cada rodada: os lembretes saem no mesmo lote do workflow da régua, antes do marketing.
--     TODOS OS PASSOS NASCEM DESLIGADOS (ativo = false, whatsapp = false).
--   · downsell da ficha (régua downsell_ficha, 90 min depois de ver a oferta e não comprar) passa para a oferta nova no lançamento:
--     template eb_acomp_oferta + link para a tela do downsell em /anamnese/ (bloco "DIA DO LANÇAMENTO" no fim).
-- Funções da 001/003 que esta migração SOBRESCREVE (a 001 e a 003 não mudam; seção "FUNÇÕES DA 001/003 SOBRESCRITAS AQUI"): eb.produto_slug (001),
--   eb.preco_var, eb.wa_destino, eb.wa_tem, eb.regua_tick, eb.wa_entrada (003). Reaplicar a 001/003 depois da 005 desfaz isso: reaplicar sempre 001 → 005 em ordem.
--
-- Templates na Meta (enviados em 22/12, PENDING):
--   eb_acomp_boas_vindas  id 2031085848164509  UTILITY   {{1}} nome   (23/12: APPROVED como UTILITY; em 22/12 chegou a aparecer como MARKETING)
--   eb_acomp_lembrete     id 2361483774634865  UTILITY   {{1}} nome {{2}} dia · respostas rápidas Fiz / Preciso de ajuda / Parar lembretes
--   eb_acomp_oferta       id 1874904006875283  MARKETING {{1}} nome {{2}} preço downsell {{3}} preço cheio · URL "Quero minha vaga" + "Não quero receber"
--
-- LIGAR (nesta ordem):
--   1) Lançamento (junto com o deploy do site): select eb.acomp_lancar();
--      → acomp_desde = agora, se vazio (CORTE DO DIREITO: compras das 2 ofertas a partir daqui viram acompanhamento; nunca é apagado)
--      → acomp_vendendo = true (CHAVE DE VENDA: downsell_ficha passa para a oferta nova, SÓ e-mail até o eb_acomp_oferta ser APPROVED)
--   2) eb_acomp_oferta APPROVED (MARKETING): update eb.wa_textos set liberado = true where chave = 'eb_acomp_oferta';
--      (o WhatsApp do downsell_ficha volta a sair se o passo estiver com whatsapp = true, como hoje)
--   3) eb_acomp_boas_vindas e eb_acomp_lembrete (os 2 UTILITY) APPROVED:
--        update eb.wa_passos set ativo = true, whatsapp = true where regua = 'acompanhamento';
--      (sem isso o robô já responde quem escreve; só os lembretes e a boas-vindas não saem)
--   Pré-requisito: wa_modo = 'producao' (em 'teste' só os telefones_teste recebem).
--
-- DESFAZER (rollback):
--   · parar lembretes:        update eb.wa_passos set ativo = false where regua = 'acompanhamento';
--   · parar o robô:           update eb.acompanhamento set status = 'pausado' where status in ('aguardando', 'ativo');   (tudo volta a cair só no Chatwoot)
--   · parar de vender:        update eb.config set valor = 'false' where chave = 'acomp_vendendo';   (e desativar as ofertas qtkoksn/tfjsxbn na Cakto)
--                             (o downsell_ficha volta ao eb_downsell_ficha / Cakto e a oferta 'acomp' vista na ficha não gera mais downsell.
--                              NÃO apagar acomp_desde: é o corte do direito; quem já pagou continua com o acompanhamento e o acesso no app)
--   · remover tudo (banco de teste): drop trigger if exists orders_acomp on eb.orders; drop trigger if exists orders_acomp_produto on eb.orders;
--     drop table eb.acomp_log, eb.acomp_roteiro, eb.acomp_rotulos, eb.acompanhamento; delete from eb.wa_passos where regua = 'acompanhamento';
--     delete from eb.wa_textos where chave like 'eb\_acomp\_%'; e reaplicar a 001 e a 003 (voltam as funções sobrescritas: eb.produto_slug,
--     eb.preco_var, eb.wa_destino, eb.wa_tem, eb.regua_tick, eb.wa_entrada). O produto 8a20c2b8 em eb.produtos e os pedidos 'acomp' /
--     'acompanhamento' ficam (são vendas reais).
-- ============================================================

-- ---------- Configuração ----------
insert into eb.config (chave, valor, descricao) values
  ('acomp_desde', '', 'data (ISO) do lançamento do acompanhamento: compras das ofertas acomp_oferta_up/down a partir daqui dão o acompanhamento e o downsell da ficha passa para a oferta nova. Vazio = desligado. Ligar com select eb.acomp_lancar()'),
  ('acomp_oferta_up', 'qtkoksn', 'oferta da Cakto do upsell do acompanhamento (R$ 97, produto próprio "Acelerador Bumbum Cheio", slug acomp)'),
  ('acomp_oferta_down', 'tfjsxbn', 'oferta da Cakto do downsell do acompanhamento (R$ 47, "Acompanhamento com a Bia", mesmo produto, slug acompanhamento): só o acompanhamento'),
  ('acomp_preco', '97', 'preço do acompanhamento (upsell) em R$: variável {{3}} do eb_acomp_oferta'),
  ('acomp_preco_down', '47', 'preço do downsell do acompanhamento em R$: variável {{2}} do eb_acomp_oferta'),
  ('acomp_tolerancia', '3 hours', 'lembrete do dia que não saiu até esse tempo depois do horário dela (n8n parado) é pulado (atrasado): não chega lembrete fora de hora'),
  ('acomp_vendendo', 'false', 'true | false: a oferta do acompanhamento está à venda (downsell da ficha com o eb_acomp_oferta). Separado do direito (acomp_desde): desligar não tira o acompanhamento de quem pagou'),
  ('chatwoot_hook_token', '', 'token que o webhook do Chatwoot manda para o n8n (conversa resolvida → eb.acomp_devolver). Preenchido no lançamento')
on conflict (chave) do nothing;

-- (22/12) as ofertas eram as antigas 4dks4u3/x7tv2b3 numa versão anterior desta migração: troca só se ainda estiverem lá
update eb.config set valor = 'qtkoksn', descricao = 'oferta da Cakto do upsell do acompanhamento (R$ 97, produto próprio "Acelerador Bumbum Cheio", slug acomp)', atualizado_em = now()
 where chave = 'acomp_oferta_up' and valor = '4dks4u3';
update eb.config set valor = 'tfjsxbn', descricao = 'oferta da Cakto do downsell do acompanhamento (R$ 47, "Acompanhamento com a Bia", mesmo produto, slug acompanhamento): só o acompanhamento', atualizado_em = now()
 where chave = 'acomp_oferta_down' and valor = 'x7tv2b3';

-- produto próprio do acompanhamento: slug 'acomp' (o upsell, tudo); o downsell vira 'acompanhamento' pelo gatilho orders_acomp_produto
insert into eb.produtos (produto_cakto, slug, nome) values ('8a20c2b8-1fbb-4fab-af35-942ae815e624', 'acomp', 'Acelerador Bumbum Cheio')
on conflict (produto_cakto) do update set slug = excluded.slug, nome = excluded.nome;

-- a oferta está à venda? (chave de VENDA; o direito de quem pagou é eb.acomp_pedido / acomp_desde)
create or replace function eb.acomp_vendendo() returns boolean language sql stable as $$
  select lower(coalesce(eb.cfg('acomp_vendendo'), '')) in ('true', 'sim')
$$;

-- CORTE DO DIREITO (null = desligado: nenhuma compra vira acompanhamento). Nunca apagar depois do lançamento (rollback = acomp_vendendo).
create or replace function eb.acomp_desde() returns timestamptz language plpgsql stable as $$
begin
  if coalesce(eb.cfg('acomp_desde'), '') = '' then return null; end if;
  return eb.cfg('acomp_desde')::timestamptz;
exception when others then return null;   -- data mal preenchida = desligado
end $$;

-- este pedido dá o acompanhamento? oferta qtkoksn/tfjsxbn E pago a partir de acomp_desde (ofertas antigas de outros produtos nunca contam)
create or replace function eb.acomp_pedido(p_oferta text, p_quando timestamptz) returns boolean language sql stable as $$
  select eb.acomp_desde() is not null and coalesce(p_quando, now()) >= eb.acomp_desde()
     and p_oferta is not null and p_oferta in (nullif(eb.cfg('acomp_oferta_up'), ''), nullif(eb.cfg('acomp_oferta_down'), ''))
$$;

create or replace function eb.acomp_oferta(p_oferta text) returns boolean language sql stable as $$
  select p_oferta is not null and p_oferta in (nullif(eb.cfg('acomp_oferta_up'), ''), nullif(eb.cfg('acomp_oferta_down'), ''))
$$;

-- slugs de um pedido para a triagem (eb.wa_perfil): o upsell ('acomp') também conta como 'acompanhamento' (etiqueta da triagem);
-- o downsell já é 'acompanhamento'. Os demais ficam com o próprio slug. (p_oferta / p_quando ficam por compatibilidade.)
create or replace function eb.slugs_pedido(p_produto text, p_oferta text, p_quando timestamptz) returns text[] language sql stable as $$
  select case when p_produto = 'acomp' then array['acomp', 'acompanhamento'] else array[p_produto] end
$$;

-- o que um pedido pago dá em conteúdo, para o "já tem" da régua (eb.wa_tem): o upsell do acompanhamento ('acomp') inclui o acelerador
-- (Sob Medida), a barriga e a véspera; o downsell ('acompanhamento') só o acompanhamento.
create or replace function eb.slugs_conteudo(p_produto text) returns text[] language sql immutable as $$
  select case p_produto when 'acomp' then array['acomp', 'acompanhamento', 'acelerador', 'barriga', 'vespera', 'lanche']
                        else array[p_produto] end
$$;

-- pedido da oferta do downsell (tfjsxbn) no produto do acompanhamento: slug 'acompanhamento', não 'acomp' (as 2 ofertas são do mesmo produto
-- e a 001 acha o slug pelo produto). BEFORE: o RETURNING do eb.ingest_order (Purchase/CAPI, e-mail de acesso) já sai com o slug certo, e a
-- reclassificação da 001 ("produto pelo id") não volta o downsell para 'acomp'.
create or replace function eb.acomp_produto_trg() returns trigger language plpgsql as $$
begin
  if new.oferta_id is not null and new.oferta_id = nullif(eb.cfg('acomp_oferta_down'), '') and coalesce(new.produto, 'desconhecido') in ('acomp', 'desconhecido') then
    new.produto := 'acompanhamento';
  end if;
  return new;
end $$;
drop trigger if exists orders_acomp_produto on eb.orders;
create trigger orders_acomp_produto before insert or update on eb.orders for each row execute function eb.acomp_produto_trg();
-- (23/12, revisão) pedido do produto novo gravado ANTES desta migração (compra de teste do dono, link vazado: as ofertas já estão ativas
-- na Cakto) entrou pelo nome "Acelerador Bumbum Cheio" como 'acelerador' (Sob Medida): volta para o slug do produto ('acomp'); o gatilho
-- BEFORE acima já grava o downsell (tfjsxbn) como 'acompanhamento'. Idempotente (o downsell já certo não é tocado).
update eb.orders o set produto = p.slug from eb.produtos p
 where p.produto_cakto = '8a20c2b8-1fbb-4fab-af35-942ae815e624' and o.produto_cakto = p.produto_cakto
   and o.produto is distinct from p.slug and o.produto is distinct from 'acompanhamento';
update eb.orders set produto = 'acompanhamento' where oferta_id = (select nullif(valor, '') from eb.config where chave = 'acomp_oferta_down') and produto in ('acomp', 'desconhecido');

-- produtos do acompanhamento para o app (endpoint de acesso): ['acomp'] = pagou o upsell (o app expande em acompanhamento + lanche +
-- acelerador + barriga + véspera); ['acompanhamento'] = só o downsell; [] = nenhum. Pelo slug do pedido pago (eb.orders.produto, o mesmo
-- que o app recebe; reembolso/chargeback mudam o status). Sem o corte acomp_desde: quem pagou o produto novo tem o conteúdo (o robô
-- é que só começa para pedido pago a partir de acomp_desde, ver eb.acomp_pedido).
create or replace function eb.acomp_produtos(p_email text) returns text[] language sql stable as $$
  select case when bool_or(o.produto = 'acomp') then array['acomp']
              when bool_or(o.produto = 'acompanhamento') then array['acompanhamento']
              else '{}'::text[] end
  from eb.orders o
  where p_email is not null and o.status = 'paid' and o.produto in ('acomp', 'acompanhamento')
    and (o.email = lower(btrim(p_email))
         or o.contact_id = (select c.contact_id from eb.contacts c where c.email = lower(btrim(p_email))))
$$;

-- tem o acompanhamento? (Escola · Acesso soma o slug 'acompanhamento' aos produtos)
create or replace function eb.tem_acompanhamento(p_email text) returns boolean language sql stable as $$
  select cardinality(eb.acomp_produtos(p_email)) > 0
$$;

-- busca por telefone nas duas variantes (12 e 13 dígitos): a triagem e o robô procuram por eb.fone_wa(telefone)
create index if not exists contacts_fone_wa on eb.contacts (eb.fone_wa(telefone));

-- ---------- Tabelas ----------
-- rótulos das respostas da ficha (eb.forms tipo 'anamnese': payload.objetivo / payload.horario; site/assets/js/anamnese-data.js)
-- horario.hora = HORÁRIO DO LEMBRETE DIÁRIO (São Paulo). A página da oferta promete estes horários ("ela te chama às 6h30"):
-- mudar aqui = mudar lá (site/assets/js). Sem resposta ou resposta desconhecida = 'livre' (09:00). Fora da janela 08–22h de propósito.
create table if not exists eb.acomp_rotulos (
  campo   text not null,                    -- horario | objetivo
  codigo  text not null,                    -- valor gravado pela ficha
  texto   text not null,                    -- como entra no {horario} / {objetivo} da mensagem do dia 0
  hora    time,                             -- só horario: hora do lembrete
  primary key (campo, codigo)
);
insert into eb.acomp_rotulos (campo, codigo, texto, hora) values
  ('horario', 'acordar', 'logo ao acordar, às 6h30', '06:30'),
  ('horario', 'almoco', 'na hora do almoço, ao meio-dia', '12:00'),
  ('horario', 'noite', 'à noite, às 21h', '21:00'),
  ('horario', 'livre', 'de manhã, às 9h', '09:00'),
  ('horario', 'sem_ficha', 'de manhã, às 8h', '08:00'),   -- (22/12, dono) sem ficha preenchida: lembrete às 8h até ela preencher (eb.acomp_horario)
  -- objetivo: os mesmos rótulos da devolutiva (OBJETIVO.o em anamnese-data.js)
  ('objetivo', 'empinado', 'um bumbum empinado, que preencha a calça', null),
  ('objetivo', 'firme', 'um bumbum firme, sem flacidez', null),
  ('objetivo', 'barriga', 'uma barriga lisa', null),
  ('objetivo', 'inchaco', 'parar de viver estufada', null)
on conflict (campo, codigo) do update set texto = excluded.texto, hora = excluded.hora;

-- 1 acompanhamento por pessoa. status: aguardando (pagou e ainda não escreveu) → ativo (escreveu: dia 0) → concluido (depois do dia 7);
-- humano (o robô passou para a equipe; volta com eb.acomp_devolver) · pausado (reembolso/chargeback, ou à mão)
create table if not exists eb.acompanhamento (
  id                  bigserial primary key,
  contact_id          bigint not null unique references eb.contacts(contact_id),
  telefone            text,                 -- formato do WhatsApp (eb.fone_wa)
  pedido              text,                 -- eb.orders.order_id que deu o direito
  oferta              text,                 -- qtkoksn (upsell) | tfjsxbn (downsell)
  inicio              timestamptz,          -- 1ª mensagem dela (dia 0); null = aguardando
  dia                 int not null default 0,   -- último dia de lembrete/conversa (0..7)
  horario             text,                 -- resposta `horario` da ficha (acordar | almoco | noite | livre)
  status              text not null default 'aguardando' check (status in ('aguardando', 'ativo', 'humano', 'pausado', 'concluido')),
  ultima_resposta_em  timestamptz,
  falhas_entendimento int not null default 0,   -- "não entendi" seguidos; o 2º passa para a equipe
  lembretes           boolean not null default true,   -- false = tocou em "Parar lembretes" (o robô continua respondendo)
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now()
);
alter table eb.acompanhamento add column if not exists humano_desde timestamptz;       -- quando o robô passou para a equipe (status humano)
alter table eb.acompanhamento add column if not exists alerta_humano_em timestamptz;   -- último alerta "na equipe sem resposta" (1 por passagem)
-- (23/12) por que passou para a equipe: dor | saude | duvida/reembolso/cobranca/pagamento/golpe_nao_comprou (dinheiro) | nao_entendeu |
-- audio | acesso | pergunta | equipe… Dor, saúde e dinheiro NÃO voltam sozinhos ao robô em 24 h (eb.acomp_motivo_fixo): só pela equipe.
alter table eb.acompanhamento add column if not exists humano_motivo text;
-- (23/12) horário do lembrete trocado pelo chat (resposta manhã/almoço/noite ao texto do horario/horario_d0): vale a partir do dia seguinte ao
-- horario_chat_em; horario_ant = o que valia antes (para o resto do dia da troca). Ver eb.acomp_horario_vigente.
alter table eb.acompanhamento add column if not exists horario_chat text;
alter table eb.acompanhamento add column if not exists horario_chat_em timestamptz;
alter table eb.acompanhamento add column if not exists horario_ant text;
create index if not exists acomp_tel on eb.acompanhamento (telefone);
create index if not exists acomp_status on eb.acompanhamento (status);

-- roteiro (textos APROVADOS em 22/12, verbatim do roteiro aprovado). 1 a 3 mensagens curtas por linha.
-- Marcadores: {nome} (1º nome), {objetivo} e {horario} (eb.acomp_rotulos, pela ficha), {n} (dia).
-- ativo = false: linha reservada sem texto definido (o robô não responde nada por ela).
create table if not exists eb.acomp_roteiro (
  chave     text primary key,
  dia       int,                            -- null = qualquer dia
  momento   text not null,                  -- d0 | checkin | foto | ramo | dia4 | dia7 | botao
  ramo      text,
  mensagens text[] not null default '{}',
  ativo     boolean not null default true,
  obs       text,
  check (not ativo or cardinality(mensagens) between 1 and 3)
);

create table if not exists eb.acomp_log (
  id                bigserial primary key,
  acompanhamento_id bigint references eb.acompanhamento(id),
  telefone          text,
  direcao           text not null check (direcao in ('in', 'out')),
  tipo              text not null check (tipo in ('texto', 'imagem', 'botao')),
  ramo              text,                   -- ramo escolhido (entrada) / chave do roteiro (saída)
  quem              text not null check (quem in ('robo', 'humano', 'aluna')),
  texto             text,                   -- até 1000 caracteres
  wamid             text,                   -- mensagem dela (evita processar 2x o mesmo webhook)
  envio_id          bigint,                 -- eb.wa_envios da resposta do robô
  criado_em         timestamptz not null default now()
);
create unique index if not exists acomp_log_wamid on eb.acomp_log (wamid) where wamid is not null and direcao = 'in';
create index if not exists acomp_log_acomp on eb.acomp_log (acompanhamento_id, criado_em);

-- ---------- Roteiro (textos aprovados; não editar sem o dono) ----------
insert into eb.acomp_roteiro (chave, dia, momento, ramo, mensagens, ativo, obs) values
  ('d0', 0, 'd0', null, array[
     'Oii, {nome}! 💚 Que bom te ver aqui. A partir de agora a gente vai junto, todo dia, até você pegar o jeito.',
     'Já li a sua ficha: você quer {objetivo} e o seu melhor horário é {horario}. Vou te chamar nesse horário, combinado?',
     'Pra começar, me manda uma foto de costas do seu dia 0 (de biquíni, calcinha ou legging). É só pra você comparar depois 📸'],
   true, '1ª mensagem dela ("Oi Bia, quero começar meu acompanhamento"). Se a 1ª coisa for a foto: as 2 primeiras + foto_d0'),
  -- sem ficha (ex.: comprou o downsell sem preencher): não finge que leu a ficha; manda preencher no app e chama às 8h até lá.
  -- texto APROVADO pelo dono em 22/12 (rodada 2)
  ('d0_sem_ficha', 0, 'd0', null, array[
     'Oii, {nome}! 💚 Que bom te ver aqui. A partir de agora a gente vai junto, todo dia, até você pegar o jeito.',
     'Antes de tudo, preenche rapidinho a sua ficha no app (leva 1 minutinho): {app_url} Assim eu já sei o seu objetivo e o melhor horário pra te chamar. Até lá, te chamo todo dia às 8h, combinado?',
     'E já me manda uma foto de costas do seu dia 0 (de biquíni, calcinha ou legging). É só pra você comparar depois 📸'],
   true, 'dia 0 de quem não tem ficha (aprovado 22/12): lembretes às 8h até preencher; depois seguem o horário da ficha (eb.acomp_horario)'),
  ('foto_d0', 0, 'foto', null, array['Recebi ✅ Amanhã é o seu dia 1. E hoje à noite não esquece do seu Lanche da Cama 🌙'], true, 'foto do dia 0'),
  ('checkin', null, 'checkin', null, array['Bom dia, {nome}! ☀️ Dia {n}. Já fez o seu ritual? Quando terminar, me manda a foto de hoje 📸'], true,
   'lembrete dos dias 1 a 7 (menos 4 e 7) quando a conversa está aberta (24 h); fechada = template eb_acomp_lembrete'),
  ('foto', null, 'foto', null, array['Recebi! 🔥 Me conta: onde você sentiu mais hoje, e o que está achando até agora?'], true, 'foto dos dias 1 a 7'),
  ('coxa', null, 'ramo', 'coxa', array[
     'Isso é super comum agora: é o seu bumbum ainda meio dormindo e a coxa fazendo o trabalho dele.',
     'Amanhã, na ponte, empurra o chão pelo calcanhar (não pela ponta do pé) e segura o bumbum apertadinho 2 segundos lá em cima. Me conta se mudou? 💪'], true, null),
  ('bumbum', null, 'ramo', 'bumbum', array['Issooo! 🔥 Sentir no bumbum é sinal de que ele está acordando. Mantém assim, e amanhã tenta segurar 1 segundo a mais lá em cima.'], true, null),
  ('lombar_joelho', null, 'ramo', 'lombar_joelho', array['Obrigada por me contar 💚 Amanhã faz a ponte com os pés um pouco mais perto do bumbum e sobe só até onde ficar confortável. Se piorar, virar pontada ou não passar, para e me avisa.'], true, 'dor leve'),
  ('desanimada', null, 'ramo', 'desanimada', array['Ei, é normal sentir isso agora. O espelho é o último a mudar: primeiro o bumbum acorda, depois enche. Você já começou, e é isso que a maioria não faz. Amanhã eu te chamo de novo 💚'], true, null),
  ('nao_vai_conseguir', null, 'ramo', 'nao_vai_conseguir', array['Tudo bem! Faz só a versão de 1 minuto: 3 pontes bem apertadas, ainda na cama. Já conta, e você não volta pro zero 😉'], true, 'também "não fiz"'),
  ('gostando', null, 'ramo', 'gostando', array['Ahh que bom!! 🥰 É assim que começa. Continua que amanhã tem mais.'], true, null),
  ('humano', null, 'ramo', 'humano', array['Entendi. Vou ver isso com a equipe agora e já te retorno, tá? Até lá, não faz o movimento que doeu 💚'], true,
   'dor forte, saúde, reclamação, reembolso, pedido de pessoa: passa para a equipe (status humano)'),
  ('identidade', null, 'ramo', 'identidade', array['Sou a assistente da Bia, treinada no método dela 💚 E a equipe acompanha tudo comigo: quando precisa de uma pessoa, ela entra aqui na conversa.'], true, 'pergunta se é robô ou se é a Bia (23/12: "assistente da Bia", aprovado; substitui "Aqui é a equipe da Bia")'),
  ('nao_entendeu', null, 'ramo', 'nao_entendeu', array['Não entendi direitinho 🙈 Me conta de novo com outras palavras?'], true,
   'o 2º seguido passa para a equipe com humano_equipe (texto de 22/12, rodada 2)'),
  ('nao_entendeu_foto', null, 'ramo', 'nao_entendeu', array['Não entendi direitinho 🙈 Me conta com outras palavras: onde você sentiu mais, no bumbum, na coxa ou na lombar?'], true,
   '"não entendi" quando a foto de hoje já chegou'),
  ('dia4', 4, 'dia4', null, array['Dia 4, {nome}. Vou te contar um segredo: é hoje que a maioria desiste, porque o espelho ainda não mudou. Mas o seu bumbum já está acordando por dentro. Faz o ritual e me manda a foto, que eu quero te ver passando do dia 4 💪'], true,
   'lembrete do dia 4 com a conversa aberta'),
  ('dia7', 7, 'dia7', null, array['Dia 7! 🎉 Manda a foto de hoje do mesmo ângulo da do dia 0 e compara as duas: você nota alguma diferença?'], true,
   'lembrete do dia 7 com a conversa aberta'),
  ('dia7_fechamento', 7, 'dia7', null, array['Você chegou até aqui, e isso já muda tudo. Me conta em uma frase como foi essa semana? (Se você deixar, vira depoimento.)'], true,
   '1ª resposta dela no dia 7 depois do lembrete a7 (foto ou texto): encerra (concluido)'),
  -- abaixo: NÃO estão no roteiro aprovado em 22/12 (textos pedidos na integração do robô) → conferir com o dono antes de ligar
  ('humano_equipe', null, 'ramo', 'humano', array['Vou ver isso com a equipe agora e já te retorno, tá? 💚'], true,
   'passa para a equipe sem falar de dor: 2º "não entendi", "não entendi" depois do "Preciso de ajuda", 2ª dúvida no dia, 2º acesso/áudio em 24 h, reembolso/pessoa/reclamação, "não comprei"'),
  ('fiz', null, 'botao', 'fiz', array['Boa! Me manda a foto de hoje 📸'], true, 'botão "Fiz" / "fiz" sem foto (CONFERIR COM O DONO)'),
  ('parar_lembretes', null, 'botao', 'parar', array['Combinado, paro os lembretes. Quando quiser falar comigo, é só mandar mensagem aqui 💚'], true,
   'botão "Parar lembretes" (CONFERIR COM O DONO)'),
  -- rodada 2 (22/12, textos APROVADOS pelo dono): responder sozinho o máximo possível; equipe só em último caso
  ('saudacao', null, 'ramo', 'saudacao', array['Oii, {nome}! 💚 Tô aqui. Já fez o ritual de hoje? Quando terminar, me manda a foto 📸'], true, 'oi/bom dia sem a foto de hoje'),
  ('saudacao_feito', null, 'ramo', 'saudacao', array['Oii, {nome}! 💚 O de hoje já tá feito, viu? Descansa que amanhã eu te chamo.'], true, 'oi/bom dia com a foto de hoje'),
  ('saudacao_d0', 0, 'ramo', 'saudacao', array['Oii, {nome}! 💚 Tô aqui. Quando puder, me manda a foto de costas do seu dia 0 📸'], true,
   'dia 0 sem a foto: oi/ok/fiz/amei/"e agora?"/"não entendi" (no máximo 1x a cada 3 h, contando as boas-vindas; dentro da janela 💚; nunca conta falha)'),
  ('ok', null, 'ramo', 'ok', array['💚'], true, 'ok/👍/kkk: no máximo 1x por dia (depois, sem resposta)'),
  ('comecar', null, 'ramo', 'comecar', array['Oi, {nome}! Você já começou 💚 Hoje é o seu dia {n}. Já fez o ritual? Quando terminar, me manda a foto 📸'], true,
   'frase de começar de novo, já ativa (no dia 0 vira saudacao_d0 / ok)'),
  ('vai_fazer', null, 'ramo', 'vai_fazer', array['Combinado! 💪 Quando terminar, me manda a foto 📸'], true, 'vai fazer mais tarde / agora'),
  ('fiz_feito', null, 'ramo', 'fiz', array['Boa!! 🔥 Me conta: onde você sentiu mais hoje?'], true, '"fiz" com a foto de hoje já recebida'),
  ('foto_outra', null, 'foto', null, array['Recebi essa também ✅'], true, '2ª foto do mesmo dia (fora da rajada de 3 min)'),
  ('caimbra', null, 'ramo', 'caimbra', array[
     'Ai, câimbra é chata né? 🙈 Se der de novo, para na hora, estica a perna devagar e respira que ela passa.',
     'Amanhã começa o ritual com calma, sem pressa nos primeiros movimentos. Se ela voltar sempre ou doer muito, me avisa 💚'], true,
   'aprovado 22/12; a 2ª câimbra em 3 dias → equipe com o texto de dor (humano)'),
  ('outra_regiao', null, 'ramo', 'outra_regiao', array[
     'Sentir um pouco em outros lugares no começo é normal: o corpo ainda tá aprendendo o movimento 💚',
     'Amanhã, foca em apertar bem o bumbum lá em cima da ponte e empurrar o chão pelo calcanhar. Se virar dor, me avisa.'], true,
   'aprovado 22/12: virilha, panturrilha, pé, ombro, pescoço, braço…'),
  ('nao_sentiu', null, 'ramo', 'nao_sentiu', array['Normal no começo! 💚 Amanhã, na ponte, aperta bem o bumbum lá em cima e segura 2 segundos, empurrando o chão pelo calcanhar. Me conta se sentiu?'], true, null),
  ('dolorido', null, 'ramo', 'dolorido', array['Músculo dolorido nos primeiros dias é normal: é sinal de que ele trabalhou 💪 Se for dor forte, pontada ou uma dor que não passa, para e me avisa.'], true, null),
  ('menstruada', null, 'ramo', 'menstruada', array['Pode fazer sim, se você estiver se sentindo bem 💚 Se a cólica estiver forte, faz só a versão de 1 minuto ou descansa hoje, sem culpa.'], true, null),
  ('horario', null, 'ramo', 'horario', array['Pode sim 💚 O que importa é fazer todo dia. Hoje eu te chamo {horario}. Se quiser outro horário, me responde: manhã, almoço ou noite.'], true, null),
  ('recomecar', null, 'ramo', 'recomecar', array['Não precisa recomeçar 💚 Segue do dia em que você está. Se o dia estiver corrido, faz a versão de 1 minuto (3 pontes bem apertadas) e amanhã segue normal.'], true, null),
  ('resultado', null, 'ramo', 'resultado', array['Cada corpo responde no seu tempo 💚 Primeiro o bumbum acorda (você começa a sentir ele trabalhar), depois o espelho muda. Por isso a foto do dia 0: pra você comparar lá na frente. O segredo é não parar.'], true, null),
  ('atividade', null, 'ramo', 'atividade', array['Pode sim! 💚 Academia, caminhada ou pilates não atrapalham o ritual. Só não deixa de fazer os seus 7 minutos na cama.'], true, null),
  ('dieta', null, 'ramo', 'dieta', array['Aqui a gente não passa dieta, viu? 💚 O foco é o ritual. Se quiser ideia de lanche, no app tem o Lanche da Cama: são só receitas rápidas, sem fogão.'], true, 'upsell (tem o Lanche da Cama)'),
  ('dieta_down', null, 'ramo', 'dieta', array['Aqui a gente não passa dieta, viu? 💚 O foco é o ritual.'], true, 'downsell (sem o Lanche da Cama)'),
  ('lanche', null, 'ramo', 'lanche', array['O Lanche da Cama tá no app 🌙 São receitinhas de 2 minutos, sem fogão, pra você escolher se quiser.'], true, 'só upsell; downsell = dieta_down'),
  ('foto_duvida', null, 'ramo', 'foto_duvida', array['A foto é só pra você comparar depois e pra eu saber que você fez 💚 Só a equipe da Bia vê, e nada é publicado sem você deixar. Se preferir, pode ser de legging, ou só me conta que fez.'], true, null),
  ('acesso', null, 'ramo', 'acesso', array['Tá tudo no app: {app_url} 💚 Entra com o e-mail que você usou na compra. Lá ficam os vídeos do ritual e os seus bônus.'], true, '2º "acesso" em 24 h → equipe'),
  ('golpe', null, 'ramo', 'golpe', array['Não é golpe não, pode ficar tranquila 💚 Aqui é a equipe da Bia, do Efeito Biquíni: você comprou o acompanhamento e a gente te acompanha por aqui todo dia. Se tiver qualquer dúvida sobre a compra, é só me falar.'], true,
   'na 1ª mensagem (aguardando) não começa o dia 0'),
  ('ajuda', null, 'ramo', 'ajuda', array['Claro! Me conta o que aconteceu que eu te ajudo 💚'], true, 'botão "Preciso de ajuda" ou pedido de ajuda; a próxima mensagem (24 h) sem entender → equipe na hora'),
  ('pergunta', null, 'ramo', 'pergunta', array['Me conta um pouquinho mais que eu te ajudo 💚'], true,
   'dúvida genérica (23/12: sem mandar para o vídeo); a 2ª no mesmo dia → equipe (depois do fim: equipe)'),
  ('audio', null, 'ramo', 'audio', array['Ai, por aqui eu não consigo ouvir áudio 🙈 Me escreve rapidinho?'], true, '2º áudio em 24 h → equipe'),
  ('video', null, 'foto', 'video', array['Por aqui eu não consigo ver vídeo 🙈 Me conta por escrito: onde você sentiu mais, no bumbum, na coxa ou na lombar?'], true, 'vídeo: conta como o "fiz" do dia'),
  ('documento', null, 'ramo', 'documento', array['Não consigo abrir arquivo por aqui 🙈 Me conta por escrito?'], true, null),
  ('voltar_lembretes', null, 'botao', 'voltar_lembretes', array['Combinado! Volto a te chamar no seu horário 💚'], true, 'pede os lembretes de volta (lembretes = true)'),
  ('humano_saude', null, 'ramo', 'saude', array['Vou ver isso com a equipe agora e já te retorno, tá? Até lá, melhor pausar o ritual 💚'], true,
   'saúde sem dor (gravidez, pós-parto, cirurgia, remédio): equipe'),
  -- dia 7 = fim (textos aprovados em 22/12, versão de 7 dias; depoimento e pos_d7 com os bônus "pra sempre", como na VSL v3)
  ('gostando_d7', 7, 'dia7', 'gostando', array['Ahh que bom!! 🥰 Foi muito bom te acompanhar nesses 7 dias. Continua o ritual até o dia 21, tá?'], true, 'gostando no dia 7 (o último)'),
  ('desanimada_d7', 7, 'dia7', 'desanimada', array['Ei, é normal sentir isso agora. O espelho é o último a mudar: primeiro o bumbum acorda, depois enche. Você fez 7 dias, mais do que a maioria. Continua até o dia 21 💚'], true,
   'desanimada no dia 7 (sem o "amanhã eu te chamo")'),
  ('depoimento', null, 'dia7', null, array['Obrigada por dividir isso comigo, {nome} 🥹💚 Foi muito bom te acompanhar. O ritual e os seus bônus continuam no app pra sempre: {app_url}'], true,
   '1ª mensagem depois do fechamento do dia 7'),
  ('pos_d7', null, 'dia7', null, array['Oi, {nome}! 💚 O seu acompanhamento comigo foi de 7 dias, mas o ritual segue no app: {app_url}. Se bater dúvida de dor ou de saúde, me escreve que a equipe vê.'], true,
   '(23/12) depois do fim: 1x por dia, para mensagem sem ramo fixo (oi, foto, "Fiz", "voltar lembretes"…), nos 30 dias do eb.acomp_robo'),
  ('festa', null, 'ramo', 'festa', array['Dia de festa tem roteiro 🎉 Se ainda não fez o ritual hoje, faz antes de se arrumar (na cama mesmo). E antes de se vestir, os 2 minutos de ativação da Manhã do Dia Importante, no seu app. Vai arrasar!'], true,
   'dia de festa / evento (upsell: tem a Manhã do Dia Importante)'),
  ('festa_down', null, 'ramo', 'festa', array['Dia de festa tem roteiro 🎉 Se ainda não fez o ritual hoje, faz antes de se arrumar (na cama mesmo). E toda vez que levantar depois de muito tempo sentada, aperta o bumbum 5 vezes antes do primeiro passo. Vai arrasar!'], true,
   'dia de festa / evento (downsell: sem a Manhã do Dia Importante)'),
  ('viagem', null, 'ramo', 'viagem', array['Qualquer cama serve igualzinho 💚 Hotel, casa da mãe, sofá-cama… Se o colchão for muito mole, põe uma toalha dobrada embaixo do quadril. E faz no seu horário de sempre.'], true,
   'viagem / fora de casa'),
  ('todo_dia', null, 'ramo', 'todo_dia', array['Vou sim! 💚 Todo dia eu te chamo no seu horário, e sempre que bater uma dúvida é só me escrever aqui.'], true,
   '"vai me ajudar todo dia mesmo?" (durante o acompanhamento; depois do fim vira o pos_d7)'),
  ('foto_d0_down', 0, 'foto', null, array['Recebi ✅ Amanhã é o seu dia 1. Te chamo amanhã 💚'], true, 'foto do dia 0 do downsell (sem o Lanche da Cama)'),
  -- (23/12, noite) textos novos APROVADOS pelo dono (textos-aprovados-23-12.md, "Robô (005)")
  ('foto_d0_hoje', 1, 'foto', null, array['Recebi ✅ Hoje é o seu dia 1: daqui a pouco eu te chamo 💚'], true,
   'foto do dia 0 que chega no dia 1 antes do horário do lembrete a1 (madrugada), upsell e downsell'),
  ('tecnica', null, 'ramo', 'tecnica', array['Vamos ver juntas 💚 Quando você sobe na ponte, onde sente mais: no bumbum, na coxa ou na lombar? Pela sua resposta eu te digo o ajuste de amanhã.'], true,
   '"tô fazendo certo?" / "sentindo no lugar certo?": a resposta seguinte cai em coxa/bumbum/lombar_joelho'),
  ('coxa_2', null, 'ramo', 'coxa', array['Ainda na coxa? Vamos ajustar mais uma coisa 💪 Amanhã, além do calcanhar, aproxima um pouco os pés do bumbum e aperta o bumbum antes de subir, não só lá em cima. Me conta se mudou?'], true,
   'coxa de novo (a 2ª vez no acompanhamento em diante)'),
  ('desanimada_equipe', null, 'ramo', 'desanimada', array['Eu li tudo, viu? 💚 Não é pra você fazer isso sozinha. Vou pedir pra alguém da equipe falar com você hoje.'], true,
   '2º desânimo em 24 h: passa para a equipe (sem etiqueta de dor; volta sozinha em 24 h sem atendente)'),
  ('gostando_d4', null, 'ramo', 'gostando', array['Ahh que orgulho!! 🥰 Você já passou da parte em que a maioria larga. Continua que amanhã tem mais.'], true, 'gostando nos dias 4 a 6'),
  ('acolher', null, 'ramo', 'acolher', array['Obrigada por dividir isso comigo, {nome} 💚 Que bom que esses 7 minutos estão sendo um momento seu. Eu tô aqui com você.'], true,
   'desabafo de momento difícil + agradecimento'),
  ('festa_comida', null, 'ramo', 'festa_comida', array['Aproveita a festa sem culpa 💚 Um dia de festa não apaga o seu esforço: o que conta é o ritual de amanhã de manhã, na cama, como sempre. Vai e se diverte!'], true,
   'festa + comer/doce/bebida (upsell e downsell)'),
  ('lanche_down', null, 'ramo', 'lanche', array['O Lanche da Cama é aquele presente de hoje à noite 🌙 Tá no app, na aba Bia: {app_url}. É só uma receitinha de 2 minutos, se você quiser.'], true,
   'lanche no downsell (no lugar do dieta_down)'),
  ('dia7_semana', 7, 'dia7', null, array['E hoje fecha a sua semana 🎉 Me conta em uma frase como foi? (Se você deixar, vira depoimento.)'], true,
   'dia 7 depois do a7: coxa/lombar_joelho/caimbra/dolorido/nao_sentiu/bumbum = resposta do ramo + esta (conta como o dia7_fechamento)'),
  ('plano_anti_desistencia', null, 'ramo', null, array['E se bater vontade de largar, abre o seu Plano Anti-Desistência no app (aba Bia): ele é pra esse dia 💚'], true,
   '2ª mensagem de nao_vai_conseguir e recomecar, só no upsell'),
  ('oi_pergunta', null, 'ramo', 'saudacao', array['Tô aqui, {nome} 💚 Me conta, o que você precisa?'], true,
   '"oi??" (com ?) que ficaria sem resposta pela regra do ok/saudação 1x por dia; no máximo 1x a cada 3 h'),
  -- confirmação da troca de horário pelo chat ({horario} = rótulo do horário NOVO). Aprovado pelo dono em 23/12
  ('horario_ok', null, 'ramo', 'horario', array['Combinado 💚 A partir de amanhã eu te chamo {horario}.'], true,
   'resposta manhã/almoço/noite logo depois do texto do horario (ou horario_d0) → grava o horário novo (vale no dia seguinte)'),
  -- dia 0 (antes do 1º lembrete): "Amanhã eu te chamo". Aprovado pelo dono em 23/12
  ('horario_d0', 0, 'ramo', 'horario', array['Pode sim 💚 O que importa é fazer todo dia. Amanhã eu te chamo {horario}. Se quiser outro horário, me responde: manhã, almoço ou noite.'], true,
   'horario no dia 0 (o 1º lembrete é amanhã); nos outros dias, o horario')
on conflict (chave) do update set dia = excluded.dia, momento = excluded.momento, ramo = excluded.ramo, mensagens = excluded.mensagens,
  ativo = excluded.ativo, obs = excluded.obs;
-- linhas que saíram: dia7_continuar (venda de "mais dias": pendência futura do dono) e as da versão de 21 dias (23/12, desfeita na VSL v3)
delete from eb.acomp_roteiro where chave in ('dia7_continuar', 'dia7_depoimento', 'dia14', 'dia21', 'dia21_fechamento', 'gostando_d21', 'desanimada_d21', 'pos_d21');

-- ---------- Ficha, rótulos e marcadores ----------
-- última ficha (eb.forms tipo 'anamnese') da pessoa: pelo contato, pelo e-mail ou pelo pedido do link (mesma regra do eb.anamnese_fez)
-- (23/12) 3 buscas por índice (o OR com exists lia todas as fichas a cada chamada; o eb.acomp_tick chama para cada aluna)
create index if not exists forms_anamnese_contato on eb.forms (contact_id, recebido_em) where tipo = 'anamnese';
create index if not exists forms_anamnese_email on eb.forms (lower(email), recebido_em) where tipo = 'anamnese';
create index if not exists forms_anamnese_pedido on eb.forms ((payload->>'pedido')) where tipo = 'anamnese';
create or replace function eb.acomp_ficha(p_contact bigint, p_email text) returns jsonb language sql stable as $$
  select x.payload from (
    select f.payload, f.recebido_em from eb.forms f
     where f.tipo = 'anamnese' and p_contact is not null and f.contact_id = p_contact
    union all
    select f.payload, f.recebido_em from eb.forms f
     where f.tipo = 'anamnese' and p_email is not null and lower(f.email) = lower(p_email)
    union all
    select f.payload, f.recebido_em from eb.orders o join eb.forms f on f.tipo = 'anamnese' and f.payload->>'pedido' = o.order_id
     where (p_contact is not null and o.contact_id = p_contact) or (p_email is not null and o.email = lower(p_email))) x
  order by x.recebido_em desc limit 1
$$;

create or replace function eb.acomp_rotulo(p_campo text, p_codigo text) returns text language sql stable as $$
  select coalesce((select texto from eb.acomp_rotulos where campo = p_campo and codigo = p_codigo),
                  (select texto from eb.acomp_rotulos where campo = p_campo and codigo = case p_campo when 'horario' then 'livre' else 'empinado' end))
$$;

-- hora do lembrete diário (São Paulo) pela resposta `horario` da ficha. Único lugar: eb.acomp_rotulos.
create or replace function eb.acomp_hora(p_horario text) returns time language sql stable as $$
  select coalesce((select hora from eb.acomp_rotulos where campo = 'horario' and codigo = p_horario),
                  (select hora from eb.acomp_rotulos where campo = 'horario' and codigo = 'livre'), time '09:00')
$$;

-- (006, 27/12) horário que ela escolheu: na ficha ou na tela "Que horas eu te chamo?" depois da compra da Bia (forms 'bia_horario'), o mais novo
create index if not exists forms_bia_horario on eb.forms (contact_id, recebido_em) where tipo = 'bia_horario';
create or replace function eb.acomp_horario_escolhido(p_contact bigint, p_email text) returns text language sql stable as $$
  select x.h from (
    select f.payload->>'horario' h, f.recebido_em em from eb.forms f
     where f.tipo = 'bia_horario' and f.payload->>'horario' in ('acordar', 'almoco', 'noite', 'livre')
       and (f.contact_id = p_contact or (p_email is not null and lower(f.email) = lower(p_email)))
    union all
    select nullif(f.payload->>'horario', ''), f.recebido_em from eb.forms f
     where f.tipo = 'anamnese' and nullif(f.payload->>'horario', '') is not null
       and (f.contact_id = p_contact or (p_email is not null and lower(f.email) = lower(p_email)))) x
  order by x.em desc limit 1
$$;

-- horário EM VIGOR da aluna: o escolhido mais recente (preencheu depois → passa a valer sozinho), senão o gravado, senão 'sem_ficha' (8h)
create or replace function eb.acomp_horario(p_contact bigint, p_email text, p_horario text) returns text language sql stable as $$
  select coalesce(eb.acomp_horario_escolhido(p_contact, p_email), nullif(eb.acomp_ficha(p_contact, p_email)->>'horario', ''), nullif(p_horario, ''), 'sem_ficha')
$$;

-- (23/12) horário em vigor num momento: a troca pelo chat (horario_chat) vale a partir do dia seguinte ao da troca; até lá, o anterior
create or replace function eb.acomp_horario_vigente(p_contact bigint, p_email text, p_horario text, p_chat text, p_chat_em timestamptz, p_ant text,
                                                    p_quando timestamptz default now()) returns text language sql stable as $$
  select case when p_chat is null or p_chat_em is null then eb.acomp_horario(p_contact, p_email, p_horario)
              when eb.local(p_quando)::date > eb.local(p_chat_em)::date then p_chat
              else coalesce(p_ant, eb.acomp_horario(p_contact, p_email, p_horario)) end
$$;

-- dia do acompanhamento: 0 no dia da 1ª mensagem, 1 no dia seguinte… (calendário de São Paulo)
create or replace function eb.acomp_dia(p_inicio timestamptz, p_agora timestamptz default now()) returns int language sql stable as $$
  select case when p_inicio is null then 0 else greatest(0, eb.local(p_agora)::date - eb.local(p_inicio)::date) end
$$;

-- dia para as RESPOSTAS: o dia 8 até as 12h ainda é o dia 7 (quem treina à noite responde o lembrete das 21h na manhã seguinte).
-- Só no fim (dia 8): nos outros dias a resposta da manhã seguinte já é o dia novo (como sempre foi).
create or replace function eb.acomp_dia_resp(p_inicio timestamptz, p_agora timestamptz default now()) returns int language sql stable as $$
  select case when x.d = 8 and eb.local(p_agora)::time < time '12:00' then 7 else x.d end from (select eb.acomp_dia(p_inicio, p_agora) d) x
$$;

-- preenche {nome} {objetivo} {horario} {n} nas mensagens de uma linha do roteiro. {horario} = horário em vigor em p_agora (23/12)
drop function if exists eb.acomp_textos(text, eb.acompanhamento, int);
create or replace function eb.acomp_textos(p_chave text, a eb.acompanhamento, p_dia int, p_agora timestamptz default now()) returns text[] language plpgsql stable as $$
declare c eb.contacts; v_f jsonb; v_out text[] := '{}'; x text; r eb.acomp_roteiro; v_h text; v_n int;
begin
  select * into r from eb.acomp_roteiro where chave = p_chave and ativo;
  if r.chave is null then return '{}'; end if;
  select * into c from eb.contacts where contact_id = a.contact_id;
  v_f := coalesce(eb.acomp_ficha(a.contact_id, c.email), '{}'::jsonb);
  v_h := eb.acomp_horario_vigente(a.contact_id, c.email, a.horario, a.horario_chat, a.horario_chat_em, a.horario_ant, p_agora);
  v_n := coalesce(p_dia, a.dia, 0);
  foreach x in array r.mensagens loop
    -- (22/12) o check-in aprovado diz "Bom dia ☀️", mas sai às 12h (almoço) e às 21h (noite): ajusta a saudação pelo horário dela
    if v_h = 'noite' then x := replace(replace(x, 'Bom dia, ', 'Boa noite, '), '! ☀️', '! 🌙');
    elsif v_h = 'almoco' then x := replace(replace(x, 'Bom dia, ', 'Oi, '), '! ☀️', '! 💚');
    end if;
    -- "Você já fez {n} dias": singular no dia 1; antes do dia 1 não conta dias
    if v_n <= 0 then x := replace(x, 'Você já fez {n} dias, mais do que a maioria.', 'Você já começou, e isso é mais do que a maioria faz.');
    elsif v_n = 1 then x := replace(x, '{n} dias', '1 dia');
    end if;
    x := replace(x, '{nome}', eb.primeiro_nome(coalesce(c.nome, v_f->>'nome')));
    x := replace(x, '{objetivo}', eb.acomp_rotulo('objetivo', v_f->>'objetivo'));
    x := replace(x, '{horario}', eb.acomp_rotulo('horario', v_h));
    x := replace(x, '{n}', coalesce(p_dia, a.dia, 0)::text);
    x := replace(x, '{app_url}', coalesce(eb.cfg('site_url'), '') || '/app/');
    v_out := v_out || x;
  end loop;
  return v_out;
end $$;

-- ---------- Criação pelo pedido (gatilho em eb.orders) ----------
-- pago (oferta do acompanhamento, depois do lançamento) → cria 'aguardando' (ou reativa um 'pausado'). Idempotente.
-- 1 acompanhamento por TELEFONE: o mesmo número em 2 contatos (ex.: e-mails diferentes no upsell e no downsell) usa a linha mais antiga
-- desse número e sobe a oferta para o upsell se uma das compras for o upsell.
create or replace function eb.acomp_criar(p_order text) returns bigint language plpgsql as $$
declare o eb.orders; v_h text; v_id bigint; v_tel text; e eb.acompanhamento; v_up text := eb.cfg('acomp_oferta_up');
begin
  select * into o from eb.orders where order_id = p_order;
  if o.order_id is null or o.status <> 'paid' or o.contact_id is null
     or not eb.acomp_pedido(o.oferta_id, coalesce(o.pago_em, o.criado_em)) then return null; end if;
  v_h := nullif(eb.acomp_horario(o.contact_id, o.email, null), 'sem_ficha');
  v_tel := eb.fone_wa(coalesce(o.telefone, (select telefone from eb.contacts where contact_id = o.contact_id)));
  if v_tel is not null then
    select * into e from eb.acompanhamento x where x.telefone = v_tel and x.contact_id <> o.contact_id order by x.id limit 1 for update;
    if e.id is not null and not exists (select 1 from eb.acompanhamento x where x.contact_id = o.contact_id) then
      update eb.acompanhamento set
        pedido = case when e.status = 'pausado' or e.pedido is null or (o.oferta_id = v_up and e.oferta is distinct from v_up) then o.order_id else e.pedido end,
        oferta = case when o.oferta_id = v_up or e.oferta = v_up then v_up else coalesce(e.oferta, o.oferta_id) end,
        horario = coalesce(e.horario, v_h),
        status = case when e.status = 'pausado' then (case when e.inicio is null then 'aguardando' else 'ativo' end) else e.status end,
        atualizado_em = now()
      where id = e.id;
      return e.id;
    end if;
  end if;
  insert into eb.acompanhamento as a (contact_id, telefone, pedido, oferta, horario, status)
  values (o.contact_id, v_tel, o.order_id, o.oferta_id, v_h, 'aguardando')
  on conflict (contact_id) do update set
    telefone = coalesce(a.telefone, excluded.telefone),
    pedido = case when a.status = 'pausado' or a.pedido is null or (excluded.oferta = v_up and a.oferta is distinct from v_up) then excluded.pedido else a.pedido end,
    oferta = case when excluded.oferta = v_up or a.oferta = v_up then v_up when a.status = 'pausado' or a.oferta is null then excluded.oferta else a.oferta end,
    horario = coalesce(a.horario, excluded.horario),
    -- comprou de novo depois de um reembolso: volta de onde parou
    status = case when a.status = 'pausado' then (case when a.inicio is null then 'aguardando' else 'ativo' end) else a.status end,
    atualizado_em = now()
  returning id into v_id;
  return v_id;
end $$;

-- reembolso/chargeback do pedido → pausado (se não sobrou outro pedido pago do acompanhamento).
-- (23/12) Sobrou outro pedido pago (ex.: reembolsou o upsell e ficou com o downsell): a oferta e o pedido passam a ser os do que sobrou
-- (upsell primeiro) → o robô a trata como downsell (sem Lanche da Cama / Manhã do Dia Importante).
create or replace function eb.acomp_pausar(p_order text) returns void language plpgsql as $$
declare o eb.orders; v_tel text; v_cids bigint[]; r record; v_up text := eb.cfg('acomp_oferta_up');
begin
  select * into o from eb.orders where order_id = p_order;
  if o.contact_id is null then return; end if;
  v_tel := eb.fone_wa(coalesce(o.telefone, (select telefone from eb.contacts where contact_id = o.contact_id)));
  -- todos os contatos do mesmo número (a linha do acompanhamento é por telefone)
  v_cids := array(select o.contact_id union select c.contact_id from eb.contacts c where v_tel is not null and eb.fone_wa(c.telefone) = v_tel);
  select x.order_id, x.oferta_id into r from eb.orders x
   where x.contact_id = any (v_cids) and x.order_id <> o.order_id and x.status = 'paid'
     and eb.acomp_pedido(x.oferta_id, coalesce(x.pago_em, x.criado_em))
   order by (x.oferta_id = v_up) desc, coalesce(x.pago_em, x.criado_em) desc limit 1;
  if r.order_id is not null then
    update eb.acompanhamento set oferta = r.oferta_id, pedido = r.order_id, atualizado_em = now()
     where (contact_id = any (v_cids) or (v_tel is not null and telefone = v_tel))
       and (oferta is distinct from r.oferta_id or pedido is distinct from r.order_id);
    return;
  end if;
  update eb.acompanhamento set status = 'pausado', atualizado_em = now()
   where (contact_id = any (v_cids) or (v_tel is not null and telefone = v_tel)) and status <> 'pausado';
end $$;

-- o gatilho nunca derruba a gravação do pedido (webhook da Cakto): erro vira alerta
create or replace function eb.acomp_pedido_trg() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status and new.oferta_id is not distinct from old.oferta_id then return null; end if;
  if not eb.acomp_pedido(new.oferta_id, coalesce(new.pago_em, new.criado_em)) then return null; end if;
  if new.status = 'paid' then perform eb.acomp_criar(new.order_id);
  elsif new.status in ('refunded', 'chargedback') then perform eb.acomp_pausar(new.order_id);
  end if;
  return null;
exception when others then
  perform eb.alerta('acompanhamento', 'gatilho_falhou', 'pedido ' || coalesce(new.order_id, '?') || ': ' || sqlerrm, 'critico');
  return null;
end $$;
drop trigger if exists orders_acomp on eb.orders;
create trigger orders_acomp after insert or update of status, oferta_id on eb.orders
  for each row execute function eb.acomp_pedido_trg();
-- (sem carga retroativa: o direito só vale de acomp_desde em diante. Compra feita entre o lançamento e esta migração, se houver:
--  select eb.acomp_criar(order_id) from eb.orders where status = 'paid' and eb.acomp_pedido(oferta_id, coalesce(pago_em, criado_em));)

-- ---------- Perfil por telefone (triagem do Chatwoot) ----------
-- Junta todos os contatos do número (12 ou 13 dígitos). produtos = slugs dos pedidos pagos (reembolso/chargeback já não estão 'paid');
-- o upsell 'acomp' aparece também como 'acompanhamento' (eb.slugs_pedido). acompanhamento = null se não tem.
create or replace function eb.wa_perfil(p_telefone text) returns jsonb language plpgsql stable as $$
declare v_tel text := eb.fone_wa(p_telefone); v_ids bigint[]; v_emails text[]; v_prod text[]; v_ult timestamptz; a eb.acompanhamento; v_hum boolean;
begin
  if v_tel is null then
    return jsonb_build_object('telefone', null, 'comprador', false, 'contact_ids', '[]'::jsonb, 'produtos', '[]'::jsonb,
                              'ultimo_pedido_em', null, 'acompanhamento', null);
  end if;
  select coalesce(array_agg(contact_id order by contact_id), '{}'), coalesce(array_agg(email) filter (where email is not null), '{}')
    into v_ids, v_emails from eb.contacts where eb.fone_wa(telefone) = v_tel;
  select coalesce(array_agg(distinct s order by s), '{}'), max(coalesce(o.pago_em, o.criado_em)) into v_prod, v_ult
    from eb.orders o cross join lateral unnest(eb.slugs_pedido(o.produto, o.oferta_id, coalesce(o.pago_em, o.criado_em))) s
   where o.status = 'paid' and o.produto is not null and o.produto <> 'desconhecido'
     and (o.contact_id = any (v_ids) or o.email = any (v_emails));
  select * into a from eb.acompanhamento x where x.contact_id = any (v_ids) or x.telefone = v_tel
   order by (x.status in ('aguardando', 'ativo', 'humano')) desc, x.id desc limit 1;
  -- (23/12) para a aluna, atendente à mão vale 12 h (eb.acomp_humano_ativo, a mesma regra do robô e dos lembretes), não os 7 dias do eb.wa_humano
  v_hum := eb.acomp_humano_ativo(v_tel, now());
  return jsonb_build_object('telefone', v_tel, 'comprador', cardinality(v_prod) > 0, 'contact_ids', to_jsonb(v_ids), 'produtos', to_jsonb(v_prod),
    'ultimo_pedido_em', v_ult,
    'acompanhamento', case when a.id is not null then jsonb_build_object('id', a.id, 'status', a.status,
        'dia', case when a.status = 'ativo' then least(7, eb.acomp_dia(a.inicio)) else a.dia end, 'inicio', a.inicio, 'lembretes', a.lembretes,
        'humano_manual', v_hum, 'robo', eb.acomp_robo(v_tel)) end);
end $$;

-- ---------- Robô ----------
-- acompanhamento de um número (contato do número ou telefone gravado), o mais relevante
create or replace function eb.acomp_do_fone(p_tel text) returns eb.acompanhamento language sql stable as $$
  select a.* from eb.acompanhamento a
  where a.telefone = p_tel or a.contact_id in (select c.contact_id from eb.contacts c where eb.fone_wa(c.telefone) = p_tel)
  order by (a.status in ('aguardando', 'ativo', 'humano')) desc, a.id desc limit 1
$$;

-- atendente falando com ela À MÃO (eb.wa_humano, gravado por 7 dias a cada mensagem de atendente): para a aluna do acompanhamento
-- só vale 12 h depois da última mensagem do atendente (uma resposta à mão não cala o robô e os lembretes por 7 dias).
create or replace function eb.acomp_humano_ativo(p_tel text, p_agora timestamptz default now()) returns boolean language sql stable as $$
  select exists (select 1 from eb.wa_humano h where h.telefone = eb.fone_wa(p_tel) and h.ate > p_agora
                   and h.ate - interval '7 days' > p_agora - interval '12 hours')
$$;

-- o robô do acompanhamento responde este número? aguardando/ativo, ou concluído há menos de 30 dias do FIM (responde o depoimento,
-- o "acabou" 1x, as dúvidas fixas e passa dor/saúde/dúvida para a equipe), sem atendente à mão nas últimas 12 h. eb.wa_entrada usa.
-- Fim = o fechamento do dia 7 (dia7_fechamento), senão início + 7 dias.
create or replace function eb.acomp_robo(p_telefone text) returns boolean language sql stable as $$
  select coalesce(a.status in ('aguardando', 'ativo')
                  or (a.status = 'concluido'
                      and coalesce((select min(l.criado_em) from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'out' and l.ramo = 'dia7_fechamento'),
                                   coalesce(a.inicio, a.criado_em) + interval '7 days') > now() - interval '30 days'), false)
     and not eb.acomp_humano_ativo(p_telefone, now())
  from (select * from eb.acomp_do_fone(eb.fone_wa(p_telefone))) a
$$;

-- status de volta da equipe (Chatwoot resolvido ou 24 h sem atendente): aguardando | concluido (passou do dia 7 ou já teve o fechamento do 7) | ativo
create or replace function eb.acomp_status_volta(a eb.acompanhamento, p_agora timestamptz default now()) returns text language sql stable as $$
  select case when a.inicio is null then 'aguardando'
              when eb.acomp_dia_resp(a.inicio, p_agora) >= 8
                or exists (select 1 from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'out' and l.ramo = 'dia7_fechamento') then 'concluido'
              else 'ativo' end
$$;

-- (23/12) passagem para a equipe que NÃO volta sozinha ao robô em 24 h (eb.acomp_tick): dor, saúde e dinheiro (reembolso, cobrança,
-- pagamento, "não lembro de ter comprado"; 'duvida' é o ramo do classificador para dinheiro/reclamação/pedir pessoa). A Bia disse "não faz
-- o movimento que doeu" / "melhor pausar o ritual": o lembrete "Já fez o seu ritual?" não pode voltar sozinho. Só eb.acomp_devolver (equipe).
create or replace function eb.acomp_motivo_fixo(p_motivo text) returns boolean language sql immutable as $$
  select coalesce(p_motivo in ('dor', 'saude', 'duvida', 'reembolso', 'cobranca', 'pagamento', 'golpe_nao_comprou'), false)
$$;

-- ramo do classificador → ramo interno. null/vazio = null (foto/vídeo sem legenda); desconhecido = nao_entendeu.
--   dor → humano (texto "não faz o movimento que doeu") · saude → saude · humano/pessoa/reclamacao/reembolso/cobranca → equipe
--   duvida (nome antigo, que o node de palavras-chave ainda manda para reembolso/acesso/"falar com pessoa") → equipe
--   pergunta = dúvida genérica (classificador novo)
--   festa (dia de festa/evento) · viagem (fora de casa/hotel) · todo_dia ("vai me ajudar todo dia?"): respostas fixas, qualquer dia (até o 0)
--   (23/12) tecnica ("tô fazendo certo?") · festa_comida (festa + comer/doce/bebida) · acolher (desabafo + agradecimento): respostas fixas
create or replace function eb.acomp_ramo(p text) returns text language sql immutable as $$
  select case when x is null then null
    when x in ('fez', 'fiz') then 'fiz'
    when x in ('nao_fez', 'nao_vai_conseguir') then 'nao_vai_conseguir'
    when x = 'dor' then 'humano'
    when x in ('humano', 'pessoa', 'reclamacao', 'reembolso', 'cobranca', 'pagamento', 'equipe', 'duvida') then 'equipe'
    when x = 'pergunta' then 'pergunta'
    when x in ('desanimo', 'desanimada') then 'desanimada'
    when x in ('lombar', 'joelho', 'lombar_joelho') then 'lombar_joelho'
    when x in ('robo', 'identidade') then 'identidade'
    when x in ('oi', 'saudacao') then 'saudacao'
    when x in ('sair', 'parar') then 'parar'
    when x in ('voltar', 'voltar_lembretes') then 'voltar_lembretes'
    when x in ('regiao', 'outra') then 'outra_regiao'
    when x = 'cambra' then 'caimbra'
    when x in ('bumbum', 'coxa', 'caimbra', 'outra_regiao', 'gostando', 'saude', 'ajuda', 'ok', 'comecar', 'vai_fazer', 'nao_sentiu', 'dolorido', 'menstruada', 'horario',
               'recomecar', 'resultado', 'atividade', 'dieta', 'lanche', 'foto_duvida', 'acesso', 'golpe', 'golpe_nao_comprou', 'audio',
               'festa', 'viagem', 'todo_dia', 'tecnica', 'festa_comida', 'acolher') then x
    else 'nao_entendeu' end
  from (select nullif(lower(btrim(coalesce(p, ''))), '') x) y
$$;

-- chave do roteiro para um ramo "de conversa" (dias 0 a 7, legenda de foto e dúvidas depois do fim).
-- '' = sem resposta (ex.: 2º "ok" do dia) · '!equipe' = passa para a equipe (humano_equipe) · '!humano' = equipe com o texto de dor (humano)
-- '!desanimada' = equipe com o desanimada_equipe ("Eu li tudo, viu?", sem etiqueta de dor)
create or replace function eb.acomp_resposta(p_ramo text, p_acomp bigint, p_up boolean, p_dia int, p_foto_hoje boolean, p_log bigint, p_agora timestamptz)
returns text language sql stable as $$
  select case p_ramo
    when 'fiz' then case when p_foto_hoje then 'fiz_feito' else 'fiz' end
    -- saudação: o mesmo "oi" no máximo 1x a cada 3 h; dentro da janela vira o "ok" (💚 1x por dia), depois silêncio
    when 'saudacao' then case when x.saud_3h then case when x.ok_hoje then '' else 'ok' end
                              when p_foto_hoje then 'saudacao_feito' else 'saudacao' end
    when 'ok' then case when x.ok_hoje then '' else 'ok' end
    when 'comecar' then case when p_dia = 0 then case when x.ok_hoje then '' else 'ok' end else 'comecar' end
    -- (23/12) gostando: dias 4–6 "que orgulho"; o gostando_d7 só depois do lembrete a7; antes, o de sempre
    when 'gostando' then case when p_dia = 7 and x.a7_out then 'gostando_d7' when p_dia between 4 and 6 then 'gostando_d4' else 'gostando' end
    -- (23/12) desânimo: o 2º em 24 h passa para a equipe ("Eu li tudo, viu?"); o do dia 7 continua o desanimada_d7
    when 'desanimada' then case when x.desan_24h then '!desanimada' when p_dia = 7 then 'desanimada_d7' else 'desanimada' end
    when 'coxa' then case when x.coxa_antes then 'coxa_2' else 'coxa' end   -- (23/12) a 2ª vez no acompanhamento: "Ainda na coxa?"
    when 'dieta' then case when p_up then 'dieta' else 'dieta_down' end
    when 'festa' then case when p_up then 'festa' else 'festa_down' end   -- downsell não tem a Manhã do Dia Importante
    when 'lanche' then case when p_up then 'lanche' else 'lanche_down' end   -- (23/12) downsell: lanche_down (texto aprovado)
    when 'pergunta' then case when x.perg_hoje then '!equipe' else 'pergunta' end
    -- (23/12) a 2ª pergunta de horário no dia não repete o texto: segue como pergunta
    when 'horario' then case when not x.horario_hoje then (case when p_dia = 0 then 'horario_d0' else 'horario' end)
                             when x.perg_hoje then '!equipe' else 'pergunta' end
    when 'acesso' then case when x.acesso_24h then '!equipe' else 'acesso' end
    when 'caimbra' then case when x.caimbra_3d then '!humano' else 'caimbra' end   -- "se ela voltar sempre": a 2ª em 3 dias vai para a equipe
    when 'audio' then case when x.audio_24h then '!equipe' else 'audio' end
    else p_ramo end
  from (select
    exists (select 1 from eb.acomp_log l where l.acompanhamento_id = p_acomp and l.direcao = 'out' and l.ramo = 'ok'
              and eb.local(l.criado_em)::date = eb.local(p_agora)::date and l.criado_em <= p_agora) ok_hoje,
    exists (select 1 from eb.acomp_log l where l.acompanhamento_id = p_acomp and l.direcao = 'out'
              and l.ramo in ('saudacao', 'saudacao_feito', 'saudacao_d0', 'd0', 'd0_sem_ficha')
              and l.criado_em > p_agora - interval '3 hours' and l.criado_em <= p_agora
              -- boas-vindas que responderam uma dúvida (d0+acesso…) não pediram a foto: não contam na janela
              and not (l.ramo in ('d0', 'd0_sem_ficha') and exists (select 1 from eb.wa_envios w where w.id = l.envio_id and w.passo like 'r\_d0%+%'))) saud_3h,
    exists (select 1 from eb.acomp_log l where l.acompanhamento_id = p_acomp and l.direcao = 'in' and l.id <> p_log and l.ramo = 'pergunta'
              and eb.local(l.criado_em)::date = eb.local(p_agora)::date and l.criado_em <= p_agora) perg_hoje,
    exists (select 1 from eb.acomp_log l where l.acompanhamento_id = p_acomp and l.id <> p_log and l.ramo = 'caimbra'
              and l.criado_em > p_agora - interval '3 days' and l.criado_em <= p_agora) caimbra_3d,
    exists (select 1 from eb.acomp_log l where l.acompanhamento_id = p_acomp and l.direcao = 'in' and l.id <> p_log and l.ramo = 'acesso'
              and l.criado_em > p_agora - interval '24 hours' and l.criado_em <= p_agora) acesso_24h,
    exists (select 1 from eb.acomp_log l where l.acompanhamento_id = p_acomp and l.direcao = 'in' and l.id <> p_log and l.ramo = 'audio'
              and l.criado_em > p_agora - interval '24 hours' and l.criado_em <= p_agora) audio_24h,
    -- (23/12)
    exists (select 1 from eb.acomp_log l where l.acompanhamento_id = p_acomp and l.direcao = 'in' and l.id <> p_log and l.ramo = 'desanimada'
              and l.criado_em > p_agora - interval '24 hours' and l.criado_em <= p_agora) desan_24h,
    exists (select 1 from eb.acomp_log l join eb.wa_envios w on w.id = l.envio_id
             where l.acompanhamento_id = p_acomp and l.direcao = 'out' and l.quem = 'robo' and w.passo ~ '^r_(.*\+)?coxa$' and l.criado_em <= p_agora) coxa_antes,
    exists (select 1 from eb.acomp_log l join eb.wa_envios w on w.id = l.envio_id
             where l.acompanhamento_id = p_acomp and l.direcao = 'out' and l.quem = 'robo' and w.passo ~ '^r_(.*\+)?horario(_d0)?$'
               and eb.local(l.criado_em)::date = eb.local(p_agora)::date and l.criado_em <= p_agora) horario_hoje,
    exists (select 1 from eb.acomp_log l where l.acompanhamento_id = p_acomp and l.direcao = 'out' and l.ramo = 'a7_lembrete' and l.criado_em <= p_agora) a7_out) x
$$;

-- (23/12) "oi??": texto com "?" que ficaria sem resposta pela regra do ok/saudação (1x por dia) recebe o oi_pergunta, no máximo 1x a cada 3 h
create or replace function eb.acomp_oi_pergunta(p_acomp bigint, p_tipo text, p_texto text, p_agora timestamptz) returns boolean language sql stable as $$
  select p_tipo = 'texto' and coalesce(p_texto, '') like '%?%'
     and not exists (select 1 from eb.acomp_log l where l.acompanhamento_id = p_acomp and l.direcao = 'out' and l.ramo = 'oi_pergunta'
                       and l.criado_em > p_agora - interval '3 hours' and l.criado_em <= p_agora)
$$;

-- (23/12) o fechamento do dia 7 pode sair? Depois do lembrete a7; ou, se o a7 não vai sair (ela tocou "Parar lembretes", passo a7
-- desligado, a7 pulado, ou passou da tolerância sem a7), depois do horário dela no dia 7 (eb.acomp_hora).
create or replace function eb.acomp_pode_fechar(a eb.acompanhamento, p_email text, p_agora timestamptz) returns boolean language plpgsql stable as $$
declare v_due timestamptz; v_tol interval;
begin
  if a.id is null or a.inicio is null then return false; end if;
  if exists (select 1 from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'out' and l.ramo = 'a7_lembrete' and l.criado_em <= p_agora) then
    return true;
  end if;
  v_due := ((eb.local(a.inicio)::date + 7)
            + eb.acomp_hora(eb.acomp_horario_vigente(a.contact_id, p_email, a.horario, a.horario_chat, a.horario_chat_em, a.horario_ant,
                                                     ((eb.local(a.inicio)::date + 7) + time '12:00') at time zone 'America/Sao_Paulo'))) at time zone 'America/Sao_Paulo';
  if p_agora < v_due then return false; end if;
  begin v_tol := coalesce(nullif(eb.cfg('acomp_tolerancia'), ''), '3 hours')::interval; exception when others then v_tol := interval '3 hours'; end;
  return not a.lembretes
      or not exists (select 1 from eb.wa_passos p where p.regua = 'acompanhamento' and p.passo = 'a7_lembrete' and p.ativo and p.whatsapp)
      or exists (select 1 from eb.wa_envios w where w.contact_id = a.contact_id and w.regua = 'acompanhamento' and w.ref = a.id::text
                   and w.passo = 'a7_lembrete' and w.status = 'pulado')
      or (p_agora > v_due + v_tol and not exists (select 1 from eb.wa_envios w where w.contact_id = a.contact_id and w.regua = 'acompanhamento'
                                                   and w.ref = a.id::text and w.passo = 'a7_lembrete'));
end $$;

-- Decide a resposta do robô (o n8n chama DEPOIS do classificador, para mensagem que o eb.wa_entrada devolveu com `acomp`).
--   p_tipo  text | audio (sempre ramo 'audio') · image (foto) · video · document · button | interactive (botão)
--           reaction | sticker | qualquer outro tipo → não responde, não conta falha, não muda nada (só fica no log)
--   p_texto texto da mensagem; no botão, o payload ("acomp_fiz:123") ou o texto do botão ("Fiz" | "Preciso de ajuda" | "Parar lembretes")
--   p_ramo  ramo do classificador (texto, ou a LEGENDA da foto/vídeo/arquivo; null = sem legenda). Ver eb.acomp_ramo.
--           Nenhum ramo conhecido conta como "não entendi"; desconhecido/vazio (texto) = nao_entendeu.
--   p_wamid wamid da mensagem dela (o mesmo webhook 2x não responde 2x) · p_agora relógio (testes)
-- Devolve { ok, responder, mensagens: [texto] (1 a 3), ramo, legenda, chave, handoff, novo_status, dia, contact_id, nome, telefone, envio_id,
--           enviar, espelho, acompanhamento_id, motivo, posthog }. Quando responder: o n8n manda cada texto como mensagem de sessão pela Graph e
--           chama eb.wa_resultado({envio_id, ok, wamid, wamids}) — sem isso o status da Meta acharia que foi um humano (eb.wa_humano).
-- Regras (passar para a equipe só em último caso — regra do dono):
--   · responde aguardando/ativo e concluído (eb.acomp_robo), sem atendente à mão nas últimas 12 h; humano/pausado → quieto
--   · aguardando + 1ª mensagem → ativo, dia 0 (sem ficha: d0_sem_ficha); "é golpe?" na 1ª mensagem responde sem começar o dia 0
--   · equipe (status humano): dor, saúde, reclamação/reembolso/pessoa, "não lembro de ter comprado", 2ª dúvida no mesmo dia,
--     2º "acesso"/áudio em 24 h, "não entendi" logo depois do "Preciso de ajuda", 2º "não entendi" seguido no mesmo dia (um "não entendi"
--     até 2 min depois do anterior é mensagem picada: sem resposta e sem contar); depois do fim: dúvida também. Dor, saúde e dinheiro
--     ficam com a equipe até ela devolver (eb.acomp_motivo_fixo); os outros voltam sozinhos em 24 h sem atendente (eb.acomp_tick)
--   · dia 0 sem a foto: oi/ok/fiz/amei/"e agora?"/"não entendi" → pede a foto (1x a cada 3 h; dentro da janela 💚 1x por dia; nunca é
--     falha); com a foto, como nos outros dias · "oi" repetido em 3 h → 💚 (1x por dia), depois silêncio; "oi??" (com ?) que ficaria
--     sem resposta → oi_pergunta ("Tô aqui… o que você precisa?"), no máximo 1x a cada 3 h
--   · foto: dia 0 → foto_d0 (downsell sem Lanche); dia 1 antes do horário do lembrete a1, sem foto do dia 0 e sem o a1 → foto_d0_hoje
--     ("Hoje é o seu dia 1: daqui a pouco eu te chamo"); depois do horário do a1 é a foto do dia 1;
--     2ª do dia → "Recebi essa também"; rajada de 3 min → só a 1ª; legenda com ramo → "Recebi!" + resposta do ramo
--   · vídeo = o "fiz" do dia (responde pedindo por escrito; com legenda de região, só a resposta da região) · arquivo → pede por escrito
--   · dia 7 = fim (o dia 8 até as 12h conta como 7): a 1ª resposta (foto, fiz, relato) DEPOIS do lembrete a7 recebe o dia7_fechamento
--     (a7 que não vai sair — "Parar lembretes", passo a7 desligado, a7 pulado — : a 1ª resposta do dia 7 depois do horário dela)
--     → concluido ("não vi diferença" recebe o desanimada_d7 no lugar e conclui igual; coxa/lombar_joelho/caimbra/dolorido/nao_sentiu/bumbum
--     recebem a resposta do ramo + dia7_semana, no máximo 3 mensagens, e concluem igual). Depois do fim (23/12): relato (texto com mais
--     de 4 palavras, ou gostando/desanimada) = depoimento 1x; o resto sem resposta fixa (oi, foto, "Fiz", "voltar lembretes", "e agora?")
--     recebe o pos_d7 ("foi de 7 dias, o ritual segue no app") 1x POR DIA; dúvida → equipe
--   · festa (upsell / festa_down no downsell), festa_comida, viagem, todo_dia, tecnica, acolher: respostas fixas em qualquer dia (até o 0);
--     nunca contam como falha · coxa 2ª vez → coxa_2 · gostando dias 4–6 → gostando_d4 (gostando_d7 só depois do a7) · desânimo 2º em
--     24 h → equipe com o desanimada_equipe · nao_vai_conseguir / recomecar no upsell + Plano Anti-Desistência
--   · horario: "Hoje eu te chamo {horario}… me responde: manhã, almoço ou noite" (dia 0: horario_d0, "Amanhã eu te chamo"); a resposta logo
--     depois (manhã/almoço/noite/acordar) grava o horário novo (horario_chat, vale a partir de amanhã, eb.acomp_horario_vigente) e confirma
--     com o horario_ok;
--     a 2ª pergunta de horário no dia segue como pergunta
--   · "Parar lembretes" (botão acomp_parar, o texto "parar lembretes", parar/sair digitado sozinho ou o ramo 'parar') → lembretes = false
--     e parar_lembretes; "voltar" → lembretes = true (o optout de marketing continua). O BOTÃO "Não quero receber" de outra régua é só
--     optout de marketing (eb.wa_entrada) e não chega aqui.
create or replace function eb.acomp_decidir(p_telefone text, p_tipo text, p_texto text, p_ramo text default null, p_wamid text default null,
                                            p_agora timestamptz default now())
returns jsonb language plpgsql as $$
declare
  v_tel text := eb.fone_wa(p_telefone); a eb.acompanhamento; c eb.contacts; v_tipo text; v_ramo text; v_cap text; v_eff text; v_chave text;
  v_msgs text[] := '{}'; v_handoff boolean := false; v_status_antes text; v_dia int; v_log bigint; v_envio bigint; v_modo text := eb.cfg('wa_modo');
  v_enviar boolean; v_btn text; v_nome text; ev jsonb; v_ph jsonb := '[]'::jsonb; v_vid text; v_wamid text := eb.txt(to_jsonb(p_wamid), 200); x text;
  v_entendeu boolean := true; v_tipo_in text := lower(btrim(coalesce(p_tipo, 'texto'))); v_novo text; v_midia text; v_norm text; v_up boolean;
  v_foto_hoje boolean; v_foto_d0 boolean; v_foto_algo boolean; v_ant record; v_motivo text; v_r text; v_fech timestamptz; v_hum_motivo text;
  -- dúvidas com resposta fixa (não são relato: não viram depoimento)
  v_fixas text[] := array['horario', 'recomecar', 'resultado', 'atividade', 'dieta', 'lanche', 'foto_duvida', 'acesso', 'menstruada', 'golpe', 'identidade',
                          'festa', 'viagem', 'todo_dia', 'tecnica', 'festa_comida', 'acolher'];
  v_novo_h text; v_palavras int;
begin
  if v_tel is null then return jsonb_build_object('ok', false, 'responder', false, 'motivo', 'sem_telefone', 'mensagens', '[]'::jsonb); end if;
  v_midia := case when v_tipo_in in ('image', 'imagem') then 'foto' when v_tipo_in = 'video' then 'video'
                  when v_tipo_in in ('document', 'documento') then 'documento' end;
  v_tipo := case when v_midia is not null then 'imagem'
                 when v_tipo_in in ('button', 'interactive', 'botao') then 'botao'
                 when v_tipo_in in ('text', 'texto', 'audio') then 'texto'
                 else 'ignorar' end;                                                                         -- reaction, sticker, location…
  select * into a from eb.acomp_do_fone(v_tel);
  if a.id is null then return jsonb_build_object('ok', true, 'responder', false, 'motivo', 'sem_acompanhamento', 'mensagens', '[]'::jsonb); end if;
  select * into a from eb.acompanhamento where id = a.id for update;   -- 2 mensagens seguidas dela não decidem em paralelo
  select * into c from eb.contacts where contact_id = a.contact_id;
  v_nome := eb.primeiro_nome(coalesce(c.nome, eb.acomp_ficha(a.contact_id, c.email)->>'nome'));
  v_vid := eb.visitante_de(a.contact_id);
  v_up := a.oferta is not distinct from eb.cfg('acomp_oferta_up');
  if v_wamid is not null and exists (select 1 from eb.acomp_log l where l.wamid = v_wamid and l.direcao = 'in') then
    return jsonb_build_object('ok', true, 'responder', false, 'motivo', 'repetido', 'mensagens', '[]'::jsonb, 'contact_id', a.contact_id);
  end if;
  -- reação, figurinha, localização…: fica só no log (sem resposta, sem falha, sem mudar status/dia/última resposta)
  if v_tipo = 'ignorar' then
    insert into eb.acomp_log (acompanhamento_id, telefone, direcao, tipo, ramo, quem, texto, wamid, criado_em)
    values (a.id, v_tel, 'in', 'texto', 'ignorado_' || left(v_tipo_in, 30), 'aluna', left(p_texto, 1000), v_wamid, p_agora) on conflict do nothing;
    return jsonb_build_object('ok', true, 'responder', false, 'motivo', 'ignorado', 'tipo', v_tipo_in, 'mensagens', '[]'::jsonb, 'ramo', null,
      'handoff', false, 'novo_status', a.status, 'dia', a.dia, 'contact_id', a.contact_id, 'nome', v_nome, 'telefone', v_tel, 'acompanhamento_id', a.id);
  end if;

  -- ramo: botão → pelo payload/texto; texto → classificador; foto/vídeo/arquivo → a mídia + o ramo da legenda (v_cap)
  v_norm := lower(btrim(regexp_replace(coalesce(p_texto, ''), '[^[:alnum:][:space:]]', '', 'g')));
  if v_tipo = 'botao' then
    v_btn := lower(btrim(split_part(coalesce(p_texto, ''), ':', 1)));
    v_ramo := case when v_btn in ('acomp_fiz', 'fiz', 'fiz ✅') then 'fiz'
                   when v_btn in ('acomp_ajuda', 'preciso de ajuda') then 'ajuda'
                   when v_btn in ('acomp_parar', 'parar lembretes') then 'parar'   -- (23/12) o "sair" de outra régua não chega aqui
                   else coalesce(eb.acomp_ramo(p_ramo), 'nao_entendeu') end;
  else
    v_ramo := eb.acomp_ramo(p_ramo);
    if v_tipo_in = 'audio' then v_ramo := 'audio';
    elsif v_midia is null and v_norm in ('parar lembretes', 'parar os lembretes', 'parar', 'pare', 'stop', 'sair', 'descadastrar', 'não quero receber', 'nao quero receber') then
      -- "Parar lembretes" digitado, ou (23/12, dono) o "parar"/"sair" digitado sozinho (a mesma lista do "sair" da eb.wa_entrada, que já gravou
      -- o optout de marketing): para os lembretes e responde o parar_lembretes. O BOTÃO "Não quero receber" do marketing não chega aqui.
      v_ramo := 'parar';
    end if;
    if v_midia = 'documento' and coalesce(v_ramo, 'nao_entendeu') <> 'nao_entendeu' then v_midia := null; v_tipo := 'texto'; end if;   -- arquivo com legenda: vale o texto
    if v_midia is not null then
      v_cap := nullif(v_ramo, 'nao_entendeu');
      v_ramo := v_midia;
    elsif v_ramo is null then
      v_ramo := 'nao_entendeu';
    end if;
  end if;
  v_eff := coalesce(v_cap, v_ramo);

  insert into eb.acomp_log (acompanhamento_id, telefone, direcao, tipo, ramo, quem, texto, wamid, criado_em)
  values (a.id, v_tel, 'in', v_tipo, v_ramo, 'aluna', left(p_texto, 1000), v_wamid, p_agora)
  on conflict do nothing returning id into v_log;
  if v_log is null then return jsonb_build_object('ok', true, 'responder', false, 'motivo', 'repetido', 'mensagens', '[]'::jsonb, 'contact_id', a.contact_id); end if;
  update eb.acompanhamento set ultima_resposta_em = p_agora, atualizado_em = now() where id = a.id;
  v_status_antes := a.status;

  -- "Parar lembretes" / "voltar" valem em qualquer situação
  if v_eff = 'parar' then
    update eb.acompanhamento set lembretes = false where id = a.id; a.lembretes := false;
  elsif v_eff = 'voltar_lembretes' then
    update eb.acompanhamento set lembretes = true where id = a.id; a.lembretes := true;
  end if;

  if a.status in ('humano', 'pausado') or eb.acomp_humano_ativo(v_tel, p_agora) then
    return jsonb_build_object('ok', true, 'responder', false, 'motivo', case when a.status in ('humano', 'pausado') then a.status else 'humano_manual' end,
      'mensagens', '[]'::jsonb, 'ramo', v_ramo, 'legenda', v_cap, 'handoff', false, 'novo_status', a.status, 'dia', a.dia, 'contact_id', a.contact_id,
      'nome', v_nome, 'telefone', v_tel, 'acompanhamento_id', a.id);
  end if;

  -- rajada de fotos (várias em 3 min, sem legenda): só a 1ª tem resposta
  if v_ramo = 'foto' and v_cap is null
     and exists (select 1 from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'in' and l.ramo in ('foto', 'foto_d0') and l.id <> v_log
                   and l.criado_em > p_agora - interval '3 minutes' and l.criado_em <= p_agora) then
    return jsonb_build_object('ok', true, 'responder', false, 'motivo', 'rajada', 'mensagens', '[]'::jsonb, 'ramo', v_ramo, 'handoff', false,
      'novo_status', a.status, 'dia', a.dia, 'contact_id', a.contact_id, 'nome', v_nome, 'telefone', v_tel, 'acompanhamento_id', a.id);
  end if;

  v_dia := case when a.status = 'ativo' then eb.acomp_dia_resp(a.inicio, p_agora) when a.status = 'concluido' then 7 else 0 end;
  if a.status = 'ativo' and v_dia >= 8 then   -- passou do dia 7 (e da manhã do dia 8): encerra e segue como concluída
    update eb.acompanhamento set status = 'concluido', dia = 7, atualizado_em = now() where id = a.id returning * into a;
    v_dia := 7;
  end if;
  -- foto de hoje (a do dia 0 — log ramo 'foto_d0' — só conta no dia 0: a que chegou de madrugada no dia 1 não é o ritual do dia 1)
  v_foto_hoje := exists (select 1 from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'in' and l.id <> v_log
                           and (l.ramo in ('foto', 'video') or (l.ramo = 'foto_d0' and v_dia = 0))
                           and eb.local(l.criado_em)::date = eb.local(p_agora)::date and l.criado_em <= p_agora);
  v_foto_d0 := exists (select 1 from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'in' and l.ramo in ('foto', 'foto_d0') and l.id <> v_log
                         and l.criado_em <= p_agora);
  -- para o "fiz" (botão ou texto): qualquer foto de hoje, até a do dia 0 que chegou de madrugada — ela já mandou foto hoje, não pede de novo
  -- (22/12, revisão) a foto do dia 0 que chegou de madrugada NÃO é a foto do ritual do dia 1: o "Fiz" do dia 1 ainda pede a foto de hoje
  v_foto_algo := v_foto_hoje;
  -- "sim" / "já" / "s" / "já fiz" solto (o classificador sem contexto manda ok/outro), dia 1+ ativa: sem foto de hoje e depois do lembrete
  -- de hoje (ou respondendo um "Já fez?" da Bia) → é o "fiz" (pede a foto); com a foto de hoje (ou sem pergunta) → 💚. Nunca é "não entendi".
  if a.status = 'ativo' and v_dia >= 1 and v_tipo = 'texto' and v_ramo in ('ok', 'nao_entendeu')
     and v_norm ~ '^(s+|s+i+m+|j[aá]+|aham|uhum|feito)( +(s+i+m+|j[aá]+|fiz|fez|feito))*$' then
    v_ramo := case when not v_foto_algo
                    and (exists (select 1 from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'out' and l.ramo like 'a%\_lembrete'
                                   and eb.local(l.criado_em)::date = eb.local(p_agora)::date and l.criado_em <= p_agora)
                         or (select l.ramo from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'out' and l.quem = 'robo' and l.criado_em <= p_agora
                               and coalesce(l.ramo, '') not in ('devolvido', 'devolvido_auto') order by l.criado_em desc, l.id desc limit 1)
                            similar to '(a[0-9]+\_lembrete|saudacao|comecar)')
                   then 'fiz' else 'ok' end;
    v_eff := v_ramo;
  end if;
  select l.ramo, l.criado_em into v_ant from eb.acomp_log l
   where l.acompanhamento_id = a.id and l.direcao = 'in' and l.id < v_log and coalesce(l.ramo, '') not like 'ignorado\_%'
   order by l.id desc limit 1;
  -- fechamento do acompanhamento (dia 7)
  v_fech := (select max(l.criado_em) from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'out' and l.criado_em <= p_agora
               and l.ramo = 'dia7_fechamento');

  -- (23/12) a mensagem é um horário (manhã/almoço/noite/acordar, curta e só um deles)? Usado logo depois do texto do horario
  v_novo_h := case when (v_norm ~ 'acord')::int + (v_norm ~ 'manh')::int + (v_norm ~ '(almo|meio ?dia)')::int + (v_norm ~ 'noite')::int <> 1
                                   or coalesce(array_length(regexp_split_to_array(v_norm, '\s+'), 1), 0) > 6 then null
                              when v_norm ~ 'acord' then 'acordar' when v_norm ~ 'manh' then 'livre'
                              when v_norm ~ '(almo|meio ?dia)' then 'almoco' else 'noite' end;

  if v_eff = 'parar' then
    v_chave := 'parar_lembretes';
  elsif v_eff = 'voltar_lembretes' and a.status <> 'concluido' then
    v_chave := 'voltar_lembretes';   -- concluída: não há mais lembrete → pos_d7 (1x), abaixo
  elsif v_eff in ('humano', 'saude', 'equipe', 'golpe_nao_comprou') then
    v_chave := case v_eff when 'humano' then 'humano' when 'saude' then 'humano_saude' else 'humano_equipe' end; v_handoff := true;

  elsif a.status = 'aguardando' then
    if v_eff = 'golpe' then
      v_chave := 'golpe';   -- "isso é golpe?" de cara: responde sem começar o dia 0
    else
      -- 1ª mensagem dela: começa o dia 0 (foto logo de cara: boas-vindas + ficha + "recebi")
      update eb.acompanhamento set status = 'ativo', inicio = p_agora, dia = 0, falhas_entendimento = 0,
        horario = coalesce(horario, nullif(eb.acomp_horario(a.contact_id, c.email, null), 'sem_ficha')), atualizado_em = now()
       where id = a.id returning * into a;
      v_dia := 0;
      ev := eb.wa_evento('acomp_start_' || a.id, a.contact_id, v_vid, 'acomp_start', jsonb_build_object('oferta', a.oferta, 'tipo', v_tipo), 'whatsapp');
      if ev is not null then v_ph := v_ph || ev; end if;
      -- sem ficha: não finge que leu. (006) sem ficha no fluxo: o que muda o texto é ela ter escolhido o horário
      v_chave := case when eb.vsl_desde() is not null then case when eb.acomp_horario(a.contact_id, c.email, a.horario) = 'sem_ficha' then 'd0_sem_ficha' else 'd0' end
                      when eb.acomp_ficha(a.contact_id, c.email) is null then 'd0_sem_ficha' else 'd0' end;
      if v_ramo = 'foto' then
        v_msgs := (eb.acomp_textos(v_chave, a, 0, p_agora))[1:2] || eb.acomp_textos(case when v_up then 'foto_d0' else 'foto_d0_down' end, a, 0, p_agora);
      elsif v_ramo = 'video' then
        -- (23/12) vídeo de cara: boas-vindas + ficha + "não consigo ver vídeo, me conta por escrito" (não pede a foto como se nada tivesse chegado)
        v_msgs := (eb.acomp_textos(v_chave, a, 0, p_agora))[1:2] || eb.acomp_textos('video', a, 0, p_agora); v_chave := v_chave || '+video';
      elsif v_eff in ('acesso', 'audio', 'pergunta', 'horario', 'lanche', 'dieta', 'resultado', 'atividade', 'foto_duvida', 'menstruada', 'recomecar', 'identidade',
                      'festa', 'viagem', 'todo_dia', 'tecnica', 'festa_comida', 'acolher') then
        -- 1ª mensagem já é uma dúvida (ex.: "comprei e não sei acessar o app"): boas-vindas + ficha + a resposta (o pedido da foto vem depois)
        v_r := eb.acomp_resposta(v_eff, a.id, v_up, 0, false, v_log, p_agora);
        if v_r <> '' and v_r not like '!%' then v_msgs := (eb.acomp_textos(v_chave, a, 0, p_agora))[1:2] || eb.acomp_textos(v_r, a, 0, p_agora); v_chave := v_chave || '+' || v_r; end if;
      end if;
    end if;

  elsif a.status = 'concluido' then
    -- (23/12) depois do fim (nos 30 dias do eb.acomp_robo): o pos_d7 ("foi de 7 dias, o ritual segue no app") 1x POR DIA para o que não tem
    -- resposta fixa; o depoimento só para relato (texto com mais de 4 palavras, ou gostando/desanimada) — "bom dia", foto e "Fiz" levam o pos_d7.
    -- horario fica fora das fixas aqui (o texto diz "Hoje eu te chamo…", e não há mais lembrete).
    v_palavras := coalesce(array_length(regexp_split_to_array(btrim(coalesce(p_texto, '')), '\s+'), 1), 0);
    if v_eff = 'pergunta' and v_norm ~ '(continu|e agora|acabou|termin|proxim|próxim|depois)'
       and not exists (select 1 from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'out' and l.ramo = 'pos_d7'
                         and eb.local(l.criado_em)::date = eb.local(p_agora)::date and l.criado_em <= p_agora) then
      v_chave := 'pos_d7';   -- "e agora, como continuo?" depois do fim: o pos_d7 (o ritual segue no app)
    elsif v_eff in ('pergunta', 'ajuda') then
      v_chave := 'humano_equipe'; v_handoff := true;   -- dúvida depois do fim: equipe (com etiqueta)
    elsif v_fech is not null   -- teve o fechamento do dia 7: o relato dela vira depoimento (1x)
          and v_tipo = 'texto' and v_midia is null and (v_eff in ('gostando', 'desanimada') or v_palavras > 4)
          and not (v_eff = any (v_fixas)) and v_eff is distinct from 'voltar_lembretes'
          and not exists (select 1 from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'out' and l.ramo = 'depoimento') then
      v_chave := 'depoimento';
    elsif (v_eff = any (v_fixas) and v_eff not in ('todo_dia', 'horario'))   -- "vai me ajudar todo dia?" / horário depois do fim: o pos_d7
          or v_eff in ('dolorido', 'nao_sentiu', 'caimbra', 'outra_regiao') then
      v_r := eb.acomp_resposta(v_eff, a.id, v_up, 7, v_foto_hoje, v_log, p_agora);
      if v_r like '!%' then v_chave := case v_r when '!humano' then 'humano' when '!desanimada' then 'desanimada_equipe' else 'humano_equipe' end; v_handoff := true; else v_chave := v_r; end if;
    elsif not exists (select 1 from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'out' and l.ramo in ('pos_d7', 'depoimento')
                        and eb.local(l.criado_em)::date = eb.local(p_agora)::date and l.criado_em <= p_agora) then
      v_chave := 'pos_d7';   -- 1x por dia (no dia do "obrigada" do depoimento, não)
    else
      v_motivo := 'concluido';   -- já respondeu hoje: fica só na caixa
    end if;

  -- ativo
  -- (23/12) resposta manhã/almoço/noite (ou acordar) logo depois do texto do horario ("Se quiser outro horário, me responde…"): grava o
  -- horário novo do lembrete (vale a partir de amanhã) e confirma com o horario_ok (também depois do horario_d0)
  elsif v_tipo = 'texto' and v_midia is null
        and v_novo_h is not null
        and coalesce((select (w.passo ~ '^r_(.*\+)?horario(_d0)?$' or (eb.vsl_desde() is not null and w.passo ~ '^r_d0_sem_ficha'))   -- (006) o d0 sem horário também pergunta
                             and l.criado_em > p_agora - interval '24 hours'
                      from eb.acomp_log l left join eb.wa_envios w on w.id = l.envio_id
                      where l.acompanhamento_id = a.id and l.direcao = 'out' and l.quem = 'robo' and l.criado_em <= p_agora
                        and coalesce(l.ramo, '') not in ('devolvido', 'devolvido_auto')
                      order by l.criado_em desc, l.id desc limit 1), false) then
    update eb.acompanhamento x set horario_ant = eb.acomp_horario_vigente(x.contact_id, c.email, x.horario, x.horario_chat, x.horario_chat_em, x.horario_ant, p_agora),
                                   horario_chat = v_novo_h, horario_chat_em = p_agora, atualizado_em = now()
     where x.id = a.id returning * into a;
    v_chave := 'horario_ok';
    v_msgs := eb.acomp_textos('horario_ok', a, v_dia, p_agora + interval '1 day');   -- {horario} = o horário novo (vale amanhã)
  elsif v_tipo = 'texto' and v_ramo = 'nao_entendeu' and v_ant.ramo = 'ajuda' and v_ant.criado_em > p_agora - interval '24 hours' then
    v_chave := 'humano_equipe'; v_handoff := true;   -- pediu ajuda e o robô não entendeu o que ela contou: equipe na hora
  elsif v_dia = 7
        and (v_midia in ('foto', 'video') or v_eff in ('fiz', 'gostando', 'desanimada', 'bumbum', 'coxa', 'lombar_joelho', 'nao_sentiu', 'dolorido', 'caimbra',
                                                       'outra_regiao', 'nao_entendeu'))
        -- só depois do lembrete do dia 7 (a7); se o a7 não vai sair, depois do horário dela (eb.acomp_pode_fechar)
        and eb.acomp_pode_fechar(a, c.email, p_agora)
        and not exists (select 1 from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'out' and l.ramo = 'dia' || v_dia || '_fechamento') then
    v_chave := 'dia7_fechamento';   -- encerra (concluido, abaixo)
    if v_eff = 'desanimada' and v_midia is null then
      -- "não vi diferença 😔" no dia do fechamento: acolhe com o texto de desânimo do dia (não pede depoimento); o fechamento conta igual
      v_msgs := eb.acomp_textos('desanimada_d7', a, v_dia, p_agora);
    elsif v_eff in ('coxa', 'lombar_joelho', 'caimbra', 'dolorido', 'nao_sentiu', 'bumbum') then
      -- (23/12) contou onde sentiu: a resposta do ramo + "E hoje fecha a sua semana 🎉…" (no máximo 3 mensagens); conta como o fechamento
      v_r := eb.acomp_resposta(v_eff, a.id, v_up, v_dia, v_foto_hoje, v_log, p_agora);
      if v_r like '!%' then v_chave := case v_r when '!humano' then 'humano' when '!desanimada' then 'desanimada_equipe' else 'humano_equipe' end; v_handoff := true;
      elsif v_r <> '' then v_msgs := (eb.acomp_textos(v_r, a, v_dia, p_agora) || eb.acomp_textos('dia7_semana', a, v_dia, p_agora))[1:3];
      end if;
    end if;
  elsif v_ramo = 'foto' then
    if v_dia = 0 then
      v_chave := case when v_foto_d0 then 'foto_outra' when v_up then 'foto_d0' else 'foto_d0_down' end;
    elsif v_dia = 1 and not v_foto_d0
          and not exists (select 1 from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'out' and l.ramo = 'a1_lembrete')
          and p_agora < ((eb.local(a.inicio)::date + 1)
                         + eb.acomp_hora(eb.acomp_horario_vigente(a.contact_id, c.email, a.horario, a.horario_chat, a.horario_chat_em, a.horario_ant, p_agora)))
                        at time zone 'America/Sao_Paulo' then
      -- (23/12) a foto do dia 0 que chega no dia 1 antes do horário do lembrete a1 (madrugada): "Hoje é o seu dia 1: daqui a pouco eu te chamo"
      -- (depois do horário do a1 é a foto do dia 1, normal)
      v_chave := 'foto_d0_hoje';
    else
      v_chave := case when v_foto_hoje then 'foto_outra' else 'foto' end;
    end if;
    if v_cap is not null and v_cap not in ('fiz', 'vai_fazer', 'ok', 'saudacao', 'comecar') then
      v_r := eb.acomp_resposta(v_cap, a.id, v_up, v_dia, true, v_log, p_agora);
      if v_r like '!%' then v_chave := case v_r when '!humano' then 'humano' when '!desanimada' then 'desanimada_equipe' else 'humano_equipe' end; v_handoff := true;
      elsif v_r <> '' then
        v_msgs := case when v_chave = 'foto' then array['Recebi! 🔥'] else eb.acomp_textos(v_chave, a, v_dia, p_agora) end || eb.acomp_textos(v_r, a, v_dia, p_agora);
        v_chave := v_chave || '+' || v_r;
      end if;
    end if;
  elsif v_ramo = 'video' then
    v_chave := 'video';
    if v_cap is not null and v_cap not in ('fiz', 'vai_fazer', 'ok', 'saudacao', 'comecar') then
      v_r := eb.acomp_resposta(v_cap, a.id, v_up, v_dia, true, v_log, p_agora);
      if v_r like '!%' then v_chave := case v_r when '!humano' then 'humano' when '!desanimada' then 'desanimada_equipe' else 'humano_equipe' end; v_handoff := true;
      elsif v_r <> '' and v_cap in ('bumbum', 'coxa', 'lombar_joelho', 'nao_sentiu', 'dolorido', 'caimbra', 'outra_regiao') then v_chave := v_r;   -- já disse onde sentiu
      elsif v_r <> '' then v_msgs := eb.acomp_textos('video', a, v_dia, p_agora) || eb.acomp_textos(v_r, a, v_dia, p_agora); v_chave := 'video+' || v_r;
      end if;
    end if;
  elsif v_ramo = 'documento' then
    v_chave := 'documento';
  elsif v_dia = 0 and not v_foto_d0 and v_ramo in ('nao_entendeu', 'ok', 'saudacao', 'comecar', 'fiz', 'gostando') then
    -- dia 0 sem a foto (ela ainda não começou): oi/ok/"fiz"/"amei"/"e agora?"/"não entendi" → pede a foto. No máximo 1x a cada 3 h
    -- (contando as boas-vindas); dentro da janela vira o "ok" (💚 1x por dia), depois silêncio. Nunca conta como falha.
    if exists (select 1 from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'out'
                 and l.ramo in ('d0', 'd0_sem_ficha', 'saudacao_d0', 'saudacao', 'saudacao_feito')
                 and l.criado_em > p_agora - interval '3 hours' and l.criado_em <= p_agora
                 -- boas-vindas que responderam uma dúvida (d0+acesso…) não pediram a foto: não contam na janela
                 and not (l.ramo in ('d0', 'd0_sem_ficha') and exists (select 1 from eb.wa_envios w where w.id = l.envio_id and w.passo like 'r\_d0%+%'))) then
      v_r := eb.acomp_resposta('ok', a.id, v_up, 0, false, v_log, p_agora);
      if v_r = '' and eb.acomp_oi_pergunta(a.id, v_tipo, p_texto, p_agora) then v_chave := 'oi_pergunta';   -- (23/12) "oi??"
      elsif v_r = '' then v_motivo := 'dia0_conversa'; else v_chave := v_r; end if;
    else
      v_chave := 'saudacao_d0';
    end if;
  elsif v_ramo = 'nao_entendeu' and v_ant.ramo = 'nao_entendeu' and v_ant.criado_em > p_agora - interval '2 minutes' then
    -- (23/12) mensagem picada ("Bia" / "uma coisa" em seguida): só a 1ª parte recebe o "não entendi"; esta não responde nem conta falha
    v_entendeu := false; v_motivo := 'mensagem_picada';
  elsif v_ramo = 'nao_entendeu' then
    v_entendeu := false;
    -- (23/12) "seguidos" no MESMO dia: o "não entendi" de ontem (ou de dias atrás) não soma com o de hoje
    update eb.acompanhamento set falhas_entendimento = case when exists (
             select 1 from eb.acomp_log l where l.acompanhamento_id = a.id and l.direcao = 'out' and l.ramo in ('nao_entendeu', 'nao_entendeu_foto')
                and eb.local(l.criado_em)::date = eb.local(p_agora)::date and l.criado_em <= p_agora) then falhas_entendimento else 0 end + 1
     where id = a.id returning * into a;
    if a.falhas_entendimento >= 2 then v_chave := 'humano_equipe'; v_handoff := true;
    else v_chave := case when v_foto_hoje and v_dia > 0 then 'nao_entendeu_foto' else 'nao_entendeu' end; end if;
  else
    v_r := eb.acomp_resposta(v_ramo, a.id, v_up, v_dia, case when v_ramo = 'fiz' then v_foto_algo else v_foto_hoje end, v_log, p_agora);
    if v_r like '!%' then v_chave := case v_r when '!humano' then 'humano' when '!desanimada' then 'desanimada_equipe' else 'humano_equipe' end; v_handoff := true;
    elsif v_r = '' and eb.acomp_oi_pergunta(a.id, v_tipo, p_texto, p_agora) then v_chave := 'oi_pergunta';   -- (23/12) "oi??" depois do 💚 do dia
    elsif v_r = '' then v_motivo := 'ja_respondido';   -- ex.: 2º "ok" do dia
    else v_chave := v_r; end if;
  end if;

  if v_entendeu and not v_handoff then update eb.acompanhamento set falhas_entendimento = 0 where id = a.id and falhas_entendimento <> 0; end if;
  if a.status = 'ativo' then update eb.acompanhamento set dia = least(7, v_dia) where id = a.id and dia < least(7, v_dia); end if;
  update eb.acomp_log set ramo = case when v_ramo = 'foto' and (v_chave like 'foto\_d0%' or (v_chave in ('d0', 'd0_sem_ficha') and v_status_antes = 'aguardando'))
                                      then 'foto_d0' else v_ramo end
   where id = v_log;
  if v_motivo is not null then
    return jsonb_build_object('ok', true, 'responder', false, 'motivo', v_motivo, 'mensagens', '[]'::jsonb, 'ramo', v_ramo, 'legenda', v_cap, 'handoff', false,
      'novo_status', a.status, 'dia', v_dia, 'contact_id', a.contact_id, 'nome', v_nome, 'telefone', v_tel, 'acompanhamento_id', a.id);
  end if;
  if v_handoff then
    -- (23/12) motivo da passagem: dor (texto "não faz o movimento que doeu", inclusive a 2ª câimbra), saúde, o ramo do classificador para
    -- dinheiro/pessoa (reembolso, duvida…) ou o motivo do robô (nao_entendeu, audio, acesso, pergunta). eb.acomp_motivo_fixo decide a volta.
    v_hum_motivo := case when v_chave = 'humano' then 'dor' when v_chave = 'humano_saude' then 'saude'
                         when v_eff = 'equipe' then coalesce(nullif(lower(btrim(coalesce(p_ramo, ''))), ''), 'equipe')
                         when v_eff = 'nao_entendeu' and v_ant.ramo = 'ajuda' then 'ajuda_nao_entendeu'
                         else v_eff end;
    update eb.acompanhamento set status = 'humano', humano_desde = p_agora, alerta_humano_em = null, humano_motivo = v_hum_motivo, atualizado_em = now()
     where id = a.id;
    ev := eb.wa_evento('acomp_humano_' || v_log, a.contact_id, v_vid, 'acomp_humano', jsonb_build_object('ramo', v_eff, 'dia', v_dia), 'whatsapp');
    if ev is not null then v_ph := v_ph || ev; end if;
    v_msgs := '{}';   -- legenda que passou para a equipe: só o texto da equipe
  end if;
  if v_ramo in ('foto', 'video') then
    ev := eb.wa_evento('acomp_foto_' || v_log, a.contact_id, v_vid, 'acomp_foto', jsonb_build_object('dia', v_dia, 'midia', v_ramo), 'whatsapp');
    if ev is not null then v_ph := v_ph || ev; end if;
  end if;
  if cardinality(v_msgs) = 0 then
    v_msgs := eb.acomp_textos(v_chave, a, v_dia, p_agora);
    -- (23/12) upsell: o Plano Anti-Desistência como 2ª mensagem do "não vai dar hoje" e do "recomeço?"
    if v_up and v_chave in ('nao_vai_conseguir', 'recomecar') and cardinality(v_msgs) > 0 then
      v_msgs := v_msgs || eb.acomp_textos('plano_anti_desistencia', a, v_dia, p_agora);
    end if;
  end if;
  v_msgs := v_msgs[1:3];
  v_novo := case when v_handoff then 'humano' when v_chave = 'dia7_fechamento' then 'concluido' else a.status end;
  if v_chave = 'dia7_fechamento' then   -- fechou os 7 dias: termina (a próxima mensagem dela recebe o "obrigada" do depoimento)
    update eb.acompanhamento set status = 'concluido', dia = 7, atualizado_em = now() where id = a.id;
  end if;

  if cardinality(v_msgs) = 0 then   -- linha desligada/sem texto: fica só na caixa
    return jsonb_build_object('ok', true, 'responder', false, 'motivo', 'sem_texto', 'mensagens', '[]'::jsonb, 'ramo', v_ramo, 'legenda', v_cap, 'chave', v_chave,
      'handoff', v_handoff, 'novo_status', v_novo, 'dia', v_dia, 'contact_id', a.contact_id,
      'nome', v_nome, 'telefone', v_tel, 'acompanhamento_id', a.id, 'posthog', eb.posthog_lote(v_ph));
  end if;

  -- envio registrado na régua (regua 'acompanhamento', passo r_<chave>): o status da Meta reconhece o wamid e não marca como humano
  v_enviar := v_modo = 'producao' or (v_modo = 'teste' and eb.fone_teste(v_tel));
  insert into eb.wa_envios (contact_id, visitor_id, telefone, email, regua, passo, ref, tipo, template, categoria, status, motivo, modo, custo, payload, is_test)
  values (a.contact_id, v_vid, v_tel, c.email, 'acompanhamento', 'r_' || v_chave, coalesce(v_wamid, 'acomp_in_' || v_log), 'sessao', null, null,
          case when v_enviar then 'pendente' when v_modo = 'dry_run' then 'dry_run' else 'pulado' end,
          case when not v_enviar and v_modo <> 'dry_run' then 'modo_' || coalesce(nullif(v_modo, ''), '?') end, v_modo, 0,
          jsonb_build_object('mensagens', (select jsonb_agg(jsonb_build_object('type', 'text', 'text', jsonb_build_object('preview_url', false, 'body', m)))
                                           from unnest(v_msgs) m)), false)
  on conflict (contact_id, regua, ref, passo) do nothing returning id into v_envio;
  foreach x in array v_msgs loop
    insert into eb.acomp_log (acompanhamento_id, telefone, direcao, tipo, ramo, quem, texto, envio_id, criado_em)
    values (a.id, v_tel, 'out', 'texto', split_part(v_chave, '+', 1), 'robo', left(x, 1000), v_envio, p_agora);
  end loop;
  update eb.acomp_log set envio_id = v_envio where id = v_log;
  ev := eb.wa_evento('acomp_resp_' || v_log, a.contact_id, v_vid, case v_chave when 'dia7_fechamento' then 'acomp_dia7' else 'acomp_resposta' end,
                     jsonb_build_object('ramo', v_ramo, 'legenda', v_cap, 'chave', v_chave, 'dia', v_dia, 'tipo', v_tipo, 'envio_id', v_envio), 'whatsapp');
  if ev is not null then v_ph := v_ph || ev; end if;

  return jsonb_build_object('ok', true, 'responder', true, 'mensagens', to_jsonb(v_msgs), 'ramo', v_ramo, 'legenda', v_cap, 'chave', v_chave, 'handoff', v_handoff,
    'status_antes', v_status_antes, 'novo_status', v_novo, 'dia', v_dia, 'humano_motivo', v_hum_motivo,
    'contact_id', a.contact_id, 'nome', v_nome, 'telefone', v_tel, 'acompanhamento_id', a.id, 'lembretes', a.lembretes,
    'envio_id', v_envio, 'enviar', v_enviar and v_envio is not null, 'espelho', eb.wa_espelho(a.contact_id, c.email), 'posthog', eb.posthog_lote(v_ph));
end $$;

-- contexto da conversa para o classificador do n8n (chamado ANTES dele): o que a Bia mandou por último (para entender "sim", "já"),
-- o dia e se a foto de hoje já chegou. Aceita o número com 12 ou 13 dígitos.
-- { ultima_bia: texto ('' se nada), ultima_bia_em, dia, foto_hoje, status, oferta: up | down | null }
create or replace function eb.acomp_contexto(p_telefone text, p_agora timestamptz default now()) returns jsonb language plpgsql stable as $$
declare v_tel text := eb.fone_wa(p_telefone); a eb.acompanhamento; l record; w eb.wa_envios; v_txt text := ''; v_em timestamptz; t eb.wa_textos;
begin
  if v_tel is not null then select * into a from eb.acomp_do_fone(v_tel); end if;
  if a.id is null then
    return jsonb_build_object('ultima_bia', '', 'ultima_bia_em', null, 'dia', null, 'foto_hoje', false, 'status', null, 'oferta', null);
  end if;
  -- última fala do robô/régua no log (todas as mensagens daquela resposta)
  select x.criado_em, x.ramo into l from eb.acomp_log x
   where x.acompanhamento_id = a.id and x.direcao = 'out' and x.quem = 'robo' and coalesce(x.ramo, '') not in ('devolvido', 'devolvido_auto')
     and x.criado_em <= p_agora
   order by x.criado_em desc, x.id desc limit 1;
  if l.criado_em is not null then
    v_em := l.criado_em;
    select coalesce(string_agg(x.texto, E'\n' order by x.id), '') into v_txt from eb.acomp_log x
     where x.acompanhamento_id = a.id and x.direcao = 'out' and x.quem = 'robo' and x.criado_em = l.criado_em and x.ramo is not distinct from l.ramo;
  end if;
  -- envio da régua do acompanhamento mais novo que ainda não está no log
  select * into w from eb.wa_envios e
   where e.regua = 'acompanhamento' and (e.telefone = v_tel or e.contact_id = a.contact_id) and e.status <> 'pulado' and e.payload is not null
     and e.criado_em <= p_agora and e.criado_em > coalesce(v_em, '-infinity'::timestamptz)
     and not exists (select 1 from eb.acomp_log x where x.envio_id = e.id)
   order by e.id desc limit 1;
  if w.id is not null then
    if w.tipo = 'template' then
      select * into t from eb.wa_textos where chave = w.template;
      v_txt := coalesce(eb.wa_render(t.corpo, array(select jsonb_array_elements_text(coalesce(w.payload->'vals', '[]'::jsonb)))), v_txt);
    else
      v_txt := coalesce((select string_agg(coalesce(m->'text'->>'body', m->'interactive'->'body'->>'text'), E'\n')
                           from jsonb_array_elements(coalesce(w.payload->'mensagens', '[]'::jsonb)) m), v_txt);
    end if;
    v_em := w.criado_em;
  end if;
  return jsonb_build_object('ultima_bia', coalesce(v_txt, ''), 'ultima_bia_em', v_em,
    'dia', case when a.status = 'concluido' then 7 when a.inicio is null then 0 else least(7, eb.acomp_dia_resp(a.inicio, p_agora)) end,
    'foto_hoje', exists (select 1 from eb.acomp_log x where x.acompanhamento_id = a.id and x.direcao = 'in'
                           and (x.ramo in ('foto', 'video') or (x.ramo = 'foto_d0' and (a.inicio is null or eb.acomp_dia(a.inicio, p_agora) = 0)))
                           and eb.local(x.criado_em)::date = eb.local(p_agora)::date and x.criado_em <= p_agora),
    'status', a.status, 'oferta', case when a.oferta = eb.cfg('acomp_oferta_up') then 'up' when a.oferta = eb.cfg('acomp_oferta_down') then 'down' end);
end $$;

-- conversa resolvida no Chatwoot (webhook conversation_status_changed → resolved): volta para o robô.
-- Limpa eb.wa_humano do número e zera os "não entendi". Só mexe no status de quem está 'humano' (pausado/concluído continuam).
create or replace function eb.acomp_devolver(p_telefone text) returns jsonb language plpgsql as $$
declare v_tel text := eb.fone_wa(p_telefone); a eb.acompanhamento; v_novo text;
begin
  if v_tel is null then return jsonb_build_object('ok', false, 'motivo', 'sem_telefone'); end if;
  delete from eb.wa_humano where telefone = v_tel;
  select * into a from eb.acomp_do_fone(v_tel);
  if a.id is null then return jsonb_build_object('ok', true, 'acompanhamento', false); end if;
  if a.telefone is not null and a.telefone <> v_tel then delete from eb.wa_humano where telefone = a.telefone; end if;
  v_novo := case when a.status <> 'humano' then a.status else eb.acomp_status_volta(a) end;
  update eb.acompanhamento set status = v_novo, falhas_entendimento = 0, humano_motivo = case when a.status = 'humano' then null else humano_motivo end,
    atualizado_em = now() where id = a.id;
  insert into eb.acomp_log (acompanhamento_id, telefone, direcao, tipo, ramo, quem, texto)
  values (a.id, v_tel, 'out', 'texto', 'devolvido', 'humano', 'conversa resolvida no Chatwoot: ' || a.status || ' → ' || v_novo);
  return jsonb_build_object('ok', true, 'acompanhamento', true, 'status_antes', a.status, 'novo_status', v_novo, 'contact_id', a.contact_id);
end $$;

-- registra no log uma mensagem que não passou pelo robô (ex.: resposta do atendente no Chatwoot). quem: humano | aluna | robo
create or replace function eb.acomp_registrar(p_telefone text, p_direcao text, p_tipo text, p_quem text, p_texto text) returns boolean language plpgsql as $$
declare v_tel text := eb.fone_wa(p_telefone); a eb.acompanhamento;
begin
  select * into a from eb.acomp_do_fone(v_tel);
  if a.id is null or coalesce(p_direcao, '') not in ('in', 'out') or coalesce(p_quem, '') not in ('robo', 'humano', 'aluna') then return false; end if;
  insert into eb.acomp_log (acompanhamento_id, telefone, direcao, tipo, ramo, quem, texto)
  values (a.id, v_tel, p_direcao, case when p_tipo in ('imagem', 'image') then 'imagem' when p_tipo in ('botao', 'button') then 'botao' else 'texto' end,
          null, p_quem, left(p_texto, 1000));
  return true;
end $$;

-- ---------- Textos dos templates (corpo = igual ao enviado à Meta em 22/12) ----------
insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto, liberado, essencial,
                          email_titulo, email_corpo, email_cta, email_ajuda) values
  -- UTILITY (23/12: APPROVED como UTILITY na Meta), id 2031085848164509. Essencial como o lembrete: sai mesmo para quem tocou
  -- "Não quero receber" em outra régua (optout de marketing); respeita "Parar lembretes" (eb.acomp_tick só olha lembretes = true).
  -- Não conta no teto nem no espaçamento de marketing do eb.regua_tick (utilidade, e a régua 'acompanhamento' fica fora das contas).
  ('eb_acomp_boas_vindas', 'utility', null, null,
   E'Olá, {{1}}. Seu acompanhamento do Efeito Biquíni foi ativado. Para começar, responda esta mensagem com uma foto de costas do seu dia 0.',
   '{nome}', '[]', null, true, true, null, null, null, null),
  -- UTILITY, id 2361483774634865 (o botão na Meta é "Fiz", sem emoji)
  ('eb_acomp_lembrete', 'utility', null, null,
   E'Olá, {{1}}. Lembrete do seu acompanhamento Efeito Biquíni: hoje é o dia {{2}}. Quando fizer o seu ritual, responda esta mensagem com a sua foto.',
   '{nome,dia}', '[{"tipo":"quick_reply","texto":"Fiz","payload":"acomp_fiz"},{"tipo":"quick_reply","texto":"Preciso de ajuda","payload":"acomp_ajuda"},{"tipo":"quick_reply","texto":"Parar lembretes","payload":"acomp_parar"}]',
   null, true, true, null, null, null, null),
  -- MARKETING, id 1874904006875283. liberado = false até o APPROVED: até lá o downsell da ficha do acompanhamento sai só por e-mail (eb.regua_tick, abaixo)
  ('eb_acomp_oferta', 'marketing', null, null,
   E'SEGUREI A SUA VAGA ATÉ MEIA-NOITE, {{1}}.\n\nLembra do acompanhamento que apareceu depois da sua devolutiva? A Bia e a equipe no seu WhatsApp, todo dia, corrigindo o seu movimento antes de você desistir no dia 4, como das outras vezes.\n\nAté meia-noite sai por R$ {{2}}. Depois volta pra R$ {{3}} de novo.',
   '{nome,acomp_preco_down,acomp_preco}', '[{"tipo":"url","texto":"Quero minha vaga"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Segurei a sua vaga até meia-noite', false, false,
   E'Segurei a sua vaga até meia-noite, {{1}}.',
   E'Você disse não pro acompanhamento, e eu entendo. Mas pensa comigo: quantas vezes você já começou animada e parou no meio? Não foi falta de vontade. Foi falta de alguém do seu lado no dia em que deu preguiça.\n\nÉ isso que a Bia e a equipe fazem: todo dia no seu WhatsApp, no seu horário, corrigindo o movimento e te puxando de volta antes de você largar.\n\nConsegui segurar a sua vaga por R$ {{2}} até meia-noite de hoje. Depois volta pra R$ {{3}}.',
   'Quero minha vaga', null)
on conflict (chave) do update set categoria = excluded.categoria, corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes,
  email_assunto = excluded.email_assunto, essencial = excluded.essencial, email_titulo = excluded.email_titulo, email_corpo = excluded.email_corpo,
  email_cta = excluded.email_cta, email_ajuda = excluded.email_ajuda;
-- (liberado não volta numa reaplicação: é o interruptor do "template aprovado")

-- ---------- Passos da régua `acompanhamento` (TODOS DESLIGADOS) ----------
-- Quem monta é eb.acomp_tick (não o público do eb.regua_tick): a hora é a de cada aluna (eb.acomp_hora), não a coluna `hora`.
--   a0_boas_vindas: pagou e não escreveu (aguardando): `apos` depois do pagamento, só entre 08:00 e 21:30, até 3 dias depois do pagamento.
--           Template de UTILIDADE (essencial): sai mesmo depois do "Não quero receber" de outra régua (optout), sem teto/espaçamento.
--           Conversa aberta → o mesmo texto como sessão.
--   a1..a7: dia N às eb.acomp_hora(horario) (06:30 / 12:00 / 21:00 / 09:00), só status ativo e lembretes = true (tolerância de 3 h). Essenciais
--           (utilidade): não contam no teto de marketing e saem mesmo depois de "Não quero receber" (optout), mas respeitam "Parar lembretes".
--   Ninguém recebe lembrete enquanto um atendente estiver falando com ela (eb.wa_humano ativo). 1 lembrete por TELEFONE.
--           Conversa aberta (24 h) → texto do roteiro (checkin; dia 4 = dia4; dia 7 = dia7) como sessão; fechada → template eb_acomp_lembrete.
insert into eb.wa_passos (regua, passo, ordem, apos, dia, hora, template, se_janela, so_sem_toque, oferta, vence, ignora_janela, email, whatsapp, ativo) values
  ('acompanhamento', 'a0_boas_vindas', 0, '30 min', null, null, 'eb_acomp_boas_vindas', 'sessao', false, null, null, false, false, false, false),
  ('acompanhamento', 'a1_lembrete',    1, null,     1,    null, 'eb_acomp_lembrete',    'sessao', false, null, null, true,  false, false, false),
  ('acompanhamento', 'a2_lembrete',    2, null,     2,    null, 'eb_acomp_lembrete',    'sessao', false, null, null, true,  false, false, false),
  ('acompanhamento', 'a3_lembrete',    3, null,     3,    null, 'eb_acomp_lembrete',    'sessao', false, null, null, true,  false, false, false),
  ('acompanhamento', 'a4_lembrete',    4, null,     4,    null, 'eb_acomp_lembrete',    'sessao', false, null, null, true,  false, false, false),
  ('acompanhamento', 'a5_lembrete',    5, null,     5,    null, 'eb_acomp_lembrete',    'sessao', false, null, null, true,  false, false, false),
  ('acompanhamento', 'a6_lembrete',    6, null,     6,    null, 'eb_acomp_lembrete',    'sessao', false, null, null, true,  false, false, false),
  ('acompanhamento', 'a7_lembrete',    7, null,     7,    null, 'eb_acomp_lembrete',    'sessao', false, null, null, true,  false, false, false)
on conflict (regua, passo) do update set ordem = excluded.ordem, apos = excluded.apos, dia = excluded.dia, hora = excluded.hora,
  template = excluded.template, se_janela = excluded.se_janela, ignora_janela = excluded.ignora_janela, email = excluded.email;
-- (whatsapp e ativo não voltam numa reaplicação: são os interruptores)
-- versão de 21 dias (23/12, desfeita): os passos a8..a21 saem
delete from eb.wa_passos where regua = 'acompanhamento' and passo ~ '^a([89]|1[0-9]|2[01])_lembrete$';

-- ---------- Lembretes: eb.acomp_tick ----------
-- Chamado no início de cada eb.regua_tick (abaixo), a cada 5 min; pode rodar sozinho. Devolve { ok, modo, envios: [mesmo formato do
-- eb.regua_tick + contact_id], posthog }. Reserva em eb.wa_envios (regua 'acompanhamento', ref = id do acompanhamento): não duplica.
-- O resultado volta por eb.wa_resultado, como os demais envios.
create or replace function eb.acomp_tick(p_agora timestamptz default now(), p_limite int default 200) returns jsonb language plpgsql as $$
declare
  v_modo text := eb.cfg('wa_modo'); a record; ps eb.wa_passos; t eb.wa_textos; v_passo text; v_due timestamptz; v_n int; v_tel text;
  v_motivo text; v_tipo text; v_status text; v_id bigint; v_msgs jsonb; v_vals text[]; v_nome text; v_ret jsonb := '[]'::jsonb;
  v_ph jsonb := '[]'::jsonb; ev jsonb; v_cont int := 0; v_tol interval; v_janela boolean; v_txt text[]; v_chave text; h record;
  v_hora time;
begin
  if v_modo not in ('dry_run', 'teste', 'producao') then return jsonb_build_object('ok', true, 'modo', v_modo, 'envios', '[]'::jsonb); end if;
  if not pg_try_advisory_xact_lock(733003) then return jsonb_build_object('ok', true, 'ocupado', true, 'envios', '[]'::jsonb); end if;   -- a mesma trava da régua
  begin v_tol := coalesce(nullif(eb.cfg('acomp_tolerancia'), ''), '3 hours')::interval; exception when others then v_tol := interval '3 hours'; end;

  -- passou do dia 7 (e da manhã do dia 8) → concluído (some da régua; o robô ainda atende 30 dias, eb.acomp_robo)
  update eb.acompanhamento set status = 'concluido', dia = 7, atualizado_em = now()
   where status = 'ativo' and inicio is not null and eb.acomp_dia_resp(inicio, p_agora) >= 8;

  -- passada para a equipe ('humano'): a equipe pode esquecer. Último recurso, então:
  --  · alerta 1x por passagem se ninguém respondeu em 2 h;
  --  · volta sozinha para o robô (e os lembretes) 24 h depois do mais tarde entre a passagem e a última mensagem de atendente
  --    (eb.acomp_log quem = 'humano' ou eb.wa_humano atualizado), limpando o eb.wa_humano dela;
  --  · (23/12) MENOS dor, saúde e dinheiro (eb.acomp_motivo_fixo): a Bia mandou pausar / a dúvida é de reembolso; o "Já fez o seu ritual?"
  --    não volta sozinho. Ficam com a equipe até o Chatwoot resolver (eb.acomp_devolver), com um alerta a cada 24 h parada.
  for h in
    select x.*, coalesce(x.humano_desde, x.atualizado_em) desde,
           greatest(coalesce(x.humano_desde, x.atualizado_em),
                    (select max(l.criado_em) from eb.acomp_log l where l.acompanhamento_id = x.id and l.quem = 'humano' and l.direcao = 'out'
                       and coalesce(l.ramo, '') not in ('devolvido', 'devolvido_auto')),
                    (select max(w.atualizado_em) from eb.wa_humano w where w.telefone = x.telefone)) ultimo
    from eb.acompanhamento x where x.status = 'humano'
  loop
    if h.ultimo <= p_agora - interval '24 hours' and eb.acomp_motivo_fixo(h.humano_motivo) then
      if h.alerta_humano_em is null or h.alerta_humano_em < h.ultimo + interval '24 hours' then
        perform eb.alerta('acompanhamento', 'humano_sem_resposta',
          'aluna do acompanhamento ' || coalesce(h.telefone, '?') || ' está com a equipe (' || h.humano_motivo || ') há ' || to_char(p_agora - h.desde, 'DD"d "HH24"h"')
          || ' sem atendente nas últimas 24 h. Não volta sozinha para o robô: responder e resolver no Chatwoot', 'critico');
        update eb.acompanhamento set alerta_humano_em = p_agora where id = h.id;
      end if;
    elsif h.ultimo <= p_agora - interval '24 hours' then
      update eb.acompanhamento x set status = eb.acomp_status_volta(x, p_agora), falhas_entendimento = 0, humano_motivo = null, atualizado_em = now()
       where x.id = h.id;
      delete from eb.wa_humano where telefone = h.telefone;
      insert into eb.acomp_log (acompanhamento_id, telefone, direcao, tipo, ramo, quem, texto, criado_em)
      values (h.id, h.telefone, 'out', 'texto', 'devolvido_auto', 'robo', '24 h sem atendente: voltou para o robô', p_agora);
    elsif h.desde <= p_agora - interval '2 hours' and h.ultimo = h.desde
          and (h.alerta_humano_em is null or h.alerta_humano_em < h.desde) then
      perform eb.alerta('acompanhamento', 'humano_sem_resposta',
        'aluna do acompanhamento ' || coalesce(h.telefone, '?') || ' está com a equipe há ' || to_char(p_agora - h.desde, 'HH24"h"MI') || ' sem resposta de atendente (Chatwoot)', 'aviso');
      update eb.acompanhamento set alerta_humano_em = p_agora where id = h.id;
    end if;
  end loop;

  for a in
    select * from (
      select distinct on (coalesce(x.telefone, eb.fone_wa(c.telefone), 'c' || x.contact_id))   -- 1 por telefone (a mais antiga)
             x.*, c.email, c.nome cnome, coalesce(x.telefone, eb.fone_wa(c.telefone)) tel,
             coalesce((select o.is_test from eb.orders o where o.order_id = x.pedido), false) is_test,
             coalesce((select coalesce(o.pago_em, o.criado_em) from eb.orders o where o.order_id = x.pedido), x.criado_em) pago
      from eb.acompanhamento x join eb.contacts c using (contact_id)
      where x.lembretes and x.status in ('aguardando', 'ativo')
        -- (23/12) aguardando que já teve a boas-vindas gravada (enviada ou pulada) não tem mais nada a receber: fora do laço
        and not (x.status = 'aguardando' and exists (select 1 from eb.wa_envios w where w.contact_id = x.contact_id and w.regua = 'acompanhamento'
                                                     and w.ref = x.id::text and w.passo = 'a0_boas_vindas'))
      order by coalesce(x.telefone, eb.fone_wa(c.telefone), 'c' || x.contact_id), x.id) y
    order by y.id
  loop
    exit when v_cont >= p_limite;
    v_tel := a.tel;
    if v_modo = 'teste' and not eb.fone_teste(v_tel) then continue; end if;
    if a.is_test and not eb.fone_teste(v_tel) then continue; end if;
    continue when eb.acomp_humano_ativo(v_tel, p_agora);   -- um atendente falou com ela à mão nas últimas 12 h

    -- qual passo agora (23/12: primeiro o que é barato — passo ligado e ainda não gravado —; o horário da ficha só depois)
    v_hora := eb.local(p_agora)::time;
    if a.status = 'aguardando' then
      v_passo := 'a0_boas_vindas'; v_n := 0;
    else
      v_n := eb.acomp_dia(a.inicio, p_agora);
      continue when v_n < 1 or v_n > 7;
      v_passo := 'a' || v_n || '_lembrete';
    end if;
    select * into ps from eb.wa_passos where regua = 'acompanhamento' and passo = v_passo;
    continue when ps.passo is null or not ps.ativo or not ps.whatsapp;   -- desligado: não grava nada (sai quando ligar, se ainda no horário)
    continue when exists (select 1 from eb.wa_envios w where w.contact_id = a.contact_id and w.regua = 'acompanhamento'
                            and w.ref = a.id::text and w.passo = v_passo);   -- índice único (contact_id, regua, ref, passo)
    if a.status = 'aguardando' then
      v_due := a.pago + coalesce(ps.apos, interval '30 min');   -- conta do pagamento
      continue when p_agora < v_due;
      -- até 3 dias depois do pagamento, só das 08:00 às 21:30 (fora disso espera; depois de 3 dias, pulado)
      continue when p_agora <= a.pago + interval '3 days' and (v_hora < time '08:00' or v_hora > time '21:30');
    else
      v_due := ((eb.local(a.inicio)::date + v_n)
                + eb.acomp_hora(eb.acomp_horario_vigente(a.contact_id, a.email, a.horario, a.horario_chat, a.horario_chat_em, a.horario_ant, p_agora)))
               at time zone 'America/Sao_Paulo';
      continue when p_agora < v_due;
    end if;
    select * into t from eb.wa_textos where chave = ps.template;

    v_motivo := null;
    if a.status = 'aguardando' and p_agora > a.pago + interval '3 days' then v_motivo := 'atrasado';
    elsif a.status <> 'aguardando' and p_agora > v_due + v_tol then v_motivo := 'atrasado';
    elsif v_tel is null then v_motivo := 'sem_telefone';
    elsif not eb.fone_valido(v_tel) then v_motivo := 'telefone_invalido';
    elsif exists (select 1 from eb.wa_supressao s where s.chave = v_tel and s.canal = 'whatsapp'
                  and (s.motivo <> 'optout' or not coalesce(t.essencial, false))) then v_motivo := 'suprimido';   -- optout ("Não quero receber" do marketing) não barra a boas-vindas nem o lembrete (utilidade, essenciais)
    elsif t.chave is null then v_motivo := 'sem_texto';
    end if;
    v_janela := v_motivo is null and eb.wa_janela_aberta(v_tel, p_agora);
    v_tipo := case when v_motivo is not null then 'nenhum' when v_janela then 'sessao' else 'template' end;
    v_status := case when v_motivo is not null then 'pulado' when v_modo = 'dry_run' then 'dry_run' else 'pendente' end;

    insert into eb.wa_envios (contact_id, visitor_id, telefone, email, regua, passo, ref, tipo, template, categoria, status, motivo, modo, custo, is_test)
    values (a.contact_id, eb.visitante_de(a.contact_id), v_tel, a.email, 'acompanhamento', v_passo, a.id::text, v_tipo, t.chave, t.categoria,
            v_status, v_motivo, v_modo,
            case when v_tipo = 'template' and v_status <> 'pulado'
                 then eb.cfg(case when t.categoria = 'marketing' then 'wa_custo_marketing' else 'wa_custo_utilidade' end)::numeric else 0 end, a.is_test)
    on conflict (contact_id, regua, ref, passo) do nothing returning id into v_id;
    continue when v_id is null or v_motivo is not null;

    v_nome := eb.primeiro_nome(coalesce(a.cnome, eb.acomp_ficha(a.contact_id, a.email)->>'nome'));
    v_vals := array(select case x when 'nome' then v_nome when 'dia' then v_n::text else '' end from unnest(t.vars) with ordinality u(x, i) order by i);
    if v_tipo = 'template' then
      v_msgs := jsonb_build_array(eb.wa_template_json(t, v_vals, null, v_id));
    elsif a.status = 'aguardando' then
      v_msgs := eb.wa_sessao_json(t, v_vals, null, v_id);   -- boas-vindas com a conversa aberta: o mesmo texto, de graça
    else
      v_chave := case v_n when 4 then 'dia4' when 7 then 'dia7' else 'checkin' end;
      v_txt := eb.acomp_textos(v_chave, (select x from eb.acompanhamento x where x.id = a.id), v_n, p_agora);
      v_msgs := jsonb_build_array(jsonb_build_object('type', 'text', 'text', jsonb_build_object('preview_url', false, 'body', coalesce(v_txt[1], eb.wa_render(t.corpo, v_vals)))));
    end if;
    update eb.wa_envios set payload = jsonb_build_object('mensagens', v_msgs, 'vals', to_jsonb(v_vals)) where id = v_id;
    if a.status = 'ativo' then update eb.acompanhamento set dia = v_n, atualizado_em = now() where id = a.id and dia < v_n; end if;
    insert into eb.acomp_log (acompanhamento_id, telefone, direcao, tipo, ramo, quem, texto, envio_id, criado_em)
    values (a.id, v_tel, 'out', 'texto', v_passo, 'robo',
            left(case when v_tipo = 'template' then eb.wa_render(t.corpo, v_vals) else coalesce(v_msgs->0->'text'->>'body', eb.wa_render(t.corpo, v_vals)) end, 1000), v_id, p_agora);
    ev := eb.wa_evento('wa_env_' || v_id, a.contact_id, null, 'wa_scheduled',
            jsonb_build_object('regua', 'acompanhamento', 'passo', v_passo, 'template', t.chave, 'tipo', v_tipo, 'modo', v_modo, 'envio_id', v_id, 'dia', v_n));
    if ev is not null then v_ph := v_ph || ev; end if;
    -- (23/12) lembrete do dia (não a boas-vindas): acomp_lembrete {dia, canal sessao|template}
    if a.status = 'ativo' then
      ev := eb.wa_evento('acomp_lembrete_' || v_id, a.contact_id, null, 'acomp_lembrete', jsonb_build_object('dia', v_n, 'canal', v_tipo, 'envio_id', v_id));
      if ev is not null then v_ph := v_ph || ev; end if;
    end if;
    v_cont := v_cont + 1;
    v_ret := v_ret || jsonb_build_object(
      'envio_id', v_id, 'contact_id', a.contact_id, 'modo', v_modo, 'enviar', v_status = 'pendente', 'so_email', false,
      'espelho', eb.wa_espelho(a.contact_id, a.email), 'telefone', v_tel, 'nome', v_nome, 'texto', eb.wa_render(t.corpo, v_vals),
      'regua', 'acompanhamento', 'passo', v_passo, 'variante', null, 'tipo', v_tipo, 'template', t.chave, 'categoria', t.categoria,
      'mensagens', v_msgs, 'email', null);
  end loop;
  return jsonb_build_object('ok', true, 'modo', v_modo, 'envios', v_ret, 'posthog', eb.posthog_lote(v_ph));
end $$;

-- ============================================================
-- FUNÇÕES DA 001/003 SOBRESCRITAS AQUI (cópia de 22/12 + as mudanças marcadas "(005)")
-- ============================================================
-- (001) eb.produto_slug: o nome do produto novo ("Acelerador Bumbum Cheio") contém "acelerador" e cairia no Sob Medida pelo nome
-- (só acontece se a Cakto mandar o produto sem o id cadastrado em eb.produtos): "bumbum cheio" / "acompanhamento com a bia" → 'acomp'
create or replace function eb.produto_slug(p jsonb) returns text language sql stable as $$
  select coalesce((select slug from eb.produtos where produto_cakto = eb.txt(p->'id', 80)),
    case
      when n ~ '(bumbum cheio|acompanhamento com a bia)' then 'acomp'   -- (005) antes do 'acelerador'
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

-- A 003 continua intocada. ATENÇÃO: reaplicar a 003 depois desta migração volta as versões antigas → sempre reaplicar a 005 depois
-- da 001–004. E qualquer mudança futura nestas funções na 003 precisa ser repetida aqui (ou esta cópia apaga a mudança).
-- Tudo inerte enquanto acomp_desde estiver vazio, os passos `acompanhamento` desligados e não houver linha em eb.acompanhamento:
--   eb.preco_var   + acomp_preco / acomp_preco_down (número sem "R$ ", para o eb_acomp_oferta)
--   eb.wa_destino  + oferta downsell_acompanhamento → <site>/anamnese/?e=<email>&etapa=downsell (+ UTMs/src/sck como as outras)
--   eb.wa_tem      + pelo conteúdo do pedido (eb.slugs_conteudo): 'acomp' conta como acompanhamento, acelerador, barriga e véspera (ja_tem)
--   eb.regua_tick  + chama eb.acomp_tick no início da rodada (lembretes no mesmo lote, antes do marketing; 1 mensagem por pessoa por rodada)
--                  + downsell_ficha: enquanto acomp_vendendo, oferta do acompanhamento (product acomp/acompanhamento/bia) vista na ficha depois
--                    de acomp_desde → produto 'acompanhamento' → template eb_acomp_oferta (só e-mail até liberado = true) e link
--                    downsell_acompanhamento; no máximo 1x na vida por pessoa; quem já tem o acompanhamento é pulado (ja_tem).
--                    acelerador/barriga (site antigo) seguem com o downsell deles
--                  + teto/espaçamento de marketing não contam a régua 'acompanhamento'
--   eb.wa_entrada  + aluna do acompanhamento (aguardando/ativo, sem wa_humano; mensagem sem payload ou com payload acomp_*): nenhuma resposta
--                    automática, repassar = true e devolve `acomp: {telefone, tipo, texto, payload, wamid}` (classificador → eb.acomp_decidir)
--                  + (23/12) BOTÃO "Não quero receber" de outra régua: só o optout de marketing, com a resposta de sempre (não vai ao robô).
--                    parar/pare/stop/sair DIGITADO pela aluna aguardando/ativa: optout de marketing + lembretes = false + vai ao robô
--                    (ramo 'parar' → parar_lembretes). Concluída ou sem acompanhamento: o "sair" de sempre

create or replace function eb.preco_var(p_nome text) returns text language sql stable as $$
  select case p_nome
    when 'preco_cheio' then eb.reais(eb.front_preco())
    when 'preco_metade' then eb.reais(eb.front_preco(true))
    when 'dupla_de' then eb.reais(eb.preco('lisinho') + eb.preco('cadeira'))
    when 'kit5_de' then eb.reais(eb.preco('sob_medida') + eb.preco('barriga') + eb.preco('shot') + eb.preco('cadeira') + eb.preco('lisinho'))
    when 'kit6_de' then eb.reais(eb.preco('sob_medida') + eb.preco('barriga') + eb.preco('shot') + eb.preco('cadeira') + eb.preco('lisinho') + eb.preco('vespera'))
    -- (005) acompanhamento: número sem "R$ " (o template eb_acomp_oferta já escreve "R$ {{2}}"); chaves acomp_preco / acomp_preco_down
    when 'acomp_preco' then replace(eb.reais(coalesce(nullif(eb.cfg('acomp_preco'), '')::numeric, 97)), 'R$ ', '')
    when 'acomp_preco_down' then replace(eb.reais(coalesce(nullif(eb.cfg('acomp_preco_down'), '')::numeric, 47)), 'R$ ', '')
    else case when p_nome in ('preco_lisinho', 'preco_cadeira', 'preco_shot', 'preco_vespera', 'preco_dupla', 'preco_sob_medida', 'preco_barriga', 'preco_kit')
              then eb.reais(eb.preco(substr(p_nome, 7))) end
  end
$$;

create or replace function eb.wa_destino(p_oferta text, p_contact bigint, p_visitor text, p_nome text, p_email text, p_tel text,
                                         p_regua text, p_passo text, p_ref text, p_variante text default null, p_canal text default 'whatsapp')
returns text language plpgsql stable as $$
declare v eb.visitors; base text; q text := '';
        v_src text := case when p_canal = 'email' then 'em_' else 'wa_' end || p_regua || '_' || p_passo || coalesce('.' || p_variante, '');
        nac text := case when p_tel ~ '^55[0-9]{10,11}$' then substr(p_tel, 3) end; v_tpl text;
begin
  select * into v from eb.visitors where visitor_id = coalesce(p_visitor, eb.visitante_de(p_contact));
  -- template do passo (versão B = chave || 'b'); na conversa o "passo" é o gatilho da resposta
  select ps.template || case when p_variante = 'B' then 'b' else '' end into v_tpl from eb.wa_passos ps where ps.regua = p_regua and ps.passo = p_passo;
  v_tpl := coalesce(v_tpl, p_passo);
  base := case p_oferta
    when 'cheio'      then eb.front_link(false, p_contact)   -- oferta do front em eb.config (front_oferta; braço 47: front_oferta_47)
    when 'metade'     then eb.front_link(true, p_contact)
    when 'metade_shot'then eb.front_link(true, p_contact)
    when 'metade_lisinho' then eb.front_link(true, p_contact)
    when 'dupla'      then 'https://pay.cakto.com.br/34bzue3'
    when 'sob_medida' then 'https://pay.cakto.com.br/46iuyhf'
    when 'downsell'   then 'https://pay.cakto.com.br/p6iomc3'
    when 'downsell_acelerador' then 'https://pay.cakto.com.br/p6iomc3'   -- downsell da ficha (004): Sob Medida R$ 33,50
    when 'downsell_barriga'    then 'https://pay.cakto.com.br/s6k6bqr'   -- Barriga de Biquíni R$ 33,50
    -- (005) tela do downsell do acompanhamento (R$ 47): na ficha ou, com o upsell só com o vídeo ligado (006), na página do vídeo
    when 'downsell_acompanhamento' then eb.cfg('site_url') || case when eb.vsl_desde() is null then '/anamnese/' else '/upsell/' end
    when 'anamnese'   then eb.cfg('site_url') || case when eb.vsl_desde() is null then '/anamnese/' else '/upsell/' end
    when 'video'      then eb.cfg('site_url') || '/upsell/'                          -- (006) o vídeo do upsell
    when 'bia_up'     then 'https://pay.cakto.com.br/' || eb.cfg('acomp_oferta_up')     -- (006) Pix/cartão da Bia que não passou: checkout da oferta dela
    when 'bia_down'   then 'https://pay.cakto.com.br/' || eb.cfg('acomp_oferta_down')
    when 'barriga'    then 'https://pay.cakto.com.br/34vuznk'
    when 'kit'        then 'https://pay.cakto.com.br/e4ht2y3'
    when 'upsell_chat'then eb.cfg('site_url') || '/upsell/'
    when 'app'        then eb.cfg('app_url')
  end;
  if base is null then return null; end if;
  if p_oferta = 'app' then
    q := case when p_ref ~ '^[A-Za-z0-9]{4,40}$' then 't=' || p_ref else 'email=' || eb.urlenc(p_email) end;
  elsif p_oferta = 'upsell_chat' then
    q := 'email=' || eb.urlenc(p_email);
  elsif p_oferta in ('anamnese', 'video') then   -- ficha / vídeo: e-mail (acha a compra) + pedido
    q := concat_ws('&', 'e=' || eb.urlenc(p_email), case when p_ref ~ '^[A-Za-z0-9-]{4,80}$' then 't=' || p_ref end);
  elsif p_oferta = 'downsell_acompanhamento' then   -- (005) mesma página da ficha, direto na tela do downsell (o site lê etapa=downsell)
    q := concat_ws('&', case when p_email is not null then 'e=' || eb.urlenc(p_email) end, 'etapa=downsell');
  else
    -- Cakto: dados pré-preenchidos (central de ajuda, art. 61)
    q := concat_ws('&',
      case when p_nome is not null then 'name=' || eb.urlenc(p_nome) end,
      case when p_email is not null then 'email=' || eb.urlenc(p_email) end,
      case when nac is not null then 'phone=' || nac end);
  end if;
  -- Quem veio de anúncio/origem conhecida mantém as UTMs originais (Utmify credita o criativo) e a recuperação fica em src.
  -- Quem não tem UTM (orgânico/direto) ganha UTMs completas da recuperação: source=whatsapp, medium=recuperacao, campaign=<régua>,
  -- content=<template>[.A|.B], term=<passo>. Em qualquer caso, src=wa_<régua>_<passo>[.A|.B] (e-mail: em_…) e sck=<visitor_id> vão junto.
  if coalesce(v.lt_source, v.ft_source) is not null then
    q := concat_ws('&', nullif(q, ''),
      'utm_source=' || eb.urlenc(coalesce(v.lt_source, v.ft_source)),
      case when coalesce(v.lt_campaign, v.ft_campaign) is not null then 'utm_campaign=' || eb.urlenc(coalesce(v.lt_campaign, v.ft_campaign)) end,
      case when coalesce(v.lt_medium, v.ft_medium) is not null then 'utm_medium=' || eb.urlenc(coalesce(v.lt_medium, v.ft_medium)) end,
      case when coalesce(v.lt_content, v.ft_content) is not null then 'utm_content=' || eb.urlenc(coalesce(v.lt_content, v.ft_content)) end,
      case when coalesce(v.lt_term, v.ft_term) is not null then 'utm_term=' || eb.urlenc(coalesce(v.lt_term, v.ft_term)) end);
  else
    q := concat_ws('&', nullif(q, ''), 'utm_source=' || case when p_canal = 'email' then 'email' else 'whatsapp' end, 'utm_medium=recuperacao', 'utm_campaign=' || eb.urlenc(p_regua),
      'utm_content=' || eb.urlenc(v_tpl || coalesce('.' || p_variante, '')), 'utm_term=' || eb.urlenc(p_passo));
  end if;
  q := concat_ws('&', nullif(q, ''), 'src=' || eb.urlenc(v_src), case when v.visitor_id is not null then 'sck=' || v.visitor_id end);
  return base || case when base like '%?%' then '&' else '?' end || q;
end $$;

-- (005) o que o pedido dá em conteúdo (eb.slugs_conteudo): quem comprou o upsell do acompanhamento ('acomp') já tem o acelerador (Sob Medida),
-- a barriga e a véspera → a régua não oferece esses de novo (ja_tem). 'acompanhamento' na lista = upsell ou downsell do acompanhamento.
create or replace function eb.wa_tem(p_contact bigint, p_email text, p_produtos text[]) returns boolean language sql stable as $$
  select exists (select 1 from eb.orders o where o.status = 'paid'
                 and eb.slugs_conteudo(o.produto) && p_produtos
                 and (o.contact_id = p_contact or (p_email is not null and o.email = p_email)))
$$;

-- (006, 27/12) hora do e-mail que vem depois do WhatsApp: p_atraso depois, dentro das 08–22h (até 1 h de atraso nas reações na hora, a qualquer
-- hora). Se a oferta/o Pix vence antes disso, adianta para p_margem antes do vencimento; null = não cabe mais (o e-mail não sai: os dois nunca vão juntos).
create or replace function eb.email_quando(p_agora timestamptz, p_atraso interval, p_reacao boolean, p_vence timestamptz, p_margem interval)
returns timestamptz language plpgsql stable as $$
declare v timestamptz := case when p_reacao and p_atraso <= interval '1 hour' then p_agora + p_atraso else eb.wa_na_janela(p_agora + p_atraso) end;
begin
  if p_vence is null or v <= p_vence - p_margem then return v; end if;
  v := least(p_agora + p_atraso, p_vence - p_margem);
  if v < p_agora + interval '15 minutes' then v := least(p_agora + interval '15 minutes', p_vence - interval '10 minutes'); end if;
  if v < p_agora + interval '5 minutes' and p_agora + interval '5 minutes' < p_vence then v := p_agora + interval '5 minutes'; end if;   -- nunca no mesmo horário
  return case when v > p_agora then v end;
end $$;

-- (006, 27/12) ela já comprou o que esta mensagem vende? Não compradora: o front; compradora: a oferta do link
create or replace function eb.wa_ja_comprou(p_contact bigint, p_email text, p_regua text, p_oferta text) returns boolean language sql stable as $$
  select case
    when p_regua in ('pix', 'cartao', 'abandono', 'lead', 'clique') then eb.wa_compradora(p_contact, p_email)
    when p_oferta in ('video', 'bia_up', 'bia_down', 'downsell_acompanhamento') then eb.wa_tem(p_contact, p_email, '{acompanhamento}')
    when p_oferta = 'dupla' then eb.wa_tem(p_contact, p_email, '{dupla,combo}')
         or (eb.wa_tem(p_contact, p_email, '{lisinho}') and eb.wa_tem(p_contact, p_email, '{cadeira}'))
    when p_oferta in ('barriga', 'downsell_barriga') then eb.wa_tem(p_contact, p_email, '{barriga,combo}')
    when p_oferta in ('sob_medida', 'downsell', 'downsell_acelerador', 'upsell_chat') then eb.wa_tem(p_contact, p_email, '{acelerador,combo}')
    when p_oferta = 'kit' then eb.wa_tem(p_contact, p_email, '{acelerador,barriga,combo}')
    else false end
$$;

create or replace function eb.regua_tick(p_agora timestamptz default now(), p_limite int default 200)
returns jsonb language plpgsql set jit = off as $$   -- jit custa mais do que ajuda nesta consulta (7,7 s de 11 s com 6 mil compradoras)
declare
  v_modo text := eb.cfg('wa_modo');
  i record; ps eb.wa_passos; t eb.wa_textos; t2 eb.wa_textos; nx eb.wa_passos;
  v_due timestamptz; v_due_nx timestamptz; v_var text; v_grupo text; v_motivo text; v_tipo text; v_status text; v_id bigint;
  v_oferta text; v_vence timestamptz; v_link text; v_vals text[]; v_msgs jsonb; v_ret jsonb := '[]'::jsonb;
  v_ph jsonb := '[]'::jsonb; ev jsonb; v_custo numeric; v_teto int; v_usados int; v_nome text; v_dor eb.dor_textos;
  v_tel text; v_email_ok boolean; v_n int := 0; v_feitos bigint[] := '{}'; v_ctx text; v_destino text; v_url text;
  v_janela boolean; r eb.wa_respostas; v_em jsonb; v_elink text; v_eof text;
  v_wa boolean; v_email_em timestamptz; w2 eb.wa_envios; v_quem text; v_vence2 timestamptz; v_conv int := 0; v_ac jsonb;
  -- (006, 27/12) upsell só com o vídeo: null = desligado, tudo abaixo segue como antes
  v_vsl timestamptz := eb.vsl_desde(); v_anam timestamptz := eb.anamnese_desde(); v_pixexp timestamptz; v_em_perdido boolean;
  -- desligou o vídeo há menos de 3 dias: quem comprou até lá ainda recebe o acesso pela régua `acesso`
  v_ult jsonb := nullif(eb.cfg('upsell_vsl_ultimo'), '')::jsonb; v_ate timestamptz := (v_ult->>'ate')::timestamptz;
  v_ini timestamptz := coalesce(v_vsl, case when v_ate > p_agora - interval '3 days' then (v_ult->>'desde')::timestamptz end);
  -- barreiras que são SÓ do WhatsApp: com o vídeo ligado, o passo sai por e-mail (o e-mail vai sempre)
  c_so_wa constant text[] := '{suprimido,telefone_invalido,sem_telefone,conversa_aberta,ja_tocou,espacamento,teto}';
begin
  if v_modo not in ('dry_run', 'teste', 'producao') then return jsonb_build_object('ok', true, 'modo', v_modo, 'envios', '[]'::jsonb); end if;
  if eb.migrando() then return jsonb_build_object('ok', true, 'migrando', true, 'envios', '[]'::jsonb); end if;
  if not pg_try_advisory_xact_lock(733003) then return jsonb_build_object('ok', true, 'ocupado', true, 'envios', '[]'::jsonb); end if;

  -- envio reservado que nunca recebeu resultado (n8n caiu entre o tick e o envio): vira falha visível, não fica pendente para sempre
  with x as (update eb.wa_envios set status = 'falhou', custo = 0, erro = 'sem_resultado (n8n não devolveu o envio em 15 min)',
                    email_status = case when tipo = 'email' and email_status = 'pendente' then 'falhou' else email_status end,
                    email_em = case when email_status = 'agendado' then p_agora else email_em end   -- WhatsApp não saiu: o e-mail agendado vai já
             where status = 'pendente' and criado_em < p_agora - interval '15 minutes' and modo <> 'dry_run' returning id)
  select count(*) into v_n from x;
  if v_n > 0 then perform eb.alerta('whatsapp', 'envio_sem_resultado', v_n || ' envio(s) reservado(s) sem resultado há mais de 15 min: conferir o workflow da régua.', 'critico'); end if;
  v_n := 0;

  -- Acompanhamento com a Bia (005): os lembretes do dia (no horário dela, essenciais) saem ANTES de tudo, no mesmo lote e no mesmo
  -- formato dos envios da régua (o workflow da régua não muda). Com os passos `acompanhamento` desligados, não faz nada.
  if to_regprocedure('eb.acomp_tick(timestamp with time zone, integer)') is not null then
    v_ac := eb.acomp_tick(p_agora, p_limite);
    v_ret := v_ret || coalesce(v_ac->'envios', '[]'::jsonb);
    v_ph := v_ph || coalesce(v_ac->'posthog'->'batch', '[]'::jsonb);
    v_n := v_n + jsonb_array_length(coalesce(v_ac->'envios', '[]'::jsonb));
    v_feitos := v_feitos || coalesce(array(select (x->>'contact_id')::bigint from jsonb_array_elements(coalesce(v_ac->'envios', '[]'::jsonb)) x
                                           where x->>'contact_id' is not null), '{}');   -- 1 mensagem por pessoa por rodada vale aqui também
  end if;

  for i in
    with a as (   -- A: não comprou o front (últimos 4 dias)
      select o.contact_id, o.telefone, o.email, o.nome, o.visitor_id,
             case when o.status = 'refused' then 'cartao' else 'pix' end regua, o.order_id ref, o.criado_em t0, o.is_test,
             o.order_id pedido, coalesce(o.produto_nome, 'Efeito Biquíni') produto, o.pix_code, o.status
      from eb.orders o
      where o.produto = 'front' and coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump')
        and o.criado_em > p_agora - interval '4 days'
        and ((o.metodo = 'pix' and o.status in ('waiting_payment', 'canceled', 'expired')) or o.status = 'refused')
      union all
      select ab.contact_id, ab.telefone, ab.email, ab.nome, ab.visitor_id, 'abandono', ab.id, ab.criado_em, ab.is_test,
             null, null, null, null
      from eb.checkout_abandonments ab where ab.produto = 'front' and ab.criado_em > p_agora - interval '4 days'
      union all
      select f.contact_id, f.telefone, f.email, f.nome, f.visitor_id,
             case when f.payload->>'source' = 'compra' then 'abandono' else 'lead' end, 'form_' || f.id, f.recebido_em,
             eb.is_test_email(f.email), null, null, null, null
      from eb.forms f where f.tipo = 'lead' and f.recebido_em > p_agora - interval '4 days'
    ),
    -- Pix pendente / cartão recusado têm prioridade sobre abandono e lead: a Cakto manda checkout_abandonment logo depois do Pix gerado
    a0 as (select distinct on (contact_id) * from a where contact_id is not null order by contact_id, (regua in ('pix', 'cartao')) desc, t0 desc),
    -- mesma régua repetida em 24 h (2º Pix, abandono da Cakto depois da janela do site) continua a instância anterior:
    -- ref/t0 do 1º gatilho, dados (pedido, Pix, status) do mais novo
    a1 as (select a0.contact_id, a0.telefone, a0.email, a0.nome, a0.visitor_id, a0.regua, f.ref, f.t0, a0.is_test, a0.pedido, a0.produto, a0.pix_code, a0.status
           from a0 cross join lateral (select a.ref, a.t0 from a where a.contact_id = a0.contact_id and a.regua = a0.regua
                                         and a.t0 > a0.t0 - interval '24 hours' order by a.t0 limit 1) f),
    b as (   -- B: compradora (front pago, sem reembolso)
      -- ficha obrigatória (compra depois do corte): a régua da compra só começa quando a ficha chega, e conta os dias a partir dela
      -- (006) com o vídeo ligado não há ficha a esperar: conta da compra; quem comprou antes do corte e ficou sem ficha conta do corte (é quando recebe o acesso)
      select o.contact_id, o.telefone, o.email, o.nome, o.visitor_id, 'compra' regua, o.order_id ref,
             case when coalesce(o.pago_em, o.criado_em) >= v_vsl then coalesce(o.pago_em, o.criado_em)
                  else coalesce(fx.em, case when v_vsl is not null and coalesce(o.pago_em, o.criado_em) >= v_anam
                                             and coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump') then v_vsl end,
                                coalesce(o.pago_em, o.criado_em)) end t0,
             o.is_test, o.order_id pedido, coalesce(o.produto_nome, 'Efeito Biquíni') produto, null::text pix_code, o.status
      from eb.orders o
      left join lateral (select min(f.recebido_em) em from eb.forms f
                         where eb.anamnese_desde() is not null and coalesce(o.pago_em, o.criado_em) >= eb.anamnese_desde()
                           and coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump')
                           and f.tipo = 'anamnese' and (f.contact_id = o.contact_id or lower(f.email) = o.email or f.payload->>'pedido' = o.order_id)) fx on true
      where o.produto = 'front' and o.status = 'paid' and o.contact_id is not null
        and (coalesce(o.pago_em, o.criado_em) > p_agora - interval '23 days'
             or (coalesce(o.pago_em, o.criado_em) >= v_anam and coalesce(o.pago_em, o.criado_em) < v_vsl and v_vsl > p_agora - interval '23 days'))   -- presa na ficha: os 21 dias contam do corte
        and (fx.em is not null or v_vsl is not null or eb.anamnese_desde() is null or coalesce(o.pago_em, o.criado_em) < eb.anamnese_desde()
             or eb.vsl_passou(coalesce(o.pago_em, o.criado_em))
             or coalesce(o.offer_type, 'main') in ('upsell', 'downsell', 'orderbump'))
      union all   -- recusou o downsell no chat (hoje)
      select distinct on (c.contact_id) c.contact_id, null, null, null, e.visitor_id, 'downsell', e.event_id, e.ts, false, null, null, null, null
      from eb.events e join eb.contact_visitors c using (visitor_id)
      where e.name = 'chat_leave' and e.props->>'resultado' = 'downsell_recusou' and e.ts > p_agora - interval '1 day'
      union all   -- pediu reembolso
      select o.contact_id, o.telefone, o.email, o.nome, o.visitor_id, 'reembolso', o.order_id, oe.recebido_em, o.is_test, o.order_id, null, null, o.status
      from eb.orders o join lateral (select min(recebido_em) recebido_em from eb.order_events x
                                     where x.order_id = o.order_id and x.evento = 'refund_requested') oe on oe.recebido_em is not null
      where o.produto = 'front' and oe.recebido_em > p_agora - interval '2 days' and o.contact_id is not null
      -- ---- ficha de anamnese obrigatória (004, 21/12); eb.anamnese_desde() = null enquanto a ficha estiver desligada ----
      union all   -- ficha: front pago depois do corte → convite + lembretes até ela enviar a ficha
      select o.contact_id, o.telefone, o.email, o.nome, o.visitor_id, 'ficha', o.order_id, coalesce(o.pago_em, o.criado_em), o.is_test,
             o.order_id, coalesce(o.produto_nome, 'Efeito Biquíni'), null, o.status
      from eb.orders o
      where eb.anamnese_desde() is not null and o.produto = 'front' and coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump')
        and o.status = 'paid' and coalesce(o.pago_em, o.criado_em) >= eb.anamnese_desde()
        and coalesce(o.pago_em, o.criado_em) > p_agora - interval '5 days' and o.contact_id is not null
        and not eb.vsl_passou(coalesce(o.pago_em, o.criado_em))   -- comprou com o vídeo ligado: não é cobrada pela ficha
      union all   -- liberado: a ficha chegou e a compra era obrigada a ter ficha → acesso liberado (WhatsApp eb_acesso + e-mail), 1x por pedido.
                  -- Vai para o contato da COMPRA (casa pelo contato, e-mail ou pedido do link: ficha enviada com outro e-mail também libera)
      select * from (
        select distinct on (fo.order_id) fo.contact_id, fo.telefone, fo.email, fo.nome, coalesce(fo.visitor_id, f.visitor_id), 'liberado', fo.order_id,
               f.recebido_em, fo.is_test, fo.order_id, null::text, null::text, null::text
        from eb.forms f
        join lateral (select o.* from eb.orders o
                      where (o.order_id = f.payload->>'pedido' or o.contact_id = f.contact_id or o.email = lower(f.email))
                        and o.produto = 'front' and o.status = 'paid' and coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump')
                        and coalesce(o.pago_em, o.criado_em) >= eb.anamnese_desde() and o.contact_id is not null
                      order by (o.order_id = f.payload->>'pedido') desc nulls last, o.pago_em desc nulls last limit 1) fo on true
        where eb.anamnese_desde() is not null and f.tipo = 'anamnese' and f.recebido_em > p_agora - interval '2 days'
        order by fo.order_id, f.recebido_em) lb
      union all   -- convite: comprou antes do corte (não é bloqueada); 1 convite por pessoa nos 3 dias depois de ligar
      select * from (
        select distinct on (o.contact_id) o.contact_id, o.telefone, o.email, o.nome, o.visitor_id, 'convite', o.order_id, eb.anamnese_desde(), o.is_test,
               o.order_id, null::text, null::text, o.status
        from eb.orders o
        where eb.anamnese_desde() is not null and p_agora < eb.anamnese_desde() + interval '3 days'
          and o.produto = 'front' and coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump') and o.status = 'paid'
          and coalesce(o.pago_em, o.criado_em) < eb.anamnese_desde() and o.contact_id is not null
        order by o.contact_id, o.pago_em desc nulls last) cv
      union all   -- viu a oferta do complemento na ficha (R$ 67 e/ou o downsell) e não comprou (hoje): produto em `produto`
      select * from (   -- 1 por pessoa por dia (ref = contato + dia), produto da última oferta vista; quem comprou sai por ja_tem
        -- (005, DIA DO LANÇAMENTO) a partir de eb.acomp_desde() a oferta da ficha é o acompanhamento (R$ 97 → downsell R$ 47): a oferta
        -- vista com product acomp/acompanhamento/bia vira 'acompanhamento' → template eb_acomp_oferta e link downsell_acompanhamento.
        -- (23/12) SÓ esses: acelerador/barriga (Sob Medida / Barriga do site antigo, cache) seguem com o downsell deles, nunca o do acompanhamento.
        select distinct on (c.contact_id) c.contact_id, null::text, null::text, null::text, e.visitor_id, 'downsell_ficha',
               'dsf_' || c.contact_id || '_' || eb.local(e.ts)::date, e.ts, false, null::text,
               case when e.props->>'product' in ('acomp', 'acompanhamento', 'bia') then 'acompanhamento' else e.props->>'product' end,
               null::text, null::text
        from eb.events e join eb.contact_visitors c using (visitor_id)
        where e.name in ('upsell_offer_view', 'downsell_offer_view') and (e.props->>'page' = 'anamnese' or e.props->>'fluxo' = 'vsl')   -- (006) página do vídeo
          and e.props->>'product' in ('acelerador', 'barriga', 'acompanhamento', 'bia', 'acomp')   -- o site manda 'acomp' na oferta nova
          and (v_vsl is null or e.props->>'product' not in ('acelerador', 'barriga'))   -- (006) o downsell dos produtos antigos saiu
          -- oferta nova só enquanto estiver à venda (acomp_vendendo) e vista depois do lançamento; as antigas (acelerador/barriga) como sempre
          and (e.props->>'product' in ('acelerador', 'barriga') or (eb.acomp_vendendo() and eb.acomp_desde() is not null and e.ts >= eb.acomp_desde()))
          -- (005) eb_acomp_oferta no máximo 1x na vida por pessoa (o site repete o upsell_offer_view a cada visita/recarga)
          and not (e.props->>'product' in ('acomp', 'acompanhamento', 'bia')
                   and exists (select 1 from eb.wa_envios w where w.contact_id = c.contact_id and w.regua = 'downsell_ficha'
                               and w.template in ('eb_acomp_oferta', 'eb_v2_acomp_oferta') and w.status <> 'pulado'))
          and e.ts > p_agora - interval '1 day'
        order by c.contact_id, e.ts desc) dsf
      -- ---- upsell só com o vídeo (006, 27/12); v_vsl = null enquanto estiver desligado ----
      union all   -- acesso: e-mail eb.vsl_min() min depois da compra (todas) + quem comprou com a ficha obrigatória e nunca recebeu o acesso
      select * from (
        select distinct on (o.contact_id, o.email) o.contact_id, o.telefone, o.email, o.nome, o.visitor_id, 'acesso', o.order_id,   -- e-mail diferente (o 1º saiu errado) recebe também
               greatest(coalesce(o.pago_em, o.criado_em), v_ini - make_interval(mins => eb.vsl_min())), o.is_test,
               o.order_id, coalesce(o.produto_nome, 'Efeito Biquíni'), null::text, o.status
        from eb.orders o
        where v_ini is not null and o.produto = 'front' and o.status = 'paid' and o.contact_id is not null
          and (v_vsl is not null or coalesce(o.pago_em, o.criado_em) <= v_ate)
          and coalesce(o.pago_em, o.criado_em) >= least(v_anam, v_ini) and p_agora < greatest(coalesce(o.pago_em, o.criado_em), v_ini) + interval '3 days'
          and not (coalesce(o.pago_em, o.criado_em) >= v_ini and coalesce(o.acesso_enviado_em > coalesce(o.pago_em, o.criado_em) + interval '2 days', false))   -- achada tarde: já saiu na hora
          and (coalesce(o.pago_em, o.criado_em) >= v_ini   -- depois do corte: todo front (eb.acesso_pela_ficha segura todos); antes: só quem ficou presa na ficha
               or (coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump')
                   and not exists (select 1 from eb.wa_envios w where w.regua = 'liberado' and (w.ref = o.order_id or w.contact_id = o.contact_id) and w.status <> 'pulado'
                                     and (w.status <> 'falhou' or w.email_status = 'enviado'))))
        order by o.contact_id, o.email, coalesce(o.pago_em, o.criado_em)) ac
      union all   -- vídeo: comprou e não abriu a página do vídeo
      select * from (
        select distinct on (o.contact_id) o.contact_id, o.telefone, o.email, o.nome, o.visitor_id, 'video', o.order_id, coalesce(o.pago_em, o.criado_em), o.is_test,
               o.order_id, coalesce(o.produto_nome, 'Efeito Biquíni'), null::text, o.status
        from eb.orders o
        where v_vsl is not null and o.produto = 'front' and o.status = 'paid' and o.contact_id is not null
          and coalesce(o.pago_em, o.criado_em) >= v_vsl and coalesce(o.pago_em, o.criado_em) > p_agora - interval '1 day'
        order by o.contact_id, coalesce(o.pago_em, o.criado_em)) vd
      union all   -- Bia: Pix gerado e não pago / cartão recusado na oferta do acompanhamento (o pedido mais novo dela)
      select * from (
        select distinct on (o.contact_id, o.status = 'refused') o.contact_id, o.telefone, o.email, o.nome, o.visitor_id,
               case when o.status = 'refused' then 'bia_cartao' else 'bia_pix' end, o.order_id, o.criado_em, o.is_test,
               o.order_id, coalesce(o.produto_nome, 'Acelerador Bumbum Cheio'), o.pix_code, o.status
        from eb.orders o
        where v_vsl is not null and eb.acomp_oferta(o.oferta_id) and o.contact_id is not null
          and o.criado_em >= v_vsl and o.criado_em > p_agora - interval '1 day'
          and ((o.metodo = 'pix' and o.status in ('waiting_payment', 'canceled', 'expired')) or o.status = 'refused')
        order by o.contact_id, o.status = 'refused', o.criado_em desc) bp
    ),
    cl as (   -- clicou no link de checkout da régua e não comprou: passo extra (independente da régua principal: 1 pessoa pode estar aqui e em pix/abandono)
      select l.contact_id, null::text telefone, null::text email, null::text nome, e.visitor_id, 'clique'::text regua, 'clk_' || l.id ref,
             l.primeiro_clique t0, e.is_test, null::text pedido, null::text produto, null::text pix_code, null::text status
      from eb.wa_links l join eb.wa_envios e on e.id = l.envio_id
      where l.canal = 'whatsapp' and l.oferta in ('cheio', 'metade', 'metade_shot', 'metade_lisinho') and l.primeiro_clique > p_agora - interval '2 days'
        and l.contact_id is not null and l.contact_id > 0
    ),
    todos as (
      select a1.*, false compradora from a1 where not eb.wa_compradora(a1.contact_id, a1.email)
      union all select b.*, true from b
      union all select cl.*, false from cl where not eb.wa_compradora(cl.contact_id, null)
    )
    select x.*, coalesce(eb.fone_wa(x.telefone), c.telefone) tel, coalesce(x.email, c.email) mail,
           coalesce(x.nome, c.nome, (select q.nome from eb.contact_visitors cv join eb.quiz q using (visitor_id)
                                     where cv.contact_id = x.contact_id and q.nome is not null order by q.atualizado_em desc limit 1)) quem,
           coalesce(x.visitor_id, eb.visitante_de(x.contact_id)) vid
    from todos x join eb.contacts c using (contact_id)
    order by (x.regua in ('liberado', 'acesso')) desc, (x.regua = 'convite'), x.t0   -- acesso primeiro; convite das antigas por último (não atrasa compra nova)
  loop
    exit when v_n >= p_limite;
    continue when i.contact_id = any (v_feitos);   -- 1 mensagem por pessoa por rodada (passos pulados não contam)
    continue when i.regua = 'convite' and (v_conv >= 40 or eb.wa_na_janela(p_agora) > p_agora);   -- convite das antigas: até 40 por rodada, 08–22h
    v_tel := i.tel;
    -- modo / teste
    if v_modo = 'teste' and not eb.fone_teste(v_tel) then continue; end if;
    if i.is_test and not eb.fone_teste(v_tel) then continue; end if;

    -- próximo passo: A (não comprou) é sequencial; B (compradora) tem passos independentes → o 1º que já venceu
    ps := null; v_due := null;
    for nx in select p.* from eb.wa_passos p
              where p.regua = i.regua and p.ativo
                and not exists (select 1 from eb.wa_envios w where w.contact_id = i.contact_id and w.regua = i.regua and w.ref = i.ref and w.passo = p.passo)
                -- (006) comprou o front duas vezes: a mesma mensagem não se repete por causa do 2º pedido (o acesso repete se o e-mail é outro)
                and not (v_ini is not null and i.regua in ('compra', 'video', 'acesso') and exists (
                  select 1 from eb.wa_envios w where w.contact_id = i.contact_id and w.regua = i.regua and w.ref <> i.ref and w.passo = p.passo
                     and w.status not in ('pulado', 'falhou') and w.criado_em > p_agora - interval '45 days'
                     and (i.regua <> 'acesso' or (w.email is not distinct from i.mail and exists (select 1 from eb.orders o where o.order_id = w.ref and o.status = 'paid')))))
              order by p.ordem loop
      -- (006) acesso pelo WhatsApp só quando o e-mail não chegou nela (sem e-mail, e-mail barrado ou envio que falhou)
      continue when nx.regua = 'acesso' and nx.passo = 'a2_whatsapp' and not exists (
        select 1 from eb.wa_envios w where w.contact_id = i.contact_id and w.regua = 'acesso' and w.ref = i.ref and w.passo = 'a1_acesso'
           and (w.motivo in ('sem_email', 'suprimido') or w.email_status = 'falhou' or w.status = 'falhou'));
      -- 2ª tentativa do e-mail de acesso, só quando a 1ª falhou no envio
      continue when nx.regua = 'acesso' and nx.passo = 'a3_email' and not exists (
        select 1 from eb.wa_envios w where w.contact_id = i.contact_id and w.regua = 'acesso' and w.ref = i.ref and w.passo = 'a1_acesso' and w.email_status = 'falhou');
      v_due_nx := eb.wa_passo_due(nx, i.t0, i.contact_id);
      if v_due_nx <= p_agora then ps := nx; v_due := v_due_nx; exit; end if;
      exit when not i.compradora;
    end loop;
    continue when ps.passo is null;
    continue when not ps.ignora_janela and ps.whatsapp and eb.wa_na_janela(p_agora) > p_agora;   -- fora da janela (08–22h): espera; só a 1ª reação a uma ação recente e o downsell saem a qualquer hora

    -- decide: manda (template ou sessão) ou pula, com motivo
    -- sem WhatsApp utilizável (sem número, número inválido, número sem WhatsApp) e com e-mail: o passo sai só por e-mail, na hora
    v_wa := ps.whatsapp;
    if v_wa and ps.email and i.mail is not null
       and (v_tel is null or not eb.fone_valido(v_tel)
            or exists (select 1 from eb.wa_supressao s where s.chave = v_tel and s.canal = 'whatsapp' and s.motivo = 'sem_whatsapp'))
       and not eb.email_suprimido(i.mail, (select x.essencial from eb.wa_textos x where x.chave = ps.template)) then
      v_wa := false;
    end if;
    v_motivo := null; v_tipo := case when v_wa then 'template' else 'email' end; v_oferta := ps.oferta; v_vence := null;
    select * into t from eb.wa_textos where chave = ps.template;
    if t.chave is not null and not t.liberado then
      if t.email_de is not null then select * into t from eb.wa_textos where chave = t.email_de;   -- utilidade ainda não aprovada: usa o template de reserva
      else v_wa := false; v_tipo := 'email'; end if;   -- (006) template novo esperando a Meta, sem reserva: sai só por e-mail
    end if;
    -- (005, DIA DO LANÇAMENTO) downsell da ficha do acompanhamento: template próprio. Enquanto o eb_acomp_oferta não for APPROVED na Meta
    -- (wa_textos.liberado = false), sai SÓ por e-mail, mesmo com o WhatsApp do passo ligado para o eb_downsell_ficha antigo.
    if i.regua = 'downsell_ficha' and i.produto = 'acompanhamento' then
      select * into t from eb.wa_textos where chave = 'eb_acomp_oferta';
      if not coalesce(t.liberado, false) then v_wa := false; v_tipo := 'email'; end if;
    end if;
    v_janela := v_wa and eb.wa_janela_aberta(v_tel, p_agora);   -- só e-mail: janela, toque, teto e espaçamento do WhatsApp não se aplicam

    -- atrasado (só A): o passo seguinte também já venceu → este perdeu o sentido
    if not i.compradora then
      select p.* into nx from eb.wa_passos p where p.regua = i.regua and p.ativo and p.ordem > ps.ordem order by p.ordem limit 1;
      -- (se os dois só vencem juntos porque a janela empurrou ambos para o início do horário, este ainda vale: não é atraso de verdade)
      if nx.passo is not null and eb.wa_passo_due(nx, i.t0, i.contact_id) <= p_agora and eb.wa_passo_due(nx, i.t0, i.contact_id) > v_due then v_motivo := 'atrasado'; end if;
    elsif ps.passo in ('b1_acesso', 'b2_plano') and eb.anamnese_desde() is not null and i.t0 >= eb.anamnese_desde() then
      v_motivo := 'via_ficha';  -- ficha obrigatória: o acesso sai depois da ficha (régua liberado) e a oferta está na devolutiva
    elsif ps.passo in ('b1_acesso', 'b2_plano') and p_agora - i.t0 > interval '1 day' then
      v_motivo := 'atrasado';   -- compra antiga (ex.: 1ª ativação da régua): não manda "acesso liberado" nem "falta seu plano" dias depois
    elsif i.regua = 'video' and p_agora - i.t0 > interval '1 hour' then
      v_motivo := 'atrasado';   -- (006) venda achada tarde: "seu acesso chega em uns 15 minutos" já não é verdade
    elsif (not v_wa or v_vsl is not null) and i.regua <> 'acesso' and p_agora - v_due > interval '1 day' then
      v_motivo := 'atrasado';   -- só e-mail (D5): compra antiga na 1ª ativação do passo não recebe o "dia 5" semanas depois. (006) vale para o WhatsApp também
    end if;

    if v_motivo is null and not v_wa then
      if i.mail is null then v_motivo := 'sem_email';
      elsif eb.email_suprimido(i.mail, t.essencial) then v_motivo := 'suprimido';
      elsif t.chave is null then v_motivo := 'sem_texto';
      end if;
    elsif v_motivo is null then
      if v_tel is null then v_motivo := 'sem_telefone';
      elsif not eb.fone_valido(v_tel) then v_motivo := 'telefone_invalido';
      elsif exists (select 1 from eb.wa_supressao s where s.chave = v_tel and s.canal = 'whatsapp'
                    and (s.motivo <> 'optout' or not t.essencial)) then v_motivo := 'suprimido';   -- "não quero receber" barra tudo que não é aviso essencial; acesso/Pix/cartão/reembolso seguem
      elsif t.chave is null then v_motivo := 'sem_texto';
      end if;
    end if;
    if v_vsl is not null and v_wa and v_motivo = any (c_so_wa) and ps.email and i.mail is not null and not eb.email_suprimido(i.mail, t.essencial) then
      v_motivo := null; v_wa := false; v_tipo := 'email'; v_janela := false;   -- (006) barrada só no WhatsApp: o e-mail vai
    end if;

    -- condições por régua/passo
    if v_motivo is null then
      if i.regua in ('pix', 'cartao', 'abandono', 'lead', 'clique') and eb.wa_compradora(i.contact_id, i.mail) then v_motivo := 'comprou';
      elsif i.regua = 'pix' and ps.passo in ('p1_pix', 'p1b_lembrete') and (i.status <> 'waiting_payment' or i.pix_code is null) then v_motivo := 'pix_nao_pendente';
      -- clicou no link e não comprou: já gerou Pix / teve cartão recusado depois do clique (as réguas pix/cartão cuidam) ou já recebeu este passo há menos de 48 h
      elsif i.regua = 'clique' and exists (select 1 from eb.orders o where o.contact_id = i.contact_id and o.produto = 'front' and o.criado_em > i.t0
                                           and o.status in ('waiting_payment', 'refused')) then v_motivo := 'em_outra_regua';
      elsif i.regua = 'clique' and exists (select 1 from eb.wa_envios w where w.contact_id = i.contact_id and w.regua = 'clique' and w.tipo <> 'nenhum'
                                           and w.status not in ('pulado', 'falhou') and w.criado_em > p_agora - interval '48 hours') then v_motivo := 'recente';
      -- (006) acesso: só o pedido de reembolso DESTA compra segura (quem reembolsou uma e comprou de novo recebe)
      elsif i.regua = 'acesso' then
        if exists (select 1 from eb.order_events x where x.order_id = i.ref and x.evento = 'refund_requested') then v_motivo := 'pediu_reembolso'; end if;
      elsif i.regua in ('bia_pix', 'bia_cartao', 'video') and eb.wa_tem(i.contact_id, i.mail, '{acompanhamento}') then v_motivo := 'ja_tem';
      elsif i.regua = 'bia_pix' and (i.status <> 'waiting_payment' or i.pix_code is null
              or exists (select 1 from eb.orders o where o.order_id = i.ref and o.pix_expira <= p_agora)) then v_motivo := 'pix_nao_pendente';
      elsif i.regua = 'bia_cartao' and exists (select 1 from eb.orders o where o.contact_id = i.contact_id and eb.acomp_oferta(o.oferta_id) and o.criado_em > i.t0
                                                 and o.status = 'waiting_payment') then v_motivo := 'em_outra_regua';   -- tentou de novo no Pix: a régua do Pix cuida
      elsif i.regua in ('bia_pix', 'bia_cartao') and exists (select 1 from eb.wa_envios w where w.contact_id = i.contact_id and w.regua = i.regua
              and w.status <> 'pulado' and w.criado_em > p_agora - interval '24 hours') then v_motivo := 'recente';
      elsif i.regua = 'video' and eb.vsl_viu(i.contact_id, i.t0) then v_motivo := 'viu_o_video';
      elsif i.regua = 'downsell_ficha' and exists (select 1 from eb.wa_envios w where w.contact_id = i.contact_id and w.regua in ('bia_pix', 'bia_cartao')
              and w.status <> 'pulado' and w.criado_em > p_agora - interval '1 day') then v_motivo := 'recebeu_pix_cartao';
      -- a visita veio da mensagem do dia 4, que já vende a mesma vaga pelo mesmo preço
      elsif i.regua = 'downsell_ficha' and i.produto = 'acompanhamento' and exists (select 1 from eb.wa_envios w where w.contact_id = i.contact_id and w.regua = 'compra'
              and w.oferta = 'downsell_acompanhamento' and w.status <> 'pulado' and w.criado_em > p_agora - interval '1 day') then v_motivo := 'recebeu_dia4';
      elsif v_vsl is not null and ((i.regua = 'downsell_ficha' and i.produto = 'acompanhamento') or ps.oferta = 'downsell_acompanhamento')
              and exists (select 1 from eb.orders o where eb.acomp_oferta(o.oferta_id) and (o.contact_id = i.contact_id or o.email = i.mail)
                            and (o.status in ('refunded', 'chargedback') or exists (select 1 from eb.order_events x where x.order_id = o.order_id and x.evento = 'refund_requested')))
              then v_motivo := 'devolveu_a_bia';
      elsif i.regua in ('compra', 'downsell', 'ficha', 'liberado', 'convite', 'downsell_ficha', 'video', 'bia_pix', 'bia_cartao') and exists (select 1 from eb.orders o where o.produto = 'front' and o.status in ('refunded', 'chargedback')
              and (o.contact_id = i.contact_id or o.email = i.mail)) then v_motivo := 'reembolsou';
      elsif i.regua in ('compra', 'downsell', 'ficha', 'liberado', 'convite', 'downsell_ficha', 'video', 'bia_pix', 'bia_cartao') and exists (select 1 from eb.order_events x join eb.orders o using (order_id)
              where x.evento = 'refund_requested' and o.produto = 'front' and (o.contact_id = i.contact_id or o.email = i.mail)) then v_motivo := 'pediu_reembolso';
      elsif ps.passo = 'b2_plano' and (coalesce((select metodo from eb.orders where order_id = i.ref), '') <> 'pix'
              or exists (select 1 from eb.events e join eb.contact_visitors cv using (visitor_id)
                         where cv.contact_id = i.contact_id and e.name = 'upsell_view' and e.ts >= i.t0 - interval '10 min')) then v_motivo := 'viu_o_chat';
      elsif ps.oferta = 'downsell_acompanhamento' then   -- (006) dia 4 com a Bia: só quem não tem
        if eb.wa_tem(i.contact_id, i.mail, '{acompanhamento}') then v_motivo := 'ja_tem'; end if;
      elsif ps.passo in ('b2_plano', 'b4_d4', 'b3_downsell') and eb.wa_tem(i.contact_id, i.mail, '{acelerador,combo}') then v_motivo := 'ja_tem';
      elsif ps.passo = 'b3_downsell' and eb.local(v_due)::date > eb.local(i.t0)::date then v_motivo := 'fora_do_dia';   -- o preço vence no dia: sai mesmo à noite, mas não no dia seguinte
      elsif ps.passo = 'b5_barriga' and eb.wa_tem(i.contact_id, i.mail, '{barriga,combo}') then v_motivo := 'ja_tem';
      elsif i.regua in ('ficha', 'convite') and eb.anamnese_fez(i.contact_id, i.mail) then v_motivo := 'fez_ficha';
      elsif i.regua = 'downsell_ficha' and eb.wa_tem(i.contact_id, i.mail, array[i.produto, 'combo']) then v_motivo := 'ja_tem';
      elsif i.regua = 'downsell_ficha' and eb.local(greatest(v_due, p_agora))::date > eb.local(i.t0)::date then v_motivo := 'fora_do_dia';
      elsif ps.passo = 'b6_kit' and eb.wa_tem(i.contact_id, i.mail, '{acelerador,barriga,combo}') then v_motivo := 'ja_tem';
      elsif ps.passo = 'b1b_bumps' and (eb.wa_tem(i.contact_id, i.mail, '{dupla,combo}')
              or (eb.wa_tem(i.contact_id, i.mail, '{lisinho}') and eb.wa_tem(i.contact_id, i.mail, '{cadeira}'))) then v_motivo := 'ja_tem';
      end if;
    end if;

    -- conversa aberta?
    if v_motivo is null and v_janela then
      if ps.se_janela = 'pula' then v_motivo := 'conversa_aberta'; else v_tipo := 'sessao'; end if;
    end if;
    if v_motivo is null and v_tipo = 'template' and ps.so_sem_toque and eb.wa_tocou(v_tel, i.t0) then v_motivo := 'ja_tocou'; end if;

    -- teto de mensagens de venda (marketing + utilidade de venda: eb.wa_conta_teto)
    if v_motivo is null and v_tipo = 'template' and eb.wa_conta_teto(t.chave, t.categoria) then
      if i.compradora then
        v_teto := eb.cfg('wa_teto_b')::int;
        select count(*) into v_usados from eb.wa_envios w where w.contact_id = i.contact_id and w.tipo = 'template' and eb.wa_conta_teto(w.template, w.categoria)
          and w.status not in ('pulado', 'falhou') and w.regua in ('compra', 'downsell', 'downsell_ficha') and w.criado_em > p_agora - interval '21 days';
        -- (005) a régua 'acompanhamento' (boas-vindas e lembretes do produto pago) não conta no espaçamento nem no teto de venda
        -- (006) com o vídeo ligado: o "assiste ao vídeo" e a oferta da Bia do mesmo dia não esperam por outra mensagem, o vídeo não segura as
        -- outras, e 16 h bastam (a oferta da noite não pode derrubar a das 19h do dia seguinte)
        if not (v_vsl is not null and i.regua in ('video', 'downsell_ficha'))
           and exists (select 1 from eb.wa_envios w where w.contact_id = i.contact_id and w.tipo = 'template' and eb.wa_conta_teto(w.template, w.categoria)
                   and w.regua <> 'acompanhamento' and (v_vsl is null or w.regua <> 'video')
                   and w.status not in ('pulado', 'falhou') and w.criado_em > p_agora - case when v_vsl is null then interval '20 hours' else interval '16 hours' end)
        then v_motivo := 'espacamento'; end if;
      else
        v_teto := eb.cfg('wa_teto_a')::int;
        select count(*) into v_usados from eb.wa_envios w where w.contact_id = i.contact_id and w.tipo = 'template' and eb.wa_conta_teto(w.template, w.categoria)
          and w.status not in ('pulado', 'falhou') and w.regua in ('pix', 'cartao', 'abandono', 'lead', 'clique') and w.criado_em > p_agora - interval '72 hours';
      end if;
      if v_motivo is null and v_usados >= v_teto then v_motivo := 'teto'; end if;
    end if;
    if v_vsl is not null and v_wa and v_motivo = any (c_so_wa) and ps.email and i.mail is not null and not eb.email_suprimido(i.mail, t.essencial) then
      v_motivo := null; v_wa := false; v_tipo := 'email'; v_janela := false;   -- (006) teto, espaçamento e conversa aberta são do WhatsApp: o e-mail vai
    end if;

    -- 1ª mensagem: eb_quebra_1 (com "turma de hoje") só p/ quem nunca recebeu nada; senão eb_quebra_2.
    -- Versão utilidade: eb_u_quebra_2 (cita o pedido) só se liberado e se há pedido; senão a reserva eb_quebra_2.
    if v_motivo is null and t.chave in ('eb_quebra_1', 'eb_u_quebra_1') and exists (select 1 from eb.wa_envios w where w.contact_id = i.contact_id
         and w.status not in ('pulado', 'falhou')) then
      select * into t from eb.wa_textos where chave = case when t.chave = 'eb_u_quebra_1' and i.pedido is not null
        and exists (select 1 from eb.wa_textos x where x.chave = 'eb_u_quebra_2' and x.liberado) then 'eb_u_quebra_2' else 'eb_quebra_2' end;
    end if;

    -- oferta e vencimento
    if v_oferta = 'final' then v_oferta := eb.wa_oferta_final(i.contact_id, i.mail);
      -- presente: eb_metade → eb_metade_shot/_lisinho; eb_u_metade → eb_u_metade_shot/_lisinho se liberado (senão a reserva de marketing)
      if v_oferta in ('metade_shot', 'metade_lisinho') and t.chave in ('eb_metade', 'eb_u_metade') then
        select * into t from eb.wa_textos where chave = case
          when t.chave = 'eb_u_metade' and exists (select 1 from eb.wa_textos x where x.chave = 'eb_u_' || v_oferta and x.liberado) then 'eb_u_' || v_oferta
          else 'eb_' || v_oferta end;
      end if;
    elsif v_oferta = 'cheio' then v_oferta := eb.wa_oferta_cheio(i.contact_id, i.mail);
    elsif v_oferta = 'downsell_ficha' then v_oferta := 'downsell_' || i.produto;   -- downsell_acelerador | downsell_barriga
    elsif v_oferta = 'bia' then   -- (006) o checkout da oferta em que ela parou (R$ 97 ou R$ 47)
      v_oferta := case when (select o.oferta_id from eb.orders o where o.order_id = i.ref) = eb.cfg('acomp_oferta_down') then 'bia_down' else 'bia_up' end;
    end if;
    -- teste A/B do gancho: existe versão B do template? sorteio sticky por pessoa (A = principal, B = `variante_de`)
    v_var := null; v_grupo := null;
    if v_motivo is null and t.categoria = 'marketing' and exists (select 1 from eb.wa_textos b where b.variante_de = t.chave) then
      v_grupo := t.chave;
      v_var := eb.wa_bucket(i.contact_id);
      if v_var = 'B' then select * into t from eb.wa_textos where variante_de = v_grupo; end if;
    end if;
    -- recuperação v2 (19/12): troca o template escolhido acima pela versão nova que o substitui, se liberada.
    -- O grupo do A/B passa a ser o A do v2 (o painel compara os ganchos do v2 entre si, separado do v1).
    if v_motivo is null and t.chave is not null then
      select * into t2 from eb.wa_textos x where x.substitui = t.chave and x.liberado;
      if t2.chave is not null then
        t := t2;
        if v_grupo is not null then v_grupo := coalesce(t.variante_de, t.chave); end if;
      end if;
    end if;
    v_vence := case ps.vence when '24h' then p_agora + interval '24 hours' when '48h' then p_agora + interval '48 hours'
               when 'meianoite' then ((eb.local(i.t0)::date + 1)::timestamp) at time zone 'America/Sao_Paulo'
               when 'hoje' then ((eb.local(p_agora)::date + 1)::timestamp) at time zone 'America/Sao_Paulo' end;   -- (006) meia-noite do dia do envio

    v_status := case when v_motivo is not null then 'pulado' when v_modo = 'dry_run' then 'dry_run' else 'pendente' end;
    v_custo := case when v_status = 'pulado' or v_tipo in ('sessao', 'email') then 0
               when t.categoria = 'marketing' then eb.cfg('wa_custo_marketing')::numeric else eb.cfg('wa_custo_utilidade')::numeric end;

    -- e-mail em cascata: nos passos com email_atraso, o e-mail só sai depois (antes da 006, só se ela não agiu no WhatsApp)
    v_pixexp := case when 'pix' = any (t.vars) then (select o.pix_expira from eb.orders o where o.order_id = i.pedido) end;
    v_email_em := case when v_motivo is null and v_wa and ps.email and ps.email_atraso is not null then
                    case when v_vsl is null then eb.wa_na_janela(p_agora + ps.email_atraso)
                         else eb.email_quando(p_agora, ps.email_atraso, ps.ignora_janela, coalesce(v_vence, v_pixexp),
                                              case when v_vence is null then interval '12 minutes' else interval '1 hour' end) end end;
    -- (006) a oferta vence antes de caber um intervalo: fica só o WhatsApp (os dois nunca saem no mesmo horário)
    v_em_perdido := coalesce(v_vsl is not null and v_motivo is null and v_wa and ps.email and ps.email_atraso is not null and v_email_em is null, false);
    insert into eb.wa_envios (contact_id, visitor_id, telefone, email, regua, passo, ref, tipo, template, categoria, oferta, status, motivo, modo,
                              custo, is_test, variante, grupo, email_status, email_motivo, email_em)
    values (i.contact_id, i.vid, case when v_wa then v_tel end, i.mail, i.regua, ps.passo, i.ref, case when v_motivo is null then v_tipo else 'nenhum' end, t.chave,
            t.categoria, v_oferta, v_status, v_motivo, v_modo, v_custo, i.is_test, v_var, v_grupo,
            case when v_motivo is not null or not ps.email then null when i.mail is null then 'sem_email'
                 when eb.email_suprimido(i.mail, t.essencial) then 'suprimido'
                 when v_em_perdido then 'pulado'
                 when v_email_em is not null then 'agendado' else 'pendente' end,
            case when v_em_perdido then 'vencido' end,
            case when i.mail is not null and not eb.email_suprimido(i.mail, t.essencial) then v_email_em end)
    on conflict (contact_id, regua, ref, passo) do nothing
    returning id into v_id;
    continue when v_id is null;
    if v_motivo is null then v_feitos := v_feitos || i.contact_id; end if;
    if v_motivo is null and i.regua = 'convite' then v_conv := v_conv + 1; end if;

    ev := eb.wa_evento('wa_env_' || v_id, i.contact_id, i.vid, case when v_motivo is null then 'wa_scheduled' else 'wa_skipped' end,
           jsonb_build_object('regua', i.regua, 'passo', ps.passo, 'template', t.chave, 'tipo', v_tipo, 'oferta', v_oferta,
                              'motivo', v_motivo, 'modo', v_modo, 'envio_id', v_id, 'variante', v_var, 'grupo', v_grupo)
           || case when v_var is not null then jsonb_build_object('$set', jsonb_build_object('wa_variante', v_var)) else '{}'::jsonb end);
    if ev is not null then v_ph := v_ph || ev; end if;
    continue when v_motivo is not null;

    -- link rastreado (/r/<id>) com destino pronto
    v_link := null;
    if v_oferta is not null and v_wa then
      v_destino := eb.wa_destino(v_oferta, i.contact_id, i.vid, i.quem, i.mail, v_tel, i.regua, ps.passo, i.ref, v_var);
      v_link := eb.wa_novo_link(v_id, i.contact_id, v_oferta, v_destino, v_vence);
    end if;
    v_url := case when v_link is not null then eb.cfg('site_url') || '/r/' || v_link end;

    -- variáveis
    select * into v_dor from eb.dor_textos where dor = coalesce(eb.dor_de(i.vid, i.contact_id), 'praia');
    v_nome := eb.primeiro_nome(i.quem);
    v_ctx := case when i.regua = 'lead' then 'Seu ritual ficou separado aqui.'
                  when i.regua = 'abandono' then 'Seu ritual ficou separado aqui.'
                  else 'Seu pedido do Efeito Biquíni ainda está separado aqui.' end;
    select array_agg(case x
        when 'nome' then v_nome when 'pedido' then coalesce(i.pedido, i.ref) when 'produto' then coalesce(i.produto, 'Efeito Biquíni')
        when 'pix' then coalesce(i.pix_code, '') when 'contexto' then v_ctx when 'cena' then v_dor.cena
        when 'consequencia' then v_dor.consequencia when 'prazo' then eb.quando_txt(v_vence)
        when 'complemento' then (select p.nome from eb.produtos p where p.slug = i.produto limit 1)
        when 'preco_ficha' then replace(eb.reais(eb.cfg('anamnese_preco_oferta')::numeric), 'R$ ', '')
        when 'preco_ficha_down' then replace(eb.reais(eb.cfg('anamnese_preco_down')::numeric), 'R$ ', '')
        else coalesce(eb.preco_var(x, i.contact_id), '') end order by n)   -- preco_cheio, preco_metade, preco_<produto>, dupla_de, kit5_de… (eb.config)
      into v_vals from unnest(t.vars) with ordinality u(x, n);

    if not v_wa then
      v_msgs := '[]'::jsonb;   -- só e-mail
    elsif v_tipo = 'template' then
      v_msgs := jsonb_build_array(eb.wa_template_json(t, v_vals, v_link, v_id));
    else   -- conversa aberta: o mesmo conteúdo como mensagem livre (grátis), link no texto
      v_msgs := eb.wa_sessao_json(t, v_vals, v_url, v_id);
    end if;

    -- e-mail: copy própria + link próprio (canal email). Quando o passo do WhatsApp não tem link (ex.: "quebra", que só abre conversa), usa email_oferta.
    v_em := null; v_elink := null;
    if ps.email and v_email_em is null and not v_em_perdido and i.mail is not null and not eb.email_suprimido(i.mail, t.essencial) then
      v_eof := coalesce(v_oferta, t.email_oferta);
      if v_eof is not null then
        v_elink := eb.wa_novo_link(v_id, i.contact_id, v_eof,
                     eb.wa_destino(v_eof, i.contact_id, i.vid, i.quem, i.mail, v_tel, i.regua, ps.passo, i.ref, v_var, 'email'), v_vence, 'email');
      end if;
      v_em := eb.wa_email_json(t, v_vals, case when v_elink is not null then eb.cfg('site_url') || '/r/' || v_elink end, v_id)
              || jsonb_build_object('para', i.mail, 'link_id', v_elink);
    end if;

    update eb.wa_envios set link_id = v_link, email_link_id = v_elink, payload = jsonb_build_object('mensagens', v_msgs, 'vals', to_jsonb(v_vals)) where id = v_id;
    v_n := v_n + 1;
    v_ret := v_ret || jsonb_build_object(
      'envio_id', v_id, 'modo', v_modo, 'enviar', v_status = 'pendente', 'so_email', not v_wa,
      'espelho', v_wa and eb.wa_espelho(i.contact_id, i.mail), 'telefone', case when v_wa then v_tel end,
      'nome', v_nome, 'texto', eb.wa_render(t.corpo, v_vals), 'regua', i.regua, 'passo', ps.passo, 'variante', v_var,
      'tipo', v_tipo, 'template', t.chave, 'categoria', t.categoria, 'mensagens', v_msgs,
      'email', v_em);
  end loop;

  -- e-mails em cascata que venceram: 2º toque só p/ quem não agiu no WhatsApp.
  -- (006, 27/12, dono) com o vídeo ligado o e-mail vai SEMPRE, só não no mesmo horário. Só não vai se ela já comprou o que o e-mail vende,
  -- reembolsou/pediu reembolso, saiu da lista de e-mail ou a oferta (ou o Pix) venceu.
  for w2 in select w.* from eb.wa_envios w where w.email_status = 'agendado' and w.email_em <= p_agora
            order by w.email_em limit greatest(p_limite - v_n, 0) loop
    v_motivo := null;
    select l.vence_em into v_vence2 from eb.wa_links l where l.id = w2.link_id;
    if v_vsl is null and (w2.clicou_em is not null or w2.email_clicou_em is not null) then v_motivo := 'clicou';
    elsif v_vsl is null and w2.respondeu_em is not null then v_motivo := 'respondeu';
    elsif v_vsl is not null and eb.wa_ja_comprou(w2.contact_id, w2.email, w2.regua, w2.oferta) then v_motivo := 'comprou';
    elsif v_vsl is null and w2.regua not in ('compra', 'downsell') and eb.wa_compradora(w2.contact_id, w2.email) then v_motivo := 'comprou';
    elsif v_vsl is null and w2.regua in ('compra', 'downsell') and exists (select 1 from eb.orders o where o.status = 'paid' and coalesce(o.pago_em, o.criado_em) > w2.criado_em
            and (o.contact_id = w2.contact_id or o.email = w2.email)) then v_motivo := 'comprou';
    elsif v_vsl is not null and w2.template = 'eb_pix_pendente' and not exists (
            select 1 from eb.orders o where o.contact_id = w2.contact_id and o.status = 'waiting_payment' and (o.pix_expira is null or o.pix_expira > p_agora)
               and o.pix_code in (select jsonb_array_elements_text(w2.payload->'vals'))) then v_motivo := 'vencido';   -- o código do e-mail não vale mais
    elsif (w2.regua in ('compra', 'downsell') or (v_vsl is not null and w2.regua in ('downsell_ficha', 'video', 'bia_pix', 'bia_cartao')))
            and exists (select 1 from eb.orders o where o.produto = 'front' and (o.contact_id = w2.contact_id or o.email = w2.email)
            and (o.status in ('refunded', 'chargedback') or exists (select 1 from eb.order_events x where x.order_id = o.order_id and x.evento = 'refund_requested'))) then v_motivo := 'reembolso';
    elsif exists (select 1 from eb.wa_supressao s where s.chave = w2.email and s.canal = 'email') then v_motivo := 'suprimido';
    elsif v_vence2 is not null and v_vence2 <= p_agora then v_motivo := 'vencido';
    end if;
    if v_motivo is not null then
      update eb.wa_envios set email_status = 'pulado', email_motivo = v_motivo where id = w2.id;
      continue;
    end if;
    select * into t from eb.wa_textos where chave = w2.template;
    v_vals := coalesce(array(select jsonb_array_elements_text(w2.payload->'vals')), '{}');
    v_eof := coalesce(w2.oferta, t.email_oferta);
    v_quem := coalesce((select c.nome from eb.contacts c where c.contact_id = w2.contact_id),
                       (select q.nome from eb.contact_visitors cv join eb.quiz q using (visitor_id)
                        where cv.contact_id = w2.contact_id and q.nome is not null order by q.atualizado_em desc limit 1));
    v_elink := null;
    if v_eof is not null then
      v_elink := eb.wa_novo_link(w2.id, w2.contact_id, v_eof,
                   eb.wa_destino(v_eof, w2.contact_id, w2.visitor_id, v_quem, w2.email, w2.telefone, w2.regua, w2.passo, w2.ref, w2.variante, 'email'), v_vence2, 'email');
    end if;
    v_em := eb.wa_email_json(t, v_vals, case when v_elink is not null then eb.cfg('site_url') || '/r/' || v_elink end, w2.id)
            || jsonb_build_object('para', w2.email, 'link_id', v_elink);
    update eb.wa_envios set email_status = 'pendente', email_link_id = v_elink where id = w2.id;
    v_n := v_n + 1;
    v_ret := v_ret || jsonb_build_object(
      'envio_id', w2.id, 'modo', v_modo, 'enviar', v_modo <> 'dry_run' and w2.modo <> 'dry_run', 'so_email', true, 'cascata', true,
      'espelho', false, 'telefone', null, 'nome', eb.primeiro_nome(v_quem), 'texto', null, 'regua', w2.regua, 'passo', w2.passo,
      'variante', w2.variante, 'tipo', 'email', 'template', t.chave, 'categoria', t.categoria, 'mensagens', '[]'::jsonb, 'email', v_em);
  end loop;

  -- (23/12) venda paga e reembolso → PostHog ('purchase' / 'refund', 1x por pedido, ligados ao visitante do site): fecha os funis do
  -- front e do upsell (o 1 clique nem volta à página) e dá a RECEITA POR VISITANTE quebrada por braço de preço (teste 37 × 47).
  for i in select o.order_id, o.pago_em, o.criado_em from eb.orders o
            where o.status in ('paid', 'refunded', 'chargedback') and coalesce(o.pago_em, o.criado_em) > p_agora - interval '3 days'
              and coalesce(o.produto, 'desconhecido') <> 'desconhecido'
              and not exists (select 1 from eb.events e where e.event_id = left('purchase_' || o.order_id, 80))
            order by coalesce(o.pago_em, o.criado_em) limit 300 loop
    ev := eb.venda_evento(i.order_id, 'purchase', coalesce(i.pago_em, i.criado_em));
    if ev is not null then v_ph := v_ph || jsonb_build_array(ev); end if;
  end loop;
  for i in select o.order_id, coalesce(o.reembolsado_em, o.chargeback_em, o.atualizado_em) quando from eb.orders o
            where o.status in ('refunded', 'chargedback') and coalesce(o.reembolsado_em, o.chargeback_em, o.atualizado_em) > p_agora - interval '3 days'
              and not exists (select 1 from eb.events e where e.event_id = left('refund_' || o.order_id, 80))
            limit 100 loop
    ev := eb.venda_evento(i.order_id, 'refund', coalesce(i.quando, p_agora));
    if ev is not null then v_ph := v_ph || jsonb_build_array(ev); end if;
  end loop;

  return jsonb_build_object('ok', true, 'modo', v_modo, 'envios', v_ret, 'posthog', eb.posthog_lote(v_ph));
end $$;

create or replace function eb.wa_entrada(p jsonb) returns jsonb language plpgsql as $$
declare
  v_tel text := eb.fone_wa(eb.txt(p->'telefone', 30)); v_payload text := lower(coalesce(eb.txt(p->'payload', 120), ''));
  v_texto text := eb.txt(p->'texto', 2000); v_gat text; v_envio bigint; v_cid bigint; c eb.contacts; v_ent bigint;
  r eb.wa_respostas; v_msgs jsonb := '[]'::jsonb; v_comp boolean; v_oferta text; v_link text; v_url text; v_vid text; v_var text;
  v_body text; v_dor eb.dor_textos; v_id bigint; ev jsonb; v_ph jsonb := '[]'::jsonb; v_preco numeric; v_vence timestamptz;
  v_norm text; v_rep boolean; v_grp text; v_obj text; v_orig text; v_pix text; v_hum boolean; v_acomp boolean := false; v_sair_acomp boolean := false;
begin
  if v_tel is null then return jsonb_build_object('ok', false, 'motivo', 'sem_telefone'); end if;
  -- gatilho: payload do botão ("falar:123"), id da linha da lista ou o texto do botão (Chatwoot só repassa o texto)
  if v_payload <> '' then
    v_gat := split_part(v_payload, ':', 1);
    v_envio := nullif(left(regexp_replace(split_part(v_payload, ':', 2), '\D', '', 'g'), 15), '')::bigint;
  end if;
  v_norm := lower(btrim(regexp_replace(coalesce(v_texto, ''), '[^[:alnum:][:space:]?]', '', 'g')));
  if v_gat is null or v_gat = '' then
    v_gat := case
      when v_norm in ('pode falar', 'pode falar?') then 'falar'
      when v_norm in ('não quero receber', 'nao quero receber', 'sair', 'parar', 'pare', 'stop', 'descadastrar') then 'sair'
      when v_norm in ('preço', 'preco') then 'preco'
      when v_norm in ('funciona pra mim?', 'funciona pra mim') then 'funciona'
      when v_norm in ('é confiável?', 'e confiavel?', 'é confiável', 'e confiavel') then 'confiavel'
      when v_norm in ('não tenho tempo', 'nao tenho tempo', 'sem tempo') then 'tempo'
      when v_norm in ('quero entrar agora') then 'entrar'
      when v_norm in ('já paguei', 'ja paguei') then 'pago'
      when v_norm in ('me explica') then 'explica_sob'
      when v_norm in ('me ajuda') then 'ajuda'   -- botão "Me ajuda" digitado: o gatilho depende da régua do último envio (resolvido abaixo)
      else 'texto' end;
  end if;
  if v_gat <> 'ajuda' and v_gat not in (select gatilho from eb.wa_respostas) then v_gat := 'texto'; end if;

  -- pessoa
  select * into c from eb.contacts where eb.fone_wa(telefone) = v_tel order by contact_id limit 1;
  if c.contact_id is null and v_envio is not null then select * into c from eb.contacts where contact_id = (select contact_id from eb.wa_envios where id = v_envio); end if;
  if v_envio is null then
    select id into v_envio from eb.wa_envios where telefone = v_tel and status not in ('pulado') order by id desc limit 1;
  end if;
  v_cid := c.contact_id;
  v_vid := coalesce((select visitor_id from eb.wa_envios where id = v_envio), eb.visitante_de(v_cid));
  if v_gat = 'ajuda' then
    v_gat := case (select w.regua from eb.wa_envios w where w.telefone = v_tel and w.regua <> 'conversa' and w.status <> 'pulado' order by w.id desc limit 1)
               when 'cartao' then 'cartao' when 'pix' then 'pix2' when 'clique' then 'clique' else 'falar' end;
  end if;
  -- objeção tocada (rastreio): só conta quando o robô vai responder (não compradora, número não atendido à mão)
  v_comp := v_cid is not null and eb.wa_compradora(v_cid, c.email);
  v_hum := exists (select 1 from eb.wa_humano h where h.telefone = v_tel and h.ate > now());
  v_orig := (select regua from eb.wa_envios where id = v_envio);
  select r0.objecao into v_obj from eb.wa_respostas r0 where r0.gatilho = v_gat and not v_comp and not v_hum;

  insert into eb.wa_entrada (wamid, telefone, contact_id, tipo, gatilho, texto, envio_id, origem, bsuid)
  values (eb.txt(p->'wamid', 200), v_tel, v_cid, eb.txt(p->'tipo', 30), v_gat, v_texto, v_envio, eb.txt(p->'origem', 20), eb.txt(p->'bsuid', 80))
  on conflict (wamid) do nothing returning id into v_ent;
  if v_ent is null then return jsonb_build_object('ok', true, 'repetido', true, 'repassar', false, 'acoes', '[]'::jsonb); end if;

  update eb.wa_envios set respondeu_em = coalesce(respondeu_em, now()) where id = v_envio;
  if v_cid is not null and eb.txt(p->'bsuid', 80) is not null then update eb.contacts set wa_bsuid = eb.txt(p->'bsuid', 80) where contact_id = v_cid and wa_bsuid is distinct from eb.txt(p->'bsuid', 80); end if;
  ev := eb.wa_evento('wa_in_' || v_ent, v_cid, v_vid, case when v_gat = 'sair' then 'wa_optout' else 'wa_reply' end,
          jsonb_build_object('gatilho', v_gat, 'tipo', eb.txt(p->'tipo', 30), 'envio_id', v_envio,
                             'regua', (select regua from eb.wa_envios where id = v_envio), 'passo', (select passo from eb.wa_envios where id = v_envio),
                             'variante', (select variante from eb.wa_envios where id = v_envio), 'grupo', (select grupo from eb.wa_envios where id = v_envio))
          || case when v_obj is not null and v_cid is not null then jsonb_build_object('objecao', v_obj, 'origem_regua', v_orig, '$set', jsonb_build_object('wa_objecao', v_obj))
                  else '{}'::jsonb end);
  if ev is not null then v_ph := v_ph || ev; end if;

  if v_gat = 'sair' then
    insert into eb.wa_supressao (chave, canal, motivo, detalhe) values (v_tel, 'whatsapp', 'optout', 'botão/texto')
    on conflict (chave) do update set motivo = 'optout', criado_em = now();
    -- (005, 23/12, dono) "parar"/"sair" DIGITADO (sem payload) por aluna com acompanhamento aguardando/ativo: além do optout de marketing,
    -- para os lembretes (como o "Parar lembretes") e vai ao robô (ramo 'parar' → parar_lembretes, sem o "Pronto. Não te mando mais…").
    -- O BOTÃO "Não quero receber" (payload sair:<envio>) de outra régua continua parando só o marketing. Concluída / sem acompanhamento: como sempre.
    if v_payload = '' and to_regclass('eb.acompanhamento') is not null
       and (eb.acomp_do_fone(v_tel)).status in ('aguardando', 'ativo') then
      v_sair_acomp := true;
      update eb.acompanhamento set lembretes = false, atualizado_em = now() where id = (eb.acomp_do_fone(v_tel)).id and lembretes;
    end if;
  end if;

  -- p/ o n8n repassar o webhook da Meta ao Chatwoot: desconhecido, compradora, telefone de teste ou número atendido à mão nos últimos 7 dias
  v_rep := v_cid is null or v_comp or eb.fone_teste(v_tel)
           or exists (select 1 from eb.wa_humano h where h.telefone = v_tel and h.ate > now());
  -- (005) aluna do acompanhamento (eb.acomp_robo: aguardando/ativo ou concluída há pouco, sem atendente à mão nas últimas 12 h): nenhuma
  -- resposta automática daqui; a mensagem vai à caixa (repassar) e o n8n passa `acomp` ao robô (classificador → eb.acomp_decidir).
  -- (23/12) O BOTÃO "Não quero receber" de outra régua NÃO vai ao robô: optout de marketing com a resposta de sempre (abaixo), sem mexer nos
  -- lembretes. O "parar"/"sair" DIGITADO pela aluna aguardando/ativa vai ao robô como 'parar' (lembretes já desligados acima).
  -- Botão de outra régua (payload que não começa com acomp_) segue o fluxo de sempre.
  if (v_gat <> 'sair' or v_sair_acomp) and (v_payload = '' or v_payload like 'acomp\_%') and to_regprocedure('eb.acomp_robo(text)') is not null then
    v_acomp := eb.acomp_robo(v_tel);
  end if;
  if v_acomp then
    return jsonb_build_object('ok', true, 'chatwoot', true, 'repassar', true, 'acoes', '[]'::jsonb, 'posthog', eb.posthog_lote(v_ph),
      'acomp', jsonb_build_object('telefone', v_tel, 'tipo', eb.txt(p->'tipo', 30), 'texto', v_texto, 'payload', eb.txt(p->'payload', 120),
                                  'wamid', eb.txt(p->'wamid', 200), 'ramo', case when v_gat = 'sair' then 'parar' end));   -- "parar"/"sair" digitado → 'parar'
  end if;
  -- compradora: só o "sair" e o "Me explica" do downsell são automáticos; o resto vai pro Chatwoot (humano)
  -- número atendido à mão (7 dias): só o "sair" é automático; o resto é conversa com o atendente
  if v_gat <> 'sair' and exists (select 1 from eb.wa_humano h where h.telefone = v_tel and h.ate > now()) then
    return jsonb_build_object('ok', true, 'chatwoot', true, 'repassar', true, 'acoes', '[]'::jsonb, 'posthog', eb.posthog_lote(v_ph));
  end if;
  if v_comp and v_gat not in ('sair', 'explica_sob') then
    return jsonb_build_object('ok', true, 'chatwoot', true, 'repassar', true, 'acoes', '[]'::jsonb, 'posthog', eb.posthog_lote(v_ph));
  end if;
  -- texto livre de QUALQUER pessoa (lead, desconhecido, compradora): mesmo fluxo da compradora, sem resposta do robô; o atendimento é no Chatwoot.
  -- Só botão/lista da régua (resposta a um template nosso) continua automático.
  if v_gat = 'texto' then
    return jsonb_build_object('ok', true, 'chatwoot', true, 'repassar', true, 'acoes', '[]'::jsonb, 'posthog', eb.posthog_lote(v_ph));
  end if;
  if not v_comp and v_gat = 'explica_sob' then v_gat := 'falar'; end if;

  select * into r from eb.wa_respostas where gatilho = v_gat;
  -- Pix: manda o código do último Pix ainda válido; sem Pix válido (venceu/pagou), link novo em vez do áudio "Pix gerado"
  if v_gat = 'pix2' then
    select o.pix_code into v_pix from eb.orders o where o.contact_id = v_cid and o.produto = 'front' and o.status = 'waiting_payment'
       and o.pix_code is not null and (o.pix_expira is null or o.pix_expira > now()) order by o.criado_em desc limit 1;
    if v_pix is null then select * into r from eb.wa_respostas where gatilho = 'pix2_novo'; end if;
  end if;
  select * into v_dor from eb.dor_textos where dor = coalesce(eb.dor_de(v_vid, v_cid), 'praia');

  -- link da oferta
  if r.oferta is not null and v_cid is not null then
    if r.oferta = 'downsell_conversa' then
      v_oferta := 'downsell';
      v_vence := ((eb.local(now())::date + 1)::timestamp) at time zone 'America/Sao_Paulo';
    else
      v_oferta := eb.wa_oferta_conversa(v_cid, c.email);
      v_vence := (select max(l.vence_em) from eb.wa_links l where l.contact_id = v_cid and l.oferta = v_oferta and l.vence_em > now());
    end if;
  end if;
  v_preco := case when v_oferta = 'cheio' then eb.front_preco(false, v_cid) when v_oferta in ('metade', 'metade_shot', 'metade_lisinho') then eb.front_preco(true, v_cid) end;

  v_var := (select wa_variante from eb.contacts where contact_id = v_cid);   -- herda o gancho com que a pessoa foi abordada
  v_grp := (select w.grupo from eb.wa_envios w where w.contact_id = v_cid and w.grupo is not null and w.status <> 'pulado' order by w.id desc limit 1);   -- e o par A/B (receita das quebras passa pela conversa)
  if v_grp is null then v_var := null; end if;
  insert into eb.wa_envios (contact_id, visitor_id, telefone, email, regua, passo, ref, tipo, template, categoria, oferta, status, modo, custo, variante, grupo, email_status, objecao, origem_regua)
  values (coalesce(v_cid, 0), v_vid, v_tel, c.email, 'conversa', v_gat, coalesce(eb.txt(p->'wamid', 200), 'in_' || v_ent), 'sessao', null, null, v_oferta,
          case when eb.cfg('wa_modo') = 'dry_run' then 'dry_run' else 'pendente' end, eb.cfg('wa_modo'), 0, v_var, v_grp, null, v_obj, v_orig)
  on conflict (contact_id, regua, ref, passo) do nothing
  returning id into v_id;
  if v_id is null then return jsonb_build_object('ok', true, 'repassar', v_rep, 'acoes', '[]'::jsonb, 'posthog', eb.posthog_lote(v_ph)); end if;
  -- rastreio: última objeção + lista em ordem (sem repetir)
  if v_obj is not null and v_cid is not null then
    update eb.contacts set wa_objecao = v_obj,
      wa_objecoes = case when v_obj = any (coalesce(wa_objecoes, '{}')) then wa_objecoes else coalesce(wa_objecoes, '{}') || v_obj end
     where contact_id = v_cid;
  end if;

  if v_oferta is not null then
    v_link := eb.wa_novo_link(v_id, v_cid, v_oferta,
                eb.wa_destino(v_oferta, v_cid, v_vid, c.nome, c.email, v_tel, 'conversa', v_gat, null, v_var), v_vence);
    v_url := eb.cfg('site_url') || '/r/' || v_link;
  end if;

  if r.audio_cfg is not null and eb.cfg(r.audio_cfg) <> '' then
    v_msgs := v_msgs || jsonb_build_object('type', 'audio', 'audio', jsonb_build_object('link', eb.cfg(r.audio_cfg), 'voice', true));
  end if;
  if r.imagem_cfg is not null and eb.cfg(r.imagem_cfg) <> '' then   -- foto real de aluna (a nº 1 da LP) entre o áudio e o texto
    v_msgs := v_msgs || jsonb_build_object('type', 'image', 'image', jsonb_build_object('link', eb.cfg(r.imagem_cfg),
                'caption', 'Resultado de aluna do ritual. Cada corpo responde no seu tempo.'));
  end if;
  v_body := replace(r.texto, '{nome}', eb.primeiro_nome(coalesce(c.nome, (select q.nome from eb.contact_visitors cv join eb.quiz q using (visitor_id)
                                                           where cv.contact_id = v_cid and q.nome is not null limit 1))));
  v_body := replace(v_body, '{link}', coalesce(v_url, ''));
  v_body := replace(v_body, '{pix}', coalesce(v_pix, ''));
  v_body := replace(v_body, '{preco}', coalesce(eb.reais(v_preco), ''));
  v_body := replace(v_body, '{preco_dia}', coalesce('R$ ' || replace(to_char(round(v_preco / 21, 2), 'FM990.00'), '.', ','), 'pouco'));
  v_body := replace(v_body, '{cena}', coalesce(v_dor.cena, ''));
  v_body := replace(v_body, '{desejo}', coalesce(v_dor.desejo, ''));
  if r.lista then v_msgs := v_msgs || eb.wa_lista(v_body);
  else v_msgs := v_msgs || jsonb_build_object('type', 'text', 'text', jsonb_build_object('preview_url', v_url is not null, 'body', v_body));
  end if;
  update eb.wa_envios set link_id = v_link, payload = jsonb_build_object('mensagens', v_msgs) where id = v_id;

  return jsonb_build_object('ok', true, 'chatwoot', false, 'repassar', v_rep, 'posthog', eb.posthog_lote(v_ph),
    'acoes', jsonb_build_array(jsonb_build_object('envio_id', v_id, 'espelho', eb.wa_espelho(v_cid, c.email), 'enviar', eb.cfg('wa_modo') <> 'dry_run' and eb.cfg('wa_modo') <> 'desligado',
                                                  'telefone', v_tel, 'mensagens', v_msgs,
                                                  'espera_seg', case when r.espera and eb.cfg('wa_espera_resposta') ~ '^[0-9]{1,3}$' then eb.cfg('wa_espera_resposta')::int else 0 end)));
end $$;

-- ============================================================
-- DIA DO LANÇAMENTO (junto com o deploy do site) — NÃO RODAR ANTES
-- ============================================================
-- Tudo acima é inerte sem eb.config.acomp_desde / acomp_vendendo. O lançamento é UMA chamada: select eb.acomp_lancar();
--   · acomp_desde = agora (se vazio; corte do DIREITO, nunca apagar): compras do qtkoksn / tfjsxbn a partir daqui criam o acompanhamento
--     (gatilho) e contam em eb.acomp_produtos / eb.tem_acompanhamento;
--   · acomp_vendendo = true (chave de VENDA; rollback = false): liga a troca do downsell da ficha abaixo;
--   · régua downsell_ficha (90 min depois de ver a oferta na ficha e não comprar, 1x por dia, vence à meia-noite): quem viu a oferta da
--     ficha depois do lançamento passa a receber o eb_acomp_oferta (R$ {{2}} = acomp_preco_down, R$ {{3}} = acomp_preco), com o link
--     /r/<id> → <site>/anamnese/?e=<email>&etapa=downsell&utm…&src=wa_downsell_ficha_d1_downsell&sck=<visitante> (eb.wa_destino,
--     oferta downsell_acompanhamento). Antes do APPROVED do eb_acomp_oferta: só e-mail. Quem já tem o acompanhamento (ou o kit) é pulado (ja_tem).
create or replace function eb.acomp_lancar() returns jsonb language plpgsql as $$
begin
  update eb.config set valor = now()::text, atualizado_em = now() where chave = 'acomp_desde' and coalesce(valor, '') = '';   -- corte do direito (1x)
  update eb.config set valor = 'true', atualizado_em = now() where chave = 'acomp_vendendo';                                   -- chave de venda
  return jsonb_build_object('ok', true, 'acomp_desde', eb.acomp_desde(), 'acomp_vendendo', eb.acomp_vendendo(),
    'eb_acomp_oferta_liberado', (select liberado from eb.wa_textos where chave = 'eb_acomp_oferta'),
    'lembretes_ligados', (select count(*) from eb.wa_passos where regua = 'acompanhamento' and ativo and whatsapp));
end $$;
