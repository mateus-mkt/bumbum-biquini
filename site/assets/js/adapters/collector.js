/* Coletor próprio: TODO evento vai pro banco da Escola (Postgres) via n8n (CONFIG.n8n.collect).
   - Lote: junta os eventos por ~400 ms (o quiz dispara vários seguidos) e manda de uma vez.
   - Eventos que antecedem uma navegação (clique no checkout, fim do quiz, aceite do upsell) saem na hora.
   - pagehide / aba escondida: esvazia a fila com sendBeacon (não se perde o último evento).
   - capi:true marca os eventos que o n8n repassa à Meta CAPI (mesmo event_id do Pixel = dedupe).
   - evt.private (ex.: nome do quiz) e o e-mail conhecido no aparelho vão SÓ pra cá: nunca pro PostHog/GTM/Pixel.
   O n8n descobre IP e user agent pelo request e marca robô (revisão de anúncio da Meta, headless). */
import { outbox, postJSON } from '../outbox.js';
import { customData } from './meta-pixel.js';

const MAX_LOTE = 20;
const ESPERA = 400;
const NA_HORA = /^(cta_click|exit_offer_click|quiz_complete|lead|page_leave|chat_leave|.*_offer_view|purchase|.*_checkout|.*_accept|.*_pix_pago|app_login_submit|upsell_to_app|vsl_saida|upsell_tela_saida|upsell_fim)$/;

let fila = [];
let timer = null;
let cfgRef = null;

function quem() {
  try {
    const s = JSON.parse(localStorage.getItem('eb_session') || 'null');
    const e = (s && s.email) || JSON.parse(localStorage.getItem('eb_email') || 'null') || '';
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? { email: String(e).toLowerCase() } : undefined;
  } catch (e) { return undefined; }
}

function flush() {
  clearTimeout(timer); timer = null;
  if (!fila.length || !cfgRef) return;
  while (fila.length) {
    const events = fila.splice(0, MAX_LOTE);
    const body = { v: 1, sent_at: Date.now(), who: quem(), events };
    if (cfgRef.tracking.mode === 'live' && cfgRef.n8n.collect) postJSON(cfgRef.n8n.collect, body);
    outbox('collector', body);
  }
}

export default {
  name: 'collector',
  init(cfg) {
    cfgRef = cfg;
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  },
  send(evt, cfg) {
    cfgRef = cfg;
    const std = cfg.tracking.metaMap[evt.name];
    const capi = !!std && cfg.tracking.capiEvents.includes(evt.name);
    fila.push({
      event_id: evt.event_id, name: evt.name, ts: evt.ts, url: evt.url, referrer: evt.referrer,
      visitor_id: evt.visitor_id, session_id: evt.session_id, arm: evt.arm, angle: evt.angle, page: evt.page,
      funnel_id: evt.funnel_id, funnel_version: evt.funnel_version, attribution: evt.attribution, props: evt.props,
      ...(evt.captura ? { captura: evt.captura } : {}),   // braço do A/B de captura: sem isso o banco não separa quem abandonou
      ...(evt.private ? { private: evt.private } : {}),
      capi, ...(capi ? { meta: { event_name: std, custom_data: customData(evt) } } : {}),
    });
    if (NA_HORA.test(evt.name) || fila.length >= MAX_LOTE) flush();
    else if (!timer) timer = setTimeout(flush, ESPERA);
  },
  flush,
};
