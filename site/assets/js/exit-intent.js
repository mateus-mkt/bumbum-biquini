/* Sinais de saída da página. Só dois (pedido do dono do funil):
   - 'back'  : botão voltar / gesto de voltar. onSignal('back') devolve false → o "voltar" segue (ex.: já redirecionou pra /saida).
   - 'idle'  : 60 s sem tocar, clicar, rolar nem digitar (1x por visita).
     Enquanto isBusy() (ex.: a VSL tocando) o relógio não corre: quem assiste sem tocar NÃO está saindo.
     Quando deixa de estar ocupado (vídeo pausou/acabou), conta afterBusyMs parado a partir dali.
   Nada de mouse-no-topo, troca de aba ou rolagem rápida. */
import { armBackRedirect } from './backredirect.js';
import { track } from './track.js';

const Q = new URLSearchParams(location.search);
const FAST = Q.has('fast');                       // testes: 1,5 s em vez de 60 s
const IDLE_Q = Number(Q.get('idle')) || 0;          // testes: tempo exato (ms) do 'parado'
const ACT = ['pointerdown', 'pointermove', 'touchstart', 'keydown', 'scroll', 'wheel'];

export function armExitIntent({ from = 'oferta', onSignal, canFire = () => true, isBusy = () => false, idleMs = IDLE_Q || (FAST ? 1500 : 60000), afterBusyMs } = {}) {
  const afterMs = IDLE_Q || FAST ? idleMs : (afterBusyMs ?? idleMs);
  /* voltar: arma já no carregamento (Safari/Firefox) e de novo no 1º toque, porque o Chrome ignora
     entradas de histórico criadas sem interação do usuário. */
  armBackRedirect(from, () => { track('exit_signal', { kind: 'back' }); return onSignal('back'); });
  /* Chrome Android: entrada de histórico criada SEM ativação do usuário é "pulável" e o voltar passa direto.
     Só contam como ativação: pointerup/touchend/click/keydown. pointerdown, touchstart e scroll NÃO contam. */
  let repushed = false;
  const ACTIVATING = ['pointerup', 'touchend', 'click', 'keydown'];
  const repush = () => {
    if (repushed) return;
    repushed = true;
    history.pushState({ eb_trap: 1 }, '', location.href);
    ACTIVATING.forEach(ev => removeEventListener(ev, repush, true));
  };
  if (navigator.userActivation && navigator.userActivation.hasBeenActive) repush();
  else ACTIVATING.forEach(ev => addEventListener(ev, repush, { passive: true, capture: true }));

  /* parado: qualquer interação zera o relógio; dispara uma vez só */
  let timer = null, done = false, wasBusy = false;
  const arm = () => {
    clearTimeout(timer);
    if (done) return;
    timer = setTimeout(function tick() {
      if (isBusy()) { wasBusy = true; timer = setTimeout(tick, 1000); return; }      // vídeo tocando: não conta
      if (wasBusy) { wasBusy = false; timer = setTimeout(tick, afterMs); return; }    // parou agora: conta do zero
      if (!canFire()) { timer = setTimeout(tick, 2000); return; }   // popup aberto: espera
      done = true;
      track('exit_signal', { kind: 'idle' });
      onSignal('idle');
    }, idleMs);
  };
  ACT.forEach(ev => addEventListener(ev, () => arm(), { passive: true, capture: true }));
  arm();
}
