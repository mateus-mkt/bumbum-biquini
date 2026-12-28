/* Página de oferta pós-quiz: resultado + mini VSL 2 (autoplay) + página de vendas aberta de cara.
   Botões do topo e fixo: aparecem no pitch do vídeo (com reservas) e, antes de a pessoa ver o preço, rolam até ele. */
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
import { indice } from './indice.js';
import { epoca, BONUS_EPOCA } from './epoca.js';
import { $, $$, applyFlags, fillPrices, instMetade, footer, vagas, turmaFim, turmaLabel, countdown, answers, nome } from './ui.js';

applyFlags();
initTracking('oferta');
const ans = answers();

/* personalização */
$$('.nm').forEach(e => { e.textContent = nome(); });
$$('.nm-up').forEach(e => { e.textContent = nome().toUpperCase(); });
const FAIXA = { '25-29': '25 a 29 anos', '30-34': '30 a 34 anos', '35-39': '35 a 39 anos', '40-45': '40 a 45 anos', '46+': '46 anos ou mais' };
if (FAIXA[ans.r.idade]) $('#faixa').textContent = FAIXA[ans.r.idade];
/* diagnóstico: o autoteste do aperto (a prova que saiu do corpo dela) vem primeiro; depois horas sentada e quem trabalha no lugar dele */
const h = LABELS.horas[ans.r.horas], esc = LABELS.escada[ans.r.escada], ap = LABELS.aperta[ans.r.aperta];
const ladrao = ans.r.treina === 'nao' ? 'na escada e na cadeira, quem trabalha é a coxa' : 'o agachamento foi todo pra coxa';
if (ap) $('#diag').innerHTML = `No teste do aperto, <b>${ap}</b>. Com <b>${h || 'horas demais'}</b> sentada por dia, ele desligou e ${ladrao}.`;
else if (h || esc) $('#diag').innerHTML = `Você passa <b>${h || 'horas demais'}</b> sentada por dia e ${esc ? '<b>' + esc + '</b>' : 'sente a coxa trabalhar no lugar do bumbum'}. O seu bumbum desligou, e o agachamento foi todo pra coxa.`;
/* Índice de Bumbum Adormecido: só aparece pra quem fez o teste (é o resultado dele) */
if (ans.r.horas || ans.r.aperta) {
  const ix = indice(ans.r);
  $('#idx-pct').textContent = ix.pct;
  $('#idx-nv').textContent = ix.nivel;
  $('#idx').classList.remove('hidden');
  requestAnimationFrame(() => requestAnimationFrame(() => { $('#idx-fill').style.width = ix.pct + '%'; }));   // a barra enche na frente dela
}
if (LABELS.acorda[ans.r.acorda]) $('#app-hora').textContent = `, marcado pra ${LABELS.acorda[ans.r.acorda]}`;

/* dor principal (respostas do quiz) → frases do resultado */
const DOR = dores(ans.r);
$('#dor').innerHTML = DOR.slice(0, 2).map(d => `<li>${d.chega}</li>`).join('');
$('#prova-h').innerHTML = DOR[0].prova;
$('#tl-21').innerHTML = '👙 ' + DOR[0].dia21;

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

/* época (Natal → Ano Novo → Carnaval → Verão): tema da copy, troca sozinho pela data (epoca.js). Não é prazo.
   Fora de toda janela: copy padrão, sem bônus de época. */
const EP = epoca();
$('#ep-de').textContent = EP.precoDe;
if (!EP.carnaval) $('#ep-carnaval').classList.add('hidden');
if (EP.bonus) {
  $('#ep-ico').textContent = EP.ico;
  $('#ep-bonus-t').textContent = EP.bonusTitulo;
  $('#ep-bonus-d').textContent = EP.bonusDesc;
  $('#ep-bonus-v').textContent = brl(BONUS_EPOCA.value);
  $('#ep-bonus').classList.remove('hidden');
  $('#stack-h').innerHTML = `Seu ritual + 3 bônus + <mark>${EP.stackH}</mark>, tudo num app só`;
  $('#pop-ep').classList.remove('hidden');
  $('#ep-urg').textContent = EP.urg;
  $('#ep-eyebrow').textContent = EP.eyebrow; $('#ep-h2').innerHTML = EP.h2; $('#ep-p').innerHTML = EP.p;
  $('#ep-block').classList.remove('hidden');
}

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
  $('#cta-hint').classList.add('off');                     // sem vagas nenhum botão vai aparecer: o aviso não pode prometer
  $('#closed').classList.remove('hidden');
  $('#urg').textContent = 'Vagas desta turma encerradas';
}

/* âncora real no botão do topo: "menos que 1 mês de academia" só se o preço for menor (mesma regra da fala T8 da VSL 2) */
if (A.academiaMes && price('front') < A.academiaMes) $$('.cta-anc').forEach(e => { e.textContent = 'menos que 1 mês de academia'; });

/* Preço visto? Antes disso, topo e fixo rolam até o bloco de preço; depois, abrem o checkout no 1º toque.
   (27/12: direto no checkout ficou 1 dia no ar e voltou; ver docs/tracking-plan.md)
   Só o clique que abre o checkout vira cta_click (= InitiateCheckout); a rolagem é cta_scroll (fica fora do Pixel/CAPI). */
const priceBox = $('.price');
let priceSeen = false;
const ROLA = ['topo', 'sticky'];
$$('.cta').forEach(a => a.addEventListener('click', e => {
  e.preventDefault();
  if (!priceSeen && ROLA.includes(a.dataset.src)) {
    track('cta_scroll', { src: a.dataset.src });
    priceBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  goCheckout('front', { source: 'oferta_' + a.dataset.src, props: { preco_visto: priceSeen } });
}));

/* Página de vendas aberta desde o carregamento (escrita como se o vídeo não existisse).
   Os botões do topo e fixo aparecem no PITCH da VSL 2 (VTurb, Métricas P14: delay sincronizado ao tempo do vídeo).
   Reservas para ninguém ficar sem botão: vídeo com erro ou sem tocar em 5 s → na hora; o retângulo verde do preço ("trocando tudo isso") apareceu na tela, ou rolou até a oferta; teto de 70 s. */
let revealed = false;
function reveal(reason) {
  if (revealed) return;
  revealed = true;
  $('#cta-hint').classList.add('off');                     // o aviso "o seu acesso aparece aqui" sai...
  $('#cta-top').classList.remove('wait');                  // ...e o botão surge com fade no espaço já reservado (sem mover a página)
  if (v > 0) $('#sticky').classList.remove('wait');         // sobe suave de baixo; sem vagas continua escondido
  track('offer_reveal', { reason, t: Math.round(performance.now() / 1000) });
}
const Q = new URLSearchParams(location.search);
const TETO = Q.has('fast') ? 8000 : 70000;

/* VSL 2 (autoplay com ou sem som; ver player.js). Pausou ou acabou → os 60 s de "parado" recomeçam dali. */
let played = false, exitCtl = null;
const vsl = mountPlayer($('#pl'), 'vsl2', {
  label: 'Mini VSL 2 · só a oferta (1–2 min, 9:16)',
  onPlay: () => { played = true; },
  onPitch: () => reveal('pitch'),
  onPause: () => exitCtl && exitCtl.restart(),
  onEnd: () => { reveal('pitch'); exitCtl && exitCtl.restart(); },
  onError: () => reveal('video_fail'),
});
/* 1ª dobra: o vídeo inteiro (com a legenda de baixo) cabe na tela. O diagnóstico personalizado muda a altura do texto
   acima, então mede depois de montar e de carregar as fontes. Nunca menor que 300 px de altura nem maior que 68% da tela. */
function fitPlayer() {
  const box = $('#pl .native-player, #pl .mock-player');
  if (!box) return;
  const top = $('#pl').getBoundingClientRect().top + scrollY;
  const h = Math.max(220, Math.min(innerHeight * 0.68, innerHeight - top - 10));
  box.style.maxHeight = 'none';
  box.style.width = `min(100%, ${Math.round(h * 9 / 16)}px)`;
}
fitPlayer();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitPlayer);
setTimeout(() => { if (!played) reveal('video_fail'); }, 5000);   // autoplay bloqueado, sem rede, vídeo não carregou
setTimeout(() => reveal('timeout'), TETO);                         // buffer lento ou pausou antes do pitch
if ('IntersectionObserver' in window) {
  /* o retângulo verde "🛏️ 7 minutos na cama… R$ 37" (1º preço da página) apareceu na tela, ou rolou até a oferta: botão já aparece.
     O clique ainda rola até o bloco de preço enquanto ela não o viu (priceSeen). */
  const onSeen = (es, o) => { if (es.some(x => x.isIntersecting)) { reveal('scroll'); o.disconnect(); } };
  const win = $('.trade-list .win');
  if (win) new IntersectionObserver(onSeen, { threshold: 0.6 }).observe(win);   // 60% do retângulo visível
  new IntersectionObserver(onSeen).observe($('#oferta'));
  new IntersectionObserver((es, o) => { if (es.some(x => x.isIntersecting)) { priceSeen = true; o.disconnect(); } }, { threshold: 0.5 }).observe(priceBox);
} else { reveal('scroll'); priceSeen = true; }

/* pop-up de saída: só 50% (METADE), com vídeo. Só 2 gatilhos: clicar em voltar ou 60 s parado
   (parado = sem interação E sem a VSL tocando: quem está assistindo não recebe o popup no meio do vídeo).
   "voltar" depois que o popup já apareceu → /saida (50%). Liga desde o carregamento. */
const C = CONFIG.coupons.metade;
let shown = false, popOpen = false, popPl = null;
const pop = $('#exit-pop');
function openExitPop(kind) {
  shown = true;
  const value = finalPrice('front', C.code);
  $('#pop-sub').textContent = EP.popSub;
  $('#pop-lead').innerHTML = EP.popLead;
  $('#pop-half').textContent = brl(value);
  $('#pop-inst').textContent = instMetade(value);
  $('#exit-yes').textContent = 'QUERO 50% DE DESCONTO AGORA';
  popOpen = true;
  pop.classList.remove('hidden');
  try { vsl.hold ? vsl.hold(true) : vsl.pause(); } catch (e) {}                 // só um vídeo: VSL 2 pausada e segurada enquanto o pop-up estiver aberto
  popPl = mountPlayer($('#pop-pl'), 'popup', { label: 'Vídeo do popup · 50%' });   // autoplay
  fitPop();
  setTimeout(fitPop, 400);
  track('exit_offer_view', { where: 'popup', kind, coupon: C.code, value });
}
/* o popup inteiro (até o "Não, prefiro…") cabe sem rolar. O vídeo tem prioridade: primeiro aperta o texto de baixo
   (esconde a lista, fonte menor); só se ainda passar o vídeo encolhe, até 30% da tela. */
function fitPop() {
  const card = $('#exit-pop .card'), box = $('#pop-pl .native-player, #pop-pl .mock-player');
  card.classList.remove('tight');
  if (box) { box.style.maxHeight = 'none'; box.style.height = ''; box.style.width = ''; }
  let over = card.scrollHeight - card.clientHeight;
  if (over > 0) { card.classList.add('tight'); over = card.scrollHeight - card.clientHeight; }
  if (over > 0 && box) {
    const h = Math.max(innerHeight * 0.30, box.getBoundingClientRect().height - over - 4);
    box.style.height = h + 'px'; box.style.width = Math.round(h * 9 / 16) + 'px';
  }
}
const closePop = () => {
  popOpen = false; pop.classList.add('hidden');
  if (popPl) { popPl.destroy(); popPl = null; }
  try { vsl.hold && vsl.hold(false); } catch (e) {}                              // solta a VSL 2 (fica pausada; toca se ela tocar)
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
/* Prova social: topo (só fotos reais) + bloco de prova (6 slots; vazios = PENDENTE #7). Sem selo "+4.000 alunas" em cima de foto de antes/depois:
   as 4.000 são de outros produtos (#8); a contagem fica só na linha neutra do bloco de prova (alunasLine). */
$('#hero-provas').innerHTML = provasStrip({ place: 'hero' });
$('#provas-full').innerHTML = alunasLine() + provasStrip({ place: 'full', fill: 2 });
$('#pre-preco-provas').innerHTML = `<h3 class="center">${DOR[0].preco}</h3>${provasStrip({ place: 'prepreco' })}`;

track('offer_view', { product: 'front', value: price('front'), dor: DOR[0].key, dores: DOR.map(d => d.key) });

/* dev: ?reveal=1 mostra os botões direto */
if (Q.has('reveal')) reveal('param');
