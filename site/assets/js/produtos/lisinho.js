/* BUMBUM LISINHO — order bump do checkout (R$ 24,90), avulso no app (R$ 47), item do Kit e presente da oferta final da recuperação.
   Copy própria do Efeito Biquíni (17/12). Rotina de cuidado da pele do bumbum: esfoliação, escova seca, hidratação e hábitos.
   SEM promessa de tratamento: "celulite" só como aparência, nada some. Ferida, foliculite ou mancha que muda → dermatologista.
   REVISAR com dermatologista antes de escalar (PENDENCIAS #38). Os alertas abaixo são obrigatórios na tela. */

export const INTRO = {
  titulo: 'Bumbum Lisinho',
  gancho: 'Não adianta o bumbum acordar e chegar no biquíni com bolinha, manchinha e pele de lixa.',
  texto: [
    '5 minutos no banho, com coisa que você já tem em casa: o que fazer em cada dia da semana, a receita do esfoliante de cozinha e os erros de roupa, depilação e sol que deixam bolinha.',
    'O ritual cuida do formato. O Lisinho cuida da pele. Os dois juntos é que fazem você tirar a canga sem pensar.',
  ],
};

/* Passos: id, nome, img, quando, como, erro, dica */
export const PASSOS = [
  {
    id: 's1', nome: 'Esfoliação', img: '/assets/img/lisinho/s1.webp', quando: '2x por semana, no banho (terça e sexta)',
    como: ['Receita: 2 colheres de sopa de açúcar + 1 colher de sopa de óleo (coco, amêndoas ou o azeite da cozinha). Ou o esfoliante que você já tem.', 'Com a pele molhada, espalhe no bumbum e na parte de trás da coxa com movimentos circulares leves, 1 minuto de cada lado.', 'Enxágue com água morna, não quente.'],
    erro: 'Esfregar com força ou todo dia. Pele vermelha e ardendo é sinal de que passou do ponto.',
    dica: 'Não esfolie no dia da depilação. Espere 2 dias.',
  },
  {
    id: 's2', nome: 'Escova seca', img: '/assets/img/lisinho/s2.webp', quando: '2x por semana, antes do banho (segunda e quinta)',
    como: ['Com a pele SECA, passe a escova de cerdas naturais no bumbum e na coxa, sempre de baixo para cima.', 'Movimentos leves e rápidos, 1 a 2 minutos no total.', 'Depois, banho normal.'],
    erro: 'Escova dura ou pressão forte. É uma "varridinha", não uma lixa.',
    dica: 'Sem escova? Use uma luva de banho seca. Lave e deixe secar ao sol uma vez por semana.',
  },
  {
    id: 's3', nome: 'Hidratação na pele úmida', img: '/assets/img/lisinho/s3.webp', quando: 'Todo dia, logo que sair do banho',
    como: ['Seque só tirando o excesso: a pele fica úmida.', 'Passe o hidratante no bumbum e na coxa massageando de baixo para cima, até absorver.', 'Pele muito seca: 2 ou 3 gotas de óleo misturadas no hidratante.'],
    erro: 'Esperar secar e passar depois. É na pele úmida que o hidratante faz a diferença.',
    dica: 'Deixe o pote dentro do banheiro, do lado da toalha. O hábito vem do lugar.',
  },
  {
    id: 's4', nome: 'Roupa, depilação e sol', img: '/assets/img/lisinho/s4.webp', quando: 'Todo dia',
    como: ['Calcinha de algodão no dia a dia e para dormir. Troque a roupa suada (academia, calor) logo que puder.', 'Depilação: lâmina nova, a favor dos pelos, e hidratante depois. Esfoliação só 2 dias depois.', 'Praia e piscina: protetor solar no bumbum também. É lá que aparecem as manchinhas.'],
    erro: 'Legging e jeans apertados o dia inteiro, sem respiro. O atrito e o suor são o que mais faz bolinha.',
    dica: 'Dormir sem calcinha ou com uma larguinha de algodão dá um descanso pra pele.',
  },
];

/* Semana: índice 0 = segunda. Cada dia lista os ids dos passos. */
export const SEMANA = [
  { dia: 'Segunda', passos: ['s2', 's3', 's4'] },
  { dia: 'Terça', passos: ['s1', 's3', 's4'] },
  { dia: 'Quarta', passos: ['s3', 's4'] },
  { dia: 'Quinta', passos: ['s2', 's3', 's4'] },
  { dia: 'Sexta', passos: ['s1', 's3', 's4'] },
  { dia: 'Sábado', passos: ['s3', 's4'] },
  { dia: 'Domingo', passos: ['s3', 's4'] },
];

export const CURTO = { s1: '🧂 Esfoliação (1 min de cada lado)', s2: '🪮 Escova seca antes do banho', s3: '🧴 Hidratante na pele úmida', s4: '🩲 Roupa que respira (e protetor se for pegar sol)' };

export const FAQ = [
  ['A celulite some?', 'Não existe rotina que faça a celulite sumir, e quem promete isso está mentindo. O que muda é a pele: lisa, hidratada e sem bolinha, ela fica mais uniforme e bonita na luz. O formato quem cuida é o ritual.'],
  ['O que são essas bolinhas no bumbum?', 'Na maioria das vezes é pelinho encravado ou pele mais grossa e áspera (tipo lixa). Esfoliação leve e hidratação todo dia costumam melhorar a textura. Bolinha vermelha, dolorida ou com pus é caso de dermatologista.'],
  ['Em quanto tempo eu sinto diferença?', 'A maciez costuma aparecer nos primeiros dias de hidratação diária. A textura (bolinhas, aspereza) leva algumas semanas de rotina.'],
  ['Posso usar café no esfoliante?', 'Pode, no lugar do açúcar: 2 colheres de borra de café + 1 de óleo. Cuidado que mancha o rejunte do box.'],
  ['Qual hidratante?', 'O que você já tem serve. Se a pele é muito seca ou áspera, procure um hidratante corporal com ureia na farmácia.'],
  ['Tenho pele sensível.', 'Faça só a hidratação na primeira semana. Depois teste a esfoliação num pedacinho da pele, uma vez por semana, e veja como ela reage.'],
];

export const ALERTAS = [
  'Ferida, bolinha vermelha dolorida ou com pus, coceira forte ou mancha que muda de cor ou de tamanho: procure um dermatologista.',
  'Não esfolie pele irritada, queimada de sol ou recém-depilada.',
  'Alergia a algum óleo ou produto? Não use. Na dúvida, teste antes num pedacinho da pele do braço.',
  'Isto é cuidado de beleza do dia a dia. Não trata doença de pele.',
];
