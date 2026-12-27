/* App: quem é a compradora e o que ela comprou.
   LOGIN SÓ COM E-MAIL (decisão 14/12): ela digita o e-mail da compra; o n8n confere se há compra aprovada.
     GET {acesso}?e=EMAIL → {ok, products[], startedAt, nome, email}  (ok:false = sem compra / reembolsada)
   A sessão fica no aparelho (eb_session) e é revalidada ao abrir/voltar ao app (no máx. 1 vez a cada 15 s).
   Compatível com o link antigo do e-mail (?t=TOKEN → {acesso}?t=TOKEN): continua valendo.
   Pacotes ("combo", "dupla") liberam os produtos do campo `libera` em CONFIG.products.
   Sem n8n (CONFIG.n8n.acesso vazio): só localhost/mock entra (qualquer e-mail → libera o front) para teste. */
import { CONFIG } from './config.js';
import { store } from './attribution.js';
import { daUrl } from './privado.js';
import { epoca, BONUS_EPOCA } from './epoca.js';

const KEY = 'eb_ent', SESSION = 'eb_session', SYNC_AT = 'eb_sync_at';
export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;

export function entitlements() { return store.get(KEY) || { products: {}, startedAt: null }; }
export function session() { return store.get(SESSION) || null; }
export function userEmail() { return session()?.email || ''; }

/* expande pacotes (combo, dupla) → produtos que eles liberam (campo `libera` do CONFIG) */
const expand = list => [...new Set(list.flatMap(p => CONFIG.products[p]?.libera || [p]))];

export function grant(product, info = {}) {
  const e = entitlements();
  expand([product]).forEach(p => { if (CONFIG.products[p] && !e.products[p]) e.products[p] = { at: new Date().toISOString(), ...info }; });
  if (!e.startedAt && (product === 'front')) e.startedAt = new Date().toISOString();
  store.set(KEY, e);
  return e;
}
/* Bônus de época (Protocolo Véspera): é da compradora que comprou o ritual DENTRO de uma época (a oferta prometia o bônus).
   Quem comprou fora de época não ganha; compra avulso ou no kit (vira produto normal em products). */
export function ganhouBonusEpoca(e = entitlements()) {
  if (!e.products.front || !e.startedAt) return false;
  const d = new Date(e.startedAt);
  return !isNaN(d) && epoca(d).bonus;
}
export function has(product) {
  const e = entitlements();
  if (e.products[product]) return true;
  return product === BONUS_EPOCA.key && ganhouBonusEpoca(e);
}
export function hasAny() { return Object.keys(entitlements().products).length > 0; }

/* ?unlock= (liberar aba de teste) só em localhost ou com tracking 'mock'. Em produção qualquer um poderia liberar o que não pagou. */
export function canUnlock() {
  return ['localhost', '127.0.0.1'].includes(location.hostname) || CONFIG.tracking.mode === 'mock';
}

/* Reembolso/chargeback/e-mail sem compra: tira o que veio do n8n e esquece a sessão (liberações de teste ficam). */
export function logout({ keepTest = true } = {}) {
  const e = entitlements();
  Object.keys(e.products).forEach(k => { if (!keepTest || /^(token|email)/.test(e.products[k].method || '')) delete e.products[k]; });
  if (!Object.keys(e.products).length) e.startedAt = null;
  store.set(KEY, e);
  store.set('eb_token', null);
  store.set(SESSION, null);
  store.set(SYNC_AT, 0);
  const up = store.get('eb_upsell_ok');
  if (up) store.set('eb_upsell_ok', { ...up, entrou: 1 });   // saiu de propósito: não entra de novo sozinha
}

/* ?dia=N: atalho de TESTE para abrir o app "no dia N". O dia de verdade vem do progresso (primeiro dia não concluído). */
export function diaTeste() {
  const q = new URLSearchParams(location.search).get('dia');
  return q ? Math.max(1, parseInt(q, 10) || 1) : 0;
}

/* ---------- token legado (link do e-mail antigo) ---------- */
const b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
export function mockToken(products, { startedAt = new Date().toISOString(), nome = '' } = {}) {
  return b64u(JSON.stringify({ p: products, s: startedAt, n: nome }));
}

function apply({ products = [], startedAt, nome, email, anamnese }, method) {
  const e = entitlements();
  if (anamnese !== undefined) store.set('eb_upsell_srv', anamnese ? { ...anamnese, at: Date.now() } : null);   // porta do app depois da compra (upsell-app.js); o n8n ainda chama o campo de `anamnese`
  const list = expand(products);
  list.forEach(p => { if (CONFIG.products[p] && !e.products[p]) e.products[p] = { at: new Date().toISOString(), method }; });
  /* o n8n é a fonte da verdade: o que veio dele e não está mais na lista (reembolso parcial) sai */
  Object.keys(e.products).forEach(k => { if (/^(token|email)/.test(e.products[k].method || '') && !list.includes(k)) delete e.products[k]; });
  if (startedAt && (!e.startedAt || new Date(startedAt) < new Date(e.startedAt))) e.startedAt = startedAt;
  if (!e.startedAt && list.includes('front')) e.startedAt = new Date().toISOString();
  store.set(KEY, e);
  if (email) store.set(SESSION, { email: email.toLowerCase(), nome: nome || session()?.nome || '', at: session()?.at || new Date().toISOString() });
  if (nome) {
    try {
      const q = JSON.parse(localStorage.getItem('eb_quiz') || 'null') || { nome: '', r: {} };
      if (!q.nome) { q.nome = nome; localStorage.setItem('eb_quiz', JSON.stringify(q)); }
    } catch (err) { /* ok */ }
  }
}

async function get(params) {
  const r = await fetch(`${CONFIG.n8n.acesso}?${params}`, { cache: 'no-store' });
  return r.json();
}

/* ---------- login por e-mail ---------- */
export async function loginEmail(email) {
  email = (email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { ok: false, reason: 'formato' };
  try {
    if (CONFIG.n8n.acesso) {
      const j = await get('e=' + encodeURIComponent(email));
      if (j && j.ok) { apply({ products: j.products || [], startedAt: j.startedAt, nome: j.nome, email, anamnese: j.anamnese }, 'email'); store.set(SYNC_AT, Date.now()); return { ok: true }; }
      return { ok: false, reason: 'sem_compra' };
    }
    if (!canUnlock()) return { ok: false, reason: 'erro' };   // produção sem n8n: nunca abre
    apply({ products: ['front'], email }, 'email_mock');
    return { ok: true, mock: true };
  } catch (e) { return { ok: false, reason: 'erro' }; }
}

/* ---------- abre o app: valida sessão (e-mail) ou link antigo (?t=) ---------- */
export async function syncAccess({ force = false } = {}) {
  const tUrl = daUrl.t || '';
  const t = tUrl || store.get('eb_token');
  const s = session();
  let res = { ok: hasAny() && !!s, source: s ? 'sessao' : 'none' };
  /* e-mail do link (?email=) ou, vindo do fim do upsell neste aparelho, o da compra (sem passar pela URL; vale 1 vez) */
  const up = store.get('eb_upsell_ok');
  const doUpsell = up && up.email && !up.entrou && Date.now() - Date.parse(up.at || '') < 864e5 ? up.email : '';
  const qe = daUrl.mail || doUpsell;
  try {
    if (!s && qe && EMAIL_RE.test(qe) && !tUrl) {
      // link do chat de upsell / obrigado: entra direto com o e-mail da compra (o n8n confere se a compra existe)
      const r = await loginEmail(qe);
      if (r.ok) { res = { ok: true, source: 'email_link' }; if (doUpsell) store.set('eb_upsell_ok', { ...up, entrou: 1 }); }
    } else if (tUrl || (!s && t)) {
      // link antigo do e-mail da compra
      if (CONFIG.n8n.acesso) {
        const j = await get('t=' + encodeURIComponent(t));
        if (j && j.ok) { apply({ products: j.products || [], startedAt: j.startedAt, nome: j.nome, email: j.email, anamnese: j.anamnese }, 'token'); res = { ok: true, source: 'n8n' }; }
        else if (j && j.ok === false) { logout(); res = { ok: false, source: 'recusado' }; }
      } else {
        const j = JSON.parse(unb64u(t));
        apply({ products: j.p || [], startedAt: j.s, nome: j.n }, 'token_mock');
        res = { ok: true, source: 'mock' };
      }
      if (res.ok) store.set('eb_token', t);
    } else if (s && CONFIG.n8n.acesso && (force || Date.now() - (store.get(SYNC_AT) || 0) > 15000)) {
      const j = await get('e=' + encodeURIComponent(s.email));
      store.set(SYNC_AT, Date.now());
      if (j && j.ok) { apply({ products: j.products || [], startedAt: j.startedAt, nome: j.nome, email: s.email, anamnese: j.anamnese }, 'email'); res = { ok: true, source: 'n8n' }; }
      else if (j && j.ok === false) { logout(); res = { ok: false, source: 'recusado' }; }
    }
  } catch (e) { if (!res.ok) res = { ok: hasAny(), source: 'erro' }; }   // sem rede: mantém o que o aparelho já tem
  daUrl.mail = daUrl.t = '';   // vale 1 vez por abertura (o app revalida sozinho ao voltar pra aba)
  if (qe) sessionStorage.setItem('eb_prefill', qe);   // se não entrou, o login já vem com o e-mail preenchido
  return res;
}
