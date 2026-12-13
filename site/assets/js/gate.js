/* Tela de entrada do app: aparece quando NÃO há compra neste aparelho (abriu /app direto, trocou de celular,
   instalou o app na tela inicial no iPhone, que não herda o que o Safari guardou...).
   Caminhos: (1) abrir o link do e-mail da compra; (2) pedir um novo link pelo e-mail usado na compra. */
import { CONFIG } from './config.js';
import { track } from './track.js';
import { $ } from './ui.js';

const EMAIL = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;

export function showGate(access = {}) {
  $('#tabbar').classList.add('hidden');
  $('#day-pill').classList.add('hidden');
  const canMail = !!CONFIG.n8n.recuperar;
  const e = CONFIG.empresa;
  const hasMail = e.email && !/[\[\]]/.test(e.email);   // enquanto o e-mail de suporte for o texto-padrão (#20), não mostra
  $('#view').innerHTML = `
    <section class="gate" id="gate">
      <div class="big-ico">🔑</div>
      <h2>Entre no seu <mark>app</mark></h2>
      <p class="lead">${access.source === 'recusado'
        ? 'Esse link não está mais valendo (compra não encontrada ou reembolsada).'
        : access.source === 'erro'
          ? 'Não consegui confirmar a sua compra agora. Tente de novo em instantes.'
          : 'O app abre com o link que mandamos para o <b>e-mail da sua compra</b>.'}</p>
      <div class="card">
        <ol class="next-steps">
          <li>Abra o e-mail com o <b>seu acesso ao Efeito Biquíni</b> (olhe também o spam).</li>
          <li>Toque no botão ou no link de acesso dentro dele.</li>
        </ol>
        ${canMail ? `
        <form id="recover" novalidate>
          <label for="rec-mail">Não achou? Receba o link de novo</label>
          <input id="rec-mail" type="email" inputmode="email" autocomplete="email" placeholder="o e-mail que você usou na compra" required>
          <button class="btn pulse" type="submit" id="rec-btn">ME MANDAR O LINK</button>
          <div id="rec-msg" role="status" aria-live="polite"></div>
        </form>` : ''}
      </div>
      <p class="small muted" style="margin-top:14px">Ainda não comprou? <a href="/">Faça o teste e conheça o ritual</a>.</p>
      ${e.whatsapp || hasMail ? `<p class="small muted">Precisa de ajuda? ${e.whatsapp ? `<a href="https://wa.me/${e.whatsapp}">WhatsApp</a>` : ''}${e.whatsapp && hasMail ? ' · ' : ''}${hasMail ? `<a href="mailto:${e.email}">${e.email}</a>` : ''}</p>` : ''}
    </section>`;
  track('app_gate_view', { source: access.source || 'none' });

  const f = $('#recover');
  if (!f) return;
  let lastSent = 0;
  f.addEventListener('submit', async ev => {
    ev.preventDefault();
    const mail = $('#rec-mail').value.trim().toLowerCase();
    const msg = $('#rec-msg'), btn = $('#rec-btn');
    if (!EMAIL.test(mail)) { msg.className = 'err'; msg.textContent = 'Esse e-mail parece incompleto. Confere e tenta de novo.'; return; }
    if (Date.now() - lastSent < 60000) { msg.className = 'ok'; msg.textContent = 'Já mandamos. Espera 1 minuto antes de pedir de novo e olha o spam.'; return; }
    btn.disabled = true; btn.textContent = 'ENVIANDO…';
    try {
      const r = await fetch(`${CONFIG.n8n.recuperar}?e=${encodeURIComponent(mail)}`, { cache: 'no-store' });
      const j = await r.json();
      if (!j || j.ok !== true) throw new Error('resposta');
      lastSent = Date.now();
      msg.className = 'ok';
      msg.textContent = 'Pronto. Se existe uma compra com esse e-mail, o link chega em até 2 minutos. Olhe também o spam e a aba Promoções.';
      track('app_recover_submit', { ok: true });
    } catch (err) {
      msg.className = 'err';
      msg.textContent = `Não consegui enviar agora. Tente de novo em instantes${hasMail ? ` ou fale com ${e.email}` : ''}.`;
      track('app_recover_submit', { ok: false });
    }
    btn.disabled = false; btn.textContent = 'ME MANDAR O LINK';
  });
}
