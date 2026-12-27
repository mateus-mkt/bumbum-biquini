-- 006 · Upsell só com o vídeo (27/12). Roda DEPOIS da 005; idempotente. NÃO LIGA NADA sozinha.
--
-- O que muda quando está ligado (eb.config.upsell_vsl_desde preenchido):
--   · comprou o front → cai no vídeo (/upsell/), sem ficha. O acesso vai SÓ por e-mail, eb.vsl_min() minutos depois (régua `acesso`);
--     o app mostra a contagem até essa hora (eb.anamnese_info → status 'video' + `ate`). WhatsApp com o acesso só se o e-mail não chegou nela;
--   · régua `video` (N1): não abriu a página do vídeo → WhatsApp em ~2 min;
--   · réguas `bia_pix` / `bia_cartao`: Pix da Bia não pago / cartão recusado (templates que já existem);
--   · dia 4 vende a Bia (eb_d4_bia) no lugar do Sob Medida; Barriga no D7 para todas; ficha, convite, "falta o plano" e downsell antigo saem;
--   · WhatsApp só para o que vende: 5 erros (D5), foto do D21 e reembolso vão só por e-mail;
--   · WhatsApp primeiro, e-mail depois, e o e-mail vai SEMPRE (regra do dono). Só não vai se ela já comprou o que ele vende, reembolsou,
--     saiu da lista de e-mail ou a oferta venceu. Barrada só no WhatsApp (teto, espaçamento, sem número…) → e-mail na hora.
-- A lógica mora em 001 (eb.vsl_*, eb.anamnese_info, eb.acesso_pela_ficha), 003 (eb.wa_passo_due) e 005 (eb.regua_tick, eb.wa_destino, eb.acomp_*).
--
-- LIGAR:     select eb.vsl_lancar();            (junto com o deploy do site; guarda a hora do corte)
-- DESLIGAR (duas coisas juntas): publicar o site de antes (reverter o PR; a página nova não tem ficha) E  select eb.vsl_aplicar(false);
--            passos e textos voltam ao que eram; quem comprou com o vídeo ligado continua com o app aberto e não é cobrada pela ficha.
-- META APROVOU UM TEMPLATE:  select eb.wa_ligar_novo('eb_v4_bumps');   (eb_video, eb_v2_acomp_oferta, eb_d4_bia, eb_v4_bumps, eb_v2_barriga)

insert into eb.config (chave, valor, descricao) values
  ('upsell_vsl_desde', '', 'upsell só com o vídeo: data/hora do corte (vazio = desligado, vale a ficha). Ligar com eb.vsl_lancar()'),
  ('upsell_vsl_min', '15', 'minutos entre a compra e o e-mail de acesso / a abertura do app'),
  ('upsell_vsl_ultimo', '', 'interno: último período ligado {desde, ate}; quem comprou nele não é cobrada pela ficha se ela voltar'),
  ('upsell_vsl_antes', '', 'interno: passos e textos como eram antes de ligar o upsell só com o vídeo (eb.vsl_aplicar(false) devolve)')
on conflict (chave) do nothing;

-- ---------- Textos (aprovados pelo dono em 27/12). liberado = APPROVED na Meta: só eb.wa_ligar_novo muda ----------
insert into eb.wa_textos (chave, categoria, corpo, vars, botoes, email_assunto, email_titulo, email_corpo, email_cta, email_ajuda, essencial, liberado, substitui) values
  ('eb_video', 'marketing',
   E'NÃO COMEÇA ANTES DE VER ISTO, {{1}}.\n\nO seu pagamento foi confirmado e o seu acesso chega no seu e-mail em uns 15 minutos. Mas antes eu preciso falar com você.\n\nQuantas vezes você já começou animada e parou sem contar pra ninguém? Voltou a puxar a blusa pra baixo, a fugir da foto, a apagar a luz?\n\nNão foi preguiça. Eu gravei um vídeo que mostra o que te faz largar sempre no mesmo ponto. Assiste agora, antes do seu Dia 1.',
   '{nome}', '[{"tipo":"url","texto":"Assistir agora"},{"tipo":"quick_reply","texto":"Preciso de ajuda","payload":"ajuda_ficha"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Antes do seu Dia 1, eu preciso te falar uma coisa', 'Eu não quero que você pare de novo, {{1}}.',
   E'O seu pagamento foi confirmado. Mas antes do seu Dia 1, eu preciso falar com você.\n\nQuantas vezes você já começou animada e parou sem contar pra ninguém? Voltou a puxar a blusa pra baixo, a fugir da foto, a apagar a luz?\n\nNão foi preguiça. Eu gravei um vídeo que mostra o que te faz largar sempre no mesmo ponto. Assiste agora, antes do seu Dia 1.\n\nE já tem presente te esperando: o Lanche da Cama de hoje à noite.',
   'Assistir agora', null, false, false, null),
  ('eb_v2_acomp_oferta', 'marketing',
   E'FOI VOCÊ QUE DISSE NÃO, OU FOI O MEDO, {{1}}?\n\nEu conheço esse medo: pagar, tentar e ter que admitir mais uma vez que parou no meio. Por isso você prefere tentar sozinha. Assim, se não der, ninguém fica sabendo.\n\nSó que foi sozinha que você parou todas as vezes. A Bia te chama todo dia, corrige o seu movimento e te segura no dia em que você for largar.\n\nSegurei a sua vaga por R$ {{2}} até meia-noite. Depois volta pra R$ {{3}} de novo.',
   '{nome,acomp_preco_down,acomp_preco}', '[{"tipo":"url","texto":"Quero minha vaga"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Foi você que disse não, ou foi o medo?', 'Foi você que disse não, ou foi o medo, {{1}}?',
   E'Eu conheço esse medo: pagar, tentar e ter que admitir mais uma vez que parou no meio. Por isso você prefere tentar sozinha. Assim, se não der, ninguém fica sabendo.\n\nSó que foi sozinha que você parou todas as vezes. A Bia te chama todo dia, corrige o seu movimento e te segura no dia em que você for largar.\n\nSegurei a sua vaga por R$ {{2}} até meia-noite. Depois volta pra R$ {{3}} de novo.',
   'Quero minha vaga', null, false, false, 'eb_acomp_oferta'),
  ('eb_d4_bia', 'marketing',
   E'HOJE DEU VONTADE DE LARGAR, {{1}}?\n\nO espelho está igual. A coxa queima, o bumbum não. E aquela voz já começou: "viu? comigo nada funciona".\n\nEu sei o que vem depois. Você pula um dia, depois outro, e volta a escolher roupa pelo que ela esconde. Sem contar pra ninguém que parou de novo.\n\nNão faz isso com você. É nessa hora que a Bia te segura, todo dia, aqui no WhatsApp. Abriu uma vaga: R$ {{2}}, só até meia-noite.',
   '{nome,acomp_preco_down}', '[{"tipo":"url","texto":"Quero a Bia comigo"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Hoje deu vontade de largar?', 'Hoje deu vontade de largar, {{1}}?',
   E'O espelho está igual. A coxa queima, o bumbum não. E aquela voz já começou: "viu? comigo nada funciona".\n\nEu sei o que vem depois. Você pula um dia, depois outro, e volta a escolher roupa pelo que ela esconde. Sem contar pra ninguém que parou de novo.\n\nNão faz isso com você. É nessa hora que a Bia te segura, todo dia, no WhatsApp. Abriu uma vaga: R$ {{2}}, só até meia-noite.',
   'Quero a Bia comigo', null, false, false, null),
  ('eb_v4_bumps', 'marketing',
   E'VAI ACORDAR O BUMBUM E CONTINUAR ESCONDENDO, {{1}}?\n\nPorque não é só o formato. É a pele que te faz apagar a luz. E é o dia inteiro sentada que põe ele pra dormir de novo.\n\nO Bumbum Lisinho cuida da pele em 5 minutos, no banho. O Bumbum na Cadeira não deixa ele apagar no meio do expediente.\n\nNo app os dois custam {{2}}. Até {{3}}, você leva os dois por {{4}}, no mesmo app.',
   '{nome,dupla_de,prazo,preco_dupla}', '[{"tipo":"url","texto":"Quero os dois"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Vai acordar o bumbum e continuar escondendo?', 'Vai acordar o bumbum e continuar escondendo, {{1}}?',
   E'Porque não é só o formato. É a pele que te faz apagar a luz. E é o dia inteiro sentada que põe ele pra dormir de novo.\n\nO Bumbum Lisinho cuida da pele em 5 minutos, no banho. O Bumbum na Cadeira não deixa ele apagar no meio do expediente.\n\nNo app os dois custam {{2}}. Até {{3}}, você leva os dois por {{4}}, no mesmo app.',
   'Quero os dois', null, false, false, null),
  ('eb_v2_barriga', 'marketing',
   E'JÁ ABRIU O BOTÃO DA CALÇA HOJE, {{1}}?\n\nDe manhã ela fecha. No fim do dia você está sentada com a bolsa no colo, pra ninguém ver a barriga estufada. E na foto, prende a respiração.\n\nBoa parte disso não é gordura: é inchaço. O Barriga de Biquíni são 14 dias de hábitos simples contra ele.\n\nR$ 47. E entrando até {{2}}, o Shot Ativa Bumbum vai de presente.',
   '{nome,prazo}', '[{"tipo":"url","texto":"Quero a barriga"},{"tipo":"quick_reply","texto":"Não quero receber","payload":"sair"}]',
   'Você já abriu o botão da calça hoje?', 'Já abriu o botão da calça hoje, {{1}}?',
   E'De manhã ela fecha. No fim do dia você está sentada com a bolsa no colo, pra ninguém ver a barriga estufada. E na foto, prende a respiração.\n\nBoa parte disso não é gordura: é inchaço. O Barriga de Biquíni são 14 dias de hábitos simples contra ele.\n\nR$ 47. E entrando até {{2}}, o Shot Ativa Bumbum vai de presente.',
   'Quero a barriga', null, false, false, null)
on conflict (chave) do update set categoria = excluded.categoria, corpo = excluded.corpo, vars = excluded.vars, botoes = excluded.botoes,
  email_assunto = excluded.email_assunto, email_titulo = excluded.email_titulo, email_corpo = excluded.email_corpo, email_cta = excluded.email_cta,
  email_ajuda = excluded.email_ajuda, essencial = excluded.essencial, substitui = excluded.substitui;   -- `liberado` não é mexido aqui

-- ---------- Passos novos (as réguas só existem no tick com o corte ligado) ----------
insert into eb.wa_passos (regua, passo, ordem, apos, dia, hora, template, se_janela, so_sem_toque, oferta, vence, ativo, ignora_janela, email, whatsapp, email_atraso) values
  ('acesso',     'a1_acesso',   1, '15 min', null, null, 'eb_acesso',            'sessao', false, 'app',   null, true, true, true,  false, null),   -- na prática: eb.vsl_min()
  ('acesso',     'a2_whatsapp', 2, '25 min', null, null, 'eb_acesso',            'sessao', false, 'app',   null, true, true, false, true,  null),   -- só se o e-mail não chegou nela
  ('acesso',     'a3_email',    3, '1 hour', null, null, 'eb_acesso',            'sessao', false, 'app',   null, true, true, true,  false, null),   -- 2ª tentativa: só se o e-mail falhou no envio
  ('video',      'v1_video',    1, '2 min',  null, null, 'eb_video',             'sessao', false, 'video', null, true, true, true,  true,  '3 hours'),
  ('bia_pix',    'x1_pix',      1, '15 min', null, null, 'eb_pix_pendente',      'sessao', false, 'bia',   null, true, true, true,  true,  '1 hour'),
  ('bia_cartao', 'x1_recusado', 1, '5 min',  null, null, 'eb_cartao_recusado2',  'sessao', false, 'bia',   null, true, true, true,  true,  '1 hour')
on conflict (regua, passo) do nothing;

-- ---------- Templates novos: liga o que a Meta aprovou ----------
-- p_chave = template aprovado (null = só reaplica os já liberados; a migração chama assim). E3 e E4 valem com ou sem o vídeo; o dia 4 com a
-- Bia só com o vídeo ligado. E1 entra sozinho pelo `substitui`; a N1 (eb_video) só precisa do liberado.
create or replace function eb.wa_ligar_novo(p_chave text default null) returns jsonb language plpgsql as $$
declare v_on boolean := eb.vsl_desde() is not null;
begin
  if p_chave is not null then
    if p_chave not in ('eb_video', 'eb_v2_acomp_oferta', 'eb_d4_bia', 'eb_v4_bumps', 'eb_v2_barriga') then
      return jsonb_build_object('ok', false, 'motivo', 'template_desconhecido'); end if;
    update eb.wa_textos set liberado = true where chave = p_chave;
  end if;
  update eb.wa_passos p set template = t.chave from eb.wa_textos t
   where t.liberado and ((p.passo = 'b1b_bumps' and t.chave = 'eb_v4_bumps') or (p.passo = 'b5_barriga' and t.chave = 'eb_v2_barriga')) and p.regua = 'compra';
  if v_on then   -- dia 4 com a Bia: vale até a meia-noite do dia do envio; e-mail 21h30
    update eb.wa_passos p set template = t.chave, oferta = 'downsell_acompanhamento', vence = 'hoje', email_atraso = '2 hours 30 min' from eb.wa_textos t
     where t.liberado and t.chave = 'eb_d4_bia' and p.regua = 'compra' and p.passo = 'b4_d4';
  end if;
  return jsonb_build_object('ok', true, 'video_ligado', v_on,
    'liberados', (select coalesce(jsonb_agg(chave order by chave), '[]') from eb.wa_textos
                   where liberado and chave in ('eb_video', 'eb_v2_acomp_oferta', 'eb_d4_bia', 'eb_v4_bumps', 'eb_v2_barriga')));
end $$;

-- ---------- Liga / desliga passos e textos ----------
create or replace function eb.vsl_aplicar(p_ligado boolean) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  if not p_ligado then
    v := nullif(eb.cfg('upsell_vsl_antes'), '')::jsonb;
    if eb.vsl_desde() is not null then
      update eb.config set valor = jsonb_build_object('desde', eb.cfg('upsell_vsl_desde'), 'ate', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))::text,
        atualizado_em = now() where chave = 'upsell_vsl_ultimo';
    end if;
    update eb.config set valor = '', atualizado_em = now() where chave = 'upsell_vsl_desde';
    if v is not null then
      update eb.wa_passos p set template = x.template, oferta = x.oferta, vence = x.vence, ativo = x.ativo, whatsapp = x.whatsapp, email = x.email, email_atraso = x.email_atraso
        from jsonb_populate_recordset(null::eb.wa_passos, v->'passos') x where p.regua = x.regua and p.passo = x.passo;
      update eb.wa_textos t set email_assunto = x.email_assunto, email_titulo = x.email_titulo, email_corpo = x.email_corpo, email_cta = x.email_cta
        from jsonb_populate_recordset(null::eb.wa_textos, v->'textos') x where t.chave = x.chave;
      update eb.acomp_roteiro r set mensagens = x.mensagens from jsonb_populate_recordset(null::eb.acomp_roteiro, v->'roteiro') x where r.chave = x.chave;
      update eb.config set valor = '', atualizado_em = now() where chave = 'upsell_vsl_antes';
    end if;
    return jsonb_build_object('ok', true, 'ligado', false, 'devolvido', v is not null) || jsonb_build_object('novos', eb.wa_ligar_novo());
  end if;

  if eb.vsl_desde() is null then return jsonb_build_object('ok', false, 'motivo', 'sem_corte: use eb.vsl_lancar()'); end if;
  if coalesce(eb.cfg('upsell_vsl_antes'), '') = '' then   -- 1ª vez: guarda como estava
    update eb.config set atualizado_em = now(), valor = jsonb_build_object(
      'passos', (select jsonb_agg(to_jsonb(p)) from eb.wa_passos p where p.regua in ('compra', 'downsell', 'downsell_ficha', 'ficha', 'liberado', 'convite', 'reembolso', 'pix', 'cartao', 'abandono', 'lead')),
      'textos', (select jsonb_agg(to_jsonb(t)) from eb.wa_textos t where t.chave = 'eb_acesso'),
      'roteiro', (select jsonb_agg(to_jsonb(r)) from eb.acomp_roteiro r where r.chave in ('d0', 'd0_sem_ficha')))::text
     where chave = 'upsell_vsl_antes';
  end if;

  -- fora: ficha, convite, liberado (o acesso sai pela régua `acesso`), acesso e "falta o plano" na compra, downsell antigo
  update eb.wa_passos set ativo = false where regua in ('ficha', 'convite', 'liberado', 'downsell') or (regua = 'compra' and passo in ('b1_acesso', 'b2_plano'));
  -- só e-mail: 5 erros (D5), foto do D21, reembolso
  update eb.wa_passos set whatsapp = false, email_atraso = null where (regua, passo) in (('compra', 'b4b_erros'), ('compra', 'b7_d21'), ('reembolso', 'r1_ajuda'));
  -- 1ª reação: o e-mail deixa de sair junto com o WhatsApp
  update eb.wa_passos set email_atraso = '1 hour' where (regua, passo) in (('pix', 'p1_pix'), ('pix', 'p1b_lembrete'), ('cartao', 'p1_recusado'), ('abandono', 'p1_quebra'), ('lead', 'p1_quebra'));
  update eb.wa_passos set email_atraso = '2 hours', whatsapp = true where regua = 'downsell_ficha';
  -- as novas também (a 003 zera o atraso de todo passo que ignora a janela quando é reaplicada)
  update eb.wa_passos set email_atraso = case regua when 'video' then interval '3 hours' else interval '1 hour' end where regua in ('video', 'bia_pix', 'bia_cartao');

  update eb.wa_textos set email_assunto = 'Seu acesso ao Efeito Biquíni está liberado', email_titulo = 'Chegou a hora, {{1}}. O seu app está aberto. 💚',
    email_corpo = E'Você não comprou um treino. Comprou a chance de parar de se esconder: da foto, da praia, do espelho do provador.\n\nHoje à noite: o seu presente, o Lanche da Cama, em 2 minutos.\nAmanhã, ao acordar: o seu Dia 1. São 7 minutos, ainda na cama.\n\nE quando chegar o dia 4 e bater aquele "comigo nada funciona", lembra deste e-mail: não é você que falhou. É o dia em que quase todo mundo larga. Faz os 7 minutos mesmo assim.\n\nPara entrar, use este mesmo e-mail (pedido #{{2}}). Pelo celular, toque em "Adicionar à tela inicial" para ter o app sempre à mão.',
    email_cta = 'Abrir meu app' where chave = 'eb_acesso';

  -- 1ª conversa com a Bia, sem citar a ficha
  update eb.acomp_roteiro set mensagens = array[
    'Oii, {nome}! 💚 Que bom te ver aqui. A partir de agora a gente vai junto, todo dia, até você pegar o jeito.',
    case chave when 'd0' then 'Combinado: vou te chamar todo dia {horario}. 💚'
               else 'Vou te chamar todo dia às 8h. Se quiser outro horário, me responde: manhã, almoço ou noite.' end,
    'Pra começar, me manda uma foto de costas do seu dia 0 (de biquíni, calcinha ou legging). É só pra você comparar depois 📸']
   where chave in ('d0', 'd0_sem_ficha');
  return jsonb_build_object('ok', true, 'ligado', true, 'desde', eb.vsl_desde(), 'novos', eb.wa_ligar_novo());
end $$;

-- lançamento (uma chamada; a 2ª não muda a data do corte)
create or replace function eb.vsl_lancar() returns jsonb language plpgsql as $$
begin
  update eb.config set valor = to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), atualizado_em = now()
   where chave = 'upsell_vsl_desde' and coalesce(valor, '') = '';
  return eb.vsl_aplicar(true);
end $$;

-- a 003, a 004 e a 005 regravam parte disso quando reaplicadas: com o vídeo ligado, põe de volta
do $$ begin
  if eb.vsl_desde() is not null then perform eb.vsl_aplicar(true); else perform eb.wa_ligar_novo(); end if;
end $$;
update eb.config set valor = '', atualizado_em = now() where chave = 'migrando_desde';   -- baixa a trava da 001: a régua volta
