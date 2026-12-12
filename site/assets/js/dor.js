/* Dor principal da pessoa, a partir das respostas do quiz → copy personalizada no resultado.
   Pontos: desejo e "o que já deixou de fazer" pesam 2; biquíni/calça/comentário pesam 1.
   Empate: vale a ordem abaixo (canga primeiro, é a promessa central). */
const has = (v, x) => (Array.isArray(v) ? v.includes(x) : v === x) ? 1 : 0;
const any = (v, xs) => xs.some(x => has(v, x)) ? 1 : 0;

export const DORES = {
  praia: {
    score: r => 2 * has(r.desejo, 'canga') + 2 * has(r.evita, 'praia') + any(r.biquini, ['canga', 'naouso', 'vergonha', 'short']),
    chega: 'Chega de passar o dia inteiro na praia com a <b>canga amarrada</b>.',
    prova: 'Quem acordou o bumbum <mark>tirou a canga</mark>',
    preco: 'Elas já tiraram a canga. <mark>Agora é a sua vez.</mark>',
    quiz: 'Elas também achavam que iam passar a vida de canga amarrada. Até o bumbum <b>acordar</b>.',
    dia21: 'Você <b>tira a canga</b> e anda na praia sem se esconder.',
  },
  roupa: {
    score: r => 2 * has(r.desejo, 'jeans') + 2 * has(r.evita, 'roupa') + any(r.calca, ['evito', 'blusa', 'sobra', 'semforma']),
    chega: 'Chega de puxar a blusa pra baixo e ver a <b>legging sobrando atrás</b>.',
    prova: 'Quem acordou o bumbum <mark>parou de esconder com blusa comprida</mark>',
    preco: 'Elas já vestem jeans e legging <mark>sem sobrar atrás</mark>. Agora é a sua vez.',
    quiz: 'Elas também escondiam o bumbum com blusa comprida. Até ele <b>acordar</b>.',
    dia21: 'Jeans e legging <b>vestem cheio atrás</b>. A blusa comprida volta pro armário.',
  },
  luz: {
    score: r => 2 * has(r.desejo, 'luz') + 2 * has(r.evita, 'luz'),
    chega: 'Chega de pedir pra <b>apagar a luz</b>.',
    prova: 'Quem acordou o bumbum <mark>não pede mais pra apagar a luz</mark>',
    preco: 'Elas já deixam a luz acesa. <mark>Agora é a sua vez.</mark>',
    quiz: 'Elas também pediam pra apagar a luz. Até o bumbum <b>acordar</b>.',
    dia21: 'A luz fica <b>acesa</b>. Sem desculpa, sem lençol puxado.',
  },
  foto: {
    score: r => 2 * has(r.desejo, 'foto') + 2 * has(r.evita, 'foto'),
    chega: 'Chega de <b>apagar foto de costas</b> antes de alguém ver.',
    prova: 'Quem acordou o bumbum <mark>não apaga mais foto de costas</mark>',
    preco: 'Elas já tiram foto de costas. <mark>Agora é a sua vez.</mark>',
    quiz: 'Elas também apagavam foto de costas. Até o bumbum <b>acordar</b>.',
    dia21: 'Você tira <b>foto de costas</b> e não apaga.',
  },
  academia: {
    score: r => 2 * has(r.desejo, 'academia') + 2 * has(r.evita, 'academia') + has(r.tentou, 'academia'),
    chega: 'Chega de treinar <b>escondida no canto da academia</b>.',
    prova: 'Quem acordou o bumbum <mark>treina no meio da academia</mark>',
    preco: 'Elas já treinam sem vergonha. <mark>Agora é a sua vez.</mark>',
    quiz: 'Elas também treinavam escondidas no canto. Até o bumbum <b>acordar</b>.',
    dia21: 'Você treina <b>no meio da academia</b>, sem procurar o canto.',
  },
  escada: {
    score: r => 2 * has(r.evita, 'escada') + has(r.ouviu, 'olhar'),
    chega: 'Chega de deixar todo mundo <b>subir a escada na sua frente</b>.',
    prova: 'Quem acordou o bumbum <mark>sobe a escada na frente</mark>',
    preco: 'Elas já não têm medo do olhar de trás. <mark>Agora é a sua vez.</mark>',
    quiz: 'Elas também deixavam todo mundo passar na frente na escada. Até o bumbum <b>acordar</b>.',
    dia21: 'Você <b>sobe a escada na frente</b> e não liga pra quem vem atrás.',
  },
  piada: {
    score: r => 2 * any(r.ouviu, ['piada', 'familia']),
    chega: 'Chega de <b>rir junto</b> da piada que doeu ("tábua", "reta").',
    prova: 'Quem acordou o bumbum <mark>não é mais motivo de piada</mark>',
    preco: 'Ninguém mais chama elas de "tábua". <mark>Agora é a sua vez.</mark>',
    quiz: 'Elas também ouviam "tábua" e riam junto. Até o bumbum <b>acordar</b>.',
    dia21: 'A piada acaba. <b>Ninguém mais te chama de "reta"</b>.',
  },
  bonita: {
    score: r => has(r.desejo, 'bonita') + has(r.ouviu, 'eu'),
    chega: 'Chega de se olhar no espelho e <b>desviar o olho</b>.',
    prova: 'Quem acordou o bumbum <mark>voltou a se achar bonita</mark>',
    preco: 'Elas voltaram a se sentir bonitas. <mark>Agora é a sua vez.</mark>',
    quiz: 'Elas também desviavam do espelho. Até o bumbum <b>acordar</b>.',
    dia21: 'Você se olha no espelho <b>de lado</b> e gosta do que vê.',
  },
};

/* Dores em ordem de força (só as que pontuaram). Sem resposta nenhuma: canga. */
export function dores(r = {}) {
  const list = Object.entries(DORES)
    .map(([key, d], i) => ({ key, i, s: d.score(r), ...d }))
    .filter(d => d.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i);
  return list.length ? list : [{ key: 'praia', s: 0, ...DORES.praia }];
}
