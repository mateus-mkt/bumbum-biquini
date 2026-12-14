/* Página de oferta pós-quiz: resultado + mini VSL 2 (autoplay) + página de vendas aberta de cara. */
import { dores } from './dor.js';
import { provasStrip, alunasLine } from './provas.js';
import { CONFIG } from './config.js';
import { initTracking, track } from './track.js';
import { mountPlayer } from './player.js';
import { goCheckout, finalPrice } from './checkout.js';
import { armExitIntent } from './exit-intent.js';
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
  <div class="item"><img class="ico-img" src="/assets/img/capa-${b.key}-v2.webp" alt="" width="56" height="56" style="border-radius:10px" loading="lazy" decoding="async"><div><b>Bônus ${i + 1}: ${b.name}</b><p>${b.desc}</p></div><span class="vals"><s>${brl(b.value)}</s><em>GRÁTIS</em></span></div>`).join('');
if (CONFIG.ancoragem.academiaMes) { $('#gym-v').textContent = brl(CONFIG.ancoragem.academiaMes); $('#gym').classList.remove('pend-inline'); }
const A = CONFIG.ancoragem;
[['#tr-gym', A.academiaMes, '/mês'], ['#tr-creme', A.creme, ''], ['#tr-clin', A.clinica, '']].forEach(([sel, val, suf]) => {
  if (val) { $(sel).textContent = brl(val) + suf; $(sel).classList.toggle('pend-inline', false); }
});
if (CONFIG.satisfacao) { $('#satisf').textContent = `${CONFIG.satisfacao}% das alunas do beta sentiram o bumbum trabalhar na primeira semana`; $('#satisf').classList.remove('hidden'); }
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

/* página inteira aberta desde o carregamento (nada trava): botão, bônus, garantia, FAQ e botão fixo */
let revealed = false;
function reveal(reason) {
  if (revealed) return;
  revealed = true;
  $('#cta-top').classList.remove('hidden');
  $('#sales').classList.remove('hidden');
  $('#sticky').classList.toggle('hidden', v <= 0);
  track('offer_reveal', { reason });
}
reveal('load');

/* VSL 2 (autoplay). Pitch e fim só viram evento. Pausou ou acabou → os 60 s de "parado" recomeçam dali. */
let exitCtl = null;
const vsl = mountPlayer($('#pl'), 'vsl2', {
  label: 'Mini VSL 2 · só a oferta (1–2 min, 9:16)',
  onPause: () => exitCtl && exitCtl.restart(),
  onEnd: () => exitCtl && exitCtl.restart(),
});

/* pop-up de saída: só 50% (METADE), com vídeo. Só 2 gatilhos: clicar em voltar ou 60 s parado
   (parado = sem interação E sem a VSL tocando: quem está assistindo não recebe o popup no meio do vídeo).
   "voltar" depois que o popup já apareceu → /saida (50%). Liga desde o carregamento. */
const C = CONFIG.coupons.metade;
let shown = false, popOpen = false, popPl = null;
const pop = $('#exit-pop');
function openExitPop(kind) {
  shown = true;
  const value = finalPrice('front', C.code);
  $('#pop-sub').textContent = 'Última chance';
  $('#pop-lead').innerHTML = 'Vai a <b>metade do preço</b>. Só aqui, só agora: quando você fechar essa página, volta pro valor cheio.';
  $('#pop-half').textContent = brl(value);
  $('#exit-yes').textContent = 'QUERO 50% DE DESCONTO AGORA';
  popOpen = true;
  pop.classList.remove('hidden');
  try { vsl.pause(); } catch (e) {}                                              // só um vídeo tocando
  popPl = mountPlayer($('#pop-pl'), 'popup', { label: 'Vídeo do popup · 50%' });   // autoplay
  track('exit_offer_view', { where: 'popup', kind, coupon: C.code, value });
}
const closePop = () => {
  popOpen = false; pop.classList.add('hidden');
  if (popPl) { popPl.destroy(); popPl = null; }
  track('exit_offer_decline', { where: 'popup' });
};
$('#exit-x').onclick = closePop;
$('#exit-no').onclick = closePop;
$('#exit-yes').onclick = () => goCheckout('front', { coupon: C.code, source: 'popup_saida', eventName: 'exit_offer_click' });
exitCtl = armExitIntent({
  from: 'oferta',
  canFire: () => !popOpen,
  isBusy: () => !!(vsl && vsl.state && vsl.state.playing),
  onSignal: kind => {
    if (kind === 'back' && shown) { location.href = decorate('/saida/'); return false; }   // já viu o 50% e ainda quer sair
    if (!popOpen) openExitPop(kind);
  },
});
/* voltou do checkout (botão voltar do navegador) sem comprar → abre o 50% na hora, sem depender de um 2º "voltar".
   Se já tinha entrado no checkout com o cupom METADE, não repete a oferta. */
function backFromCheckout() {
  let o = null;
  try { o = JSON.parse(sessionStorage.getItem('eb_ck_out') || 'null'); } catch (e) { /* ok */ }
  if (!o || Date.now() - o.ts > 3600e3) return;
  sessionStorage.removeItem('eb_ck_out');
  track('checkout_return', { product: o.product, coupon: o.coupon || '' });
  if (o.coupon !== C.code && !popOpen) openExitPop('checkout_return');
}
const navEntry = performance.getEntriesByType('navigation')[0];
if (navEntry && navEntry.type === 'back_forward') backFromCheckout();
addEventListener('pageshow', e => { if (e.persisted) backFromCheckout(); });   // bfcache: a página volta sem recarregar
if (new URLSearchParams(location.search).has('exit')) openExitPop('param');   // dev: ?exit=1 abre o popup direto

/* ViewContent: resultado/oferta vista */
/* Prova social: topo (só fotos reais, sempre visível) + bloco de prova (6 slots; vazios = PENDENTE #7) */
$('#hero-provas').innerHTML = provasStrip({ place: 'hero', badge: true });
$('#provas-full').innerHTML = alunasLine() + provasStrip({ place: 'full', fill: 2 });
$('#pre-preco-provas').innerHTML = `<h3 class="center">${DOR[0].preco}</h3>${provasStrip({ place: 'prepreco', badge: true })}`;

track('offer_view', { product: 'front', value: price('front'), dor: DOR[0].key, dores: DOR.map(d => d.key) });

/* dev: ?reveal=1 abre direto */
if (new URLSearchParams(location.search).has('reveal')) reveal('param');
