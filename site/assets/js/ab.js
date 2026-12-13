/* Braço de preço (sticky por visitante) e ângulo do anúncio de origem. */
import { CONFIG, ANGLES } from './config.js';
import { store } from './attribution.js';

export function getArm() {
  const q = new URLSearchParams(location.search).get('arm');
  const arms = Object.keys(CONFIG.ab.arms);
  if (q && arms.includes(q)) { store.set('eb_arm', q); return q; }
  let a = store.get('eb_arm');
  if (a && arms.includes(a) && CONFIG.ab.arms[a] > 0) return a;   // braço salvo com peso 0 (ex.: '67' de quem já visitou antes) é descartado: só ?arm= força
  const total = arms.reduce((s, k) => s + CONFIG.ab.arms[k], 0);
  let r = Math.random() * total;
  a = arms.find(k => (r -= CONFIG.ab.arms[k]) < 0) || CONFIG.ab.defaultArm;
  store.set('eb_arm', a);
  return a;
}

/* ?a=praia  ou  utm_content contendo a chave (ex.: "g2_praia_corpoA") */
export function getAngle() {
  const q = new URLSearchParams(location.search);
  const keys = Object.keys(ANGLES);
  let a = q.get('a');
  if (!a) {
    const uc = (q.get('utm_content') || '').toLowerCase();
    a = keys.find(k => uc.includes(k));
  }
  if (a && keys.includes(a)) { store.set('eb_angle', a); return a; }
  return store.get('eb_angle') || 'paradoxo';
}

export function price(product, arm = getArm()) {
  return CONFIG.products[product].price[arm];
}
export const brl = v => 'R$' + (Number.isInteger(v) ? v : v.toFixed(2)).toString().replace('.', ',');
export const installment = (v, n) => brl(Math.round((v / n) * 100) / 100);
