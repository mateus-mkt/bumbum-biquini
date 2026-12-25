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
      ['1a3', '📆', 'De 1 a 5 anos'],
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
  menos1: 'há menos de 1 ano', '1a3': 'há alguns anos', '5mais': 'há mais de 5 anos',
  gravidez: 'desde a gravidez', sempre: 'desde que se entende por gente',
};
/* Respostas do QUIZ (quiz-data.js) citadas na devolutiva: a ficha não pergunta de novo o que o quiz já sabe. */
export const QUIZ_EVITA = { praia: 'tirar a canga na praia', academia: 'treinar no meio da academia', roupa: 'usar roupa justa ou vestido', foto: 'tirar foto de costas', luz: 'ficar com a luz acesa', escada: 'subir a escada na frente de alguém' };
export const QUIZ_OUVIU = { piada: 'já virou piada por causa do bumbum e riu junto pra disfarçar', familia: 'já ouviu comentário no almoço de família e engoliu calada', olhar: 'sente o olhar dos outros mesmo quando ninguém fala nada', eu: 'se cobra toda vez que se olha no espelho' };
export const QUIZ_TENTOU = { academia: 'academia', agachamento: 'agachamento todo dia', creme: 'creme e massagem', youtube: 'treino de YouTube', clinica: 'procedimento de clínica' };
export const QUIZ_FORMATO = { caido: 'caído', achatado: 'achatado', quadrado: '"quadrado"', semvolume: 'sem volume' };
/* m = como ela chama o motivo; t = o acolhimento ("não foi você"); dica = vai para a tela final; ponte/fecho = o gancho do Sob Medida */
export const MOTIVO = {
  tempo: { m: 'falta de tempo', t: 'Não por preguiça: era um plano que pedia uma hora que você não tem.', dica: 'No dia corrido, a versão de 3 minutos conta. Feito é melhor que perfeito.',
    ponte: 'você me contou que a rotina sempre te engoliu. O que faz parar não é falta de vontade: é um plano que não cabe no seu dia.', fecho: 'Dessa vez o plano cabe na sua rotina.' },
  desanimo: { m: 'desânimo depois de poucos dias', t: 'Não por fraqueza: a maioria larga no dia 4, quando o espelho ainda não mudou. Não é você. É o dia 4.', dica: 'Marque no calendário: "dia 4: não parar". É o dia em que quase todo mundo desiste.',
    ponte: 'você me contou que das outras vezes parou no meio do caminho. E quem para no dia 4 não para por falta de exercício: para porque não tinha um plano pra esse dia.', fecho: 'Dessa vez você tem um plano pro dia 4.' },
  resultado: { m: 'não ver resultado', t: 'Não porque o seu corpo não tem jeito: o que você fazia não acordava o músculo certo.', dica: 'Compare as fotos, não o espelho. O espelho mente nos primeiros dias; a foto não.',
    ponte: 'você me contou que já desistiu achando que o seu corpo não tinha jeito. O que faltava era saber o que fazer no SEU corpo, todo dia, sem adivinhar.', fecho: 'Dessa vez você não precisa adivinhar.' },
  generico: { m: 'não saber o que fazer pro seu corpo', t: 'Não por falta de esforço: você seguia o plano de outra pessoa, num corpo que não é o dela.', dica: 'Siga a ordem do app, sem pular. Cada dia prepara o seguinte.',
    ponte: 'você me contou que sempre seguiu plano genérico, feito pro corpo de outra pessoa.', fecho: 'Dessa vez o plano é seu.' },
  vergonha: { m: 'vergonha de treinar na frente dos outros', t: 'Não por fraqueza: você nunca precisou de academia. Precisou de um lugar onde ninguém te olha.', dica: 'Na cama, de porta fechada. Ninguém precisa saber até o dia em que repararem.',
    ponte: 'você me contou que a vergonha sempre te travou. O que faltava era um plano pra seguir no seu canto, sabendo que está fazendo certo.', fecho: 'Dessa vez você faz certo, no seu canto.' },
};
/* hora = quando a Bia chama no WhatsApp (acompanhamento, 22/12). Igual ao banco (005_acompanhamento.sql): mudar os dois juntos. */
export const HORARIO = {
  acordar: { ritual: 'logo ao acordar, ainda na cama', amanha: 'ao acordar', hora: '6h30', chama: 'ao acordar' },
  almoco: { ritual: 'na hora do almoço', amanha: 'na hora do almoço', hora: '12h', chama: 'na hora do almoço' },
  noite: { ritual: 'à noite, antes de dormir', amanha: 'à noite, antes de dormir', hora: '21h', chama: 'à noite' },
  livre: { ritual: 'no primeiro momento livre do dia (ative o lembrete no app)', amanha: 'no primeiro momento livre', hora: '9h', chama: 'de manhã' },
};
