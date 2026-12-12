/* Prova social: fotos de alunas (antes × depois, sem rosto) + contador.
   Fotos em CONFIG.provas (assets/img/provas/). Slots vazios viram mock PENDENTE #7. */
import { CONFIG } from './config.js';

const stars = () => CONFIG.alunas ? `<span class="prova-badge">⭐⭐⭐⭐⭐ <b>+${CONFIG.alunas.toLocaleString('pt-BR')} alunas</b></span>` : '';
const fig = (p, badge) => `<figure class="prova"><img src="${p.img}" alt="${p.alt || 'Antes e depois de aluna'}" decoding="async" width="800" height="496">${badge ? stars() : ''}</figure>`;
const pend = n => `<figure class="prova pend pend-box" data-pend="7"><span class="pend-tag">PENDENTE #7 — foto ${n} de aluna (antes × depois, sem rosto)</span>[ANTES / DEPOIS]</figure>`;

/* max: quantas no máximo · from: começa nesta foto (volta p/ 0 se não houver) · fill: completa com mocks até max
   badge: estrelas + nº de alunas por cima da 1ª foto */
export function provasStrip({ max = 6, from = 0, fill = false, badge = false } = {}) {
  const all = CONFIG.provas || [];
  const real = (all.length > from ? all.slice(from) : all).slice(0, max);
  if (!real.length && !fill) return '';
  const items = real.map((p, i) => fig(p, badge && i === 0));
  if (fill) for (let i = real.length; i < max; i++) items.push(pend(i + 1));
  return `<div class="provas sensitive${items.length === 1 ? ' one' : ''}">${items.join('')}</div>`;
}

export function alunasLine() {
  return CONFIG.alunas ? `<p class="center social">⭐⭐⭐⭐⭐ <b>+${CONFIG.alunas.toLocaleString('pt-BR')} alunas</b></p>` : '';
}

export const resultadosVariam = '<p class="center small muted">Resultados variam de pessoa para pessoa.</p>';
