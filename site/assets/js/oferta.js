/* Página de oferta pós-quiz: resultado + mini VSL 2 + página de vendas que abre no pitch. */
import { CONFIG } from './config.js';
import { initTracking, track } from './track.js';
import { mountPlayer } from './player.js';
import { goCheckout } from './checkout.js';
import { armBackRedirect } from './backredirect.js';
import { decorate } from './attribution.js';
import { brl, price } from './ab.js';
import { LABELS } from './quiz-data.js';
import { $, $$, applyFlags, fillPrices, footer, vagas, turmaDate, fmtDate, countdown, answers, nome } from './ui.js';

applyFlags();
initTracking('oferta');
const ans = answers();

/* personalização */
$$('.nm').forEach(e => { e.textContent = nome(); });
const h = LABELS.horas[ans.r.horas], esc = LABELS.escada[ans.r.escada];
if (h || esc) $('#diag').innerHTML = `Você passa <b>${h || 'horas demais'}</b> sentada por dia e ${esc ? '<b>' + esc + '</b>' : 'sente a coxa trabalhar no lugar do bumbum'}. O seu bumbum desligou, e o agachamento foi todo pra coxa.`;

/* preços, ancoragem, bônus */
fillPrices();
$('#val-app').textContent = brl(CONFIG.appValue);
$('#bonus-list').innerHTML = CONFIG.bonus.map((b, i) => `
  <div class="item"><span class="ico pend-inline" data-pend="${b.pend}">🎁</span><div><b>Bônus ${i + 1}: ${b.name}</b><p>${b.desc}</p></div><span class="vals"><s>${brl(b.value)}</s><em>GRÁTIS</em></span></div>`).join('');
if (CONFIG.ancoragem.academiaMes) { $('#gym-v').textContent = brl(CONFIG.ancoragem.academiaMes); $('#gym').classList.remove('pend-inline'); }
if (CONFIG.satisfacao) { $('#satisf').textContent = `${CONFIG.satisfacao}% das alunas do beta sentiram o bumbum trabalhar na primeira semana`; $('#satisf').classList.remove('pend-inline', 'muted'); }
$('#foot').innerHTML = footer();

/* urgência real: data da turma + vagas (config) */
const v = vagas();
$('#turma-d').textContent = fmtDate(turmaDate());
$('#vagas').textContent = v;
$$('.vg').forEach(e => { e.textContent = v; });
countdown($('#cd'), turmaDate().getTime());
if (v <= 0) {
  $$('.cta').forEach(e => e.classList.add('hidden'));
  $('#closed').classList.remove('hidden');
  $('#urg').textContent = 'Vagas desta turma encerradas';
}

/* CTAs → checkout */
$$('.cta').forEach(a => a.addEventListener('click', e => { e.preventDefault(); goCheckout('front', { source: 'oferta_' + a.dataset.src }); }));

/* revelar página no pitch (VTurb: abrir a página inteira, não só o botão) */
let revealed = false;
function reveal(reason) {
  if (revealed) return;
  revealed = true;
  $('#cta-top').classList.remove('hidden');
  $('#wait').classList.add('hidden');
  $('#sales').classList.remove('hidden');
  $('#sticky').classList.toggle('hidden', v <= 0);
  track('offer_reveal', { reason });
  /* viu o preço → voltar leva pra saída com 50% */
  armBackRedirect('oferta', () => { location.href = decorate('/saida/'); return false; });
}

/* pausou a mini VSL 2 → miniatura com 20% */
let d20shown = false;
const d20 = $('#disc20');
mountPlayer($('#pl'), 'vsl2', {
  label: 'Mini VSL 2 · só a oferta (1–2 min, 9:16)',
  onPitch: () => reveal('pitch'),
  onEnd: () => reveal('end'),
  onPause: () => {
    if (revealed && v > 0) { d20.classList.remove('hidden'); if (!d20shown) { d20shown = true; track('discount20_view'); } }
  },
  onPlay: () => d20.classList.add('hidden'),
});
d20.addEventListener('click', e => { e.stopPropagation(); goCheckout('front', { coupon: CONFIG.coupons.vinte.code, source: 'pause20', eventName: 'discount20_click' }); });

/* ViewContent: resultado/oferta vista */
track('offer_view', { product: 'front', value: price('front') });

/* dev: ?reveal=1 abre direto */
if (new URLSearchParams(location.search).has('reveal')) reveal('param');
