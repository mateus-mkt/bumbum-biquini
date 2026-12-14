/* Login do app: só e-mail (o mesmo da compra). O n8n confere se existe compra aprovada.
   Substitui a antiga tela "me manda o link". Texto 100% do Efeito Biquíni. */
import { CONFIG } from './config.js';
import { track } from './track.js';
import { $ } from './ui.js';
import { loginEmail, EMAIL_RE } from './entitlements.js';

export function showLogin(access = {}) {
  $('#tabbar').classList.add('hidden');
  $('#day-pill').classList.add('hidden');
  document.querySelector('.app-head')?.classList.add('hidden');
  const e = CONFIG.empresa;
  const hasMail = e.email && !/[\[\]]/.test(e.email);
  const aviso = access.source === 'recusado' ? 'Não encontramos uma compra ativa para esse e-mail (ou ela foi reembolsada). Confira o e-mail usado na compra.'
    : access.source === 'erro' ? 'Não consegui confirmar agora. Tente de novo em instantes.' : '';
  const q = new URLSearchParams(location.search).get('email') || sessionStorage.getItem('eb_prefill') || '';
  $('#view').innerHTML = `
    <section class="login" id="login"><div class="login-card">
      <span class="login-app"><img src="/assets/img/icon-192.png" alt="" width="72" height="72"></span>
      <span class="login-badge">✦ 21 dias · bumbum adormecido</span>
      <h1>Ritual Efeito Biquíni</h1>
      <p class="lead">Ritual guiado por voz e vídeo, de 7 minutos, na cama, sem equipamento. Um desafio de 21 dias pra acordar o seu bumbum.</p>
      <form id="login-form" novalidate>
        <label for="login-mail">E-mail</label>
        <div class="inp"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
          <input id="login-mail" type="email" inputmode="email" autocomplete="email" placeholder="seu@email.com" value="${q.replace(/"/g, '')}" required></div>
        <p class="hint">Utilize o mesmo e-mail usado na compra</p>
        <button class="btn grad" type="submit" id="login-btn">Acessar meu app</button>
        <div id="login-msg" role="status" aria-live="polite" class="${aviso ? 'err' : ''}">${aviso}</div>
      </form>
      <ul class="login-stats"><li><b>21</b>DIAS</li><li><b>7</b>MIN/DIA</li><li><b>9</b>MOVIMENTOS</li></ul>
      ${e.whatsapp || hasMail ? `<p class="small muted">Precisa de ajuda? ${e.whatsapp ? `<a href="https://wa.me/${e.whatsapp}">WhatsApp</a>` : ''}${e.whatsapp && hasMail ? ' · ' : ''}${hasMail ? `<a href="mailto:${e.email}">${e.email}</a>` : ''}</p>` : ''}
    </div></section>`;
  track('app_login_view', { source: access.source || 'none' });

  const f = $('#login-form');
  let tries = 0, blockedUntil = 0;
  f.addEventListener('submit', async ev => {
    ev.preventDefault();
    const mail = $('#login-mail').value.trim().toLowerCase();
    const msg = $('#login-msg'), btn = $('#login-btn');
    if (!EMAIL_RE.test(mail)) { msg.className = 'err'; msg.textContent = 'Esse e-mail parece incompleto. Confere e tenta de novo.'; return; }
    if (Date.now() < blockedUntil) { msg.className = 'err'; msg.textContent = 'Muitas tentativas. Espera 1 minuto e tenta de novo.'; return; }
    btn.disabled = true; btn.textContent = 'Entrando…'; msg.className = ''; msg.textContent = '';
    const r = await loginEmail(mail);
    track('app_login_submit', { ok: r.ok, reason: r.reason || null });
    if (r.ok) { location.href = '/app/'; return; }
    if (++tries >= 5) { blockedUntil = Date.now() + 60000; tries = 0; }
    msg.className = 'err';
    msg.textContent = r.reason === 'sem_compra'
      ? `Não achei uma compra aprovada com esse e-mail. Use o mesmo da compra${hasMail ? ` ou fale com ${e.email}` : ''}.`
      : 'Não consegui entrar agora. Tente de novo em instantes.';
    btn.disabled = false; btn.textContent = 'Acessar meu app';
  });
}
