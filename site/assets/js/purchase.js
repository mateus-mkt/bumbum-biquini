/* Compras: simulação do que a PLATAFORMA faria (postback → n8n → CAPI)
   e o disparo browser do Purchase com o MESMO event_id (dedupe na Meta). */
import { CONFIG } from './config.js';
import { track } from './track.js';
import { outbox, postJSON } from './outbox.js';
import { uuid, carryParams, visitorId } from './attribution.js';
import { getArm } from './ab.js';
import { grant } from './entitlements.js';

const KEY = 'eb_orders';
export const orders = () => JSON.parse(sessionStorage.getItem(KEY) || '[]');
const saveOrders = o => sessionStorage.setItem(KEY, JSON.stringify(o));

/* Payload no formato normalizado que o n8n espera (docs/n8n-contratos.md) */
export function platformPostback(event, data) {
  const body = {
    platform: CONFIG.checkout.platform, event, ts: new Date().toISOString(),
    order_id: data.order_id, event_id: data.event_id, product: data.product, arm: getArm(),
    value: data.value, currency: 'BRL', coupon: data.coupon || '', method: data.method || '',
    customer: data.customer || {},
    tracking: { visitor_id: visitorId(), ...carryParams() },
  };
  if (CONFIG.n8n.postback) postJSON(CONFIG.n8n.postback, body);
  outbox('platform_postback', body);
  return body;
}

/* Venda aprovada (no mock, chamada pela página do checkout simulado) */
export function approve({ product, value, coupon, method, customer }) {
  const order = { order_id: 'MOCK-' + Math.random().toString(36).slice(2, 8).toUpperCase(), event_id: uuid(), product, value, coupon, method, customer, browserFired: false };
  platformPostback('purchase_approved', order);
  // lado servidor: n8n manda Purchase p/ CAPI com este event_id
  // venda SIMULADA: com tracking 'live' não vai a destino nenhum (antes um ?ck=mock em produção virava Purchase falso no Pixel/CAPI)
  track('purchase', { product, value, coupon, method, order_id: order.order_id, side: 'server' }, { eventId: order.event_id, only: CONFIG.tracking.mode === 'live' ? [] : ['capi'] });
  grant(product, { order_id: order.order_id, method });
  const list = orders(); list.push(order); saveOrders(list);
  return order;
}

/* Na página seguinte (upsell/obrigado): Purchase no browser, mesmo event_id */
export function fireBrowserPurchases() {
  const list = orders();
  list.filter(o => !o.browserFired).forEach(o => {
    track('purchase', { product: o.product, value: o.value, coupon: o.coupon, method: o.method, order_id: o.order_id, side: 'browser' },
      { eventId: o.event_id, only: CONFIG.tracking.mode === 'live' ? [] : ['meta', 'gtm', 'posthog', 'clarity'] });   // pedidos daqui são sempre do checkout simulado
    o.browserFired = true;
  });
  saveOrders(list);
}

export const lastMethod = () => { const o = orders(); return o.length ? o[o.length - 1].method : ''; };
