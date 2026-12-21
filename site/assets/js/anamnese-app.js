/* Ficha de anamnese no app (21/12): tela de bloqueio p/ compra depois do corte sem ficha, e cartão no Início p/ compra antiga.
   Quem decide é o servidor (eb.anamnese_status, via Escola · Acesso): 'pendente' bloqueia, 'isenta' mostra o cartão, 'ok' some.
   FAIL-OPEN: sem resposta recente do servidor (rede, n8n fora, banco sem a 004) o app abre normalmente. Um bug nunca prende quem pagou. */
import { CONFIG } from './config.js';
import { store } from './attribution.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FRESCO = 10 * 60 * 1000;   // resposta do servidor vale 10 min para bloquear

/* o que o servidor disse (gravado por entitlements.apply) */
export function situacao() {
  const s = store.get('eb_anam_srv');
  if (!s || !s.status) return '';
  const ok = store.get('eb_anamnese_ok'), quem = (store.get('eb_session') || {}).email || store.get('eb_email') || '';
  if (ok && (!ok.email || !quem || ok.email === String(quem).toLowerCase())) return 'ok';   // acabou de enviar neste aparelho, pelo mesmo e-mail
  if (s.status === 'pendente' && Date.now() - (s.at || 0) > FRESCO) return '';   // velha demais: não bloqueia
  return s.status;
}
export const bloqueado = () => !!CONFIG.anamnese?.ativo && situacao() === 'pendente';
export const convidada = () => !!CONFIG.anamnese?.ativo && situacao() === 'isenta';
export function linkFicha(email) { return '/anamnese/' + (email ? '?e=' + encodeURIComponent(email) : ''); }

export function gateHtml(nome, link, ajuda) {
  return `<div class="an-gate"><div class="an-gate-box">
      <div class="an-gate-ico">📋</div>
      <h2>Seu acesso está quase liberado${nome ? ', ' + esc(nome) : ''}.</h2>
      <p>Falta só a sua <b>ficha de anamnese</b>: 1 minuto, e é com ela que o seu plano é montado.</p>
    </div>
    <a class="btn" href="${esc(link)}">Preencher minha ficha</a>
    <a class="btn ghost" href="${esc(ajuda)}" target="_blank" rel="noopener">Preciso de ajuda</a></div>`;
}
export function cardHtml(link) {
  return `<a class="an-card" href="${esc(link)}"><span class="an-card-ico">📋</span><span><b>Sua ficha de anamnese está pendente.</b>
    Em 1 minuto você recebe a sua devolutiva e o seu ponto de partida ajustado.<em>Preencher agora →</em></span></a>`;
}
