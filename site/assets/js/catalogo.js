/* Catálogo único de produtos do app (aba Ofertas, Treinos, Home, combo).
   Cada item: liberado (comprou) → "Acessar"; bloqueado → capa + preço + "Desbloquear".
   Para vender um programa novo: 1 entrada em CONFIG.products, 1 entrada aqui e 1 módulo de conteúdo. */
import { CONFIG } from './config.js';
import { price, brl } from './ab.js';
import { OFFERS } from './bonus-content.js';

/* rota = onde o app abre o produto depois de liberado */
export const CATALOGO = [
  { id: 'acelerador', tag: 'PRATO · 21 DIAS PRONTOS', cat: 'Alimentação', capa: '/assets/img/capa-acelerador-v3.webp', rota: 'prato', resumo: 'O cardápio pronto que faz o bumbum encher sem a barriga ir junto: 84 refeições, lista de compras e 10 receitas de presente. O ritual acorda, o prato enche.' },
  { id: 'lista',      tag: 'MERCADO · LISTA PRONTA', cat: 'Alimentação', capa: '/assets/img/capa-lista-v3.webp',      rota: 'prato', resumo: 'O que pôr no carrinho pro bumbum encher e o que cortar hoje porque vai direto pra barriga. Sem cardápio, sem enrolação: é só ir ao mercado.' },
  { id: 'barriga',    tag: 'BARRIGA · 14 DIAS', cat: 'Corpo',       capa: '/assets/img/capa-barriga-v3.webp',    rota: 'barriga', resumo: 'A barriga que te faz pegar a canga. 14 dias de hábitos simples e a respiração de 2 minutos, na cama, pra desinchar e tirar o inchaço do caminho do bumbum.' },
  { id: 'cha',        tag: 'SHOT · 7 CHÁS ASIÁTICOS', cat: 'Corpo',       capa: '/assets/img/capa-cha-v3.webp',        rota: 'cha', resumo: 'O shot da manhã que acompanha o ritual: 7 chás de mercado e uma agenda pronta de 21 dias pra você acordar com a barriga mais leve.' },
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
