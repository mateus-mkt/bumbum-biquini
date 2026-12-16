/* Captura de contato p/ a recuperação por WhatsApp — teste A/B sticky (CONFIG.captura):
   - braço 'quiz':   nome + WhatsApp obrigatórios no fim do quiz, antes do resultado (tela `whatsapp` de quiz-data.js)
   - braço 'compra': WhatsApp + e-mail (e o nome, só se o quiz ainda não deu) numa janela ao clicar em comprar (antes de abrir a Cakto)
   Nos dois braços a Cakto abre pré-preenchida (checkout.js) e ninguém preenche duas vezes: o contato fica no aparelho.
   Validação do celular: DDD brasileiro existente + 11 dígitos com 9 na frente (ou 10 dígitos), 55/0 na frente aceitos; repetição "11111111" barrada. O resto é no servidor. */
import { CONFIG } from './config.js';
import { store, visitorId } from './attribution.js';
import { getCaptura } from './ab.js';
import { track } from './track.js';
import { postJSON } from './outbox.js';

const KEY = 'eb_contato';
export const contato = () => store.get(KEY) || {};
export function salvarContato(c) {
  const atual = contato();
  const novo = { ...atual, ...Object.fromEntries(Object.entries(c).filter(([, v]) => v)) };
  store.set(KEY, novo);
  if (novo.email) store.set('eb_email', store.get('eb_email') || novo.email);
  return novo;
}

/* só dígitos; tira o 55 do começo; válido = 10 ou 11 dígitos (DDD + número) */
export function digitos(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  return d.replace(/^0+/, '');   // 0 de "interurbano" na frente ("011 91234-5678")
}
const DDDS = new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '));
export const foneOk = v => {
  const d = digitos(v);
  if (!(d.length === 10 || d.length === 11) || !DDDS.has(d.slice(0, 2))) return false;
  if (d.length === 11 && d[2] !== '9') return false;   // celular tem 9 na frente; faltando 1 dígito num celular cai aqui
  return !/^(\d)\1+$/.test(d.slice(2));              // 11111111…
};
export const fone55 = v => '55' + digitos(v);
export const emailOk = v => /^[^@\s]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/.test(String(v || '').trim());

/* máscara (11) 91234-5678 enquanto digita */
export function mascara(input) {
  input.addEventListener('input', () => {
    const d = digitos(input.value).slice(0, 11);
    const corte = d.length === 11 ? 7 : 6;   // celular (9 dígitos) ou fixo (8)
    input.value = d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2, corte)}${d.length > corte ? '-' + d.slice(corte) : ''}` : d;
  });
}

async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

/* envia o lead (banco eb via eb-form) + evento Lead (Pixel/CAPI com telefone/e-mail em hash) */
export async function enviarLead({ nome, phone, email, source, respostas }) {
  const ph = phone ? await sha256(phone) : null;
  const em = email ? await sha256(email.trim().toLowerCase()) : null;
  const user_data = {};
  if (ph) user_data.ph = [ph];
  if (em) user_data.em = [em];
  track('lead', { user_data, source, captura: getCaptura(), tem_email: !!email });
  postJSON(CONFIG.n8n.lead, { tipo: 'lead', source, captura: getCaptura(), phone, nome, email, respostas, visitor_id: visitorId(), at: new Date().toISOString() });
}

/* braço 'compra': precisa pedir antes de abrir o checkout? */
export function precisaCapturar(product) {
  if (product !== 'front' || getCaptura() !== 'compra') return false;
  const c = contato();
  return !(c.phone && c.email);
}

const esc = s => String(s || '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

/* janela do braço 'compra'. Resolve com o contato quando ela confirma; rejeita se fechar. */
export function abrirCaptura({ source = '' } = {}) {
  return new Promise((resolve, reject) => {
    const c = contato();
    let nomeQuiz = '';
    try { nomeQuiz = (JSON.parse(localStorage.getItem('eb_quiz') || 'null') || {}).nome || ''; } catch (e) { /* ok */ }
    const nomeConhecido = String(c.nome || nomeQuiz || '').trim();   // quem passou pelo quiz já deu o nome: não pede de novo
    const m = document.createElement('div');
    m.className = 'modal cap-modal';
    m.innerHTML = `<div class="card cap-card" role="dialog" aria-modal="true" aria-labelledby="cap-h">
      <button class="cap-x" type="button" aria-label="Fechar">×</button>
      <h2 id="cap-h">Falta só isso pra liberar o seu acesso</h2>
      <p class="cap-sub">Seus dados já vão preenchidos no pagamento. Se precisar, te aviso pelo WhatsApp.</p>
      ${nomeConhecido ? '' : '<label class="cap-l">Seu nome<input id="cap-nome" class="inp" autocomplete="name" maxlength="60"></label>'}
      <label class="cap-l">Seu WhatsApp com DDD<input id="cap-tel" class="inp" inputmode="tel" autocomplete="tel-national" placeholder="(11) 91234-5678" maxlength="22" value="${esc(c.phone ? digitos(c.phone) : '')}"></label>
      <label class="cap-l">Seu melhor e-mail (o acesso chega nele)<input id="cap-email" class="inp" type="email" inputmode="email" autocomplete="email" maxlength="120" value="${esc(c.email || '')}"></label>
      <p class="cap-err" id="cap-err" aria-live="polite"></p>
      <button class="btn pulse" id="cap-ok" type="button">Ir para o pagamento →</button>
      <p class="cap-safe">🔒 Pagamento seguro pela Cakto · Garantia de 7 dias</p>
    </div>`;
    document.body.appendChild(m);
    const $ = s => m.querySelector(s);
    const tel = $('#cap-tel'), err = $('#cap-err');
    mascara(tel);
    if (tel.value) tel.dispatchEvent(new Event('input'));
    track('capture_view', { where: 'compra', source });
    const fechar = motivo => { m.remove(); track('capture_close', { where: 'compra', source, motivo }); reject(new Error('fechou')); };
    $('.cap-x').onclick = () => fechar('x');
    m.addEventListener('click', e => { if (e.target === m) fechar('fora'); });
    setTimeout(() => ($('#cap-nome') || tel).focus(), 50);
    $('#cap-ok').onclick = () => {
      const nome = $('#cap-nome') ? $('#cap-nome').value.trim() : nomeConhecido, email = $('#cap-email').value.trim();
      const erros = [];
      if (!nome) erros.push('nome');
      if (!foneOk(tel.value)) erros.push('whatsapp');
      if (!emailOk(email)) erros.push('email');
      if (erros.length) {
        err.textContent = erros.includes('whatsapp') ? 'Confere o número: DDD + número, só os dígitos.' : erros.includes('email') ? 'Confere o e-mail.' : 'Coloca o seu nome.';
        [['nome', '#cap-nome'], ['whatsapp', '#cap-tel'], ['email', '#cap-email']].forEach(([k, s]) => { const el = $(s); if (el) el.classList.toggle('bad', erros.includes(k)); });
        track('capture_invalid', { where: 'compra', campos: erros, digitos: digitos(tel.value).length });
        return;
      }
      const phone = fone55(tel.value);
      const novo = salvarContato({ nome, phone, email });
      enviarLead({ nome, phone, email, source: 'compra' });
      track('capture_submit', { where: 'compra', source });
      m.remove();
      resolve(novo);
    };
  });
}
