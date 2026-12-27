/* ============================================================
   Camada única de rastreamento.
   track(nome, props) → evento enriquecido → fan-out p/ todos os destinos.
   mode 'mock': nenhum script externo; tudo vai p/ console, localStorage
   (eb_events / eb_outbox) e painel ?debug=1.
   ============================================================ */
import { limparTexto } from './privado.js';   // 1º import: tira o e-mail da barra de endereço (e protege o armazenamento) antes de tudo
import { CONFIG } from './config.js';
import { push, outbox } from './outbox.js';
import { captureAttribution, getAttribution, visitorId, sessionId, uuid, decorateInternalLinks } from './attribution.js';
import { getArm, getAngle, getCaptura } from './ab.js';

import metaPixel from './adapters/meta-pixel.js';
import capi from './adapters/capi-n8n.js';
import gtm from './adapters/gtm.js';
import posthog from './adapters/posthog.js';
import clarity from './adapters/clarity.js';
import utmify from './adapters/utmify.js';
import collector from './adapters/collector.js';

/* collector = banco próprio (todos os eventos); capi = só log local do corpo da CAPI (o envio sai pelo collector) */
const ADAPTERS = [gtm, metaPixel, capi, posthog, clarity, utmify, collector];
export { outbox };
let PAGE = 'unknown';
let ready = false;
/* carga_id: uma por carregamento de página (separa quem recarregou). `sempre`: o que a página quer em todo evento dela (contexto). */
const CARGA = uuid().slice(0, 8);
let sempre = {};
export function comContexto(props) { sempre = { ...sempre, ...props }; }
/* e-mail ficou conhecido no meio da visita: quem usa (PostHog, só o hash) atualiza */
export function emailConhecido() { ADAPTERS.forEach(a => { try { a.email && a.email(CONFIG); } catch (e) { /* ok */ } }); }

export function context() {
  return {
    visitor_id: visitorId(), session_id: sessionId(),
    arm: getArm(), angle: getAngle(), captura: getCaptura(), page: PAGE,
    funnel_id: CONFIG.funnel.id, funnel_version: CONFIG.funnel.version,
  };
}

/* opts.eventId: reaproveita id (dedupe browser × server). opts.only: limita destinos.
   opts.private: dados pessoais (ex.: nome) que vão SÓ pro coletor (banco próprio), nunca pros analytics. */
export function track(name, props = {}, opts = {}) {
  const evt = {
    event_id: opts.eventId || uuid(),
    name,
    ts: Date.now(),
    url: limparTexto(location.href.split('#')[0]),
    referrer: limparTexto(document.referrer || ''),
    ...context(),
    attribution: getAttribution(),
    props: { ...sempre, ...props, carga_id: CARGA },
  };
  if (opts.private) Object.defineProperty(evt, 'private', { value: opts.private, enumerable: false });   // fora do log local/painel
  push('eb_events', evt);
  if (CONFIG.tracking.mode === 'mock' || isDebug()) console.debug('%c[track]', 'color:#C4664A;font-weight:700', name, props, evt.event_id);
  ADAPTERS.forEach(a => {
    if (opts.only && !opts.only.includes(a.name)) return;
    try { a.send(evt, CONFIG); } catch (e) { console.warn('[track] adapter', a.name, e); }
  });
  window.dispatchEvent(new CustomEvent('eb:track', { detail: evt }));
  return evt;
}

export function isDebug() {
  const q = new URLSearchParams(location.search);
  if (q.has('debug')) sessionStorage.setItem('eb_debug', q.get('debug') === '0' ? '0' : '1');
  return sessionStorage.getItem('eb_debug') === '1';
}

/* Chamar 1x por página */
export function initTracking(page, pageProps = {}) {
  if (ready) return;
  ready = true;
  PAGE = page;
  if (['upsell', 'downsell', 'obrigado', 'app'].includes(page)) sessionStorage.removeItem('eb_ck_out');   // comprou: não mostrar o 50% de "voltou do checkout"
  captureAttribution();
  const ctx = context();
  ADAPTERS.forEach(a => { try { a.init(CONFIG, ctx); } catch (e) { console.warn('[track] init', a.name, e); } });
  decorateInternalLinks();
  track('page_view', { page, ...pageProps });
  if (isDebug()) import('./debug-panel.js').then(m => m.mountDebugPanel());
  // tempo na página e saída (sinal p/ diagnóstico de queda)
  const t0 = Date.now();
  addEventListener('pagehide', () => track('page_leave', { page, seconds: Math.round((Date.now() - t0) / 1000) }, { only: ['gtm', 'posthog', 'collector'] }), { once: true });
}
