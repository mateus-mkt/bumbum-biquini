/* Entrada do app: valida o acesso (sessão por e-mail; ?t= do link antigo) e decide a tela.
   Sem sessão -> login.js (só e-mail da compra). Com compra -> app-main.js (Home, Treinos, Ofertas, Perfil).
   Ao voltar ao app (aba/foco) a sessão é revalidada no n8n (reembolso derruba o acesso). */
import { CONFIG } from './config.js';
import { initTracking, track } from './track.js';
import { grant, hasAny, syncAccess, canUnlock } from './entitlements.js';
import { applyFlags } from './ui.js';

applyFlags();
initTracking('app');

/* teste (só localhost ou tracking 'mock'): ?unlock=acelerador,lista libera abas. Em produção é ignorado. */
const unlock = new URLSearchParams(location.search).get('unlock');
if (unlock && canUnlock()) unlock.split(',').forEach(p => CONFIG.products[p] && grant(p, { method: 'test' }));

const access = await syncAccess();
if (access.ok) track('app_token_access', { source: access.source });

if (hasAny()) await import('./app-main.js');
else (await import('./login.js')).showLogin(access);

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !hasAny()) return;
  const r = await syncAccess();
  if (!r.ok && r.source === 'recusado') location.reload();
});
