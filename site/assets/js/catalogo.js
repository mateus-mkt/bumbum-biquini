/* Catálogo único de produtos do app (aba Ofertas, Treinos, Home, combo).
   Cada item: liberado (comprou) → "Acessar"; bloqueado → capa + preço + "Desbloquear".
   Para vender um programa novo: 1 entrada em CONFIG.products, 1 entrada aqui e 1 módulo de conteúdo. */
import { CONFIG } from './config.js';
import { price, brl } from './ab.js';
import { OFFERS } from './bonus-content.js';

/* rota = onde o app abre o produto depois de liberado */
export const CATALOGO = [
  { id: 'acelerador', tag: 'SEU PLANO · 21 DIAS NO SEU HORÁRIO', cat: 'Plano', capa: '/assets/img/capa-acelerador-v4.webp', rota: 'plano', resumo: 'O ritual acorda o bumbum; o Sob Medida faz você chegar no dia 21. Seu plano no seu horário, o diário com fotos que só você vê, a lupa dos movimentos, o ritual em áudio e 10 receitas de presente.' },
  { id: 'barriga',    tag: 'BARRIGA · 14 DIAS', cat: 'Corpo',       capa: '/assets/img/capa-barriga-v4.webp',    rota: 'barriga', resumo: '14 dias de hábitos simples, respiração guiada, Termômetro do Inchaço (veja a SUA barriga ao longo dos dias) e a Pausa Anti-Estufa de 3 minutos para o meio do expediente.' },
  { id: 'lisinho',    tag: 'PELE · 5 MIN NO BANHO', cat: 'Corpo', capa: '/assets/img/capa-lisinho-v2.webp',    rota: 'lisinho', resumo: 'Não adianta o bumbum empinar e chegar no biquíni com bolinha e pele de lixa. A rotina de 5 minutos no banho pra pele do bumbum ficar lisinha e macia.' },
  { id: 'cadeira',    tag: 'PAUSAS · 1 MIN SENTADA', cat: 'Corpo', capa: '/assets/img/capa-cadeira-v1.webp',   rota: 'cadeira', resumo: 'A cadeira faz o bumbum dormir de novo às 10h. 5 pausas de 1 minuto, sentada, sem ninguém perceber, com lembrete no app.' },
  { id: 'vespera',    tag: 'DIA IMPORTANTE · 1 MANHÃ', cat: 'Corpo', capa: '/assets/img/capa-vespera-v1.webp', rota: 'vespera', resumo: 'O roteiro da manhã de um dia que importa (festa, viagem, foto): a peça que valoriza, 2 minutos de ativação antes de se vestir e a pose da foto.' },
  { id: 'cha',        tag: 'SHOT · 7 CHÁS', cat: 'Corpo',       capa: '/assets/img/capa-cha-v3.webp',        rota: 'cha', resumo: 'O shot da manhã do bumbum: o hábito de 2 minutos que fecha o ritual. 7 chás de mercado, timer de preparo e agenda de 21 dias.' },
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
   Ex.: quem só falta Shot + Cadeira vê R$ 64 < R$ 97: nada de kit, só os produtos avulsos. */
export const kitVale = ids => ids.length >= 2 && economia(ids) > 0;
export { brl };
