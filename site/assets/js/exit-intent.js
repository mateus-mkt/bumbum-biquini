/* Sinais de saída da página. Só dois (pedido do dono do funil):
   - 'back'  : botão voltar / gesto de voltar. onSignal('back') devolve false → o "voltar" segue (ex.: já redirecionou pra /saida).
   - 'idle'  : 60 s sem tocar, clicar, rolar nem digitar (1x por visita). O relógio NÃO corre enquanto
               isBusy() (ex.: a VSL tocando): assistir ao vídeo não é estar parada. restart() recomeça os 60 s
               (chamado quando o vídeo pausa ou termina).
   Nada de mouse-no-topo, troca de aba ou rolagem rápida. */
import { armBackRedirect } from './backredirect.js';
import { track } from './track.js';

const Q = new URLSearchParams(location.search);
const FAST = Q.has('fast');                       // testes: 1,5 s em vez de 60 s
const IDLE_Q = Number(Q.get('idle')) || 0;          // testes: tempo exato (ms) do 'parado'
const ACT = ['pointerdown', 'pointermove', 'touchstart', 'keydown', 'scroll', 'wheel'];

export function armExitIntent({ from = 'oferta', onSignal, canFire = () => true, isBusy = () => false, idleMs = IDLE_Q || (FAST ? 1500 : 60000) } = {}) {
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
  let timer = null, done = false;
  const arm = () => {
    clearTimeout(timer);
    if (done) return;
    timer = setTimeout(function tick() {
      if (!canFire() || isBusy()) { timer = setTimeout(tick, 2000); return; }   // popup aberto ou vídeo tocando: espera
      done = true;
      track('exit_signal', { kind: 'idle' });
      onSignal('idle');
    }, idleMs);
  };
  ACT.forEach(ev => addEventListener(ev, arm, { passive: true, capture: true }));
  arm();
  return { restart: arm };
}
