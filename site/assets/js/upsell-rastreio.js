/* Rastreamento do upsell "só vídeo" (27/12, dono: tudo detalhado). Todo evento daqui leva fluxo:'vsl' e a tela em que ela está.
   - upsell_tela { tela, n, de, motivo, seg_total }: abriu uma tela (n = ordem neste carregamento).
   - upsell_tela_saida { tela, n, seg, seg_relogio, para, motivo }: trocou de tela, ou a aba sumiu/fechou (para: 'fora'). `seg` = tempo COM A PÁGINA
     NA TELA acumulado nesta tela (o app do banco não conta); seg_relogio = tempo corrido. A mesma tela pode mandar várias (foi e voltou): use a
     maior por carga_id + n, nunca a soma.
   - upsell_volta_aba { tela, seg_fora }: a aba reapareceu.
   - upsell_toque { botao, tela, seg_na_tela, preco_visivel }: qualquer botão ou link tocado.
   Contexto em todo evento da página, inclusive vsl_* e checkout: fluxo, origem, metodo_front (quando conhecido), preco_aberto, carga_id.
   O segundo do vídeo em que ela sai fica no player (vsl_ponto / vsl_saida). */
import { track } from './track.js';

let atual = '', em = 0, n = 0, fora = 0, saiu = false, visto = 0, desde = 0;
const inicio = Date.now();
const seg = d => Math.round((Date.now() - d) / 1000);
const naTela = () => document.visibilityState !== 'hidden';
const segVisto = () => Math.round((visto + (desde ? Date.now() - desde : 0)) / 1000);

export const ev = (nome, props = {}) => track(nome, { fluxo: 'vsl', ...(atual ? { tela: atual } : {}), ...props });
export const telaAtual = () => atual;

export function tela(nome, motivo = '') {
  if (nome === atual) return;
  const de = atual;
  if (de && !saiu) ev('upsell_tela_saida', { tela: de, n, seg: segVisto(), seg_relogio: seg(em), para: nome, ...(motivo ? { motivo } : {}) });
  atual = nome; em = Date.now(); visto = 0; desde = naTela() ? em : 0; saiu = false; n++;
  ev('upsell_tela', { n, ...(de ? { de } : {}), ...(motivo ? { motivo } : {}), seg_total: seg(inicio) });
}

/* Ligado já no carregamento do módulo (antes do PostHog): numa saída, o nosso evento entra na fila antes de ele esvaziar a dele. */
const sair = motivo => { if (saiu || !atual) return; saiu = true; ev('upsell_tela_saida', { n, seg: segVisto(), seg_relogio: seg(em), para: 'fora', motivo }); };
document.addEventListener('visibilitychange', () => {
  if (!naTela()) { if (desde) visto += Date.now() - desde; desde = 0; fora = Date.now(); sair('aba_escondida'); return; }
  desde = Date.now();
  if (fora && atual) ev('upsell_volta_aba', { seg_fora: seg(fora) });
  fora = 0; saiu = false;
});
addEventListener('pagehide', () => sair('fechou'));
addEventListener('pageshow', e => { if (e.persisted) saiu = false; });
/* captura: registra antes de o clique trocar a tela. Nome do botão: data-toque, id, ou o texto */
document.addEventListener('click', e => {
  if (!atual) return;
  const b = e.target.closest && e.target.closest('button, a, summary, cakto-upsell-accept');
  const video = !b && e.target.closest && e.target.closest('.player-wrap');
  if (!b && !video) return;
  const nome = video ? 'video' : b.dataset.toque || b.dataset.h && 'horario_' + b.dataset.h || (b.classList.contains('snd-badge') ? 'ligar_som' : '') || b.id
    || b.textContent.trim().replace(/\s+/g, ' ').slice(0, 40);
  const preco = document.getElementById('resto');
  ev('upsell_toque', { botao: nome, seg_na_tela: segVisto(), ...(preco ? { preco_visivel: !preco.hidden } : {}) });
}, true);
