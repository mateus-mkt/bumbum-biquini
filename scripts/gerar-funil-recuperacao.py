#!/usr/bin/env python3
"""Gera o funil visual da recuperação em TRÊS imagens (letra grande, fácil de ler no celular):
  docs/funil-recuperacao-1-nao-compradoras.png      (Pix, cartão, abandono, lead, clique)
  docs/funil-recuperacao-2-compradoras.png          (compra em duas colunas, downsell, reembolso)
  docs/funil-recuperacao-3-escada-botoes-regras.png (utilidade em escada, trocas/reservas, botões, regras)

Copy, passos e ofertas vêm das sementes do banco (eb.wa_passos, eb.wa_textos, eb.wa_respostas, eb.config).
Status/categoria na Meta vêm de docs/wa-status-meta.json (atualizar com whatsapp_biz_list_templates antes de gerar).
Uso: PGHOST=... PGPORT=... PGUSER=... PGDATABASE=eb python3 scripts/gerar-funil-recuperacao.py
Precisa de node + playwright (require('playwright')) para o PNG."""
import json, subprocess, os, html, re, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def q(sql):
    out = subprocess.check_output(['psql', '-At', '-c', f"select coalesce(jsonb_agg(t), '[]') from ({sql}) t"], text=True)
    return json.loads(out)

passos = q("select regua, passo, ordem, extract(epoch from apos)::int seg, dia, to_char(hora,'HH24:MI') hora, template, se_janela, so_sem_toque, oferta, vence, ativo, whatsapp, email, ignora_janela, email_atraso::text email_atraso from eb.wa_passos order by regua, ordem, dia nulls first")
textos = {t['chave']: t for t in q("select chave, categoria, header, corpo, vars, botoes, variante_de, email_de, liberado, essencial from eb.wa_textos")}
respostas = {r['gatilho']: r for r in q("select gatilho, audio_cfg, texto, oferta, objecao, espera from eb.wa_respostas")}
cfg = {c['chave']: c['valor'] for c in q("select chave, valor from eb.config where chave in ('wa_modo','wa_presente_final','fase3_ligada_em')")}
meta = json.load(open(os.path.join(ROOT, 'docs', 'wa-status-meta.json')))
MT = meta['templates']

# ---------------- texto fixo (o que o banco não guarda) ----------------
REGUAS = {
  'pix':      ('Pix gerado e não pago', 'Gerou Pix no checkout do Efeito Biquíni (R$ 37) e não pagou, até 4 dias atrás.', 'Pix gerado e não pago', 'Sai da régua: pagou · "Não quero receber" · sem WhatsApp'),
  'cartao':   ('Cartão recusado', 'O cartão foi recusado no checkout e ela não pagou depois.', 'Cartão recusado', 'Sai da régua: pagou · "Não quero receber"'),
  'abandono': ('Checkout abandonado', 'Abriu o checkout da Cakto (ou o formulário) e saiu sem gerar pagamento.', 'Abandonou o checkout', 'Sai da régua: comprou · "Não quero receber"'),
  'lead':     ('Lead do quiz sem checkout', 'Deixou o WhatsApp no quiz e não chegou ao checkout.', 'Deixou o WhatsApp no quiz', 'Sai da régua: comprou · "Não quero receber"'),
  'clique':   ('Clicou no link e não comprou', 'Passo extra: clicou no link de checkout de uma mensagem e não comprou.', 'Clicou no link de checkout', 'Pula: comprou, gerou Pix/cartão depois ou já recebeu há < 48 h'),
  'compra':   ('Comprou o front', 'Pagou o Efeito Biquíni e não pediu reembolso (últimos 23 dias).', 'Compra aprovada', 'Para tudo se reembolsar · cada oferta pula se ela já tem o produto'),
  'downsell': ('Recusou o Sob Medida no chat', 'Comprou, viu o upsell e recusou também o downsell de R$ 33,50 no mesmo dia.', 'Recusou o downsell no chat', 'Só no mesmo dia da recusa (o preço vence à meia-noite)'),
  'reembolso':('Pediu reembolso', 'Pediu reembolso do front (últimos 2 dias).', 'Pediu reembolso', 'Fim da régua'),
}
COND = {
  ('pix','p1_pix'): 'Só se o Pix ainda está aguardando e tem código. Sai a qualquer hora.',
  ('pix','p1b_lembrete'): 'Só se o Pix ainda vale (senão pula). Horário 08–22h.',
  ('pix','p2_quebra'): 'Só se ela NÃO tocou em nenhum botão. Pula se a conversa de 24 h está aberta.',
  ('pix','p3_link_novo'): 'Gera link novo do checkout (dados preenchidos). Foto de aluna no topo.',
  ('pix','p4_final'): 'Só se NÃO tocou em nenhum botão. Link vence em 24 h.',
  ('cartao','p1_recusado'): 'Sai a qualquer hora. "Me ajuda" → áudio do cartão + Pix.',
  ('cartao','p2_quebra'): 'Só se NÃO tocou em botão. Pula se a conversa está aberta.',
  ('cartao','p3_final'): 'Oferta final. Link vence em 24 h.',
  ('abandono','p1_quebra'): '1º contato: "turma de hoje" só aqui. Pula se a conversa está aberta. Sai a qualquer hora.',
  ('abandono','p2_prova'): 'Só se NÃO tocou em botão. Vídeo da Bia no topo.',
  ('abandono','p3_final'): 'Oferta final. Link vence em 24 h.',
  ('lead','p1_quebra'): '1º contato (mesmo texto do abandono). Sai a qualquer hora.',
  ('lead','p2_final'): 'Oferta final. Link vence em 24 h.',
  ('clique','c1_clique'): '1 vez a cada 48 h. Não rouba a régua do Pix/abandono.',
  ('compra','b1_acesso'): 'Sai a qualquer hora. Sem e-mail (o e-mail de acesso da compra já existe).',
  ('compra','b2_plano'): 'Só se ainda não montou o plano.',
  ('compra','b1b_bumps'): 'Pula se já tem 🍑 na Cadeira e 🍑 Lisinho. Ligado em 18/12.',
  ('compra','b4_d4'): 'Pula se já tem o Sob Medida.',
  ('compra','b4b_erros'): 'Conteúdo (sem venda). WhatsApp ligado em 18/12 (antes era só e-mail).',
  ('compra','b5_barriga'): 'Pula se já tem a Barriga.',
  ('compra','b6_kit'): 'Kit com 5 programas desde 18/12 (era o de 3). Pula se já tem tudo.',
  ('compra','b7_d21'): 'Foto de comparação do dia 1 × dia 21. Fora do teto.',
  ('downsell','b3_downsell'): 'Sai a qualquer hora (o preço vence à meia-noite).',
  ('reembolso','r1_ajuda'): 'Sai a qualquer hora. Link leva ao app.',
}
OFERTA = {
  'cheio': 'checkout R$ 37 (quem já viu o popup de 50% → METADE R$ 18,50)',
  'final': None,  # montado abaixo com o presente da config
  'app': 'app (sem venda)',
  'upsell_chat': 'página do upsell (chat do Sob Medida)',
  'dupla': 'Dupla (🍑 na Cadeira + 🍑 Lisinho) R$ 37',
  'sob_medida': '🍑 Sob Medida R$ 67',
  'barriga': 'Barriga de Biquíni R$ 47',
  'kit': 'Kit 5 programas R$ 97',
  'downsell': '🍑 Sob Medida R$ 33,50 até meia-noite',
}
PRESENTE = {'lisinho': ('🍑 Lisinho', 'eb_metade_lisinho'), 'cha': ('Shot Ativa 🍑', 'eb_metade_shot')}
pres_nome, pres_tpl = PRESENTE.get(cfg.get('wa_presente_final', 'cha'), PRESENTE['cha'])
OFERTA['final'] = f'METADE R$ 18,50 · quem já viu o 50% → METADE + {pres_nome} de presente (troca para {pres_tpl})'
# versão de utilidade de cada passo (eb.wa_ligar_utilidade)
UTIL = {('abandono','p1_quebra'):'eb_u_quebra_1', ('lead','p1_quebra'):'eb_u_quebra_1', ('pix','p2_quebra'):'eb_u_quebra_2', ('cartao','p2_quebra'):'eb_u_quebra_2',
        ('abandono','p2_prova'):'eb_u_prova', ('pix','p3_link_novo'):'eb_u_link_novo', ('pix','p4_final'):'eb_u_metade', ('cartao','p3_final'):'eb_u_metade',
        ('abandono','p3_final'):'eb_u_metade', ('lead','p2_final'):'eb_u_metade', ('clique','c1_clique'):'eb_u_clique', ('compra','b2_plano'):'eb_u_plano',
        ('downsell','b3_downsell'):'eb_u_downsell', ('compra','b1b_bumps'):'eb_u_bumps', ('compra','b4_d4'):'eb_u_d4', ('compra','b4b_erros'):'eb_u_d5',
        ('compra','b5_barriga'):'eb_u_barriga', ('compra','b6_kit'):'eb_u_kit', ('compra','b7_d21'):'eb_u_d21'}
# passos que a semente cria desligados mas que o doc registra como ligados à mão no banco real em 16/12
LIGADO_A_MAO = {('pix','p1b_lembrete'), ('clique','c1_clique')}
VARS = {'nome':'Nome', 'pedido':'nº do pedido', 'produto':'Efeito Biquíni', 'pix':'código Pix copia e cola', 'contexto':'contexto',
        'cena':'cena da dor do quiz', 'consequencia':'consequência da dor do quiz', 'prazo':'dia e hora do prazo'}
BOT = {'falar':'Pode falar', 'preco':'Preço', 'funciona':'Funciona pra mim?', 'confiavel':'É confiável?', 'tempo':'Não tenho tempo',
       'clique':'Me ajuda (clique)', 'cartao':'Me ajuda (cartão)', 'pix2':'Me ajuda (lembrete do Pix)', 'pix2_novo':'Me ajuda (Pix vencido)',
       'entrar':'Quero entrar agora', 'pago':'Já paguei', 'explica_sob':'Me explica (downsell)', 'sair':'Não quero receber', 'texto':'Escreveu texto livre'}
AUDIO = {'falar':'8 s', 'preco':'16 s', 'funciona':'16 s', 'confiavel':'14 s', 'tempo':'8 s', 'clique':'16 s', 'cartao':'8 s', 'pix2':'8 s', 'explica_sob':'~20 s'}

e = html.escape

def quando(p):
    if p['seg'] is not None:
        m = p['seg'] // 60
        return ('na hora', 'na hora') if m == 0 else (f'+{m} min' if m < 120 else f'+{m // 60} h', f'{m} min depois do gatilho' if m < 120 else f'{m // 60} h depois do gatilho')
    return (f"D{p['dia']} às {p['hora']}", f"{p['dia']} dia{'s' if p['dia'] > 1 else ''} depois, às {p['hora']} (D{p['dia']})")

def corpo(t):
    s = e(t['corpo'])
    def rep(m):
        i = int(m.group(1)) - 1
        v = t['vars'][i] if i < len(t['vars']) else '?'
        return f'<span class="var">[{e(VARS.get(v, v))}]</span>'
    s = re.sub(r'\{\{(\d+)\}\}', rep, s)
    linhas = s.split('\n')
    return '<br>'.join(linhas)

def selo_meta(chave):
    m = MT.get(chave)
    if not m: return '<span class="b cinza">fora da Meta</span>'
    cat = 'UTILIDADE' if m['categoria'] == 'UTILITY' else 'MARKETING'
    st = {'APPROVED': ('ok', '✅ aprovado'), 'PENDING': ('pend', '⏳ em análise'), 'REJECTED': ('rej', '❌ recusado')}.get(m['status'], ('pend', m['status']))
    return f'<span class="b {"util" if cat == "UTILIDADE" else "mkt"}">{cat}</span><span class="b {st[0]}">{st[1]}</span>'

def botoes(t):
    out = []
    for b in t['botoes']:
        if b['tipo'] == 'url': out.append(f'<span class="bt link">🔗 {e(b["texto"])}</span>')
        else: out.append(f'<span class="bt">↩ {e(b["texto"])}</span>')
    return ''.join(out)

def card(p):
    t = textos[p['template']]
    curto, longo = quando(p)
    cls = 'card'
    tags = []
    off = not p['ativo']
    if off and (p['regua'], p['passo']) in LIGADO_A_MAO:
        tags.append('<span class="b warn">semente desligada · no banco real foi ligado à mão em 16/12 (conferir)</span>')
    elif off:
        cls += ' off'; tags.append('<span class="b cinza">DESLIGADO</span>')
    if t['essencial']: tags.append('<span class="b ess">essencial: sai mesmo com "Não quero receber"</span>')
    head = ''
    if t['header'] == 'video': head = '<div class="midia">🎬 vídeo da Bia no topo</div>'
    if t['header'] == 'image': head = '<div class="midia">📷 foto de aluna no topo</div>'
    meta_cls = 'util' if MT.get(t['chave'], {}).get('categoria') == 'UTILITY' else 'mkt'
    h = [f'<div class="{cls} {meta_cls}"><div class="tpl">{e(t["chave"])} <span class="passo">{e(p["passo"])}</span></div>',
         f'<div class="quando">{e(longo)}</div><div>{selo_meta(t["chave"])}{"".join(tags)}</div>']
    c = COND.get((p['regua'], p['passo']))
    if c: h.append(f'<div class="cond">{e(c)}</div>')
    if p['whatsapp']:
        h.append(f'<div class="bolha">{head}{corpo(t)}</div><div class="bts">{botoes(t)}</div>')
    else:
        h.append('<div class="bolha email">✉️ só e-mail (sem WhatsApp)</div>')
    vb = [x for x in textos.values() if x['variante_de'] == t['chave']]
    if vb:
        h.append(f'<div class="vb"><b>Versão B</b> (sorteio 50/50, só a 1ª linha muda): <i>{e(vb[0]["corpo"].split(chr(10))[0]).replace("{{1}}", "[Nome]")}</i></div>')
    of = OFERTA.get(p['oferta']) if p['oferta'] else None
    if of: h.append(f'<div class="link">🔗 Link: {e(of)}' + (f' · vence em {e(p["vence"])}' if p['vence'] and p['vence'] != 'meianoite' else '') + '</div>')
    em = 'sem e-mail' if not p['email'] else ('e-mail 3 h depois, se ela não reagir (cascata)' if p['email_atraso'] else 'e-mail junto')
    h.append(f'<div class="em">✉️ {em}</div>')
    u = UTIL.get((p['regua'], p['passo']))
    if u and u in textos:
        m = MT.get(u, {})
        st = 'virou MARKETING na Meta (degrau 1 não passou)' if m.get('categoria') == 'MARKETING' else ('aprovado como UTILIDADE' if m.get('status') == 'APPROVED' else 'em análise')
        h.append(f'<div class="esc">🪜 versão utilidade <b>{e(u)}</b>: {st} · {"ligada" if textos[u]["liberado"] else "desligada, segue a de cima"}</div>')
    h.append('</div>')
    return curto, ''.join(h)

def coluna(r, so=None, inicio=True, final=True, caixa=True):
    """so = lista de passos (régua longa dividida em duas colunas); inicio/final = mostra cabeçalho/fim."""
    nome, quem, gat, fim = REGUAS[r]
    ps = [p for p in passos if p['regua'] == r and (so is None or p['passo'] in so)]
    h = ['<div class="col">' if caixa else '<div>']
    if inicio: h.append(f'<h2>{e(nome)}</h2><div class="quem"><b>Quem recebe:</b> {e(quem)}</div><div class="gat">GATILHO: {e(gat)}</div>')
    else: h.append(f'<h2>{e(nome)} (continuação)</h2>')
    for p in ps:
        curto, c = card(p)
        h.append(f'<div class="seta">↓ {e(curto)}</div>{c}')
    if final: h.append(f'<div class="seta">↓</div><div class="fim">{e(fim)}</div>')
    else: h.append('<div class="seta">↓ continua na próxima coluna →</div>')
    h.append('</div>')
    return ''.join(h)

def resp_card(g):
    r = respostas.get(g)
    if not r: return ''
    a = f'<div class="aud">🎙 áudio da Bia ({AUDIO.get(g, "?")})' + (' · espera 30 s antes' if r['espera'] else '') + '</div>' if r['audio_cfg'] else ''
    tx = e(r['texto'] or '').replace('\n', '<br>')
    tx = re.sub(r'\{\{?(\w+)\}?\}', lambda m: f'<span class="var">[{e(m.group(1))}]</span>', tx)
    ob = f' · objeção rastreada: <b>{e(r["objecao"])}</b>' if r['objecao'] else ''
    return f'<div class="resp"><div class="tpl">TOCOU: {e(BOT.get(g, g))}{ob}</div>{a}<div class="bolha">{tx or "<i>sem texto</i>"}</div></div>'

aprov = sum(1 for k, v in MT.items() if v['status'] == 'APPROVED')
u_pend = sum(1 for k, v in MT.items() if k.startswith('eb_u_') and v['status'] != 'APPROVED')
u_mkt = sum(1 for k, v in MT.items() if k.startswith('eb_u_') and v['categoria'] == 'MARKETING')
outros_pend = [k for k, v in MT.items() if not k.startswith('eb_u_') and v['status'] != 'APPROVED']
RESUMO = (f'Meta em {meta["lido_em"][8:10]}/{meta["lido_em"][5:7]}: <b>{aprov} aprovados</b> · {u_pend} de utilidade em análise ({u_mkt} já reclassificados como marketing) · '
          f'{", ".join(outros_pend)} em análise · modo da régua no banco local: <b>{e(cfg.get("wa_modo", "?"))}</b> (o banco real pode estar diferente)')

CSS = """
*{box-sizing:border-box} body{margin:0;padding:36px;background:#eef1f6;font:17px/1.45 -apple-system,'Segoe UI',Roboto,'Noto Sans',sans-serif;color:#1d2433}
h1{font-size:40px;margin:0 0 6px} .sub{font-size:19px;color:#475066;margin-bottom:10px} .leg{font-size:17px;margin-bottom:26px}
.leg .b{font-size:15px}
.cols{display:grid;gap:22px;align-items:start} .col{background:#fff;border:1px solid #d6dbe6;border-radius:16px;padding:18px}
h2{font-size:26px;margin:0 0 8px} .quem{background:#f4f6fa;border-radius:8px;padding:10px 12px;font-size:16px;margin-bottom:12px}
.gat{background:#1d2433;color:#fff;border-radius:10px;padding:10px;text-align:center;font-weight:700;font-size:17px}
.seta{text-align:center;font-weight:700;color:#475066;margin:8px 0;font-size:18px}
.card{border:3px solid #f08a3c;background:#fffaf5;border-radius:12px;padding:14px} .card.util{border-color:#3b7be8;background:#f5f9ff}
.card.off{opacity:.45;border-style:dashed}
.tpl{font-weight:800;font-size:20px} .passo{font-weight:500;color:#6a7286;font-size:15px} .quando{font-weight:700;margin:2px 0 6px}
.b{display:inline-block;border-radius:999px;padding:2px 10px;font-size:13px;font-weight:700;margin:0 6px 6px 0;color:#fff}
.b.mkt{background:#f08a3c} .b.util{background:#3b7be8} .b.ok{background:#1f9d55} .b.pend{background:#c99700} .b.rej{background:#d23b3b}
.b.cinza{background:#8a90a0} .b.ess{background:#6b3fd1} .b.warn{background:#fff3c4;color:#6b5200;border:1px solid #e0c35a}
.cond{border-left:4px solid #c4cad6;padding-left:10px;color:#475066;font-size:15.5px;margin:6px 0 10px}
.bolha{background:#dcf8c6;border-radius:10px;padding:12px 14px;font-size:17px;margin:6px 0} .bolha.email{background:#eef1f6}
.midia{font-weight:700;color:#475066;margin-bottom:6px}
.var{background:#fff09a;font-weight:700;padding:0 3px;border-radius:3px}
.bts{margin:6px 0} .bt{display:inline-block;border:1px solid #9aa3b5;border-radius:8px;padding:3px 10px;margin:0 6px 6px 0;font-size:15px;background:#fff}
.bt.link{border-color:#3b7be8;color:#1a4fb0}
.vb,.link,.em,.esc{font-size:15px;color:#3a4256;margin-top:4px} .esc{background:#f1ecff;border-radius:8px;padding:6px 10px;margin-top:8px}
.fim{background:#ffe3e3;border:2px solid #e06666;color:#8a1f1f;font-weight:700;text-align:center;border-radius:10px;padding:10px}
.sec{margin-top:40px} .sec h1{font-size:32px}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:18px}
.resp{background:#fff;border:3px solid #7b4fd6;border-radius:12px;padding:14px} .aud{background:#efe9ff;border-radius:8px;padding:6px 10px;margin:6px 0;font-size:15.5px}
.regra{background:#fff;border:3px solid #2a8f84;border-radius:12px;padding:14px;font-size:16.5px} .regra b.t{display:block;font-size:19px;color:#1d6b62;margin-bottom:4px}
table.esc{border-collapse:collapse;width:100%;background:#fff;font-size:16.5px} table.esc td,table.esc th{border:1px solid #d6dbe6;padding:8px 10px;text-align:left}
table.esc th{background:#f4f6fa}
"""

def pagina(titulo, corpo_html, ncols, largura):
    return (f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}.cols{{grid-template-columns:repeat({ncols},1fr)}}</style></head>'
            f'<body style="width:{largura}px"><h1>{e(titulo)}</h1>'
            f'<div class="sub">Número +55 31 93621-0426 · quem fala é a Bia, do Efeito Biquíni · cada coluna é uma régua · {RESUMO}</div>'
            '<div class="leg">Borda <span class="b mkt">MARKETING</span> ou <span class="b util">UTILIDADE</span> = categoria na Meta (é o que define o custo) · '
            '<span class="var">[amarelo]</span> = muda por pessoa · <span class="b ess">essencial</span> = sai mesmo depois de "Não quero receber" · '
            '🪜 = versão de utilidade (mais barata) que estamos tentando aprovar</div>'
            f'{corpo_html}</body></html>')

# -------- imagem 1: não compradoras --------
img1 = '<div class="cols">' + ''.join(coluna(r) for r in ['pix', 'cartao', 'abandono', 'lead', 'clique']) + '</div>'
# -------- imagem 2: compradoras + escada + botões + regras --------
# lado direito da imagem 2: downsell + reembolso, escada, trocas (ao lado da coluna longa de quem comprou)
dir_ = ''
us = sorted(k for k in textos if k.startswith('eb_u_'))
dir_ += ('<div class="sec" style="margin-top:0"><h1>🪜 Utilidade em escada (mais barata): situação</h1>'
         '<div class="sub">Degrau 1 (17/12): tirou o gancho em caixa alta, "último" e a foto; manteve preço e oferta; "bumbum" virou 🍑. '
         '<b>Resultado: a Meta reclassificou todos como MARKETING.</b> Enquanto isso a régua usa os de marketing já aprovados (coluna "reserva em uso"). '
         'Próximo: degrau 2 (sem preço/desconto/prazo; a oferta vai depois do toque) ou degrau 3 (só status + ação). <b>Escolha do dono pendente.</b></div>'
         '<table class="esc"><tr><th>Versão utilidade</th><th>Meta hoje</th><th>Na régua</th><th>Reserva em uso</th></tr>')
for k in us:
    m = MT.get(k, {})
    dir_ += f'<tr><td><b>{e(k)}</b></td><td>{e(m.get("categoria","?"))} · {e(m.get("status","?"))}</td><td>{"ligada" if textos[k]["liberado"] else "desligada"}</td><td>{e(textos[k]["email_de"] or "")}</td></tr>'
dir_ += '</table></div>'
trocas = [('eb_metade_lisinho', f'No D2 final (Pix, cartão, abandono, lead), no lugar do eb_metade, para quem já viu o popup de 50%. Presente atual: {pres_nome} (config wa_presente_final).'),
          ('eb_kit6', 'Kit com 6 programas (inclui o Protocolo Véspera). Reserva para compras depois de 09/02/2027; ainda não está em nenhum passo.'),
          ('eb_metade_shot', 'Reserva: mesmo lugar do eb_metade_lisinho, com o Shot de presente (era o presente até 18/12).'),
          ('eb_link_novo', 'Reserva do D1 do Pix sem a foto de aluna (hoje o passo usa eb_link_novo_foto).'),
          ('eb_cartao_recusado', 'Reserva do cartão recusado (hoje o passo usa eb_cartao_recusado2, com "Me ajuda").'),
          ('eb_kit', 'Kit antigo, 3 programas (saiu do D10 em 18/12).')]
dir_ += '<div class="sec" style="margin-top:28px"><h1>Entram por TROCA ou ficam de reserva</h1><div class="grid" style="grid-template-columns:repeat(3,1fr)">'
for k, d in trocas:
    t = textos[k]
    dir_ += f'<div class="card {"util" if MT.get(k,{}).get("categoria")=="UTILITY" else "mkt"}"><div class="tpl">{e(k)}</div><div>{selo_meta(k)}</div><div class="cond">{e(d)}</div><div class="bolha">{corpo(t)}</div><div class="bts">{botoes(t)}</div></div>'
dir_ += '</div></div>'
img2 = ('<div class="cols">' + coluna('compra', so=['b1_acesso', 'b2_plano', 'b1b_bumps', 'b4_d4'], final=False)
        + coluna('compra', so=['b4b_erros', 'b5_barriga', 'b6_kit', 'b7_d21'], inicio=False)
        + '<div>' + coluna('downsell') + '<div style="height:22px"></div>' + coluna('reembolso') + '</div></div>')
img3 = dir_
# botões
ordem = ['falar', 'preco', 'funciona', 'confiavel', 'tempo', 'clique', 'cartao', 'pix2', 'pix2_novo', 'entrar', 'pago', 'explica_sob', 'sair']
img3 += ('<div class="sec"><h1>Quando a pessoa TOCA num botão: a conversa automática (janela de 24 h, grátis)</h1><div class="grid">'
         + ''.join(resp_card(g) for g in ordem) + '</div></div>')
regras = [
  ('Horário', 'Agendados só das 08h às 22h (SP). A 1ª reação (Pix, cartão, abandono, lead, acesso, reembolso) e o downsell saem a qualquer hora.'),
  ('Teto e espaçamento', 'Não comprou: até 3 templates de venda em 72 h. Comprou: até 4 em 21 dias, 20 h entre eles. Utilidade de venda (eb_u_*) também conta; essenciais e D21 não.'),
  ('"Não quero receber"', 'Bloqueia tudo, menos os essenciais: Pix pendente, lembrete do Pix, cartão recusado (2), acesso e reembolso.'),
  ('Sai da régua', 'Comprou (régua de quem não comprou) · "Não quero receber" · número sem WhatsApp · reembolso.'),
  ('Teste A/B dos ganchos', 'Templates de marketing têm versão B (só a 1ª linha muda). Sorteio 50/50 fixo por pessoa, sem grupo de controle. Decide a receita por pessoa (/dash).'),
  ('E-mail', 'Copy própria (não é o texto do WhatsApp). Nos passos de venda não urgentes sai 3 h depois, só se ela não clicou, respondeu ou comprou. Urgentes: junto.'),
  ('Atendimento humano', 'Qualquer texto livre vai para o Chatwoot (caixa 2). O robô só cuida dos disparos e das respostas aos botões.'),
  ('Rastreio', 'Todo link passa por /r/<id> (conta o clique) e abre o checkout preenchido. /dash mostra entregues, lidas, respostas, cliques, vendas e objeções por template.'),
]
img3 += '<div class="sec"><h1>Regras que valem para todas as réguas</h1><div class="grid">' + ''.join(f'<div class="regra"><b class="t">{e(a)}</b>{e(b)}</div>' for a, b in regras) + '</div></div>'

saidas = [('funil-recuperacao-1-nao-compradoras.png', pagina('Recuperação · 1/3 · Quem NÃO comprou', img1, 5, 2400), 2400),
          ('funil-recuperacao-2-compradoras.png', pagina('Recuperação · 2/3 · Quem comprou', img2, 3, 2000), 2000),
          ('funil-recuperacao-3-escada-botoes-regras.png', pagina('Recuperação · 3/3 · Utilidade em escada, reservas, botões e regras', img3, 3, 2000), 2000)]
tmp = tempfile.mkdtemp()
jobs = []
for nome, doc, w in saidas:
    f = os.path.join(tmp, nome.replace('.png', '.html'))
    open(f, 'w').write(doc)
    jobs.append({'html': f, 'png': os.path.join(ROOT, 'docs', nome), 'w': w})
js = """
const { chromium } = require('playwright');
(async () => {
  const jobs = JSON.parse(process.argv[2]);
  const b = await chromium.launch();
  for (const j of jobs) {
    const p = await b.newPage({ viewport: { width: j.w + 72, height: 1000 }, deviceScaleFactor: 1.5 });
    await p.goto('file://' + j.html);
    await p.screenshot({ path: j.png, fullPage: true });
    console.log('ok', j.png);
  }
  await b.close();
})();
"""
jf = os.path.join(tmp, 'shot.cjs'); open(jf, 'w').write(js)
subprocess.check_call(['node', jf, json.dumps(jobs)], cwd=tmp)
