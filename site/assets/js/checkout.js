/* Adapter de checkout: monta a URL certa por plataforma com UTMs, ids e cupom. */
import { CONFIG } from './config.js';
import { decorate, visitorId, getAttribution } from './attribution.js';
import { getArm, price } from './ab.js';
import { track } from './track.js';

export function finalPrice(product, coupon) {
  const p = price(product);
  const c = coupon && Object.values(CONFIG.coupons).find(x => x.code === coupon);
  return c ? Math.round(p * (100 - c.pct)) / 100 : p;
}

export function buildCheckoutUrl(product, { coupon = '', source = '' } = {}) {
  const arm = getArm();
  const platform = CONFIG.checkout.platform;
  const vid = visitorId();
  const a = getAttribution();
  if (platform === 'mock') {
    return decorate('/checkout-mock/', { p: product, arm, coupon, from: source });
  }
  const base = (CONFIG.checkout.links[platform] || {})[product]?.[arm];
  if (!base) { console.error('[checkout] link ausente', platform, product, arm, '— PENDENTE #15'); return decorate('/checkout-mock/', { p: product, arm, coupon, from: source, missing: 1 }); }
  const extra = {};
  // src/sck: Hotmart/Kiwify usam p/ atribuição; xcod (Hotmart) carrega o visitor_id → volta no postback
  extra.src = a.src || a.utm_source || 'direct';
  extra.sck = a.sck || [a.utm_campaign, a.utm_content].filter(Boolean).join('|') || vid;
  if (platform === 'hotmart') extra.xcod = vid;
  else extra.vid = vid;
  if (coupon) extra[CONFIG.checkout.couponParam[platform]] = coupon;
  return decorate(base, extra);
}

/* Clique em CTA → InitiateCheckout (pixel + CAPI) → navega */
export function goCheckout(product, { coupon = '', source = '', eventName = 'cta_click' } = {}) {
  const url = buildCheckoutUrl(product, { coupon, source });
  const evt = track(eventName, { product, value: finalPrice(product, coupon), coupon, source, checkout_url: url });
  sessionStorage.setItem('eb_ic_event', evt.event_id);
  setTimeout(() => { location.href = url; }, 120);   // dá tempo do beacon sair
  return url;
}
