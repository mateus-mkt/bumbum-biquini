/* PostHog — funil, coortes e session replay. */
import { outbox } from '../outbox.js';
import { limpar } from '../privado.js';

/* saídas: a página está sumindo → manda na hora, por sendBeacon */
const SAIDA = /^(vsl_saida|upsell_tela_saida|page_leave|upsell_fim|upsell_to_app|.*_checkout)$/;

let ultimo = '';
export default {
  name: 'posthog',
  init(cfg, ctx) {
    const { key, host } = cfg.tracking.posthog;
    if (cfg.tracking.mode !== 'live' || !key || window.posthog) return;
    /* snippet oficial (carrega array.js do host) */
    !function (t, e) { var o, n, p, r; e.__SV || (window.posthog = e, e._i = [], e.init = function (i, s, a) { function g(t, e) { var o = e.split("."); 2 == o.length && (t = t[o[0]], e = o[1]), t[e] = function () { t.push([e].concat(Array.prototype.slice.call(arguments, 0))) } } (p = t.createElement("script")).type = "text/javascript", p.crossOrigin = "anonymous", p.async = !0, p.src = s.api_host.replace(".i.posthog.com", "-assets.i.posthog.com") + "/static/array.js", (r = t.getElementsByTagName("script")[0]).parentNode.insertBefore(p, r); var u = e; for (void 0 !== a ? u = e[a] = [] : a = "posthog", u.people = u.people || [], u.toString = function (t) { var e = "posthog"; return "posthog" !== a && (e += "." + a), t || (e += " (stub)"), e }, u.people.toString = function () { return u.toString(1) + ".people (stub)" }, o = "init capture register register_once identify setPersonProperties reset get_distinct_id".split(" "), n = 0; n < o.length; n++)g(u, o[n]); e._i.push([i, s, a]) }, e.__SV = 1) }(document, window.posthog || []);
    window.posthog.init(key, { api_host: host, person_profiles: 'identified_only', capture_pageview: false,
      /* nenhum e-mail sai daqui: nem na URL, nem no atributo do botão tocado (autocapture). A gravação de tela ($snapshot) já vem compactada. */
      before_send: ev => (ev && ev.event !== '$snapshot' ? limpar(ev) : ev) });
    window.posthog.identify(ctx.visitor_id);
    window.posthog.register({ arm: ctx.arm, angle: ctx.angle, funnel_id: ctx.funnel_id });
    this.email(cfg);
  },
  email(cfg) {   // cruza com o banco sem e-mail em claro
    if (cfg.tracking.mode !== 'live') return;
    emailHash().then(h => { if (h && h !== ultimo && window.posthog) { ultimo = h; window.posthog.setPersonProperties({ email_sha256: h }); } });
  },
  send(evt, cfg) {
    const { user_data, ...clean } = evt.props || {};   // hash de telefone/e-mail só vai pro CAPI (via n8n), nunca p/ analytics
    const props = { ...clean, event_id: evt.event_id, page: evt.page, arm: evt.arm, angle: evt.angle,
      utm_source: evt.attribution.utm_source, utm_campaign: evt.attribution.utm_campaign, utm_content: evt.attribution.utm_content };
    const name = evt.name === 'page_view' ? '$pageview' : evt.name;
    if (cfg.tracking.mode === 'live' && window.posthog && window.posthog.capture) window.posthog.capture(name, props,
      { timestamp: new Date(evt.ts), ...(SAIDA.test(evt.name) ? { send_instantly: true, transport: 'sendBeacon' } : {}) });   // hora certa mesmo se o PostHog carregou depois
    outbox('posthog', { name, props });
  },
};

/* e-mail conhecido no aparelho (login do app ou chat de upsell) → SHA-256; nunca o e-mail em claro no PostHog */
async function emailHash() {
  try {
    const s = JSON.parse(localStorage.getItem('eb_session') || 'null');
    const e = String((s && s.email) || JSON.parse(localStorage.getItem('eb_email') || 'null') || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || !crypto.subtle) return '';
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(e));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  } catch (err) { return ''; }
}
