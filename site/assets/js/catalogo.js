/* Catálogo único de produtos do app (aba Ofertas, Treinos, Home, combo).
   Cada item: liberado (comprou) → "Acessar"; bloqueado → capa + preço + "Desbloquear".
   Para vender um programa novo: 1 entrada em CONFIG.products, 1 entrada aqui e 1 módulo de conteúdo. */
import { CONFIG } from './config.js';
import { price, brl } from './ab.js';
import { OFFERS } from './bonus-content.js';

/* rota = onde o app abre o produto depois de liberado */
export const CATALOGO = [
  { id: 'acelerador', tag: 'ALIMENTAÇÃO · CARDÁPIO 21 DIAS', cat: 'Alimentação', capa: '/assets/img/capa-acelerador-sq.webp', rota: 'prato', resumo: 'Cardápio de 21 dias, lista de compras, regra do prato e 10 receitas. O ritual acorda, o prato enche.' },
  { id: 'lista',      tag: 'ALIMENTAÇÃO · O ESSENCIAL', cat: 'Alimentação', capa: '/assets/img/capa-lista-sq.webp',      rota: 'prato', resumo: 'O que pôr no prato pra o bumbum encher e o que cortar porque vai direto pra barriga.' },
  { id: 'barriga',    tag: 'PROTOCOLO · BARRIGA EM 14 DIAS', cat: 'Corpo',       capa: '/assets/img/capa-barriga-sq.webp',    rota: 'barriga', resumo: 'Protocolo de 14 dias pra desinchar a barriga, com checklist diário e a respiração que murcha.' },
  { id: 'cha',        tag: 'BÔNUS · SHOT ATIVA BUMBUM', cat: 'Corpo',       capa: '/assets/img/capa-cha-sq.webp',        rota: 'cha', resumo: '7 chás, a agenda da semana e 6 boosters pra desinchar e sustentar o ritual. Plano de 21 dias.' },
];

export const infoDe = id => CATALOGO.find(c => c.id === id);
export const nomeDe = id => CONFIG.products[id]?.name || id;
export const precoDe = id => price(id);
export const tituloDe = id => OFFERS[id]?.title || nomeDe(id);

/* produtos que ainda faltam (para o combo) */
export const faltam = has => CONFIG.products.combo.libera.filter(p => !has(p));
export const somaIndividual = ids => ids.reduce((s, p) => s + precoDe(p), 0);
export const economia = ids => Math.max(0, somaIndividual(ids) - precoDe('combo'));
export { brl };
