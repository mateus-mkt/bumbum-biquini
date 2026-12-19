#!/usr/bin/env python3
"""Gera docs/recuperacao-whatsapp.md a partir das sementes do banco (eb.wa_textos, wa_passos, wa_respostas, dor_textos).
Uso: PGHOST=... PGPORT=... PGUSER=... PGDATABASE=eb python3 scripts/gerar-doc-recuperacao.py > docs/recuperacao-whatsapp.md
O banco local é preparado com db/migrations/001..003. Texto fixo (mecânica, operação) fica aqui; copy vem do banco."""
import json, subprocess, os

def q(sql):
    out = subprocess.check_output(['psql', '-At', '-c', f"select coalesce(jsonb_agg(t), '[]') from ({sql}) t"], text=True)
    return json.loads(out)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
passos = q("select regua, passo, ordem, apos::text apos, dia, to_char(hora,'HH24:MI') hora, template, se_janela, so_sem_toque, oferta, vence, ativo, whatsapp from eb.wa_passos order by regua, ordem, dia nulls first")
textos = {t['chave']: t for t in q("select chave, categoria, header, corpo, vars, botoes, email_assunto, variante_de, email_titulo, email_corpo, email_cta, email_ajuda, email_oferta, email_de, liberado, essencial, substitui from eb.wa_textos order by chave")}
# textos usados só por passos sem WhatsApp (só e-mail): não são templates da Meta
so_email = {p['template'] for p in passos if not p['whatsapp']} - {p['template'] for p in passos if p['whatsapp']}
respostas = q("select gatilho, audio_cfg, texto, oferta, lista, objecao, espera from eb.wa_respostas order by gatilho")
dores = q("select dor, cena, consequencia, desejo from eb.dor_textos order by dor")
# roteiros dos áudios no ar (voz da Bia, clipes do gerador de vídeo IA; sem preço em reais, sem prazo, sem promessa de resultado)
audios = {
  'falar': ('8 s', 'Vi que você fez o teste e parou. Foi o preço, a dúvida ou o tempo? Toca embaixo, eu te falo direto.'),
  'preco': ('16 s', 'Hmm, entendi. Faz a conta: mais um ano escondendo o bumbum sai bem mais caro. São menos de três reais por dia. E se não for pra você, tem sete dias pra pedir o dinheiro de volta. O link tá aqui.'),
  'funciona': ('16 s', 'Hmm, entendi. Vou ser direta: se agachar mais pesado resolvesse, já tinha resolvido. O seu bumbum dormiu de tanto você ficar sentada. E ninguém te ensinou a acordar ele primeiro. O ritual faz isso, na cama, em sete minutos. O link tá aqui.'),
  'confiavel': ('14 s', 'Hmm, entendi. O pagamento é pela Cakto, uma plataforma grande de pagamento, e o acesso chega no seu e-mail na hora. E você tem sete dias de garantia: não gostou, pede o dinheiro de volta.'),
  'tempo': ('8 s', 'Hmm, entendi. São sete minutos, na cama, antes de levantar. Se dá tempo de escovar os dentes, dá tempo do ritual.'),
  'clique': ('16 s', 'Você chegou até o pagamento e parou. Normalmente é um de três: o valor, a dúvida se funciona ou o tempo. São menos de três reais por dia, sete dias de garantia, e sete minutos na cama. O link tá aqui, já preenchido.'),
  'cartao': ('8 s', 'Seu cartão não passou. Às vezes o banco barra compra online sozinho. Tenta pelo Pix: é na hora.'),
  'pix2': ('8 s', 'Seu Pix tá gerado, só falta colar no app do banco. Leva um minuto. O código tá na mensagem aí em cima.'),
}

NOMES = {'pix': 'Pix gerado e não pago', 'cartao': 'Cartão recusado', 'abandono': 'Checkout abandonado', 'lead': 'Lead do quiz sem checkout (braço A da captura)',
         'clique': 'Clicou no link de checkout e não comprou (passo extra)', 'compra': 'Comprou o front', 'downsell': 'Recusou o Sob Medida no chat', 'reembolso': 'Pediu reembolso'}
def quando(p):
    if p['apos']:
        h, m, _ = p['apos'].split(':')[0:3] if p['apos'].count(':') >= 2 else (0, 0, 0)
        if ' day' in p['apos']: return p['apos']
        mins = int(h) * 60 + int(m)
        return f"+{mins} min" if mins < 120 else f"+{mins // 60} h"
    return f"D{p['dia']} {p['hora']}" if p['dia'] is not None else '—'
def cell(v): return str(v).replace('|', '\\|')

o = []
w = o.append
w("""# Recuperação por WhatsApp e e-mail

Régua **automática**, sem atendimento humano para quem não comprou.
**Este arquivo é gerado** (`scripts/gerar-doc-recuperacao.py`) a partir das sementes de `db/migrations/003_recuperacao.sql`
(`eb.wa_textos`, `eb.wa_passos`, `eb.wa_respostas`, `eb.dor_textos`). Mudou a copy: mude a semente, rode o gerador e recrie o template na Meta
(texto aprovado não pode mudar sem nova revisão).

## Como funciona

- **Número:** +55 31 93621-0426 (BM Automato; `eb.config.wa_phone_id`/`wa_waba_id`) · nome exibido "Efeito Biquíni" · quem fala é a **Bia, do Efeito Biquíni**. O número antigo (+55 31 95348-4636) saiu da recuperação em 16/12 e voltou a falar direto com a caixa 1 do Chatwoot.
- **Quem decide é o banco.** O n8n chama `eb.regua_tick()` a cada 5 min e entrega o que ele devolve (workflow `Escola · Régua WhatsApp`). Funções em SQL, testadas em `db/tests/test_regua.sql`.
- **Envio: Graph API direta** (decisão do dono, 15/12: opção "Graph + espelho"; a Graph devolve o id do botão tocado e o status por mensagem).
- **Modos** (`eb.config.wa_modo`): `desligado` · `dry_run` (calcula e grava, não envia: padrão) · `teste` (envia só para `telefones_teste`) · `producao`.
- **Chatwoot** (`crm.automato.pro`, caixa **2** = número novo; `eb.config.chatwoot_inbox`): **toda pessoa que escreve texto livre cai na caixa e espera atendimento**, comprou ou não (decisão do dono, 16/12). Também vão para lá compradoras, números desconhecidos, telefones de teste e números que um atendente chamou à mão. O robô só cuida dos disparos e das respostas aos botões.
  O workflow `Escola · WhatsApp entrada` repassa o webhook da Meta ao Chatwoot, com os mesmos bytes e a mesma assinatura, quando `eb.wa_entrada`/`eb.wa_status` devolvem `repassar`.
  Tudo o que a régua e o robô enviam é espelhado lá para todos (`eb.config.chatwoot_espelho = todos`; `source_id` = id da Meta: o Chatwoot **não** reenvia), para o atendente ver o que a pessoa recebeu. Cada disparo cria (ou reusa) a conversa da pessoa na caixa 2.
  Mensagem enviada à mão pelo Chatwoot chega normalmente (o Chatwoot usa a própria credencial); o status volta ao Chatwoot pelo repasse e a resposta da pessoa também, por 7 dias (`eb.wa_humano`).
- **Janela de 24 h:** o toque no botão abre a janela; dentro dela as respostas saem como mensagem livre (grátis). Fora, só template.
- **Horário:** passos **agendados** (dia + hora, ex.: D1 19h) só saem das 8h às 22h (São Paulo; `eb.config.wa_janela`). Só a **1ª reação a uma ação recente** (Pix gerado, cartão recusado, abandono, lead sem checkout, acesso liberado, reembolso) e o **downsell** (o preço vence no dia) saem a qualquer horário (`wa_passos.ignora_janela`). A 2ª quebra e os demais esperam as 8h. **Tetos:** régua A (não comprou) até 3 templates de marketing em 72 h; régua B (comprou) até 4 em 21 dias.
- **Sai da régua:** comprou, "Não quero receber", número sem WhatsApp, reembolso.
- **Texto livre:** resposta automática com a lista de dúvidas. Não há pessoa lendo (decisão do dono).
- **Custo (config `wa_custo_marketing` / `wa_custo_utilidade`, usado só para estimar no /dash):** R$ 0,32 e R$ 0,035 por mensagem. Valor de referência: conferir a tabela oficial da Meta antes de confiar. Limite atual do número: TIER_250.

### Teste A × B dos ganchos (decisão do dono)
- A **primeira linha** de cada template de marketing, em CAIXA ALTA, tem duas versões. **A** = template principal; **B** = `<chave>b`. Resto do texto, botões e mídia iguais.
- Sorteio **50/50 por pessoa**, fixo (`eb.wa_bucket`, gravado em `eb.contacts.wa_variante`): a pessoa recebe a mesma versão em todos os passos. **Sem grupo de controle.** Utilidade (Pix, cartão, acesso, D21, reembolso) fica fora.
- **Rastreio:** `wa_envios.variante`/`grupo`; todo evento (`wa_scheduled`, `wa_sent`, `wa_delivered`, `wa_read`, `wa_reply`, `wa_link_click`) leva `variante` e `grupo`; o PostHog recebe `$set wa_variante`; o link leva `src=wa_<régua>_<passo>.A|.B` (Utmify → UTMs → agrupar por **src**).
- **Onde ver:** `/dash` → Recuperação por WhatsApp → "Teste A × B dos ganchos" (view `eb.v_wa_ab`). Decide a **receita por pessoa**; lido, toque e clique são guardas. Abaixo de 100 pessoas por lado o painel avisa "poucas pessoas".

### Utilidade em escada (17/12, decisão do dono)
- Utilidade custa menos que marketing. Meta: utilidade = **não promocional** e **específica do pedido/conta**. Utilidade julgada marketing é **aprovada como MARKETING** (sem rejeição). Uso indevido repetido gera aviso, depois limite e bloqueio de utilidade (risco aceito pelo dono).
- Cada passo de venda ganhou uma versão `eb_u_*` (degrau 1: sem gancho em caixa alta, sem "último"/"o link para de funcionar", sem foto de aluna; com o dado do pedido; **preço e oferta ficam**; "bumbum" vira 🍑). Os templates de marketing atuais ficam como **reserva**.
- `eb.wa_textos.liberado = false` até a Meta aprovar **como UTILITY**. Depois: `update eb.wa_textos set liberado = true where chave in (…)` e `select eb.wa_ligar_utilidade();` (troca o template dos passos e liga o D1 da Dupla / WhatsApp do D5). Passo apontado para um `eb_u_*` não liberado usa a reserva (`email_de`).
- Voltou MARKETING: fica desligado e desce um degrau com nome novo (`eb_u_x2`: sai preço/desconto/prazo; a oferta vai depois do toque ou no app). Degrau 3: só status do pedido + ação + botão neutro.
- **Essenciais** (`essencial`): Pix pendente, lembrete do Pix, cartão recusado (2), acesso, reembolso. Saem mesmo depois de "Não quero receber" e não contam no teto. Todo o resto, inclusive utilidade de venda, respeita "Não quero receber", teto e espaçamento (`eb.wa_conta_teto`; o D21 fica fora do teto).
- E-mail do passo: o mesmo do template de reserva (`email_de`, variáveis remapeadas por nome). Utilidade não tem teste A/B.

### Recuperação v2 (19/12, decisão do dono)
- Copy mais apelativa (dor, vergonha, lado sentimental) para a régua de quem **não comprou**: `eb_v2_<atual>` e `eb_v2_<atual>b` (16 templates de marketing, mesmas variáveis, botões e mídia). Urgência mantida.
- Cada um tem `substitui = <template atual>`. A régua escolhe o template de sempre (1º contato, presente, gancho A/B) e, no fim, troca pelo v2 se ele estiver `liberado`. O grupo do A/B passa a ser o A do v2.
- Nascem `liberado = false`. Quando estiverem APPROVED na Meta: `update eb.wa_textos set liberado = true where substitui is not null and chave in (…)`. Voltar: `liberado = false`. Reaplicar a migração não mexe em `liberado`.
- E-mail: continua o do template atual (`email_de`). Utilidade/essenciais e a régua de compradoras não mudam.
- Parada: nota do número amarela → `liberado = false` nos v2.

### Links
Todo botão de link passa por `escoladobumbum.com.br/r/<id>` (conta o clique; prévia do WhatsApp e robôs não contam) e leva ao checkout da Cakto **com nome, e-mail e telefone preenchidos**. Mantém as UTMs do anúncio e marca `src` + `sck=<visitor_id>`.
O link **não bloqueia** quem clica depois do prazo: abre a mesma oferta. O prazo citado na copy é **narrativo** (decisão do dono, 15/12; risco de CDC/Meta aceito).

### Áudio e vídeo
- Áudio: `ogg/opus` mono, enviado com `"voice": true` (nota de voz com a foto do perfil). mp3 aparece como arquivo de música. **Template não carrega áudio** (cabeçalho só aceita texto, imagem, vídeo e documento): o áudio só vai dentro da conversa aberta (24 h), depois que a pessoa toca num botão.
- **Voz = a da Bia do gerador de vídeo IA** (a mesma da VSL). O áudio é extraído de clipes de 8 s (Veo 3.1 Lite via OpenRouter, ~US$ 0,40 por clipe), juntados com ffmpeg e convertidos para opus. Arquivos em `site/assets/audio/wa/`; fontes em `docs/vsl/wa-amostras/`. URLs em `eb.config` `wa_audio_*` (só valem depois do deploy do site). Os áudios do TTS antigo (`gpt-audio`) saíram; sobram `pagamento` e `sob` (TTS, sem uso novo) até serem regravados.
- **Regras de copy dos áudios** (aprovadas pelo dono, 16/12): **sem número de preço em reais** (a oferta da conversa pode ser R$ 47 ou R$ 23,50 e o áudio é estático; o preço vai no texto que acompanha), **sem prazo** (áudio não tem data), **sem promessa de resultado** e sem a Bia dizendo que fez o ritual; garantia só como política de 7 dias; 1 objeção por áudio, abre com "Hmm, entendi".
- **Pausa de 30 s** (`eb.config.wa_espera_resposta`; 0 desliga) antes do áudio de resposta às objeções e ao `clique`, para a conversa parecer humana (áudio 1 pergunta: "Pode falar" → ela escolhe → ~30 s depois chega o "Hmm, entendi…"). `sair`, `pago`, "Me explica", `cartao` e `pix2` saem na hora. Quem espera é o node **Wait** do workflow `Escola · WhatsApp entrada` (campo `espera_seg` em cada ação).
- Vídeo do `eb_prova` (D1 do abandono): clipe novo da Bia, 16 s, conteúdo que a VSL não tem (aprovado 16/12; `site/assets/video/wa/prova.mp4`, `eb.config.wa_video_prova`).

### Rastreio das objeções e taxa de resposta por template
- **Objeção tocada:** cada toque numa objeção (`preco`, `funciona`, `confiavel`, `tempo`; `clique` = "multipla"; `cartao`/`pix2` = "pagamento") grava `eb.contacts.wa_objecao` (a última) e `wa_objecoes` (todas, em ordem, sem repetir), o envio da conversa (`wa_envios.objecao`, `origem_regua` = régua do botão tocado) e o evento `wa_reply` (`objecao`, `origem_regua`, `$set wa_objecao` no PostHog, para cohort). Compradora e número atendido à mão não entram.
- **"Não escolheu":** tocou em "Pode falar" e não escolheu nenhuma objeção em 24 h.
- **Onde ver:** `/dash` → Recuperação → "Objeções: o que trava" (view `eb.v_wa_objecoes`: pessoas, toques, % que clicou no link, vendas e receita por objeção × régua de origem × gancho A/B) e "Taxa de resposta por template" (entregues, lidas, **respostas** = tocou num botão ou escreveu depois do envio, cliques, vendas, custo, e o que tocaram: botão por botão). Taxas sobre as **entregues**; só conta o que foi como template da Meta. Abaixo de 100 entregues/pessoas o painel avisa "poucas pessoas".
- **Atribuição da resposta:** o toque em botão leva o id do envio (`gatilho:envio_id`); texto digitado vai ao último envio daquele número.

### Passos novos (Fase 2) e como ligar
Os dois passos novos foram **ligados** em 16/12 (`wa_passos.ativo = true`, modo teste; só enviam de verdade depois que o template for APPROVED). As duas trocas de template também foram feitas em 16/12, porque na conta do número novo os 33 templates estão em análise juntos (a migração 003 aplica; ajuste manual não é desfeito):
- `pix`/`p1b_lembrete` (~20 min): `eb_pix_lembrete` (utilidade) com o código do Pix e o botão "Me ajuda" → áudio `pix2` + código. Sem Pix válido (venceu), a resposta manda link novo, sem o áudio "Pix gerado".
- `clique`/`c1_clique` (20 min depois do 1º clique no link de checkout da régua, **1x a cada 48 h**): `eb_clique` (marketing, A/B no gancho) com "Me ajuda" → áudio `clique` + link preenchido. Não rouba a régua do Pix/abandono (passo extra). Pula se comprou, se gerou Pix/cartão recusado depois do clique ou se já recebeu há menos de 48 h.
- `pix`/`p3_link_novo` (D+1): `eb_link_novo_foto` (+ B `eb_link_novo_fotob`): mesmo texto/botões do `eb_link_novo`, com a **foto de aluna (JPG, nº 1 da LP) no cabeçalho** (`eb.config.wa_img_prova`).
- `cartao`: `eb_cartao_recusado2` ("Me ajuda" → áudio `cartao`: "o banco barra compra online sozinho; tenta pelo Pix" + link do Pix).

## Réguas e passos
""")
por = {}
for p in passos: por.setdefault(p['regua'], []).append(p)
for r, ps in por.items():
    w(f"\n### {NOMES.get(r, r)} (`{r}`)\n")
    w("| Passo | Quando | Template (A) | Categoria | Se a janela estiver aberta | Só se não tocou | Oferta |\n|---|---|---|---|---|---|---|")
    for p in ps:
        t = textos.get(p['template'], {})
        of = (p['oferta'] or '—') + (f" · prazo {p['vence']}" if p['vence'] else '')
        if not p['whatsapp']:
            w(f"| `{p['passo']}`{'' if p['ativo'] else ' (desligado)'} | {quando(p)} | `{p['template']}` (**só e-mail**) | — | — | — | {cell(of if p['oferta'] else (t.get('email_oferta') or '—'))} |")
            continue
        w(f"| `{p['passo']}`{'' if p['ativo'] else ' (desligado)'} | {quando(p)} | `{p['template']}` | {t.get('categoria', '?')} | {'mensagem livre' if p['se_janela'] == 'sessao' else 'pula'} | {'sim' if p['so_sem_toque'] else 'não'} | {cell(of)} |")
w("""
Regras que o código aplica em cima da tabela: o 1º contato de cada pessoa usa `eb_quebra_1` ("turma de hoje" só aí); depois, `eb_quebra_2`. A oferta `final` vira METADE, ou METADE + Shot de presente para quem já viu o popup de 50%.

## Templates da Meta

Na conta do número novo (93621-0426, conta de mensagens `1814913213566340`) os 33 foram recriados idênticos em 16/12. Na conta antiga, os 27 primeiros foram criados em 15/12, os 4 da Fase 2 (`eb_pix_lembrete`, `eb_cartao_recusado2`, `eb_clique`, `eb_cliqueb`) e os 2 com foto no cabeçalho (`eb_link_novo_foto`, `eb_link_novo_fotob`) em 16/12 (idioma `pt_BR`), todos **em revisão** (conferir com `whatsapp_biz_list_templates`). Variáveis `{{1}}`, `{{2}}`… na ordem; botão de link `https://escoladobumbum.com.br/r/{{N}}`. Nome na Meta = chave.
""")
A = [t for t in textos.values() if not t['variante_de'] and t['chave'] not in so_email]
for t in A:
    w(f"\n### `{t['chave']}` · {t['categoria']}" + (" · vídeo no topo" if t['header'] == 'video' else '')
      + (" · essencial" if t['essencial'] else '')
      + (f" · **v2, substitui `{t['substitui']}`**" if t['substitui'] else '')
      + ("" if t['liberado'] else (" · **aguardando aprovação na Meta** (desligado)" if t['substitui'] else " · **aguardando aprovação como UTILITY** (desligado)")))
    if t['substitui']:
        w(f"\nVersão nova (19/12, copy de dor/vergonha) de `{t['substitui']}`: entra no lugar dele quando `liberado` (o e-mail continua o dele).")
    elif t['email_de']:
        w(f"\nVersão de utilidade de `{t['email_de']}` (o e-mail é o dele).")
    w(f"\n**Variáveis:** " + ', '.join(f"{{{{{i+1}}}}} = `{v}`" for i, v in enumerate(t['vars'])))
    w("\n" + ("**Versão A**\n\n" if any(x['variante_de'] == t['chave'] for x in textos.values()) else "") + "```\n" + t['corpo'] + "\n```")
    for b in [x for x in textos.values() if x['variante_de'] == t['chave']]:
        w(f"\n**Versão B** (`{b['chave']}`)\n\n```\n" + b['corpo'] + "\n```")
    bt = ' '.join(f"[{b['texto']}]" + (f" (resposta: `{b['payload']}`)" if b.get('payload') else ' (link)') for b in t['botoes'])
    w(f"\n**Botões:** {bt}")
    if t['email_corpo']:
        w(f"\n**E-mail** (assunto: {t['email_assunto']}) · botão **{t['email_cta']}**" + (f" · link de ajuda: \"{t['email_ajuda']}\"" if t['email_ajuda'] else '') + (f" · sem link no WhatsApp, o e-mail leva a oferta `{t['email_oferta']}`" if t['email_oferta'] else ''))
        for x in [t] + [b for b in textos.values() if b['variante_de'] == t['chave']]:
            w(f"\n- {'Versão B' if x['variante_de'] else ('Versão A' if any(b['variante_de'] == t['chave'] for b in textos.values()) else 'Título')}: **{x['email_titulo']}**")
        w("\n```\n" + t['email_corpo'] + "\n```")
    else:
        w("\n**E-mail:** não sai por e-mail (o e-mail de acesso da compra já existe).")
w("\n## E-mails sem WhatsApp\n\nPassos com `wa_passos.whatsapp = false`: saem **só por e-mail** (sem template na Meta, sem custo de WhatsApp, fora do teto e do espaçamento). O `regua_tick` devolve `so_email: true` e `mensagens: []`; o n8n manda só o e-mail. Pula: sem e-mail, e-mail descadastrado, reembolso pedido/feito e passo vencido há mais de 1 dia (compra antiga na 1ª ativação).")
for t in [textos[k] for k in sorted(so_email) if k in textos]:
    w(f"\n### `{t['chave']}`\n\n**Assunto:** {t['email_assunto']} · **Título:** {t['email_titulo']} · botão **{t['email_cta']}** (oferta `{t['email_oferta']}`)" + (f" · link de ajuda: \"{t['email_ajuda']}\"" if t['email_ajuda'] else ''))
    w("\n```\n" + (t['email_corpo'] or '') + "\n```")
w("\n## Respostas automáticas (dentro da janela de 24 h)\n\n| Gatilho | Áudio (`eb.config`) | Texto | Oferta | Objeção rastreada | Pausa |\n|---|---|---|---|---|---|")
for r in respostas:
    w(f"| `{r['gatilho']}` | {('`' + r['audio_cfg'] + '`') if r['audio_cfg'] else '—'} | {cell(r['texto']).replace(chr(10), '<br>')} | {r['oferta'] or '—'} | {r['objecao'] or '—'} | {'30 s' if r['espera'] else '—'} |")
w("\nA lista de dúvidas (Preço · Funciona pra mim? · É confiável? · Sem tempo) leva `gatilho:envio_id` em cada linha. Compradora: só \"sair\" e \"Me explica\" são automáticos; o resto vai ao Chatwoot. **Texto livre de qualquer pessoa** (lead, desconhecido, compradora) não recebe resposta do robô: vai ao Chatwoot (atendimento humano padrão); a linha `texto` acima fica sem uso.\n")
w("## Cena da dor (quem respondeu o quiz)\n\nUsada em `{{cena}}`, `{{consequencia}}`, `{{desejo}}`. \"Tábua/reta\" só para quem marcou `piada`.\n\n| Dor | Cena | Consequência | Desejo |\n|---|---|---|---|")
for d in dores: w(f"| `{d['dor']}` | {cell(d['cena'])} | {cell(d['consequencia'])} | {cell(d['desejo'])} |")
w("\n## Roteiros de áudio\n\nFrases curtas, fala natural. A Bia **nunca** diz que fez o ritual (`docs/vsl/briefing.md`). Voz = Bia do gerador de vídeo (mesma da VSL). Só o dono avalia voz e naturalidade (quem escreve não ouve).\n")
for i, (k, (dur, txt)) in enumerate(audios.items(), 1):
    w(f"{i}. **`wa_audio_{k}`** ({dur}): \"{txt}\"")
w("""
## E-mail

Cada passo sai também por e-mail (AWS SES, remetente "Bia · Efeito Biquíni"), mas **com copy própria**: o e-mail não é o texto do WhatsApp. Sem "toca em", sem "Me ajuda" como botão, sem "Está aí?".
- **Formato:** HTML (`eb.email_html`): título, parágrafos, botão colorido (o link da oferta), código do Pix em caixa de copiar e colar, foto/quadro do vídeo quando o template tem mídia, assinatura e rodapé de saída. Tudo com escape.
- **Ajuda:** onde há, é um link `wa.me/<número da Bia>?text=Me ajuda` (abre o WhatsApp com a frase pronta; o robô responde conforme a régua do último envio).
- **Link próprio:** o botão do e-mail tem link `/r/<id>` de canal `email` (`src=em_<régua>_<passo>[.A|.B]`, `utm_source=email` quando não há UTM de anúncio). Clique e venda do e-mail aparecem separados do WhatsApp no `/dash` (`wa_envios.email_clicou_em`); clique no e-mail **não** dispara a régua `clique` por WhatsApp.
- **"Quebra" (abre conversa no WhatsApp, sem link):** o e-mail leva o botão da oferta (`email_oferta`).
- **Versão B:** mesmo corpo do A, título próprio (gancho do teste A/B).
- **Cascata (17/12):** nos passos de marketing não urgentes o e-mail **não sai junto** com o WhatsApp: fica `email_status = 'agendado'` e sai `wa_passos.email_atraso` depois (3 h; fora da janela 08–22h vai para as 8h), como 2º toque. Não sai (`email_status = 'pulado'`, `email_motivo`) se nesse meio-tempo ela clicou no link do WhatsApp, respondeu, comprou, pediu/teve reembolso, descadastrou o e-mail ou o link venceu. WhatsApp com falha (envio ou status `failed`) → o e-mail agendado sai na rodada seguinte. Quem não tem WhatsApp utilizável (sem telefone, inválido, `sem_whatsapp`) recebe o passo **só por e-mail, na hora**. O link do e-mail é criado no disparo. No n8n o item da cascata vem com `so_email: true` e `cascata: true`. Urgentes (1ª reação, Pix, cartão, acesso, downsell, utilidade e o D5) seguem com o e-mail junto.
- **Acesso liberado** (`compra/b1_acesso`): sem e-mail espelho (`wa_passos.email = false`); a pessoa já recebe o e-mail de acesso da compra.
- **Rodapé:**

```
Não quer mais receber e-mails? Sair da lista → https://escoladobumbum.com.br/r/sair-<envio>-<assinatura>
```
O link abre `/saiu/`; o descadastro só acontece no clique do botão (robô de e-mail não descadastra ninguém). Descadastrar o e-mail **não** desliga o WhatsApp, e vice-versa.
- **Prévia:** `docs/emails-recuperacao.png` (galeria de todos os e-mails, versões A e B).
- **Funil visual:** `docs/funil-recuperacao-1-nao-compradoras.png`, `-2-compradoras.png` e `-3-escada-botoes-regras.png`, gerados por `scripts/gerar-funil-recuperacao.py` (banco + `docs/wa-status-meta.json`; atualizar o status da Meta antes de gerar).

## Operação

**Workflows no n8n** (`docs/n8n-contratos.md`): `Escola · Régua WhatsApp (recuperação)`, `Escola · WhatsApp entrada (webhook da Meta)`, `Escola · Redirecionador /r/id`, `Escola · Progresso (ritual no servidor)`, `Escola · Qualidade do número (diário)`, `Escola · Espelho no Chatwoot (sub-workflow)`. Banco: `Escola · Migração do banco` aplica 001, 002 e 003.

**Checklist de go-live** (nada disso foi feito em 15/12):
1. Merge na `main` (deploy do Easypanel: `/r/`, áudios, vídeo) e migração 003 aplicada no banco real.
2. Nome exibido "Efeito Biquíni" aprovado na Meta; templates **APPROVED** (conferir `whatsapp_biz_list_templates`; tratar REJECTED/reclassificado).
3. Cakto: recuperação nativa **desligada** nos 6 produtos (senão a pessoa recebe duas mensagens).
4. Preencher `eb.config.wa_app_secret` (App Secret do app da Meta). Vazio = o workflow de entrada ignora o webhook e alerta.
5. Rotacionar o token do WhatsApp e apagar as execuções vazadas do n8n (291968, 292011, 292012).
6. `wa_modo = 'teste'`: enviar só para o 31 99481-1420 e rodar a matriz de testes (matriz de testes: `docs/teste-recuperacao.md`).
7. Apontar o webhook do número (override no próprio número, `POST /{phone_id}`) para `https://n8n.automato.pro/webhook/eb-whatsapp` (token em `eb.config.wa_verify_token`) e confirmar que mensagem enviada à mão pelo Chatwoot ainda chega e que o status volta.
8. Só então `wa_modo = 'producao'`. Monitorar a nota do número todo dia (`/dash`); se cair para amarelo, pausar primeiro a régua `lead` (`eb.wa_passos.ativo = false`), depois `abandono`.
""")
print('\n'.join(o))
