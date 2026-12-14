/* Meta CAPI (server-side): o ENVIO agora sai pelo coletor (adapters/collector.js → n8n /eb-collect → banco →
   Graph API), com o mesmo event_id do Pixel. Este adapter só registra no log local (eb_outbox, painel ?debug=1)
   o corpo que a CAPI recebe, para auditoria e para os testes. IP e user agent o n8n pega do request. */
import { outbox } from '../outbox.js';
import { customData } from './meta-pixel.js';

export default {
  name: 'capi',
  init() {},
  send(evt, cfg) {
    if (!cfg.tracking.capiEvents.includes(evt.name)) return;
    outbox('capi_n8n', {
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
      via: 'collector',
    });
  },
};
