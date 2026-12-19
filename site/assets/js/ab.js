/* Braço de preço (sticky por visitante) e ângulo do anúncio de origem. */
import { CONFIG, ANGLES } from './config.js';
import { store } from './attribution.js';
import { qaHost } from './qa.js';

export function getArm() {
  const q = qaHost() ? new URLSearchParams(location.search).get('arm') : null;   // ?arm= só em QA (ver qa.js)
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

/* Braço da captura de contato (sticky por visitante): 'quiz' = WhatsApp no fim do quiz | 'compra' = janela ao clicar em comprar.
   ?cap=quiz|compra força (QA). Ver captura.js. */
export function getCaptura() {
  const arms = CONFIG.captura?.arms || {};
  const keys = Object.keys(arms);
  if (!keys.length) return 'nenhum';
  const q = new URLSearchParams(location.search).get('cap');
  if (q && keys.includes(q)) { store.set('eb_cap', q); return q; }
  let a = store.get('eb_cap');
  if (a && keys.includes(a) && arms[a] > 0) return a;
  const total = keys.reduce((s, k) => s + arms[k], 0);
  if (!total) return 'nenhum';
  let r = Math.random() * total;
  a = keys.find(k => (r -= arms[k]) < 0) || keys[0];
  store.set('eb_cap', a);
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
