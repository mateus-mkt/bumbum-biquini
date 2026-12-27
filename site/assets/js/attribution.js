/* Atribuição first-party: captura, persiste e repassa UTMs/click ids por todo o funil. */

const PARAMS = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id',
  'fbclid', 'gclid', 'ttclid', 'src', 'sck', 'xcod',
  'campaign_id', 'adset_id', 'ad_id', 'placement', 'site_source_name', 'a', 'arm',
];
const DAY = 864e5;

export function getCookie(name) {
  let c = ''; try { c = document.cookie; } catch (e) { return ''; }
  const m = c.match('(?:^|; )' + name.replace(/[.$?*|{}()[\]\\/+^]/g, '\\$&') + '=([^;]*)');
  return m ? decodeURIComponent(m[1]) : '';
}
export function setCookie(name, value, days = 90) {
  const exp = new Date(Date.now() + days * DAY).toUTCString();
  try { document.cookie = `${name}=${encodeURIComponent(value)}; expires=${exp}; path=/; SameSite=Lax`; } catch (e) { /* cookies bloqueados: fica o localStorage */ }
}
const mem = {};   // se o localStorage falhar (webview, modo restrito) o funil segue funcionando durante a visita
function ls(key, val) {
  if (val !== undefined) mem[key] = val;
  try {
    if (val === undefined) { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? (mem[key] ?? null) : v; }
    localStorage.setItem(key, JSON.stringify(val));
  } catch (e) { return val === undefined ? (mem[key] ?? null) : null; }
}
export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

/* visitor_id estável: cookie 1st-party (365d) + localStorage */
export function visitorId() {
  let v = getCookie('eb_vid') || (ls('eb_vid') || '');
  if (!v) v = uuid();
  setCookie('eb_vid', v, 365); ls('eb_vid', v);
  return v;
}
export function sessionId() {
  let s = sessionStorage.getItem('eb_sid');
  if (!s) { s = uuid(); sessionStorage.setItem('eb_sid', s); }
  return s;
}

/* Meta: _fbc a partir do fbclid, _fbp se o pixel ainda não criou (mock/CAPI precisa) */
function ensureMetaCookies(fbclid) {
  if (fbclid) {
    const cur = getCookie('_fbc');
    if (!cur || !cur.endsWith('.' + fbclid)) setCookie('_fbc', `fb.1.${Date.now()}.${fbclid}`, 90);
  }
  if (!getCookie('_fbp')) setCookie('_fbp', `fb.1.${Date.now()}.${Math.floor(Math.random() * 1e10)}`, 90);
}

/* Captura: first-touch (nunca sobrescreve) + last-touch (mescla não-vazios) */
export function captureAttribution() {
  const q = new URLSearchParams(location.search);
  const hit = {};
  PARAMS.forEach(k => { const v = q.get(k); if (v) hit[k] = v; });
  ensureMetaCookies(hit.fbclid);
  const now = new Date().toISOString();
  if (Object.keys(hit).length) {
    if (!ls('eb_attr_first')) ls('eb_attr_first', { ...hit, landing: location.pathname, ts: now, referrer: document.referrer || '' });
    // origem nova (utm_source ou src) substitui a anterior inteira: um src=wa_… antigo não gruda numa visita de anúncio
    ls('eb_attr', (hit.utm_source || hit.src) ? { ...hit, ts: now } : { ...(ls('eb_attr') || {}), ...hit, ts: now });
  } else if (!ls('eb_attr_first')) {
    ls('eb_attr_first', { landing: location.pathname, ts: now, referrer: document.referrer || '' });
  }
  return getAttribution();
}

export function getAttribution() {
  return {
    ...(ls('eb_attr') || {}),
    fbp: getCookie('_fbp'), fbc: getCookie('_fbc'),
    first: ls('eb_attr_first') || {},
  };
}

/* Parâmetros que viajam em links internos e no checkout */
export function carryParams() {
  const a = ls('eb_attr') || {};
  const out = {};
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id', 'src', 'sck', 'xcod', 'fbclid', 'a', 'arm'].forEach(k => { if (a[k]) out[k] = a[k]; });
  return out;
}

/* Acrescenta params a uma URL sem sobrescrever os que já existem */
export function decorate(url, extra = {}) {
  const u = new URL(url, location.origin);
  const all = { ...carryParams(), ...extra };
  Object.entries(all).forEach(([k, v]) => { if (v != null && v !== '' && !u.searchParams.has(k)) u.searchParams.set(k, v); });
  // flags de dev atravessam o funil
  const q = new URLSearchParams(location.search);
  if (u.origin === location.origin) ['debug', 'fast', 'idle', 'ck'].forEach(k => { if (q.has(k) && !u.searchParams.has(k)) u.searchParams.set(k, q.get(k)); });
  return u.origin === location.origin ? u.pathname + u.search + u.hash : u.toString();
}

/* Decora todo <a> interno pra UTMs nunca se perderem entre páginas */
export function decorateInternalLinks(root = document) {
  root.querySelectorAll('a[href^="/"]:not([data-raw])').forEach(a => { a.href = decorate(a.getAttribute('href')); });
}

export const store = { get: ls, set: ls };
