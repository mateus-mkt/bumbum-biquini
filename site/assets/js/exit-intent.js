/* Sinais de saída da página (celular e desktop). Chama onSignal(kind) com:
   - 'back'   : botão voltar / gesto de voltar (sempre dispara; é o que segura a pessoa na página)
   - 'mouse'  : mouse saiu pelo topo da janela (desktop)
   - 'tab'    : trocou de aba / minimizou e voltou
   - 'scroll' : rolou rápido pra cima (celular: caminho da barra de endereço/abas), no máx. 1x
   Os sinais que não são "voltar" só valem depois de minMs na página, com cooldown entre eles e se canFire() deixar.
   Se onSignal('back') devolver false, o "voltar" segue (ex.: redirecionou pra /saida). */
import { armBackRedirect } from './backredirect.js';
import { track } from './track.js';

const FAST = new URLSearchParams(location.search).has('fast');   // testes: 0,3 s em vez de 5 s / 8 s

export function armExitIntent({ from = 'oferta', onSignal, canFire = () => true, minMs = FAST ? 300 : 5000, cooldownMs = FAST ? 400 : 8000 } = {}) {
  const t0 = Date.now();
  let last = 0, scrolled = false, hidden = false;
  const gate = () => Date.now() - t0 >= minMs && Date.now() - last >= cooldownMs && canFire();
  const fire = kind => {
    if (!gate()) return false;
    last = Date.now();
    track('exit_signal', { kind });
    onSignal(kind);
    return true;
  };

  /* voltar: arma já no carregamento (Safari/Firefox) e de novo no 1º toque, porque o Chrome ignora
     entradas de histórico criadas sem interação do usuário. */
  armBackRedirect(from, () => { last = Date.now(); track('exit_signal', { kind: 'back' }); return onSignal('back'); });
  let repushed = false;
  const repush = () => {
    if (repushed) return;
    repushed = true;
    history.pushState({ eb_trap: 1 }, '', location.href);
    ['pointerdown', 'touchstart', 'keydown', 'scroll'].forEach(ev => removeEventListener(ev, repush, true));
  };
  ['pointerdown', 'touchstart', 'keydown', 'scroll'].forEach(ev => addEventListener(ev, repush, { passive: true, capture: true }));

  /* desktop: mouse saindo pelo topo */
  document.addEventListener('mouseout', e => { if (!e.relatedTarget && e.clientY <= 0) fire('mouse'); });

  /* trocou de aba e voltou */
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hidden = true;
    else if (hidden) { hidden = false; fire('tab'); }
  });

  /* celular: subida rápida (≥250 px em ≤250 ms) vindo de baixo */
  const samples = [];
  addEventListener('scroll', () => {
    if (scrolled) return;
    const now = Date.now(), y = scrollY;
    samples.push([now, y]);
    while (samples.length && now - samples[0][0] > 250) samples.shift();
    const top = Math.max(...samples.map(s => s[1]));
    if (top > 300 && top - y >= 250 && fire('scroll')) scrolled = true;
  }, { passive: true });
}
