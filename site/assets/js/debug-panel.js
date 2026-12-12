/* Painel ?debug=1 — mostra eventos e o que cada destino recebeu, ao vivo. */
export function mountDebugPanel() {
  if (document.getElementById('eb-debug')) return;
  const el = document.createElement('div');
  el.id = 'eb-debug';
  el.innerHTML = `
    <style>
      #eb-debug{position:fixed;left:8px;right:8px;bottom:8px;max-height:42vh;z-index:99999;background:#0f1720;color:#d6e2ea;font:11px/1.4 ui-monospace,Menlo,monospace;border-radius:10px;box-shadow:0 10px 30px #0008;display:flex;flex-direction:column}
      #eb-debug header{display:flex;gap:6px;align-items:center;padding:6px 8px;border-bottom:1px solid #253240}
      #eb-debug header b{color:#f2b38f;flex:1}
      #eb-debug button{background:#253240;color:#d6e2ea;border:0;border-radius:6px;padding:3px 7px;font:inherit;cursor:pointer}
      #eb-debug ol{margin:0;padding:6px 8px 8px 26px;overflow:auto}
      #eb-debug li{margin:2px 0;word-break:break-all}
      #eb-debug .d{color:#7fb3d5}#eb-debug .n{color:#a5e3a1;font-weight:700}
      #eb-debug.min ol,#eb-debug.min .eb-nav{display:none}
      #eb-debug .eb-nav{display:flex;flex-wrap:wrap;gap:4px;padding:6px 8px;border-bottom:1px solid #253240}
      #eb-debug .eb-nav a{color:#f2b38f;text-decoration:none;background:#1a2632;padding:2px 6px;border-radius:5px}
    </style>
    <header><b>EB debug · <span id="eb-dbg-mode"></span></b>
      <button data-f="track">eventos</button><button data-f="outbox">destinos</button>
      <button data-x="clear">limpar</button><button data-x="min">_</button></header>
    <nav class="eb-nav">${[['/', 'quiz'], ['/oferta/?reveal=1', 'oferta'], ['/saida/', 'saída'], ['/checkout-mock/?p=front', 'ck mock'], ['/upsell/', 'upsell'], ['/downsell/', 'downsell'], ['/obrigado/', 'obrigado'], ['/app/', 'app'], ['/app/?dia=21', 'app d21']].map(([h, l]) => `<a href="${h}${h.includes('?') ? '&' : '?'}debug=1">${l}</a>`).join('')}</nav>
    <ol></ol>`;
  document.body.appendChild(el);
  const list = el.querySelector('ol');
  let filter = 'track';
  import('./config.js').then(m => { el.querySelector('#eb-dbg-mode').textContent = m.CONFIG.tracking.mode.toUpperCase() + ' · checkout ' + m.CONFIG.checkout.platform; });
  const render = () => {
    const key = filter === 'track' ? 'eb_events' : 'eb_outbox';
    const arr = JSON.parse(localStorage.getItem(key) || '[]').slice(-80).reverse();
    list.innerHTML = arr.map(i => filter === 'track'
      ? `<li><span class="n">${i.name}</span> <span class="d">${i.page}</span> ${esc(JSON.stringify(i.props))} <i>${i.event_id.slice(0, 8)}</i></li>`
      : `<li><span class="n">${i.dest}</span> ${esc(JSON.stringify(i.payload)).slice(0, 400)}</li>`).join('');
  };
  el.addEventListener('click', e => {
    const f = e.target.dataset.f, x = e.target.dataset.x;
    if (f) { filter = f; render(); }
    if (x === 'clear') { localStorage.removeItem('eb_events'); localStorage.removeItem('eb_outbox'); render(); }
    if (x === 'min') el.classList.toggle('min');
  });
  addEventListener('eb:track', render);
  addEventListener('eb:outbox', render);
  render();
}
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
