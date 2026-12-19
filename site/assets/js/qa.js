/* Atalhos de QA (?ck=mock, ?arm=, checkout simulado) só fora do domínio de venda.
   Vale em localhost, no host do Easypanel (onde roda o smoke do CI) e com tracking 'mock'.
   No domínio próprio (tráfego pago) ficam desligados: ?ck=mock liberava o app sem pagar e disparava Purchase falso no Pixel,
   e ?arm=37 mostrava o front a R$ 37. */
import { CONFIG } from './config.js';

export function qaHost() {
  const h = location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h.endsWith('.easypanel.host') || CONFIG.tracking.mode === 'mock';
}
