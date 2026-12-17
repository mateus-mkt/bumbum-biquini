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

/* Capa do quiz: a 1ª prova em zoom. Duas metades (ANTES | DEPOIS) cortadas com object-fit: cover, então a foto preenche
   a caixa em qualquer altura (sem faixa branca); as etiquetas são HTML porque o zoom cortaria as que vêm na imagem.
   Sem metades (p.capa) cai na faixa normal. */
export function provaCapa() {
  const p = provasDe('cover')[0];
  if (!p || !p.capa) return provasStrip({ place: 'cover', badge: true });
  const half = (src, lab, cls) => `<div class="pc-half"><img src="${src}" alt="" decoding="async"><span class="pc-lab ${cls}">${lab}</span></div>`;
  return `<figure class="prova-capa sensitive" role="img" aria-label="${p.alt || 'Antes e depois de aluna'}">${half(p.capa[0], 'ANTES', 'a')}${half(p.capa[1], 'DEPOIS', 'd')}${stars()}</figure>`;
}
