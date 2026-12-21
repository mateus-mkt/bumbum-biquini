/* Ficha de anamnese (pós-compra): telas, opções e rótulos. Copy aprovada em 21/12 (plano "Anamnese obrigatória").
   Uma pergunta por tela. `conta` = para qual complemento a opção puxa no placar (devolutiva.js): 'sm' (Bumbum Sob Medida),
   'bar' (Barriga de Biquíni), 'ambos' ou nada. O texto livre (tela 11) vai só para o n8n/banco, nunca para PostHog/Meta. */

export const TELAS = [
  { id: 'abertura', tipo: 'abertura' },
  { id: 'dados', tipo: 'dados', q: 'Confirma pra mim:' },
  {
    id: 'objetivo', tipo: 'um', q: 'Se você pudesse mudar só <mark>UMA</mark> coisa no seu corpo até o próximo verão, qual seria?',
    opcoes: [
      ['empinado', '🍑', 'Um bumbum empinado e redondo, que finalmente preencha a calça', 'sm'],
      ['firme', '✨', 'Um bumbum firme, sem a flacidez que me faz esconder de costas', 'sm'],
      ['barriga', '🩱', 'Uma barriga lisa, que não salte por cima da calça', 'bar'],
      ['inchaco', '🎈', 'Parar de me sentir estufada e inchada todo santo dia', 'bar'],
    ],
  },
  {
    id: 'espelho', tipo: 'um', q: 'Quando você se olha de lado no espelho, sem roupa, o que dói mais?',
    opcoes: [
      ['bumbum', '😔', 'O bumbum caído e achatado, sem forma nenhuma', 'sm'],
      ['barriga', '😣', 'A barriga, que aparece antes de tudo', 'bar'],
      ['ambos', '💔', 'As duas coisas, e eu evito até olhar', 'ambos'],
      ['evito', '🙈', 'Eu nem me olho mais de lado', null],
    ],
  },
  {
    id: 'situacoes', tipo: 'varios', q: 'Em qual dessas situações o seu corpo já te fez se sentir humilhada?', sub: 'Pode marcar mais de uma.',
    opcoes: [
      ['praia', '🏖️', 'Inventei uma desculpa pra não ir à praia ou à piscina'],
      ['foto', '📸', 'Pedi pra apagar uma foto, ou me escondi atrás de alguém'],
      ['provador', '👗', 'Saí do provador sem levar nada, com vontade de chorar'],
      ['luz', '💡', 'Apaguei a luz ou evitei ficar sem roupa na frente dele'],
      ['piada', '💬', 'Alguém fez piada ou comentário sobre o meu corpo'],
      ['nenhuma', '🤍', 'Nenhuma dessas', null, true],
    ],
  },
  {
    id: 'tempo', tipo: 'um', q: 'Há quanto tempo você convive com isso?',
    opcoes: [
      ['menos1', '🗓️', 'Menos de 1 ano'],
      ['1a3', '📆', 'De 1 a 3 anos'],
      ['5mais', '⏳', 'Mais de 5 anos'],
      ['gravidez', '🤰', 'Desde a gravidez'],
      ['sempre', '🧒', 'Desde que eu me entendo por gente'],
    ],
  },
  {
    id: 'tentou', tipo: 'varios', q: 'O que você já tentou antes?', sub: 'Pode marcar mais de uma.',
    opcoes: [
      ['academia', '🏋️', 'Academia'],
      ['dieta', '🥗', 'Dieta ou jejum'],
      ['videos', '📱', 'Vídeos e desafios da internet'],
      ['cremes', '🧴', 'Cremes, chás ou cintas'],
      ['nada', '🤷', 'Nunca tentei nada de verdade', null, true],
    ],
  },
  {
    id: 'motivo', tipo: 'um', q: 'E o que fez você parar das outras vezes?', sub: 'Seja sincera, ninguém aqui vai te julgar.',
    opcoes: [
      ['tempo', '⏰', 'Falta de tempo: a rotina me engole'],
      ['desanimo', '📉', 'Começava animada e desanimava em poucos dias'],
      ['resultado', '🪞', 'Não via resultado e achei que o meu corpo não tinha jeito'],
      ['generico', '🧩', 'Não sabia o que fazer pro MEU corpo, seguia coisa genérica'],
      ['vergonha', '🫣', 'Vergonha de treinar na frente dos outros'],
    ],
  },
  {
    id: 'horario', tipo: 'um', q: 'Em que hora do dia você consegue, de verdade, 7 minutos só pra você?',
    opcoes: [
      ['acordar', '🌅', 'Logo ao acordar'],
      ['almoco', '☀️', 'Na hora do almoço'],
      ['noite', '🌙', 'À noite, antes de dormir'],
      ['livre', '🔀', 'Não tenho horário fixo'],
    ],
  },
  {
    id: 'saude', tipo: 'varios', q: 'Pra sua segurança: alguma dessas situações vale pra você hoje?', sub: 'Pode marcar mais de uma.',
    opcoes: [
      ['joelho', '🦵', 'Dor no joelho'],
      ['lombar', '🦴', 'Dor na lombar ou na coluna'],
      ['posparto', '👶', 'Tive bebê há menos de 6 meses'],
      ['gravida', '🤰', 'Estou grávida'],
      ['nenhuma', '✅', 'Nenhuma', null, true],
    ],
  },
  { id: 'texto', tipo: 'texto', q: 'Agora, com as suas palavras: o que mais te machuca hoje quando você pensa no seu corpo?' },
];

/* Rótulos usados na devolutiva */
export const OBJETIVO = {
  empinado: { o: 'um bumbum empinado, que preencha a calça', g: 'vestir uma calça e se sentir bonita de costas, sem puxar a blusa pra esconder' },
  firme: { o: 'um bumbum firme, sem flacidez', g: 'andar de biquíni sem ficar calculando o ângulo de cada foto' },
  barriga: { o: 'uma barriga lisa', g: 'sentar sem cruzar os braços na frente da barriga' },
  inchaco: { o: 'parar de viver estufada', g: 'terminar o dia sem ter que abrir o botão da calça' },
};
export const SITUACAO = {
  praia: 'inventou desculpa pra não ir à praia',
  foto: 'pediu pra apagar uma foto',
  provador: 'saiu do provador sem levar nada',
  luz: 'apagou a luz pra não ser vista',
  piada: 'ouviu piada sobre o seu corpo',
};
export const TEMPO = {
  menos1: 'há menos de 1 ano', '1a3': 'há 1 a 3 anos', '5mais': 'há mais de 5 anos',
  gravidez: 'desde a gravidez', sempre: 'desde que se entende por gente',
};
export const TENTOU = { academia: 'academia', dieta: 'dieta ou jejum', videos: 'vídeos e desafios da internet', cremes: 'cremes, chás ou cintas' };
export const MOTIVO = {
  tempo: { m: 'falta de tempo', t: 'Não foi falta de força de vontade: foi um plano que pedia uma hora que você não tem.', dica: 'No dia corrido, a versão de 3 minutos conta. Feito é melhor que perfeito.' },
  desanimo: { m: 'desânimo depois de poucos dias', t: 'A maioria larga por volta do dia 4, quando o espelho ainda não mudou e a cabeça diz "não está funcionando". Não é você: é o dia 4.', dica: 'Marque no calendário: "dia 4: não parar". É o dia em que quase todo mundo desiste.' },
  resultado: { m: 'não ver resultado', t: 'O seu corpo tem jeito. O que não tinha jeito era fazer movimento que não acorda o músculo certo.', dica: 'Compare as fotos, não o espelho. O espelho mente nos primeiros dias; a foto não.' },
  generico: { m: 'não saber o que fazer pro seu corpo', t: 'Você seguia o plano de outra pessoa, num corpo que não é o dela.', dica: 'Siga a ordem do app, sem pular. Cada dia prepara o seguinte.' },
  vergonha: { m: 'vergonha de treinar na frente dos outros', t: 'Você nunca precisou de academia. Precisou de um lugar onde ninguém te olha.', dica: 'Na cama, de porta fechada. Ninguém precisa saber até o dia em que repararem.' },
};
export const HORARIO = {
  acordar: { ritual: 'logo ao acordar, ainda na cama', amanha: 'ao acordar' },
  almoco: { ritual: 'na hora do almoço', amanha: 'na hora do almoço' },
  noite: { ritual: 'à noite, antes de dormir', amanha: 'à noite, antes de dormir' },
  livre: { ritual: 'no primeiro momento livre do dia (ative o lembrete no app)', amanha: 'no primeiro momento livre' },
};
