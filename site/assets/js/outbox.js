/* Log local de eventos e do que cada destino recebeu (auditoria + testes e2e). */
import { CONFIG } from './config.js';

const MAX = CONFIG.tracking.mode === 'live' ? 300 : 600;   // no ar, o log local é só apoio: grande, pesa em celular fraco

export function push(key, item) {
  try {
    const arr = JSON.parse(localStorage.getItem(key) || '[]');
    arr.push(item);
    if (arr.length > MAX) arr.splice(0, arr.length - MAX);
    localStorage.setItem(key, JSON.stringify(arr));
  } catch (e) { /* storage cheio/bloqueado: segue sem log */ }
}

/* Registra o payload exato que iria (mock) ou foi (live) pro destino */
export function outbox(dest, payload) {
  const item = { dest, ts: Date.now(), mode: CONFIG.tracking.mode, payload };
  push('eb_outbox', item);
  window.dispatchEvent(new CustomEvent('eb:outbox', { detail: item }));
  return item;
}

/* Envia JSON p/ webhook sem bloquear navegação (sendBeacon → fetch keepalive) */
export function postJSON(url, body) {
  if (!url) return false;
  const data = JSON.stringify(body);
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([data], { type: 'text/plain' }))) return true;
  } catch (e) { /* cai pro fetch */ }
  fetch(url, { method: 'POST', body: data, keepalive: true, headers: { 'Content-Type': 'text/plain' }, mode: 'no-cors' }).catch(() => {});
  return true;
}
