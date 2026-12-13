/* Página de oferta pós-quiz: resultado + mini VSL 2 + página de vendas que abre no pitch. */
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
}

/* pop-up de saída em 2 níveis. Qualquer sinal de saída (voltar, mouse no topo, trocar de aba, rolar pra cima):
   1º → 20% (VINTE) · 2º → 50% (METADE) · "voltar" com o 50% já visto → /saida (50%). Liga desde o carregamento. */
const POP = {
  1: { c: CONFIG.coupons.vinte,  sub: 'Antes de você ir embora…', yes: 'QUERO 20% DE DESCONTO AGORA', ev: 'discount20_click', src: 'popup_saida_20',
       lead: 'Você vai amarrar a canga de novo? Não deixa o dinheiro decidir isso por você: <b>20% de desconto</b> só pra fechar agora.' },
  2: { c: CONFIG.coupons.metade, sub: 'Última chance', yes: 'QUERO 50% DE DESCONTO AGORA', ev: 'exit_offer_click', src: 'popup_saida',
       lead: 'Então vai a <b>metade do preço</b>. Só aqui, só agora: quando você fechar essa página, volta pro valor cheio.' },
};
let level = 0, popOpen = false;
const pop = $('#exit-pop');
function openExitPop(kind) {
  level = Math.min(2, level + 1);
  const L = POP[level], value = finalPrice('front', L.c.code);
  $('#pop-sub').textContent = L.sub;
  $('#pop-lead').innerHTML = L.lead;
  $('#pop-half').textContent = brl(value);
  $('#exit-yes').textContent = L.yes;
  popOpen = true;
  pop.classList.remove('hidden');
  track('exit_offer_view', { where: 'popup', level, kind, coupon: L.c.code, value });
}
const closePop = () => { popOpen = false; pop.classList.add('hidden'); track('exit_offer_decline', { where: 'popup', level }); };
$('#exit-x').onclick = closePop;
$('#exit-no').onclick = closePop;
$('#exit-yes').onclick = () => { const L = POP[level]; goCheckout('front', { coupon: L.c.code, source: L.src, eventName: L.ev }); };
armExitIntent({
  from: 'oferta',
  canFire: () => !popOpen,
  onSignal: kind => {
    if (kind === 'back' && level >= 2) { location.href = decorate('/saida/'); return false; }   // já viu 50% e ainda quer sair
    if (kind === 'back' && popOpen) { closePop(); }
    if (level < 2) openExitPop(kind);
  },
});
{ const ex = +new URLSearchParams(location.search).get('exit'); if (ex) { level = Math.min(2, ex) - 1; openExitPop('param'); } }   // dev: ?exit=1 abre o 20%, ?exit=2 o 50%

/* pausou a mini VSL 2 → miniatura com 20% */
let d20shown = false;
const d20 = $('#disc20');
mountPlayer($('#pl'), 'vsl2', {
  label: 'Mini VSL 2 · só a oferta (1–2 min, 9:16)',
  onPitch: () => reveal('pitch'),
  onEnd: () => reveal('end'),
  onPause: () => {
    if (v > 0) { d20.classList.remove('hidden'); if (!d20shown) { d20shown = true; track('discount20_view'); } }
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
