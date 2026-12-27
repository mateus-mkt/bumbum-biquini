/* Adapter de checkout: monta a URL certa por plataforma com UTMs, ids e cupom.
   platform 'none' (decisão atual): o clique dispara o evento e NÃO navega.
   ?ck=mock|none|hotmart|kiwify|payt sobrepõe o config (fica na sessão) — útil p/ testar. */
import { CONFIG } from './config.js';
import { decorate, visitorId, getAttribution } from './attribution.js';
import { getArm, price } from './ab.js';
import { track, isDebug } from './track.js';
import { contato, precisaCapturar, abrirCaptura, digitos } from './captura.js';
import { qaHost } from './qa.js';

export function platform() {
  if (!qaHost()) return CONFIG.checkout.platform;   // domínio de venda: ?ck= não vale (ver qa.js)
  const q = new URLSearchParams(location.search).get('ck');
  if (q) sessionStorage.setItem('eb_ck', q);
  return sessionStorage.getItem('eb_ck') || CONFIG.checkout.platform;
}

/* cupom só vale nos produtos listados (Cakto não aceita 2 cupons com o mesmo nome: METADE existe só no front) */
function couponFor(product, coupon) {
  const c = coupon && Object.values(CONFIG.coupons).find(x => x.code === coupon);
  return c && (!c.products || c.products.includes(product)) ? c : null;
}

export function finalPrice(product, coupon) {
  const p = price(product);
  const c = couponFor(product, coupon);
  return c ? Math.round(p * (100 - c.pct)) / 100 : p;
}

export function buildCheckoutUrl(product, { coupon = '', source = '', offer = '', email = '' } = {}) {
  const arm = getArm();
  const pf = platform();
  const vid = visitorId();
  const a = getAttribution();
  if (pf === 'none') return '';
  if (pf === 'mock') return decorate('/checkout-mock/', { p: product, arm, coupon, from: source });
  let base = (pf === 'cakto' && offer) || (CONFIG.checkout.links[pf] || {})[product]?.[arm];   // offer: id de oferta específico (chat de upsell R$ 67 / R$ 33,50)
  if (!base) { console.error('[checkout] link ausente', pf, product, arm, '— PENDENTE #15'); return ''; }
  // Cakto: o config guarda só o ID da oferta (ex.: 3e5gaxo) → link completo pay.cakto.com.br/<ID>
  if (pf === 'cakto' && !/^https?:\/\//.test(base)) base = 'https://pay.cakto.com.br/' + base;
  const extra = {};
  // src/sck: Hotmart/Kiwify usam p/ atribuição; xcod (Hotmart) carrega o visitor_id → volta no postback
  extra.src = a.src || a.utm_source || 'direct';
  extra.sck = a.sck || [a.utm_campaign, a.utm_content].filter(Boolean).join('|') || vid;
  if (pf === 'hotmart') extra.xcod = vid;
  else extra.vid = vid;
  if (pf === 'cakto') {
    // Cakto devolve utm_* e sck no webhook (docs.cakto.com.br/conceitos/webhooks). O n8n liga a venda ao clique
    // (fbp/fbc/IP/UA guardados pelo evento server-side) pelo visitor_id, então ele vai SEMPRE no sck.
    // Não manda `callback`: o redirect pós-pagamento só funciona com liberação do Compliance da Cakto (docs/plugar.md §2).
    extra.sck = vid;
    delete extra.vid;
  }
  if (pf === 'cakto') {
    // pré-preenche o checkout com o que ela já deu (captura do quiz/janela, chat): ninguém digita 2 vezes (Cakto, central art. 61)
    const c = contato();
    if (c.nome) extra.name = c.nome;
    if (email || c.email) extra.email = email || c.email;
    if (c.phone) extra.phone = digitos(c.phone);
  }
  if (couponFor(product, coupon)) extra[CONFIG.checkout.couponParam[pf]] = coupon;
  return decorate(base, extra);
}

/* URL do checkout sem nome/e-mail/telefone: é o que vai para o rastreio (PostHog, GTM, log local). A URL de navegação continua completa. */
function urlSemDados(url) {
  if (!url) return null;
  try { const u = new URL(url, location.href); ['name', 'email', 'phone'].forEach(k => u.searchParams.delete(k)); return u.toString(); }
  catch { return null; }
}

/* Clique em CTA → InitiateCheckout (pixel + CAPI) → navega (se houver checkout) */
export function goCheckout(product, { coupon = '', source = '', eventName = 'cta_click', offer = '', email = '', value = null, props = {} } = {}) {
  // braço 'compra' do A/B de captura: pede nome + WhatsApp + e-mail antes de abrir a Cakto (uma vez por aparelho)
  if (platform() === 'cakto' && precisaCapturar(product)) {
    track('capture_gate', { product, source, coupon });
    abrirCaptura({ source }).then(() => goCheckout(product, { coupon, source, eventName, offer, email, value, props }), () => {});
    return '';
  }
  const url = buildCheckoutUrl(product, { coupon, source, offer, email });
  const evt = track(eventName, { ...props, product, value: value ?? finalPrice(product, coupon), coupon, source, checkout_url: urlSemDados(url), platform: platform() });
  sessionStorage.setItem('eb_ic_event', evt.event_id);
  if (url) {
    sessionStorage.setItem('eb_ck_out', JSON.stringify({ ts: Date.now(), product, coupon }));   // oferta.js: voltou do checkout sem comprar → pop-up 50%
    setTimeout(() => { location.href = url; }, 120);   // dá tempo do beacon sair
  }
  else if (isDebug()) toast(`Checkout desligado (PENDENTE #15). Evento ${eventName} registrado.`);
  return url;
}

function toast(msg) {
  const t = document.createElement('div');
  t.textContent = msg;
  t.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:99998;background:#1B1B1B;color:#FFE7A8;font:600 13px/1.3 system-ui;padding:10px 14px;border-radius:10px;max-width:92vw;box-shadow:0 8px 24px #0006';
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}
