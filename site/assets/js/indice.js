/* Índice de Bumbum Adormecido: o "diagnóstico" do teste, calculado só a partir das respostas (determinístico,
   sem sorteio: a mesma resposta dá sempre o mesmo número). Regra do dono: SEMPRE acima de 80% (vai de 81 a 97),
   nível ALTO ou MUITO ALTO, nunca moderado.
   Pesos: autoteste do aperto (a prova que sai do corpo dela) > horas sentada > quem trabalha no lugar do bumbum
   (agachamento; quem não treina, a escada) > formato. Resposta faltando conta como intermediária.
   Usado no quiz (teaser travado na tela "quebra", cálculo no loading) e revelado no resultado (/oferta/). */
const P = {
  aperta: { nada: 25, coxa: 22, demorou: 18, fraco: 15, _: 18 },
  horas: { '8+': 20, '6-8': 16, '4-6': 11, '<4': 6, _: 11 },
  agacha: { coxa: 12, joelho: 10, naofaco: 8, poucobumbum: 5 },
  escada: { coxa: 12, nada: 12, igual: 10, nunca: 7 },
  formato: { semvolume: 8, achatado: 7, caido: 6, quadrado: 6, _: 6 },
};
const pt = (tab, v) => (v in tab ? tab[v] : tab._);

export function indice(r = {}) {
  const musc = P.agacha[r.agacha] ?? P.escada[r.escada] ?? 8;
  const bruto = 30 + pt(P.aperta, r.aperta) + pt(P.horas, r.horas) + musc + pt(P.formato, r.formato);   // 62 a 95
  const pct = Math.max(81, Math.min(97, 81 + Math.round((bruto - 62) * 16 / 33)));                        // escala pra 81 a 97
  const nivel = pct >= 90 ? 'MUITO ALTO' : 'ALTO';
  return { pct, nivel };
}
