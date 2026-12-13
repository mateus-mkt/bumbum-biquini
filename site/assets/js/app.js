/* Entrada do app: valida o acesso (token do e-mail da compra) e decide a tela.
   Sem compra neste aparelho -> tela de entrada (gate.js): abrir o link do e-mail ou pedir um novo link.
   Com compra -> app-main.js (abas, ritual, bônus...). Não existe mais "modo demonstração". */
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
else (await import('./gate.js')).showGate(access);
