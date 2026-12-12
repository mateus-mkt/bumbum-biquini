/* Meta Pixel (browser). Dedupe com CAPI via eventID = event_id. */
import { outbox } from '../outbox.js';

let loaded = false;

export default {
  name: 'meta',
  init(cfg, ctx) {
    const id = cfg.tracking.meta.pixelId;
    if (cfg.tracking.mode !== 'live' || !id || loaded) return;
    loaded = true;
    /* snippet oficial do Pixel */
    !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments) }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s) }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', id, { external_id: ctx.visitor_id });
  },
  send(evt, cfg) {
    const std = cfg.tracking.metaMap[evt.name];
    if (!std && !cfg.tracking.sendCustomToMeta) return;
    const data = customData(evt);
    const call = std ? ['track', std, data, { eventID: evt.event_id }] : ['trackCustom', evt.name, data, { eventID: evt.event_id }];
    if (cfg.tracking.mode === 'live' && window.fbq) window.fbq(...call);
    outbox('meta', { call });
  },
};

export function customData(evt) {
  const p = evt.props || {};
  const d = { content_name: p.product || p.page || evt.page, arm: evt.arm, angle: evt.angle };
  if (p.value != null) { d.value = p.value; d.currency = 'BRL'; }
  if (p.product) { d.content_ids = [p.product]; d.content_type = 'product'; }
  if (p.order_id) d.order_id = p.order_id;
  return d;
}
