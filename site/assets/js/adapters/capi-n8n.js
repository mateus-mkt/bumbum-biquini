/* Server-side: evento vai p/ webhook n8n, que monta e envia a Meta CAPI
   (IP e user agent o n8n pega do request; token CAPI fica SÓ no n8n). */
import { outbox, postJSON } from '../outbox.js';
import { customData } from './meta-pixel.js';

export default {
  name: 'capi',
  init() {},
  send(evt, cfg) {
    if (!cfg.tracking.capiEvents.includes(evt.name)) return;
    const body = {
      source: 'browser',
      event_name: cfg.tracking.metaMap[evt.name] || evt.name,
      internal_event: evt.name,
      event_id: evt.event_id,
      event_time: Math.floor(evt.ts / 1000),
      event_source_url: evt.url,
      action_source: 'website',
      user_data: {
        external_id: evt.visitor_id,
        fbp: evt.attribution.fbp || undefined,
        fbc: evt.attribution.fbc || undefined,
        client_user_agent: navigator.userAgent,
        ...(evt.props && evt.props.user_data ? evt.props.user_data : {}),
      },
      custom_data: customData(evt),
      context: { arm: evt.arm, angle: evt.angle, page: evt.page, session_id: evt.session_id, funnel_id: evt.funnel_id },
      attribution: evt.attribution,
    };
    if (cfg.tracking.mode === 'live' || cfg.n8n.events) postJSON(cfg.n8n.events, body);
    outbox('capi_n8n', body);
  },
};
