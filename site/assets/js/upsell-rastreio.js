/* Rastreamento do upsell "só vídeo" (27/12, dono: tudo detalhado). Todo evento daqui leva fluxo:'vsl' e a tela em que ela está.
   - upsell_tela { tela, n, de, motivo, seg_total }: abriu uma tela (n = ordem na visita).
   - upsell_tela_saida { tela, seg, para, motivo }: trocou de tela, ou a aba sumiu/fechou (para: 'fora').
   - upsell_volta_aba { tela, seg_fora }: a aba reapareceu.
   - upsell_toque { botao, tela, seg_na_tela, preco_visivel }: qualquer botão ou link tocado.
   O segundo do vídeo em que ela sai fica no player (vsl_ponto / vsl_saida). */
import { track } from './track.js';

let atual = '', em = 0, n = 0, fora = 0, saiu = false, ligado = false;
const inicio = Date.now();
const seg = desde => Math.round((Date.now() - desde) / 1000);

export const ev = (nome, props = {}) => track(nome, { fluxo: 'vsl', ...(atual ? { tela: atual } : {}), ...props });
export const telaAtual = () => atual;

export function tela(nome, motivo = '') {
  if (nome === atual) return;
  const de = atual;
  if (de && !saiu) ev('upsell_tela_saida', { tela: de, seg: seg(em), para: nome, ...(motivo ? { motivo } : {}) });
  atual = nome; em = Date.now(); saiu = false; n++;
  ev('upsell_tela', { n, ...(de ? { de } : {}), ...(motivo ? { motivo } : {}), seg_total: seg(inicio) });
  ligar();
}

function ligar() {
  if (ligado) return; ligado = true;
  const sair = motivo => { if (saiu || !atual) return; saiu = true; ev('upsell_tela_saida', { seg: seg(em), para: 'fora', motivo }); };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { fora = Date.now(); sair('aba_escondida'); return; }
    if (fora) { ev('upsell_volta_aba', { seg_fora: seg(fora) }); fora = 0; saiu = false; }
  });
  addEventListener('pagehide', () => sair('fechou'));
  addEventListener('pageshow', e => { if (e.persisted) saiu = false; });
  /* captura: registra antes de o clique trocar a tela. Nome do botão: data-toque, id, ou o texto */
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button, a, summary, cakto-upsell-accept');
    const video = !b && e.target.closest && e.target.closest('.player-wrap');
    if (!b && !video) return;
    const nome = video ? 'video' : b.dataset.toque || b.dataset.h && 'horario_' + b.dataset.h || (b.classList.contains('snd-badge') ? 'ligar_som' : '') || b.id
      || b.textContent.trim().replace(/\s+/g, ' ').slice(0, 40);
    const preco = document.getElementById('resto');
    ev('upsell_toque', { botao: nome, seg_na_tela: seg(em), ...(preco ? { preco_visivel: !preco.hidden } : {}) });
  }, true);
}
