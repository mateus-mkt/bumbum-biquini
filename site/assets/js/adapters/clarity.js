/* Microsoft Clarity — heatmap/gravação. Tags permitem filtrar por braço, ângulo e etapa. */
import { outbox } from '../outbox.js';

export default {
  name: 'clarity',
  init(cfg, ctx) {
    const id = cfg.tracking.clarity.id;
    if (cfg.tracking.mode !== 'live' || !id) return;
    (function (c, l, a, r, i, t, y) { c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments) }; t = l.createElement(r); t.async = 1; t.src = "https://www.clarity.ms/tag/" + i; y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y); })(window, document, "clarity", "script", id);
    window.clarity('identify', ctx.visitor_id);
    window.clarity('set', 'arm', ctx.arm);
    window.clarity('set', 'angle', ctx.angle);
  },
  send(evt, cfg) {
    const calls = [['event', evt.name]];
    if (evt.props && evt.props.step != null) calls.push(['set', 'step', String(evt.props.step)]);
    if (cfg.tracking.mode === 'live' && window.clarity) calls.forEach(c => window.clarity(...c));
    outbox('clarity', { calls });
  },
};
