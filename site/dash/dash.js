/* Painel interno /dash. Lê /dash/api/?q=… (nginx com senha → n8n /eb-dash → eb.dash() no Postgres).
   Nada de rastreamento aqui (não chama initTracking). ?demo=1 mostra dados fictícios (para ver o layout sem banco). */
import { SCREENS } from '/assets/js/quiz-data.js';

const API = '/dash/api/';
const DEMO = new URLSearchParams(location.search).has('demo');
let TESTES = (() => { try { return localStorage.getItem('dash_testes') === '1'; } catch { return false; } })();   // botão "Testes": inclui os testes do dono
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => Number(v || 0);
const brl = v => num(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const int = v => num(v).toLocaleString('pt-BR');
const pct = (a, b) => (num(b) > 0 ? (100 * num(a) / num(b)) : null);
const fpct = p => (p == null ? '—' : p.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%');
const dataBR = v => (v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
/* textos do quiz (pergunta e rótulo de cada opção) a partir das próprias telas */
const semTag = t => String(typeof t === 'function' ? '' : t || '').replace(/<[^>]+>/g, '').replace(/\{nome\},?\s*/g, '').trim();
const TELAS = Object.fromEntries(SCREENS.map((sc, i) => [sc.id, { ordem: i, q: semTag(sc.q) || sc.label || sc.id,
  op: Object.fromEntries((sc.options || []).map(o => (Array.isArray(o) ? [o[0], o[2] || o[0]] : [o.value ?? o.v, o.label ?? o.l ?? o.value]))) }]));
const tela = id => TELAS[id]?.q || id;
const rotulo = (id, v) => TELAS[id]?.op?.[v] || v;
const menos = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - n); return x.toISOString().slice(0, 10); };

/* Régua do Ouro VTurb (págs. 14, 23, 44, 50, 53, 55, 62): [mínimo, bom] em % */
const REGUA = {
  quiz_inicio: { min: 45, bom: 70, txt: 'etapa 1 do quiz: ≥ 45–50%, quem escala 70–80% (p. 55)' },
  quiz_fim: { min: 50, bom: 60, txt: '~60% chegam ao fim do quiz (p. 55)' },
  checkout_clique: { min: 10, bom: 15, txt: '≥ 10% de quem entra chega ao checkout (p. 55)' },
  compra: { min: 20, bom: 30, txt: 'checkout → venda: 20–40% (p. 62)' },
  pitch: { min: 20, bom: 30, txt: 'retenção até o pitch: 20–30% de quem deu play (p. 14)' },
  bump: { min: 30, bom: 40, txt: 'order bump: 30–40% (p. 50)' },
  upsell: { min: 20, bom: 30, txt: 'upsell 1: mínimo 20%, ideal 30–40% (p. 44)' },
  reembolso: { max: 5, txt: 'reembolso + chargeback no BR: 3–5% (p. 53)' },
};
function selo(p, r) {
  if (p == null || !r) return '';
  if (r.max != null) return p <= r.max ? '<span class="st ok">✓ ok</span>' : '<span class="st ruim">▲ alto</span>';
  return p >= r.bom ? '<span class="st ok">✓ bom</span>' : p >= r.min ? '<span class="st meio">● no limite</span>' : '<span class="st ruim">▼ abaixo</span>';
}

async function api(q, extra = {}) {
  if (DEMO) return demo(q);
  const u = new URL(API, location.origin);
  u.searchParams.set('q', q);
  u.searchParams.set('de', $('#de').value);
  u.searchParams.set('ate', $('#ate').value);
  if (TESTES) u.searchParams.set('testes', '1');
  Object.entries(extra).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u, { headers: { Accept: 'application/json' }, cache: 'no-store' });
  if (r.status === 401) { location.replace('/dash/entrar/'); throw new Error('sessão expirada'); }
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  return Array.isArray(j) ? (j[0]?.dash || j[0]) : (j.dash || j);
}

function tabela(linhas, cols) {
  if (!linhas || !linhas.length) return '<p class="muted small">Sem dados no período.</p>';
  return `<div class="d-scroll"><table class="d-t"><thead><tr>${cols.map(c => `<th class="${c.n ? 'n' : ''}">${esc(c.t)}</th>`).join('')}</tr></thead><tbody>${
    linhas.map(l => `<tr>${cols.map(c => `<td class="${c.n ? 'n' : c.w ? 'w' : ''}">${c.f ? c.f(l[c.k], l) : esc(l[c.k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/* barras horizontais de UMA série (sem legenda): título = valor, tooltip nativo por barra */
function barrasH(itens, { fmt = int } = {}) {
  const max = Math.max(1, ...itens.map(i => num(i.v)));
  return `<div class="d-bars">${itens.map(i => `<div class="d-bar" title="${esc(i.l)}: ${esc(fmt(i.v))}${i.extra ? ' · ' + esc(i.extra) : ''}">
    <span class="l">${esc(i.l)}</span><span class="trk"><span class="fill" style="width:${(100 * num(i.v) / max).toFixed(1)}%"></span></span><span class="v">${fmt(i.v)}${i.extra ? `<small>${esc(i.extra)}</small>` : ''}</span></div>`).join('')}</div>`;
}

/* colunas verticais por dia (1 série) */
function colunas(itens, fmt) {
  if (!itens.length) return '<p class="muted small">Sem vendas no período.</p>';
  const max = Math.max(1, ...itens.map(i => num(i.v)));
  return `<div class="d-cols">${itens.map(i => `<div class="d-col" title="${esc(i.l)}: ${esc(fmt(i.v))}${i.extra ? ' · ' + esc(i.extra) : ''}">
    <span class="bar" style="height:${Math.max(2, 100 * num(i.v) / max).toFixed(1)}%"></span><span class="x">${esc(i.l.slice(5))}</span></div>`).join('')}</div>`;
}

/* ---------- seções ---------- */
function rSaude(s) {
  const el = $('#saude');
  if (!s) { el.innerHTML = ''; return; }
  const horas = d => (d ? (Date.now() - new Date(d)) / 36e5 : Infinity);
  const itens = [];
  if (num(s.alertas_criticos) > 0) itens.push(['ruim', `⛔ ${s.alertas_criticos} alerta(s) crítico(s) nos últimos 7 dias. Veja "Alertas" no fim da página.`]);
  if (num(s.capi_erros_24h) > 0) itens.push(['ruim', `⛔ Meta CAPI recusou ${s.capi_erros_24h} evento(s) nas últimas 24 h.`]);
  if (horas(s.ultima_conciliacao_ok) > 2) itens.push(['meio', `⚠️ Conciliação com a Cakto sem rodar há mais de 2 h${s.ultima_conciliacao_erro ? ' (erro: ' + esc(s.ultima_conciliacao_erro) + ')' : ''}.`]);
  if (horas(s.ultimo_evento_site) > 6) itens.push(['meio', `⚠️ Nenhum evento do site há mais de 6 h (último: ${dataBR(s.ultimo_evento_site)}).`]);
  if (num(s.pct_robo_7d) > 30) itens.push(['meio', `⚠️ ${fpct(num(s.pct_robo_7d))} dos visitantes dos últimos 7 dias são robôs (ficam fora dos números).`]);
  el.innerHTML = itens.length
    ? itens.map(([c, t]) => `<div class="d-aviso ${c}">${t}</div>`).join('')
    : `<div class="d-aviso ok">✓ Rastreamento saudável · último evento ${dataBR(s.ultimo_evento_site)} · último webhook da Cakto ${dataBR(s.ultimo_webhook_cakto)} · CAPI 24 h: ${int(s.capi_ok_24h)} ok</div>`;
}

function rResumo(r) {
  rSaude(r.saude);
  const fr = num(r.compradoras);
  const taxaReemb = pct(r.devolvidos, num(r.pedidos_pagos) + num(r.devolvidos));
  const k = [
    ['Faturamento', brl(r.bruto), `líquido ${brl(r.liquido)}`],
    ['Compradoras do front', int(fr), `${int(r.pedidos_pagos)} pedidos pagos`],
    ['Ticket médio por compradora', fr ? brl(num(r.bruto) / fr) : '—', 'front + bump + upsell'],
    ['Receita por visitante', num(r.quiz_visitas) ? brl(num(r.bruto) / num(r.quiz_visitas)) : '—', `${int(r.quiz_visitas)} entraram no quiz`],
    ['Order bump', fpct(pct(r.bump, fr)), selo(pct(r.bump, fr), REGUA.bump)],
    ['Bumps, um a um', r.bump_lisinho == null ? '—' : `${fpct(pct(r.bump_lisinho, fr))} · ${fpct(pct(r.bump_cadeira, fr))} · ${fpct(pct(r.bump_cha, fr))}`, 'Lisinho · Cadeira · Shot (cada um ≥ 10%)'],
    ['Upsell', fpct(pct(r.upsell, fr)), selo(pct(r.upsell, fr), REGUA.upsell)],
    ['Downsell', fpct(pct(r.downsell, fr - num(r.upsell))), 'de quem recusou o upsell · régua 30–40%'],
    ['Pix pago', fpct(pct(r.pix_pagos, r.pix_gerados)), `${int(r.pix_pagos)} de ${int(r.pix_gerados)} gerados`],
    ['Cartão recusado', fpct(pct(r.cartao_recusados, r.cartao_tentativas)), `${int(r.cartao_recusados)} de ${int(r.cartao_tentativas)}`],
    ['Abandonos de checkout', int(r.abandonos), 'com contato, prontos p/ recuperar'],
    ['Reembolso + chargeback', fpct(taxaReemb), `${brl(r.devolvido_valor)} ${selo(taxaReemb, REGUA.reembolso)}`],
  ];
  $('#kpis').innerHTML = k.map(([t, v, s]) => `<div class="d-kpi"><span class="t">${esc(t)}</span><b>${v}</b><span class="s">${s}</span></div>`).join('');

  const etapas = [
    ['Entraram no quiz', r.quiz_visitas, null, null],
    ['Começaram o quiz', r.quiz_inicio, pct(r.quiz_inicio, r.quiz_visitas), REGUA.quiz_inicio],
    ['Terminaram o quiz', r.quiz_fim, pct(r.quiz_fim, r.quiz_inicio), REGUA.quiz_fim],
    ['Viram a oferta', r.oferta, pct(r.oferta, r.quiz_fim), null],
    ['Viram o pitch (VSL 2)', r.pitch_vsl2, pct(r.pitch_vsl2, r.play_vsl2), REGUA.pitch],
    ['Clicaram para o checkout', r.checkout_clique, pct(r.checkout_clique, r.quiz_visitas), REGUA.checkout_clique],
    ['Compraram o front', r.compradoras, pct(r.compradoras, r.checkout_clique), REGUA.compra],
  ];
  const max = Math.max(1, num(r.quiz_visitas));
  $('#funil').innerHTML = etapas.map(([t, v, p, rg]) => `<div class="d-etapa" title="${esc(rg?.txt || '')}">
    <span class="l">${esc(t)}</span><span class="trk"><span class="fill" style="width:${(100 * num(v) / max).toFixed(1)}%"></span></span>
    <span class="v">${int(v)}</span><span class="p">${p == null ? '' : fpct(p)} ${selo(p, rg)}</span></div>`).join('')
    + '<p class="muted small">% de cada etapa sobre a anterior (checkout: sobre quem entrou no quiz). Passe o mouse para ver a régua.</p>';
}

let FUNIL = null;
function rFunil(f) {
  FUNIL = f;
  const et = f.etapas_quiz || [];
  const base = num(et[0]?.visitantes) || 1;
  const seg = v => (v == null ? '' : ` · ~${String(v).replace('.', ',')} s`);
  $('#etapas').innerHTML = et.length ? barrasH(et.map(e => ({ l: `${e.step}. ${e.id}`, v: e.visitantes,
    extra: `${fpct(pct(e.visitantes, base))}${num(e.parou_aqui) ? ` · ${int(e.parou_aqui)} pararam aqui` : ''}${seg(e.seg_mediana)}` })))
    + (f.abandono_quiz ? `<p class="muted small">Tentaram sair no meio: ${int(f.abandono_quiz.intercept)} · voltaram pelo aviso: ${int(f.abandono_quiz.recuperou)}. Tempo = mediana na tela.</p>` : '')
    : '<p class="muted small">Sem dados.</p>';
  const vs = f.vsl || [];
  $('#vsl').innerHTML = vs.length ? ['vsl1', 'vsl2', 'popup'].filter(k => vs.some(x => x.vsl === k)).map(k => {
    const l = vs.filter(x => x.vsl === k); const b = num(l[0]?.visitantes) || 1;
    return `<p class="d-vsln">${esc({ vsl1: 'Mini VSL 1 (quiz)', vsl2: 'VSL 2 (oferta)', popup: 'Vídeo do popup 50%' }[k])}</p>` + barrasH(l.map(x => ({ l: x.marco, v: x.visitantes, extra: fpct(pct(x.visitantes, b)) })));
  }).join('') : '<p class="muted small">Sem dados.</p>';
  rChat(f);
  rPor('criativo');
}

/* chat do upsell: do "abriu" até pagar, e cada etapa (pergunta ou card) com onde a pessoa saiu */
const CHAT_NOMES = { abertura: 'Abertura', meta: 'Meta (1 ano)', area: 'Outra área', compromisso: 'Compromisso', diagnostico: 'Linha do tempo',
  problema: 'Já largou antes?', o_programa: 'A solução', prova: 'Prova e selos', beneficios: 'O que vem dentro', oferta: 'Card R$ 67', downsell: 'Card R$ 33,50 (50%)', final_app: 'Botão do app' };
function rChat(f) {
  const ch = f.chat || {};
  const base = num(ch.abriram) || 1;
  const linhas = [['Abriram o chat', ch.abriram], ['Viram o preço (R$ 67)', ch.viram_oferta], ['Aceitaram o upsell', ch.aceitaram_oferta], ['Pagaram o upsell no Pix da tela', ch.pix_pago_oferta],
    ['Viram o downsell (50%)', ch.viram_downsell], ['Aceitaram o downsell', ch.aceitaram_downsell], ['Pagaram o downsell no Pix da tela', ch.pix_pago_downsell], ['Foram pro app sem comprar', ch.foram_pro_app]];
  $('#chatResumo').innerHTML = num(ch.abriram) ? barrasH(linhas.map(([l, v]) => ({ l, v: num(v), extra: fpct(pct(v, base)) })))
    + `<p class="muted small">Aceitar = clicou para pagar (1 clique, Pix ou checkout). A venda confirmada fica em Receita. Upsell aceito: ${fpct(pct(ch.aceitaram_oferta, ch.viram_oferta))} de quem viu o preço (régua: ${REGUA.upsell.txt}).</p>`
    : '<p class="muted small">Ninguém abriu o chat no período.</p>';
  const et = f.etapas_chat || [];
  const b = num(et[0]?.viram) || 1;
  $('#chatEtapas').innerHTML = et.length ? barrasH(et.map(e => ({ l: CHAT_NOMES[e.step] || e.step, v: num(e.viram || e.pararam_aqui),
    extra: `${fpct(pct(e.viram, b))}${num(e.pararam_aqui) ? ` · ${int(e.pararam_aqui)} saíram aqui` : ''}${e.seg_mediana != null ? ` · ~${String(e.seg_mediana).replace('.', ',')} s p/ responder` : ''}` })))
    : '<p class="muted small">Sem dados.</p>';
}
function rPor(g) {
  $$('.d-tabs [data-por]').forEach(b => b.classList.toggle('on', b.dataset.por === g));
  const linhas = (FUNIL?.por || {})[g] || [];
  $('#porTabela').innerHTML = tabela(linhas, [
    { t: { criativo: 'Criativo', angulo: 'Ângulo', braco: 'Braço', dia: 'Dia' }[g], k: 'chave' },
    { t: 'Quiz', k: 'visitas', n: 1, f: int }, { t: 'Terminou', k: 'fim', n: 1, f: (v, l) => `${int(v)} <small>${fpct(pct(v, l.visitas))}</small>` },
    { t: 'Oferta', k: 'oferta', n: 1, f: int }, { t: 'Pitch', k: 'pitch', n: 1, f: int },
    { t: 'Checkout', k: 'checkout', n: 1, f: (v, l) => `${int(v)} <small>${fpct(pct(v, l.visitas))}</small>` },
    { t: 'Compras', k: 'compras', n: 1, f: int }, { t: 'Receita', k: 'receita', n: 1, f: brl },
    { t: 'R$/visitante', k: 'receita', n: 1, f: (v, l) => (num(l.visitas) ? brl(num(v) / num(l.visitas)) : '—') },
  ]);
}

/* respostas do quiz: cada opção com quantas chegaram à oferta, ao checkout e compraram */
function rRespostas(r) {
  const ps = Object.entries(r.perguntas || {}).sort((a, b) => (TELAS[a[0]]?.ordem ?? 999) - (TELAS[b[0]]?.ordem ?? 999));
  $('#respResumo').textContent = `${int(r.respondentes)} começaram a responder · ${int(r.completaram)} terminaram (${fpct(pct(r.completaram, r.respondentes))})`;
  $('#respostas').innerHTML = ps.length ? ps.map(([id, linhas]) => `<details class="d-resp"${TELAS[id]?.ordem < 4 ? ' open' : ''}><summary><b>${esc(tela(id))}</b> <small class="muted">${esc(id)} · ${int(linhas.reduce((a, l) => a + num(l.qtd), 0))} respostas</small></summary>
    ${tabela(linhas, [{ t: 'Opção', k: 'opcao', f: v => esc(rotulo(id, v)) }, { t: 'Pessoas', k: 'qtd', n: 1, f: int },
      { t: '%', k: 'pct', n: 1, f: v => fpct(v == null ? null : num(v)) }, { t: 'Viram a oferta', k: 'oferta', n: 1, f: (v, l) => `${int(v)} <small>${fpct(pct(v, l.qtd))}</small>` },
      { t: 'Checkout', k: 'checkout', n: 1, f: (v, l) => `${int(v)} <small>${fpct(pct(v, l.qtd))}</small>` },
      { t: 'Compraram', k: 'compras', n: 1, f: (v, l) => `${int(v)} <small>${fpct(pct(v, l.qtd))}</small>` }])}</details>`).join('')
    : '<p class="muted small">Ninguém respondeu o quiz no período.</p>';
}

function rReceita(r) {
  $('#receitaDia').innerHTML = colunas((r.dia || []).map(d => ({ l: String(d.dia), v: d.bruto, extra: `${d.pagos} pagos · líquido ${brl(d.liquido)}` })), brl);
  const nomes = { front: 'Efeito Biquíni (front)', acelerador: 'Bumbum Sob Medida', barriga: 'Barriga de Biquíni', cha: 'Shot Ativa Bumbum', combo: 'Kit Completo', lista: 'Mercado do Bumbum' };
  $('#recProduto').innerHTML = tabela(r.produto, [
    { t: 'Produto', k: 'produto', f: (v, l) => `${esc(nomes[v] || v)} <small class="muted">${esc(l.tipo)}</small>` },
    { t: 'Pagos', k: 'pagos', n: 1, f: int }, { t: 'Bruto', k: 'bruto', n: 1, f: brl }, { t: 'Líquido', k: 'liquido', n: 1, f: brl },
    { t: 'Pendentes', k: 'pendentes', n: 1, f: int }, { t: 'Recusados', k: 'recusados', n: 1, f: int }, { t: 'Devolvidos', k: 'devolvidos', n: 1, f: int }]);
  $('#recMetodo').innerHTML = tabela(r.metodo, [{ t: 'Método', k: 'metodo' }, { t: 'Tentativas', k: 'total', n: 1, f: int },
    { t: 'Pagos', k: 'pagos', n: 1, f: (v, l) => `${int(v)} <small>${fpct(pct(v, l.total))}</small>` }, { t: 'Bruto', k: 'bruto', n: 1, f: brl }]);
  $('#recRecusa').innerHTML = tabela(r.recusas, [{ t: 'Categoria', k: 'categoria' }, { t: 'Exemplo de motivo', k: 'motivo' }, { t: 'Qtd', k: 'qtd', n: 1, f: int }]);
  $('#recCriativo').innerHTML = tabela(r.criativo, [{ t: 'Criativo', k: 'criativo' }, { t: 'Campanha', k: 'campanha' }, { t: 'Pagos', k: 'pagos', n: 1, f: int },
    { t: 'Bruto', k: 'bruto', n: 1, f: brl }, { t: 'Líquido', k: 'liquido', n: 1, f: brl }]);
  $('#recReembolso').innerHTML = tabela(r.reembolso_dias, [{ t: 'Produto', k: 'produto' }, { t: 'Dias após a compra', k: 'dias_ate_devolver', n: 1 },
    { t: 'Qtd', k: 'qtd', n: 1, f: int }, { t: 'Valor', k: 'valor', n: 1, f: brl }]);
  $('#recCupom').innerHTML = tabela(r.cupom, [{ t: 'Cupom', k: 'cupom' }, { t: 'Pagos', k: 'pagos', n: 1, f: int }, { t: 'Bruto', k: 'bruto', n: 1, f: brl }]);
}

const SEGS = {
  pix_pendente: { t: 'Pix gerado sem pagar', cols: [['nome', 'Nome'], ['email', 'E-mail'], ['telefone', 'Telefone'], ['produto', 'Produto'], ['valor_venda', 'Valor', brl], ['dor_principal', 'Dor'], ['criado_em', 'Gerado', dataBR], ['pix_expira', 'Expira', dataBR]] },
  cartao_recusado: { t: 'Cartão recusado', cols: [['nome', 'Nome'], ['email', 'E-mail'], ['telefone', 'Telefone'], ['produto', 'Produto'], ['valor_venda', 'Valor', brl], ['recusa_categoria', 'Motivo'], ['dor_principal', 'Dor'], ['criado_em', 'Quando', dataBR]] },
  checkout_abandonado: { t: 'Abandonou o checkout', cols: [['nome', 'Nome'], ['email', 'E-mail'], ['telefone', 'Telefone'], ['produto', 'Produto'], ['valor', 'Valor', brl], ['dor_principal', 'Dor'], ['criado_em', 'Quando', dataBR]] },
  comprou_sem_upsell: { t: 'Comprou sem o upsell', cols: [['nome', 'Nome'], ['email', 'E-mail'], ['telefone', 'Telefone'], ['metodo', 'Pagou com'], ['dor_principal', 'Dor'], ['pago_em', 'Comprou', dataBR]] },
  reembolsou: { t: 'Reembolsou', cols: [['nome', 'Nome'], ['email', 'E-mail'], ['produto', 'Produto'], ['valor_venda', 'Valor', brl], ['refund_reason', 'Motivo'], ['dor_principal', 'Dor'], ['reembolsado_em', 'Quando', dataBR]] },
};
let SEG = null;
function rSegmentos(s) {
  SEG = s;
  $('#segResumo').innerHTML = Object.entries(SEGS).map(([k, d]) => `<div class="d-kpi"><span class="t">${esc(d.t)}</span><b>${int(s[k]?.total)}</b><span class="s">pessoas</span></div>`).join('');
  $('#segTabs').innerHTML = Object.entries(SEGS).map(([k, d], i) => `<button data-seg="${k}" class="${i ? '' : 'on'}">${esc(d.t)}</button>`).join('');
  $$('#segTabs [data-seg]').forEach(b => b.onclick = () => rSeg(b.dataset.seg));
  rSeg('pix_pendente');
  const d = Object.entries(s.dores || {}).sort((a, b) => b[1] - a[1]);
  $('#dores').innerHTML = d.length ? barrasH(d.map(([l, v]) => ({ l, v }))) : '<p class="muted small">Ninguém terminou o quiz no período.</p>';
}
function rSeg(k) {
  $$('#segTabs [data-seg]').forEach(b => b.classList.toggle('on', b.dataset.seg === k));
  $('#segTabela').innerHTML = tabela(SEG?.[k]?.linhas || [], SEGS[k].cols.map(([key, t, f]) => ({ k: key, t, f: f ? v => f(v) : null, n: f === brl })))
    + (num(SEG?.[k]?.total) > 100 ? `<p class="muted small">Mostrando as 100 mais recentes de ${int(SEG[k].total)}.</p>` : '');
}

function rCliente(c) {
  if (!c || c.erro) { $('#cliente').innerHTML = `<p class="muted">${esc(c?.erro || 'Não encontrado.')}</p>`; return; }
  const p = c.pessoa;
  if (!p && !(c.pedidos || []).length) { $('#cliente').innerHTML = '<p class="muted">Nenhuma pessoa com esse e-mail no banco.</p>'; return; }
  const q = (c.quiz || [])[0];
  $('#cliente').innerHTML = `
    <div class="d-kpis">
      <div class="d-kpi"><span class="t">Pessoa</span><b>${esc(p?.nome || '—')}</b><span class="s">${esc(p?.email || '')} · ${esc(p?.telefone || 'sem telefone')}</span></div>
      <div class="d-kpi"><span class="t">Dor principal</span><b>${esc(p?.dor_principal || q?.dor_principal || '—')}</b><span class="s">${esc((p?.dores || []).join(', '))}</span></div>
      <div class="d-kpi"><span class="t">Comprou</span><b>${brl(p?.bruto)}</b><span class="s">${esc((p?.produtos_pagos || []).join(', ') || 'nada pago')} · ${int(p?.reembolsos)} reembolso(s)</span></div>
      <div class="d-kpi"><span class="t">Origem</span><b>${esc(p?.ft_source || '—')}</b><span class="s">${esc(p?.ft_content || '')} · ângulo ${esc(p?.angle || '—')} · braço ${esc(p?.arm || '—')}</span></div>
    </div>
    <h3>Respostas do quiz</h3>${q ? `<div class="d-chipsq">${Object.entries(q.respostas || {}).map(([k, v]) => `<span><b>${esc(k)}</b> ${esc(Array.isArray(v) ? v.join(', ') : v)}</span>`).join('')}</div>` : '<p class="muted small">Sem quiz ligado a essa pessoa.</p>'}
    <h3>Pedidos</h3>${tabela(c.pedidos, [{ t: 'Pedido', k: 'order_id' }, { t: 'Produto', k: 'produto' }, { t: 'Tipo', k: 'offer_type' }, { t: 'Status', k: 'status' },
      { t: 'Método', k: 'metodo' }, { t: 'Valor', k: 'valor_venda', n: 1, f: brl }, { t: 'Criado', k: 'criado_em', f: dataBR }, { t: 'Pago', k: 'pago_em', f: dataBR }])}
    <h3>Abandonos de checkout</h3>${tabela(c.abandonos, [{ t: 'Produto', k: 'produto' }, { t: 'Valor', k: 'valor', n: 1, f: brl }, { t: 'Quando', k: 'criado_em', f: dataBR }])}
    <h3>Formulários (chat, ficha, relatos)</h3>${tabela(c.formularios, [{ t: 'Tipo', k: 'tipo' }, { t: 'Quando', k: 'quando', f: dataBR },
      { t: 'Respostas', k: 'payload', f: v => esc(Object.entries(v || {}).filter(([k]) => !['tipo', 'email', 'visitor_id', 'at'].includes(k)).map(([k, x]) => k + ': ' + x).join(' · ')) }])}
    <h3>Jornada (últimos 300 eventos)</h3><div class="d-scroll d-jornada">${tabela(c.jornada, [{ t: 'Quando', k: 'ts', f: dataBR }, { t: 'Evento', k: 'evento' }, { t: 'Página', k: 'pagina' },
      { t: 'Detalhe', k: 'props', w: 1, f: v => esc(JSON.stringify(v || {}).slice(0, 160)) }])}</div>`;
}

function rAlertas(a) {
  if (a.saude) rSaude(a.saude);
  const sev = { critico: '<span class="st ruim">⛔ crítico</span>', aviso: '<span class="st meio">⚠️ aviso</span>', info: '<span class="st ok">ℹ️ info</span>' };
  $('#alertas').innerHTML = `${tabela(a.alertas, [{ t: 'Quando', k: 'criado_em', f: dataBR }, { t: 'Gravidade', k: 'severidade', f: (v, l) => (l.resolvido_em ? '<span class="st ok">✓ resolvido</span>' : (sev[v] || esc(v))) },
      { t: 'Origem', k: 'origem' }, { t: 'Tipo', k: 'tipo' }, { t: 'Detalhe', k: 'detalhe', w: 1 }])}
    <h3>Meta CAPI (7 dias)</h3>${tabela(a.capi, [{ t: 'Evento', k: 'evento' }, { t: 'Origem', k: 'origem' }, { t: 'Aceitos', k: 'ok', n: 1, f: int }, { t: 'Recusados', k: 'erro', n: 1, f: int }])}
    <h3>Conciliação com a Cakto</h3>${tabela(a.conciliacoes, [{ t: 'Início', k: 'iniciado_em', f: dataBR }, { t: 'Lidos', k: 'lidos', n: 1, f: int },
      { t: 'Novos', k: 'inseridos', n: 1, f: int }, { t: 'Atualizados', k: 'atualizados', n: 1, f: int }, { t: 'Erro', k: 'erro' }])}`;
}

/* ---------- Recuperação por WhatsApp (régua, A × B dos ganchos, A/B de captura) ---------- */
const MODOS = { dry_run: ['Simulação', 'nada é enviado'], teste: ['Teste', 'só o telefone do dono'], producao: ['No ar', 'envia de verdade'], desligado: ['Desligada', 'nada roda'] };
const REGUAS = { pix: 'Pix gerado', cartao: 'Cartão recusado', abandono: 'Checkout abandonado', lead: 'Lead do quiz', compra: 'Compradora', reembolso: 'Reembolso',
  clique: 'Clicou e não pagou', acesso: 'Acesso (e-mail)', video: 'Não abriu o vídeo', bia_pix: 'Pix da Bia', bia_cartao: 'Cartão recusado (Bia)', downsell_ficha: 'Bia por R$ 47', acompanhamento: 'Acompanhamento',
  ficha: 'Ficha (antiga)', liberado: 'Ficha enviada (antiga)', convite: 'Convite da ficha (antigo)' };
const aviso = n => (n < 100 ? ' <span class="st meio" title="Amostra pequena: não conclui nada ainda">● poucas pessoas</span>' : '');
function rRecuperacao(r) {
  const reg = r.regua || [];
  const tot = k => reg.reduce((s, x) => s + num(x[k]), 0);
  $('#recKpis').innerHTML = [
    ['Modo da régua', (MODOS[r.modo] || [r.modo || '—', ''])[0], (MODOS[r.modo] || ['', ''])[1]],
    ['Agendadas', int(tot('agendadas')), `${int(tot('dry_run'))} em simulação`],
    ['Lidas', fpct(pct(tot('lidas'), tot('entregues'))), `${int(tot('lidas'))} de ${int(tot('entregues'))} entregues`],
    ['Toques nos botões', fpct(pct(tot('toques'), tot('entregues'))), `${int(tot('toques'))} pessoas`],
    ['Cliques no link', fpct(pct(tot('cliques'), tot('entregues'))), `${int(tot('cliques'))}`],
    ['Vendas recuperadas', int(tot('vendas')), brl(tot('receita'))],
    ['Custo dos envios', brl(tot('custo')), tot('vendas') ? `${brl(tot('custo') / tot('vendas'))} por venda` : 'sem vendas ainda'],
  ].map(([t, b, s]) => `<div class="d-kpi"><span class="t">${esc(t)}</span><b>${esc(b)}</b><span class="s">${esc(s)}</span></div>`).join('');
  $('#recRegua').innerHTML = tabela(reg, [
    { t: 'Régua', k: 'regua', f: v => esc(REGUAS[v] || v) }, { t: 'Passo', k: 'passo' },
    { t: 'Agendadas', k: 'agendadas', n: 1, f: int }, { t: 'Enviadas', k: 'enviadas', n: 1, f: int }, { t: 'Entregues', k: 'entregues', n: 1, f: int },
    { t: 'Lidas', k: 'lidas', n: 1, f: int }, { t: 'Toques', k: 'toques', n: 1, f: int }, { t: 'Cliques', k: 'cliques', n: 1, f: int },
    { t: 'Vendas via link', k: 'vendas', n: 1, f: int }, { t: 'Receita via link', k: 'receita', n: 1, f: brl },
    { t: 'E-mails enviados', k: 'emails', n: 1, f: int }, { t: 'Cliques no e-mail', k: 'email_cliques', n: 1, f: (v, l) => `${int(v)} <small>${fpct(pct(v, l.emails))}</small>` },
    { t: 'Vendas via e-mail', k: 'email_vendas', n: 1, f: (v, l) => `${int(v)} <small>${brl(l.email_receita)}</small>` },
    { t: 'Pagaram o pedido', k: 'pagaram_pedido', n: 1, f: (v, l) => (num(l.com_pedido) ? `${int(v)} <small>${fpct(pct(v, l.com_pedido))}</small>` : '—') },
    { t: 'Compraram em 7 d', k: 'compraram_7d', n: 1, f: (v, l) => `${int(v)} <small>${fpct(pct(v, l.entregues))}</small>` },
    { t: 'Receita em 7 d', k: 'receita_7d', n: 1, f: brl }, { t: 'Custo', k: 'custo', n: 1, f: brl },
    { t: 'Puladas', k: 'puladas', n: 1, f: int }, { t: 'Falhas', k: 'falhas', n: 1, f: int }])
    + ((r.puladas || []).length ? `<p class="muted small">Puladas por: ${(r.puladas || []).map(p => `${esc(p.motivo)} (${int(p.n)})`).join(' · ')}</p>` : '');
  const OBJ = { preco: 'Preço', funciona: 'Funciona pra mim?', confiavel: 'É confiável?', tempo: 'Sem tempo', multipla: 'Clicou e parou (as 3)', pagamento: 'Pagamento (cartão/Pix)' };
  const botoes = r.botoes || [];
  $('#recTemplates').innerHTML = tabela(r.templates || [], [
    { t: 'Template', k: 'template', f: (v, l) => `${esc(v)}${l.variante ? ' <b>' + esc(l.variante) + '</b>' : ''}${aviso(num(l.entregues))}` },
    { t: 'Entregues', k: 'entregues', n: 1, f: int },
    { t: 'Lidas', k: 'lidas', n: 1, f: (v, l) => `${int(v)} <small>${fpct(l.taxa_leitura)}</small>` },
    { t: 'Respostas', k: 'respostas', n: 1, f: (v, l) => `${int(v)} <small>${fpct(l.taxa_resposta)}</small>` },
    { t: 'Cliques', k: 'cliques', n: 1, f: (v, l) => `${int(v)} <small>${fpct(l.taxa_clique)}</small>` },
    { t: 'Vendas via link', k: 'vendas', n: 1, f: int }, { t: 'Receita via link', k: 'receita', n: 1, f: brl },
    { t: 'Pagou o pedido (Pix/cartão)', k: 'pagaram_pedido', n: 1, f: (v, l) => (num(l.com_pedido) ? `${int(v)} de ${int(l.com_pedido)} <small>${fpct(l.taxa_pagou_pedido)}</small>` : '—') },
    { t: 'Comprou depois (7 d)', k: 'compraram_7d', n: 1, f: (v, l) => `${int(v)} <small>${fpct(l.taxa_compra_7d)}</small>` },
    { t: 'Receita em 7 d', k: 'receita_7d', n: 1, f: brl },
    { t: 'Último toque antes da compra', k: 'compraram_ultimo_toque', n: 1, f: (v, l) => `${int(v)} <small>${brl(l.receita_ultimo_toque)}</small>` },
    { t: 'Mediana até comprar', k: 'min_mediana_ate_compra', n: 1, f: v => (v == null ? '—' : num(v) < 120 ? `${int(v)} min` : `${(num(v) / 60).toFixed(1).replace('.', ',')} h`) },
    { t: 'Custo', k: 'custo', n: 1, f: brl },
    { t: 'O que tocaram', k: 'template', f: (v, l) => esc(botoes.filter(b => b.template === v && (b.variante || '') === (l.variante || '')).map(b => `${b.gatilho} ${int(b.toques)}`).join(' · ') || '—') }])
    + '<p class="muted small"><b>Conversão sem depender de clique:</b> "Pagou o pedido" = o Pix/cartão que disparou a mensagem foi pago depois do envio. "Comprou depois" = a pessoa pagou qualquer pedido em até 7 dias depois do envio (clicando ou não). "Último toque" soma sem duplicar: só conta a mensagem que foi a última antes da compra (as anteriores também ajudaram, mas aparecem só em "Comprou depois"). É correlação, não prova que a mensagem causou a compra (não há grupo de controle). "Vendas via link" é a medida mais estrita: só quem clicou no link da mensagem.</p><p class="muted small">Taxa de resposta = pessoas que tocaram num botão ou escreveram depois do envio ÷ mensagens entregues. Só conta o que foi como template da Meta (mensagem livre dentro da conversa aberta não entra). Texto livre aparece como "texto".</p>';
  $('#recTemplates').innerHTML += (r.emails || []).length
    ? '<h4>E-mail por template <span class="muted small">(link próprio do e-mail · clique e venda do e-mail não entram nas colunas do WhatsApp)</span></h4>' + tabela(r.emails, [
      { t: 'Template', k: 'template', f: (v, l) => `${esc(v)}${l.variante ? ' <b>' + esc(l.variante) + '</b>' : ''}${aviso(num(l.enviados))}` },
      { t: 'Enviados', k: 'enviados', n: 1, f: int },
      { t: 'Cliques', k: 'cliques', n: 1, f: (v, l) => `${int(v)} <small>${fpct(l.taxa_clique)}</small>` },
      { t: 'Vendas via e-mail', k: 'vendas', n: 1, f: int }, { t: 'Receita via e-mail', k: 'receita', n: 1, f: brl }])
    : '';
  const ne = r.nao_escolheu || {};
  $('#recObjecoes').innerHTML = tabela(r.objecoes || [], [
    { t: 'Objeção', k: 'objecao', f: (v, l) => `${esc(OBJ[v] || v)}${aviso(num(l.pessoas))}` },
    { t: 'Veio de', k: 'origem_regua', f: v => esc(REGUAS[v] || v || '—') }, { t: 'Gancho', k: 'variante', f: v => esc(v || '—') },
    { t: 'Pessoas', k: 'pessoas', n: 1, f: int }, { t: 'Toques', k: 'toques', n: 1, f: int },
    { t: 'Clicaram no link', k: 'cliques', n: 1, f: (v, l) => `${int(v)} <small>${fpct(l.pct_clique)}</small>` },
    { t: 'Vendas', k: 'vendas', n: 1, f: int }, { t: 'Receita', k: 'receita', n: 1, f: brl }])
    + `<p class="muted small">Tocaram em "Pode falar": ${int(ne.falaram)} · escolheram uma objeção: ${int(ne.escolheram)} · não escolheram (24 h): ${int(ne.nao_escolheram)} · ainda podem escolher: ${int(ne.em_aberto)}</p>`;
  $('#recGanchos').innerHTML = tabela(r.ganchos || [], [
    { t: 'Template', k: 'grupo', f: (v, l) => `${esc(v)} <b>${esc(l.variante)}</b>${aviso(num(l.pessoas))}` }, { t: 'Pessoas', k: 'pessoas', n: 1, f: int },
    { t: 'Lidas', k: 'lidos', n: 1, f: (v, l) => `${int(v)} <small>${fpct(pct(v, l.entregues))}</small>` },
    { t: 'Toques', k: 'tocaram', n: 1, f: (v, l) => `${int(v)} <small>${fpct(pct(v, l.entregues))}</small>` },
    { t: 'Cliques', k: 'cliques', n: 1, f: (v, l) => `${int(v)} <small>${fpct(pct(v, l.entregues))}</small>` },
    { t: 'Vendas', k: 'vendas', n: 1, f: int }, { t: 'Receita', k: 'receita', n: 1, f: brl }, { t: 'Receita por pessoa', k: 'receita_por_pessoa', n: 1, f: brl }])
    + '<p class="muted small">Sem controle: A e B são dois ganchos diferentes para a mesma mensagem. Só vale decidir com dezenas de vendas por lado.</p>';
  $('#recCaptura').innerHTML = tabela(r.captura || [], [
    { t: 'Braço', k: 'braco', f: (v, l) => `${v === 'quiz' ? 'WhatsApp no quiz' : 'Janela ao comprar'}${aviso(num(l.visitantes) / 10)}` },
    { t: 'Visitantes', k: 'visitantes', n: 1, f: int }, { t: 'Iniciaram o quiz', k: 'iniciaram', n: 1, f: int }, { t: 'Deixaram contato', k: 'deixaram_contato', n: 1, f: int },
    { t: 'Viram o resultado', k: 'viram_resultado', n: 1, f: (v, l) => `${int(v)} <small>${fpct(pct(v, l.iniciaram))}</small>` },
    { t: 'Foram ao checkout', k: 'foram_ao_checkout', n: 1, f: int }, { t: 'Compradores', k: 'compradores', n: 1, f: int },
    { t: 'Receita em 7 dias', k: 'receita_7d', n: 1, f: brl }, { t: 'Receita por visitante', k: 'receita_por_visitante_7d', n: 1, f: brl }])
    + '<p class="muted small">Regra de corte: se o braço do quiz derrubar mais de ~15% de quem chega no resultado sem compensar em receita por visitante, fica o braço da compra. Precisa de ~21 mil visitantes por braço para provar 20% de diferença.</p>';
  const n = r.numero || {};
  $('#recNumero').innerHTML = `<div class="d-kpis"><div class="d-kpi"><span class="t">Nota do número</span><b>${esc(n.quality_rating || 'sem leitura')}</b><span class="s">${n.lido_em ? 'lida em ' + dataBR(n.lido_em) : 'o workflow diário ainda não rodou'}</span></div>
    <div class="d-kpi"><span class="t">Limite de envio</span><b>${esc(n.messaging_limit || '—')}</b><span class="s">${esc(n.status || '')}</span></div></div>`
    + `<h4>Supressões (não recebem mais)</h4>${tabela(r.supressoes || [], [{ t: 'Motivo', k: 'motivo' }, { t: 'Pessoas', k: 'n', n: 1, f: int }])}`
    + `<h4>Falhas de envio por código da Meta</h4>${tabela(r.falhas || [], [{ t: 'Código', k: 'erro' }, { t: 'Envios', k: 'n', n: 1, f: int }])}`;
}

/* ---------- carga ---------- */
async function carregar() {
  const err = e => `<div class="d-aviso ruim">⛔ Não consegui ler o banco (${esc(e.message)}). Confira o serviço eb-db e o workflow "Escola · Painel" no n8n.</div>`;
  $('#saude').innerHTML = '<div class="d-aviso">Carregando…</div>';
  const tarefas = [['resumo', rResumo], ['funil', rFunil], ['respostas', rRespostas], ['receita', rReceita], ['segmentos', rSegmentos], ['alertas', rAlertas], ['recuperacao', rRecuperacao]];
  const res = await Promise.allSettled(tarefas.map(([q]) => api(q)));
  res.forEach((r, i) => { if (r.status === 'fulfilled') tarefas[i][1](r.value); });
  const falha = res.find(r => r.status === 'rejected');
  if (falha) $('#saude').insertAdjacentHTML('afterbegin', err(falha.reason));
}

function periodo(dias) {
  $('#ate').value = hoje(); $('#de').value = menos(hoje(), dias);
  $$('[data-dias]').forEach(b => b.classList.toggle('on', +b.dataset.dias === dias));
}
$$('[data-dias]').forEach(b => b.onclick = () => { periodo(+b.dataset.dias); carregar(); });
$$('.d-tabs [data-por]').forEach(b => b.onclick = () => rPor(b.dataset.por));
$('#filtro').onsubmit = e => { e.preventDefault(); $$('[data-dias]').forEach(b => b.classList.remove('on')); carregar(); };
$('#busca').onsubmit = async e => {
  e.preventDefault();
  $('#cliente').innerHTML = '<p class="muted">Buscando…</p>';
  try { rCliente(await api('cliente', { email: $('#email').value.trim().toLowerCase() })); }
  catch (er) { $('#cliente').innerHTML = `<p class="muted">Erro: ${esc(er.message)}</p>`; }
};
function marcarTestes() {
  $('#testes').classList.toggle('on', TESTES);
  $('#testes').setAttribute('aria-pressed', String(TESTES));
  $('#avisoTestes').hidden = !TESTES;
}
$('#testes').onclick = () => {
  TESTES = !TESTES;
  try { localStorage.setItem('dash_testes', TESTES ? '1' : '0'); } catch {}
  marcarTestes(); carregar();
};
marcarTestes();
periodo(6);
carregar();

/* ---------- ?demo=1: dados fictícios só para ver o layout ---------- */
function demo(q) {
  const dias = Array.from({ length: 7 }, (_, i) => menos(hoje(), 6 - i));
  const D = {
    resumo: { visitantes: 1840, quiz_visitas: 1600, quiz_inicio: 1050, quiz_fim: 640, oferta: 610, play_vsl2: 540, pitch_vsl2: 150, checkout_clique: 190,
      abandonos: 41, pix_gerados: 120, pix_pagos: 78, cartao_tentativas: 30, cartao_recusados: 9, compradoras: 92, pedidos_pagos: 151,
      bruto: 6420.4, liquido: 5810.1, bump: 31, bump_lisinho: 19, bump_cadeira: 14, bump_cha: 11, upsell: 18, downsell: 9, devolvidos: 4, devolvido_valor: 188,
      saude: { ultimo_evento_site: new Date().toISOString(), ultimo_webhook_cakto: new Date().toISOString(), ultima_conciliacao_ok: new Date().toISOString(), alertas_criticos: 1, capi_erros_24h: 0, capi_ok_24h: 2210, pct_robo_7d: 12.5 } },
    funil: { por: { criativo: [{ chave: 'praia-v3|120', visitas: 700, fim: 300, oferta: 290, pitch: 80, checkout: 95, compras: 48, receita: 3100 }, { chave: 'academia-v1|121', visitas: 520, fim: 190, oferta: 180, pitch: 40, checkout: 55, compras: 25, receita: 1650 }],
        angulo: [{ chave: 'praia', visitas: 900, fim: 380, oferta: 360, pitch: 95, checkout: 120, compras: 60, receita: 4100 }], braco: [{ chave: '47', visitas: 1600, fim: 640, oferta: 610, pitch: 150, checkout: 190, compras: 92, receita: 6420 }],
        dia: dias.map((d, i) => ({ chave: d, visitas: 200 + i * 10, fim: 80 + i * 4, oferta: 78, pitch: 20, checkout: 26, compras: 12, receita: 850 })) },
      etapas_quiz: ['idade', 'horas', 'sozinha', 'filhos', 'nome', 'compromisso', 'vsl1', 'escada', 'treina', 'formato'].map((id, i) => ({ step: i + 1, id, visitantes: Math.round(1050 * Math.pow(0.95, i)), parou_aqui: Math.round(1050 * Math.pow(0.95, i) * 0.05), seg_mediana: id === 'vsl1' ? 48 : 6 + i })),
      abandono_quiz: { intercept: 120, recuperou: 41 },
      chat: { abriram: 92, viram_oferta: 70, aceitaram_oferta: 19, pix_pago_oferta: 9, viram_downsell: 48, aceitaram_downsell: 14, pix_pago_downsell: 6, foram_pro_app: 30 },
      etapas_chat: ['abertura', 'meta', 'area', 'compromisso', 'diagnostico', 'problema', 'o_programa', 'prova', 'beneficios', 'oferta', 'downsell'].map((st, i) => ({ step: st, ordem: i + 1, viram: Math.round(92 * Math.pow(0.97, i)), responderam: Math.round(90 * Math.pow(0.97, i)), seg_mediana: st.startsWith('o') ? null : 3 + i, pararam_aqui: st === 'oferta' ? 8 : st === 'downsell' ? 12 : 1 })),
      vsl: [{ vsl: 'vsl2', marco: 'play', visitantes: 540 }, { vsl: 'vsl2', marco: '25%', visitantes: 380 }, { vsl: 'vsl2', marco: '50%', visitantes: 250 }, { vsl: 'vsl2', marco: 'pitch', visitantes: 150 }, { vsl: 'vsl2', marco: 'fim', visitantes: 90 }] },
    respostas: { respondentes: 1050, completaram: 640, perguntas: {
      idade: [{ opcao: '30-34', qtd: 320, pct: 30.5, oferta: 200, checkout: 70, compras: 34 }, { opcao: '35-39', qtd: 290, pct: 27.6, oferta: 180, checkout: 55, compras: 27 }, { opcao: '25-29', qtd: 210, pct: 20, oferta: 110, checkout: 30, compras: 12 }],
      horas: [{ opcao: '8+', qtd: 410, pct: 41, oferta: 260, checkout: 90, compras: 44 }, { opcao: '6-8', qtd: 330, pct: 33, oferta: 200, checkout: 60, compras: 28 }],
      desejo: [{ opcao: 'canga', qtd: 500, pct: 78, oferta: 330, checkout: 110, compras: 55 }, { opcao: 'jeans', qtd: 380, pct: 59, oferta: 240, checkout: 70, compras: 31 }] } },
    receita: { dia: dias.map((d, i) => ({ dia: d, pagos: 18 + i, bruto: 700 + i * 60, liquido: 630 + i * 55 })),
      produto: [{ produto: 'front', tipo: 'main', pagos: 92, bruto: 4324, liquido: 4095, pendentes: 42, recusados: 9, devolvidos: 3 }, { produto: 'cha', tipo: 'orderbump', pagos: 31, bruto: 461.9, liquido: 420, pendentes: 0, recusados: 0, devolvidos: 0 }, { produto: 'acelerador', tipo: 'upsell', pagos: 18, bruto: 1206, liquido: 1110, pendentes: 4, recusados: 0, devolvidos: 1 }],
      metodo: [{ metodo: 'pix', total: 120, pagos: 78, bruto: 3900 }, { metodo: 'credit_card', total: 30, pagos: 21, bruto: 1300 }],
      recusas: [{ categoria: 'insufficient_funds', motivo: 'Saldo insuficiente', qtd: 6 }], criativo: [{ criativo: 'praia-v3|120', campanha: 'EB|01', pagos: 60, bruto: 3900, liquido: 3500 }],
      reembolso_dias: [{ produto: 'front', dias_ate_devolver: 2, qtd: 2, valor: 94 }], cupom: [{ cupom: '(sem)', pagos: 80, bruto: 3760 }, { cupom: 'METADE', pagos: 12, bruto: 282 }] },
    segmentos: { pix_pendente: { total: 42, linhas: [{ nome: 'Ana Souza', email: 'ana@exemplo.com', telefone: '5511999990000', produto: 'front', valor_venda: 47, dor_principal: 'praia', criado_em: new Date().toISOString(), pix_expira: new Date(Date.now() + 864e5).toISOString() }] },
      cartao_recusado: { total: 9, linhas: [] }, checkout_abandonado: { total: 41, linhas: [] }, comprou_sem_upsell: { total: 74, linhas: [] }, reembolsou: { total: 4, linhas: [] },
      dores: { praia: 280, roupa: 190, luz: 80, foto: 50, academia: 40 } },
    alertas: { alertas: [{ criado_em: new Date().toISOString(), severidade: 'critico', origem: 'conciliacao', tipo: 'pedido_recuperado', detalhe: 'pedido X (front, paid, R$ 47) não tinha chegado pelo webhook' }], capi: [{ evento: 'Purchase', origem: 'cakto', ok: 151, erro: 0 }], conciliacoes: [{ iniciado_em: new Date().toISOString(), lidos: 160, inseridos: 1, atualizados: 2 }] },
    recuperacao: { modo: 'dry_run', periodo: {},
      regua: [{ regua: 'pix', passo: 'p1_pix', emails: 90, email_cliques: 12, email_vendas: 2, email_receita: 94, agendadas: 120, dry_run: 0, enviadas: 118, entregues: 115, lidas: 96, toques: 22, cliques: 31, puladas: 2, falhas: 2, custo: 4.1, vendas: 14, receita: 330, com_pedido: 115, pagaram_pedido: 38, compraram_7d: 44, receita_7d: 1050, compraram_ultimo_toque: 30, receita_ultimo_toque: 720 },
        { regua: 'pix', passo: 'p2_quebra', emails: 90, email_cliques: 12, email_vendas: 2, email_receita: 94, agendadas: 80, dry_run: 0, enviadas: 78, entregues: 75, lidas: 52, toques: 18, cliques: 20, puladas: 9, falhas: 1, custo: 25, vendas: 7, receita: 165, com_pedido: 75, pagaram_pedido: 9, compraram_7d: 12, receita_7d: 310, compraram_ultimo_toque: 8, receita_ultimo_toque: 210 },
        { regua: 'lead', passo: 'p1_quebra', emails: 90, email_cliques: 12, email_vendas: 2, email_receita: 94, agendadas: 300, dry_run: 0, enviadas: 296, entregues: 280, lidas: 190, toques: 60, cliques: 48, puladas: 11, falhas: 4, custo: 94, vendas: 9, receita: 212, com_pedido: 0, pagaram_pedido: 0, compraram_7d: 16, receita_7d: 420, compraram_ultimo_toque: 12, receita_ultimo_toque: 330 }],
      puladas: [{ motivo: 'teto', n: 6 }, { motivo: 'atrasado', n: 14 }],
      ganchos: [{ grupo: 'eb_quebra_1', variante: 'A', pessoas: 150, envios: 150, entregues: 142, lidos: 98, tocaram: 31, cliques: 24, vendas: 6, receita: 141, receita_por_pessoa: 0.94, amostra_pequena: false },
        { grupo: 'eb_quebra_1', variante: 'B', pessoas: 150, envios: 150, entregues: 138, lidos: 92, tocaram: 29, cliques: 25, vendas: 3, receita: 70.5, receita_por_pessoa: 0.47, amostra_pequena: false },
        { grupo: 'eb_metade', variante: 'A', pessoas: 40, envios: 40, entregues: 39, lidos: 30, tocaram: 6, cliques: 9, vendas: 2, receita: 47, receita_por_pessoa: 1.18, amostra_pequena: true }],
      templates: [{ template: 'eb_quebra_1', categoria: 'marketing', variante: 'A', enviadas: 150, entregues: 142, lidas: 98, respostas: 31, cliques: 24, taxa_leitura: 69, taxa_resposta: 21.8, taxa_clique: 16.9, vendas: 6, receita: 141, com_pedido: 0, pagaram_pedido: 0, taxa_pagou_pedido: null, compraram_7d: 11, taxa_compra_7d: 7.7, receita_7d: 517, compraram_ultimo_toque: 8, receita_ultimo_toque: 376, min_mediana_ate_compra: 640, custo: 48, amostra_pequena: false },
        { template: 'eb_pix_pendente', categoria: 'utility', variante: null, enviadas: 118, entregues: 115, lidas: 96, respostas: 22, cliques: 31, taxa_leitura: 83.5, taxa_resposta: 19.1, taxa_clique: 27, vendas: 14, receita: 330, com_pedido: 115, pagaram_pedido: 38, taxa_pagou_pedido: 33, compraram_7d: 44, taxa_compra_7d: 38.3, receita_7d: 1050, compraram_ultimo_toque: 30, receita_ultimo_toque: 720, min_mediana_ate_compra: 42, custo: 4.1, amostra_pequena: false }],
      emails: [{ template: 'eb_quebra_1', variante: 'A', enviados: 120, cliques: 14, taxa_clique: 11.7, vendas: 2, receita: 94, amostra_pequena: false }, { template: 'eb_quebra_1', variante: 'B', enviados: 118, cliques: 17, taxa_clique: 14.4, vendas: 3, receita: 141, amostra_pequena: false }, { template: 'eb_pix_pendente', variante: null, enviados: 40, cliques: 9, taxa_clique: 22.5, vendas: 4, receita: 188, amostra_pequena: true }],
      botoes: [{ template: 'eb_quebra_1', variante: 'A', gatilho: 'falar', toques: 22, pessoas: 22 }, { template: 'eb_quebra_1', variante: 'A', gatilho: 'sair', toques: 5, pessoas: 5 }, { template: 'eb_pix_pendente', variante: null, gatilho: 'pago', toques: 14, pessoas: 14 }],
      objecoes: [{ objecao: 'preco', origem_regua: 'lead', variante: 'A', pessoas: 18, toques: 18, cliques: 9, pct_clique: 50, vendas: 3, receita: 70.5, amostra_pequena: true },
        { objecao: 'funciona', origem_regua: 'lead', variante: 'A', pessoas: 7, toques: 7, cliques: 2, pct_clique: 28.6, vendas: 0, receita: 0, amostra_pequena: true }],
      nao_escolheu: { falaram: 40, escolheram: 25, nao_escolheram: 11, em_aberto: 4 },
      captura: [{ braco: 'quiz', visitantes: 920, iniciaram: 610, deixaram_contato: 330, viram_resultado: 360, foram_ao_checkout: 120, compradores: 41, pedidos: 52, receita_7d: 2100, receita_por_visitante_7d: 2.28, amostra_pequena: true },
        { braco: 'compra', visitantes: 910, iniciaram: 640, deixaram_contato: 70, viram_resultado: 520, foram_ao_checkout: 130, compradores: 44, pedidos: 55, receita_7d: 2230, receita_por_visitante_7d: 2.45, amostra_pequena: true }],
      numero: { quality_rating: 'GREEN', messaging_limit: 'TIER_250', status: 'CONNECTED', lido_em: new Date().toISOString() },
      supressoes: [{ motivo: 'optout', n: 7 }, { motivo: 'sem_whatsapp', n: 12 }], falhas: [{ erro: '131026', n: 12 }, { erro: '131042', n: 1 }] },
    cliente: { pessoa: { nome: 'Ana Souza', email: 'ana@exemplo.com', telefone: '5511999990000', dor_principal: 'praia', dores: ['praia', 'roupa'], bruto: 61.9, produtos_pagos: ['front', 'cha'], reembolsos: 0, ft_source: 'FB', ft_content: 'praia-v3|120', angle: 'praia', arm: '47' },
      quiz: [{ respostas: { idade: '35-44', horas: '6-8', biquini: 'canga', desejo: ['canga', 'jeans'] } }], pedidos: [{ order_id: 'abc', produto: 'front', offer_type: 'main', status: 'paid', metodo: 'pix', valor_venda: 47, criado_em: new Date().toISOString(), pago_em: new Date().toISOString() }],
      abandonos: [], formularios: [], jornada: [{ ts: new Date().toISOString(), evento: 'quiz_complete', pagina: 'quiz', props: { dor: 'praia' } }] },
  };
  return Promise.resolve(D[q]);
}
