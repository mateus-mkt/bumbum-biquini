/* Pix na tela do chat de upsell.
   Quem pagou o front no Pix vê o QR Code aqui, no próprio chat, sem ir pro checkout. Quem pagou no cartão segue o 1-clique da Cakto.
   Tudo passa pelo n8n (workflow "Escola · Pix na tela (upsell)"): o segredo da API da Cakto nunca chega ao navegador, e o valor/oferta
   são decididos no servidor. Qualquer falha devolve null/false e o chat cai no checkout normal. Contratos em docs/n8n-contratos.md. */
import { CONFIG } from './config.js';
import { carryParams, visitorId } from './attribution.js';
import qrcode from './vendor/qrcode.js';

async function getJSON(url, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { cache: 'no-store', signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) { return null; } finally { clearTimeout(t); }
}

const qs = o => Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');

/* Como o comprador pagou o front? O n8n sabe pelo webhook da Cakto (campo paymentMethod da venda aprovada).
   → 'pix'    : pagou no Pix há pouco e ainda não tem o Prato → QR Code na tela
   → 'cartao' : cartão/Apple Pay/Google Pay → botão 1-clique da Cakto
   → 'outro'  : PicPay, Pagaleve, Parcelamento Inteligente, cartão+Pix… → checkout normal (o 1-clique só é garantido p/ cartão e Pix)
   → ''       : não deu pra saber (sem webhook ainda, timeout, erro) → segue o fluxo de sempre (1-clique com fallback) */
const CARTAO = ['credit_card', 'debit_card', 'threeDs', 'applepay', 'googlepay', 'multi_card'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/* A página de upsell aberta pela Cakto nem sempre traz o e-mail na URL, e o e-mail guardado no aparelho pode ser de uma compra
   antiga (outra pessoa ou outro e-mail no mesmo celular). Por isso vão os dois, e-mail e visitor_id (sck): o n8n acha o front
   mais recente por qualquer um deles e devolve o e-mail dessa compra. → { metodo, email } (email só se for válido). */
export async function metodoDoFront({ email, vid, p } = {}) {   // p = produto do upsell ('acomp'); sem p = Sob Medida (chat antigo)
  const u = CONFIG.n8n.pixInfo;
  if (!u || (!email && !vid)) return { metodo: '', email: '' };
  const j = await getJSON(`${u}?${qs({ e: email, v: vid, p })}`, 3500);
  if (j && j.ok === true && j.ja_tem === true) return { metodo: '', email: '', jaTem: true };
  if (!j || j.ok !== true || j.recente !== true) return { metodo: '', email: '' };
  const em = EMAIL_RE.test(String(j.email || '')) ? String(j.email).toLowerCase() : '';
  const m = String(j.metodo || '');
  let metodo = '';
  if (m === 'pix') metodo = 'pix';
  else if (CARTAO.includes(m)) metodo = 'cartao';
  else if (m) metodo = 'outro';
  return { metodo, email: em };
}

/* Cria a cobrança Pix. kind: 'oferta' | 'downsell'. → { ok:true, qr, expira, valor, desde } | { ok:false } */
/* O chat chama a 1ª oferta de 'upsell'; o n8n só conhece 'oferta' e 'downsell' (senão responde oferta_invalida). */
const ofertaDoN8n = kind => (kind === 'downsell' ? 'downsell' : 'oferta');
export async function pixCriar(email, kind, p) {
  const u = CONFIG.n8n.pixCriar;
  if (!u || !email) return { ok: false };
  const j = await getJSON(`${u}?${qs({ e: email, o: ofertaDoN8n(kind), p, sck: visitorId(), ...carryParams() })}`, 25000);
  return j && j.ok === true && typeof j.qr === 'string' && j.qr.length > 20 ? j : { ok: false, jaTem: !!j && (j.ja_tem === true || j.reason === 'ja_tem') };
}

/* O Pix dessa oferta já foi pago? (a venda aprovada chega pelo webhook da Cakto → tabela Vendas) */
export async function pixPago(email, kind, desde, p) {
  const u = CONFIG.n8n.pixStatus;
  if (!u) return false;
  const j = await getJSON(`${u}?${qs({ e: email, o: ofertaDoN8n(kind), d: desde, p })}`, 6000);
  return !!(j && j.ok === true && j.pago === true);
}

/* QR Code como SVG (o código copia-e-cola do Pix vira o desenho; nada de serviço externo) */
export function qrSvg(texto) {
  const q = qrcode(0, 'M');
  q.addData(String(texto));
  q.make();
  const n = q.getModuleCount(), m = 2;                 // m = margem (módulos) em volta
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  const s = n + m * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges" role="img" aria-label="QR Code do Pix"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch (e) { /* cai no fallback */ }
  try {
    const t = document.createElement('textarea');
    t.value = texto; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.appendChild(t); t.select(); t.setSelectionRange(0, texto.length);
    const ok = document.execCommand('copy'); t.remove(); return ok;
  } catch (e) { return false; }
}
