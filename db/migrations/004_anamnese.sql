-- ============================================================
-- Escola · ficha de anamnese obrigatória no pós-compra (21/12). Idempotente; aplicar depois da 001 → 002 → 003.
-- Compra do front aprovada (depois do corte) → convite para a ficha (e-mail; WhatsApp quando os templates forem APPROVED)
-- → lembretes em 2 h, D+1 e D+3 → ficha enviada → acesso liberado (WhatsApp eb_acesso + e-mail).
-- O acesso NÃO sai antes da ficha (decisão de 21/12). Quem comprou antes do corte não é bloqueada: recebe 1 convite.
-- Viu a oferta do complemento na ficha (R$ 67 e/ou o downsell) e não comprou → eb_downsell_ficha em 90 min, com o preço do downsell (produto e preços em variável).
-- Onde mexe fora daqui: eb.ingest_order (001: sem e-mail de acesso na compra com ficha obrigatória), eb.regua_tick e
-- eb.wa_destino (003: réguas ficha, liberado, convite, downsell_ficha; destinos anamnese e downsell_<produto>).
-- Ligar:      update eb.config set valor = 'sim' where chave = 'anamnese_ativo';
--             update eb.config set valor = now()::text where chave = 'anamnese_desde';   -- data de corte
-- Pré-requisito: wa_modo = 'producao' (o acesso depois da ficha sai pela régua).
-- Desligar:   update eb.config set valor = 'nao' where chave = 'anamnese_ativo';  e liberar quem ficou sem ficha (a conciliação manda o acesso):
--             update eb.orders set acesso_enviado_em = null where produto = 'front' and status = 'paid'
--               and coalesce(pago_em, criado_em) >= '<data de corte>' and not eb.anamnese_fez(contact_id, email);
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

-- funções (anamnese_desde, anamnese_fez, ficha_obrigatoria, acesso_pela_ficha, anamnese_status, anamnese_info) ficam na 001:
-- eb.ingest_order e eb.regua_tick chamam essas funções, então elas existem mesmo se esta migração não for aplicada.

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
   E'Sobre o {{2}} que eu te recomendei na sua devolutiva. Eu entendo se ali não era o momento.\n\nMas consegui segurar um desconto pra você: R$ {{3}} até meia-noite de hoje. Depois volta pra R$ {{4}}.',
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
