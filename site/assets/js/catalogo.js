/* Catálogo único de produtos do app (aba Ofertas, Treinos, Home, combo).
   Cada item: liberado (comprou) → "Acessar"; bloqueado → capa + preço + "Desbloquear".
   Para vender um programa novo: 1 entrada em CONFIG.products, 1 entrada aqui e 1 módulo de conteúdo. */
import { CONFIG } from './config.js';
import { price, brl } from './ab.js';
import { OFFERS } from './bonus-content.js';

/* rota = onde o app abre o produto depois de liberado */
export const CATALOGO = [
  { id: 'acelerador', tag: 'SEU PLANO · 21 DIAS ACOMPANHADA', cat: 'Plano', capa: '/assets/img/capa-acelerador-v4.webp', rota: 'plano', resumo: 'O ritual acorda o bumbum; o Sob Medida faz você chegar no dia 21. Seu plano no seu horário, o diário com fotos que só você vê, a lupa dos movimentos, o ritual em áudio e 10 receitas de presente.' },
  { id: 'barriga',    tag: 'BARRIGA · 14 DIAS', cat: 'Corpo',       capa: '/assets/img/capa-barriga-v4.webp',    rota: 'barriga', resumo: '14 dias de hábitos simples, respiração guiada, Termômetro do Inchaço (veja a SUA barriga ao longo dos dias) e a Pausa Anti-Estufa de 3 minutos para o meio do expediente.' },
  { id: 'cha',        tag: 'SHOT · 7 CHÁS', cat: 'Corpo',       capa: '/assets/img/capa-cha-v3.webp',        rota: 'cha', resumo: 'O shot da manhã que acompanha o ritual: 7 chás de mercado com timer de preparo e uma agenda visual de 21 dias.' },
];

export const infoDe = id => CATALOGO.find(c => c.id === id);
export const nomeDe = id => CONFIG.products[id]?.name || id;
export const precoDe = id => price(id);
export const tituloDe = id => OFFERS[id]?.title || nomeDe(id);

/* produtos que ainda faltam (para o combo) */
export const faltam = has => CONFIG.products.combo.libera.filter(p => !has(p));
export const somaIndividual = ids => ids.reduce((s, p) => s + precoDe(p), 0);
export const economia = ids => Math.max(0, somaIndividual(ids) - precoDe('combo'));
/* O kit (preço fixo) só é oferecido quando falta mais de 1 produto E sai mais barato que somar o que falta.
   Ex.: quem já tem o Sob Medida vê Barriga + Shot = R$ 61,90 < R$ 97: nada de kit, só os produtos avulsos. */
export const kitVale = ids => ids.length >= 2 && economia(ids) > 0;
export { brl };
