/* App Efeito Biquíni (PWA). Abas: Hoje (ritual guiado) · Prato (Acelerador/Lista) · Bônus · Barriga · Perfil.
   Estratégia (Ouro VTurb): low ticket é ~80% Pix, e Pix mata o upsell one-click → a ascensão acontece DENTRO do app:
   abas trancadas visíveis, banner por dia do ritual (nada nos dias 1–2: primeiro a vitória), página de oferta in-app
   que abre parabenizando o progresso e mostra o próximo problema (loop: bumbum acorda → prato enche → barriga). */
import { CONFIG } from './config.js';
import { initTracking, track, outbox } from './track.js';
import { goCheckout } from './checkout.js';
import { store } from './attribution.js';
import { postJSON } from './outbox.js';
import { brl, price } from './ab.js';
import { has, grant, entitlements, dayOfRitual, syncAccess } from './entitlements.js';
import { fireBrowserPurchases } from './purchase.js';
import { LABELS } from './quiz-data.js';
import { BONUS, OFFERS } from './bonus-content.js';
import { dores } from './dor.js';
import { provasStrip } from './provas.js';
import { RITUAL, RITUAL_TOTAL, semana, INTENSIDADE } from './ritual-data.js';
import { poseSVG } from './ritual-svg.js';
import { openRitual } from './ritual-player.js';
import { diaDe, CHECKINS, lembreteICS } from './jornada.js';
import * as AC from './produtos/acelerador.js';
import * as LI from './produtos/lista.js';
import * as BA from './produtos/barriga.js';
import { $, $$, applyFlags, answers, nome } from './ui.js';

applyFlags();
initTracking('app');
fireBrowserPurchases();

/* teste: ?unlock=acelerador,lista libera abas */
const unlock = new URLSearchParams(location.search).get('unlock');
if (unlock) unlock.split(',').forEach(p => CONFIG.products[p] && grant(p, { method: 'test' }));
const access = await syncAccess();
if (access.ok) track('app_token_access', { source: access.source });
if (!has('front')) $('#demo').classList.remove('hidden');

const DAY = Math.min(dayOfRitual(), 999);
const SEM = semana(DAY);
const nm = nome();
const A = answers().r || {};
const DOR = dores(A)[0];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const map = k => store.get(k) || {};
const setIn = (k, key, v) => { const m = map(k); if (v) m[key] = v; else delete m[key]; store.set(k, m); };
const fmtMin = s => `${Math.round(s / 60)} min`;
$('#day-pill').textContent = DAY > 21 ? `Dia ${DAY} · fase 2` : `Dia ${DAY} de 21`;
track('app_open', { day: DAY, products: Object.keys(entitlements().products), dor: DOR.key });

const ritual = () => store.get('eb_ritual') || { days: {} };
const PROMISE = d => d < 3 ? 'No dia 3, repara na escada: você vai sentir o bumbum trabalhar pela primeira vez.'
  : d <= 7 ? 'Semana 1: a calça jeans começa a vestir diferente atrás.'
  : d <= 14 ? 'Semana 2: a legging e o short param de sobrar atrás.'
  : d <= 21 ? 'Dia 21: você para de esconder o bumbum.' : 'Você chegou. Agora é manter, todo dia, antes de levantar.';
const streak = () => {
  const r = ritual(); let s = 0;
  for (let d = DAY - (r.days[DAY] ? 0 : 1); d >= 1 && r.days[d]; d--) s++;
  return s;
};
const ck = (store_, key, label, cls = '') => `<label class="ck ${cls}"><input type="checkbox" data-ck="${store_}|${esc(key)}" ${map(store_)[key] ? 'checked' : ''}><span>${label}</span></label>`;
const sub = (base, items, cur) => `<nav class="subtabs">${items.map(([k, l]) => `<a href="#${base}/${k}" class="${k === cur ? 'on' : ''}">${l}</a>`).join('')}</nav>`;

/* ---------------- ascensão (banner por dia) ---------------- */
function ascensao() {
  let p = null, big = false, line = '';
  if (DAY >= 21 && !has('barriga')) { p = 'barriga'; big = true; line = 'Dia 21: o bumbum acordou. Agora é a barriga.'; }
  else if (!has('acelerador') && !has('lista') && DAY >= 10) { p = 'lista'; line = `O essencial pra o bumbum encher, por ${brl(price('lista'))}.`; }
  else if (!has('acelerador') && !has('lista') && DAY >= 3) { p = 'acelerador'; big = DAY >= 7; line = DAY >= 7 ? 'Sentiu o bumbum acordar? Agora é ENCHER.' : 'Seu bumbum está acordando. Sem o prato certo, ele fica vazio.'; }
  else if (has('lista') && !has('acelerador') && DAY >= 5) { p = 'acelerador'; line = 'Falta o cardápio pronto de 21 dias + 10 receitas.'; }
  else if (DAY >= 14 && !has('barriga')) return `<a class="asc dim" href="#barriga"><span>🔒</span><div><b>Barriga de Biquíni</b><small>Libera no dia 21. Faltam ${21 - DAY} dias.</small></div><i>→</i></a>`;
  if (!p) return '';
  track('app_ascension_view', { product: p, day: DAY });
  return `<a class="asc ${big ? 'big' : ''}" href="#oferta/${p}" data-asc="${p}"><span>${OFFERS[p].ico}</span><div><b>${OFFERS[p].shout}</b><small>${line}</small></div><i>→</i></a>`;
}

/* ---------------- views ---------------- */
const VIEWS = {
  hoje() {
    const r = ritual();
    const doneToday = !!r.days[DAY];
    const dj = diaDe(DAY, DOR.key);
    const s = streak();
    const dots = Array.from({ length: 21 }, (_, i) => `<i class="${r.days[i + 1] ? 'ok' : ''}${i + 1 === DAY ? ' now' : ''}"></i>`).join('');
    const ci = CHECKINS[DAY] && !map('eb_checkin')[DAY] ? checkinCard(DAY) : '';
    const lemb = store.get('eb_lembrete');
    return `
      <h2>${doneToday ? `Feito, ${esc(nm)}. <mark>Seu bumbum acordou hoje.</mark>` : `Bom dia, ${esc(nm)}. <mark>Não levanta ainda.</mark>`}</h2>
      <p class="dor-line">${DOR.chega}</p>
      <div class="ritual-card ${doneToday ? 'is-done' : ''}">
        <div class="rc-art">${poseSVG('ponte')}</div>
        <small class="rc-eye">DIA ${DAY > 21 ? DAY : `${DAY} DE 21`} · ${INTENSIDADE[SEM].t.toUpperCase()}</small>
        <b class="rc-title">Ritual de hoje · ${fmtMin(RITUAL_TOTAL)} na cama</b>
        <p class="rc-sub">${INTENSIDADE[SEM].d}</p>
        <button class="btn ${doneToday ? 'done' : 'pulse'} big" id="start">${doneToday ? '↻ Fazer de novo' : '▶ COMEÇAR MEU RITUAL'}</button>
        ${doneToday ? '<p class="small center">✓ Ritual de hoje feito. Amanhã, antes de levantar, tem mais.</p>' : '<button class="link" id="done">Já fiz hoje sem o app ✓</button>'}
        <details class="rc-steps"><summary>Ver os ${RITUAL.length} movimentos</summary><ol>${RITUAL.map(p => `<li><b>${p.nome}</b> · ${p.work}s</li>`).join('')}</ol></details>
      </div>
      ${ci}
      <div class="missao card">
        <small>🎯 MISSÃO DE HOJE</small>
        <p>${dj.m}</p>
        ${ck('eb_missao', String(DAY), 'Cumpri a missão')}
      </div>
      <blockquote class="frase">“${dj.f}”</blockquote>
      <div class="dots">${dots}</div>
      <p class="small"><b>🔥 ${s} ${s === 1 ? 'dia' : 'dias'} seguidos</b> · ${Object.keys(r.days).length}/21 rituais feitos</p>
      <p class="muted">${PROMISE(DAY)}</p>
      ${ascensao()}
      ${lemb ? `<p class="small muted center">⏰ Lembrete diário às ${lemb} no seu calendário.</p>` : `<button class="btn ghost" id="lembrete">⏰ Me lembra todo dia antes de levantar</button>`}`;
  },

  prato(sec) {
    if (has('acelerador')) return pratoAcelerador(sec || 'regra');
    if (has('lista')) return pratoLista(sec || 'enche');
    return oferta('acelerador', { alt: 'lista', locked: true });
  },

  bonus() {
    return `<div class="eyebrow">Seus bônus</div><h2>Use hoje. Funciona <mark>na hora</mark>.</h2>
      ${Object.entries(BONUS).map(([k, b], i) => {
        const n = (b.items || b.table).length, feitos = Object.keys(map('eb_bonus')).filter(x => x.startsWith(k + '-')).length;
        return `<a class="tile" href="#bonus/${k}"><span class="tile-img cover-${k}">${['📸', '🚶‍♀️', '👙'][i]}</span>
          <div><small>BÔNUS ${i + 1}</small><b>${b.title}</b><p>${b.hook.split('. ')[0]}.</p>${b.items ? `<span class="tile-prog">${feitos}/${n} feitos</span>` : ''}</div></a>`;
      }).join('')}`;
  },
  bonusDetail(key) {
    const b = BONUS[key];
    if (!b) return VIEWS.bonus();
    track('app_bonus_view', { bonus: key });
    const body = b.table
      ? `<div class="btable">${b.table.map(r => `<div class="brow ${A.formato && LABELS.formato[A.formato] && r.f.toLowerCase().includes(LABELS.formato[A.formato].replace(/"/g, '').split(' ')[0]) ? 'mine' : ''}"><h4>${r.f}</h4><p>✅ ${r.yes}</p><p>❌ ${r.no}</p></div>`).join('')}</div>`
      : b.items.map((it, i) => `<div class="card step"><h3>${it.t}</h3><p>${it.how}</p><p class="err">${it.err}</p>${ck('eb_bonus', `${key}-${i}`, key === 'rua' ? 'Fiz hoje' : 'Treinei')}</div>`).join('');
    return `<a class="back" href="#bonus">← Bônus</a><h2>${b.title}</h2><p class="lead">${b.hook}</p>${body}
      <div class="tip">💡 ${b.tip}</div>`;
  },

  barriga(sec) {
    if (has('barriga')) return barrigaOwned(sec || 'hoje');
    if (DAY >= 21) return oferta('barriga', { locked: true });
    return `<div class="eyebrow">🔒 Libera no dia 21</div>
      <h2>Primeiro o bumbum. <mark>Depois a barriga.</mark></h2>
      <div class="card offer-card dim">
        <div class="lock">🔒 ${OFFERS.barriga.title}</div>
        <p>Faltam <b>${21 - DAY} ${21 - DAY === 1 ? 'dia' : 'dias'}</b>. Quando o seu bumbum acordar, o próximo incômodo da praia é a barriga estufada. E ela é, em boa parte, inchaço.</p>
        <ul class="checks blur">${OFFERS.barriga.itens.map(i => `<li>${i}</li>`).join('')}</ul>
        <a class="link" href="#oferta/barriga">Não quero esperar: liberar agora →</a>
      </div>`;
  },

  perfil() {
    const row = (k, v) => v ? `<div class="res-row"><span>${k}</span><b>${esc(v)}</b></div>` : '';
    const r = ritual(), cks = map('eb_checkin');
    const cal = Array.from({ length: 21 }, (_, i) => {
      const d = i + 1, c = cks[d];
      return `<div class="cal-d ${r.days[d] ? 'ok' : ''} ${d === DAY ? 'now' : ''}"><b>${d}</b>${CHECKINS[d] ? `<span>${c ? '💬' : '❓'}</span>` : ''}</div>`;
    }).join('');
    const prods = ['front', 'acelerador', 'lista', 'barriga'].map(p => has(p)
      ? `<li>✅ ${CONFIG.products[p].name}</li>`
      : `<li>🔒 ${CONFIG.products[p].name} ${p === 'front' ? '' : `<a href="#oferta/${p}">liberar →</a>`}</li>`).join('');
    const e = CONFIG.empresa;
    return `
      <div class="eyebrow">Resultado do seu teste</div>
      <h2>${esc(nm)}, seu bumbum estava <span class="red">ADORMECIDO.</span></h2>
      <div class="card">
        ${row('Horas sentada por dia', LABELS.horas[A.horas])}
        ${row('Na escada', LABELS.escada[A.escada])}
        ${row('Formato', LABELS.formato[A.formato])}
        ${row('O que mais te incomoda', DOR.chega.replace(/<[^>]+>/g, '').replace(/^Chega de /, '').replace(/\.$/, ''))}
        ${!A.horas ? '<p class="small muted">Faça o teste pra ver o seu resultado completo.</p>' : ''}
      </div>
      <h3 style="margin-top:20px">O que acontece quando ele acorda</h3>
      <ol class="tl-app">
        <li><b>Dia 3</b> Você sente o bumbum trabalhar subindo a escada.</li>
        <li><b>Semana 1</b> A calça jeans veste diferente atrás.</li>
        <li><b>Semana 2</b> Legging e short param de sobrar atrás.</li>
        <li><b>Dia 21</b> ${DOR.dia21}</li>
      </ol>
      <h3>Seus 21 dias</h3>
      <div class="cal">${cal}</div>
      <p class="small muted">💬 = check-in respondido · ❓ = check-in do dia</p>
      <button class="btn ghost" id="lembrete">⏰ ${store.get('eb_lembrete') ? 'Refazer lembrete' : 'Me lembra todo dia antes de levantar'}</button>
      <h3>Seus produtos</h3><ul class="prods">${prods}</ul>
      <h3>Precisa de ajuda?</h3>
      <p class="small">${e.whatsapp ? `<a href="https://wa.me/${e.whatsapp}">WhatsApp do suporte</a> · ` : ''}<a href="mailto:${e.email}">${e.email}</a></p>`;
  },
};

/* ---------------- Prato: Acelerador ---------------- */
function pratoAcelerador(sec) {
  const tabs = [['regra', 'Regra'], ['cardapio', 'Cardápio'], ['compras', 'Compras'], ['receitas', '🎁 Receitas'], ['trocas', 'Trocas']];
  const head = `<div class="eyebrow">✅ Acelerador Bumbum Cheio</div><h2>O ritual acorda. <mark>O prato enche.</mark></h2>${sub('prato', tabs, sec)}`;
  const today = Math.min(Math.max(DAY, 1), 21);
  if (sec === 'cardapio') {
    return head + `<p class="small">Hoje é o seu <b>dia ${today}</b>. Ele já está aberto.</p>` + AC.CARDAPIO.slice(1).map((d, i) => `
      <details class="dia ${i + 1 === today ? 'today' : ''}" ${i + 1 === today ? 'open' : ''}><summary>Dia ${i + 1}${i + 1 === today ? ' · HOJE' : ''}${(i + 1) % 7 === 1 ? ` <em>semana ${Math.ceil((i + 1) / 7)}</em>` : ''}</summary>
        ${AC.REFEICOES.map(([k, l]) => `<div class="refeicao"><span>${l}</span><p>${d[k]}</p></div>`).join('')}</details>`).join('');
  }
  if (sec === 'compras') return head + comprasHTML(AC.COMPRAS, Math.min(semana(today), 3));
  if (sec === 'receitas') return head + `<div class="tip">🎁 Presente do Acelerador: 10 receitas rápidas que enchem o bumbum.</div>` + AC.RECEITAS.map(r => `
      <details class="card receita"><summary><b>${r.t}</b></summary><p><b>Vai:</b> ${r.i}</p><p>${r.m}</p></details>`).join('');
  if (sec === 'trocas') return head + `<p>Não gosta ou não achou? Troca por qualquer item da mesma linha.</p><div class="btable">${AC.TROCAS.map(([a, b]) => `<div class="brow"><h4>${a}</h4><p>${b}</p></div>`).join('')}</div>`;
  return head + pratoRegraHTML() + AC.LEIS.map(l => `<div class="card step"><h3>${l.t}</h3><p>${l.d}</p></div>`).join('');
}
const pratoRegraHTML = () => `<h3>A regra do prato pela mão</h3><p>Sem balança, sem contar nada. A sua mão é do tamanho do seu corpo.</p>
  <div class="mao">${AC.PRATO.map(p => `<div><span>${p.ico}</span><b>${p.t}</b><p>${p.d}</p></div>`).join('')}</div>`;

function comprasHTML(lists, open) {
  const weeks = Object.entries(lists);
  return `<p>Marca o que já está em casa. O que sobrar, vai pro carrinho.</p>` + weeks.map(([w, groups]) => `
    <details class="compras" ${+w === open ? 'open' : ''}><summary>${weeks.length > 1 ? `Semana ${w}` : 'Sua lista'}</summary>
      ${Object.entries(groups).map(([g, items]) => `<h4>${g}</h4>${items.map(it => ck('eb_compras', `${w}|${it}`, it, 'item')).join('')}`).join('')}
      <button class="btn ghost small-btn" data-wa="${w}">📲 Mandar ${weeks.length > 1 ? `a semana ${w}` : 'a lista'} pro meu WhatsApp</button>
    </details>`).join('');
}

/* ---------------- Prato: Lista ---------------- */
function pratoLista(sec) {
  const tabs = [['enche', 'Enche'], ['barriga', 'Corta'], ['compras', 'Compras'], ['cardapio', '🔒 Cardápio']];
  const head = `<div class="eyebrow">✅ Lista Bumbum Cheio</div><h2>O que pôr no prato pra o bumbum <mark>encher</mark>.</h2>${sub('prato', tabs, sec)}`;
  if (sec === 'barriga') return head + `<h3>Vai direto pra barriga: corta hoje</h3>` + LI.BARRIGA.map(([t, d]) => `<div class="brow cut"><h4>❌ ${t}</h4><p>${d}</p></div>`).join('');
  if (sec === 'compras') return head + comprasHTML({ 1: LI.LISTA_BASE }, 1);
  if (sec === 'cardapio') {
    return head + `<div class="locked-preview">${AC.CARDAPIO.slice(1, 4).map((d, i) => `<div class="dia fake"><b>Dia ${i + 1}</b>${AC.REFEICOES.map(([k, l]) => `<p>${l}: ${d[k]}</p>`).join('')}</div>`).join('')}
      <div class="lp-over"><b>🔒 O cardápio pronto de 21 dias + 10 receitas estão no Acelerador.</b><a class="btn pulse" href="#oferta/acelerador">VER O ACELERADOR →</a></div></div>`;
  }
  return head + pratoRegraHTML() + Object.entries(LI.ENCHE).map(([g, items]) => `<div class="card step"><h3>${g}</h3><ul class="checks">${items.map(i => `<li>${i}</li>`).join('')}</ul></div>`).join('');
}

/* ---------------- Barriga (dono) ---------------- */
function barrigaDay() {
  let st = store.get('eb_barriga_start');
  if (!st) { st = new Date().toISOString(); store.set('eb_barriga_start', st); }
  const a = new Date(st); a.setHours(0, 0, 0, 0);
  const b = new Date(); b.setHours(0, 0, 0, 0);
  return Math.round((b - a) / 864e5) + 1;
}
function barrigaOwned(sec) {
  const tabs = [['hoje', 'Hoje'], ['como', 'Como'], ['listas', 'Estufa × Desincha'], ['cardapio', 'Cardápio']];
  const bd = barrigaDay(), d = Math.min(bd, 14);
  const head = `<div class="eyebrow">✅ Barriga de Biquíni</div><h2>${bd > 14 ? 'Barriga desinchada. <mark>Agora é manter.</mark>' : `Dia ${d} de 14: <mark>desinchar</mark>.`}</h2>${sub('barriga', tabs, sec)}`;
  if (sec === 'como') return head + `<h3>${BA.CAUSA.h}</h3>${BA.CAUSA.p.map(p => `<p>${p}</p>`).join('')}` + BA.REGRAS.map(r => `<div class="card step"><h3>${r.t}</h3><p>${r.d}</p></div>`).join('') + respiracaoHTML();
  if (sec === 'listas') return head + `<div class="two"><div class="brow cut"><h4>❌ Estufa</h4><ul>${BA.ESTUFA.map(i => `<li>${i}</li>`).join('')}</ul></div><div class="brow mine"><h4>✅ Desincha</h4><ul>${BA.DESINCHA.map(i => `<li>${i}</li>`).join('')}</ul></div></div>`;
  if (sec === 'cardapio') return head + `<p>3 dias que se repetem. Hoje é o dia <b>${((bd - 1) % 3) + 1}</b>.</p>` + BA.CARDAPIO_DESINCHA.map((c, i) => `
      <details class="dia ${i === (bd - 1) % 3 ? 'today' : ''}" ${i === (bd - 1) % 3 ? 'open' : ''}><summary>Dia ${i + 1}</summary>${AC.REFEICOES.map(([k, l]) => `<div class="refeicao"><span>${l}</span><p>${c[k]}</p></div>`).join('')}</details>`).join('');
  const log = map('eb_barriga');
  const feitos = BA.HABITOS.filter(h => log[`${d}|${h.id}`]).length;
  const dots = Array.from({ length: 14 }, (_, i) => `<i class="${BA.HABITOS.filter(h => log[`${i + 1}|${h.id}`]).length >= 6 ? 'ok' : ''}${i + 1 === d ? ' now' : ''}"></i>`).join('');
  return head + `<p class="tip">💡 ${BA.FOCO[d]}</p>
    <div class="card"><small class="rc-eye">CHECKLIST DE HOJE · ${feitos}/${BA.HABITOS.length}</small>
      ${BA.HABITOS.map(h => ck('eb_barriga', `${d}|${h.id}`, `<b>${h.t}</b><small>${h.d}</small>`, 'hab')).join('')}</div>
    <div class="dots d14">${dots}</div><p class="small muted">Dia completo = 6 dos 8 hábitos.</p>` + respiracaoHTML();
}
const respiracaoHTML = () => `<div class="card step"><h3>🫁 ${BA.RESPIRACAO.t}</h3><ol>${BA.RESPIRACAO.passos.map(p => `<li>${p}</li>`).join('')}</ol></div>`;

/* ---------------- Oferta in-app ---------------- */
function oferta(p, { alt = '', locked = false } = {}) {
  const o = OFFERS[p];
  if (!o) return VIEWS.hoje();
  if (has(p)) { location.hash = p === 'barriga' ? 'barriga' : 'prato'; return ''; }
  track('app_offer_view', { product: p, day: DAY, locked_tab: locked });
  const prod = CONFIG.products[p];
  return `${locked ? '' : '<a class="back" href="#hoje">← Voltar</a>'}
    <div class="eyebrow">${locked ? '🔒 Aba trancada' : 'Só pra quem já está no ritual'}</div>
    <h2 class="shout-s big">${o.shout}</h2>
    <p class="lead"><b>${esc(nm)}, ${o.parabens.charAt(0).toLowerCase() + o.parabens.slice(1)}</b></p>
    <p>${o.text}</p>
    ${provasStrip({ place: 'full' })}
    <div class="card offer-card">
      <div class="lock">${o.ico} ${o.title}</div>
      <ul class="checks">${o.itens.map(i => `<li>${i}</li>`).join('')}</ul>
      <p class="price-s"><b>${brl(price(p))}</b> · ou ${prod.installments}x · libera nova aba no app na hora</p>
      <button class="btn pulse" data-buy="${p}">${o.cta}</button>
      <p class="small center">Garantia de 7 dias. Compra 100% segura.</p>
      ${alt ? `<button class="link" data-buy="${alt}">Prefiro só a ${OFFERS[alt].title}, por ${brl(price(alt))} →</button>` : ''}
    </div>`;
}

/* ---------------- Check-in (prova) ---------------- */
function checkinCard(day) {
  const c = CHECKINS[day];
  return `<form class="card checkin" id="checkin" data-day="${day}">
    <small class="rc-eye">💬 CHECK-IN DO DIA ${day}</small>
    <h3>${c.q}</h3>
    <div class="ci-opts">${c.opts.map(([v, l]) => `<label><input type="radio" name="ci" value="${v}" required><span>${l}</span></label>`).join('')}</div>
    <textarea name="txt" rows="3" placeholder="Conta com as suas palavras (opcional): o que você sentiu, o que mudou na roupa…"></textarea>
    <label class="ck"><input type="checkbox" name="auth"><span>Autorizo usar o meu relato (sem foto e só com o primeiro nome) pra inspirar outras mulheres.</span></label>
    <button class="btn" type="submit">ENVIAR</button>
  </form>`;
}
function bindCheckin(v) {
  const f = $('#checkin', v);
  if (!f) return;
  f.addEventListener('submit', ev => {
    ev.preventDefault();
    const day = +f.dataset.day, fd = new FormData(f);
    const res = { opt: fd.get('ci'), txt: (fd.get('txt') || '').toString().slice(0, 600), auth: !!fd.get('auth'), at: new Date().toISOString() };
    setIn('eb_checkin', day, res);
    const payload = { day, ...res, nome: nm, dor: DOR.key, products: Object.keys(entitlements().products) };
    outbox('relato', payload);
    postJSON(CONFIG.n8n.relato, payload);
    track('checkin_submit', { day, opt: res.opt, auth: res.auth, has_text: !!res.txt });
    f.outerHTML = `<div class="card checkin done"><small class="rc-eye">💬 CHECK-IN DO DIA ${day}</small><h3>${CHECKINS[day].resp[res.opt]}</h3></div>`;
  });
}

/* ---------------- roteador ---------------- */
const TABS = ['hoje', 'prato', 'bonus', 'barriga', 'perfil'];
function render() {
  const [tab, subk] = (location.hash.replace('#', '') || 'hoje').split('/');
  const v = $('#view');
  let html;
  if (tab === 'oferta') html = oferta(subk, { alt: subk === 'acelerador' && !has('lista') ? 'lista' : '' });
  else if (tab === 'bonus' && subk) html = VIEWS.bonusDetail(subk);
  else html = (VIEWS[tab] || VIEWS.hoje)(subk);
  if (!html) return;   // oferta já comprada: redirecionou
  v.innerHTML = html;
  const cur = TABS.includes(tab) ? tab : (tab === 'oferta' ? (subk === 'barriga' ? 'barriga' : 'prato') : 'hoje');
  $$('#tabbar button').forEach(b => {
    b.classList.toggle('on', b.dataset.tab === cur);
    const lockedTab = (b.dataset.tab === 'prato' && !has('acelerador') && !has('lista')) || (b.dataset.tab === 'barriga' && !has('barriga'));
    b.classList.toggle('locked', lockedTab);
  });
  window.scrollTo(0, 0);
  track('app_tab_view', { tab, sub: subk || null, day: DAY });
  bind(v);
}
function bind(v) {
  $('#start', v)?.addEventListener('click', () => openRitual({
    day: DAY, track,
    onComplete: () => { markDone('player'); render(); },
  }));
  $('#done', v)?.addEventListener('click', () => { markDone('manual'); render(); });
  $$('#lembrete', v).forEach(b => b.addEventListener('click', () => {
    const { blob, hora } = lembreteICS(A.acorda);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'ritual-efeito-biquini.ics';
    document.body.appendChild(a); a.click(); a.remove();
    store.set('eb_lembrete', hora);
    track('reminder_add', { hora });
    setTimeout(render, 300);
  }));
  $$('[data-ck]', v).forEach(i => i.addEventListener('change', () => {
    const [k, key] = i.dataset.ck.split(/\|(.+)/);
    setIn(k, key, i.checked ? new Date().toISOString() : null);
    track('app_check', { list: k, item: key, on: i.checked });
  }));
  $$('[data-wa]', v).forEach(b => b.addEventListener('click', () => {
    const w = b.dataset.wa, lists = has('acelerador') ? AC.COMPRAS : { 1: LI.LISTA_BASE };
    const got = map('eb_compras');
    const falta = Object.entries(lists[w]).map(([g, items]) => {
      const f = items.filter(it => !got[`${w}|${it}`]);
      return f.length ? `*${g}*\n${f.map(x => '▫️ ' + x).join('\n')}` : '';
    }).filter(Boolean).join('\n\n');
    track('shopping_list_share', { week: w });
    window.open(`https://wa.me/?text=${encodeURIComponent(`🛒 Lista Bumbum Cheio${Object.keys(lists).length > 1 ? ` · semana ${w}` : ''}\n\n${falta || 'Tudo em casa ✅'}`)}`, '_blank');
  }));
  $$('[data-asc]', v).forEach(a => a.addEventListener('click', () => track('app_ascension_click', { product: a.dataset.asc, day: DAY })));
  $$('[data-buy]', v).forEach(b => b.addEventListener('click', () => {
    track('app_locked_cta', { product: b.dataset.buy, day: DAY });
    goCheckout(b.dataset.buy, { source: 'app_' + b.dataset.buy });
  }));
  bindCheckin(v);
}
function markDone(how) {
  const r = ritual();
  if (r.days[DAY]) return;
  r.days[DAY] = new Date().toISOString();
  store.set('eb_ritual', r);
  track('ritual_complete', { day: DAY, total: Object.keys(r.days).length, how, streak: streak() });
}
$$('#tabbar button').forEach(b => b.addEventListener('click', () => { location.hash = b.dataset.tab; }));
addEventListener('hashchange', render);
render();

/* PWA: offline-first simples */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => {});
