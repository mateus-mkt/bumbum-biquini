/* Helpers de UI compartilhados: pendências, countdown, vagas, preço, rodapé. */
import { CONFIG } from './config.js';
import { brl, installment, price } from './ab.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

export function applyFlags() {
  document.documentElement.classList.toggle('hide-pend-labels', !CONFIG.showPendingLabels);
  document.documentElement.classList.toggle('strict', !!CONFIG.compliance.strict);
}

/* data-price="front" → R$37 | data-inst="front" → 6x de R$6,17 | data-price-from="front" (soma ancoragem) */
export function fillPrices(root = document) {
  $$('[data-price]', root).forEach(el => { el.textContent = brl(price(el.dataset.price)); });
  $$('[data-inst]', root).forEach(el => { const p = CONFIG.products[el.dataset.inst]; el.textContent = `${p.installments}x de ${installment(price(el.dataset.inst), p.installments)}`; });
  $$('[data-anchor-total]', root).forEach(el => { el.textContent = brl(anchorTotal()); });
}
export function anchorTotal() { return CONFIG.appValue + CONFIG.bonus.reduce((s, b) => s + b.value, 0); }

export function vagas(now = new Date()) {
  const d = CONFIG.turma.vagasDia;
  if (!d) return Math.max(0, CONFIG.turma.vagasRestantes | 0);
  const min = now.getHours() * 60 + now.getMinutes();
  return Math.max(d.minimo, d.inicio - Math.floor(min / d.cadaMin));
}
export function turmaDate() { return new Date(CONFIG.turma.inicio); }
/* Fim da contagem: meia-noite de hoje (turma começa HOJE) ou a data da turma */
export function turmaFim() {
  if (!CONFIG.turma.comecaHoje) return turmaDate();
  const d = new Date(); d.setHours(24, 0, 0, 0); return d;
}
export const turmaLabel = () => (CONFIG.turma.comecaHoje ? 'HOJE' : fmtDate(turmaDate()));
export function fmtDate(d) { return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); }

/* Countdown até um timestamp. el recebe HH:MM:SS (ou Xd HH:MM:SS). */
export function countdown(el, until, onEnd) {
  const f = n => String(n).padStart(2, '0');
  const run = () => {
    let s = Math.max(0, Math.floor((until - Date.now()) / 1000));
    const d = Math.floor(s / 86400); s %= 86400;
    const txt = (d ? d + 'd ' : '') + f(Math.floor(s / 3600)) + ':' + f(Math.floor(s % 3600 / 60)) + ':' + f(s % 60);
    el.textContent = txt;
    if (until - Date.now() <= 0) { clearInterval(iv); onEnd && onEnd(); }
  };
  const iv = setInterval(run, 1000); run();
  return () => clearInterval(iv);
}

export function footer() {
  const e = CONFIG.empresa;
  return `<footer class="foot">
    <p><a href="/legal/privacidade.html">Política de Privacidade</a> · <a href="/legal/termos.html">Termos de Uso</a> · <a href="mailto:${e.email}">Contato</a></p>
    <p>Este site não é afiliado, associado, patrocinado ou endossado pelo Facebook, Instagram, Meta Platforms Inc., Google LLC, YouTube ou TikTok.</p>
    <p>Conteúdo educacional que não substitui orientação médica, fisioterapêutica ou nutricional. Sentiu dor na lombar, no quadril ou no joelho? Pare e procure um profissional.</p>
    <p class="pend-inline" data-pend="19">© 2026 ${e.razao} · CNPJ ${e.cnpj}</p>
  </footer>`;
}

export function answers() {
  try { return JSON.parse(localStorage.getItem('eb_quiz') || 'null') || { nome: '', r: {} }; } catch (e) { return { nome: '', r: {} }; }
}
export function nome() { return (answers().nome || CONFIG.quiz.nameFallback).split(' ')[0]; }
