/* ============================================================
   ÉPOCA — copy sazonal que troca sozinha pela data (fuso de Brasília).
   Não é prazo/urgência: é o tema da promoção. O bônus é sempre o mesmo
   (Protocolo Véspera); muda só o nome e a descrição de cada época.
   ?hoje=AAAA-MM-DD força a data (QA/prévia).
   ============================================================ */

/* value = ancoragem na pilha da oferta (R$ 37). No app o Véspera é vendido avulso por R$ 19,90 (CONFIG.products.vespera): decisão do dono, 17/12, manter os dois. */
const BONUS = { key: 'vespera', name: 'Protocolo Véspera', value: 37 };

/* fim = último instante da época (inclusivo), em -03:00. Ordem importa. */
const FASES = [
  {
    id: 'natal', faixa: 'natal', inicio: '2026-12-01T00:00:00-03:00', fim: '2026-12-25T23:59:59-03:00',
    urg: '🎄 Promoção de Natal ·',
    eyebrow: 'Promoção de Natal',
    h2: 'Esse ano, o presente <mark>é pra você</mark>.',
    p: 'Você passou o ano cuidando de todo mundo: da casa, da ceia, dos presentes. Na promoção de Natal, quem entra no Efeito Biquíni leva junto o <b>Protocolo Véspera</b>, de presente.',
    ico: '🎁', stackH: 'presente de Natal', bonusTitulo: 'Presente de Natal: Protocolo Véspera',
    bonusDesc: 'A manhã da ceia e das fotos de família: a ativação de 2 minutos antes de se vestir, a peça e a pose que fazem o bumbum aparecer na roupa.',
    precoDe: 'Promoção de Natal: tudo isso de',
    popSub: 'Presente de Natal',
    popLead: '<b>Metade do preço</b>, de presente de Natal. Fechou a página, volta pro valor cheio.',
  },
  {
    id: 'anonovo', faixa: 'anonovo', inicio: '2026-12-26T00:00:00-03:00', fim: '2027-01-04T23:59:59-03:00',
    urg: '🥂 Especial de Ano Novo ·',
    eyebrow: 'Ano novo',
    h2: 'Vai começar o ano com o bumbum <mark>dormindo de novo</mark>?',
    p: 'Mais um ano de canga amarrada, de foto apagada, de blusa comprida pra tapar. Ou 7 minutos na cama, começando amanhã de manhã. Quem entra agora leva junto o <b>Protocolo Véspera</b>.',
    ico: '🥂', stackH: 'bônus de Ano Novo', bonusTitulo: 'Bônus de Ano Novo: Protocolo Véspera',
    bonusDesc: 'Pra virada e pra primeira praia do ano: a ativação de 2 minutos antes de se vestir, a peça e a pose que fazem o bumbum aparecer na roupa.',
    precoDe: 'Especial de Ano Novo: tudo isso de',
    popSub: 'Presente de Ano Novo',
    popLead: '<b>Metade do preço</b> pra começar o ano com o bumbum acordado. Fechou a página, volta pro valor cheio.',
  },
  {
    id: 'carnaval', faixa: 'carnaval', inicio: '2027-01-05T00:00:00-03:00', fim: '2027-01-19T23:59:59-03:00',
    urg: '🎉 Especial de Carnaval ·',
    eyebrow: 'Especial de Carnaval',
    h2: 'Começando até <mark>19 de janeiro</mark>, os 21 dias terminam antes do Carnaval.',
    p: 'O Carnaval é dia 9 de fevereiro. Começa amanhã de manhã, na cama, e chega no bloco e na praia com o bumbum ligado há 3 semanas. Quem entra agora leva junto o <b>Protocolo Véspera</b>.',
    ico: '🎉', stackH: 'bônus de Carnaval', bonusTitulo: 'Bônus de Carnaval: Protocolo Véspera',
    bonusDesc: 'A manhã do bloco e da praia: a ativação de 2 minutos antes de se vestir, a peça e a pose que fazem o bumbum aparecer na roupa.',
    precoDe: 'Especial de Carnaval: tudo isso de',
    popSub: 'Presente de Carnaval',
    popLead: '<b>Metade do preço</b> pra chegar no Carnaval com o bumbum acordado. Fechou a página, volta pro valor cheio.',
  },
  {
    id: 'verao', faixa: 'verao', inicio: '2027-01-20T00:00:00-03:00', fim: '2027-02-09T23:59:59-03:00',
    urg: '☀️ Especial de Verão ·',
    eyebrow: 'Especial de Verão',
    h2: 'Ainda dá tempo de <mark>tirar a canga</mark> nesse verão.',
    p: 'Os primeiros sinais vêm na primeira semana: o bumbum trabalhando na escada, a calça vestindo diferente atrás. Quem entra agora leva junto o <b>Protocolo Véspera</b>.',
    ico: '☀️', stackH: 'bônus de Verão', bonusTitulo: 'Bônus de Verão: Protocolo Véspera',
    bonusDesc: 'A manhã da praia ou da festa: a ativação de 2 minutos antes de se vestir, a peça e a pose que fazem o bumbum aparecer na roupa.',
    precoDe: 'Especial de Verão: tudo isso de',
    popSub: 'Presente de Verão',
    popLead: '<b>Metade do preço</b>, só aqui. Fechou a página, volta pro valor cheio.',
  },
];

/* PADRÃO (fallback): fora de qualquer janela vale a copy de sempre da página (a de 17/12), sem tema e sem o bônus de época.
   Assim a página nunca fica com época vencida. */
const PADRAO = {
  id: null, faixa: '', urg: '', eyebrow: '', h2: '', p: '',
  ico: '', stackH: null, bonusTitulo: '', bonusDesc: '',
  precoDe: 'Tudo isso de',
  popSub: 'Última chance',
  popLead: '<b>Metade do preço</b>, só aqui. Fechou a página, volta pro valor cheio.',
};

/* A frase "começando agora, os 21 dias terminam antes do Carnaval" só é verdade até 19/01/2027 (Carnaval 9/2; dia 1 = 19/01, dia 21 = 08/02).
   Tem janela própria, vale com ou sem época. Próximo Carnaval: trocar as datas aqui. */
const LINHA_CARNAVAL = { inicio: '2026-11-01T00:00:00-03:00', fim: '2027-01-19T23:59:59-03:00' };

function agora() {
  const q = new URLSearchParams(location.search).get('hoje');
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return new Date(`${q}T12:00:00-03:00`);
  return new Date();
}

const dentro = (t, j) => t >= new Date(j.inicio).getTime() && t <= new Date(j.fim).getTime();

/* época ativa (com bônus) ou PADRAO. Janelas sem sobreposição; fora de todas = PADRAO. */
export function epoca(d = agora()) {
  const t = d.getTime();
  const f = FASES.find(x => dentro(t, x)) || PADRAO;
  return { ...f, bonus: !!f.id, carnaval: dentro(t, LINHA_CARNAVAL) };
}

export const BONUS_EPOCA = BONUS;
