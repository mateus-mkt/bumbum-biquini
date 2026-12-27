-- ============================================================
-- Escola · recuperação por WhatsApp (API oficial) + e-mail espelho
-- Idempotente. Regras da régua ficam AQUI; o n8n só chama:
--   eb.regua_tick()          a cada 5 min → mensagens a enviar (já reservadas, sem duplicar)
--   eb.wa_resultado(p)       resposta da Graph API / SES de cada envio
--   eb.wa_status(p)          status da Meta (sent/delivered/read/failed)
--   eb.wa_entrada(p)         mensagem recebida (toque no botão, texto) → respostas automáticas
--   eb.wa_clique(id, ip, ua) redirecionador /r/<id> → destino (clique depois do prazo abre a mesma oferta; fica só registrado)
--   eb.progresso_salvar / eb.progresso_ler, eb.wa_qualidade_salvar
-- Rastreamento: todo passo vira evento na jornada (eb.events, page = 'whatsapp' | 'email') ligado ao visitor_id
-- da pessoa, e as funções devolvem `posthog` (lote pronto p/ /batch/, distinct_id = visitor_id, igual ao site).
-- Atribuição: o link mantém as UTMs do anúncio que trouxe a pessoa (Utmify credita o criativo) e marca a
-- recuperação em src=wa_<régua>_<passo>[.A|.B] (Utmify → UTMs → agrupar por src; o sufixo é a variante do gancho
-- quando o template tem teste A/B). sck = visitor_id (chave do banco).
-- Ver docs/recuperacao-whatsapp.md.
-- ============================================================

-- ---------- Configuração ----------
insert into eb.config (chave, valor, descricao) values
  ('wa_modo', 'dry_run', 'desligado | dry_run (calcula e grava, não envia) | teste (envia só p/ telefones_teste) | producao'),
  ('telefones_teste', '5531994811420', 'telefones (com 55) que recebem de verdade no modo teste, mesmo com pedido de teste'),
  ('wa_janela', '08:00-22:00', 'horário de envio (São Paulo). Só a 1ª reação a uma ação recente (wa_passos.ignora_janela: Pix, cartão, abandono, lead, acesso, reembolso, downsell) sai fora dele; o resto espera o início da janela'),
  ('wa_teto_a', '3', 'máx. templates de marketing por pessoa na régua de quem não comprou (72 h)'),
  ('wa_teto_b', '5', 'máx. templates de marketing por compradora em 21 dias (5 desde 17/12: entrou o D1 da Dupla)'),
  ('wa_presente_final', 'cha', 'presente da última mensagem (metade) p/ quem já viu o 50%: cha (Shot, template eb_metade_shot) | lisinho (Bumbum Lisinho, template eb_metade_lisinho; trocar só depois do APPROVED na Meta)'),
  ('wa_custo_marketing', '0.32', 'R$ por template de marketing (estimativa; conferir tabela oficial da Meta)'),
  ('wa_custo_utilidade', '0.035', 'R$ por template de utilidade (estimativa)'),
  ('wa_idioma', 'pt_BR', 'idioma dos templates'),
  ('wa_video_prova', 'https://escoladobumbum.com.br/assets/video/wa/prova.mp4', 'URL pública (https) do vídeo da Bia no topo do template eb_prova'),
  ('wa_audio_falar', 'https://escoladobumbum.com.br/assets/audio/wa/falar.ogg', 'URL pública do áudio (ogg/opus ou mp3) da Bia: resposta ao "Pode falar"'),
  ('wa_audio_preco', 'https://escoladobumbum.com.br/assets/audio/wa/preco.ogg', 'áudio da Bia: objeção preço'),
  ('wa_audio_funciona', 'https://escoladobumbum.com.br/assets/audio/wa/funciona.ogg', 'áudio da Bia: objeção "funciona pra mim?"'),
  ('wa_audio_confiavel', 'https://escoladobumbum.com.br/assets/audio/wa/confiavel.ogg', 'áudio da Bia: objeção "é confiável?"'),
  ('wa_audio_tempo', 'https://escoladobumbum.com.br/assets/audio/wa/tempo.ogg', 'áudio da Bia: objeção "sem tempo"'),
  ('wa_audio_pagamento', 'https://escoladobumbum.com.br/assets/audio/wa/pagamento.ogg', 'áudio da Bia: Pix/cartão'),
  ('wa_audio_sob', 'https://escoladobumbum.com.br/assets/audio/wa/sob.ogg', 'áudio (voz do ritual): Sob Medida p/ compradora'),
  ('wa_audio_clique', 'https://escoladobumbum.com.br/assets/audio/wa/clique.ogg', 'áudio da Bia: clicou no link e não comprou (bate as 3 objeções)'),
  ('wa_audio_cartao', 'https://escoladobumbum.com.br/assets/audio/wa/cartao.ogg', 'áudio da Bia: cartão recusado ("o banco barra compra online"; tenta pelo Pix)'),
  ('wa_audio_pix2', 'https://escoladobumbum.com.br/assets/audio/wa/pix2.ogg', 'áudio da Bia: Pix gerado e ainda não pago (o código vai na mensagem)'),
  ('wa_img_prova', 'https://escoladobumbum.com.br/assets/img/wa/prova.jpg', 'foto real (antes e depois, autorizada, sem rosto) que vai na resposta "Funciona pra mim?" (JPG: o WhatsApp não aceita WebP em imagem). Vazio = sem foto. É a foto nº 1 da LP (config.provas)'),
  ('wa_img_prova_video', 'https://escoladobumbum.com.br/assets/img/wa/prova-video.jpg', 'quadro do vídeo da Bia (wa_video_prova) que vai no e-mail do eb_prova, com link para o vídeo (e-mail não toca vídeo)'),
  ('wa_numero_ajuda', '5531936210426', 'número da Bia (WhatsApp) usado no link "Falar com a Bia" dos e-mails: wa.me/<número>?text=<wa_ajuda_texto>'),
  ('wa_ajuda_texto', 'Me ajuda', 'frase que o link do e-mail já deixa digitada no WhatsApp; o robô entende ("me ajuda") e responde conforme a régua do último envio'),
  ('wa_espera_resposta', '30','segundos que o n8n espera antes de mandar o áudio de resposta às objeções e ao "clique" (conversa mais humana); 0 = sem pausa'),
  ('posthog_key', 'phc_nxxVkBV3MkaC88sL5c5NipHyrAx35wAdftYgs7fidXuV', 'chave pública do PostHog (a mesma do site) p/ eventos do servidor'),
  ('segredo_links', md5(random()::text || clock_timestamp()::text), 'assina o link de descadastro do e-mail (/r/sair-<envio>-<assinatura>); gerado uma vez'),
  ('wa_envio_via', 'graph', 'envio pela Graph API direta (decidido em 15/12 após teste: o Chatwoot perde o id do botão e não mostra o custo)'),
  ('wa_phone_id', '1437669646105585', 'phone_number_id do +55 31 93621-0426 (BM Automato) na Graph API; a régua, o robô e a qualidade leem daqui'),
  ('wa_waba_id', '1814913213566340', 'conta do WhatsApp onde ficam os templates (BM Automato)'),
  ('chatwoot_espelho', 'todos', 'espelha no Chatwoot o que a régua e o robô enviam pela Graph: todos | compradoras | nenhum. Todos (16/12): texto livre de qualquer pessoa cai na caixa, e o atendente precisa ver o que ela recebeu'),
  ('chatwoot_url', 'https://crm.automato.pro', 'URL base do Chatwoot (interno)'),
  ('chatwoot_conta', '1', 'account_id do Chatwoot'),
  ('chatwoot_inbox', '2', 'inbox_id da caixa WhatsApp Cloud do número +55 31 93621-0426 (a caixa 1 é do número antigo, que recebe direto da Meta)'),
  ('wa_verify_token', md5(clock_timestamp()::text || random()::text), 'token da verificação do webhook da Meta (GET hub.verify_token) no n8n; gerado uma vez'),
  ('wa_app_secret', '', 'App Secret do app da Meta: o n8n confere X-Hub-Signature-256 com ele; VAZIO = o n8n ignora o webhook (preencher antes de apontar o número p/ o n8n)'),
  ('chatwoot_webhook', 'https://crm.automato.pro/webhooks/whatsapp/+5531936210426', 'webhook da inbox no Chatwoot (o n8n repassa o webhook da Meta p/ lá, se o envio for pela Graph)')
on conflict (chave) do nothing;

-- ---------- Preço do front (19/12: R$ 47 → R$ 37) ----------
-- Oferta e preços do front ficam AQUI, não no código: o link da recuperação (eb.wa_destino), o {preco} da conversa,
-- as variáveis preco_cheio / preco_metade dos templates eb_v3_* e os marcadores {preco_cheio} / {preco_metade} do e-mail.
-- Trocar o preço = mudar estas 3 chaves (o template da Meta não volta pra análise). Site: site/assets/js/config.js.
insert into eb.config (chave, valor, descricao) values
  ('front_oferta', '6qqyuyb', 'oferta da Cakto do front (pay.cakto.com.br/<id>), cheia e com o cupom METADE, na recuperação. Até 19/12: z3eh8ft (R$ 47)'),
  ('front_preco', '37', 'preço do front em R$ (sem o cupom)'),
  ('front_metade', '18.50', 'preço do front com o cupom METADE (50%)')
on conflict (chave) do nothing;

-- R$ 37 · R$ 18,50 (inteiro sem centavos; o resto com vírgula)
create or replace function eb.reais(p numeric) returns text language sql immutable as $$
  select case when p is null then null when p = trunc(p) then 'R$ ' || trunc(p)::bigint
              else 'R$ ' || replace(to_char(p, 'FM999990.00'), '.', ',') end
$$;
create or replace function eb.front_preco(p_metade boolean default false) returns numeric language sql stable as $$
  select coalesce(nullif(eb.cfg(case when p_metade then 'front_metade' else 'front_preco' end), '')::numeric,
                  case when p_metade then 18.5 else 37 end)
$$;
create or replace function eb.front_link(p_metade boolean default false) returns text language sql stable as $$
  select 'https://pay.cakto.com.br/' || coalesce(nullif(eb.cfg('front_oferta'), ''), '6qqyuyb') || case when p_metade then '?coupon=METADE' else '' end
$$;

-- ---------- Teste de preço 37 × 47 (23/12, 80/20 no site) ----------
-- Cada pessoa recebe na recuperação o preço do PRÓPRIO braço: R$ 47 / METADE R$ 23,50 (oferta z3eh8ft) ou R$ 37 / R$ 18,50.
-- Braço da pessoa (eb.front_arm): 1º o pedido do front dela (oferta z3eh8ft = 47), 2º o braço gravado no visitante (eb.visitors.arm,
-- vindo do site), senão 37. Só vale do início do teste em diante (ab47_desde); vazio = teste desligado, todo mundo no 37.
-- Desligar o teste: site (CONFIG.ab.arms) + update eb.config set valor = '' where chave = 'ab47_desde';
insert into eb.config (chave, valor, descricao) values
  ('ab47_desde', '', 'início do teste de preço 37 × 47 (ISO). Vazio = desligado: a recuperação usa só o braço 37'),
  ('front_oferta_47', 'z3eh8ft', 'oferta da Cakto do braço R$ 47 do front (reconhece o braço pelo pedido)'),
  ('front_checkout_47', '1532179', 'checkout da Cakto do braço 47 ("Checkout Principal 47", banner de R$ 47): link pay.cakto.com.br/<oferta>_<checkout>. Vazio = checkout padrão da oferta'),
  ('front_preco_47', '47', 'preço do front no braço 47 (sem o cupom)'),
  ('front_metade_47', '23.50', 'preço do front no braço 47 com o cupom METADE')
on conflict (chave) do nothing;

create or replace function eb.front_arm(p_contact bigint) returns text language plpgsql stable as $$
declare v_desde timestamptz; v_arm text;
begin
  if p_contact is null or nullif(eb.cfg('ab47_desde'), '') is null then return '37'; end if;
  v_desde := eb.cfg('ab47_desde')::timestamptz;
  select case when o.oferta_id = coalesce(nullif(eb.cfg('front_oferta_47'), ''), 'z3eh8ft') then '47' else '37' end into v_arm
    from eb.orders o
   where o.contact_id = p_contact and o.produto = 'front' and coalesce(o.offer_type, 'main') = 'main' and o.oferta_id is not null
     and o.criado_em >= v_desde
   order by o.criado_em desc limit 1;
  if v_arm is null then
    select v.arm into v_arm from eb.contact_visitors cv join eb.visitors v using (visitor_id)
     where cv.contact_id = p_contact and not v.is_bot and v.arm in ('37', '47') and v.last_seen >= v_desde
     order by v.last_seen desc limit 1;
  end if;
  return coalesce(v_arm, '37');
end $$;
-- com o contato: preço/link do braço dela (as versões sem contato acima seguem valendo para o braço 37)
create or replace function eb.front_preco(p_metade boolean, p_contact bigint) returns numeric language sql stable as $$
  select case when eb.front_arm(p_contact) = '47'
    then coalesce(nullif(eb.cfg(case when p_metade then 'front_metade_47' else 'front_preco_47' end), '')::numeric, case when p_metade then 23.5 else 47 end)
    else eb.front_preco(p_metade) end
$$;
create or replace function eb.front_link(p_metade boolean, p_contact bigint) returns text language sql stable as $$
  select case when eb.front_arm(p_contact) = '47'
    then 'https://pay.cakto.com.br/' || coalesce(nullif(eb.cfg('front_oferta_47'), ''), 'z3eh8ft') || coalesce('_' || nullif(eb.cfg('front_checkout_47'), ''), '')
         || case when p_metade then '?coupon=METADE' else '' end
    else eb.front_link(p_metade) end
$$;
-- ---------- Preços dos bumps e do app (19/12: caíram junto com o front) ----------
-- O preço de cada produto avulso no app (oferta da Cakto de mesmo id; site: site/assets/js/config.js). Alimenta os marcadores
-- do e-mail e as variáveis dos templates novos (eb_v3_bumps, eb_v3_kit5, eb_v4_metade_*): trocar o preço = mudar a chave.
-- dupla_de / kit5_de / kit6_de são somas calculadas (eb.preco_var). Até 19/12: Lisinho 47, Cadeira 37, Shot 27, Véspera 27, Dupla 37.
insert into eb.config (chave, valor, descricao) values
  ('preco_lisinho', '37', 'Bumbum Lisinho avulso no app, R$ (oferta d5ff54e)'),
  ('preco_cadeira', '27', 'Bumbum na Cadeira avulso no app, R$ (oferta 382kqbj)'),
  ('preco_shot', '19.90', 'Shot Ativa Bumbum avulso no app, R$ (oferta t4ueqns; o order bump é a 36otkm7)'),
  ('preco_vespera', '19.90', 'Protocolo Véspera avulso no app, R$ (oferta afz5hsu)'),
  ('preco_dupla', '27', 'Dupla (Lisinho + Cadeira) do D1 da compradora, R$ (oferta 34bzue3)'),
  ('preco_sob_medida', '67', 'Bumbum Sob Medida no app, R$ (oferta 46iuyhf)'),
  ('preco_barriga', '67', 'Barriga de Biquíni no app, R$ (oferta 35jo33w; o D7 usa a 34vuznk, R$ 47)'),
  ('preco_kit', '97', 'Kit Biquíni Completo, R$ (oferta e4ht2y3)')
on conflict (chave) do nothing;

create or replace function eb.preco(p_produto text) returns numeric language sql stable as $$
  select coalesce(nullif(eb.cfg('preco_' || p_produto), '')::numeric,
                  case p_produto when 'lisinho' then 37 when 'cadeira' then 27 when 'shot' then 19.9 when 'vespera' then 19.9
                                 when 'dupla' then 27 when 'sob_medida' then 67 when 'barriga' then 67 when 'kit' then 97 end)
$$;
-- valor (texto) de uma variável de preço: preco_cheio, preco_metade, preco_<produto>, dupla_de, kit5_de, kit6_de. null = não é de preço.
create or replace function eb.preco_var(p_nome text) returns text language sql stable as $$
  select case p_nome
    when 'preco_cheio' then eb.reais(eb.front_preco())
    when 'preco_metade' then eb.reais(eb.front_preco(true))
    when 'dupla_de' then eb.reais(eb.preco('lisinho') + eb.preco('cadeira'))
    when 'kit5_de' then eb.reais(eb.preco('sob_medida') + eb.preco('barriga') + eb.preco('shot') + eb.preco('cadeira') + eb.preco('lisinho'))
    when 'kit6_de' then eb.reais(eb.preco('sob_medida') + eb.preco('barriga') + eb.preco('shot') + eb.preco('cadeira') + eb.preco('lisinho') + eb.preco('vespera'))
    else case when p_nome in ('preco_lisinho', 'preco_cadeira', 'preco_shot', 'preco_vespera', 'preco_dupla', 'preco_sob_medida', 'preco_barriga', 'preco_kit')
              then eb.reais(eb.preco(substr(p_nome, 7))) end
  end
$$;
-- com o contato: preco_cheio / preco_metade no braço de preço dela (teste 37 × 47)
create or replace function eb.preco_var(p_nome text, p_contact bigint) returns text language sql stable as $$
  select case p_nome
    when 'preco_cheio' then eb.reais(eb.front_preco(false, p_contact))
    when 'preco_metade' then eb.reais(eb.front_preco(true, p_contact))
    else eb.preco_var(p_nome) end
$$;
-- marcadores do e-mail (o e-mail não passa pela Meta, então o preço entra direto no texto): {preco_cheio}, {preco_lisinho}, {kit5_de}…
create or replace function eb.precos_txt(p text) returns text language plpgsql stable as $$
declare r text := p; x text;
begin
  if r is null or position('{' in r) = 0 then return r; end if;
  foreach x in array array['preco_cheio', 'preco_metade', 'preco_lisinho', 'preco_cadeira', 'preco_shot', 'preco_vespera', 'preco_dupla',
                           'preco_sob_medida', 'preco_barriga', 'preco_kit', 'dupla_de', 'kit5_de', 'kit6_de'] loop
    if position('{' || x || '}' in r) > 0 then r := replace(r, '{' || x || '}', eb.preco_var(x)); end if;
  end loop;
  return r;
end $$;
create or replace function eb.precos_txt(p text, p_contact bigint) returns text language plpgsql stable as $$
declare r text := p;
begin
  if r is null or position('{' in r) = 0 then return r; end if;
  r := replace(replace(r, '{preco_cheio}', eb.preco_var('preco_cheio', p_contact)), '{preco_metade}', eb.preco_var('preco_metade', p_contact));
  return eb.precos_txt(r);
end $$;
-- 17/12: teto da compradora 4 → 5 (entrou o D1 da Dupla). Só troca se ainda estiver no valor antigo (ajuste manual é respeitado).
update eb.config set valor = '5', descricao = 'máx. templates de marketing por compradora em 21 dias (5 desde 17/12: entrou o D1 da Dupla)' where chave = 'wa_teto_b' and valor = '4';

-- Troca de número (16/12): +55 31 95348-4636 (BM 3) → +55 31 93621-0426 (BM Automato). O número antigo voltou para a
-- caixa 1 do Chatwoot (direto da Meta); o novo recebe no n8n, que repassa à caixa 2. Só troca se ainda estiver no valor antigo.
update eb.config set valor = '1437669646105585', descricao = 'phone_number_id do +55 31 93621-0426 (BM Automato) na Graph API; a régua, o robô e a qualidade leem daqui', atualizado_em = now()
  where chave = 'wa_phone_id' and valor = '1539985175859820';
update eb.config set valor = '1814913213566340', descricao = 'conta do WhatsApp onde ficam os templates (BM Automato)', atualizado_em = now()
  where chave = 'wa_waba_id' and valor = '1145561491513075';
update eb.config set valor = '5531936210426', atualizado_em = now() where chave = 'wa_numero_ajuda' and valor = '5531953484636';
update eb.config set valor = '2', descricao = 'inbox_id da caixa WhatsApp Cloud do número +55 31 93621-0426 (a caixa 1 é do número antigo, que recebe direto da Meta)', atualizado_em = now()
  where chave = 'chatwoot_inbox' and valor = '1';
update eb.config set valor = 'https://crm.automato.pro/webhooks/whatsapp/+5531936210426', atualizado_em = now()
  where chave = 'chatwoot_webhook' and valor = 'https://crm.automato.pro/webhooks/whatsapp/+5531953484636';
-- Espelho p/ todos (16/12, pedido do dono): qualquer pessoa que escreve cai na caixa; o atendente vê os disparos e as respostas do robô.
-- A descrição nova marca que a troca já rodou: se o dono voltar o valor à mão, a migração não desfaz.
update eb.config set valor = 'todos', descricao = 'espelha no Chatwoot o que a régua e o robô enviam pela Graph: todos | compradoras | nenhum. Todos (16/12): texto livre de qualquer pessoa cai na caixa, e o atendente precisa ver o que ela recebeu', atualizado_em = now()
  where chave = 'chatwoot_espelho' and valor = 'compradoras' and descricao not like '%(16/12)%';

-- ---------- Telefone ----------
-- formato único: 55 + DDD + 9 + 8 dígitos. O wa_id da Meta às vezes vem sem o 9 (12 dígitos): devolve o 9.
create or replace function eb.fone_wa(p text) returns text language sql immutable as $$
  select case
    when d ~ '^55[1-9][0-9][6-9][0-9]{7}$' then substr(d, 1, 4) || '9' || substr(d, 5)
    else eb.fone(d) end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') d) x
$$;

-- checagem do servidor antes de enviar (a tela só confere dígitos e tamanho)
create or replace function eb.fone_valido(p text) returns boolean language sql immutable as $$
  select coalesce(p ~ '^55[1-9][1-9]9[0-9]{8}$'
    and substr(p, 3, 2)::int = any (array[11,12,13,14,15,16,17,18,19,21,22,24,27,28,31,32,33,34,35,37,38,
        41,42,43,44,45,46,47,48,49,51,53,54,55,61,62,63,64,65,66,67,68,69,71,73,74,75,77,79,
        81,82,83,84,85,86,87,88,89,91,92,93,94,95,96,97,98,99])
    and substr(p, 6) !~ '^(.)\1{7}$'
    and substr(p, 6) not in ('12345678', '23456789', '87654321', '98765432'), false)
$$;

create or replace function eb.fone_teste(p text) returns boolean language sql stable as $$
  select coalesce(p, '') <> '' and p = any (select btrim(x) from unnest(string_to_array(eb.cfg('telefones_teste'), ',')) x)
$$;

create or replace function eb.urlenc(p text) returns text language sql immutable as $$
  select coalesce(string_agg(case when ch ~ '^[A-Za-z0-9_.~-]$' then ch
                  else upper(regexp_replace(encode(convert_to(ch, 'UTF8'), 'hex'), '(..)', '%\1', 'g')) end, '' order by i), '')
  from regexp_split_to_table(coalesce(p, ''), '') with ordinality t(ch, i)
$$;

create or replace function eb.primeiro_nome(p text) returns text language sql immutable as $$
  select coalesce(initcap(lower(nullif(split_part(btrim(regexp_replace(coalesce(p, ''), '[^[:alpha:] ]', '', 'g')), ' ', 1), ''))), 'Linda')
$$;

create or replace function eb.local(p timestamptz) returns timestamp language sql immutable as
$$ select p at time zone 'America/Sao_Paulo' $$;

-- "16/12 às 19h" / "16/12 às 19h30"
create or replace function eb.quando_txt(p timestamptz) returns text language sql immutable as $$
  select to_char(eb.local(p), 'DD/MM') || ' às ' || to_char(eb.local(p), 'FMHH24') || 'h' ||
         case when to_char(eb.local(p), 'MI') <> '00' then to_char(eb.local(p), 'MI') else '' end
$$;

-- empurra p/ dentro da janela de envio
update eb.config set valor = '08:00-22:00', atualizado_em = now() where chave = 'wa_janela' and valor in ('09:00-21:00', '08:00-21:00');
create or replace function eb.wa_na_janela(p timestamptz) returns timestamptz language plpgsql stable as $$
declare ini time := coalesce(nullif(split_part(eb.cfg('wa_janela'), '-', 1), '')::time, '08:00');
        fim time := coalesce(nullif(split_part(eb.cfg('wa_janela'), '-', 2), '')::time, '22:00');
        l timestamp := eb.local(p);
begin
  if l::time < ini then return (l::date + ini) at time zone 'America/Sao_Paulo'; end if;
  if l::time >= fim then return (l::date + 1 + ini) at time zone 'America/Sao_Paulo'; end if;
  return p;
end $$;

-- ---------- Tabelas ----------
create table if not exists eb.wa_supressao (
  chave      text primary key,              -- telefone (55…) ou e-mail
  canal      text not null default 'whatsapp',   -- whatsapp | email
  motivo     text not null,                 -- optout | sem_whatsapp | invalido | manual
  detalhe    text,
  criado_em  timestamptz not null default now()
);

-- números que um atendente chamou à mão pelo Chatwoot (status de wamid que não é da régua): a resposta deles volta p/ a inbox por 7 dias
create table if not exists eb.wa_humano (
  telefone   text primary key,
  ate        timestamptz not null,
  atualizado_em timestamptz not null default now()
);

-- passos de cada régua (o conteúdo fica em wa_textos; trocar timing/ligar/desligar aqui, sem mexer no código)
create table if not exists eb.wa_passos (
  regua        text not null,               -- pix | cartao | abandono | lead | compra | downsell | reembolso
  passo        text not null,
  ordem        int  not null,
  apos         interval,                    -- tempo depois do gatilho … ou
  dia          int,                         -- … dia N depois do gatilho (0 = mesmo dia) às `hora`
  hora         time,
  template     text not null,               -- chave em wa_textos (= nome do template na Meta)
  se_janela    text not null default 'sessao',   -- conversa aberta (24 h): 'sessao' manda como mensagem livre (grátis) | 'pula'
  so_sem_toque boolean not null default false,   -- ela já tocou num botão desde o gatilho → não manda template
  oferta       text,                        -- cheio | final | sob_medida | downsell | barriga | kit | upsell_chat | app
  vence        text,                        -- 24h | meianoite | 48h (o link para de funcionar)
  ativo        boolean not null default true,
  primary key (regua, passo)
);
-- 1ª reação a uma ação que acabou de acontecer (Pix gerado, cartão recusado, abandono, acesso, reembolso) e o downsell (vence no dia) saem a qualquer hora; o resto respeita a janela
alter table eb.wa_passos add column if not exists ignora_janela boolean not null default false;
-- o passo também sai por e-mail? (false = só WhatsApp; ex.: acesso liberado, que já tem o e-mail de acesso da compra)
alter table eb.wa_passos add column if not exists email boolean not null default true;
-- o passo sai pelo WhatsApp? (false = só e-mail; ex.: D5 "5 erros", que é conteúdo de apoio e não vale um template pago)
alter table eb.wa_passos add column if not exists whatsapp boolean not null default true;

-- textos: corpo do template (igual ao aprovado na Meta), variáveis, botões, versão de sessão e e-mail espelho
create table if not exists eb.wa_textos (
  chave        text primary key,
  categoria    text not null,               -- marketing | utility
  header       text,                        -- video | image | null
  header_cfg   text,                        -- chave em eb.config com a URL da mídia
  corpo        text not null,               -- {{1}}…{{n}}, na ordem de `vars`
  vars         text[] not null default '{}',-- nome, pedido, produto, pix, contexto, cena, consequencia, prazo
  botoes       jsonb not null default '[]', -- [{tipo:'url', texto}|{tipo:'quick_reply', texto, payload}] na ordem da Meta
  email_assunto text
);
-- E-mail NÃO é cópia do WhatsApp: copy própria, sem botão/chat. Variáveis {{n}} = as mesmas de `vars`.
--  email_titulo  título do e-mail (versão B tem o próprio: é o gancho do teste A/B)
--  email_corpo   parágrafos separados por linha em branco; {{n}} das vars. B herda do A (variante_de)
--  email_cta     texto do botão (o link é o da oferta); B herda do A
--  email_ajuda   texto do link "falar com a Bia no WhatsApp" (wa.me com "Me ajuda" digitado); null = sem link. B herda do A
--  email_oferta  oferta do link do e-mail quando o passo do WhatsApp não tem link (ex.: "quebra", que só abre conversa)
alter table eb.wa_textos add column if not exists email_titulo text;
alter table eb.wa_textos add column if not exists email_corpo text;
alter table eb.wa_textos add column if not exists email_cta text;
alter table eb.wa_textos add column if not exists email_ajuda text;
alter table eb.wa_textos add column if not exists email_oferta text;

create table if not exists eb.wa_links (
  id           text primary key,
  envio_id     bigint,
  contact_id   bigint,
  oferta       text,
  destino      text not null,
  vence_em     timestamptz,
  cliques      int not null default 0,
  primeiro_clique timestamptz,
  ultimo_clique timestamptz,
  criado_em    timestamptz not null default now()
);

create table if not exists eb.wa_envios (
  id           bigserial primary key,
  contact_id   bigint not null,
  visitor_id   text,
  telefone     text,
  email        text,
  regua        text not null,
  passo        text not null,
  ref          text not null,               -- pedido, abandono, form ou wamid de entrada
  tipo         text not null,               -- template | sessao | email (passo só e-mail) | nenhum
  template     text,
  categoria    text,
  oferta       text,
  link_id      text,
  status       text not null,               -- pulado | dry_run | pendente | enviado | entregue | lido | falhou
  motivo       text,                        -- por que pulou / falhou
  modo         text,
  wamid        text,
  wamids       text[],                      -- todos os wamids do envio (resposta com áudio + texto = 2 mensagens)
  erro         text,
  custo        numeric(8,4) not null default 0,
  email_status text,                        -- null | agendado (cascata) | pendente | enviado | falhou | pulado | sem_email | suprimido
  payload      jsonb,
  is_test      boolean not null default false,
  criado_em    timestamptz not null default now(),
  enviado_em   timestamptz,
  entregue_em  timestamptz,
  lido_em      timestamptz,
  respondeu_em timestamptz,
  clicou_em    timestamptz,
  unique (contact_id, regua, ref, passo)
);
alter table eb.wa_envios add column if not exists wamids text[];
-- e-mail da régua: link PRÓPRIO (canal 'email') para separar o clique do e-mail do clique do WhatsApp
alter table eb.wa_links add column if not exists canal text not null default 'whatsapp';   -- whatsapp | email
alter table eb.wa_envios add column if not exists email_link_id text;
alter table eb.wa_envios add column if not exists email_clicou_em timestamptz;
create index if not exists wa_envios_wamid on eb.wa_envios (wamid);
create index if not exists wa_envios_contact on eb.wa_envios (contact_id, criado_em);
create index if not exists wa_envios_criado on eb.wa_envios (criado_em);

create table if not exists eb.wa_entrada (
  id           bigserial primary key,
  wamid        text unique,
  telefone     text not null,
  contact_id   bigint,
  tipo         text,                        -- button | interactive | text | audio | image | …
  gatilho      text,                        -- falar | preco | funciona | confiavel | tempo | entrar | pago | sair | texto | explica_sob
  texto        text,
  envio_id     bigint,                      -- envio cujo botão foi tocado (payload "gatilho:envio_id")
  origem       text,                        -- meta | chatwoot
  bsuid        text,                        -- user_id da Meta (identificador do contato, além do telefone)
  recebido_em  timestamptz not null default now()
);
alter table eb.wa_entrada add column if not exists bsuid text;
alter table eb.contacts add column if not exists wa_bsuid text;
-- teste A/B dos ganchos (1ª linha dos templates de marketing): 50/50 fixo por pessoa, gravado na 1ª vez que é sorteada
alter table eb.contacts add column if not exists wa_variante text;
alter table eb.wa_textos add column if not exists variante_de text;      -- null = A (principal); 'eb_x' = B do template eb_x
alter table eb.wa_envios add column if not exists variante text;         -- A | B | null (template sem teste)
alter table eb.wa_envios add column if not exists grupo text;            -- template principal (A) do par, p/ comparar A × B
-- rastreio das objeções tocadas: a última e a lista em ordem (sem repetir); o envio da conversa guarda a objeção e a régua de onde veio o toque
alter table eb.contacts add column if not exists wa_objecao text;
alter table eb.contacts add column if not exists wa_objecoes text[];
alter table eb.wa_envios add column if not exists objecao text;
alter table eb.wa_envios add column if not exists origem_regua text;

-- sorteio sticky: mesma pessoa = mesma variante em todos os passos (comparação limpa). Sem grupo de controle (decisão do dono).
create or replace function eb.wa_bucket(p_contact bigint) returns text language plpgsql as $$
declare v text;
begin
  select wa_variante into v from eb.contacts where contact_id = p_contact;
  if v is not null then return v; end if;
  v := case when get_byte(decode(md5(p_contact::text || '|ganchos'), 'hex'), 0) % 2 = 0 then 'A' else 'B' end;
  update eb.contacts set wa_variante = v where contact_id = p_contact and wa_variante is null;
  return v;
end $$;
create index if not exists wa_entrada_tel on eb.wa_entrada (telefone, recebido_em);

create table if not exists eb.progresso (
  email        text not null,
  programa     text not null,
  dia          int not null,
  feito_em     timestamptz not null,
  recebido_em  timestamptz not null default now(),
  primary key (email, programa, dia)
);

create table if not exists eb.wa_qualidade (
  id           bigserial primary key,
  quality_rating text,
  messaging_limit text,
  status       text,
  payload      jsonb,
  lido_em      timestamptz not null default now()
);

-- cena da dor principal (quiz → eb.quiz.dor_principal). Template: pergunta neutra; áudio e sessão aprofundam.
create table if not exists eb.dor_textos (
  dor          text primary key,
  cena         text not null,
  consequencia text not null,
  desejo       text not null
);

-- respostas automáticas dentro da conversa aberta (quem não comprou + botões das compradoras)
create table if not exists eb.wa_respostas (
  gatilho      text primary key,
  audio_cfg    text,                        -- chave em eb.config com a URL do áudio (vazio = só texto)
  texto        text not null,               -- {nome} {link} {preco} {preco_dia} {cena} {desejo}
  oferta       text,                        -- link gerado: final_conversa | downsell | …
  lista        boolean not null default false   -- manda a lista de dúvidas depois
);
alter table eb.wa_respostas add column if not exists objecao text;                      -- preco | funciona | confiavel | tempo | multipla | pagamento (null = não é objeção)
alter table eb.wa_respostas add column if not exists espera boolean not null default false;   -- espera wa_espera_resposta s antes de mandar (n8n)
alter table eb.wa_respostas add column if not exists imagem_cfg text;                         -- chave em eb.config com a URL de uma foto que vai entre o áudio e o texto (vazio = sem foto)

-- ---------- Conteúdo (fonte: docs/recuperacao-whatsapp.md) ----------
insert into eb.dor_textos values
  ('praia', 'Você ainda passa o dia de praia com a canga amarrada, esperando todo mundo entrar no mar pra levantar?',
            'Se nada mudar, o Carnaval vai ser de canga amarrada de novo.', 'tirar a canga e andar na areia sem pensar em quem está atrás'),
  ('roupa', 'Você ainda puxa a blusa pra baixo toda vez que levanta da cadeira?',
            'Se nada mudar, a legging continua sobrando atrás e a blusa comprida continua sendo o seu uniforme.', 'vestir jeans e legging que ficam cheios atrás'),
  ('luz', 'Você ainda pede pra apagar a luz antes de tirar a roupa?',
          'Se nada mudar, a luz continua apagada e você continua se escondendo de quem quer te ver.', 'deixar a luz acesa e se sentir desejada'),
  ('foto', 'Você ainda apaga toda foto em que aparece de costas?',
           'Se nada mudar, vai ser mais um verão sem nenhuma foto sua de biquíni.', 'postar a foto de costas sem apagar'),
  ('academia', 'Você ainda treina escondida no canto da academia, de blusa comprida?',
               'Se nada mudar, você continua pagando academia e vendo só a coxa crescer.', 'treinar sem vergonha de quem está atrás'),
  ('escada', 'Você ainda deixa todo mundo subir a escada na sua frente?',
             'Se nada mudar, você continua escolhendo onde ficar pra ninguém olhar o seu bumbum.', 'subir a escada na frente sem pensar nisso'),
  ('piada', 'Você ainda ri junto quando alguém faz piada de "tábua" ou "reta"?',
            'Se nada mudar, a piada continua, e você continua rindo junto.', 'ouvir um elogio no lugar da piada'),
  ('bonita', 'Você ainda desvia o olho quando passa pelo espelho?',
             'Se nada mudar, o espelho continua sendo o lugar que você evita.', 'se olhar no espelho e gostar do que vê')
on conflict (dor) do update set cena = excluded.cena, consequencia = excluded.consequencia, desejo = excluded.desejo;

insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto) values
  ('eb_pix_pendente', 'utility', null, null,
   E'Oi, {{1}}. O Pix do seu pedido #{{2}} ({{3}}) foi gerado e ainda não foi pago.\n\nPagamento pela Cakto. É só copiar o código abaixo e colar no app do seu banco:\n\n{{4}}\n\nSe preferir cartão, toque no botão.',
   -- botões na ordem do template da conta nova (a Meta pediu resposta rápida antes do link): o índice do botão vai na mensagem
   '{nome,pedido,produto,pix}', '[{"tipo":"quick_reply","texto":"Já paguei","payload":"pago"},{"tipo":"url","texto":"Pagar agora"}]',
   'Seu Pix ainda não foi pago'),
  ('eb_cartao_recusado', 'utility', null, null,
   E'Oi, {{1}}. O banco recusou o pagamento do seu pedido #{{2}} ({{3}}).\n\nIsso acontece muito em compra online e não tem nada a ver com você. Pagamento pela Cakto.\n\nDá pra concluir pelo Pix em 1 minuto, no botão abaixo. Seus dados já vão preenchidos.',
   '{nome,pedido,produto}', '[{"tipo":"url","texto":"Pagar no Pix"}]',
   'O banco recusou o seu pagamento'),
  ('eb_quebra_1', 'marketing', null, null,
   E'O PROBLEMA NÃO É O SEU BUMBUM, {{1}}.\n\nAqui é a Bia, do Efeito Biquíni. {{2}}\n\n{{3}}\n\nA vaga na turma de hoje fica guardada até meia-noite. Preciso te falar uma coisa. Está aí?',
   '{nome,contexto,cena}', '[{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu ritual ficou salvo'),
  ('eb_quebra_2', 'marketing', null, null,
   E'NÃO DEIXA ISSO PRA DEPOIS, {{1}}.\n\nAqui é a Bia, do Efeito Biquíni.\n\n{{2}}\n\nPreciso te falar uma coisa rapidinho. Está aí?',
   '{nome,contexto}', '[{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu pedido ainda está separado'),
  ('eb_prova', 'marketing', 'video', 'wa_video_prova',
   E'ASSISTE ISSO ANTES DE DESISTIR DO SEU BUMBUM, {{1}}.\n\nGravei esse vídeo pra quem fez o teste, como você. {{2}}\n\nNão é genética e não é falta de treino: o seu bumbum dormiu de tanto você ficar sentada. São 7 minutos na cama, antes de levantar.\n\nSeu acesso continua separado no botão.',
   '{nome,cena}', '[{"tipo":"url","texto":"Quero meu ritual"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Gravei isso pensando em você'),
  ('eb_link_novo', 'marketing', null, null,
   E'O SEU PIX VENCEU, {{1}}. O RITUAL NÃO.\n\nGerei um link novo. Seus dados já vão preenchidos, é só escolher Pix ou cartão. Leva 1 minuto.',
   '{nome}', '[{"tipo":"url","texto":"Abrir meu link"},{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu Pix venceu: aqui está um link novo'),
  ('eb_metade', 'marketing', null, null,
   E'ÚLTIMA MENSAGEM: METADE DO PREÇO, {{1}}.\n\n{{2}}\n\nLiberei o Efeito Biquíni de R$ 47 por R$ 23,50. Vale até {{3}}. Depois disso o link para de funcionar.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Quero pela metade"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: pela metade até amanhã'),
  ('eb_metade_shot', 'marketing', null, null,
   E'METADE DO PREÇO + UM PRESENTE, {{1}}.\n\n{{2}}\n\nEfeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Shot Ativa Bumbum de presente (ele custa R$ 14,90). Depois disso o link para de funcionar.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente'),
  ('eb_acesso', 'utility', null, null,
   E'Oi, {{1}}. Seu acesso ao Efeito Biquíni está liberado (pedido #{{2}}).\n\nToque no botão pra abrir o app. Salve este número: é por aqui que você fala com a gente.',
   '{nome,pedido}', '[{"tipo":"url","texto":"Abrir o app"}]',
   'Seu acesso ao Efeito Biquíni está liberado'),
  ('eb_falta_plano', 'marketing', null, null,
   E'SEU ACESSO ESTÁ LIBERADO, {{1}}. FALTA UMA ESCOLHA ANTES DO DIA 1.\n\nResponder umas perguntinhas e montar o seu plano leva 1 minuto.',
   '{nome}', '[{"tipo":"url","texto":"Montar meu plano"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Falta montar o seu plano'),
  ('eb_downsell', 'marketing', null, null,
   E'R$ 33,50 SÓ ATÉ MEIA-NOITE, {{1}}.\n\nSobre o Bumbum Sob Medida que você viu hoje no chat. Você disse não pros R$ 33,50 e eu entendo. Mas consegui segurar esse valor até meia-noite de hoje. Depois volta pra R$ 67.',
   '{nome}', '[{"tipo":"url","texto":"Quero por R$ 33,50"},{"tipo":"quick_reply","texto":"Me explica","payload":"explica_sob"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Segurei os R$ 33,50 até meia-noite'),
  ('eb_d4', 'marketing', null, null,
   E'DIA 4: É AQUI QUE MUITA GENTE LARGA, {{1}}.\n\nNão é preguiça. Nos primeiros dias o corpo ainda não mostrou nada, e a cabeça desiste antes.\n\nO Bumbum Sob Medida foi feito pra isso: plano ajustado ao seu corpo e 3 escudos extras pra um dia perdido não zerar a sua sequência. R$ 67.',
   '{nome}', '[{"tipo":"url","texto":"Quero o Sob Medida"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Hoje é o dia em que a maioria larga'),
  ('eb_barriga', 'marketing', null, null,
   E'O BUMBUM ACORDOU. AGORA É A BARRIGA, {{1}}.\n\nO Barriga de Biquíni é do mesmo jeito do ritual: poucos minutos, em casa, sem academia. R$ 47.\n\nEntrando até {{2}}, o Shot Ativa Bumbum vai de presente.',
   '{nome,prazo}', '[{"tipo":"url","texto":"Quero a barriga"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Agora o olho vai pra barriga'),
  ('eb_kit', 'marketing', null, null,
   E'DIA 10: R$ 31,90 DE ECONOMIA NO KIT, {{1}}.\n\nMontei um kit: Bumbum Sob Medida + Barriga de Biquíni + Shot Ativa Bumbum. Separados dão R$ 128,90. No kit, R$ 97.',
   '{nome}', '[{"tipo":"url","texto":"Quero o kit"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Dia 10: o kit completo'),
  ('eb_d21', 'utility', null, null,
   E'Oi, {{1}}. Hoje é o dia 21 do seu ritual.\n\nTira a foto de lado, no mesmo lugar e com a mesma roupa do dia 1, e compara no app. Depois me conta como ficou.',
   '{nome}', '[{"tipo":"url","texto":"Abrir o app"}]',
   'Dia 21: hora da foto de comparação'),
  ('eb_reembolso', 'utility', null, null,
   E'Oi, {{1}}. Recebemos o pedido de reembolso do pedido #{{2}}. Ele segue normalmente, você não precisa fazer mais nada.\n\nSe o problema foi tempo ou dúvida sobre o ritual, a versão de 1 minuto está no app. Se quiser, me conta o motivo respondendo aqui.',
   '{nome,pedido}', '[{"tipo":"url","texto":"Abrir o app"}]',
   'Recebemos o seu pedido de reembolso')
on conflict (chave) do update set categoria = excluded.categoria, header = excluded.header, header_cfg = excluded.header_cfg,
  corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes, email_assunto = excluded.email_assunto;

-- versão B dos ganchos (teste A/B 50/50 por pessoa, sem controle). Mesmo corpo e botões; só a 1ª linha (e o mínimo de contexto) muda.
-- variante_de = template A. Nome na Meta: <A>b.
insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto, variante_de) values
  ('eb_quebra_1b', 'marketing', null, null,
   E'ISSO NÃO ERA PRA FICAR PELA METADE, {{1}}.\n\nAqui é a Bia, do Efeito Biquíni. {{2}}\n\n{{3}}\n\nA vaga na turma de hoje fica guardada até meia-noite. Preciso te falar uma coisa. Está aí?',
   '{nome,contexto,cena}', '[{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu ritual ficou salvo', 'eb_quebra_1'),
  ('eb_quebra_2b', 'marketing', null, null,
   E'SEU PEDIDO TRAVOU NO CAMINHO, {{1}}.\n\nAqui é a Bia, do Efeito Biquíni.\n\n{{2}}\n\nPreciso te falar uma coisa rapidinho. Está aí?',
   '{nome,contexto}', '[{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu pedido ainda está separado', 'eb_quebra_2'),
  ('eb_provab', 'marketing', 'video', 'wa_video_prova',
   E'VOCÊ PRECISA VER ISSO ANTES DE DESISTIR, {{1}}.\n\nGravei esse vídeo pra quem fez o teste, como você. {{2}}\n\nNão é genética e não é falta de treino: o seu bumbum dormiu de tanto você ficar sentada. São 7 minutos na cama, antes de levantar.\n\nSeu acesso continua separado no botão.',
   '{nome,cena}', '[{"tipo":"url","texto":"Quero meu ritual"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Gravei isso pensando em você', 'eb_prova'),
  ('eb_link_novob', 'marketing', null, null,
   E'NÃO JOGA FORA O QUE VOCÊ JÁ COMEÇOU, {{1}}.\n\nO seu Pix venceu, mas o ritual continua separado. Gerei um link novo. Seus dados já vão preenchidos, é só escolher Pix ou cartão. Leva 1 minuto.',
   '{nome}', '[{"tipo":"url","texto":"Abrir meu link"},{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu Pix venceu: aqui está um link novo', 'eb_link_novo'),
  ('eb_metadeb', 'marketing', null, null,
   E'VAI DEIXAR O ESPELHO DECIDIR POR VOCÊ DE NOVO, {{1}}?\n\n{{2}}\n\nLiberei o Efeito Biquíni de R$ 47 por R$ 23,50. Vale até {{3}}. Depois disso o link para de funcionar.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Quero pela metade"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: pela metade até amanhã', 'eb_metade'),
  ('eb_metade_shotb', 'marketing', null, null,
   E'SEU PRESENTE ESTÁ GUARDADO, {{1}}.\n\n{{2}}\n\nEfeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Shot Ativa Bumbum de presente (ele custa R$ 14,90). Depois disso o link para de funcionar.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', 'eb_metade_shot'),
  ('eb_falta_planob', 'marketing', null, null,
   E'O SEU RITUAL AINDA NÃO TEM O SEU PLANO, {{1}}.\n\nSeu acesso está liberado. Responder umas perguntinhas e montar o seu plano leva 1 minuto.',
   '{nome}', '[{"tipo":"url","texto":"Montar meu plano"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Falta montar o seu plano', 'eb_falta_plano'),
  ('eb_downsellb', 'marketing', null, null,
   E'VOCÊ DISSE NÃO. EU SEGUREI O PREÇO, {{1}}.\n\nSobre o Bumbum Sob Medida que você viu hoje no chat. Você disse não pros R$ 33,50 e eu entendo. Mas consegui segurar esse valor até meia-noite de hoje. Depois volta pra R$ 67.',
   '{nome}', '[{"tipo":"url","texto":"Quero por R$ 33,50"},{"tipo":"quick_reply","texto":"Me explica","payload":"explica_sob"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Segurei os R$ 33,50 até meia-noite', 'eb_downsell'),
  ('eb_d4b', 'marketing', null, null,
   E'NÃO DESISTE NO DIA 4, {{1}}.\n\nNão é preguiça. Nos primeiros dias o corpo ainda não mostrou nada, e a cabeça desiste antes.\n\nO Bumbum Sob Medida foi feito pra isso: plano ajustado ao seu corpo e 3 escudos extras pra um dia perdido não zerar a sua sequência. R$ 67.',
   '{nome}', '[{"tipo":"url","texto":"Quero o Sob Medida"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Hoje é o dia em que a maioria larga', 'eb_d4'),
  ('eb_barrigab', 'marketing', null, null,
   E'O PRÓXIMO PASSO É A BARRIGA, {{1}}.\n\nO Barriga de Biquíni é do mesmo jeito do ritual: poucos minutos, em casa, sem academia. R$ 47.\n\nEntrando até {{2}}, o Shot Ativa Bumbum vai de presente.',
   '{nome,prazo}', '[{"tipo":"url","texto":"Quero a barriga"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Agora o olho vai pra barriga', 'eb_barriga'),
  ('eb_kitb', 'marketing', null, null,
   E'O RESTO DO CORPO ENTRA JUNTO, {{1}}.\n\nMontei um kit: Bumbum Sob Medida + Barriga de Biquíni + Shot Ativa Bumbum. Separados dão R$ 128,90. No kit, R$ 97.',
   '{nome}', '[{"tipo":"url","texto":"Quero o kit"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Dia 10: o kit completo', 'eb_kit')
on conflict (chave) do update set categoria = excluded.categoria, header = excluded.header, header_cfg = excluded.header_cfg,
  corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes, email_assunto = excluded.email_assunto, variante_de = excluded.variante_de;

-- Fase 2 (16/12): templates novos. Os 27 acima ficam como estão (PENDING no Meta). Estes só entram na régua depois de APPROVED (passos novos nascem desligados).
--  · eb_pix_lembrete: 2º toque do Pix (~20 min). "Me ajuda" abre a conversa e o áudio `pix2` (Pix gerado, só falta colar) chega na hora.
--  · eb_cartao_recusado2: igual ao eb_cartao_recusado + "Me ajuda" → áudio `cartao` ("falha técnica", tenta pelo Pix). Em uso em cartao/p1_recusado desde 16/12.
--  · eb_clique: clicou no link de checkout e não comprou. Já bate as 3 objeções no texto; "Me ajuda" → áudio `clique`.
insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto) values
  ('eb_pix_lembrete', 'utility', null, null,
   E'Oi, {{1}}. O seu Pix do pedido #{{2}} ({{3}}) ainda está aguardando pagamento.\n\nO código está aqui embaixo, é só copiar e colar no app do seu banco:\n\n{{4}}\n\nSe travou em alguma coisa, toca em Me ajuda.',
   '{nome,pedido,produto,pix}', '[{"tipo":"url","texto":"Pagar agora"},{"tipo":"quick_reply","texto":"Me ajuda","payload":"pix2"}]',
   'Seu Pix ainda está aguardando pagamento'),
  ('eb_cartao_recusado2', 'utility', null, null,
   E'Oi, {{1}}. O banco recusou o pagamento do seu pedido #{{2}} ({{3}}).\n\nIsso acontece muito em compra online e não tem nada a ver com você. Pagamento pela Cakto.\n\nDá pra concluir pelo Pix em 1 minuto, no botão abaixo. Seus dados já vão preenchidos. Se travou, toca em Me ajuda.',
   '{nome,pedido,produto}', '[{"tipo":"url","texto":"Pagar no Pix"},{"tipo":"quick_reply","texto":"Me ajuda","payload":"cartao"}]',
   'O banco recusou o seu pagamento'),
  ('eb_clique', 'marketing', null, null,
   E'VOCÊ CHEGOU ATÉ O PAGAMENTO E PAROU, {{1}}.\n\nAqui é a Bia, do Efeito Biquíni. Normalmente é um de três: o valor, a dúvida se funciona ou o tempo.\n\nSão menos de R$ 3 por dia, 7 dias de garantia e 7 minutos na cama. Seu link já vai preenchido.\n\nToca em Me ajuda que eu te falo direto.',
   '{nome}', '[{"tipo":"url","texto":"Voltar ao pagamento"},{"tipo":"quick_reply","texto":"Me ajuda","payload":"clique"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Você parou no pagamento')
on conflict (chave) do update set categoria = excluded.categoria, header = excluded.header, header_cfg = excluded.header_cfg,
  corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes, email_assunto = excluded.email_assunto;
-- versão B do gancho do eb_clique (só a 1ª linha muda; nome na Meta: eb_cliqueb)
insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto, variante_de) values
  ('eb_cliqueb', 'marketing', null, null,
   E'FALTOU SÓ UM PASSO, {{1}}.\n\nAqui é a Bia, do Efeito Biquíni. Você chegou até o pagamento e parou. Normalmente é um de três: o valor, a dúvida se funciona ou o tempo.\n\nSão menos de R$ 3 por dia, 7 dias de garantia e 7 minutos na cama. Seu link já vai preenchido.\n\nToca em Me ajuda que eu te falo direto.',
   '{nome}', '[{"tipo":"url","texto":"Voltar ao pagamento"},{"tipo":"quick_reply","texto":"Me ajuda","payload":"clique"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Você parou no pagamento', 'eb_clique')
on conflict (chave) do update set categoria = excluded.categoria, header = excluded.header, header_cfg = excluded.header_cfg,
  corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes, email_assunto = excluded.email_assunto, variante_de = excluded.variante_de;

-- Fase 2b: foto real no CABEÇALHO do template (imagem JPG de eb.config.wa_img_prova). Substitui eb_link_novo no Pix D+1 desde 16/12 (ver trocas nos passos).
insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto, variante_de) values
  ('eb_link_novo_foto', 'marketing', 'image', 'wa_img_prova',
   E'O SEU PIX VENCEU, {{1}}. O RITUAL NÃO.\n\nEssa é uma aluna do ritual, na foto de cima. Cada corpo responde no seu tempo.\n\nGerei um link novo. Seus dados já vão preenchidos, é só escolher Pix ou cartão. Leva 1 minuto.',
   '{nome}', '[{"tipo":"url","texto":"Abrir meu link"},{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu Pix venceu: aqui está um link novo', null),
  ('eb_link_novo_fotob', 'marketing', 'image', 'wa_img_prova',
   E'NÃO DEIXA UM PIX VENCIDO TE PARAR, {{1}}.\n\nEssa é uma aluna do ritual, na foto de cima. Cada corpo responde no seu tempo.\n\nGerei um link novo. Seus dados já vão preenchidos, é só escolher Pix ou cartão. Leva 1 minuto.',
   '{nome}', '[{"tipo":"url","texto":"Abrir meu link"},{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu Pix venceu: aqui está um link novo', 'eb_link_novo_foto')
on conflict (chave) do update set categoria = excluded.categoria, header = excluded.header, header_cfg = excluded.header_cfg,
  corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes, email_assunto = excluded.email_assunto, variante_de = excluded.variante_de;

-- ---------- Copy do E-MAIL (própria: sem botão/chat do WhatsApp; link do e-mail é botão HTML) ----------
-- A versão B herda corpo/botão/ajuda do A e muda só o título (= o gancho do teste A/B). `eb_acesso` não sai por e-mail (wa_passos.email = false).
update eb.wa_textos x set email_titulo = v.titulo, email_corpo = v.corpo, email_cta = v.cta, email_ajuda = v.ajuda, email_oferta = v.oferta
from (values
  (E'eb_pix_pendente', E'Seu Pix está esperando, {{1}}.', E'O Pix do seu pedido #{{2}} ({{3}}) foi gerado e ainda não foi pago.\n\nÉ só copiar o código abaixo e colar no app do seu banco (Pix copia e cola). O pagamento é feito pela Cakto.\n\n{{4}}\n\nPrefere pagar com cartão? Use o botão abaixo.', E'Pagar agora', null, null),
  (E'eb_pix_lembrete', E'Seu Pix ainda está aguardando, {{1}}.', E'O Pix do seu pedido #{{2}} ({{3}}) continua aguardando pagamento.\n\nO código está aqui, é só copiar e colar no app do seu banco:\n\n{{4}}\n\nSe preferir cartão, use o botão abaixo.', E'Pagar agora', E'Travou em alguma coisa? Fale com a Bia no WhatsApp', null),
  (E'eb_cartao_recusado', E'O banco recusou o pagamento, {{1}}.', E'Pedido #{{2}} ({{3}}).\n\nIsso acontece muito em compra online e não tem nada a ver com você. O pagamento é feito pela Cakto.\n\nDá pra concluir pelo Pix em 1 minuto. Seus dados já vão preenchidos.', E'Pagar no Pix', null, null),
  (E'eb_cartao_recusado2', E'O banco recusou o pagamento, {{1}}.', E'Pedido #{{2}} ({{3}}).\n\nIsso acontece muito em compra online e não tem nada a ver com você. O pagamento é feito pela Cakto.\n\nDá pra concluir pelo Pix em 1 minuto. Seus dados já vão preenchidos.', E'Pagar no Pix', E'Travou em alguma coisa? Fale com a Bia no WhatsApp', null),
  (E'eb_quebra_1', E'O problema não é o seu bumbum, {{1}}.', E'Aqui é a Bia, do Efeito Biquíni. {{2}}\n\n{{3}}\n\nA vaga na turma de hoje fica guardada até meia-noite. Seus dados já vão preenchidos no link: é só voltar e terminar.', E'Voltar para o meu ritual', E'Ficou com alguma dúvida? Fale com a Bia no WhatsApp', E'cheio'),
  (E'eb_quebra_1b', E'Isso não era pra ficar pela metade, {{1}}.', null, null, null, E'cheio'),
  (E'eb_quebra_2', E'Não deixa isso pra depois, {{1}}.', E'Aqui é a Bia, do Efeito Biquíni.\n\n{{2}}\n\nSeus dados já vão preenchidos no link: é só voltar e terminar.', E'Voltar para o meu pedido', E'Ficou com alguma dúvida? Fale com a Bia no WhatsApp', E'cheio'),
  (E'eb_quebra_2b', E'Seu pedido travou no caminho, {{1}}.', null, null, null, E'cheio'),
  (E'eb_prova', E'Assiste isso antes de desistir do seu bumbum, {{1}}.', E'Clique na imagem acima para assistir (são 16 segundos).\n\nGravei esse vídeo pra quem fez o teste, como você. {{2}}\n\nNão é genética e não é falta de treino: o seu bumbum dormiu de tanto você ficar sentada. São 7 minutos na cama, antes de levantar.\n\nO seu acesso continua separado para você.', E'Quero meu ritual', E'Ficou com alguma dúvida? Fale com a Bia no WhatsApp', null),
  (E'eb_provab', E'Você precisa ver isso antes de desistir, {{1}}.', null, null, null, null),
  (E'eb_link_novo', E'O seu Pix venceu, {{1}}. O ritual não.', E'Seu Pix venceu, mas o seu ritual continua separado. Gerei um link novo: seus dados já vão preenchidos, é só escolher Pix ou cartão. Leva 1 minuto.', E'Abrir meu link', E'Ficou com alguma dúvida? Fale com a Bia no WhatsApp', null),
  (E'eb_link_novob', E'Não joga fora o que você já começou, {{1}}.', null, null, null, null),
  (E'eb_link_novo_foto', E'O seu Pix venceu, {{1}}. O ritual não.', E'Essa é uma aluna do ritual, na foto acima. Cada corpo responde no seu tempo.\n\nGerei um link novo. Seus dados já vão preenchidos: é só escolher Pix ou cartão. Leva 1 minuto.', E'Abrir meu link', E'Ficou com alguma dúvida? Fale com a Bia no WhatsApp', null),
  (E'eb_link_novo_fotob', E'Não deixa um Pix vencido te parar, {{1}}.', null, null, null, null),
  (E'eb_metade', E'Última mensagem: metade do preço, {{1}}.', E'{{2}}\n\nLiberei o Efeito Biquíni de {preco_cheio} por {preco_metade}. Vale até {{3}}. Depois disso o link para de funcionar.', E'Quero pela metade', null, null),
  (E'eb_metadeb', E'Vai deixar o espelho decidir por você de novo, {{1}}?', null, null, null, null),
  (E'eb_metade_shot', E'Metade do preço + um presente, {{1}}.', E'{{2}}\n\nEfeito Biquíni por {preco_metade} e, entrando até {{3}}, o Shot Ativa Bumbum de presente (no app ele custa {preco_shot}). Depois disso o link para de funcionar.', E'Quero com o presente', null, null),
  (E'eb_metade_shotb', E'Seu presente está guardado, {{1}}.', null, null, null, null),
  (E'eb_acesso', E'Seu acesso está liberado, {{1}}.', E'Seu acesso ao Efeito Biquíni está liberado (pedido #{{2}}).', E'Abrir o app', null, null),
  (E'eb_falta_plano', E'Falta uma escolha antes do dia 1, {{1}}.', E'Seu acesso está liberado. Responder umas perguntinhas e montar o seu plano leva 1 minuto.', E'Montar meu plano', null, null),
  (E'eb_falta_planob', E'O seu ritual ainda não tem o seu plano, {{1}}.', null, null, null, null),
  (E'eb_downsell', E'R$ 33,50 só até meia-noite, {{1}}.', E'Sobre o Bumbum Sob Medida que você viu hoje no chat do site. Você disse não pros R$ 33,50 e eu entendo. Mas consegui segurar esse valor até meia-noite de hoje. Depois volta pra R$ 67.', E'Quero por R$ 33,50', E'Ficou com alguma dúvida? Fale com a Bia no WhatsApp', null),
  (E'eb_downsellb', E'Você disse não. Eu segurei o preço, {{1}}.', null, null, null, null),
  (E'eb_d4', E'Dia 4: é aqui que muita gente larga, {{1}}.', E'Não é preguiça. Nos primeiros dias o corpo ainda não mostrou nada, e a cabeça desiste antes.\n\nO Bumbum Sob Medida foi feito pra isso: plano ajustado ao seu corpo e 3 escudos extras pra um dia perdido não zerar a sua sequência. R$ 67.', E'Quero o Sob Medida', null, null),
  (E'eb_d4b', E'Não desiste no dia 4, {{1}}.', null, null, null, null),
  (E'eb_barriga', E'O bumbum acordou. Agora é a barriga, {{1}}.', E'O Barriga de Biquíni é do mesmo jeito do ritual: poucos minutos, em casa, sem academia. R$ 47.\n\nEntrando até {{2}}, o Shot Ativa Bumbum vai de presente.', E'Quero a barriga', null, null),
  (E'eb_barrigab', E'O próximo passo é a barriga, {{1}}.', null, null, null, null),
  (E'eb_kit', E'Dia 10: R$ 31,90 de economia no kit, {{1}}.', E'Montei um kit: Bumbum Sob Medida + Barriga de Biquíni + Shot Ativa Bumbum. Separados dão R$ 128,90. No kit, R$ 97.', E'Quero o kit', null, null),
  (E'eb_kitb', E'O resto do corpo entra junto, {{1}}.', null, null, null, null),
  (E'eb_d21', E'Dia 21: hora da foto de comparação, {{1}}.', E'Hoje é o dia 21 do seu ritual.\n\nTire a foto de lado, no mesmo lugar e com a mesma roupa do dia 1, e compare no app. Depois me conta como ficou.', E'Abrir o app', E'Quer me contar como ficou? Fale com a Bia no WhatsApp', null),
  (E'eb_reembolso', E'Recebemos o seu pedido de reembolso, {{1}}.', E'Recebemos o pedido de reembolso do pedido #{{2}}. Ele segue normalmente, você não precisa fazer mais nada.\n\nSe o problema foi tempo ou dúvida sobre o ritual, a versão de 1 minuto está no app. Se quiser, me conta o motivo.', E'Abrir o app', E'Quer me contar o motivo? Fale com a Bia no WhatsApp', null),
  (E'eb_clique', E'Você chegou até o pagamento e parou, {{1}}.', E'Aqui é a Bia, do Efeito Biquíni. Normalmente é um de três: o valor, a dúvida se funciona ou o tempo.\n\nSão menos de R$ 3 por dia, 7 dias de garantia e 7 minutos na cama. Seu link já vai preenchido.', E'Voltar ao pagamento', E'Quer conversar antes? Fale com a Bia no WhatsApp', null),
  (E'eb_cliqueb', E'Faltou só um passo, {{1}}.', null, null, null, null)
) as v(chave, titulo, corpo, cta, ajuda, oferta)
where x.chave = v.chave;
update eb.wa_passos set email = false where regua = 'compra' and passo = 'b1_acesso' and email;

insert into eb.wa_respostas (gatilho, audio_cfg, texto, oferta, lista, objecao, espera) values
  ('falar', 'wa_audio_falar', E'{nome}, o que te travou?\n\nEscolhe aqui embaixo que eu te respondo agora.', null, true, null, false),
  ('preco', 'wa_audio_preco', E'Dá {preco_dia} por dia nos 21 dias. Menos que um café.\n\nE tem garantia de 7 dias: se não sentir o bumbum acordar, devolvemos 100% do seu dinheiro.\n\nSeu link, com os seus dados já preenchidos:\n{link}', 'final_conversa', false, 'preco', true),
  ('funciona', 'wa_audio_funciona', E'Funciona porque não é exercício de academia. É acordar o músculo que dormiu de tanto você ficar sentada: 7 minutos na cama, antes de levantar.\n\nPor isso funciona mesmo pra quem já agachou muito e só viu a coxa crescer.\n\nSeu link:\n{link}', 'final_conversa', false, 'funciona', true),
  ('confiavel', 'wa_audio_confiavel', E'O pagamento é pela Cakto, a plataforma de pagamento. O acesso chega na hora, no seu e-mail.\n\nE tem garantia de 7 dias: não gostou, pede o dinheiro de volta, sem perguntas.\n\nSeu link:\n{link}', 'final_conversa', false, 'confiavel', true),
  ('tempo', 'wa_audio_tempo', E'São 7 minutos. Na cama, antes de levantar. Sem roupa de academia e sem sair de casa.\n\nSe dá tempo de escovar os dentes, dá tempo do ritual.\n\nSeu link:\n{link}', 'final_conversa', false, 'tempo', true),
  ('entrar', null, E'Aqui está. Os seus dados já vão preenchidos, é só escolher Pix ou cartão:\n{link}', 'final_conversa', false, null, false),
  ('pago', null, E'Se você acabou de pagar, o acesso chega no seu e-mail em alguns minutos. Se não chegar, responde aqui com o seu e-mail.', null, false, null, false),
  ('sair', null, E'Pronto. Não te mando mais mensagens por aqui.', null, false, null, false),
  ('texto', null, E'{nome}, aqui é um canal automático e eu não consigo ler mensagens. Escolhe uma opção aqui embaixo que eu te respondo na hora:', null, true, null, false),
  ('explica_sob', 'wa_audio_sob', E'O Sob Medida ajusta o ritual ao seu corpo e te dá 3 escudos extras pra um dia perdido não zerar a sua sequência.\n\nR$ 33,50 até meia-noite:\n{link}', 'downsell_conversa', false, null, false),
  ('clique', 'wa_audio_clique', E'{nome}, é um desses três? O valor, a dúvida se funciona ou o tempo.\n\nSeu link, já preenchido, é só escolher Pix ou cartão:\n{link}', 'final_conversa', false, 'multipla', true),
  ('cartao', 'wa_audio_cartao', E'{nome}, o banco às vezes barra compra online sozinho. Pelo Pix é na hora e os seus dados já vão preenchidos:\n{link}', 'final_conversa', false, 'pagamento', false),
  ('pix2', 'wa_audio_pix2', E'{nome}, aqui está o código do seu Pix. É só copiar e colar no app do banco:\n\n{pix}', null, false, 'pagamento', false),
  ('pix2_novo', null, E'{nome}, o seu Pix venceu. Gerei um link novo, com os seus dados já preenchidos:\n{link}', 'final_conversa', false, 'pagamento', false)
on conflict (gatilho) do update set audio_cfg = excluded.audio_cfg, texto = excluded.texto, oferta = excluded.oferta, lista = excluded.lista, objecao = excluded.objecao, espera = excluded.espera;
update eb.wa_respostas set imagem_cfg = 'wa_img_prova' where gatilho = 'funciona' and imagem_cfg is distinct from 'wa_img_prova';

-- Réguas. A: não comprou o front (1 pessoa = 1 régua: a última ação vence). B: compradora.
insert into eb.wa_passos (regua, passo, ordem, apos, dia, hora, template, se_janela, so_sem_toque, oferta, vence) values
  ('pix',      'p1_pix',       1, '3 min',   null, null,    'eb_pix_pendente',    'sessao', false, 'cheio',       null),
  ('pix',      'p2_quebra',    2, '40 min',  null, null,    'eb_quebra_2',        'pula',   true,  null,          null),
  ('pix',      'p3_link_novo', 3, null,      1,    '19:00', 'eb_link_novo',       'sessao', false, 'cheio',       null),
  ('pix',      'p4_final',     4, null,      2,    '19:00', 'eb_metade',          'sessao', true,  'final',       '24h'),
  ('cartao',   'p1_recusado',  1, '5 min',   null, null,    'eb_cartao_recusado', 'sessao', false, 'cheio',       null),
  ('cartao',   'p2_quebra',    2, '2 hours', null, null,    'eb_quebra_2',        'pula',   true,  null,          null),
  ('cartao',   'p3_final',     3, null,      2,    '19:00', 'eb_metade',          'sessao', false, 'final',       '24h'),
  ('abandono', 'p1_quebra',    1, '15 min',  null, null,    'eb_quebra_1',        'pula',   false, null,          null),
  ('abandono', 'p2_prova',     2, null,      1,    '10:00', 'eb_prova',           'sessao', true,  'cheio',       null),
  ('abandono', 'p3_final',     3, null,      2,    '19:00', 'eb_metade',          'sessao', false, 'final',       '24h'),
  ('lead',     'p1_quebra',    1, '20 min',  null, null,    'eb_quebra_1',        'pula',   false, null,          null),
  ('lead',     'p2_final',     2, null,      2,    '19:00', 'eb_metade',          'sessao', false, 'final',       '24h'),
  ('compra',   'b1_acesso',    1, '0 min',   null, null,    'eb_acesso',          'sessao', false, 'app',         null),
  ('compra',   'b2_plano',     2, '30 min',  null, null,    'eb_falta_plano',     'sessao', false, 'upsell_chat', null),
  ('compra',   'b4_d4',        4, null,      3,    '19:00', 'eb_d4',              'sessao', false, 'sob_medida',  null),
  ('compra',   'b5_barriga',   5, null,      7,    '19:00', 'eb_barriga',         'sessao', false, 'barriga',     '48h'),
  ('compra',   'b6_kit',       6, null,      10,   '19:00', 'eb_kit',             'sessao', false, 'kit',         null),
  ('compra',   'b7_d21',       7, null,      21,   '10:00', 'eb_d21',             'sessao', false, 'app',         null),
  ('downsell', 'b3_downsell',  1, '90 min',  null, null,    'eb_downsell',        'sessao', false, 'downsell',    'meianoite'),
  ('reembolso','r1_ajuda',     1, '10 min',  null, null,    'eb_reembolso',       'sessao', false, 'app',         null)
on conflict (regua, passo) do nothing;   -- timing ajustado no banco não é sobrescrito pela migração

-- Fase 2: passos novos, DESLIGADOS até o template estar APPROVED no Meta (ligar: update eb.wa_passos set ativo = true where (regua, passo) in (('pix','p1b_lembrete'), ('clique','c1_clique'));).
-- Trocas de template (16/12): na conta nova (número 93621-0426) os 33 templates foram criados juntos e ficam em análise juntos,
-- então não há mais motivo p/ esperar a aprovação dos novos. Só troca se o passo ainda estiver no template antigo (ajuste manual é respeitado).
update eb.wa_passos set template = 'eb_cartao_recusado2' where regua = 'cartao' and passo = 'p1_recusado' and template = 'eb_cartao_recusado';   -- "Me ajuda" → áudio do cartão
update eb.wa_passos set template = 'eb_link_novo_foto' where regua = 'pix' and passo = 'p3_link_novo' and template = 'eb_link_novo';   -- Pix D+1 com a foto de aluna no cabeçalho
-- acesso liberado sem e-mail espelho: repetido aqui porque o update lá em cima roda antes do passo existir num banco novo
update eb.wa_passos set email = false where regua = 'compra' and passo = 'b1_acesso' and email;
update eb.wa_passos set ordem = 5 where regua = 'pix' and passo = 'p4_final' and ordem = 4;
update eb.wa_passos set ordem = 4 where regua = 'pix' and passo = 'p3_link_novo' and ordem = 3;
update eb.wa_passos set ordem = 3 where regua = 'pix' and passo = 'p2_quebra' and ordem = 2;
insert into eb.wa_passos (regua, passo, ordem, apos, dia, hora, template, se_janela, so_sem_toque, oferta, vence, ativo) values
  ('pix',    'p1b_lembrete', 2, '20 min', null, null, 'eb_pix_lembrete', 'sessao', false, 'cheio', null, false),
  ('clique', 'c1_clique',    1, '20 min', null, null, 'eb_clique',       'sessao', false, 'cheio', null, false)
on conflict (regua, passo) do nothing;

-- ---------- Fase 3 (17/12): Bumbum Lisinho + Bumbum na Cadeira (order bumps) ----------
-- Templates (marketing, pt_BR) APPROVED na Meta em 18/12. Os passos/ofertas nascem desligados aqui e são ligados UMA VEZ
-- pelo bloco "Ligado em 18/12" logo depois do D5 (D1 da Dupla, Kit com 5 programas no D10, presente final = Lisinho).
insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto, variante_de, email_titulo, email_corpo, email_cta, email_ajuda) values
  ('eb_bumps', 'marketing', null, null,
   E'VOCÊ DEIXOU 2 COISAS NO CHECKOUT, {{1}}.\n\nO bumbum vai acordar. Mas ele precisa ficar ligado o dia todo (Bumbum na Cadeira) e chegar lisinho no biquíni (Bumbum Lisinho).\n\nNo app os dois custam R$ 84. Até {{2}}, os dois por R$ 37.',
   '{nome,prazo}', '[{"tipo":"url","texto":"Quero os dois"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Você deixou 2 coisas no checkout', null,
   E'Você deixou 2 coisas no checkout, {{1}}.',
   E'O ritual vai acordar o seu bumbum. Mas ele precisa de mais duas coisas pra aparecer no biquíni:\n\nFicar ligado o dia todo. Cada hora sentada, ele volta a dormir e a coxa assume. O Bumbum na Cadeira são 5 pausas de 1 minuto que você faz sentada, sem ninguém perceber.\n\nChegar lisinho na praia. Bolinha, manchinha e pele de lixa fazem você puxar a canga mesmo com o bumbum bonito. O Bumbum Lisinho é a rotina de 5 minutos no banho pra pele dele ficar lisinha e macia.\n\nNo app, os dois custam {dupla_de}. Até {{2}}, você leva os dois por {preco_dupla}, liberados no mesmo app, na hora.',
   E'Quero os dois por {preco_dupla}', null),
  ('eb_bumpsb', 'marketing', null, null,
   E'SEU BUMBUM AINDA DORME 8 HORAS POR DIA, {{1}}.\n\nO ritual acorda ele de manhã. Mas ele precisa ficar ligado o dia todo (Bumbum na Cadeira) e chegar lisinho no biquíni (Bumbum Lisinho).\n\nNo app os dois custam R$ 84. Até {{2}}, os dois por R$ 37.',
   '{nome,prazo}', '[{"tipo":"url","texto":"Quero os dois"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Você deixou 2 coisas no checkout', 'eb_bumps',
   E'Seu bumbum ainda dorme 8 horas por dia, {{1}}.', null, null, null),
  ('eb_metade_lisinho', 'marketing', null, null,
   E'METADE DO PREÇO + UM PRESENTE DE R$ 47, {{1}}.\n\n{{2}}\n\nEfeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Bumbum Lisinho vai de presente (no app ele custa R$ 47). Depois disso o link para de funcionar.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', null,
   E'Metade do preço + um presente de {preco_lisinho}, {{1}}.',
   E'{{2}}\n\nEfeito Biquíni por {preco_metade} e, entrando até {{3}}, o Bumbum Lisinho vai de presente: a rotina de 5 minutos no banho pra pele do bumbum chegar lisinha no biquíni (no app ele custa {preco_lisinho}). Depois disso o link para de funcionar.',
   E'Quero com o presente', null),
  ('eb_metade_lisinhob', 'marketing', null, null,
   E'TEM UM PRESENTE DE R$ 47 COM O SEU NOME, {{1}}.\n\n{{2}}\n\nEfeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Bumbum Lisinho vai de presente (no app ele custa R$ 47). Depois disso o link para de funcionar.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', 'eb_metade_lisinho',
   E'Tem um presente de {preco_lisinho} com o seu nome, {{1}}.', null, null, null),
  ('eb_kit5', 'marketing', null, null,
   E'5 PROGRAMAS. R$ 245 SEPARADOS. R$ 97 NO KIT, {{1}}.\n\nSob Medida + Barriga de Biquíni + Shot Ativa Bumbum + Bumbum na Cadeira + Bumbum Lisinho, tudo liberado no mesmo app, na hora.',
   '{nome}', '[{"tipo":"url","texto":"Quero o kit"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Dia 10: o kit completo', null,
   E'5 programas. {kit5_de} separados. {preco_kit} no kit, {{1}}.',
   E'Você já está no ritual. O kit junta tudo que vem depois dele, no mesmo app:\n\nBumbum Sob Medida: o seu plano, o diário de evolução e a lupa dos movimentos.\nBarriga de Biquíni: 14 dias de hábitos e o Termômetro do Inchaço.\nShot Ativa Bumbum: o hábito da manhã que fecha o ritual.\nBumbum na Cadeira: 5 pausas de 1 minuto pra ele não dormir de novo no trabalho.\nBumbum Lisinho: a pele do bumbum lisinha pro biquíni.\n\nSeparados, {kit5_de}. No kit, {preco_kit}. Libera tudo na hora, com 7 dias de garantia.',
   E'Quero o kit completo', null),
  ('eb_kit5b', 'marketing', null, null,
   E'O CORPO TODO PELO PREÇO DE 1 E MEIO, {{1}}.\n\nSob Medida + Barriga de Biquíni + Shot Ativa Bumbum + Bumbum na Cadeira + Bumbum Lisinho. Separados dão R$ 245. No kit, R$ 97, tudo liberado no mesmo app, na hora.',
   '{nome}', '[{"tipo":"url","texto":"Quero o kit"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Dia 10: o kit completo', 'eb_kit5',
   E'O corpo todo pelo preço de 1 e meio, {{1}}.', null, null, null)
on conflict (chave) do update set categoria = excluded.categoria, header = excluded.header, header_cfg = excluded.header_cfg,
  corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes, email_assunto = excluded.email_assunto, variante_de = excluded.variante_de,
  email_titulo = excluded.email_titulo, email_corpo = excluded.email_corpo, email_cta = excluded.email_cta, email_ajuda = excluded.email_ajuda;
-- e-mail do D7 (barriga): âncora do preço do app (o template do WhatsApp não muda, pra não voltar pra análise)
update eb.wa_textos set email_corpo = E'O Barriga de Biquíni é do mesmo jeito do ritual: poucos minutos, em casa, sem academia. No app ele custa R$ 67; por esta mensagem, R$ 47.\n\nEntrando até {{2}}, o Shot Ativa Bumbum vai de presente.'
where chave = 'eb_barriga' and email_corpo not like '%R$ 67%';
-- D1 19h da compradora: Dupla (Lisinho + Cadeira) por R$ 37, 48 h. Desligado até o eb_bumps ser APPROVED (ver acima).
insert into eb.wa_passos (regua, passo, ordem, apos, dia, hora, template, se_janela, so_sem_toque, oferta, vence, ativo) values
  ('compra', 'b1b_bumps', 3, null, 1, '19:00', 'eb_bumps', 'sessao', false, 'dupla', '48h', false)
on conflict (regua, passo) do nothing;

-- ---------- D5 da compradora (17/12): "5 erros" ----------
-- Dia 5 é quando bate o "não está funcionando" e o pedido de reembolso (garantia de 7 dias). Conteúdo de apoio, sem oferta: o link leva ao app.
-- Templates eb_d5_erros / eb_d5_errosb (marketing) APPROVED em 18/12. O passo nasce só por e-mail (whatsapp = false) e o bloco
-- "Ligado em 18/12" abaixo liga o WhatsApp uma vez (o e-mail continua junto: é passo de apoio).
insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto, variante_de, email_titulo, email_corpo, email_cta, email_ajuda, email_oferta) values
  ('eb_d5_erros', 'marketing', null, null,
   E'DIA 5: ANTES DE ACHAR QUE NÃO ESTÁ FUNCIONANDO, LEIA ISTO, {{1}}.\n\nQuase nunca o problema é o ritual. É um destes 5 erros:\n\n1. Esperar ver no espelho na 1ª semana. Ela é pra acordar o bumbum; o espelho vem com as semanas.\n2. Fazer rápido. Devagar, apertando o bumbum 2 segundos lá em cima. Dor de verdade não é sinal de resultado: pare e me chame.\n3. Pular o dia da preguiça. São 7 minutos, na cama.\n4. Dormir pouco.\n5. Quase nada de proteína no prato.\n\nQual desses é o seu? Me conta aqui que eu te ajudo a ajustar.',
   '{nome}', '[{"tipo":"url","texto":"Abrir o ritual de hoje"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]', '5 erros que apagam o resultado do ritual', null,
   E'{{1}}, antes de achar que não está funcionando, leia isto',
   E'Hoje é o seu 5º dia de ritual. É justo aqui que muita mulher desiste, e quase nunca o problema é o ritual: é um destes 5 erros. Todos têm conserto, e nenhum custa nada.\n\n'
   || E'1. Esperar ver no espelho na 1ª semana. A 1ª semana é para acordar o bumbum: você começa a sentir ele trabalhando. O espelho vem com as semanas. Tire uma foto hoje e outra no dia 21, e compare as duas.\n\n'
   || E'2. Fazer rápido. Rápido, o movimento vira exercício de coxa. Faça devagar, aperte o bumbum 2 segundos lá em cima e desça contando. Sentir o bumbum cansado é normal. Dor de verdade (fisgada, joelho, lombar) não é sinal de resultado: pare e me chame.\n\n'
   || E'3. Pular o dia da preguiça. São 7 minutos e dá pra fazer na cama. Metade feita vale mais que dia pulado. Marque no app: ver a sequência ajuda a não largar.\n\n'
   || E'4. Dormir pouco. O músculo se recupera enquanto você dorme. Noite curta, ritual rende menos.\n\n'
   || E'5. Comer quase nada de proteína. Não é dieta e não tem meta de grama: só coloque uma proteína em cada refeição (ovo, frango, carne, peixe, feijão ou iogurte).\n\n'
   || E'Qual desses é o seu? Me conta no WhatsApp que eu te ajudo a ajustar. E se ainda não fez o ritual de hoje, ele está aqui:',
   'Abrir o ritual de hoje', 'Falar com a Bia no WhatsApp', 'app'),
  ('eb_d5_errosb', 'marketing', null, null,
   E'5 ERROS QUE APAGAM O SEU RESULTADO, {{1}}.\n\nQuase nunca o problema é o ritual. É um destes 5 erros:\n\n1. Esperar ver no espelho na 1ª semana. Ela é pra acordar o bumbum; o espelho vem com as semanas.\n2. Fazer rápido. Devagar, apertando o bumbum 2 segundos lá em cima. Dor de verdade não é sinal de resultado: pare e me chame.\n3. Pular o dia da preguiça. São 7 minutos, na cama.\n4. Dormir pouco.\n5. Quase nada de proteína no prato.\n\nQual desses é o seu? Me conta aqui que eu te ajudo a ajustar.',
   '{nome}', '[{"tipo":"url","texto":"Abrir o ritual de hoje"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]', '5 erros que apagam o resultado do ritual', 'eb_d5_erros',
   E'5 erros que apagam o seu resultado, {{1}}', null, null, null, 'app')
on conflict (chave) do update set categoria = excluded.categoria, corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes,
  email_assunto = excluded.email_assunto, variante_de = excluded.variante_de, email_titulo = excluded.email_titulo, email_corpo = excluded.email_corpo,
  email_cta = excluded.email_cta, email_ajuda = excluded.email_ajuda, email_oferta = excluded.email_oferta;
insert into eb.wa_passos (regua, passo, ordem, apos, dia, hora, template, se_janela, so_sem_toque, oferta, vence, ativo, email, whatsapp) values
  ('compra', 'b4b_erros', 4, null, 5, '10:00', 'eb_d5_erros', 'sessao', false, 'app', null, true, true, false)
on conflict (regua, passo) do nothing;
-- (19/12) o template eb_d5_erros tem botão de link (/r/{{1}}): sem oferta o passo não gerava link e a Meta recusava o envio
update eb.wa_passos set oferta = 'app' where regua = 'compra' and passo = 'b4b_erros' and oferta is null;

-- ---------- Ligado em 18/12: os 8 templates de 17/12 foram APPROVED ----------
-- Roda UMA VEZ (marca eb.config.fase3_ligada_em): se o dono desligar algo depois, reaplicar a migração não religa.
do $$ begin
  if not exists (select 1 from eb.config where chave = 'fase3_ligada_em') then
    update eb.wa_passos set ativo = true where regua = 'compra' and passo = 'b1b_bumps';                              -- D1 da Dupla (R$ 37)
    update eb.wa_passos set template = 'eb_kit5' where regua = 'compra' and passo = 'b6_kit' and template = 'eb_kit';  -- D10: kit com 5 programas
    update eb.config set valor = 'lisinho' where chave = 'wa_presente_final' and valor = 'cha';                       -- D2 final: metade + Lisinho
    update eb.wa_passos set whatsapp = true where regua = 'compra' and passo = 'b4b_erros';                            -- D5 também no WhatsApp
    insert into eb.config (chave, valor, descricao) values ('fase3_ligada_em', now()::text,
      'Fase 3 + D5 ligados uma vez (templates aprovados em 18/12); reaplicar a migração não religa');
  end if;
end $$;

-- ---------- Fase 4 (17/12): templates de UTILIDADE em escada ----------
-- Meta cobra menos por utilidade. Os templates eb_u_* têm o mesmo papel dos de marketing atuais, com menos cara de venda (degrau 1;
-- ver docs/recuperacao-whatsapp.md, "Utilidade em escada"). Criados na Meta em 17/12 como UTILITY. Os de marketing seguem como reserva.
-- Regras:
--  · `liberado` = false até o template ser APPROVED **como UTILITY** na Meta. A régua só troca para um eb_u_* liberado.
--    Ligar os aprovados (um comando só, depois de conferir na Meta):
--      update eb.wa_textos set liberado = true where chave in ('eb_u_…', …);   -- só os APPROVED + UTILITY
--      select eb.wa_ligar_utilidade();                                          -- troca o template dos passos (lista no fim desta seção)
--    Voltou MARKETING? Fica liberado = false: o passo continua no template de marketing atual e o eb_u_* desce um degrau (nome novo).
--  · `essencial` = aviso que a pessoa precisa receber (Pix, cartão recusado, acesso, reembolso): sai mesmo depois de "Não quero receber"
--    e não conta no teto. Todo o resto (marketing ou utilidade de venda) respeita o "Não quero receber", o teto e o espaçamento.
--  · `email_de` = o e-mail do passo continua com a copy do template antigo (as variáveis são remapeadas por nome).
alter table eb.wa_textos add column if not exists essencial boolean not null default false;
alter table eb.wa_textos add column if not exists liberado boolean not null default true;
alter table eb.wa_textos add column if not exists email_de text;
update eb.wa_textos set essencial = true
 where chave in ('eb_pix_pendente', 'eb_pix_lembrete', 'eb_cartao_recusado', 'eb_cartao_recusado2', 'eb_acesso', 'eb_reembolso') and not essencial;

insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto, email_de, liberado) values
  ('eb_u_quebra_1', 'utility', null, null,
   E'Oi, {{1}}. Aqui é a Bia, do Efeito Biquíni. Seu pedido ficou em aberto no pagamento. {{2}}\n\nO problema não é o seu 🍑. Me diz uma coisa: {{3}}\n\nNão é genética e não é falta de treino: ele dormiu de tanto você ficar sentada. Posso te falar uma coisa?',
   '{nome,contexto,cena}', '[{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_quebra_1', false),
  ('eb_u_quebra_2', 'utility', null, null,
   E'Oi, {{1}}. Aqui é a Bia, do Efeito Biquíni. Seu pedido #{{2}} ({{3}}) ainda está aguardando pagamento.\n\n{{4}}\n\nSão 7 minutos na cama, antes de levantar, pra acordar o seu 🍑. Não deixa isso pra depois: posso te ajudar a concluir?',
   '{nome,pedido,produto,contexto}', '[{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_quebra_2', false),
  ('eb_u_prova', 'utility', 'video', 'wa_video_prova',
   E'Oi, {{1}}. Gravei esse vídeo pra quem fez o Teste do 🍑 Adormecido, como você. {{2}}\n\nNão é genética e não é falta de treino: o seu 🍑 dormiu de tanto você ficar sentada. São 7 minutos na cama, antes de levantar.\n\nO resultado do seu teste e o seu ritual de 21 dias continuam salvos no botão abaixo.',
   '{nome,cena}', '[{"tipo":"url","texto":"Ver meu ritual"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_prova', false),
  ('eb_u_link_novo', 'utility', null, null,
   E'Oi, {{1}}. O Pix do seu pedido #{{2}} venceu. O seu ritual, não.\n\nGerei um link novo com os seus dados já preenchidos. É só escolher Pix ou cartão, leva 1 minuto. Amanhã cedo, antes de levantar, você já pode fazer o dia 1.',
   '{nome,pedido}', '[{"tipo":"url","texto":"Abrir meu link"},{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_link_novo_foto', false),
  ('eb_u_metade', 'utility', null, null,
   E'Oi, {{1}}. Sobre o seu pedido do Efeito Biquíni que ficou em aberto: {{2}}\n\nPra o dinheiro não ser o motivo, o valor do seu pedido foi atualizado de R$ 47 para R$ 23,50, válido até {{3}}. É o mesmo ritual de 21 dias, com a garantia de 7 dias.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Concluir pelo novo valor"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_metade', false),
  ('eb_u_metade_shot', 'utility', null, null,
   E'Oi, {{1}}. Sobre o seu pedido do Efeito Biquíni que ficou em aberto: {{2}}\n\nPra o dinheiro não ser o motivo, o valor do seu pedido foi atualizado de R$ 47 para R$ 23,50, com o Shot Ativa 🍑 incluído (o hábito da manhã que fecha o ritual). Esse valor vale até {{3}}, no botão abaixo.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Concluir com o Shot"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_metade_shot', false),
  ('eb_u_metade_lisinho', 'utility', null, null,
   E'Oi, {{1}}. Sobre o seu pedido do Efeito Biquíni que ficou em aberto: {{2}}\n\nPra o dinheiro não ser o motivo, o valor do seu pedido foi atualizado de R$ 47 para R$ 23,50, com o 🍑 Lisinho incluído (a rotina de 5 minutos no banho pra pele chegar lisinha no biquíni). Esse valor vale até {{3}}, no botão abaixo.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Concluir com o Lisinho"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_metade_lisinho', false),
  ('eb_u_clique', 'utility', null, null,
   E'Oi, {{1}}. Aqui é a Bia, do Efeito Biquíni. Você abriu o link de pagamento, mas o pedido não foi concluído.\n\nNormalmente é um de três: o valor, a dúvida se funciona ou o tempo. São menos de R$ 3 por dia, 7 dias de garantia e 7 minutos na cama. Seus dados ficaram salvos no link.\n\nToca em Me ajuda que eu te falo direto.',
   '{nome}', '[{"tipo":"url","texto":"Voltar ao pagamento"},{"tipo":"quick_reply","texto":"Me ajuda","payload":"clique"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_clique', false),
  ('eb_u_plano', 'utility', null, null,
   E'Oi, {{1}}. Seu acesso ao Efeito Biquíni (pedido #{{2}}) está liberado. ✅\n\nFalta uma escolha antes do dia 1: responder umas perguntinhas pra montar o seu plano, no seu horário e do jeito do seu corpo. Leva 1 minuto.',
   '{nome,pedido}', '[{"tipo":"url","texto":"Montar meu plano"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_falta_plano', false),
  ('eb_u_downsell', 'utility', null, null,
   E'Oi, {{1}}. Sobre o 🍑 Sob Medida que você viu hoje no chat, depois da sua compra. Você disse não e eu entendo.\n\nEle ajusta o ritual ao seu corpo e te dá 3 escudos pra um dia perdido não zerar a sua sequência. O valor de R$ 33,50 fica disponível pra você até meia-noite de hoje. Depois volta pra R$ 67.',
   '{nome}', '[{"tipo":"url","texto":"Quero por R$ 33,50"},{"tipo":"quick_reply","texto":"Me explica","payload":"explica_sob"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_downsell', false),
  ('eb_u_bumps', 'utility', null, null,
   E'Oi, {{1}}. Dois itens que apareceram no seu checkout ficaram de fora do pedido.\n\nO ritual acorda o seu 🍑 de manhã. Mas ele precisa ficar ligado o dia todo (🍑 na Cadeira: 5 pausas de 1 minuto, sentada) e chegar lisinho no biquíni (🍑 Lisinho: 5 minutos no banho).\n\nNo app os dois custam R$ 84. Até {{2}}, você pode adicionar os dois por R$ 37.',
   '{nome,prazo}', '[{"tipo":"url","texto":"Adicionar os dois"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_bumps', false),
  ('eb_u_d4', 'utility', null, null,
   E'Oi, {{1}}. Amanhã é o dia 4 do seu ritual, e é aqui que muita gente larga. Não é preguiça: nos primeiros dias o corpo ainda não mostrou nada, e a cabeça desiste antes.\n\nPra não perder a sequência, o 🍑 Sob Medida ajusta o plano ao seu corpo e dá 3 escudos extras pra um dia perdido não zerar tudo. R$ 67, no app.',
   '{nome}', '[{"tipo":"url","texto":"Ver o Sob Medida"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_d4', false),
  ('eb_u_d5', 'utility', null, null,
   E'Oi, {{1}}. Dia 5 do seu ritual: se parecer que não está funcionando, quase nunca o problema é o ritual. É um destes 5 erros:\n\n1. Esperar ver no espelho na 1ª semana. Ela é pra acordar o 🍑; o espelho vem com as semanas.\n2. Fazer rápido. Devagar, apertando o 🍑 2 segundos lá em cima. Dor de verdade não é sinal de resultado: pare e me chame.\n3. Pular o dia da preguiça. São 7 minutos, na cama.\n4. Dormir pouco.\n5. Quase nada de proteína no prato.\n\nQual desses é o seu? Me conta aqui que eu te ajudo a ajustar.',
   '{nome}', '[{"tipo":"url","texto":"Abrir o ritual de hoje"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_d5_erros', false),
  ('eb_u_barriga', 'utility', null, null,
   E'Oi, {{1}}. Hoje fecha a semana 1 do seu ritual: o seu 🍑 já está acordando. O próximo passo é a barriga.\n\nO Barriga de Biquíni é do mesmo jeito do ritual: poucos minutos, em casa, sem academia. R$ 47. Até {{2}}, o Shot Ativa 🍑 vai junto, sem custo.',
   '{nome,prazo}', '[{"tipo":"url","texto":"Quero a barriga"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_barriga', false),
  ('eb_u_kit', 'utility', null, null,
   E'Oi, {{1}}. Hoje é o dia 10 do seu ritual. O 🍑 acordou; o resto do corpo pode vir junto.\n\nOs outros programas do app estão num kit: 🍑 Sob Medida + Barriga de Biquíni + Shot Ativa 🍑 + 🍑 na Cadeira + 🍑 Lisinho. Separados dão R$ 245. No kit, R$ 97, tudo liberado no mesmo app, na hora.',
   '{nome}', '[{"tipo":"url","texto":"Quero o kit"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   null, 'eb_kit5', false),
  ('eb_u_d21', 'utility', null, null,
   E'Oi, {{1}}. Hoje é o dia 21 do seu ritual (pedido #{{2}}). Você chegou até o fim. 🎉\n\nTire a foto de lado, no mesmo lugar e com a mesma roupa do dia 1, e compare no app. A diferença que o espelho do dia a dia esconde aparece lado a lado.',
   '{nome,pedido}', '[{"tipo":"url","texto":"Abrir o app"}]',
   null, 'eb_d21', false)
on conflict (chave) do update set categoria = excluded.categoria, header = excluded.header, header_cfg = excluded.header_cfg,
  corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes, email_de = excluded.email_de;   -- `liberado` não volta a false numa reaplicação
-- link do e-mail quando o passo do WhatsApp não tem oferta (quebra, D5): o mesmo do template antigo
update eb.wa_textos u set email_oferta = o.email_oferta from eb.wa_textos o
 where o.chave = u.email_de and u.email_oferta is distinct from o.email_oferta;

-- Kit com 6 programas (marketing, reserva p/ quem comprou fora de época, depois de 09/02/2027: ainda não está em nenhum passo)
insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto, variante_de, email_titulo, email_corpo, email_cta, email_ajuda) values
  ('eb_kit6', 'marketing', null, null,
   E'6 PROGRAMAS. R$ 272 SEPARADOS. R$ 97 NO KIT, {{1}}.\n\n🍑 Sob Medida + Barriga de Biquíni + Shot Ativa 🍑 + 🍑 na Cadeira + 🍑 Lisinho + Protocolo Véspera, tudo liberado no mesmo app, na hora.',
   '{nome}', '[{"tipo":"url","texto":"Quero o kit"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Dia 10: o kit completo', null,
   E'6 programas. {kit6_de} separados. {preco_kit} no kit, {{1}}.',
   E'Você já está no ritual. O kit junta tudo que vem depois dele, no mesmo app:\n\nBumbum Sob Medida: o seu plano, o diário de evolução e a lupa dos movimentos.\nBarriga de Biquíni: 14 dias de hábitos e o Termômetro do Inchaço.\nShot Ativa Bumbum: o hábito da manhã que fecha o ritual.\nBumbum na Cadeira: 5 pausas de 1 minuto pra ele não dormir de novo no trabalho.\nBumbum Lisinho: a pele do bumbum lisinha pro biquíni.\nProtocolo Véspera: o roteiro da manhã de um dia importante, da roupa à pose da foto.\n\nSeparados, {kit6_de}. No kit, {preco_kit}. Libera tudo na hora, com 7 dias de garantia.',
   E'Quero o kit completo', null),
  ('eb_kit6b', 'marketing', null, null,
   E'O CORPO TODO, 6 PROGRAMAS, POR R$ 97, {{1}}.\n\n🍑 Sob Medida + Barriga de Biquíni + Shot Ativa 🍑 + 🍑 na Cadeira + 🍑 Lisinho + Protocolo Véspera. Separados dão R$ 272. No kit, R$ 97, tudo liberado no mesmo app, na hora.',
   '{nome}', '[{"tipo":"url","texto":"Quero o kit"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Dia 10: o kit completo', 'eb_kit6',
   E'O corpo todo, 6 programas, por {preco_kit}, {{1}}.', null, null, null)
on conflict (chave) do update set categoria = excluded.categoria, corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes,
  email_assunto = excluded.email_assunto, variante_de = excluded.variante_de, email_titulo = excluded.email_titulo, email_corpo = excluded.email_corpo,
  email_cta = excluded.email_cta, email_ajuda = excluded.email_ajuda;

-- Troca o template dos passos para a versão de utilidade **liberada**. Idempotente; devolve o que trocou.
-- eb_u_metade_shot/_lisinho não têm passo: a régua troca na hora, se liberados (ver eb.regua_tick). eb_u_quebra_2 também é usado
-- no lugar do eb_u_quebra_1 p/ quem já recebeu algo e tem pedido.
-- Passos que estavam desligados só por falta de template aprovado (D1 da Dupla, WhatsApp do D5) são ligados junto.
create or replace function eb.wa_ligar_utilidade() returns jsonb language plpgsql as $$
declare v jsonb := '[]'::jsonb; r record;
begin
  for r in
    update eb.wa_passos p set template = m.u,
           ativo = case when p.passo = 'b1b_bumps' then true else p.ativo end,
           whatsapp = case when p.passo = 'b4b_erros' then true else p.whatsapp end
      from (values ('eb_u_quebra_1', 'abandono', 'p1_quebra'), ('eb_u_quebra_1', 'lead', 'p1_quebra'),
                   ('eb_u_quebra_2', 'pix', 'p2_quebra'), ('eb_u_quebra_2', 'cartao', 'p2_quebra'),
                   ('eb_u_prova', 'abandono', 'p2_prova'), ('eb_u_link_novo', 'pix', 'p3_link_novo'),
                   ('eb_u_metade', 'pix', 'p4_final'), ('eb_u_metade', 'cartao', 'p3_final'), ('eb_u_metade', 'abandono', 'p3_final'), ('eb_u_metade', 'lead', 'p2_final'),
                   ('eb_u_clique', 'clique', 'c1_clique'), ('eb_u_plano', 'compra', 'b2_plano'), ('eb_u_downsell', 'downsell', 'b3_downsell'),
                   ('eb_u_bumps', 'compra', 'b1b_bumps'), ('eb_u_d4', 'compra', 'b4_d4'), ('eb_u_d5', 'compra', 'b4b_erros'),
                   ('eb_u_barriga', 'compra', 'b5_barriga'), ('eb_u_kit', 'compra', 'b6_kit'), ('eb_u_d21', 'compra', 'b7_d21')) m(u, regua, passo)
      join eb.wa_textos t on t.chave = m.u and t.liberado and t.categoria = 'utility'
     where p.regua = m.regua and p.passo = m.passo and p.template <> m.u
    returning p.regua, p.passo, p.template
  loop
    v := v || jsonb_build_object('regua', r.regua, 'passo', r.passo, 'template', r.template);
  end loop;
  return v;
end $$;

-- ---------- E-mail em cascata (17/12, decisão do dono) ----------
-- O e-mail não sai mais no mesmo instante do WhatsApp nos passos de marketing: sai `email_atraso` depois (padrão 3 h, na janela 08–22h),
-- e só se ela não clicou, não respondeu e não comprou nesse meio-tempo (é o 2º toque, não uma cópia). Urgentes (1ª reação, Pix, cartão,
-- acesso, downsell, reembolso, utilidade e o D5) seguem com o e-mail junto. Quem não tem WhatsApp utilizável recebe o passo só por e-mail, na hora.
alter table eb.wa_envios add column if not exists email_em timestamptz;   -- e-mail agendado: quando sai
alter table eb.wa_envios add column if not exists email_motivo text;      -- por que o e-mail agendado não saiu (clicou | respondeu | comprou | reembolso | suprimido | vencido)
create index if not exists wa_envios_email_agendado on eb.wa_envios (email_em) where email_status = 'agendado';
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'eb' and table_name = 'wa_passos' and column_name = 'email_atraso') then
    alter table eb.wa_passos add column email_atraso interval;   -- null = e-mail junto com o WhatsApp
    update eb.wa_passos p set email_atraso = interval '3 hours' from eb.wa_textos t
     where t.chave = p.template and t.categoria = 'marketing' and p.whatsapp and p.email and not p.ignora_janela and p.passo <> 'b4b_erros';
  end if;
end $$;

-- ---------- Jornada: evento do WhatsApp/e-mail no eb.events + PostHog ----------
create or replace function eb.visitante_de(p_contact bigint) returns text language sql stable as $$
  select v.visitor_id from eb.contact_visitors cv join eb.visitors v using (visitor_id)
  where cv.contact_id = p_contact and not v.is_bot order by v.last_seen desc limit 1
$$;
update eb.wa_passos set ignora_janela = true
 where (regua, passo) in (('pix', 'p1_pix'), ('cartao', 'p1_recusado'), ('abandono', 'p1_quebra'), ('lead', 'p1_quebra'), ('compra', 'b1_acesso'), ('downsell', 'b3_downsell'), ('reembolso', 'r1_ajuda'))
   and not ignora_janela;
-- urgente (1ª reação) manda o e-mail junto: num banco novo o atraso da cascata foi gravado antes deste ajuste (ex.: downsell)
update eb.wa_passos set email_atraso = null where ignora_janela and email_atraso is not null;

-- grava o evento (id determinístico: reenvio não duplica) e devolve o item p/ o lote do PostHog (null se já existia)
create or replace function eb.wa_evento(p_id text, p_contact bigint, p_visitor text, p_nome text, p_props jsonb, p_page text default 'whatsapp')
returns jsonb language plpgsql as $$
declare v_vid text := coalesce(nullif(p_visitor, ''), eb.visitante_de(p_contact)); v_ins int;
begin
  insert into eb.events (event_id, visitor_id, name, ts, page, props, is_bot, capi)
  values (left(p_id, 80), v_vid, p_nome, now(), p_page, coalesce(p_props, '{}'::jsonb) || jsonb_build_object('contact_id', p_contact, 'server', true), false, false)
  on conflict (event_id) do nothing;
  get diagnostics v_ins = row_count;
  if v_ins = 0 or (v_vid is null and p_contact is null) then return null; end if;
  -- sem visitante conhecido (comprou sem passar pelo site): pessoa própria no PostHog, por contato
  return jsonb_build_object('event', p_nome, 'distinct_id', coalesce(v_vid, 'contact_' || p_contact), 'timestamp', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'properties', coalesce(p_props, '{}'::jsonb) || jsonb_build_object('page', p_page, '$lib', 'eb-server'));
end $$;

create or replace function eb.posthog_lote(p_itens jsonb) returns jsonb language sql stable as $$
  select case when eb.cfg('posthog_key') = '' or coalesce(jsonb_array_length(p_itens), 0) = 0 then null
    else jsonb_build_object('api_key', eb.cfg('posthog_key'), 'batch', p_itens) end
$$;

-- ---------- Links (redirecionador /r/<id>) ----------
drop function if exists eb.wa_destino(text, bigint, text, text, text, text, text, text, text);   -- assinatura antiga (sem variante)
drop function if exists eb.wa_destino(text, bigint, text, text, text, text, text, text, text, text);   -- sem canal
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
    when 'anamnese'   then eb.cfg('site_url') || '/anamnese/'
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
  elsif p_oferta = 'anamnese' then   -- ficha: e-mail (acha a compra) + pedido
    q := concat_ws('&', 'e=' || eb.urlenc(p_email), case when p_ref ~ '^[A-Za-z0-9-]{4,80}$' then 't=' || p_ref end);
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

-- id do link de descadastro do e-mail: sair-<envio>-<assinatura> (sem assinatura não dá pra descadastrar os outros)
create or replace function eb.sair_id(p_envio bigint) returns text language sql stable as $$
  select 'sair-' || p_envio || '-' || substr(md5(p_envio::text || '|' || eb.cfg('segredo_links')), 1, 10)
$$;

-- ---------- E-mail da régua (copy própria, HTML com botão) ----------
create or replace function eb.html_esc(p text) returns text language sql immutable as $$
  select replace(replace(replace(replace(replace(coalesce(p, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#39;')
$$;

-- HTML do e-mail. p = { titulo, preheader, imagem, imagem_link, paragrafos: [texto | {pix: código}], cta: {texto, url}, ajuda: {texto, url}, sair_url }
-- Tudo passa por escape (o nome vem do formulário do cliente). Estilos inline (Gmail/Outlook ignoram <style>).
create or replace function eb.email_html(p jsonb) returns text language plpgsql stable as $$
declare h text; x jsonb; v_txt text;
begin
  h := '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px">' || eb.html_esc(p->>'preheader') || '</div>'
    || '<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1b2a3a">';
  if nullif(p->>'imagem', '') is not null then
    h := h || case when nullif(p->>'imagem_link', '') is not null then '<a href="' || eb.html_esc(p->>'imagem_link') || '">' else '' end
      || '<img src="' || eb.html_esc(p->>'imagem') || '" alt="" width="472" style="width:100%;max-width:472px;height:auto;border:0;border-radius:12px;display:block;margin:0 0 20px">'
      || case when nullif(p->>'imagem_link', '') is not null then '</a>' else '' end;
  end if;
  h := h || '<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#1b2a3a">' || eb.html_esc(p->>'titulo') || '</h1>';
  for x in select * from jsonb_array_elements(coalesce(p->'paragrafos', '[]'::jsonb)) loop
    if jsonb_typeof(x) = 'object' then
      h := h || '<div style="margin:0 0 20px;padding:14px;background:#f4f6f8;border:1px dashed #9fb0c0;border-radius:10px;font-family:Consolas,Menlo,monospace;font-size:13px;line-height:1.4;word-break:break-all;color:#1b2a3a">'
             || eb.html_esc(x->>'pix') || '</div>';
    else
      v_txt := x #>> '{}';
      h := h || '<p style="margin:0 0 16px;font-size:16px;line-height:1.55">' || replace(eb.html_esc(v_txt), E'\n', '<br>') || '</p>';
    end if;
  end loop;
  if nullif(p->'cta'->>'url', '') is not null then
    h := h || '<p style="margin:24px 0"><a href="' || eb.html_esc(p->'cta'->>'url')
      || '" style="background:#E0663B;color:#ffffff;text-decoration:none;padding:15px 26px;border-radius:10px;font-weight:bold;font-size:16px;display:inline-block">'
      || eb.html_esc(p->'cta'->>'texto') || '</a></p>';
  end if;
  if nullif(p->'ajuda'->>'url', '') is not null then
    h := h || '<p style="margin:0 0 20px;font-size:15px;line-height:1.5"><a href="' || eb.html_esc(p->'ajuda'->>'url')
      || '" style="color:#1f8a4c;font-weight:bold;text-decoration:underline">' || eb.html_esc(p->'ajuda'->>'texto') || '</a></p>';
  end if;
  h := h || '<p style="margin:24px 0 0;font-size:15px;line-height:1.5;color:#1b2a3a">Bia · Efeito Biquíni</p>';
  if nullif(p->>'sair_url', '') is not null then
    h := h || '<p style="margin:24px 0 0;padding-top:14px;border-top:1px solid #e3e8ee;font-size:12px;line-height:1.5;color:#7a8794">Você recebeu este e-mail porque se interessou pelo Efeito Biquíni. Não quer mais receber e-mails? <a href="'
      || eb.html_esc(p->>'sair_url') || '" style="color:#7a8794;text-decoration:underline">Sair da lista</a></p>';
  end if;
  return h || '</div>';
end $$;

-- Monta o e-mail de um template. Copy própria (email_titulo/corpo/cta/ajuda); a versão B herda corpo/cta/ajuda do A e tem o próprio título (o gancho do teste A/B).
-- p_vals = mesmas variáveis do template ({{1}}…); p_cta_url = link rastreado do e-mail (/r/<id>, canal email); null = e-mail sem botão.
create or replace function eb.wa_email_json(t eb.wa_textos, p_vals text[], p_cta_url text, p_envio bigint) returns jsonb language plpgsql stable as $$
declare a eb.wa_textos; v_cid bigint; v_tit text; v_corpo text; v_cta text; v_ajuda text; v_par jsonb := '[]'::jsonb; raw text; v_pixn int;
        v_img text; v_imgl text; v_pre text; v_j jsonb; v_primeira text;
begin
  -- utilidade (eb_u_*): o e-mail é o do template de reserva (`email_de`), com as variáveis remapeadas por nome
  if t.email_de is not null and t.email_corpo is null then
    select * into a from eb.wa_textos where chave = t.email_de;
    if a.chave is not null then
      return eb.wa_email_json(a, array(select coalesce(p_vals[array_position(t.vars, x)], '') from unnest(a.vars) with ordinality u(x, n) order by n), p_cta_url, p_envio);
    end if;
  end if;
  if t.variante_de is not null then select * into a from eb.wa_textos where chave = t.variante_de; end if;
  v_corpo := coalesce(t.email_corpo, a.email_corpo);
  v_cta := coalesce(t.email_cta, a.email_cta);
  v_ajuda := coalesce(t.email_ajuda, a.email_ajuda);
  v_tit := t.email_titulo;
  v_cid := (select w.contact_id from eb.wa_envios w where w.id = p_envio);   -- braço de preço dela (teste 37 × 47)
  v_corpo := eb.precos_txt(v_corpo, v_cid); v_tit := eb.precos_txt(v_tit, v_cid); v_cta := eb.precos_txt(v_cta, v_cid);   -- {preco_cheio}, {preco_lisinho}, {kit5_de}… (19/12)
  if v_corpo is null then   -- sem copy de e-mail: cai no texto do WhatsApp (o teste garante que nenhum template chega aqui)
    v_primeira := split_part(t.corpo, E'\n', 1);
    v_tit := coalesce(v_tit, v_primeira);
    v_corpo := substr(t.corpo, length(v_primeira) + 3);
  end if;
  v_cta := coalesce(v_cta, (select b->>'texto' from jsonb_array_elements(t.botoes) b where b->>'tipo' = 'url' limit 1), 'Abrir');
  select u.i into v_pixn from unnest(t.vars) with ordinality u(x, i) where u.x = 'pix';
  foreach raw in array string_to_array(v_corpo, E'\n\n') loop
    if v_pixn is not null and btrim(raw) = '{{' || v_pixn || '}}' then
      v_par := v_par || jsonb_build_array(jsonb_build_object('pix', coalesce(p_vals[v_pixn], '')));
    elsif btrim(raw) <> '' then
      v_par := v_par || to_jsonb(eb.wa_render(btrim(raw), p_vals));
    end if;
  end loop;
  if t.header = 'video' then v_img := eb.cfg('wa_img_prova_video'); v_imgl := eb.cfg(t.header_cfg);
  elsif t.header = 'image' then v_img := eb.cfg(t.header_cfg); end if;
  v_pre := left(regexp_replace(coalesce((select x #>> '{}' from jsonb_array_elements(v_par) x where jsonb_typeof(x) = 'string' limit 1), ''), '\s+', ' ', 'g'), 110);
  v_j := jsonb_build_object(
    'assunto', coalesce(t.email_assunto, 'Efeito Biquíni'), 'preheader', v_pre, 'titulo', eb.wa_render(v_tit, p_vals), 'paragrafos', v_par,
    'imagem', nullif(v_img, ''), 'imagem_link', nullif(v_imgl, ''),
    'cta', case when p_cta_url is not null then jsonb_build_object('texto', v_cta, 'url', p_cta_url) end,
    'ajuda', case when v_ajuda is not null and eb.cfg('wa_numero_ajuda') <> '' then jsonb_build_object('texto', v_ajuda,
               'url', 'https://wa.me/' || eb.cfg('wa_numero_ajuda') || '?text=' || eb.urlenc(eb.cfg('wa_ajuda_texto'))) end,
    'sair_url', eb.cfg('site_url') || '/r/' || eb.sair_id(p_envio));
  return v_j || jsonb_build_object('html', eb.email_html(v_j));
end $$;

drop function if exists eb.wa_novo_link(bigint, bigint, text, text, timestamptz);
create or replace function eb.wa_novo_link(p_envio bigint, p_contact bigint, p_oferta text, p_destino text, p_vence timestamptz, p_canal text default 'whatsapp')
returns text language plpgsql as $$
declare v_id text;
begin
  if p_destino is null then return null; end if;
  loop
    v_id := substr(md5(random()::text || clock_timestamp()::text || coalesce(p_envio, 0)), 1, 10);
    begin
      insert into eb.wa_links (id, envio_id, contact_id, oferta, destino, vence_em, canal)
      values (v_id, p_envio, p_contact, p_oferta, p_destino, p_vence, coalesce(p_canal, 'whatsapp'));
      return v_id;
    exception when unique_violation then null;
    end;
  end loop;
end $$;

-- clique no /r/<id>: conta, registra na jornada e devolve p/ onde mandar
create or replace function eb.wa_clique(p_id text, p_ip text default null, p_ua text default null) returns jsonb language plpgsql as $$
declare l eb.wa_links; e eb.wa_envios; ph jsonb; vencido boolean;
begin
  select * into l from eb.wa_links where id = left(coalesce(p_id, ''), 20);
  if l.id is null then return jsonb_build_object('ok', false, 'destino', eb.cfg('site_url') || '/oferta/'); end if;
  if eb.is_bot(p_ip, p_ua) or coalesce(p_ua, '') ~* '^whatsapp/' then   -- pré-visualização do WhatsApp/robô: não conta
    return jsonb_build_object('ok', true, 'robo', true, 'destino', l.destino);
  end if;
  vencido := l.vence_em is not null and now() > l.vence_em;
  update eb.wa_links set cliques = cliques + 1, primeiro_clique = coalesce(primeiro_clique, now()), ultimo_clique = now() where id = l.id;
  -- clique no link do e-mail fica em email_clicou_em: não conta como clique do WhatsApp (nem dispara a régua "clique")
  if l.canal = 'email' then
    update eb.wa_envios set email_clicou_em = coalesce(email_clicou_em, now()) where id = l.envio_id returning * into e;
  else
    update eb.wa_envios set clicou_em = coalesce(clicou_em, now()) where id = l.envio_id returning * into e;
  end if;
  ph := eb.wa_evento('wa_clk_' || l.id || '_' || (select cliques from eb.wa_links where id = l.id), l.contact_id, e.visitor_id,
        'wa_link_click', jsonb_build_object('regua', e.regua, 'passo', e.passo, 'oferta', l.oferta, 'vencido', vencido, 'link', l.id,
                                            'canal', coalesce(e.tipo, 'template'), 'via', l.canal, 'variante', e.variante, 'grupo', e.grupo));
  -- decisão do dono (15/12): clicou depois do prazo? abre a mesma oferta mesmo assim (sem bloqueio); o evento guarda 'vencido' p/ análise
  return jsonb_build_object('ok', true, 'vencido', vencido, 'destino', l.destino,
    'posthog', eb.posthog_lote(case when ph is null then '[]'::jsonb else jsonb_build_array(ph) end));
end $$;

-- ---------- Estado da pessoa ----------
create or replace function eb.wa_compradora(p_contact bigint, p_email text) returns boolean language sql stable as $$
  select exists (select 1 from eb.orders o where o.produto = 'front' and o.status = 'paid'
                 and (o.contact_id = p_contact or (p_email is not null and o.email = p_email)))
$$;

create or replace function eb.wa_tem(p_contact bigint, p_email text, p_produtos text[]) returns boolean language sql stable as $$
  select exists (select 1 from eb.orders o where o.produto = any (p_produtos) and o.status = 'paid'
                 and (o.contact_id = p_contact or (p_email is not null and o.email = p_email)))
$$;

create or replace function eb.wa_janela_aberta(p_tel text, p_agora timestamptz default now()) returns boolean language sql stable as $$
  select exists (select 1 from eb.wa_entrada where telefone = p_tel and recebido_em <= p_agora and recebido_em > p_agora - interval '23 hours 45 minutes')
$$;

create or replace function eb.wa_tocou(p_tel text, p_desde timestamptz) returns boolean language sql stable as $$
  select exists (select 1 from eb.wa_entrada where telefone = p_tel and recebido_em >= p_desde and coalesce(gatilho, '') <> 'sair')
$$;

-- viu o 50% (popup de saída) ou já entrou no checkout com METADE?
create or replace function eb.wa_viu_metade(p_contact bigint, p_email text) returns boolean language sql stable as $$
  select exists (select 1 from eb.events e join eb.contact_visitors cv using (visitor_id)
                 where cv.contact_id = p_contact and e.name in ('exit_offer_view', 'exit_offer_click'))
      or exists (select 1 from eb.orders o where upper(coalesce(o.cupom, '')) = 'METADE' and (o.contact_id = p_contact or o.email = p_email))
$$;

-- preço da oferta "final": metade; quem já viu a metade ganha um presente (config wa_presente_final: Shot ou, desde 17/12, Bumbum Lisinho)
create or replace function eb.wa_oferta_final(p_contact bigint, p_email text) returns text language sql stable as $$
  select case when not eb.wa_viu_metade(p_contact, p_email) then 'metade'
              when eb.cfg('wa_presente_final') = 'lisinho' then 'metade_lisinho' else 'metade_shot' end
$$;

-- "cheio" = último preço visto (quem viu o 50% continua com 50%)
create or replace function eb.wa_oferta_cheio(p_contact bigint, p_email text) returns text language sql stable as $$
  select case when eb.wa_viu_metade(p_contact, p_email) then 'metade' else 'cheio' end
$$;

-- oferta válida agora numa conversa: link de metade ainda vivo vence; senão o último preço visto
create or replace function eb.wa_oferta_conversa(p_contact bigint, p_email text) returns text language sql stable as $$
  select coalesce(
    (select l.oferta from eb.wa_links l where l.contact_id = p_contact and l.oferta in ('metade', 'metade_shot', 'metade_lisinho')
       and (l.vence_em is null or l.vence_em > now()) order by l.criado_em desc limit 1),
    eb.wa_oferta_cheio(p_contact, p_email))
$$;

-- brindes: Shot de presente p/ quem pagou o front com METADE depois de receber a oferta "metade_shot",
-- Bumbum Lisinho p/ quem pagou com METADE depois da "metade_lisinho" (17/12), e Shot p/ quem pagou a Barriga depois da oferta da barriga.
-- O workflow de acesso soma isso aos produtos.
create or replace function eb.brindes(p_email text) returns text[] language sql stable as $$
  select coalesce(array_agg(distinct g.brinde order by g.brinde), '{}') from eb.orders o
  cross join lateral (values ('cha', 'metade_shot', 'front'), ('lisinho', 'metade_lisinho', 'front'), ('cha', 'barriga', 'barriga')) as g(brinde, oferta, produto)
  where o.email = lower(p_email) and o.status = 'paid' and o.produto = g.produto
    and (g.produto <> 'front' or upper(coalesce(o.cupom, '')) = 'METADE')
    and exists (select 1 from eb.wa_envios w join eb.contacts c on c.contact_id = w.contact_id
                where (w.contact_id = o.contact_id or c.email = o.email)
                  and w.status in ('enviado', 'entregue', 'lido', 'pendente')
                  and coalesce(w.enviado_em, w.criado_em) <= coalesce(o.pago_em, o.criado_em)
                  and w.oferta = g.oferta)
$$;

-- ---------- Montagem da mensagem ----------
create or replace function eb.wa_render(p_corpo text, p_vals text[]) returns text language plpgsql immutable as $$
declare r text := p_corpo; i int;
begin
  for i in 1 .. coalesce(array_length(p_vals, 1), 0) loop
    r := replace(r, '{{' || i || '}}', coalesce(p_vals[i], ''));
  end loop;
  return r;
end $$;

-- corpo do POST /messages da Graph API (template) — o n8n só acrescenta messaging_product/to
create or replace function eb.wa_template_json(t eb.wa_textos, p_vals text[], p_link text, p_envio bigint) returns jsonb language plpgsql stable as $$
declare comps jsonb := '[]'::jsonb; b jsonb; i int := 0; params jsonb;
begin
  if t.header in ('video', 'image') then
    comps := comps || jsonb_build_array(jsonb_build_object('type', 'header', 'parameters',
      jsonb_build_array(jsonb_build_object('type', t.header, t.header, jsonb_build_object('link', eb.cfg(t.header_cfg))))));
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('type', 'text', 'text',
           left(regexp_replace(coalesce(x, '-'), '\s*\n\s*|\t|\s{4,}', ' ', 'g'), 900)) order by n), '[]')
    into params from unnest(p_vals) with ordinality u(x, n);
  if jsonb_array_length(params) > 0 then
    comps := comps || jsonb_build_array(jsonb_build_object('type', 'body', 'parameters', params));
  end if;
  for b in select * from jsonb_array_elements(t.botoes) loop
    if b->>'tipo' = 'url' and p_link is not null then
      comps := comps || jsonb_build_array(jsonb_build_object('type', 'button', 'sub_type', 'url', 'index', i::text,
        'parameters', jsonb_build_array(jsonb_build_object('type', 'text', 'text', p_link))));
    elsif b->>'tipo' = 'quick_reply' then
      comps := comps || jsonb_build_array(jsonb_build_object('type', 'button', 'sub_type', 'quick_reply', 'index', i::text,
        'parameters', jsonb_build_array(jsonb_build_object('type', 'payload', 'payload', (b->>'payload') || ':' || p_envio))));
    end if;
    i := i + 1;
  end loop;
  return jsonb_build_object('type', 'template', 'template', jsonb_build_object('name', t.chave,
    'language', jsonb_build_object('code', eb.cfg('wa_idioma')), 'components', comps));
end $$;

-- mesmo conteúdo do template, como mensagem livre da conversa aberta (24 h; grátis). UMA mensagem só (a régua do n8n manda mensagens[0]).
-- A Graph API não aceita botão de link + botões de resposta na mesma mensagem livre. Regras:
--  · link + respostas rápidas → botões de RESPOSTA (as opções aparecem como botão, "Não quero receber" sempre incluso) e o link vai no fim do corpo; SEM rodapé
--  · só link → botão de link (cta_url), sem rodapé
--  · só respostas rápidas → botões de resposta (até 3)
--  · foto/vídeo do cabeçalho do template vai junto: header da mensagem interativa; sem botões, vira imagem/vídeo com legenda (16/12)
create or replace function eb.wa_sessao_json(t eb.wa_textos, p_vals text[], p_link text, p_envio bigint) returns jsonb language plpgsql stable as $$
declare v_body text := left(eb.wa_render(t.corpo, p_vals), 1024); v_url jsonb; v_qr jsonb; v_hdr jsonb; v_midia text;
begin
  if t.header in ('image', 'video') then
    v_midia := nullif(btrim(coalesce(eb.cfg(t.header_cfg), '')), '');
    if v_midia is not null then
      v_hdr := jsonb_build_object('type', t.header, t.header, jsonb_build_object('link', v_midia));
    end if;
  end if;
  select b into v_url from jsonb_array_elements(t.botoes) b where b->>'tipo' = 'url' limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('type', 'reply', 'reply', jsonb_build_object(
           'id', (x.b->>'payload') || ':' || p_envio, 'title', left(x.b->>'texto', 20))) order by x.is_sair, x.n), '[]'::jsonb)
    into v_qr from (
      select b, n, (b->>'payload' = 'sair') is_sair, row_number() over (order by (b->>'payload' = 'sair') desc, n) rk
      from jsonb_array_elements(t.botoes) with ordinality z(b, n) where b->>'tipo' = 'quick_reply') x
    where x.rk <= 3;   -- "sair" tem prioridade (nunca fica de fora); aparece por último
  if v_url is not null and p_link is not null and jsonb_array_length(v_qr) > 0 then
    return jsonb_build_array(jsonb_build_object('type', 'interactive', 'interactive', jsonb_strip_nulls(jsonb_build_object('type', 'button',
      'header', v_hdr,
      'body', jsonb_build_object('text', left(v_body, 1020 - length(p_link)) || E'\n\n' || p_link),
      'action', jsonb_build_object('buttons', v_qr)))));
  elsif v_url is not null and p_link is not null then
    return jsonb_build_array(jsonb_build_object('type', 'interactive', 'interactive', jsonb_strip_nulls(jsonb_build_object('type', 'cta_url',
      'header', v_hdr,
      'body', jsonb_build_object('text', v_body),
      'action', jsonb_build_object('name', 'cta_url', 'parameters', jsonb_build_object('display_text', left(v_url->>'texto', 20), 'url', p_link))))));
  elsif jsonb_array_length(v_qr) > 0 then
    return jsonb_build_array(jsonb_build_object('type', 'interactive', 'interactive', jsonb_strip_nulls(jsonb_build_object('type', 'button',
      'header', v_hdr,
      'body', jsonb_build_object('text', v_body), 'action', jsonb_build_object('buttons', v_qr)))));
  end if;
  if v_hdr is not null then
    return jsonb_build_array(jsonb_build_object('type', t.header, t.header, jsonb_build_object('link', v_midia,
      'caption', left(v_body || coalesce(E'\n\n' || p_link, ''), 1024))));
  end if;
  return jsonb_build_array(jsonb_build_object('type', 'text', 'text', jsonb_build_object('preview_url', p_link is not null,
    'body', v_body || coalesce(E'\n\n' || p_link, ''))));
end $$;

-- lista de dúvidas (mensagem interativa, só dentro da conversa aberta)
create or replace function eb.wa_lista(p_texto text) returns jsonb language sql stable as $$
  select jsonb_build_object('type', 'interactive', 'interactive', jsonb_build_object(
    'type', 'list', 'body', jsonb_build_object('text', left(p_texto, 1024)),
    'action', jsonb_build_object('button', 'Escolher', 'sections', jsonb_build_array(jsonb_build_object('title', 'Me conta', 'rows', jsonb_build_array(
      jsonb_build_object('id', 'preco', 'title', 'Preço'),
      jsonb_build_object('id', 'funciona', 'title', 'Funciona pra mim?'),
      jsonb_build_object('id', 'confiavel', 'title', 'É confiável?'),
      jsonb_build_object('id', 'tempo', 'title', 'Não tenho tempo'),
      jsonb_build_object('id', 'entrar', 'title', 'Quero entrar agora'),
      jsonb_build_object('id', 'sair', 'title', 'Não quero receber')))))))
$$;

-- quando o passo vence (B: barriga no D7 p/ quem escolheu barriga no chat, D14 p/ outra área, D21 sem chat)
create or replace function eb.wa_passo_due(p eb.wa_passos, p_t0 timestamptz, p_contact bigint) returns timestamptz language plpgsql stable as $$
declare v_dia int := p.dia; v_area text;
begin
  if p.regua = 'acesso' and p.passo = 'a1_acesso' then return p_t0 + make_interval(mins => eb.vsl_min()); end if;   -- (27/12) e-mail de acesso
  if p.passo = 'b5_barriga' and (eb.vsl_desde() is null or p_t0 < eb.vsl_desde()) then   -- (27/12) upsell só com o vídeo: D7 para todas
    select f.payload->>'area' into v_area from eb.forms f
    where f.tipo = 'chat_upsell' and f.contact_id = p_contact and f.payload ? 'area' order by f.recebido_em desc limit 1;
    v_dia := case when v_area ilike '%barriga%' then 7 when v_area is not null then 14 else 21 end;
  end if;
  -- 1ª reação a uma ação recente (ignora_janela): sai na hora, a qualquer horário. Os demais passos (2ª quebra, agendados dia + hora) respeitam a janela de envio.
  if p.ignora_janela and p.apos is not null then return p_t0 + p.apos; end if;
  return eb.wa_na_janela(case when p.apos is not null then p_t0 + p.apos
           else ((eb.local(p_t0)::date + v_dia) + p.hora) at time zone 'America/Sao_Paulo' end);
end $$;

-- ============================================================
-- RÉGUA: escolhe o próximo passo de cada pessoa, reserva (sem duplicar) e devolve o que enviar
-- ============================================================
-- conta no teto de mensagens pagas e no espaçamento? marketing e as utilidades de venda (eb_u_*); avisos (Pix, acesso…) e o D21 (só conteúdo) não
create or replace function eb.wa_conta_teto(p_chave text, p_categoria text) returns boolean language sql immutable as $$
  select p_categoria = 'marketing' or (coalesce(p_chave, '') like 'eb\_u\_%' and p_chave <> 'eb_u_d21')
$$;

-- e-mail barrado? "Sair" (optout) barra tudo menos os avisos essenciais (convite da ficha, acesso, Pix…); invalido/manual barram tudo
create or replace function eb.email_suprimido(p_mail text, p_essencial boolean) returns boolean language sql stable as $$
  select p_mail is not null and exists (select 1 from eb.wa_supressao s where s.chave = p_mail and s.canal = 'email'
                                        and (s.motivo <> 'optout' or not coalesce(p_essencial, false)))
$$;

-- Evento de venda p/ o PostHog (e eb.events, id determinístico: 1x por pedido). distinct_id = visitante do site (sck do checkout) ou o
-- visitante do contato; sem nenhum, pessoa própria por contato. arm: front pela oferta (z3eh8ft = 47); o resto pelo braço da pessoa.
create or replace function eb.venda_evento(p_order text, p_nome text, p_ts timestamptz) returns jsonb language plpgsql as $$
declare o eb.orders; v_vid text; v_arm text; v_props jsonb; v_ins int;
begin
  select * into o from eb.orders where order_id = p_order;
  if o.order_id is null then return null; end if;
  v_vid := coalesce(o.visitor_id, eb.visitante_de(o.contact_id));
  v_arm := case when o.produto = 'front' and o.oferta_id = coalesce(nullif(eb.cfg('front_oferta_47'), ''), 'z3eh8ft') then '47'
                when o.produto = 'front' and o.oferta_id is not null then '37'
                else coalesce((select v.arm from eb.visitors v where v.visitor_id = v_vid and v.arm in ('37', '47')), eb.front_arm(o.contact_id)) end;
  v_props := jsonb_build_object('order_id', o.order_id, 'product', o.produto, 'offer_type', coalesce(o.offer_type, 'main'), 'oferta_id', o.oferta_id,
    'value', coalesce(o.valor_venda, o.amount), 'amount', o.amount, 'net', o.net, 'currency', 'BRL', 'method', o.metodo, 'coupon', o.cupom,
    'arm', v_arm, 'status', o.status, 'side', 'server', 'contact_id', o.contact_id,
    '$set', jsonb_build_object('comprou_' || coalesce(o.produto, 'x'), p_nome = 'purchase'));
  insert into eb.events (event_id, visitor_id, name, ts, page, props, is_bot, capi, arm)
  values (left(p_nome || '_' || o.order_id, 80), v_vid, p_nome, p_ts, 'servidor', v_props, false, false, v_arm)
  on conflict (event_id) do nothing;
  get diagnostics v_ins = row_count;
  if v_ins = 0 then return null; end if;
  return jsonb_build_object('event', p_nome, 'distinct_id', coalesce(v_vid, 'contact_' || o.contact_id),
    'timestamp', to_char(p_ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'properties', v_props || jsonb_build_object('page', 'servidor', '$lib', 'eb-server', '$insert_id', left(p_nome || '_' || o.order_id, 80)));
end $$;

create or replace function eb.regua_tick(p_agora timestamptz default now(), p_limite int default 200)
returns jsonb language plpgsql as $$
declare
  v_modo text := eb.cfg('wa_modo');
  i record; ps eb.wa_passos; t eb.wa_textos; t2 eb.wa_textos; nx eb.wa_passos;
  v_due timestamptz; v_due_nx timestamptz; v_var text; v_grupo text; v_motivo text; v_tipo text; v_status text; v_id bigint;
  v_oferta text; v_vence timestamptz; v_link text; v_vals text[]; v_msgs jsonb; v_ret jsonb := '[]'::jsonb;
  v_ph jsonb := '[]'::jsonb; ev jsonb; v_custo numeric; v_teto int; v_usados int; v_nome text; v_dor eb.dor_textos;
  v_tel text; v_email_ok boolean; v_n int := 0; v_feitos bigint[] := '{}'; v_ctx text; v_destino text; v_url text;
  v_janela boolean; r eb.wa_respostas; v_em jsonb; v_elink text; v_eof text;
  v_wa boolean; v_email_em timestamptz; w2 eb.wa_envios; v_quem text; v_vence2 timestamptz; v_conv int := 0;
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
      select o.contact_id, o.telefone, o.email, o.nome, o.visitor_id, 'compra' regua, o.order_id ref, coalesce(fx.em, coalesce(o.pago_em, o.criado_em)) t0,
             o.is_test, o.order_id pedido, coalesce(o.produto_nome, 'Efeito Biquíni') produto, null::text pix_code, o.status
      from eb.orders o
      left join lateral (select min(f.recebido_em) em from eb.forms f
                         where eb.anamnese_desde() is not null and coalesce(o.pago_em, o.criado_em) >= eb.anamnese_desde()
                           and coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump')
                           and f.tipo = 'anamnese' and (f.contact_id = o.contact_id or lower(f.email) = o.email or f.payload->>'pedido' = o.order_id)) fx on true
      where o.produto = 'front' and o.status = 'paid' and coalesce(o.pago_em, o.criado_em) > p_agora - interval '23 days'
        and o.contact_id is not null
        and (fx.em is not null or eb.anamnese_desde() is null or coalesce(o.pago_em, o.criado_em) < eb.anamnese_desde()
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
        select distinct on (c.contact_id) c.contact_id, null::text, null::text, null::text, e.visitor_id, 'downsell_ficha',
               'dsf_' || c.contact_id || '_' || eb.local(e.ts)::date, e.ts, false, null::text, e.props->>'product', null::text, null::text
        from eb.events e join eb.contact_visitors c using (visitor_id)
        where e.name in ('upsell_offer_view', 'downsell_offer_view') and e.props->>'page' = 'anamnese' and e.props->>'product' in ('acelerador', 'barriga')
          and e.ts > p_agora - interval '1 day'
        order by c.contact_id, e.ts desc) dsf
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
    order by (x.regua = 'liberado') desc, (x.regua = 'convite'), x.t0   -- acesso primeiro; convite das antigas por último (não atrasa compra nova)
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
              order by p.ordem loop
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
    if t.chave is not null and not t.liberado then select * into t from eb.wa_textos where chave = t.email_de; end if;   -- utilidade ainda não aprovada: usa o template de reserva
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
    elsif not v_wa and p_agora - v_due > interval '1 day' then
      v_motivo := 'atrasado';   -- só e-mail (D5): compra antiga na 1ª ativação do passo não recebe o "dia 5" semanas depois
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

    -- condições por régua/passo
    if v_motivo is null then
      if i.regua in ('pix', 'cartao', 'abandono', 'lead', 'clique') and eb.wa_compradora(i.contact_id, i.mail) then v_motivo := 'comprou';
      elsif i.regua = 'pix' and ps.passo in ('p1_pix', 'p1b_lembrete') and (i.status <> 'waiting_payment' or i.pix_code is null) then v_motivo := 'pix_nao_pendente';
      -- clicou no link e não comprou: já gerou Pix / teve cartão recusado depois do clique (as réguas pix/cartão cuidam) ou já recebeu este passo há menos de 48 h
      elsif i.regua = 'clique' and exists (select 1 from eb.orders o where o.contact_id = i.contact_id and o.produto = 'front' and o.criado_em > i.t0
                                           and o.status in ('waiting_payment', 'refused')) then v_motivo := 'em_outra_regua';
      elsif i.regua = 'clique' and exists (select 1 from eb.wa_envios w where w.contact_id = i.contact_id and w.regua = 'clique' and w.tipo <> 'nenhum'
                                           and w.status not in ('pulado', 'falhou') and w.criado_em > p_agora - interval '48 hours') then v_motivo := 'recente';
      elsif i.regua in ('compra', 'downsell', 'ficha', 'liberado', 'convite', 'downsell_ficha') and exists (select 1 from eb.orders o where o.produto = 'front' and o.status in ('refunded', 'chargedback')
              and (o.contact_id = i.contact_id or o.email = i.mail)) then v_motivo := 'reembolsou';
      elsif i.regua in ('compra', 'downsell', 'ficha', 'liberado', 'convite', 'downsell_ficha') and exists (select 1 from eb.order_events x join eb.orders o using (order_id)
              where x.evento = 'refund_requested' and o.produto = 'front' and (o.contact_id = i.contact_id or o.email = i.mail)) then v_motivo := 'pediu_reembolso';
      elsif ps.passo = 'b2_plano' and (coalesce((select metodo from eb.orders where order_id = i.ref), '') <> 'pix'
              or exists (select 1 from eb.events e join eb.contact_visitors cv using (visitor_id)
                         where cv.contact_id = i.contact_id and e.name = 'upsell_view' and e.ts >= i.t0 - interval '10 min')) then v_motivo := 'viu_o_chat';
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
        if exists (select 1 from eb.wa_envios w where w.contact_id = i.contact_id and w.tipo = 'template' and eb.wa_conta_teto(w.template, w.categoria)
                   and w.status not in ('pulado', 'falhou') and w.criado_em > p_agora - interval '20 hours') then v_motivo := 'espacamento'; end if;
      else
        v_teto := eb.cfg('wa_teto_a')::int;
        select count(*) into v_usados from eb.wa_envios w where w.contact_id = i.contact_id and w.tipo = 'template' and eb.wa_conta_teto(w.template, w.categoria)
          and w.status not in ('pulado', 'falhou') and w.regua in ('pix', 'cartao', 'abandono', 'lead', 'clique') and w.criado_em > p_agora - interval '72 hours';
      end if;
      if v_motivo is null and v_usados >= v_teto then v_motivo := 'teto'; end if;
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
               when 'meianoite' then ((eb.local(i.t0)::date + 1)::timestamp) at time zone 'America/Sao_Paulo' end;

    v_status := case when v_motivo is not null then 'pulado' when v_modo = 'dry_run' then 'dry_run' else 'pendente' end;
    v_custo := case when v_status = 'pulado' or v_tipo in ('sessao', 'email') then 0
               when t.categoria = 'marketing' then eb.cfg('wa_custo_marketing')::numeric else eb.cfg('wa_custo_utilidade')::numeric end;

    -- e-mail em cascata: nos passos com email_atraso, o e-mail só sai depois (e só se ela não agiu no WhatsApp)
    v_email_em := case when v_motivo is null and v_wa and ps.email and ps.email_atraso is not null then eb.wa_na_janela(p_agora + ps.email_atraso) end;
    insert into eb.wa_envios (contact_id, visitor_id, telefone, email, regua, passo, ref, tipo, template, categoria, oferta, status, motivo, modo,
                              custo, is_test, variante, grupo, email_status, email_em)
    values (i.contact_id, i.vid, case when v_wa then v_tel end, i.mail, i.regua, ps.passo, i.ref, case when v_motivo is null then v_tipo else 'nenhum' end, t.chave,
            t.categoria, v_oferta, v_status, v_motivo, v_modo, v_custo, i.is_test, v_var, v_grupo,
            case when v_motivo is not null or not ps.email then null when i.mail is null then 'sem_email'
                 when eb.email_suprimido(i.mail, t.essencial) then 'suprimido'
                 when v_email_em is not null then 'agendado' else 'pendente' end,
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
    if ps.email and v_email_em is null and i.mail is not null and not eb.email_suprimido(i.mail, t.essencial) then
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

  -- e-mails em cascata que venceram: 2º toque só p/ quem não agiu no WhatsApp
  for w2 in select w.* from eb.wa_envios w where w.email_status = 'agendado' and w.email_em <= p_agora
            order by w.email_em limit greatest(p_limite - v_n, 0) loop
    v_motivo := null;
    select l.vence_em into v_vence2 from eb.wa_links l where l.id = w2.link_id;
    if w2.clicou_em is not null or w2.email_clicou_em is not null then v_motivo := 'clicou';
    elsif w2.respondeu_em is not null then v_motivo := 'respondeu';
    elsif w2.regua not in ('compra', 'downsell') and eb.wa_compradora(w2.contact_id, w2.email) then v_motivo := 'comprou';
    elsif w2.regua in ('compra', 'downsell') and exists (select 1 from eb.orders o where o.status = 'paid' and coalesce(o.pago_em, o.criado_em) > w2.criado_em
            and (o.contact_id = w2.contact_id or o.email = w2.email)) then v_motivo := 'comprou';
    elsif w2.regua in ('compra', 'downsell') and exists (select 1 from eb.orders o where o.produto = 'front' and (o.contact_id = w2.contact_id or o.email = w2.email)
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

-- descarta o que o dry_run "gastou" antes de ligar de verdade
create or replace function eb.wa_limpar_dry_run() returns int language plpgsql as $$
declare n int;
begin
  delete from eb.wa_links where envio_id in (select id from eb.wa_envios where modo = 'dry_run');
  delete from eb.wa_envios where modo = 'dry_run';
  get diagnostics n = row_count;
  delete from eb.events where event_id like 'wa_env_%' and props->>'modo' = 'dry_run';
  return n;
end $$;

-- ---------- Resultado do envio (n8n → Graph API / SES) ----------
-- p = { envio_id, canal: whatsapp|email, ok, wamid?, status_http?, erro?: {code, message} }
create or replace function eb.wa_resultado(p jsonb) returns jsonb language plpgsql as $$
declare e eb.wa_envios; v_code int := (eb.num(p->'erro'->'code'))::int; ev jsonb; v_ok boolean := coalesce((p->>'ok')::boolean, false);
begin
  select * into e from eb.wa_envios where id = (eb.num(p->'envio_id'))::bigint;
  if e.id is null then return jsonb_build_object('ok', false, 'motivo', 'envio_desconhecido'); end if;
  if coalesce(p->>'canal', 'whatsapp') = 'email' then
    update eb.wa_envios set email_status = case when v_ok then 'enviado' else 'falhou' end,
      status = case when e.tipo = 'email' then (case when v_ok then 'enviado' else 'falhou' end) else status end,
      enviado_em = case when e.tipo = 'email' and v_ok then coalesce(enviado_em, now()) else enviado_em end
    where id = e.id;
    ev := eb.wa_evento('em_res_' || e.id, e.contact_id, e.visitor_id, case when v_ok then 'email_sent' else 'email_failed' end,
            jsonb_build_object('regua', e.regua, 'passo', e.passo, 'template', e.template, 'envio_id', e.id, 'variante', e.variante, 'grupo', e.grupo), 'email');
    if not v_ok and e.regua = 'acesso' then   -- comprou e o acesso não saiu: a régua tenta o WhatsApp e mais um e-mail; alguém precisa ver
      perform eb.alerta('whatsapp', 'email_acesso_falhou', 'pedido ' || e.ref || ' sem e-mail de acesso (' || e.passo || '): ' || left(coalesce(p->'erro'->>'message', p->>'erro', ''), 300), 'critico');
    end if;
  else
    update eb.wa_envios set status = case when v_ok then (case when status in ('entregue', 'lido') then status else 'enviado' end) else 'falhou' end,
      wamid = coalesce(eb.txt(p->'wamid', 200), wamid),
      wamids = (select array_agg(distinct x) from unnest(coalesce(wamids, '{}') || coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(p->'wamids') = 'array' then p->'wamids' else '[]'::jsonb end)), '{}') || coalesce(array[eb.txt(p->'wamid', 200)], '{}')) x where x is not null),
      enviado_em = case when v_ok then coalesce(enviado_em, now()) else enviado_em end, custo = case when v_ok then custo else 0 end,
      erro = case when not v_ok then left(coalesce(p->'erro'->>'code', '') || ' ' || coalesce(p->'erro'->>'message', p::text), 500) end,
      email_em = case when not v_ok and email_status = 'agendado' then now() else email_em end   -- WhatsApp falhou: o e-mail agendado vai já
    where id = e.id;
    ev := eb.wa_evento('wa_res_' || e.id, e.contact_id, e.visitor_id, case when v_ok then 'wa_sent' else 'wa_failed' end,
            jsonb_build_object('regua', e.regua, 'passo', e.passo, 'template', e.template, 'tipo', e.tipo, 'oferta', e.oferta,
                               'envio_id', e.id, 'erro', v_code, 'variante', e.variante, 'grupo', e.grupo));
    if not v_ok then perform eb.wa_tratar_erro(e.telefone, v_code, p->'erro'->>'message'); end if;
  end if;
  return jsonb_build_object('ok', true, 'posthog', eb.posthog_lote(case when ev is null then '[]'::jsonb else jsonb_build_array(ev) end));
end $$;

-- erros da Meta que mudam o que fazer com o número
create or replace function eb.wa_tratar_erro(p_tel text, p_code int, p_msg text) returns void language plpgsql as $$
begin
  if p_code = 131021 or (p_code = 131026 and (select count(*) from eb.wa_envios w where w.telefone = p_tel and w.status = 'falhou' and w.erro like '131026%') >= 2) then
    -- 131021 (o próprio número) suprime na hora; 131026 (não entregável: pode ser passageiro) só na 2ª vez
    insert into eb.wa_supressao (chave, canal, motivo, detalhe) values (p_tel, 'whatsapp', 'sem_whatsapp', p_code || ' ' || coalesce(p_msg, ''))
    on conflict (chave) do nothing;
  elsif p_code = 131026 then
    perform eb.alerta('whatsapp', 'entrega_131026', 'não entregável (131026) para um número: segue na régua; suprime se repetir.', 'info');
  elsif p_code = 0 then
    perform eb.alerta('whatsapp', 'rede', 'falha de rede/timeout ao falar com a Graph API (sem código da Meta). Conferir o n8n.', 'aviso');
  elsif p_code = 131049 then
    perform eb.alerta('whatsapp', 'limite_meta', 'a Meta segurou um marketing p/ preservar o engajamento (131049). Normal em volume; se subir muito, reduzir templates.', 'info');
  elsif p_code in (131048, 131056, 368) then
    perform eb.alerta('whatsapp', 'limite_envio', 'erro ' || p_code || ': ' || coalesce(p_msg, '') || '. Conferir qualidade do número.', 'critico');
  elsif p_code in (132000, 132001, 132005, 132007, 132012, 132015, 132016) then
    perform eb.alerta('whatsapp', 'template', 'erro ' || p_code || ' no template: ' || coalesce(p_msg, ''), 'critico');
  elsif p_code in (190, 10, 200) then
    perform eb.alerta('whatsapp', 'token', 'erro ' || p_code || ' (token/permissão): ' || coalesce(p_msg, ''), 'critico');
  end if;
end $$;

-- ---------- Status da Meta (webhook statuses) ----------
-- p = { wamid, status: sent|delivered|read|failed, ts, erro?: {code, title} }
-- espelha no Chatwoot o que a régua manda pela Graph (config chatwoot_espelho)
create or replace function eb.wa_espelho(p_contact bigint, p_email text) returns boolean language sql stable as $$
  select case eb.cfg('chatwoot_espelho')
    when 'todos' then true
    when 'compradoras' then coalesce(p_contact is not null and p_contact > 0 and eb.wa_compradora(p_contact, p_email), false)
    else false end
$$;

create or replace function eb.wa_status(p jsonb) returns jsonb language plpgsql as $$
declare e eb.wa_envios; v_st text := eb.txt(p->'status', 20); v_ts timestamptz := coalesce(eb.ts(p->'ts'), now()); ev jsonb; v_code int;
begin
  select * into e from eb.wa_envios where wamid = eb.txt(p->'wamid', 200) or eb.txt(p->'wamid', 200) = any(wamids) order by id desc limit 1;
  if e.id is null and exists (select 1 from eb.wa_envios w where w.telefone = eb.fone_wa(eb.txt(p->'telefone', 30)) and w.criado_em > now() - interval '10 minutes' and w.status <> 'pulado') then
    -- status chegou antes do wa_resultado gravar o wamid (ou é a 2ª mensagem de uma resposta com áudio + texto): não é atendimento humano
    return jsonb_build_object('ok', true, 'conhecido', false, 'repassar', false, 'adiado', true);
  end if;
  if e.id is null then
    -- wamid que não é da régua = mensagem enviada à mão (Chatwoot): o n8n repassa o status ao Chatwoot e a resposta da pessoa também voltará p/ lá
    if eb.fone_wa(eb.txt(p->'telefone', 30)) is not null and eb.fone_wa(eb.txt(p->'telefone', 30)) <> '' then
      insert into eb.wa_humano (telefone, ate) values (eb.fone_wa(eb.txt(p->'telefone', 30)), now() + interval '7 days')
      on conflict (telefone) do update set ate = excluded.ate, atualizado_em = now();
    end if;
    return jsonb_build_object('ok', true, 'conhecido', false, 'repassar', true);
  end if;
  if v_st = 'delivered' then
    update eb.wa_envios set entregue_em = coalesce(entregue_em, v_ts), status = case when status in ('pendente', 'enviado') then 'entregue' else status end where id = e.id;
  elsif v_st = 'read' then
    update eb.wa_envios set lido_em = coalesce(lido_em, v_ts), entregue_em = coalesce(entregue_em, v_ts),
      status = case when status in ('pendente', 'enviado', 'entregue') then 'lido' else status end where id = e.id;
  elsif v_st = 'failed' then
    v_code := (eb.num(p->'erro'->'code'))::int;
    update eb.wa_envios set status = 'falhou', custo = 0, erro = left(coalesce(v_code::text, '') || ' ' || coalesce(p->'erro'->>'title', ''), 500),
      email_em = case when email_status = 'agendado' then now() else email_em end where id = e.id;
    perform eb.wa_tratar_erro(e.telefone, v_code, p->'erro'->>'title');
  end if;
  ev := eb.wa_evento('wa_st_' || e.id || '_' || coalesce(v_st, '?'), e.contact_id, e.visitor_id, 'wa_' || coalesce(v_st, 'status'),
          jsonb_build_object('regua', e.regua, 'passo', e.passo, 'template', e.template, 'envio_id', e.id, 'erro', v_code, 'variante', e.variante, 'grupo', e.grupo));
  return jsonb_build_object('ok', true, 'conhecido', true, 'espelho', eb.wa_espelho(e.contact_id, e.email),
    'posthog', eb.posthog_lote(case when ev is null then '[]'::jsonb else jsonb_build_array(ev) end));
end $$;

-- ---------- Assinatura do webhook da Meta (X-Hub-Signature-256) ----------
-- O App Secret nunca sai do banco (nada de segredo em execução do n8n). p = { corpo: texto cru do POST, assinatura: cabeçalho }
-- Comparação em tempo constante: compara o HMAC das duas strings (a chave é o próprio segredo). Precisa da extensão pgcrypto.
do $$ begin
  create extension if not exists pgcrypto;
exception when others then
  raise notice 'pgcrypto não pôde ser criada (%): eb.wa_assinatura vai falhar até alguém criá-la', sqlerrm;
end $$;
create or replace function eb.wa_assinatura(p jsonb) returns jsonb language plpgsql stable as $$
declare v_seg bytea := convert_to(eb.cfg('wa_app_secret'), 'UTF8'); v_esp text; v_ok boolean;
begin
  if eb.cfg('wa_app_secret') = '' then return jsonb_build_object('configurado', false, 'ok', false); end if;
  v_esp := 'sha256=' || encode(hmac(convert_to(coalesce(p->>'corpo', ''), 'UTF8'), v_seg, 'sha256'), 'hex');
  v_ok := hmac(convert_to(v_esp, 'UTF8'), v_seg, 'sha256') = hmac(convert_to(coalesce(p->>'assinatura', ''), 'UTF8'), v_seg, 'sha256');
  return jsonb_build_object('configurado', true, 'ok', v_ok);
end $$;

-- ---------- Mensagem recebida → respostas automáticas ----------
-- p = { telefone, wamid, tipo, payload? (botão/lista: "gatilho:envio_id" ou id da linha), texto?, origem }
-- Devolve { acoes: [ {envio_id, espelho, mensagens:[…]} ], chatwoot: bool, repassar: bool }.
-- repassar = o n8n manda o webhook da Meta (mesmos bytes e cabeçalhos) ao Chatwoot: compradora e número desconhecido (humano);
-- botão/lista de lead conhecido fica só com o robô; texto livre de qualquer pessoa vai à caixa (16/12).
create or replace function eb.wa_entrada(p jsonb) returns jsonb language plpgsql as $$
declare
  v_tel text := eb.fone_wa(eb.txt(p->'telefone', 30)); v_payload text := lower(coalesce(eb.txt(p->'payload', 120), ''));
  v_texto text := eb.txt(p->'texto', 2000); v_gat text; v_envio bigint; v_cid bigint; c eb.contacts; v_ent bigint;
  r eb.wa_respostas; v_msgs jsonb := '[]'::jsonb; v_comp boolean; v_oferta text; v_link text; v_url text; v_vid text; v_var text;
  v_body text; v_dor eb.dor_textos; v_id bigint; ev jsonb; v_ph jsonb := '[]'::jsonb; v_preco numeric; v_vence timestamptz;
  v_norm text; v_rep boolean; v_grp text; v_obj text; v_orig text; v_pix text; v_hum boolean;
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
  end if;

  -- p/ o n8n repassar o webhook da Meta ao Chatwoot: desconhecido, compradora, telefone de teste ou número atendido à mão nos últimos 7 dias
  v_rep := v_cid is null or v_comp or eb.fone_teste(v_tel)
           or exists (select 1 from eb.wa_humano h where h.telefone = v_tel and h.ate > now());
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

-- descadastro do e-mail espelho (/r/sair-<envio_id>)
create or replace function eb.email_sair(p_envio bigint) returns jsonb language plpgsql as $$
declare e eb.wa_envios;
begin
  select * into e from eb.wa_envios where id = p_envio;
  if e.email is null then return jsonb_build_object('ok', false); end if;
  insert into eb.wa_supressao (chave, canal, motivo, detalhe) values (e.email, 'email', 'optout', 'link do e-mail') on conflict (chave) do nothing;
  perform eb.wa_evento('em_out_' || e.id, e.contact_id, e.visitor_id, 'email_optout', jsonb_build_object('envio_id', e.id, 'variante', e.variante, 'grupo', e.grupo), 'email');
  return jsonb_build_object('ok', true);
end $$;

-- ---------- /r/<id>: um só ponto de entrada p/ o nginx/n8n ----------
-- Devolve { destino, posthog }. O n8n responde 302 p/ destino e manda o lote ao PostHog.
create or replace function eb.r_resolver(p_id text, p_ip text default null, p_ua text default null) returns jsonb language plpgsql as $$
declare v_id text := left(coalesce(p_id, ''), 60); v_envio bigint; v_chave text; r jsonb;
begin
  -- descadastro do e-mail em 2 passos: o link (sair-…) só abre a página; o botão dela (sairok-…) descadastra.
  -- Robô de e-mail (Outlook/Gmail abrem links sozinhos) não descadastra ninguém.
  if v_id ~ '^sair(ok)?-[0-9]{1,18}-[0-9a-f]{10}$' then
    v_envio := split_part(v_id, '-', 2)::bigint;
    v_chave := 'sair-' || v_envio || '-' || split_part(v_id, '-', 3);
    if eb.sair_id(v_envio) <> v_chave then
      return jsonb_build_object('ok', false, 'destino', eb.cfg('site_url') || '/saiu/?ok=0');
    end if;
    if v_id like 'sair-%' or eb.is_bot(p_ip, p_ua) then
      return jsonb_build_object('ok', true, 'destino', eb.cfg('site_url') || '/saiu/?k=' || v_chave);
    end if;
    r := eb.email_sair(v_envio);
    return jsonb_build_object('ok', coalesce((r->>'ok')::boolean, false),
      'destino', eb.cfg('site_url') || '/saiu/?ok=' || case when (r->>'ok')::boolean then '1' else '0' end);
  end if;
  return eb.wa_clique(v_id, p_ip, p_ua);
end $$;

-- ---------- Progresso do app (eb-progresso) ----------
create or replace function eb.progresso_salvar(p jsonb) returns jsonb language plpgsql as $$
declare v_email text := lower(eb.txt(coalesce(p->'e', p->'email'), 120)); v_prog text := eb.txt(p->'programa', 40); v_dia int := (eb.num(p->'dia'))::int;
        v_cid bigint; ev jsonb;
begin
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or v_prog is null or v_dia is null or v_dia < 1 or v_dia > 60 then
    return jsonb_build_object('ok', false);
  end if;
  insert into eb.progresso (email, programa, dia, feito_em) values (v_email, v_prog, v_dia, coalesce(eb.ts(p->'at'), now()))
  on conflict (email, programa, dia) do nothing;
  if found then
    select contact_id into v_cid from eb.contacts where email = v_email;
    ev := eb.wa_evento('prog_' || md5(v_email || v_prog || v_dia), v_cid, eb.txt(p->'visitor_id', 80), 'ritual_day_done',
            jsonb_build_object('programa', v_prog, 'dia', v_dia), 'app');
  end if;
  return jsonb_build_object('ok', true, 'posthog', eb.posthog_lote(case when ev is null then '[]'::jsonb else jsonb_build_array(ev) end));
end $$;

create or replace function eb.progresso_ler(p_email text) returns jsonb language sql stable as $$
  select jsonb_build_object('days', coalesce(jsonb_object_agg(programa || ':' || dia, feito_em), '{}'::jsonb))
  from eb.progresso where email = lower(btrim(coalesce(p_email, '')))
$$;

-- parou 2 dias? (D4 da compradora pode sair antes) — usado pelo /dash e pela régua
create or replace function eb.wa_parou(p_email text) returns boolean language sql stable as $$
  select max(feito_em) < now() - interval '2 days' from eb.progresso where email = lower(p_email)
$$;

-- ---------- Qualidade do número ----------
-- p = resposta de GET /{phone-number-id}?fields=quality_rating,messaging_limit_tier,status,name_status,verified_name
create or replace function eb.wa_qualidade_salvar(p jsonb) returns jsonb language plpgsql as $$
declare ant eb.wa_qualidade; v_q text := upper(coalesce(eb.txt(p->'quality_rating', 20), 'UNKNOWN'));
begin
  select * into ant from eb.wa_qualidade order by id desc limit 1;
  insert into eb.wa_qualidade (quality_rating, messaging_limit, status, payload)
  values (v_q, eb.txt(coalesce(p->'messaging_limit_tier', p->'throughput'->'level'), 40), eb.txt(p->'status', 40), p);
  if v_q not in ('GREEN', 'YELLOW', 'RED') then
    perform eb.alerta('whatsapp', 'qualidade_desconhecida', 'a Meta não devolveu a nota do número (token vencido ou sem permissão?): ' || left(coalesce(p->'error'->>'message', p::text), 200), 'critico');
  end if;
  if v_q in ('YELLOW', 'RED') then
    perform eb.alerta('whatsapp', 'qualidade', 'nota do número: ' || v_q || coalesce(' (antes ' || ant.quality_rating || ')', '') ||
      '. Pausar primeiro a régua lead (wa_passos.ativo = false), depois abandono.', case when v_q = 'RED' then 'critico' else 'aviso' end);
  end if;
  if ant.messaging_limit is distinct from eb.txt(p->'messaging_limit_tier', 40) and ant.id is not null then
    perform eb.alerta('whatsapp', 'limite', 'limite de envio mudou: ' || coalesce(ant.messaging_limit, '?') || ' → ' || coalesce(p->>'messaging_limit_tier', '?'), 'info');
  end if;
  return jsonb_build_object('ok', true, 'quality', v_q);
end $$;

-- ---------- Atribuição: venda recuperada ----------
-- recuperada = pedido pago com src=wa_* (WhatsApp) ou em_* (e-mail) OU pessoa clicou num link da régua (WhatsApp ou e-mail) até 7 dias antes de pagar
drop view if exists eb.v_wa_objecoes;
drop view if exists eb.v_wa_ab;
drop view if exists eb.v_wa_vendas;
create view eb.v_wa_vendas as
select o.order_id, o.produto, o.offer_type, o.valor_venda, o.net, coalesce(o.pago_em, o.criado_em) pago_em, o.contact_id, o.email,
  case when o.src ~ '^(wa|em)_' then 'src' else 'clique' end atribuicao,
  case when o.src like 'em\_%' then 'email' when o.src like 'wa\_%' then 'whatsapp'
       when w.email_clicou_em is not null and w.email_clicou_em > coalesce(w.clicou_em, '-infinity') then 'email' else 'whatsapp' end canal,
  coalesce(substring(o.src from '^(?:wa|em)_([a-z]+)_'), w.regua) regua,
  coalesce(substring(o.src from '^(?:wa|em)_[a-z]+_([^.]+)'), w.passo) passo,
  coalesce(substring(o.src from '\.([AB])$'), w.variante) variante,
  coalesce(w.grupo, (select e2.grupo from eb.wa_envios e2 where e2.contact_id = o.contact_id and e2.regua = substring(o.src from '^(?:wa|em)_([a-z]+)_')
                      and e2.passo = substring(o.src from '^(?:wa|em)_[a-z]+_([^.]+)') and e2.grupo is not null order by e2.id desc limit 1)) grupo,
  w.id envio_id
from eb.orders o
left join lateral (
  select w.* from eb.wa_envios w
  where (w.contact_id = o.contact_id or w.email = o.email) and greatest(w.clicou_em, w.email_clicou_em) is not null
    and greatest(w.clicou_em, w.email_clicou_em) <= coalesce(o.pago_em, o.criado_em)
    and greatest(w.clicou_em, w.email_clicou_em) > coalesce(o.pago_em, o.criado_em) - interval '7 days'
  order by greatest(w.clicou_em, w.email_clicou_em) desc limit 1) w on true
where o.status = 'paid' and not o.is_test and (o.src ~ '^(wa|em)_' or w.id is not null);

-- comparação A × B dos ganchos: por template (grupo) e variante. "tocou" = respondeu (botão/texto); vendas por clique/src.
-- Pessoas distintas (pessoa recebe 1 variante só), receita por pessoa abordada = métrica de decisão; guardas: lido, tocou, clique.
create view eb.v_wa_ab as
with e as (
  select grupo, variante, count(distinct contact_id) pessoas, count(*) envios,
    count(*) filter (where entregue_em is not null) entregues, count(*) filter (where lido_em is not null) lidos,
    count(*) filter (where respondeu_em is not null) tocaram, count(*) filter (where clicou_em is not null) cliques,
    sum(custo) custo
  from eb.wa_envios where grupo is not null and variante is not null and status not in ('pulado', 'dry_run', 'pendente') and not is_test
  group by 1, 2),
v as (
  select grupo, variante, count(distinct order_id) vendas, coalesce(sum(valor_venda), 0) receita
  from eb.v_wa_vendas where grupo is not null and variante is not null group by 1, 2)
select e.grupo, e.variante, e.pessoas, e.envios, e.entregues, e.lidos, e.tocaram, e.cliques, coalesce(v.vendas, 0) vendas,
  coalesce(v.receita, 0) receita, e.custo,
  round(100.0 * e.lidos / nullif(e.entregues, 0), 1) pct_lido, round(100.0 * e.tocaram / nullif(e.entregues, 0), 1) pct_tocou,
  round(100.0 * e.cliques / nullif(e.entregues, 0), 1) pct_clique, round(coalesce(v.receita, 0) / nullif(e.pessoas, 0), 2) receita_por_pessoa
from e left join v using (grupo, variante);

-- CONVERSÃO POR ENVIO (independe de clique): 1 linha por mensagem realmente enviada (régua, exceto a conversa).
--  pagou_pedido  = o pedido que disparou a régua (Pix gerado / cartão recusado) foi pago depois do envio (só Pix e cartão têm pedido).
--  compras/receita = pedidos pagos (não teste) da mesma pessoa DEPOIS do envio, em até 7 dias (qualquer produto; compras_front = só o produto principal).
--  ultimo_toque  = nenhum outro envio da régua chegou entre este e a 1ª compra (soma sem duplicar; "assistência" = todos os envios dentro dos 7 dias).
-- É correlação, não causa: sem grupo de controle. As vendas "via clique" (v_wa_vendas) continuam como a medida mais estrita.
drop view if exists eb.v_wa_conversao;
create view eb.v_wa_conversao as
select e.id envio_id, e.contact_id, e.regua, e.passo, e.tipo, e.template, e.categoria, e.variante, e.is_test,
  coalesce(e.enviado_em, e.criado_em) enviado_em, e.entregue_em, e.lido_em, e.clicou_em, e.email_clicou_em,
  (e.regua in ('pix', 'cartao')) tem_pedido, (po.order_id is not null) pagou_pedido, po.pago_em pedido_pago_em,
  round(extract(epoch from po.pago_em - coalesce(e.enviado_em, e.criado_em)) / 60) min_ate_pagar,
  coalesce(c.n, 0) compras, coalesce(c.n_front, 0) compras_front, coalesce(c.valor, 0) receita, c.primeira compra_em,
  round(extract(epoch from c.primeira - coalesce(e.enviado_em, e.criado_em)) / 60) min_ate_compra,
  (coalesce(c.n, 0) > 0 and not exists (
     select 1 from eb.wa_envios e2
     where e2.contact_id = e.contact_id and e2.id <> e.id and e2.regua <> 'conversa' and e2.status in ('enviado', 'entregue', 'lido') and not e2.is_test
       and coalesce(e2.enviado_em, e2.criado_em) > coalesce(e.enviado_em, e.criado_em) and coalesce(e2.enviado_em, e2.criado_em) < c.primeira)) ultimo_toque
from eb.wa_envios e
left join lateral (
  select o.order_id, coalesce(o.pago_em, o.criado_em) pago_em from eb.orders o
  where e.regua in ('pix', 'cartao') and o.order_id = e.ref and o.status = 'paid' and not o.is_test
    and coalesce(o.pago_em, o.criado_em) >= coalesce(e.enviado_em, e.criado_em)
  limit 1) po on true
left join lateral (
  select count(*) n, count(*) filter (where coalesce(nullif(o.offer_type, ''), 'main') = 'main') n_front,
         sum(o.valor_venda) valor, min(coalesce(o.pago_em, o.criado_em)) primeira
  from eb.orders o
  where o.status = 'paid' and not o.is_test and (o.contact_id = e.contact_id or (o.email is not null and o.email = e.email))
    and coalesce(o.pago_em, o.criado_em) > coalesce(e.enviado_em, e.criado_em)
    and coalesce(o.pago_em, o.criado_em) <= coalesce(e.enviado_em, e.criado_em) + interval '7 days') c on true
where e.regua <> 'conversa' and e.status in ('enviado', 'entregue', 'lido');

-- objeções tocadas: 1 linha por resposta automática da conversa que trata uma objeção (preco | funciona | confiavel | tempo | multipla | pagamento).
-- origem_regua = régua do envio cujo botão foi tocado; vendas/receita = pedidos pagos cujo último clique em link da régua (7 dias antes) foi o link dessa resposta.
drop view if exists eb.v_wa_objecoes;
create view eb.v_wa_objecoes as
select e.id envio_id, e.contact_id, e.passo gatilho, e.objecao, e.origem_regua, e.variante, e.grupo, e.criado_em, e.clicou_em,
       (e.is_test or eb.fone_teste(e.telefone)) teste, coalesce(v.vendas, 0) vendas, coalesce(v.receita, 0) receita
from eb.wa_envios e
left join (select envio_id, count(distinct order_id) vendas, sum(valor_venda) receita from eb.v_wa_vendas where envio_id is not null group by 1) v on v.envio_id = e.id
where e.regua = 'conversa' and e.objecao is not null and e.status <> 'pulado';

-- ---------- Segmentos (correções: só o front; Pix vencido entra; abandono não conta quem pagou depois) ----------
create or replace view eb.seg_pix_pendente as
select o.order_id, o.nome, o.email, o.telefone, o.produto, o.oferta_nome, o.valor_venda, o.pix_code, o.pix_expira,
  o.criado_em, eb.dor_de(o.visitor_id, o.contact_id) dor_principal, o.utm_content, o.status <> 'waiting_payment' pix_vencido
from eb.orders o
where o.metodo = 'pix' and o.status in ('waiting_payment', 'canceled', 'expired') and not o.is_test
  and o.produto = 'front' and coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump')
  and not exists (select 1 from eb.orders p where (p.email = o.email or p.contact_id = o.contact_id) and p.produto = o.produto and p.status = 'paid');

create or replace view eb.seg_cartao_recusado as
select o.order_id, o.nome, o.email, o.telefone, o.produto, o.oferta_id, o.valor_venda, o.recusa_motivo, o.recusa_categoria,
  o.criado_em, eb.dor_de(o.visitor_id, o.contact_id) dor_principal, o.utm_content
from eb.orders o
where o.status = 'refused' and not o.is_test and o.produto = 'front' and coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump')
  and not exists (select 1 from eb.orders p where (p.email = o.email or p.contact_id = o.contact_id) and p.produto = o.produto and p.status = 'paid');

create or replace view eb.seg_checkout_abandonado as
select a.id, a.nome, a.email, a.telefone, a.produto, a.oferta_id, a.valor, a.checkout_url, a.criado_em,
  eb.dor_de(a.visitor_id, a.contact_id) dor_principal
from eb.checkout_abandonments a
where not a.is_test and a.produto = 'front'
  and not exists (select 1 from eb.orders p where (p.email = a.email or p.contact_id = a.contact_id) and p.produto = a.produto and p.status = 'paid');

-- ============================================================
-- /dash · bloco Recuperação (q = 'recuperacao')
-- ============================================================
-- Régua × passo, A × B dos ganchos, qualidade do número e A/B de captura (quiz × compra) com receita por visitante em 7 dias.
-- Período em dia de Brasília; p_testes = true inclui pedidos/envios de teste.
create or replace function eb.dash_recuperacao(p_de date default null, p_ate date default null, p_testes boolean default false)
returns jsonb language plpgsql stable as $$
declare
  v_de  timestamptz := (coalesce(p_de, eb.local(now())::date - 30))::timestamp at time zone 'America/Sao_Paulo';
  v_ate timestamptz := (coalesce(p_ate, eb.local(now())::date) + 1)::timestamp at time zone 'America/Sao_Paulo';
  r jsonb; q jsonb; l jsonb; a jsonb; c jsonb; s jsonb; f jsonb; res jsonb; ob jsonb; ne jsonb; tp jsonb; bt jsonb; em jsonb;
begin
  -- régua × passo
  select coalesce(jsonb_agg(x order by x->>'regua', x->>'passo'), '[]') into r from (
    select jsonb_build_object('regua', e.regua, 'passo', e.passo,
      'agendadas', count(*) filter (where e.status <> 'pulado'),
      'dry_run', count(*) filter (where e.status = 'dry_run'),
      'enviadas', count(*) filter (where e.status in ('enviado', 'entregue', 'lido')),
      'entregues', count(*) filter (where e.entregue_em is not null),
      'lidas', count(*) filter (where e.lido_em is not null),
      'toques', count(*) filter (where e.respondeu_em is not null),
      'cliques', count(*) filter (where e.clicou_em is not null),
      'puladas', count(*) filter (where e.status = 'pulado'),
      'falhas', count(*) filter (where e.status = 'falhou'),
      'custo', coalesce(sum(e.custo) filter (where e.status in ('enviado', 'entregue', 'lido')), 0),
      'vendas', coalesce(max(v.vendas), 0), 'receita', coalesce(max(v.receita), 0),
      'emails', count(*) filter (where e.email_status = 'enviado'), 'email_cliques', count(*) filter (where e.email_clicou_em is not null),
      'email_vendas', coalesce(max(ve.vendas), 0), 'email_receita', coalesce(max(ve.receita), 0),
      'com_pedido', count(*) filter (where cv.tem_pedido and e.entregue_em is not null),
      'pagaram_pedido', count(*) filter (where cv.pagou_pedido and e.entregue_em is not null),
      'compraram_7d', count(distinct e.contact_id) filter (where cv.compras > 0 and e.entregue_em is not null),
      'receita_7d', coalesce(sum(cv.receita) filter (where cv.compras > 0 and e.entregue_em is not null), 0),
      'compraram_ultimo_toque', count(*) filter (where cv.ultimo_toque and e.entregue_em is not null),
      'receita_ultimo_toque', coalesce(sum(cv.receita) filter (where cv.ultimo_toque and e.entregue_em is not null), 0)) x
    from eb.wa_envios e
    left join eb.v_wa_conversao cv on cv.envio_id = e.id
    left join (select regua, passo, count(distinct order_id) vendas, sum(valor_venda) receita from eb.v_wa_vendas
               where pago_em >= v_de and pago_em < v_ate and canal = 'whatsapp' group by 1, 2) v on v.regua = e.regua and v.passo = e.passo
    left join (select regua, passo, count(distinct order_id) vendas, sum(valor_venda) receita from eb.v_wa_vendas
               where pago_em >= v_de and pago_em < v_ate and canal = 'email' group by 1, 2) ve on ve.regua = e.regua and ve.passo = e.passo
    where e.criado_em >= v_de and e.criado_em < v_ate and e.regua <> 'conversa' and (p_testes or not e.is_test)
    group by e.regua, e.passo) t;

  -- por que pulou
  select coalesce(jsonb_agg(jsonb_build_object('motivo', motivo, 'n', n) order by n desc), '[]') into q from (
    select coalesce(motivo, '-') motivo, count(*) n from eb.wa_envios
    where status = 'pulado' and criado_em >= v_de and criado_em < v_ate and (p_testes or not is_test) group by 1) t;

  -- A × B dos ganchos (pessoas distintas; sem controle). Decisão por receita por pessoa; guardas: lido, toque, clique.
  select coalesce(jsonb_agg(x order by x->>'grupo', x->>'variante'), '[]') into l from (
    select jsonb_build_object('grupo', e.grupo, 'variante', e.variante, 'pessoas', count(distinct e.contact_id), 'envios', count(*),
      'entregues', count(*) filter (where e.entregue_em is not null), 'lidos', count(*) filter (where e.lido_em is not null),
      'tocaram', count(*) filter (where e.respondeu_em is not null), 'cliques', count(*) filter (where e.clicou_em is not null),
      'vendas', coalesce(max(v.vendas), 0), 'receita', coalesce(max(v.receita), 0),
      'receita_por_pessoa', round(coalesce(max(v.receita), 0) / nullif(count(distinct e.contact_id), 0), 2),
      'amostra_pequena', count(distinct e.contact_id) < 100) x
    from eb.wa_envios e
    left join (select grupo, variante, count(distinct order_id) vendas, sum(valor_venda) receita from eb.v_wa_vendas
               where pago_em >= v_de and pago_em < v_ate and grupo is not null and variante is not null group by 1, 2) v
           on v.grupo = e.grupo and v.variante = e.variante
    where e.grupo is not null and e.variante is not null and e.status not in ('pulado', 'dry_run')
      and e.criado_em >= v_de and e.criado_em < v_ate and (p_testes or not e.is_test)
    group by e.grupo, e.variante) t;

  -- qualidade do número, supressões, falhas por código
  select to_jsonb(w) into a from (select quality_rating, messaging_limit, status, lido_em from eb.wa_qualidade order by id desc limit 1) w;
  select coalesce(jsonb_agg(jsonb_build_object('motivo', motivo, 'n', n)), '[]') into s from (
    select motivo, count(*) n from eb.wa_supressao group by 1) t;
  select coalesce(jsonb_agg(jsonb_build_object('erro', erro, 'n', n) order by n desc), '[]') into f from (
    select split_part(coalesce(erro, '-'), ' ', 1) erro, count(*) n from eb.wa_envios
    where status = 'falhou' and criado_em >= v_de and criado_em < v_ate and (p_testes or not is_test) group by 1) t;

  -- A/B de captura: braço do 1º evento com `captura`; receita por visitante em 7 dias (front + upsell + recuperado)
  with vis as (
    select e.visitor_id, (array_agg(e.props->>'captura' order by e.ts))[1] braco, min(e.ts) primeiro
    from eb.events e
    where e.props ? 'captura' and e.ts >= v_de and e.ts < v_ate and not e.is_bot and e.visitor_id is not null
    group by e.visitor_id),
  ev as (
    select v.braco, count(*) visitantes,
      count(*) filter (where exists (select 1 from eb.events x where x.visitor_id = v.visitor_id and x.name = 'quiz_start')) iniciaram,
      count(*) filter (where exists (select 1 from eb.events x where x.visitor_id = v.visitor_id and x.name = 'lead')) deixaram_contato,
      count(*) filter (where exists (select 1 from eb.events x where x.visitor_id = v.visitor_id and x.name = 'quiz_complete')) viram_resultado,
      count(*) filter (where exists (select 1 from eb.events x where x.visitor_id = v.visitor_id and x.name = 'cta_click')) foram_ao_checkout
    from vis v group by v.braco),
  rv as (
    select v.braco, count(distinct o.order_id) pedidos, coalesce(sum(o.valor_venda), 0) receita, count(distinct o.visitor_id) compradores
    from vis v join eb.orders o on o.visitor_id = v.visitor_id
    where o.status = 'paid' and (p_testes or not o.is_test) and coalesce(o.pago_em, o.criado_em) <= v.primeiro + interval '7 days'
    group by v.braco)
  select coalesce(jsonb_agg(jsonb_build_object('braco', ev.braco, 'visitantes', ev.visitantes, 'iniciaram', ev.iniciaram,
      'deixaram_contato', ev.deixaram_contato, 'viram_resultado', ev.viram_resultado, 'foram_ao_checkout', ev.foram_ao_checkout,
      'compradores', coalesce(rv.compradores, 0), 'pedidos', coalesce(rv.pedidos, 0), 'receita_7d', coalesce(rv.receita, 0),
      'receita_por_visitante_7d', round(coalesce(rv.receita, 0) / nullif(ev.visitantes, 0), 2), 'amostra_pequena', ev.visitantes < 1000)
    order by ev.braco), '[]') into c
  from ev left join rv using (braco);

  -- taxa de resposta POR TEMPLATE (só o que foi como template da Meta; mensagem livre da conversa aberta não entra). resposta = a pessoa tocou num botão ou escreveu
  -- depois do envio (wa_entrada → envio). Taxas sobre as ENTREGUES. Vendas/receita: pedido pago cujo último clique (7 dias antes) foi no link desse envio.
  select coalesce(jsonb_agg(x order by x->>'categoria', x->>'template', x->>'variante'), '[]') into tp from (
    select jsonb_build_object('template', e.template, 'categoria', e.categoria, 'variante', e.variante,
      'enviadas', count(*) filter (where e.status in ('enviado', 'entregue', 'lido')),
      'entregues', count(*) filter (where e.entregue_em is not null), 'lidas', count(*) filter (where e.lido_em is not null),
      'respostas', count(*) filter (where e.respondeu_em is not null), 'cliques', count(*) filter (where e.clicou_em is not null),
      'taxa_leitura', round(100.0 * count(*) filter (where e.lido_em is not null) / nullif(count(*) filter (where e.entregue_em is not null), 0), 1),
      'taxa_resposta', round(100.0 * count(*) filter (where e.respondeu_em is not null) / nullif(count(*) filter (where e.entregue_em is not null), 0), 1),
      'taxa_clique', round(100.0 * count(*) filter (where e.clicou_em is not null) / nullif(count(*) filter (where e.entregue_em is not null), 0), 1),
      'vendas', coalesce(sum(v.vendas), 0), 'receita', coalesce(sum(v.receita), 0),
      'com_pedido', count(*) filter (where cv.tem_pedido and e.entregue_em is not null),
      'pagaram_pedido', count(*) filter (where cv.pagou_pedido and e.entregue_em is not null),
      'taxa_pagou_pedido', round(100.0 * count(*) filter (where cv.pagou_pedido and e.entregue_em is not null) / nullif(count(*) filter (where cv.tem_pedido and e.entregue_em is not null), 0), 1),
      'compraram_7d', count(distinct e.contact_id) filter (where cv.compras > 0 and e.entregue_em is not null),
      'taxa_compra_7d', round(100.0 * count(*) filter (where cv.compras > 0 and e.entregue_em is not null) / nullif(count(*) filter (where e.entregue_em is not null), 0), 1),
      'receita_7d', coalesce(sum(cv.receita) filter (where cv.compras > 0 and e.entregue_em is not null), 0),
      'compraram_ultimo_toque', count(*) filter (where cv.ultimo_toque and e.entregue_em is not null),
      'receita_ultimo_toque', coalesce(sum(cv.receita) filter (where cv.ultimo_toque and e.entregue_em is not null), 0),
      'min_mediana_ate_compra', round((percentile_cont(0.5) within group (order by cv.min_ate_compra) filter (where cv.compras > 0 and e.entregue_em is not null))::numeric),
      'custo', coalesce(sum(e.custo) filter (where e.status in ('enviado', 'entregue', 'lido')), 0),
      'amostra_pequena', count(*) filter (where e.entregue_em is not null) < 100) x
    from eb.wa_envios e
    left join eb.v_wa_conversao cv on cv.envio_id = e.id
    left join (select envio_id, count(distinct order_id) vendas, sum(valor_venda) receita from eb.v_wa_vendas where envio_id is not null and canal = 'whatsapp' group by 1) v on v.envio_id = e.id
    where e.tipo = 'template' and e.template is not null and e.status not in ('pulado', 'dry_run', 'pendente')
      and e.criado_em >= v_de and e.criado_em < v_ate and (p_testes or not e.is_test)
    group by e.template, e.categoria, e.variante) t;
  -- E-MAIL por template (link próprio do e-mail; clique/venda do e-mail não entram nas colunas do WhatsApp). Taxa sobre os e-mails ENVIADOS.
  select coalesce(jsonb_agg(x order by x->>'template', x->>'variante'), '[]') into em from (
    select jsonb_build_object('template', e.template, 'variante', e.variante,
      'enviados', count(*), 'cliques', count(*) filter (where e.email_clicou_em is not null),
      'taxa_clique', round(100.0 * count(*) filter (where e.email_clicou_em is not null) / nullif(count(*), 0), 1),
      'vendas', coalesce(sum(v.vendas), 0), 'receita', coalesce(sum(v.receita), 0), 'amostra_pequena', count(*) < 100) x
    from eb.wa_envios e
    left join (select envio_id, count(distinct order_id) vendas, sum(valor_venda) receita from eb.v_wa_vendas where envio_id is not null and canal = 'email' group by 1) v on v.envio_id = e.id
    where e.email_status = 'enviado' and e.template is not null and e.criado_em >= v_de and e.criado_em < v_ate and (p_testes or not e.is_test)
    group by e.template, e.variante) t;
  -- o que tocaram: template × botão/texto (gatilho). Mostra, p.ex., "Me ajuda" × "Não quero receber" × texto livre por template.
  select coalesce(jsonb_agg(x order by x->>'template', (x->>'toques')::int desc), '[]') into bt from (
    select jsonb_build_object('template', e.template, 'variante', e.variante, 'gatilho', n.gatilho, 'toques', count(*), 'pessoas', count(distinct n.telefone)) x
    from eb.wa_entrada n join eb.wa_envios e on e.id = n.envio_id
    where e.tipo = 'template' and e.template is not null and n.recebido_em >= v_de and n.recebido_em < v_ate and (p_testes or not (e.is_test or eb.fone_teste(n.telefone)))
    group by e.template, e.variante, n.gatilho) t;

  -- objeções tocadas (o que trava): por objeção × régua de origem × variante do gancho; "não escolheu" = tocou "Pode falar" e não escolheu nada em 24 h
  select coalesce(jsonb_agg(x order by (x->>'pessoas')::int desc, x->>'objecao'), '[]') into ob from (
    select jsonb_build_object('objecao', o.objecao, 'origem_regua', o.origem_regua, 'variante', o.variante,
      'pessoas', count(distinct o.contact_id), 'toques', count(*), 'cliques', count(*) filter (where o.clicou_em is not null),
      'pct_clique', round(100.0 * count(*) filter (where o.clicou_em is not null) / nullif(count(*), 0), 1),
      'vendas', coalesce(sum(o.vendas), 0), 'receita', coalesce(sum(o.receita), 0),
      'amostra_pequena', count(distinct o.contact_id) < 100) x
    from eb.v_wa_objecoes o
    where o.criado_em >= v_de and o.criado_em < v_ate and (p_testes or not o.teste)
    group by o.objecao, o.origem_regua, o.variante) t;
  select jsonb_build_object('falaram', count(*), 'escolheram', count(*) filter (where ok), 'nao_escolheram', count(*) filter (where not ok and recebido_em < now() - interval '24 hours'),
         'em_aberto', count(*) filter (where not ok and recebido_em >= now() - interval '24 hours')) into ne
  from (select f.recebido_em, exists (select 1 from eb.wa_entrada g join eb.wa_respostas r2 on r2.gatilho = g.gatilho
                                      where g.telefone = f.telefone and r2.objecao is not null and g.recebido_em > f.recebido_em
                                        and g.recebido_em < f.recebido_em + interval '24 hours') ok
        from eb.wa_entrada f
        where f.gatilho = 'falar' and f.recebido_em >= v_de and f.recebido_em < v_ate and (p_testes or not eb.fone_teste(f.telefone))) z;

  res := jsonb_build_object('regua', r, 'puladas', q, 'ganchos', l, 'templates', tp, 'emails', coalesce(em, '[]'::jsonb), 'botoes', bt, 'objecoes', ob, 'nao_escolheu', coalesce(ne, '{}'::jsonb), 'numero', coalesce(a, '{}'::jsonb), 'supressoes', s, 'falhas', f, 'captura', c,
    'modo', eb.cfg('wa_modo'), 'periodo', jsonb_build_object('de', v_de, 'ate', v_ate));
  return res;
end $$;

-- dash_api com a consulta nova (resto igual ao da 001: token, datas, limites)
create or replace function eb.dash_api(p jsonb) returns jsonb language plpgsql stable as $$
declare v_q text := coalesce(p->>'q', 'resumo'); v_de date; v_ate date;
begin
  if eb.cfg('dash_token') = '' or coalesce(p->>'token', '') <> eb.cfg('dash_token') then
    return jsonb_build_object('status', 401, 'body', jsonb_build_object('erro', 'não autorizado'));
  end if;
  if v_q not in ('resumo', 'funil', 'respostas', 'receita', 'segmentos', 'cliente', 'alertas', 'recuperacao') then
    return jsonb_build_object('status', 400, 'body', jsonb_build_object('erro', 'consulta desconhecida'));
  end if;
  begin v_de := nullif(p->>'de', '')::date; exception when others then v_de := null; end;
  begin v_ate := nullif(p->>'ate', '')::date; exception when others then v_ate := null; end;
  if v_de is not null and v_ate is not null and v_ate - v_de > 400 then v_de := v_ate - 400; end if;
  if v_q = 'recuperacao' then
    return jsonb_build_object('status', 200, 'body', eb.dash_recuperacao(v_de, v_ate, coalesce(p->>'testes', '') = '1'));
  end if;
  return jsonb_build_object('status', 200, 'body', eb.dash(v_q, v_de, v_ate, left(p->>'email', 120), coalesce(p->>'testes', '') = '1'));
end $$;

-- ============================================================================================================
-- Recuperação v2 (19/12, aprovada pelo dono): copy mais apelativa (dor, vergonha, lado sentimental) para a régua de
-- quem NÃO comprou. Nomes na Meta: eb_v2_<atual> e eb_v2_<atual>b (MARKETING, pt_BR). Mesmas variáveis, botões e mídia.
--  · `substitui` = template atual que o v2 troca. A régua escolhe o template de sempre (1º contato, presente, A/B) e,
--    no fim, troca pelo v2 que substitui o escolhido, SE ele estiver `liberado`.
--  · Tudo nasce `liberado = false` (os templates ainda vão para a análise da Meta). Quando estiverem APPROVED:
--      update eb.wa_textos set liberado = true where substitui is not null and chave in ('eb_v2_…', …);
--    Voltar ao atual: liberado = false. Reaplicar a migração não mexe em `liberado`.
--  · E-mail: continua o do template atual (`email_de`, variáveis remapeadas por nome).
-- ============================================================================================================
alter table eb.wa_textos add column if not exists substitui text;   -- null = template normal; 'eb_x' = versão nova que troca eb_x quando liberada

insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto, variante_de, email_de, substitui, liberado) values
  ('eb_v2_quebra_1', 'marketing', null, null,
   E'ATÉ QUANDO VOCÊ VAI SE ESCONDER, {{1}}?\n\nAqui é a Bia, do Efeito Biquíni. {{2}}\n\n{{3}}\n\nEu sei como é ter vergonha do próprio corpo e fingir que não liga. Você foi até o fim do teste porque, lá no fundo, cansou disso.\n\nA vaga na turma de hoje fica guardada até meia-noite. Não deixa a vergonha ganhar de novo hoje. Posso te falar uma coisa?',
   '{nome,contexto,cena}', '[{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu ritual ficou salvo', null, 'eb_quebra_1', 'eb_quebra_1', false),
  ('eb_v2_quebra_1b', 'marketing', null, null,
   E'VOCÊ NÃO MERECE MAIS UM VERÃO COM VERGONHA, {{1}}.\n\nAqui é a Bia, do Efeito Biquíni. {{2}}\n\n{{3}}\n\nEu sei como é ter vergonha do próprio corpo e fingir que não liga. Você foi até o fim do teste porque, lá no fundo, cansou disso.\n\nA vaga na turma de hoje fica guardada até meia-noite. Não deixa a vergonha ganhar de novo hoje. Posso te falar uma coisa?',
   '{nome,contexto,cena}', '[{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu ritual ficou salvo', 'eb_v2_quebra_1', 'eb_quebra_1b', 'eb_quebra_1b', false),
  ('eb_v2_quebra_2', 'marketing', null, null,
   E'VOCÊ PAROU A UM PASSO DE SE LIBERTAR DISSO, {{1}}.\n\nAqui é a Bia, do Efeito Biquíni. {{2}}\n\nCada vez que você deixa pra depois é mais um dia puxando a blusa pra baixo, desviando do espelho, escolhendo roupa pelo que ela esconde.\n\nMe dá 1 minuto antes de desistir de você de novo?',
   '{nome,contexto}', '[{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu pedido ainda está separado', null, 'eb_quebra_2', 'eb_quebra_2', false),
  ('eb_v2_quebra_2b', 'marketing', null, null,
   E'QUANTAS VEZES VOCÊ JÁ DESISTIU DE VOCÊ, {{1}}?\n\nAqui é a Bia, do Efeito Biquíni. {{2}}\n\nCada vez que você deixa pra depois é mais um dia puxando a blusa pra baixo, desviando do espelho, escolhendo roupa pelo que ela esconde.\n\nMe dá 1 minuto antes de desistir de você de novo?',
   '{nome,contexto}', '[{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu pedido ainda está separado', 'eb_v2_quebra_2', 'eb_quebra_2b', 'eb_quebra_2b', false),
  ('eb_v2_prova', 'marketing', 'video', 'wa_video_prova',
   E'ASSISTE ANTES DE ACEITAR QUE O SEU BUMBUM É ASSIM MESMO, {{1}}.\n\nGravei esse vídeo pra você. {{2}}\n\nNinguém te contou, mas não é genética e não é preguiça: o seu bumbum dormiu de tanto você ficar sentada. E cada mês que passa, você se acostuma um pouco mais a se esconder.\n\nAinda dá pra acordar ele. 7 minutos na cama, antes de levantar. Seu acesso está separado no botão.',
   '{nome,cena}', '[{"tipo":"url","texto":"Quero meu ritual"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Gravei isso pensando em você', null, 'eb_prova', 'eb_prova', false),
  ('eb_v2_provab', 'marketing', 'video', 'wa_video_prova',
   E'ATÉ QUANDO VOCÊ VAI ACHAR QUE ISSO É NORMAL, {{1}}?\n\nGravei esse vídeo pra você. {{2}}\n\nNinguém te contou, mas não é genética e não é preguiça: o seu bumbum dormiu de tanto você ficar sentada. E cada mês que passa, você se acostuma um pouco mais a se esconder.\n\nAinda dá pra acordar ele. 7 minutos na cama, antes de levantar. Seu acesso está separado no botão.',
   '{nome,cena}', '[{"tipo":"url","texto":"Quero meu ritual"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Gravei isso pensando em você', 'eb_v2_prova', 'eb_provab', 'eb_provab', false),
  ('eb_v2_link_novo_foto', 'marketing', 'image', 'wa_img_prova',
   E'ELA TAMBÉM ACHAVA QUE NÃO TINHA JEITO, {{1}}.\n\nEssa é uma aluna do ritual, na foto de cima. Cada corpo responde no seu tempo, mas o dela só começou a mudar no dia em que ela parou de adiar.\n\nSeu Pix venceu. Gerei um link novo com os seus dados preenchidos: Pix ou cartão, leva 1 minuto.',
   '{nome}', '[{"tipo":"url","texto":"Abrir meu link"},{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu Pix venceu: aqui está um link novo', null, 'eb_link_novo_foto', 'eb_link_novo_foto', false),
  ('eb_v2_link_novo_fotob', 'marketing', 'image', 'wa_img_prova',
   E'QUANTO TEMPO MAIS VOCÊ VAI SÓ OLHAR A FOTO DAS OUTRAS, {{1}}?\n\nEssa é uma aluna do ritual, na foto de cima. Cada corpo responde no seu tempo, mas o dela só começou a mudar no dia em que ela parou de adiar.\n\nSeu Pix venceu. Gerei um link novo com os seus dados preenchidos: Pix ou cartão, leva 1 minuto.',
   '{nome}', '[{"tipo":"url","texto":"Abrir meu link"},{"tipo":"quick_reply","texto":"Pode falar","payload":"falar"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Seu Pix venceu: aqui está um link novo', 'eb_v2_link_novo_foto', 'eb_link_novo_fotob', 'eb_link_novo_fotob', false),
  ('eb_v2_metade', 'marketing', null, null,
   E'É A ÚLTIMA VEZ QUE EU TE CHAMO, {{1}}.\n\n{{2}}\n\nEu não quero ver você se escondendo de novo. Por isso liberei o Efeito Biquíni de R$ 47 por R$ 23,50. Vale até {{3}}. Depois disso o link para de funcionar.\n\nSe mesmo assim você deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Quero pela metade"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: pela metade até amanhã', null, 'eb_metade', null, false),   -- R$ 47 fixo (preço antigo): não usar; ver eb_v3_*
  ('eb_v2_metadeb', 'marketing', null, null,
   E'VOCÊ VAI MESMO ESCOLHER CONTINUAR COM VERGONHA, {{1}}?\n\n{{2}}\n\nEu não quero ver você se escondendo de novo. Por isso liberei o Efeito Biquíni de R$ 47 por R$ 23,50. Vale até {{3}}. Depois disso o link para de funcionar.\n\nSe mesmo assim você deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Quero pela metade"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: pela metade até amanhã', 'eb_v2_metade', 'eb_metadeb', null, false),   -- R$ 47 fixo (preço antigo): não usar; ver eb_v3_*
  ('eb_v2_metade_lisinho', 'marketing', null, null,
   E'ÚLTIMA CHANCE DE PARAR DE SE ESCONDER, {{1}}. E COM PRESENTE.\n\n{{2}}\n\nEfeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Bumbum Lisinho vai de presente (no app ele custa R$ 47): 5 minutos no banho pra você parar de puxar a canga por causa da pele. Depois disso o link para de funcionar.\n\nSe deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', null, 'eb_metade_lisinho', null, false),   -- R$ 47 fixo (preço antigo): não usar; ver eb_v3_*
  ('eb_v2_metade_lisinhob', 'marketing', null, null,
   E'VOCÊ MERECE MAIS DO QUE UMA CANGA AMARRADA, {{1}}.\n\n{{2}}\n\nEfeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Bumbum Lisinho vai de presente (no app ele custa R$ 47): 5 minutos no banho pra você parar de puxar a canga por causa da pele. Depois disso o link para de funcionar.\n\nSe deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', 'eb_v2_metade_lisinho', 'eb_metade_lisinhob', null, false),   -- R$ 47 fixo (preço antigo): não usar; ver eb_v3_*
  ('eb_v2_metade_shot', 'marketing', null, null,
   E'ÚLTIMA CHANCE DE PARAR DE SE ESCONDER, {{1}}. E COM PRESENTE.\n\n{{2}}\n\nEfeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Shot Ativa Bumbum vai de presente (ele custa R$ 14,90). Depois disso o link para de funcionar.\n\nSe deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', null, 'eb_metade_shot', null, false),   -- R$ 47 fixo (preço antigo): não usar; ver eb_v3_*
  ('eb_v2_metade_shotb', 'marketing', null, null,
   E'SEU PRESENTE ESTÁ GUARDADO. VOCÊ NÃO, {{1}}?\n\n{{2}}\n\nEfeito Biquíni por R$ 23,50 e, entrando até {{3}}, o Shot Ativa Bumbum vai de presente (ele custa R$ 14,90). Depois disso o link para de funcionar.\n\nSe deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,prazo}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', 'eb_v2_metade_shot', 'eb_metade_shotb', null, false),   -- R$ 47 fixo (preço antigo): não usar; ver eb_v3_*
  ('eb_v2_clique', 'marketing', null, null,
   E'VOCÊ CHEGOU NA PORTA E VOLTOU, {{1}}.\n\nAqui é a Bia. Eu sei o que passou na sua cabeça: "e se eu pagar e não funcionar comigo também?". Isso é a vergonha de quem já tentou de tudo falando por você.\n\nSão menos de R$ 3 por dia, 7 dias de garantia e 7 minutos na cama. Se não for pra você, você pede o dinheiro de volta.\n\nToca em Me ajuda que eu te explico.',
   '{nome}', '[{"tipo":"url","texto":"Voltar ao pagamento"},{"tipo":"quick_reply","texto":"Me ajuda","payload":"clique"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Você parou no pagamento', null, 'eb_clique', 'eb_clique', false),
  ('eb_v2_cliqueb', 'marketing', null, null,
   E'O QUE TE FEZ DESISTIR NO ÚLTIMO SEGUNDO, {{1}}?\n\nAqui é a Bia. Eu sei o que passou na sua cabeça: "e se eu pagar e não funcionar comigo também?". Isso é a vergonha de quem já tentou de tudo falando por você.\n\nSão menos de R$ 3 por dia, 7 dias de garantia e 7 minutos na cama. Se não for pra você, você pede o dinheiro de volta.\n\nToca em Me ajuda que eu te explico.',
   '{nome}', '[{"tipo":"url","texto":"Voltar ao pagamento"},{"tipo":"quick_reply","texto":"Me ajuda","payload":"clique"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Você parou no pagamento', 'eb_v2_clique', 'eb_cliqueb', 'eb_cliqueb', false)
on conflict (chave) do update set categoria = excluded.categoria, header = excluded.header, header_cfg = excluded.header_cfg,
  corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes, email_assunto = excluded.email_assunto,
  variante_de = excluded.variante_de, email_de = excluded.email_de, substitui = excluded.substitui;   -- `liberado` não volta a false numa reaplicação

-- ---------- Front a R$ 37 (19/12): "metade" com o preço como variável ----------
-- Os templates de "metade" aprovados (eb_metade*, eb_u_metade*) e os eb_v2_metade* (em análise) têm "R$ 47 por R$ 23,50" escrito.
-- Os eb_v3_metade* têm a copy do v2 (dor/vergonha) com o preço em variável (preco_cheio / preco_metade, lidos de eb.config):
-- a próxima troca de preço não volta pra análise da Meta. Mesmo mecanismo do v2: `substitui` = template atual, liberado = false até APPROVED.
-- Enquanto isso (decisão do dono, 19/12): o passo final segue no WhatsApp com os eb_metade* aprovados, que dizem "R$ 47 por R$ 23,50"
-- (o link cobra o preço atual, R$ 18,50); o e-mail já sai com {preco_cheio} / {preco_metade}.
-- Quando os eb_v3_metade / eb_v3_metadeb estiverem APPROVED (testar antes em wa_modo = teste), a régua troca sozinha:
--   update eb.wa_textos set liberado = true where chave in ('eb_v3_metade', 'eb_v3_metadeb');
-- Os eb_v3_metade_lisinho* e eb_v3_metade_shot* (de presente) têm o preço do presente fixo (Lisinho R$ 47 / Shot R$ 14,90), que caiu
-- em 19/12 (bumps e app mais baratos): não substituem nada (substitui = null). Quem troca os de presente são os eb_v4_* (seção abaixo).
-- NÃO liberar eb_u_metade* nem eb_v2_metade*: o texto deles tem o preço antigo.
insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto, variante_de, email_de, substitui, liberado) values
  ('eb_v3_metade', 'marketing', null, null,
   E'É A ÚLTIMA VEZ QUE EU TE CHAMO, {{1}}.\n\n{{2}}\n\nEu não quero ver você se escondendo de novo. Por isso liberei o Efeito Biquíni de {{3}} por {{4}}. Vale até {{5}}. Depois disso o link para de funcionar.\n\nSe mesmo assim você deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,preco_cheio,preco_metade,prazo}', '[{"tipo":"url","texto":"Quero pela metade"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: pela metade até amanhã', null, 'eb_metade', 'eb_metade', false),
  ('eb_v3_metadeb', 'marketing', null, null,
   E'VOCÊ VAI MESMO ESCOLHER CONTINUAR COM VERGONHA, {{1}}?\n\n{{2}}\n\nEu não quero ver você se escondendo de novo. Por isso liberei o Efeito Biquíni de {{3}} por {{4}}. Vale até {{5}}. Depois disso o link para de funcionar.\n\nSe mesmo assim você deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,preco_cheio,preco_metade,prazo}', '[{"tipo":"url","texto":"Quero pela metade"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: pela metade até amanhã', 'eb_v3_metade', 'eb_metadeb', 'eb_metadeb', false),
  ('eb_v3_metade_lisinho', 'marketing', null, null,
   E'ÚLTIMA CHANCE DE PARAR DE SE ESCONDER, {{1}}. E COM PRESENTE.\n\n{{2}}\n\nEfeito Biquíni por {{3}} e, entrando até {{4}}, o Bumbum Lisinho vai de presente (no app ele custa R$ 47): 5 minutos no banho pra você parar de puxar a canga por causa da pele. Depois disso o link para de funcionar.\n\nSe deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,preco_metade,prazo}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', null, 'eb_metade_lisinho', null, false),
  ('eb_v3_metade_lisinhob', 'marketing', null, null,
   E'VOCÊ MERECE MAIS DO QUE UMA CANGA AMARRADA, {{1}}.\n\n{{2}}\n\nEfeito Biquíni por {{3}} e, entrando até {{4}}, o Bumbum Lisinho vai de presente (no app ele custa R$ 47): 5 minutos no banho pra você parar de puxar a canga por causa da pele. Depois disso o link para de funcionar.\n\nSe deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,preco_metade,prazo}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', 'eb_v3_metade_lisinho', 'eb_metade_lisinhob', null, false),
  ('eb_v3_metade_shot', 'marketing', null, null,
   E'ÚLTIMA CHANCE DE PARAR DE SE ESCONDER, {{1}}. E COM PRESENTE.\n\n{{2}}\n\nEfeito Biquíni por {{3}} e, entrando até {{4}}, o Shot Ativa Bumbum vai de presente (ele custa R$ 14,90). Depois disso o link para de funcionar.\n\nSe deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,preco_metade,prazo}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', null, 'eb_metade_shot', null, false),
  ('eb_v3_metade_shotb', 'marketing', null, null,
   E'SEU PRESENTE ESTÁ GUARDADO. VOCÊ NÃO, {{1}}?\n\n{{2}}\n\nEfeito Biquíni por {{3}} e, entrando até {{4}}, o Shot Ativa Bumbum vai de presente (ele custa R$ 14,90). Depois disso o link para de funcionar.\n\nSe deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,preco_metade,prazo}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', 'eb_v3_metade_shot', 'eb_metade_shotb', null, false)
on conflict (chave) do update set categoria = excluded.categoria, header = excluded.header, header_cfg = excluded.header_cfg,
  corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes, email_assunto = excluded.email_assunto,
  variante_de = excluded.variante_de, email_de = excluded.email_de, substitui = excluded.substitui;   -- `liberado` não volta a false numa reaplicação

-- ---------- Bumps e app mais baratos (19/12): templates com o preço do produto em variável ----------
-- Preços novos: Lisinho R$ 37, Cadeira R$ 27, Shot R$ 19,90, Véspera R$ 19,90, Dupla R$ 27 (chaves preco_* em eb.config, acima).
-- Os templates aprovados em uso dizem os preços antigos: eb_bumps(b) "R$ 84 / R$ 37", eb_kit5(b) "R$ 245", eb_metade_lisinho(b)
-- "presente de R$ 47". Decisão do dono (19/12): eles seguem no WhatsApp como estão até os novos serem aprovados e trocam
-- junto com os eb_v3_metade. O e-mail desses passos já sai com o preço atual (marcadores {dupla_de}, {preco_dupla}, {kit5_de}…).
-- Os novos (MARKETING, pt_BR) usam variáveis de preço lidas de eb.config: a próxima troca de preço não volta pra análise da Meta.
-- Quando estiverem APPROVED (testar antes em wa_modo = teste):
--   update eb.wa_textos set liberado = true where chave in ('eb_v3_metade', 'eb_v3_metadeb', 'eb_v3_bumps', 'eb_v3_bumpsb',
--     'eb_v3_kit5', 'eb_v3_kit5b', 'eb_v4_metade_lisinho', 'eb_v4_metade_lisinhob', 'eb_v4_metade_shot', 'eb_v4_metade_shotb');
-- NÃO liberar eb_u_bumps / eb_u_kit (utilidade): o texto deles tem o preço antigo. eb_kit6(b) (sem passo) também: refazer com variável antes de usar.
insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto, variante_de, email_de, substitui, liberado) values
  ('eb_v3_bumps', 'marketing', null, null,
   E'VOCÊ DEIXOU 2 COISAS NO CHECKOUT, {{1}}.\n\nO bumbum vai acordar. Mas ele precisa ficar ligado o dia todo (Bumbum na Cadeira) e chegar lisinho no biquíni (Bumbum Lisinho).\n\nNo app os dois custam {{2}}. Até {{3}}, você leva os dois por {{4}}, liberados no mesmo app.',
   '{nome,dupla_de,prazo,preco_dupla}', '[{"tipo":"url","texto":"Quero os dois"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Você deixou 2 coisas no checkout', null, 'eb_bumps', 'eb_bumps', false),
  ('eb_v3_bumpsb', 'marketing', null, null,
   E'SEU BUMBUM AINDA DORME 8 HORAS POR DIA, {{1}}.\n\nO ritual acorda ele de manhã. Mas ele precisa ficar ligado o dia todo (Bumbum na Cadeira) e chegar lisinho no biquíni (Bumbum Lisinho).\n\nNo app os dois custam {{2}}. Até {{3}}, você leva os dois por {{4}}, liberados no mesmo app.',
   '{nome,dupla_de,prazo,preco_dupla}', '[{"tipo":"url","texto":"Quero os dois"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Você deixou 2 coisas no checkout', 'eb_v3_bumps', 'eb_bumpsb', 'eb_bumpsb', false),
  ('eb_v3_kit5', 'marketing', null, null,
   E'5 PROGRAMAS NO MESMO APP, {{1}}.\n\nSob Medida + Barriga de Biquíni + Shot Ativa Bumbum + Bumbum na Cadeira + Bumbum Lisinho. Separados, {{2}}. No kit, {{3}}, tudo liberado na hora.',
   '{nome,kit5_de,preco_kit}', '[{"tipo":"url","texto":"Quero o kit"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Dia 10: o kit completo', null, 'eb_kit5', 'eb_kit5', false),
  ('eb_v3_kit5b', 'marketing', null, null,
   E'O CORPO TODO PELO PREÇO DE 1 E MEIO, {{1}}.\n\nSob Medida + Barriga de Biquíni + Shot Ativa Bumbum + Bumbum na Cadeira + Bumbum Lisinho. Separados dão {{2}}. No kit, {{3}}, tudo liberado no mesmo app, na hora.',
   '{nome,kit5_de,preco_kit}', '[{"tipo":"url","texto":"Quero o kit"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Dia 10: o kit completo', 'eb_v3_kit5', 'eb_kit5b', 'eb_kit5b', false),
  ('eb_v4_metade_lisinho', 'marketing', null, null,
   E'ÚLTIMA CHANCE DE PARAR DE SE ESCONDER, {{1}}. E COM PRESENTE.\n\n{{2}}\n\nEfeito Biquíni por {{3}} e, entrando até {{4}}, o Bumbum Lisinho vai de presente (no app ele custa {{5}}): 5 minutos no banho pra você parar de puxar a canga por causa da pele. Depois disso o link para de funcionar.\n\nSe deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,preco_metade,prazo,preco_lisinho}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', null, 'eb_metade_lisinho', 'eb_metade_lisinho', false),
  ('eb_v4_metade_lisinhob', 'marketing', null, null,
   E'VOCÊ MERECE MAIS DO QUE UMA CANGA AMARRADA, {{1}}.\n\n{{2}}\n\nEfeito Biquíni por {{3}} e, entrando até {{4}}, o Bumbum Lisinho vai de presente (no app ele custa {{5}}): 5 minutos no banho pra você parar de puxar a canga por causa da pele. Depois disso o link para de funcionar.\n\nSe deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,preco_metade,prazo,preco_lisinho}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', 'eb_v4_metade_lisinho', 'eb_metade_lisinhob', 'eb_metade_lisinhob', false),
  ('eb_v4_metade_shot', 'marketing', null, null,
   E'ÚLTIMA CHANCE DE PARAR DE SE ESCONDER, {{1}}. E COM PRESENTE.\n\n{{2}}\n\nEfeito Biquíni por {{3}} e, entrando até {{4}}, o Shot Ativa Bumbum vai de presente (no app ele custa {{5}}). Depois disso o link para de funcionar.\n\nSe deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,preco_metade,prazo,preco_shot}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', null, 'eb_metade_shot', 'eb_metade_shot', false),
  ('eb_v4_metade_shotb', 'marketing', null, null,
   E'SEU PRESENTE ESTÁ GUARDADO. VOCÊ NÃO, {{1}}?\n\n{{2}}\n\nEfeito Biquíni por {{3}} e, entrando até {{4}}, o Shot Ativa Bumbum vai de presente (no app ele custa {{5}}). Depois disso o link para de funcionar.\n\nSe deixar passar, tudo bem. Mas não diz que ninguém te deu a chance.',
   '{nome,consequencia,preco_metade,prazo,preco_shot}', '[{"tipo":"url","texto":"Quero com o presente"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Última mensagem: metade do preço + presente', 'eb_v4_metade_shot', 'eb_metade_shotb', 'eb_metade_shotb', false)
on conflict (chave) do update set categoria = excluded.categoria, header = excluded.header, header_cfg = excluded.header_cfg,
  corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes, email_assunto = excluded.email_assunto,
  variante_de = excluded.variante_de, email_de = excluded.email_de, substitui = excluded.substitui;   -- `liberado` não volta a false numa reaplicação

-- Roda UMA VEZ (marca eb.config.front37_em): reaplicar a migração não desfaz o que o dono religar.
--  · links de recuperação já enviados (WhatsApp e e-mail) apontavam pra oferta de R$ 47: passam pra oferta atual do front
do $$ begin
  if not exists (select 1 from eb.config where chave = 'front37_em') then
    update eb.wa_links set destino = replace(destino, 'https://pay.cakto.com.br/z3eh8ft', eb.front_link())
     where destino like 'https://pay.cakto.com.br/z3eh8ft%';
    insert into eb.config (chave, valor, descricao) values ('front37_em', now()::text,
      'front a R$ 37 aplicado uma vez (links antigos → front_oferta)');
  end if;
end $$;
-- 19/12, mais tarde: o dono pediu o WhatsApp de volta no passo final (com os eb_metade* aprovados) até os eb_v3 serem aprovados.
-- Desfaz UMA vez a pausa que o bloco acima fazia na 1ª versão (marca eb.config.front37_wa_em).
do $$ begin
  if not exists (select 1 from eb.config where chave = 'front37_wa_em') then
    update eb.wa_passos set whatsapp = true where template in ('eb_metade', 'eb_u_metade') and not whatsapp;
    insert into eb.config (chave, valor, descricao) values ('front37_wa_em', now()::text,
      'passo final (metade) voltou ao WhatsApp uma vez, com os templates aprovados, até os eb_v3_metade* serem APPROVED');
  end if;
end $$;

-- ---------- Liberado em 20/12: os 10 eb_v2_* (copy agressiva) que substituem algo foram APPROVED (MARKETING) ----------
-- Pares A/B aprovados juntos: quebra_1, quebra_2, prova, link_novo_foto, clique. Roda UMA vez (marca eb.config.v2_liberado_em):
-- se o dono voltar algum ao template antigo (liberado = false), reaplicar a migração não religa.
-- Os 6 eb_v2_metade* também foram aprovados, mas têm "R$ 47 por R$ 23,50" escrito: continuam sem substituir nada (substitui = null).
do $$ begin
  if not exists (select 1 from eb.config where chave = 'v2_liberado_em') then
    update eb.wa_textos set liberado = true
     where chave in ('eb_v2_quebra_1', 'eb_v2_quebra_1b', 'eb_v2_quebra_2', 'eb_v2_quebra_2b', 'eb_v2_prova', 'eb_v2_provab',
                     'eb_v2_link_novo_foto', 'eb_v2_link_novo_fotob', 'eb_v2_clique', 'eb_v2_cliqueb')
       and substitui is not null;
    insert into eb.config (chave, valor, descricao) values ('v2_liberado_em', now()::text,
      '10 eb_v2_* (copy agressiva) liberados uma vez depois do APPROVED na Meta (20/12); reaplicar a migração não religa');
  end if;
end $$;

-- ---------- Liberado em 20/12 (mais tarde): os 10 templates com o preço em variável foram APPROVED (MARKETING) ----------
-- eb_v3_metade(b) (front), eb_v3_bumps(b) (Dupla), eb_v3_kit5(b) (kit) e eb_v4_metade_lisinho(b) / eb_v4_metade_shot(b) (presente).
-- A partir daqui o WhatsApp sai com o preço atual de eb.config (front R$ 37 → R$ 18,50, Dupla de R$ 64 por R$ 27, kit R$ 217,90,
-- presente Lisinho R$ 37 / Shot R$ 19,90). Roda UMA vez (marca eb.config.precos_var_liberado_em).
-- Continuam sem uso: eb_v2_metade*, eb_v3_metade_lisinho*, eb_v3_metade_shot* (preço antigo escrito; substitui = null) e eb_u_*.
do $$ begin
  if not exists (select 1 from eb.config where chave = 'precos_var_liberado_em') then
    update eb.wa_textos set liberado = true
     where chave in ('eb_v3_metade', 'eb_v3_metadeb', 'eb_v3_bumps', 'eb_v3_bumpsb', 'eb_v3_kit5', 'eb_v3_kit5b',
                     'eb_v4_metade_lisinho', 'eb_v4_metade_lisinhob', 'eb_v4_metade_shot', 'eb_v4_metade_shotb')
       and substitui is not null;
    insert into eb.config (chave, valor, descricao) values ('precos_var_liberado_em', now()::text,
      '10 templates com o preço em variável (eb_v3_metade/bumps/kit5, eb_v4_metade_*) liberados uma vez depois do APPROVED (20/12)');
  end if;
end $$;
