/* App Efeito Biquíni (PWA): tudo num lugar só.
   Abas: Hoje (ritual) · Resultado · Bônus · Mais (Acelerador, Lista, Barriga no dia 21). */
import { CONFIG } from './config.js';
import { initTracking, track } from './track.js';
import { mountPlayer } from './player.js';
import { goCheckout } from './checkout.js';
import { store } from './attribution.js';
import { brl, price } from './ab.js';
import { has, grant, entitlements, dayOfRitual } from './entitlements.js';
import { fireBrowserPurchases } from './purchase.js';
import { LABELS } from './quiz-data.js';
import { BONUS, OFFERS, SAFETY } from './bonus-content.js';
import { $, $$, applyFlags, answers, nome } from './ui.js';

applyFlags();
initTracking('app');
fireBrowserPurchases();

/* teste: ?unlock=acelerador,lista libera abas */
const unlock = new URLSearchParams(location.search).get('unlock');
if (unlock) unlock.split(',').forEach(p => CONFIG.products[p] && grant(p, { method: 'test' }));
if (!has('front')) $('#demo').classList.remove('hidden');

const DAY = Math.min(dayOfRitual(), 99);
const nm = nome();
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
$('#day-pill').textContent = DAY > 21 ? `Dia ${DAY} · fase 2` : `Dia ${DAY} de 21`;
track('app_open', { day: DAY, products: Object.keys(entitlements().products) });

const ritual = () => store.get('eb_ritual') || { days: {} };
const PROMISE = d => d <= 3 ? 'No dia 3, repara na escada: você vai sentir o bumbum trabalhar pela primeira vez.'
  : d <= 7 ? 'Semana 1: a calça jeans começa a vestir diferente atrás.'
  : d <= 14 ? 'Semana 2: a legging e o short param de sobrar atrás.'
  : d <= 21 ? 'Dia 21: você para de esconder o bumbum.' : 'Você chegou. Agora é manter, todo dia.';

/* ---------------- views ---------------- */
const VIEWS = {
  hoje() {
    const r = ritual();
    const doneToday = !!r.days[DAY];
    const streak = (() => { let s = 0; for (let d = DAY - (doneToday ? 0 : 1); d >= 1 && r.days[d]; d--) s++; return s; })();
    const dots = Array.from({ length: 21 }, (_, i) => `<i class="${r.days[i + 1] ? 'ok' : ''}${i + 1 === DAY ? ' now' : ''}"></i>`).join('');
    return `
      <h2>Bom dia, ${esc(nm)}. <mark>7 minutos</mark> antes de levantar.</h2>
      <p class="muted">${PROMISE(DAY)}</p>
      <div class="dots">${dots}</div>
      <p class="small"><b>🔥 ${streak} ${streak === 1 ? 'dia' : 'dias'} seguidos</b> · ${Object.keys(r.days).length}/21 rituais feitos</p>
      <div id="rp"></div>
      <button class="btn ${doneToday ? 'done' : ''}" id="done">${doneToday ? '✓ Ritual de hoje feito!' : 'FIZ MEU RITUAL DE HOJE ✓'}</button>
      <p class="safety">⚠️ ${SAFETY}</p>`;
  },
  resultado() {
    const a = answers().r || {};
    const row = (k, v) => v ? `<div class="res-row"><span>${k}</span><b>${esc(v)}</b></div>` : '';
    const desejo = (a.desejo || []).length ? `${a.desejo.length} objetivo(s)` : '';
    return `
      <div class="eyebrow">Resultado do seu teste</div>
      <h2>${esc(nm)}, seu bumbum está <span class="red">ADORMECIDO.</span></h2>
      <div class="card">
        ${row('Horas sentada por dia', LABELS.horas[a.horas])}
        ${row('Na escada', LABELS.escada[a.escada])}
        ${row('Formato hoje', LABELS.formato[a.formato])}
        ${row('O que você quer', desejo)}
        ${!a.horas ? '<p class="small muted">Faça o teste pra ver o seu resultado completo.</p>' : ''}
      </div>
      <h3 style="margin-top:20px">O que acontece quando ele acorda</h3>
      <ol class="tl-app">
        <li><b>Dia 3</b> Você sente o bumbum trabalhar subindo a escada.</li>
        <li><b>Semana 1</b> A calça jeans veste diferente atrás.</li>
        <li><b>Semana 2</b> Legging e short param de sobrar atrás.</li>
        <li><b>Dia 21</b> Você para de esconder o bumbum.</li>
      </ol>`;
  },
  bonus() {
    return `<div class="eyebrow">Seus bônus</div><h2>Use hoje. Funciona <mark>na hora</mark>.</h2>
      ${Object.entries(BONUS).map(([k, b], i) => `
        <a class="tile" href="#bonus/${k}"><span class="pend tile-img" data-pend="11"><span class="pend-tag">#11</span></span>
          <div><small>BÔNUS ${i + 1}</small><b>${b.title}</b><p>${b.hook.split('. ')[0]}.</p></div></a>`).join('')}`;
  },
  bonusDetail(key) {
    const b = BONUS[key];
    if (!b) return VIEWS.bonus();
    track('app_bonus_view', { bonus: key });
    const body = b.table
      ? `<div class="btable">${b.table.map(r => `<div class="brow"><h4>${r.f}</h4><p>✅ ${r.yes}</p><p>❌ ${r.no}</p></div>`).join('')}</div>`
      : b.items.map(it => `<div class="card step"><h3>${it.t}</h3><p>${it.how}</p><p class="err">${it.err}</p></div>`).join('');
    return `<a class="back" href="#bonus">← Bônus</a><h2>${b.title}</h2><p class="lead">${b.hook}</p>${body}
      <div class="tip">💡 ${b.tip}</div><p class="safety">⚠️ ${SAFETY}</p>`;
  },
  mais() {
    const cards = [];
    const owned = p => has(p);
    if (owned('acelerador')) cards.push(ownedCard('acelerador'));
    else cards.push(lockedCard('acelerador'));
    if (!owned('acelerador')) cards.push(owned('lista') ? ownedCard('lista') : lockedCard('lista'));
    cards.push(owned('barriga') ? ownedCard('barriga') : (DAY >= 21 ? lockedCard('barriga') : teaserBarriga()));
    return `<div class="eyebrow">Próximos passos</div><h2>Seu bumbum acordou. <mark>E agora?</mark></h2>${cards.join('')}`;
  },
};

function lockedCard(p) {
  const o = OFFERS[p];
  return `<div class="card offer-card">
    <div class="lock">🔒 ${o.title}</div>
    <p class="shout-s">${o.shout}</p>
    <p>${o.text}</p>
    <p class="price-s"><b>${brl(price(p))}</b> · nova aba no seu app, na hora</p>
    <button class="btn pulse" data-buy="${p}">${o.cta}</button></div>`;
}
function ownedCard(p) {
  return `<div class="card"><div class="lock open">✅ ${OFFERS[p].title}</div>
    <div class="pend pend-box" data-pend="34"><span class="pend-tag">PENDENTE #34/#35 — conteúdo de ${OFFERS[p].title}</span>conteúdo liberado aqui</div></div>`;
}
function teaserBarriga() {
  return `<div class="card offer-card dim"><div class="lock">🔒 ${OFFERS.barriga.title}</div>
    <p>Libera no <b>dia 21</b> do seu ritual. Faltam <b>${21 - DAY}</b> dias.</p>
    <p class="small muted">Primeiro o bumbum. Depois a barriga.</p></div>`;
}

/* ---------------- roteador ---------------- */
function render() {
  const [tab, sub] = (location.hash.replace('#', '') || 'hoje').split('/');
  const v = $('#view');
  v.innerHTML = tab === 'bonus' && sub ? VIEWS.bonusDetail(sub) : (VIEWS[tab] || VIEWS.hoje)();
  $$('#tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  window.scrollTo(0, 0);
  track('app_tab_view', { tab, sub: sub || null, day: DAY });
  if (tab === 'hoje' || !VIEWS[tab]) bindHoje();
  $$('[data-buy]', v).forEach(b => b.addEventListener('click', () => {
    track('app_locked_cta', { product: b.dataset.buy, day: DAY });
    goCheckout(b.dataset.buy, { source: 'app_' + b.dataset.buy });
  }));
}
function bindHoje() {
  if (!$('#rp')) return;
  mountPlayer($('#rp'), 'ritual', { label: 'Vídeo do ritual de 7 min (9:16)', onPlay: () => track('ritual_play', { day: DAY }) });
  $('#done').addEventListener('click', () => {
    const r = ritual();
    if (r.days[DAY]) return;
    r.days[DAY] = new Date().toISOString();
    store.set('eb_ritual', r);
    track('ritual_complete', { day: DAY, total: Object.keys(r.days).length });
    render();
  });
}
$$('#tabbar button').forEach(b => b.addEventListener('click', () => { location.hash = b.dataset.tab; }));
addEventListener('hashchange', render);
render();

/* PWA: instala offline-first simples */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => {});
