/* Ficha de anamnese (pós-compra): telas, opções e rótulos. Copy aprovada em 21/12 (plano "Anamnese obrigatória").
   Revisão 21/12: só pergunta o que o quiz NÃO tem (todas as compradoras fazem o quiz). Formato do bumbum, o que ela evita,
   o que já ouviu e o que já tentou vêm do quiz e aparecem na devolutiva. Altura e peso como nos modelos de anamnese (régua).
   Uma pergunta por tela. `conta` = para qual complemento a opção puxa: 'sm' (Bumbum Sob Medida) ou 'bar' (Barriga de Biquíni).
   Texto livre, altura e peso vão só para o n8n/banco, nunca para PostHog/Meta. */

export const TELAS = [
  { id: 'abertura', tipo: 'abertura' },
  { id: 'altura', tipo: 'medida', q: 'Qual é a sua altura?', unidade: 'cm', min: 140, max: 200, padrao: 160, passo: 1 },
  { id: 'peso', tipo: 'medida', q: 'Qual é o seu peso hoje?', sub: 'Fica só entre nós: é o registro do seu dia 0.', unidade: 'kg', min: 40, max: 160, padrao: 65, passo: 1 },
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
export const TEMPO = {
  menos1: 'há menos de 1 ano', '1a3': 'há 1 a 3 anos', '5mais': 'há mais de 5 anos',
  gravidez: 'desde a gravidez', sempre: 'desde que se entende por gente',
};
/* Respostas do QUIZ (quiz-data.js) citadas na devolutiva: a ficha não pergunta de novo o que o quiz já sabe. */
export const QUIZ_EVITA = { praia: 'tirar a canga na praia', academia: 'treinar no meio da academia', roupa: 'usar roupa justa ou vestido', foto: 'tirar foto de costas', luz: 'ficar com a luz acesa', escada: 'subir a escada na frente de alguém' };
export const QUIZ_OUVIU = { piada: 'já fizeram piada com o seu bumbum', familia: 'já ouviu comentário no almoço de família', olhar: 'sente o olhar dos outros, mesmo quando ninguém fala nada', eu: 'se cobra toda vez que se olha no espelho' };
export const QUIZ_TENTOU = { academia: 'academia', agachamento: 'agachamento todo dia', creme: 'creme e massagem', youtube: 'treino de YouTube', clinica: 'procedimento de clínica' };
export const QUIZ_FORMATO = { caido: 'caído', achatado: 'achatado', quadrado: '"quadrado"', semvolume: 'sem volume' };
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
