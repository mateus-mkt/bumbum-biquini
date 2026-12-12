/* App: o que ela comprou e em que dia do ritual está.
   Acesso por link com token (?t=…), que o n8n gera por compra e manda no e-mail/WhatsApp (#36).
   - mock: o token é base64url de {p:[produtos], s:inicio ISO, n:nome}. NÃO é seguro: qualquer um monta um.
   - live (CONFIG.n8n.acesso preenchido): o app pergunta ao n8n  GET {acesso}?t=TOKEN → {ok, products[], startedAt, nome}.
   O resultado fica no localStorage (eb_ent) e a URL é limpa. */
import { CONFIG } from './config.js';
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
  const start = new Date(s); start.setHours(0, 0, 0, 0);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((today - start) / 864e5) + 1;   // vira o dia à meia-noite, não 24h depois da compra
}

/* ---------- token ---------- */
const b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

export function mockToken(products, { startedAt = new Date().toISOString(), nome = '' } = {}) {
  return b64u(JSON.stringify({ p: products, s: startedAt, n: nome }));
}

function apply({ products = [], startedAt, nome }, method) {
  const e = entitlements();
  products.forEach(p => { if (CONFIG.products[p] && !e.products[p]) e.products[p] = { at: new Date().toISOString(), method }; });
  if (startedAt && (!e.startedAt || new Date(startedAt) < new Date(e.startedAt))) e.startedAt = startedAt;
  if (!e.startedAt && products.includes('front')) e.startedAt = new Date().toISOString();
  store.set(KEY, e);
  if (nome) {
    try {
      const q = JSON.parse(localStorage.getItem('eb_quiz') || 'null') || { nome: '', r: {} };
      if (!q.nome) { q.nome = nome; localStorage.setItem('eb_quiz', JSON.stringify(q)); }
    } catch (err) { /* ok */ }
  }
}

/* Lê ?t= e libera o que o token diz. Retorna {ok, source}. */
export async function syncAccess() {
  const url = new URL(location.href);
  const t = url.searchParams.get('t') || store.get('eb_token');
  if (!t) return { ok: false, source: 'none' };
  let res = { ok: false, source: 'none' };
  try {
    if (CONFIG.n8n.acesso) {
      const r = await fetch(`${CONFIG.n8n.acesso}?t=${encodeURIComponent(t)}`, { cache: 'no-store' });
      const j = await r.json();
      if (j && j.ok) { apply({ products: j.products || [], startedAt: j.startedAt, nome: j.nome }, 'token'); res = { ok: true, source: 'n8n' }; }
    } else {
      const j = JSON.parse(unb64u(t));
      apply({ products: j.p || [], startedAt: j.s, nome: j.n }, 'token_mock');
      res = { ok: true, source: 'mock' };
    }
    if (res.ok) store.set('eb_token', t);
  } catch (e) { res = { ok: false, source: 'erro' }; }
  if (url.searchParams.has('t')) { url.searchParams.delete('t'); history.replaceState(null, '', url.pathname + url.search + url.hash); }
  return res;
}
