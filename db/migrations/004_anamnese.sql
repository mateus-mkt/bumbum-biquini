-- ============================================================
-- Escola · ficha de anamnese obrigatória no pós-compra (21/12). Idempotente; aplicar depois da 001 → 002 → 003.
-- Compra do front aprovada (depois do corte) → convite para a ficha (e-mail; WhatsApp quando os templates forem APPROVED)
-- → lembretes em 2 h, D+1 e D+3 → ficha enviada → acesso liberado (WhatsApp eb_acesso + e-mail).
-- O acesso NÃO sai antes da ficha (decisão de 21/12). Quem comprou antes do corte não é bloqueada: recebe 1 convite.
-- Recusou o complemento e o downsell na ficha → eb_downsell_ficha em 90 min (produto e preços em variável).
-- Onde mexe fora daqui: eb.ingest_order (001: sem e-mail de acesso na compra com ficha obrigatória), eb.regua_tick e
-- eb.wa_destino (003: réguas ficha, liberado, convite, downsell_ficha; destinos anamnese e downsell_<produto>).
-- Ligar:      update eb.config set valor = 'sim' where chave = 'anamnese_ativo';
--             update eb.config set valor = now()::text where chave = 'anamnese_desde';   -- data de corte
-- WhatsApp:   os passos nascem só e-mail; quando eb_anamnese/_lembrete/_convite/eb_downsell_ficha estiverem APPROVED:
--             update eb.wa_passos set whatsapp = true where regua in ('ficha', 'downsell_ficha');
--             update eb.wa_passos set ativo = true where regua = 'convite' and passo = 'c2_convite_wa';
-- ============================================================

insert into eb.config (chave, valor, descricao) values
  ('anamnese_ativo', 'nao', 'sim | nao: ficha de anamnese obrigatória no pós-compra (a compra do front só recebe o acesso depois da ficha)'),
  ('anamnese_desde', '', 'data de corte (ISO): compras do front a partir daqui são obrigadas a preencher a ficha; as anteriores só recebem convite'),
  ('anamnese_preco_oferta', '67', 'preço do complemento na devolutiva (Sob Medida ou Barriga), variável dos templates'),
  ('anamnese_preco_down', '33.50', 'preço do downsell do complemento (50%), variável do eb_downsell_ficha')
on conflict (chave) do nothing;

-- ---------- funções ----------
-- data de corte (null = ficha desligada)
create or replace function eb.anamnese_desde() returns timestamptz language plpgsql stable as $$
begin
  if eb.cfg('anamnese_ativo') <> 'sim' or coalesce(eb.cfg('anamnese_desde'), '') = '' then return null; end if;
  return eb.cfg('anamnese_desde')::timestamptz;
exception when others then return null;   -- data mal preenchida = desligado (nunca trava o acesso)
end $$;

-- já enviou a ficha?
create or replace function eb.anamnese_fez(p_contact bigint, p_email text) returns boolean language sql stable as $$
  select exists (select 1 from eb.forms f where f.tipo = 'anamnese'
                 and ((p_contact is not null and f.contact_id = p_contact) or (p_email is not null and lower(f.email) = lower(p_email))))
$$;

-- este pedido precisa da ficha antes do acesso? (front pago depois do corte, sem ficha)
create or replace function eb.ficha_obrigatoria(p_order text) returns boolean language plpgsql stable as $$
declare o eb.orders; v_desde timestamptz := eb.anamnese_desde();
begin
  if v_desde is null then return false; end if;
  select * into o from eb.orders where order_id = p_order;
  return o.order_id is not null and o.produto = 'front' and coalesce(o.offer_type, 'main') not in ('upsell', 'downsell', 'orderbump')
     and coalesce(o.pago_em, o.criado_em, now()) >= v_desde and not eb.anamnese_fez(o.contact_id, o.email);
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
  return case when v_ult >= v_desde then 'pendente' else 'isenta' end;
end $$;

-- o que o app e a ficha precisam (Escola · Acesso): situação + respostas do quiz (a ficha não pergunta de novo, mesmo em outro aparelho)
create or replace function eb.anamnese_info(p_email text) returns jsonb language plpgsql stable as $$
declare v_cid bigint; q eb.quiz;
begin
  select contact_id into v_cid from eb.contacts where email = lower(p_email);
  if v_cid is not null then
    select qz.* into q from eb.contact_visitors cv join eb.quiz qz using (visitor_id)
    where cv.contact_id = v_cid order by qz.completou desc, qz.atualizado_em desc limit 1;
  end if;
  return jsonb_build_object('status', eb.anamnese_status(p_email), 'desde', eb.anamnese_desde(),
    'quiz', case when q.visitor_id is not null then jsonb_build_object('nome', q.nome, 'r', q.respostas) end);
end $$;

-- ---------- textos (corpo = igual ao enviado à Meta em 21/12; e-mail com copy própria) ----------
insert into eb.wa_textos (chave, categoria, header, header_cfg, corpo, vars, botoes, email_assunto, liberado, essencial,
                          email_titulo, email_corpo, email_cta, email_ajuda) values
  ('eb_anamnese', 'utility', null, null,
   E'Olá, {{1}}. O pagamento do seu pedido #{{2}} ({{3}}) foi confirmado.\n\nPara liberar o seu acesso, preencha a sua ficha de anamnese. Leva 1 minuto e é com ela que o seu plano de 21 dias é ajustado.\n\nO link é pessoal. Se tiver qualquer dificuldade, toque em "Preciso de ajuda".',
   '{nome,pedido,produto}', '[{"tipo":"url","texto":"Preencher minha ficha"},{"tipo":"quick_reply","texto":"Preciso de ajuda","payload":"ajuda_ficha"}]',
   'Falta 1 passo pro seu acesso', true, true,
   E'Falta 1 passo pro seu acesso, {{1}}.',
   E'Pagamento confirmado. 💚\n\nAntes de abrir o seu app, eu preciso te conhecer de verdade. Não dá pra eu te entregar o mesmo plano que entrego pra todo mundo e fingir que é seu.\n\nVocê chegou até aqui por um motivo. Talvez seja aquele biquíni que ficou no fundo da gaveta. Talvez a foto que você pediu pra apagar. Ou o provador de onde você saiu sem levar nada. Seja o que for, eu quero saber, pra montar o seu ponto de partida em cima disso.\n\nÉ 1 minuto. No final você recebe a sua devolutiva e o acesso é liberado na hora.',
   'Preencher minha ficha agora', 'Precisa de ajuda? Fale com a Bia no WhatsApp'),
  ('eb_anamnese_lembrete', 'utility', null, null,
   E'Olá, {{1}}. A ficha de anamnese do pedido #{{2}} ainda não foi preenchida, e o seu acesso ao Efeito Biquíni está aguardando por ela.\n\nLeva 1 minuto. Assim que você enviar, o acesso é liberado.',
   '{nome,pedido}', '[{"tipo":"url","texto":"Preencher minha ficha"},{"tipo":"quick_reply","texto":"Preciso de ajuda","payload":"ajuda_ficha"}]',
   'Seu acesso está parado esperando por você', true, true,
   E'{{1}}, seu acesso está esperando por você.',
   E'O seu Efeito Biquíni já está pago, separado, com o seu nome. Só falta a sua ficha.\n\nEu sei como é: a gente compra com o coração cheio e depois a vida atropela. Mas foi exatamente assim das outras vezes, não foi? Dessa vez, o primeiro passo leva 1 minuto.',
   'Terminar minha ficha', 'Precisa de ajuda? Fale com a Bia no WhatsApp'),
  ('eb_anamnese_convite', 'utility', null, null,
   E'Olá, {{1}}. A sua ficha de anamnese do Efeito Biquíni já está disponível.\n\nAo preencher, você recebe a sua devolutiva: o seu ponto de partida e o plano de 21 dias ajustado ao seu objetivo. Leva 1 minuto.',
   '{nome}', '[{"tipo":"url","texto":"Preencher minha ficha"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Eu ainda não sei o que mais te dói', true, false,
   E'Eu ainda não sei o que mais te dói, {{1}}.',
   E'Você começou o Efeito Biquíni, e eu fico feliz de verdade. Mas tem uma coisa que eu nunca te perguntei: o que você quer mudar, e o que te fez desistir das outras vezes.\n\nPreparei uma ficha curta. Em 1 minuto você recebe a sua devolutiva: o seu objetivo, o que está te travando e o seu ponto de partida ajustado.',
   'Preencher minha ficha', null),
  ('eb_downsell_ficha', 'marketing', null, null,
   E'SEGUREI O SEU DESCONTO ATÉ MEIA-NOITE, {{1}}.\n\nSobre o {{2}} que eu te recomendei na sua devolutiva. Você disse não pros R$ {{3}} e eu entendo. Mas consegui segurar esse valor até meia-noite de hoje. Depois volta pra R$ {{4}} de novo.',
   '{nome,complemento,preco_ficha_down,preco_ficha}', '[{"tipo":"url","texto":"Quero com desconto"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Segurei o seu desconto até meia-noite', true, false,
   E'Segurei o seu desconto até meia-noite, {{1}}.',
   E'Sobre o {{2}} que eu te recomendei na sua devolutiva. Você disse não pros R$ {{3}} e eu entendo.\n\nMas consegui segurar esse valor até meia-noite de hoje. Depois volta pra R$ {{4}}.',
   'Quero com desconto', 'Ficou com alguma dúvida? Fale com a Bia no WhatsApp')
on conflict (chave) do update set categoria = excluded.categoria, corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes,
  email_assunto = excluded.email_assunto, essencial = excluded.essencial, email_titulo = excluded.email_titulo, email_corpo = excluded.email_corpo,
  email_cta = excluded.email_cta, email_ajuda = excluded.email_ajuda;

-- e-mail do acesso liberado (passa a sair pela régua `liberado`, depois da ficha; o eb_acesso da compra seguia só no WhatsApp)
update eb.wa_textos set email_titulo = E'Ficha recebida. Seu acesso está liberado, {{1}}. 💚',
  email_corpo = E'Recebi a sua ficha. O seu acesso ao Efeito Biquíni (pedido #{{2}}) está liberado.\n\nAmanhã é o seu dia 1: ritual de 7 minutos e a foto do dia 1 no diário. Ninguém vê, só você.\n\nAbra pelo celular e toque em "Adicionar à tela inicial" para ter o app sempre à mão. Da próxima vez, é só entrar com este mesmo e-mail.',
  email_cta = 'Abrir meu app', email_assunto = 'Seu acesso ao Efeito Biquíni está liberado'
where chave = 'eb_acesso' and email_corpo is distinct from E'Recebi a sua ficha. O seu acesso ao Efeito Biquíni (pedido #{{2}}) está liberado.\n\nAmanhã é o seu dia 1: ritual de 7 minutos e a foto do dia 1 no diário. Ninguém vê, só você.\n\nAbra pelo celular e toque em "Adicionar à tela inicial" para ter o app sempre à mão. Da próxima vez, é só entrar com este mesmo e-mail.';

-- ---------- passos ----------
-- ficha e downsell da ficha nascem SÓ E-MAIL (whatsapp = false) até os templates serem APPROVED; o acesso (eb_acesso) já é aprovado.
insert into eb.wa_passos (regua, passo, ordem, apos, dia, hora, template, se_janela, so_sem_toque, oferta, vence, ignora_janela, email, whatsapp, ativo) values
  ('ficha',          'f1_convite',    1, '0 min',   null, null,    'eb_anamnese',          'sessao', false, 'anamnese',       null,        true,  true, false, true),
  ('ficha',          'f2_lembrete',   2, '2 hours', null, null,    'eb_anamnese_lembrete', 'sessao', false, 'anamnese',       null,        false, true, false, true),
  ('ficha',          'f3_lembrete',   3, null,      1,    '10:00', 'eb_anamnese_lembrete', 'sessao', false, 'anamnese',       null,        false, true, false, true),
  ('ficha',          'f4_lembrete',   4, null,      3,    '10:00', 'eb_anamnese_lembrete', 'sessao', false, 'anamnese',       null,        false, true, false, true),
  ('liberado',       'l1_acesso',     1, '0 min',   null, null,    'eb_acesso',            'sessao', false, 'app',            null,        true,  true, true,  true),
  ('convite',        'c1_convite',    1, '0 min',   null, null,    'eb_anamnese_convite',  'sessao', false, 'anamnese',       null,        false, true, false, true),
  ('convite',        'c2_convite_wa', 2, '0 min',   null, null,    'eb_anamnese_convite',  'sessao', false, 'anamnese',       null,        false, false, true, false),
  ('downsell_ficha', 'd1_downsell',   1, '90 min',  null, null,    'eb_downsell_ficha',    'sessao', false, 'downsell_ficha', 'meianoite', true,  true, false, true)
on conflict (regua, passo) do update set ordem = excluded.ordem, apos = excluded.apos, dia = excluded.dia, hora = excluded.hora,
  template = excluded.template, oferta = excluded.oferta, vence = excluded.vence, ignora_janela = excluded.ignora_janela, email = excluded.email;
-- (whatsapp e ativo não voltam numa reaplicação: são os interruptores do "ligar o WhatsApp")
