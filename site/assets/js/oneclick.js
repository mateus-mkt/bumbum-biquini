/* Upsell/downsell: aceitar e recusar.
   - platform 'none': aceitar só rastreia (checkout desligado).
   - mock + comprou no cartão: one-click (compra direto, sem checkout).
   - Pix (ou plataforma real sem one-click): vai pro checkout do produto. */
import { CONFIG } from './config.js';
import { track } from './track.js';
import { decorate } from './attribution.js';
import { goCheckout, platform, finalPrice } from './checkout.js';
import { approve, fireBrowserPurchases, lastMethod } from './purchase.js';
import { price } from './ab.js';

export function offerPage(kind, product, declineTo) {
  fireBrowserPurchases();   // Purchase do produto anterior no browser (mesmo event_id do server)
  const value = price(product);
  track(kind + '_view', { product, value, method_prev: lastMethod() });

  return {
    accept(source = kind) {
      track(kind + '_accept', { product, value, source });
      const pf = platform();
      if (pf === 'mock' && lastMethod() === 'card') {
        approve({ product, value: finalPrice(product, ''), coupon: '', method: 'card_oneclick', customer: {} });
        location.href = decorate('/obrigado/');
        return;
      }
      goCheckout(product, { source: kind, eventName: kind + '_checkout' });
    },
    decline() {
      track(kind + '_decline', { product, value });
      location.href = decorate(declineTo);
    },
  };
}

export const productName = p => CONFIG.products[p].name;
