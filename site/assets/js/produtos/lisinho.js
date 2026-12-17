/* BUMBUM LISINHO — order bump do checkout (R$ 24,90), avulso no app (R$ 47), item do Kit e presente da oferta final da recuperação.
   Copy própria do Efeito Biquíni (17/12). Rotina de cuidado GENTIL da pele do bumbum: banho morno, hidratação, máscara de aveia e hábitos.
   REGRA (dono, 17/12): nada que agrida a pele. Sem esfoliante, sem escova seca, sem bucha, sem ácido, sem receita caseira irritante.
   SEM promessa de tratamento: "celulite" só como aparência, nada some. Ferida, foliculite ou mancha que muda → dermatologista. */

export const INTRO = {
  titulo: 'Bumbum Lisinho',
  gancho: 'Não adianta o bumbum acordar e chegar no biquíni com bolinha, manchinha e pele de lixa.',
  texto: [
    '5 minutos no banho, com coisa que você já tem em casa: banho morno, hidratante na hora certa, a máscara de aveia da semana e os cuidados de roupa, depilação e sol que deixam a pele em paz.',
    'O ritual cuida do formato. O Lisinho cuida da pele, sem esfregar e sem agredir. Os dois juntos é que fazem você tirar a canga sem pensar.',
  ],
};

/* Passos: id, nome, img, quando, como, erro, dica */
export const PASSOS = [
  {
    id: 's1', nome: 'Banho morno, sem bucha', img: '/assets/img/lisinho/s1b.webp', quando: 'Todo dia',
    como: ['Água morna, não quente. Banho quente tira a oleosidade natural e deixa a pele áspera.', 'Sabonete suave só onde precisa, espalhado com a mão. Sem bucha e sem luva.', 'Para secar, encoste a toalha na pele dando batidinhas, sem esfregar.'],
    erro: 'Água bem quente e bucha todo dia. A pele fica sem proteção e o bumbum ganha mais bolinha, não menos.',
    dica: 'Deixe o bumbum para o fim do banho: é só um enxágue morno.',
  },
  {
    id: 's2', nome: 'Máscara de aveia', img: '/assets/img/lisinho/s2b.webp', quando: '1x por semana (domingo), no banho',
    como: ['Numa tigela, misture 2 colheres de sopa de aveia em flocos finos com água morna até virar uma pasta mole.', 'Com a pele molhada, espalhe com a mão no bumbum e na parte de trás da coxa, sem esfregar.', 'Deixe 5 minutos e enxágue com água morna, só deixando a água escorrer.'],
    erro: 'Esfregar a aveia como se fosse esfoliante. Ela é para acalmar e amaciar, não para lixar.',
    dica: 'Sem aveia em casa? Pule a semana. O hidratante de todo dia já faz o trabalho.',
  },
  {
    id: 's3', nome: 'Hidratação na pele úmida', img: '/assets/img/lisinho/s3.webp', quando: 'Todo dia, logo que sair do banho',
    como: ['Seque só tirando o excesso: a pele fica úmida.', 'Passe o hidratante no bumbum e na coxa massageando de baixo para cima, até absorver.', 'Pele muito seca: 2 ou 3 gotas de óleo (amêndoas ou coco) misturadas no hidratante.'],
    erro: 'Esperar secar e passar depois. É na pele úmida que o hidratante faz a diferença.',
    dica: 'Deixe o pote dentro do banheiro, do lado da toalha. O hábito vem do lugar.',
  },
  {
    id: 's4', nome: 'Roupa, depilação e sol', img: '/assets/img/lisinho/s4.webp', quando: 'Todo dia',
    como: ['Calcinha de algodão no dia a dia e para dormir. Troque a roupa suada (academia, calor) logo que puder.', 'Depilação: lâmina nova, a favor dos pelos, e hidratante depois.', 'Praia e piscina: protetor solar no bumbum também. É lá que aparecem as manchinhas.'],
    erro: 'Legging e jeans apertados o dia inteiro, sem respiro. O atrito e o suor são o que mais faz bolinha.',
    dica: 'Dormir sem calcinha ou com uma larguinha de algodão dá um descanso pra pele.',
  },
];

/* Semana: índice 0 = segunda. Cada dia lista os ids dos passos. */
export const SEMANA = [
  { dia: 'Segunda', passos: ['s1', 's3', 's4'] },
  { dia: 'Terça', passos: ['s1', 's3', 's4'] },
  { dia: 'Quarta', passos: ['s1', 's3', 's4'] },
  { dia: 'Quinta', passos: ['s1', 's3', 's4'] },
  { dia: 'Sexta', passos: ['s1', 's3', 's4'] },
  { dia: 'Sábado', passos: ['s1', 's3', 's4'] },
  { dia: 'Domingo', passos: ['s1', 's2', 's3', 's4'] },
];

export const CURTO = { s1: '🚿 Banho morno, sem bucha', s2: '🥣 Máscara de aveia (5 min)', s3: '🧴 Hidratante na pele úmida', s4: '🩲 Roupa que respira (e protetor se for pegar sol)' };

export const FAQ = [
  ['A celulite some?', 'Não existe rotina que faça a celulite sumir, e quem promete isso está mentindo. O que muda é a pele: lisa, hidratada e sem bolinha, ela fica mais uniforme e bonita na luz. O formato quem cuida é o ritual.'],
  ['O que são essas bolinhas no bumbum?', 'Na maioria das vezes é pelinho encravado ou pele ressecada e áspera. Banho morno, roupa que respira e hidratação todo dia costumam melhorar a textura. Bolinha vermelha, dolorida ou com pus é caso de dermatologista.'],
  ['Posso usar bucha ou esfoliante?', 'Aqui não. A ideia do Lisinho é cuidar sem agredir: pele esfregada fica irritada e faz mais bolinha. Banho morno e hidratante resolvem a maior parte.'],
  ['Em quanto tempo eu sinto diferença?', 'A maciez costuma aparecer nos primeiros dias de hidratação diária. A textura (bolinhas, aspereza) leva algumas semanas de rotina.'],
  ['Qual hidratante?', 'O que você já tem serve. Se puder escolher, prefira um sem perfume.'],
  ['Tenho pele sensível.', 'Comece só com banho morno e hidratante sem perfume. A máscara de aveia é a mais suave de todas; se arder ou coçar, pule.'],
];

export const ALERTAS = [
  'Ferida, bolinha vermelha dolorida ou com pus, coceira forte ou mancha que muda de cor ou de tamanho: procure um dermatologista.',
  'Alergia a algum óleo ou produto? Não use. Na dúvida, teste antes num pedacinho da pele do braço.',
  'Isto é cuidado de beleza do dia a dia. Não trata doença de pele.',
];
