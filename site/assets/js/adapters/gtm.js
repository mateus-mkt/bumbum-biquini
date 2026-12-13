/* Google Tag Manager — dataLayer recebe TODO evento (mock e live). Script só carrega em live com id. */
import { outbox } from '../outbox.js';

export default {
  name: 'gtm',
  init(cfg) {
    window.dataLayer = window.dataLayer || [];
    const id = cfg.tracking.gtm.id;
    if (cfg.tracking.mode !== 'live' || !id) return;
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const s = document.createElement('script');
    s.async = true; s.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
  },
  send(evt, cfg) {
    const payload = {
      event: 'eb_' + evt.name, eb_event: evt.name, event_id: evt.event_id,
      eb_page: evt.page, eb_arm: evt.arm, eb_angle: evt.angle, visitor_id: evt.visitor_id,
      ...flat(omitUserData(evt.props)),
    };
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(payload);
    outbox('gtm', payload);
  },
};

function flat(o, pre = 'eb_') {
  const out = {};
  Object.entries(o || {}).forEach(([k, v]) => { out[pre + k] = (v && typeof v === 'object') ? JSON.stringify(v) : v; });
  return out;
}

function omitUserData(p) { const { user_data, ...rest } = p || {}; return rest; }   // hash de telefone/e-mail só vai pro CAPI
