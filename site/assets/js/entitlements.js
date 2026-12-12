/* App: o que ela comprou e em que dia do ritual está (mock em localStorage).
   Em produção: n8n recebe o postback da plataforma e grava; o app lê via token. */
import { store } from './attribution.js';

const KEY = 'eb_ent';

export function entitlements() { return store.get(KEY) || { products: {}, startedAt: null }; }
export function grant(product, info = {}) {
  const e = entitlements();
  e.products[product] = { at: new Date().toISOString(), ...info };
  if (product === 'front' && !e.startedAt) e.startedAt = new Date().toISOString();
  store.set(KEY, e);
  return e;
}
export function has(product) { return !!entitlements().products[product]; }
export function dayOfRitual() {
  const q = new URLSearchParams(location.search).get('dia');
  if (q) return Math.max(1, parseInt(q, 10) || 1);
  const s = entitlements().startedAt;
  if (!s) return 1;
  return Math.floor((Date.now() - new Date(s).getTime()) / 864e5) + 1;
}
