/* BARRIGA DE BIQUÍNI — oferta do dia 21: 14 dias de hábitos para a barriga estufar menos.
   Checklist diário (8 hábitos), foco do dia, Termômetro do Inchaço (ela registra, o app mostra o gráfico dela),
   Pausa Anti-Estufa (respiração sentada de 3 min) e respiração guiada COM alertas de contraindicação na tela.
   Sem cardápio, sem porção, sem número de resultado, sem prescrição. REVISAR com profissional (PENDENCIAS #38). */

export const CAUSA = {
  h: 'Sua barriga não é toda gordura. Boa parte é INCHAÇO.',
  p: [
    'Sabe quando você acorda com a barriga lisa e à noite ela está estufada? Gordura não aparece e some no mesmo dia. Inchaço sim.',
    'Água presa, gás, intestino parado e sal escondido. É isso que empurra a barriga pra frente e faz o biquíni marcar.',
    'A boa notícia: o inchaço oscila de um dia para o outro. Quando você passa a ANOTAR como a barriga está, vê o que piora e o que ajuda no SEU corpo. É isso que o Termômetro do Inchaço faz.',
  ],
};

export const REGRAS = [
  { t: '1. Hidratação ajuda o dia a fluir', d: 'Ficar o dia todo sem beber água costuma deixar o corpo mais pesado. Água à vista, o dia inteiro.' },
  { t: '2. Sal é inchaço com outro nome', d: 'Não é o sal do arroz: é o sal escondido em pacote, embutido, tempero pronto e salgadinho.' },
  { t: '3. Gás estufa em minutos', d: 'Refrigerante, água com gás, chiclete, canudo e comer rápido enchem a barriga de ar.' },
  { t: '4. Intestino parado é barriga pra frente', d: 'Fibra + água + movimento. Os três juntos. Um sem os outros não funciona.' },
  { t: '5. Respirar com calma também conta', d: 'A respiração guiada (e a Pausa Anti-Estufa, para o meio do dia) ajuda a soltar a tensão do abdômen. Faça sem forçar.' },
];

export const HABITOS = [
  { id: 'agua1', t: 'Copo de água ao acordar', d: 'Antes do café. Ainda na beira da cama.' },
  { id: 'agua', t: 'Garrafa cheia de manhã e outra à tarde', d: 'Deixa a garrafa na sua frente. O que está à vista você bebe.' },
  { id: 'respira', t: 'Respiração guiada (2 min)', d: 'Na cama, depois do ritual, ou a Pausa Anti-Estufa durante o dia.' },
  { id: 'fibra', t: 'Metade do prato de verdura no almoço', d: 'Folha, legume, salada. Antes do resto.' },
  { id: 'sal', t: 'Zero pacote hoje', d: 'Sem salgadinho, embutido, tempero em cubo e comida pronta.' },
  { id: 'mastiga', t: 'Garfo no prato entre as garfadas', d: 'Comer devagar = menos ar engolido = menos barriga estufada.' },
  { id: 'anda', t: '10 minutos andando depois do almoço ou jantar', d: 'Pode ser dentro de casa. Destrava o intestino e solta o gás.' },
  { id: 'cha', t: 'Chá morno depois do jantar', d: 'Hortelã, gengibre, camomila ou erva-doce, sem açúcar (veja os alertas na aba Shot).' },
];

/* Respiração diafragmática suave, SEM apneia e SEM "puxar o umbigo": é o ritmo, não força.
   Os alertas aparecem NA TELA antes do play (instrução de execução do exercício). */
export const RESPIRACAO = {
  t: 'Respiração guiada',
  alertas: [
    'Faça sem forçar e sem prender o ar. Se sentir tontura, dor ou falta de ar, pare e respire normal.',
    'Grávida, pós-parto recente, com hérnia, cirurgia abdominal recente, pressão alta ou problema cardíaco/respiratório: converse com seu médico antes de fazer.',
  ],
  /* inspira / solta em segundos; ciclos */
  ritmo: { inspira: 4, solta: 6, ciclos: 6 },
  passos: [
    'Deitada de barriga pra cima, joelhos dobrados (a mesma posição do ritual). Mão leve na barriga.',
    'Inspira pelo nariz em 4 tempos, deixando a barriga subir devagar.',
    'Solta pela boca em 6 tempos, como quem sopra uma vela de longe, sem esforço.',
    'Repete 6 vezes, no ritmo da bolinha. Sem segurar o ar.',
  ],
};

export const FOCO = [
  null,
  'Dia 1: a primeira garrafa de água é a mais difícil. Enche e deixa na sua frente.',
  'Dia 2: lê o rótulo de 1 coisa da sua despensa. Se o sódio é alto, sai do carrinho.',
  'Dia 3: repara como a barriga acorda de manhã e como está à noite. Anota no Termômetro.',
  'Dia 4: troca o refrigerante por água com limão e hortelã. Gelada.',
  'Dia 5: caminhada de 10 minutos depois do almoço. Mesmo que seja no corredor.',
  'Dia 6: veste a calça que apertava na cintura e repara como ela está.',
  'Dia 7: fim da semana 1. Olha o gráfico do Termômetro: o que você reparou?',
  'Dia 8: feijão? Deixa de molho de véspera e troca a água antes de cozinhar. Muita gente tolera melhor.',
  'Dia 9: come devagar hoje em TODAS as refeições. Garfo no prato.',
  'Dia 10: sem chiclete e sem canudo. Ar engolido também é barriga.',
  'Dia 11: faça a respiração guiada de manhã e à noite.',
  'Dia 12: veste o biquíni em casa e olha de lado. Repara no que mudou na sua rotina.',
  'Dia 13: amanhã é o dia 14. Separa a roupa que você quer usar.',
  'Dia 14: 14 dias de hábito cumpridos. Agora é manter o que funcionou pra você.',
];

/* Dicas gerais (educativo): o que costuma pesar × o que costuma cair bem. Cada corpo reage de um jeito: use o Termômetro para descobrir o seu. */
export const ESTUFA = ['Refrigerante (inclusive zero) e água com gás', 'Chiclete e bala', 'Salgadinho, biscoito, comida de pacote', 'Embutidos (presunto, salsicha, mortadela)', 'Tempero em cubo e molho pronto', 'Feijão sem deixar de molho', 'Excesso de adoçante e produto "diet"', 'Comer rápido, falando ou de pé', 'Álcool, principalmente cerveja'];
export const DESINCHA = ['Água o dia inteiro', 'Pepino, melancia, abacaxi, mamão', 'Hortelã, gengibre, camomila, erva-doce (chás mornos)', 'Abobrinha, chuchu, abóbora, folhas', 'Iogurte natural', 'Aveia', 'Limão na água e na salada', 'Ervas no lugar do sal: salsinha, orégano, alho'];

/* TERMÔMETRO DO INCHAÇO — ela marca a barriga de manhã e à noite (1 = leve … 5 = estufada) e os hábitos do dia.
   Tudo fica só no aparelho (localStorage eb_termometro). Nada de diagnóstico: é um diário de percepção. */
export const NIVEIS = [
  { v: 1, ico: '😌', t: 'Leve' },
  { v: 2, ico: '🙂', t: 'Tranquila' },
  { v: 3, ico: '😐', t: 'Meio cheia' },
  { v: 4, ico: '😕', t: 'Estufada' },
  { v: 5, ico: '😣', t: 'Bem estufada' },
];
export const GATILHOS = [
  { id: 'agua', t: 'Bebi bastante água' },
  { id: 'pacote', t: 'Comi comida de pacote' },
  { id: 'gas', t: 'Tomei refrigerante / água com gás' },
  { id: 'rapido', t: 'Comi correndo' },
  { id: 'andei', t: 'Me movimentei depois de comer' },
  { id: 'respirei', t: 'Fiz a respiração' },
];

/* PAUSA ANTI-ESTUFA — 3 minutos sentada, para o meio do expediente. Sem equipamento, sem sair do lugar. */
export const PAUSA = {
  t: 'Pausa Anti-Estufa',
  d: '3 minutos sentada, no meio do dia, para soltar a tensão do abdômen e destravar o corpo.',
  alertas: ['Faça sem forçar. Se sentir dor ou tontura, pare.', 'Pós-parto recente, cirurgia abdominal ou hérnia: converse com seu médico antes.'],
  etapas: [
    { t: 'Sente e solte os ombros', s: 20, d: 'Pés no chão, coluna alta, mãos nas coxas. Deixe os ombros caírem.' },
    { t: 'Respira com calma', s: 60, d: 'Inspira pelo nariz em 4 tempos e solta pela boca em 6. Mão leve na barriga.' },
    { t: 'Torção suave', s: 40, d: 'Gire o tronco devagar para a direita, segurando no encosto da cadeira. Respire. Depois, para a esquerda.' },
    { t: 'Joelho ao peito alternado', s: 40, d: 'Sentada, leve um joelho em direção ao peito sem forçar e troque, como uma marcha devagar.' },
    { t: 'Levanta e anda', s: 20, d: 'Fique em pé, alongue os braços para cima e dê alguns passos.' },
  ],
};
