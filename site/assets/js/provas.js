/* Prova social: fotos de alunas (antes × depois, sem rosto) + contador.
   Fotos em CONFIG.provas (assets/img/provas/).
   REGRA: cada foto aparece UMA vez no funil inteiro (foto repetida gera descrédito).
   As fotos são distribuídas pelos lugares na ordem de prioridade abaixo; lugar sem foto some. */
import { CONFIG } from './config.js';

// [lugar, quantas fotos cabem] — ordem = prioridade
const PLACES = [['cover', 1], ['prova', 1], ['hero', 1], ['prova2', 1], ['full', 2], ['prepreco', Infinity]];

export function provasDe(place) {
  const all = CONFIG.provas || [];
  let i = 0;
  for (const [k, cap] of PLACES) {
    const take = all.slice(i, i + cap);
    if (k === place) return take;
    i += take.length;
  }
  return [];
}

const stars = () => CONFIG.alunas ? `<span class="prova-badge">⭐⭐⭐⭐⭐ <b>+${CONFIG.alunas.toLocaleString('pt-BR')} alunas</b></span>` : '';
const fig = (p, badge) => `<figure class="prova"><img src="${p.img}" alt="${p.alt || 'Antes e depois de aluna'}" decoding="async" width="800" height="496">${badge ? stars() : ''}</figure>`;
const pend = n => `<figure class="prova pend pend-box" data-pend="7"><span class="pend-tag">PENDENTE #7 — foto de aluna ${n} (antes × depois, sem rosto)</span>[ANTES / DEPOIS]</figure>`;

/* place: lugar no funil · fill: completa com mocks até este total · badge: estrelas + nº de alunas na 1ª foto */
export function provasStrip({ place, fill = 0, badge = false } = {}) {
  const real = provasDe(place);
  if (!real.length && !fill) return '';
  const items = real.map((p, i) => fig(p, badge && i === 0));
  for (let i = real.length; i < fill; i++) items.push(pend(i + 1));
  return `<div class="provas sensitive${items.length === 1 ? ' one' : ''}">${items.join('')}</div>`;
}

export function alunasLine() {
  return CONFIG.alunas ? `<p class="center social">⭐⭐⭐⭐⭐ <b>+${CONFIG.alunas.toLocaleString('pt-BR')} alunas</b></p>` : '';
}
