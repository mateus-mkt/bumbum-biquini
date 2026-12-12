/* Página de oferta pós-quiz: resultado + mini VSL 2 + página de vendas que abre no pitch. */
import { dores } from './dor.js';
import { provasStrip, alunasLine } from './provas.js';
import { CONFIG } from './config.js';
import { initTracking, track } from './track.js';
import { mountPlayer } from './player.js';
import { goCheckout, finalPrice } from './checkout.js';
import { armBackRedirect } from './backredirect.js';
import { decorate } from './attribution.js';
import { brl, price } from './ab.js';
import { LABELS } from './quiz-data.js';
import { $, $$, applyFlags, fillPrices, footer, vagas, turmaFim, turmaLabel, countdown, answers, nome } from './ui.js';

applyFlags();
initTracking('oferta');
const ans = answers();

/* personalização */
$$('.nm').forEach(e => { e.textContent = nome(); });
$$('.nm-up').forEach(e => { e.textContent = nome().toUpperCase(); });
const FAIXA = { '25-29': '25 a 29 anos', '30-34': '30 a 34 anos', '35-39': '35 a 39 anos', '40-45': '40 a 45 anos', '46+': '46 anos ou mais' };
if (FAIXA[ans.r.idade]) $('#faixa').textContent = FAIXA[ans.r.idade];
const h = LABELS.horas[ans.r.horas], esc = LABELS.escada[ans.r.escada];
if (h || esc) $('#diag').innerHTML = `Você passa <b>${h || 'horas demais'}</b> sentada por dia e ${esc ? '<b>' + esc + '</b>' : 'sente a coxa trabalhar no lugar do bumbum'}. O seu bumbum desligou, e o agachamento foi todo pra coxa.`;

/* dor principal (respostas do quiz) → frases do resultado */
const DOR = dores(ans.r);
$('#dor').innerHTML = DOR.slice(0, 2).map(d => `<li>${d.chega}</li>`).join('');
$('#prova-h').innerHTML = DOR[0].prova;
$('#tl-21').innerHTML = DOR[0].dia21;

/* preços, ancoragem, bônus */
fillPrices();
$('#val-app').textContent = brl(CONFIG.appValue);
$('#bonus-list').innerHTML = CONFIG.bonus.map((b, i) => `
  <div class="item"><span class="ico pend-inline" data-pend="${b.pend}">🎁</span><div><b>Bônus ${i + 1}: ${b.name}</b><p>${b.desc}</p></div><span class="vals"><s>${brl(b.value)}</s><em>GRÁTIS</em></span></div>`).join('');
if (CONFIG.ancoragem.academiaMes) { $('#gym-v').textContent = brl(CONFIG.ancoragem.academiaMes); $('#gym').classList.remove('pend-inline'); }
const A = CONFIG.ancoragem;
[['#tr-gym', A.academiaMes, '/mês'], ['#tr-creme', A.creme, ''], ['#tr-clin', A.clinica, '']].forEach(([sel, val, suf]) => {
  if (val) { $(sel).textContent = brl(val) + suf; $(sel).classList.toggle('pend-inline', false); }
});
if (CONFIG.satisfacao) { $('#satisf').textContent = `${CONFIG.satisfacao}% das alunas do beta sentiram o bumbum trabalhar na primeira semana`; $('#satisf').classList.remove('pend-inline', 'muted'); }
$('#foot').innerHTML = footer();

/* urgência real: data da turma + vagas (config) */
const v = vagas();
$('#turma-d').textContent = turmaLabel();
$$('.turma-l').forEach(e => { e.textContent = turmaLabel(); });
const paintVagas = n => { $('#vagas').textContent = n; $$('.vg').forEach(e => { e.textContent = n; }); };
paintVagas(v);
if (CONFIG.turma.vagasDia) setInterval(() => paintVagas(vagas()), 30000);   // cai ao vivo com a página aberta
countdown($('#cd'), turmaFim().getTime());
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
  /* viu o preço → 1º "voltar": pop-up 50% na própria página; 2º "voltar": página /saida */
  armBackRedirect('oferta', () => {
    if (!popShown) { openExitPop(); return; }
    location.href = decorate('/saida/');
    return false;
  });
}

/* pop-up de saída (estilo Marina) */
let popShown = false;
const pop = $('#exit-pop');
const halfValue = finalPrice('front', CONFIG.coupons.metade.code);
$('#pop-half').textContent = brl(halfValue);
function openExitPop() {
  popShown = true;
  pop.classList.toggle('hidden', false);
  track('exit_offer_view', { where: 'popup', coupon: CONFIG.coupons.metade.code, value: halfValue });
}
const closePop = () => { pop.classList.toggle('hidden', true); track('exit_offer_decline', { where: 'popup' }); };
$('#exit-x').onclick = closePop;
$('#exit-no').onclick = closePop;
$('#exit-yes').onclick = () => goCheckout('front', { coupon: CONFIG.coupons.metade.code, source: 'popup_saida', eventName: 'exit_offer_click' });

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
/* Prova social: topo (só fotos reais, sempre visível) + bloco de prova (6 slots; vazios = PENDENTE #7) */
$('#hero-provas').innerHTML = provasStrip({ place: 'hero', badge: true });
$('#provas-full').innerHTML = alunasLine() + provasStrip({ place: 'full', fill: 2 });
$('#pre-preco-provas').innerHTML = `<h3 class="center">${DOR[0].preco}</h3>${provasStrip({ place: 'prepreco', badge: true })}`;

track('offer_view', { product: 'front', value: price('front'), dor: DOR[0].key, dores: DOR.map(d => d.key) });

/* dev: ?reveal=1 abre direto */
if (new URLSearchParams(location.search).has('reveal')) reveal('param');
