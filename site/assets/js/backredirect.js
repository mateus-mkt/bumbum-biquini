/* Back-redirect: intercepta o "voltar" do navegador.
   handler() decide o que fazer (overlay no quiz, /saida depois do preço). */
import { track } from './track.js';

let active = null;

export function armBackRedirect(from, handler) {
  active = { from, handler };
  if (!history.state || !history.state.eb_trap) history.pushState({ eb_trap: 1 }, '', location.href);
}
export function disarmBackRedirect() { active = null; }

addEventListener('popstate', () => {
  if (!active) return;
  track('backredirect_trigger', { from: active.from });
  const keep = active.handler();
  if (keep !== false) history.pushState({ eb_trap: 1 }, '', location.href);   // re-arma
});
