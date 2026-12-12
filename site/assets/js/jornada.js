/* Jornada de 21 dias: frase do dia, missão do dia (sai do sofá e vai pra vida real), check-ins de prova
   nos dias 3/7/14/21 e lembrete diário no calendário (.ics) no horário em que ela acorda.
   REVISAR: copy da equipe (PENDENCIAS #38). */

/* Missão do dia 17: a dor principal dela (dor.js) vira o desafio. */
export const MISSAO_DOR = {
  praia: 'Veste o biquíni em casa, SEM canga, e fica 2 minutos de lado na frente do espelho. Olha de verdade.',
  roupa: 'Sai hoje com a blusa POR DENTRO da calça. Sem blusa comprida tapando nada.',
  luz: 'Hoje à noite, a luz fica acesa. Sem lençol puxado. Seu bumbum está acordado: deixa ele ser visto.',
  foto: 'Tira uma foto de costas (Pose 5 do bônus) e NÃO apaga. Guarda. Se quiser, posta.',
  academia: 'Se você treina: hoje é no meio da academia, na frente do espelho. Se não treina: sobe 3 lances de escada na frente de alguém.',
  escada: 'Hoje você sobe a escada NA FRENTE. Sem deixar ninguém passar. Peso no calcanhar, bumbum apertado.',
  piada: 'Veste a roupa que deu motivo pra piada. A mesma. E sai com ela.',
  bonita: 'Para na frente do espelho de lado, aperta o bumbum e fala em voz alta uma coisa que você gostou. Só uma.',
};

export const DIAS = [
  null,
  { f: 'Hoje é o dia em que o seu bumbum acorda pela primeira vez em anos. 7 minutos. Só isso.', m: 'Tira uma foto de costas, de calça jeans ou legging. SÓ PRA VOCÊ, ninguém vai ver. No dia 21 você compara.' },
  { f: 'Ontem ele acordou. Hoje ele lembra que tem trabalho.', m: 'Toda escada de hoje: pé inteiro no degrau e sobe empurrando pelo CALCANHAR (Bumbum na Rua, gatilho 1).' },
  { f: 'Dia 3. Repara na escada hoje. Você vai sentir uma coisa que não sentia há anos.', m: 'Sobe pelo menos 1 lance de escada hoje e presta atenção: quem trabalhou, a coxa ou o bumbum?' },
  { f: 'O bumbum que passou anos desligado não volta a dormir se você não deixar.', m: 'Na fila de hoje (mercado, banco, ônibus): aperta o bumbum 5 segundos, solta 5. 10 vezes. Ninguém percebe.' },
  { f: 'Cinco dias. A maioria desiste antes do terceiro. Você não é a maioria.', m: 'Escovando os dentes: perna pra trás, joelho esticado, aperta 3 segundos. 10 de cada lado (gatilho da pia).' },
  { f: 'Amanhã é o dia 7. Amanhã você veste a calça e sente a diferença.', m: 'Abre o bônus Pose de Biquíni e treina a Pose 1 na frente do espelho. 1 minuto.' },
  { f: 'Semana 1 completa. A calça jeans começa a vestir diferente atrás.', m: 'Veste AQUELA calça jeans que você evita. Olha de lado no espelho.' },
  { f: 'Semana 2: agora você segura lá em cima. É aqui que o bumbum começa a encher a roupa.', m: 'A cada hora sentada hoje: aperta o bumbum 10 vezes na cadeira. Ficar sentada fez ele dormir. Sentada você acorda ele.' },
  { f: 'Seu bumbum não é genética. Você já sabe disso agora: você sente ele trabalhando.', m: 'Toda vez que levantar da cadeira hoje: empurra pelo calcanhar e aperta o bumbum quando ficar em pé.' },
  { f: 'Dia 10. Quem chegou aqui chega no 21.', m: 'Abre o Biquíni Certo, descobre o seu formato e salva uma foto do modelo que valoriza o seu bumbum.' },
  { f: 'Você está fazendo o que academia nenhuma te fez fazer: acordar o músculo certo.', m: 'Sobe 1 lance de escada a mais hoje. Pelo calcanhar. Apertando.' },
  { f: 'O espelho já começou a te mostrar outra coisa. Repara.', m: 'Treina a Pose 4 (sentada na canga) por 1 minuto. No Carnaval você vai usar.' },
  { f: 'Nenhum dia falhado é o que separa quem tira a canga de quem continua amarrando.', m: 'Fila de hoje: aperta 10 segundos, solta 5. 10 vezes. Mais forte que na semana 1.' },
  { f: 'Semana 2 completa. Legging e short param de sobrar atrás.', m: 'Sai de legging hoje SEM blusa comprida por cima.' },
  { f: 'Semana 3: descida mais lenta. Mais tempo de bumbum trabalhando. É a semana de encher.', m: 'Pia de novo: 15 de cada lado, segurando 3 segundos lá atrás.' },
  { f: 'Você não está mais escondendo. Está esperando o dia 21 pra provar.', m: 'Foto de lado com a Pose 1. Compara com a do dia 1 (só você vê).' },
  { f: 'Hoje é o dia de fazer a coisa que você evitava.', m: null /* MISSAO_DOR pela dor principal */ },
  { f: 'O bumbum acordado não volta a dormir. Mas ele precisa do seu ritual todo dia.', m: 'Hoje: escada, fila e pia. Os 3 gatilhos no mesmo dia.' },
  { f: 'Veste a roupa que você tinha desistido. Ela é sua de novo.', m: 'Separa uma roupa que você não usava por causa do bumbum e usa hoje.' },
  { f: 'Amanhã é o dia 21. Amanhã você compara.', m: 'Separa a MESMA calça da foto do dia 1. Amanhã de manhã, depois do ritual, você tira a foto de novo.' },
  { f: 'DIA 21. Você parou de esconder o bumbum.', m: 'Mesma calça, mesma pose, mesma luz do dia 1. Tira a foto e coloca as duas lado a lado.' },
];

export function diaDe(day, dorKey = 'praia') {
  if (day > 21) return {
    f: 'Fase 2: o bumbum acordou. Agora o ritual é o que mantém ele acordado. Todo dia, antes de levantar.',
    m: ['Escada pelo calcanhar o dia todo.', 'Fila: 10 apertos de 10 segundos.', 'Pia: 15 de cada lado.', 'Foto de costas e não apaga.'][day % 4],
  };
  const d = DIAS[Math.max(1, day)];
  return { f: d.f, m: d.m || MISSAO_DOR[dorKey] || MISSAO_DOR.praia };
}

/* ---------- Check-ins: viram prova (com autorização) ---------- */
export const CHECKINS = {
  3: { q: 'Subindo a escada hoje, onde você sentiu?', opts: [['bumbum', '🍑 No bumbum!'], ['os2', '🔥 Bumbum e coxa'], ['coxa', '🦵 Ainda só na coxa']],
    resp: { bumbum: 'ACORDOU. É exatamente isso. Agora não para.', os2: 'Ele está acordando. Em poucos dias a coxa para de roubar o trabalho dele.', coxa: 'Ele ainda está espreguiçando. Na ponte, afasta mais os pés e empurra pelo calcanhar. Em 2 dias você sente.' } },
  7: { q: 'A calça jeans ou a legging vestiu diferente atrás?', opts: [['muito', '😍 Muito diferente'], ['pouco', '🙂 Um pouco'], ['ainda', '⏳ Ainda não reparei']],
    resp: { muito: 'É o bumbum acordado preenchendo a roupa. E ainda é só a semana 1.', pouco: 'Começou. Semana 2 é quando a roupa muda de verdade.', ainda: 'Veste a calça da foto do dia 1 amanhã e olha de lado. Semana 2 é quando você vê.' } },
  14: { q: 'Legging e short ainda sobram atrás?', opts: [['nao', '🔥 Não sobram mais'], ['menos', '👍 Sobram menos'], ['igual', '😐 Igual']],
    resp: { nao: 'Isso é bumbum acordado e cheio. Mais 7 dias.', menos: 'Está enchendo. A semana 3 é a semana de encher.', igual: 'Semana 3 a descida fica mais lenta: é ali que enche. Faz devagar e apertando.' } },
  21: { q: 'Comparando com a foto do dia 1, o que mudou?', opts: [['tudo', '🤩 Parei de esconder'], ['muito', '😍 Mudou muito'], ['pouco', '🙂 Mudou um pouco']],
    resp: { tudo: 'VOCÊ CONSEGUIU. Acabou o tempo de esconder o bumbum.', muito: 'Isso é seu. E daqui pra frente é só manter.', pouco: 'Músculo que dormiu anos acordou em 21 dias. Agora é a fase de encher: não para.' } },
};

/* ---------- Lembrete diário (.ics) no horário em que ela acorda ---------- */
const HORA = { '<6': [5, 30], '6-7': [6, 0], '7-8': [7, 0], '8+': [8, 0] };
export function lembreteICS(acorda) {
  const [h, m] = HORA[acorda] || [6, 30];
  const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(h, m, 0, 0);
  const p = n => String(n).padStart(2, '0');
  const dt = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(h)}${p(m)}00`;
  const url = location.origin + '/app/#hoje';
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Efeito Biquini//Ritual//PT', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:ritual-${Date.now()}@efeitobiquini`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
    `DTSTART:${dt}`, 'DURATION:PT7M', 'RRULE:FREQ=DAILY;COUNT=60',
    'SUMMARY:🍑 Ritual de 7 min ANTES de levantar', `DESCRIPTION:Não levanta ainda. Abre o app e acorda o seu bumbum: ${url}`, `URL:${url}`,
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Ritual de 7 min antes de levantar', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  return { blob: new Blob([ics], { type: 'text/calendar' }), hora: `${p(h)}:${p(m)}` };
}
