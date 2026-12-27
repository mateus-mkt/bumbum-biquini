/* Porta do app depois da compra (27/12, telas 8 e 9 aprovadas). Quem decide é o servidor (eb.anamnese_info, via Escola · Acesso):
   - { status: 'video', ate }: menos de 15 min da compra e ainda não terminou o vídeo → tela 8 (assistir); abre sozinho quando `ate` chega.
   - { status: 'ok', viu: false }: já liberado, mas nunca abriu o vídeo → tela 9, uma vez só ("Pular e abrir o app" passa pelo downsell).
   Quem terminou o vídeo/upsell neste aparelho (eb_upsell_ok) entra direto.
   FAIL-OPEN: sem resposta recente do servidor (rede, n8n fora, banco antigo) o app abre normalmente. Um bug nunca prende quem pagou. */
import { CONFIG } from './config.js';
import { store } from './attribution.js';
import { ev, tela } from './upsell-rastreio.js';
import { htmlNoApp } from './upsell-telas.js';

const FRESCO = 10 * 60 * 1000;   // resposta do servidor vale 10 min para bloquear
const minusc = s => String(s || '').toLowerCase();

/* '' = entra no app · 'espera' = tela 8 · 'convite' = tela 9 */
export function porta() {
  if (!CONFIG.upsell?.ativo) return '';
  const s = store.get('eb_upsell_srv'), quem = minusc((store.get('eb_session') || {}).email || store.get('eb_email'));
  if (!s || Date.now() - (s.at || 0) > FRESCO) return '';
  const ok = store.get('eb_upsell_ok');
  if (ok && (!ok.email || !quem || minusc(ok.email) === quem)) return '';
  if (s.status === 'video') return Date.parse(s.ate || '') > Date.now() ? 'espera' : '';
  if (s.status === 'ok' && s.viu === false && !store.get('eb_upsell_convite')) return 'convite';
  return '';
}

export function mostrarPorta(root, qual, { nome = '', email = '' } = {}) {
  try { if (email) sessionStorage.setItem('eb_up_email', email); } catch (err) { /* ok */ }   // o /upsell/ lê daqui: o e-mail não vai no link
  const convite = qual === 'convite';
  root.innerHTML = htmlNoApp(nome, convite, { video: '/upsell/?app=1', pular: '/upsell/?pular=1', ajuda: CONFIG.upsell.ajuda });
  tela(convite ? '9_app_convite' : '8_app_espera');
  ev('upsell_porta_app', { qual });
  if (convite) { store.set('eb_upsell_convite', Date.now()); return; }
  const falta = Date.parse((store.get('eb_upsell_srv') || {}).ate || '') - Date.now();
  if (falta > 0) setTimeout(() => location.reload(), Math.min(falta + 1500, 20 * 60 * 1000));   // deu a hora com o app aberto: abre sozinho
}
