/* SHOT ATIVA BUMBUM (7 chás) — order bump (R$ 9,90), R$ 19,90 no app e item do Kit. Posicionado como o shot da manhã do bumbum (17/12).
   Copy própria do Efeito Biquíni. Foco: rotina de bebida morna que acompanha o ritual.
   SEM promessa de emagrecimento ou de resultado: é hábito de bebida morna sem açúcar + informação prática.
   REGRA (dono, 17/12): só chás leves de uso comum (sem diurético forte, sem erva que mexa com pressão ou fígado)
   e sem caixas de alerta na tela. Fica 1 linha discreta (NOTA) para gravidez/amamentação/remédio contínuo. */

export const INTRO = {
  titulo: 'Shot Ativa Bumbum',
  gancho: 'O ritual acorda o bumbum. O shot é o hábito da manhã que fecha o ritual.',
  texto: [
    'O shot é um chá morno, sem açúcar, de manhã: 7 chás de mercado, o jeito certo de fazer e a hora certa de tomar. Um ritual de cuidado que cabe no seu dia.',
    'Ele não substitui o ritual. Entra como o hábito gostoso que deixa a manhã mais agradável, e que você faz sem esforço.',
  ],
};

export const NOTA = 'Grávida, amamentando ou com remédio contínuo? Confirme com o seu médico antes.';

/* nome, o que é, como fazer, quando tomar, cuidado */
export const CHAS = [
  {
    id: 'camomila', min: 5, nome: 'Camomila', ico: '🌼',
    resumo: 'Suave e floral. O chá de fechar o dia com calma.',
    fazer: '1 colher de sopa de flores secas em 250 ml de água quase fervendo. Tampa e deixa 5 minutos. Coa.',
    quando: 'No fim da tarde ou depois do jantar, morna.',
  },
  {
    id: 'hortela', min: 5, nome: 'Hortelã', ico: '🌿',
    resumo: 'Fresquinho e leve. Fica ótimo gelado no calor.',
    fazer: '8 a 10 folhas frescas (ou 1 colher de chá da seca) em 250 ml de água fervente. Abafa 5 minutos e coa.',
    quando: 'A qualquer hora do dia. Pode tomar gelado.',
  },
  {
    id: 'verde', min: 3, nome: 'Chá Verde', ico: '🍵',
    resumo: 'O clássico: leve e com um pouco de cafeína para a manhã render.',
    fazer: 'Água a 80 °C, não fervendo (ferver amarga). 1 colher de chá de folhas em 250 ml por 3 minutos.',
    quando: 'Só de manhã ou logo depois do almoço: tem cafeína e à noite atrapalha o sono.',
  },
  {
    id: 'cidreira', min: 5, nome: 'Erva-Cidreira', ico: '🍃',
    resumo: 'Cheirinho de limão, sabor macio. Chá de vó.',
    fazer: '1 colher de sopa de folhas (frescas ou secas) em 250 ml de água fervente. Abafa 5 minutos e coa.',
    quando: 'No fim da tarde ou à noite, morna.',
  },
  {
    id: 'gengibre', min: 5, nome: 'Gengibre com Limão', ico: '🍋',
    resumo: 'Quente, picante e cheiroso. Ótimo para o frio.',
    fazer: '3 rodelas finas de gengibre fresco em 250 ml de água. Ferve 5 minutos, desliga, espreme meio limão e coa.',
    quando: 'Depois do almoço, morno.',
  },
  {
    id: 'erva-doce', min: 8, nome: 'Erva-Doce', ico: '🌾',
    resumo: 'Suave e perfumada. Boa companheira do fim do dia.',
    fazer: '1 colher de chá de sementes em 250 ml de água fervente. Abafa 8 minutos e coa.',
    quando: 'Depois do jantar, morna.',
  },
  {
    id: 'maca-canela', min: 10, nome: 'Maçã com Canela', ico: '🍎',
    resumo: 'Docinho sem açúcar nenhum. Gosto de sobremesa.',
    fazer: 'Meia maçã em fatias finas e 1 pau de canela pequeno em 300 ml de água. Ferve 10 minutos em fogo baixo e coa.',
    quando: 'À tarde, morno. Também fica bom gelado.',
  },
];

/* Receitas dos chás (aba "Receitas"): ingredientes e passo a passo. Sem quantidade que vire dose terapêutica,
   sem promessa de efeito. O timer usa `min` de cada chá. `dica` = variação de sabor/serviço, nunca de "força". */
export const RECEITAS = {
  camomila: {
    rende: '1 xícara (250 ml)',
    ing: ['1 colher de sopa de flores secas de camomila', '250 ml de água'],
    passos: ['Esquente a água até quase ferver (as primeiras bolinhas no fundo da panela).', 'Coloque a camomila na xícara e despeje a água por cima.', 'Tampe com um pratinho e deixe 5 minutos.', 'Coe e tome morna, sem açúcar.'],
    dica: 'Uma casquinha de laranja na infusão deixa o chá ainda mais perfumado.',
  },
  hortela: {
    rende: '1 xícara (250 ml)',
    ing: ['8 a 10 folhas de hortelã fresca (ou 1 colher de chá da seca)', '250 ml de água', 'Gelo (opcional, para servir gelado)'],
    passos: ['Lave as folhas e amasse de leve com as mãos (libera o aroma).', 'Ferva a água e despeje sobre as folhas na xícara.', 'Abafe com um pratinho por 5 minutos.', 'Coe. Tome morno ou espere esfriar e sirva com gelo.'],
    dica: 'Para o gelado: faça em jarra, deixe esfriar e leve à geladeira com rodelas de limão.',
  },
  verde: {
    rende: '1 xícara (250 ml)',
    ing: ['1 colher de chá de folhas de chá verde', '250 ml de água a 80 °C'],
    passos: ['Ferva a água e espere 2 a 3 minutos (ela não pode estar fervendo, senão amarga).', 'Coloque as folhas na xícara e despeje a água.', 'Deixe 3 minutos, sem passar disso.', 'Coe e tome morno, de manhã ou depois do almoço.'],
    dica: 'Ficou amargo? A água estava quente demais ou passou do tempo. Na próxima, tire o chá 30 segundos antes.',
  },
  cidreira: {
    rende: '1 xícara (250 ml)',
    ing: ['1 colher de sopa de folhas de erva-cidreira (frescas ou secas)', '250 ml de água'],
    passos: ['Ferva a água.', 'Coloque as folhas na xícara e despeje a água fervente.', 'Abafe por 5 minutos.', 'Coe e tome morno, no fim da tarde ou à noite.'],
    dica: 'Uma rodela de limão na xícara combina com o cheirinho cítrico da erva.',
  },
  gengibre: {
    rende: '1 xícara (250 ml)',
    ing: ['3 rodelas finas de gengibre fresco', '250 ml de água', '½ limão'],
    passos: ['Coloque a água e o gengibre numa panelinha.', 'Quando ferver, conte 5 minutos em fogo baixo.', 'Desligue, espreme o meio limão e coe.', 'Tome morno, depois do almoço.'],
    dica: 'Esprema o limão só depois de desligar o fogo: o gosto fica mais fresco. Sobrou gengibre? Guarde fatiado no congelador.',
  },
  'erva-doce': {
    rende: '1 xícara (250 ml)',
    ing: ['1 colher de chá de sementes de erva-doce', '250 ml de água'],
    passos: ['Amasse de leve as sementes com as costas de uma colher (libera o aroma).', 'Ferva a água e despeje sobre as sementes.', 'Abafe por 8 minutos.', 'Coe e tome morno, depois do jantar.'],
    dica: 'Combina com uma casquinha de laranja. Bom para fechar o dia com calma, sem tela.',
  },
  'maca-canela': {
    rende: '1 xícara grande (300 ml)',
    ing: ['½ maçã com casca, em fatias finas', '1 pau de canela pequeno', '300 ml de água'],
    passos: ['Coloque a água, a maçã e a canela numa panelinha.', 'Quando ferver, abaixe o fogo e conte 10 minutos.', 'Desligue e deixe descansar 2 minutos.', 'Coe e tome morno. As fatias de maçã podem ser comidas.'],
    dica: 'A maçã já adoça. Se quiser gelado, deixe esfriar e leve à geladeira.',
  },
};

/* Agenda de 7 dias (repete nas 3 semanas dos 21 dias) */
export const AGENDA = [
  { dia: 'Segunda',  manha: 'Chá Verde (cedo)',   tarde: 'Hortelã gelado',     noite: 'Camomila' },
  { dia: 'Terça',    manha: 'Hortelã',            tarde: 'Maçã com Canela',    noite: 'Erva-Doce' },
  { dia: 'Quarta',   manha: 'Chá Verde (cedo)',   tarde: 'Gengibre com Limão', noite: 'Erva-Cidreira' },
  { dia: 'Quinta',   manha: 'Hortelã',            tarde: 'Maçã com Canela',    noite: 'Camomila' },
  { dia: 'Sexta',    manha: 'Chá Verde (cedo)',   tarde: 'Hortelã gelado',     noite: 'Erva-Doce' },
  { dia: 'Sábado',   manha: 'Gengibre com Limão', tarde: 'Maçã com Canela',    noite: 'Erva-Cidreira' },
  { dia: 'Domingo',  manha: 'Hortelã',            tarde: 'Maçã com Canela',    noite: 'Camomila' },
];
export const AGENDA_NOTA = 'Não precisa tomar os três horários. Escolha 1 ou 2 por dia e siga a ordem. Respeite o limite de 3 xícaras por dia.';

export const SEMANAS = [
  { n: 1, t: 'Semana 1 · Começar leve', d: 'Só 1 chá por dia (o da manhã). O corpo estranha menos e você cria o hábito.' },
  { n: 2, t: 'Semana 2 · Rotina', d: 'Manhã + noite. Marque no checklist e repare como você se sente ao longo dos dias.' },
  { n: 3, t: 'Semana 3 · Constância', d: 'Manhã, tarde ou noite, como o seu dia permitir. O que vale é fazer sem falhar.' },
];

/* 6 boosters: o "shot ativa bumbum" que acompanha o ritual */
export const BOOSTERS = [
  { t: 'Copo de água morna com limão ao acordar', d: 'Antes de levantar para o ritual, ou logo depois. Um jeito gostoso de começar o dia.' },
  { t: 'Shot de gengibre', d: 'Meio dedo de gengibre ralado em 1 copo pequeno de água morna, bebido em 3 goles antes do almoço.' },
  { t: 'Pitada de canela no chá', d: 'Dá sabor sem açúcar. Use só uma pitada.' },
  { t: 'Folhas de hortelã', d: 'Amassa 5 folhas na xícara antes de colocar a água. Refresca e perfuma.' },
  { t: 'Chá morno, nunca fervendo', d: 'Muito quente irrita a garganta e o estômago. Espere esfriar 2 minutos.' },
  { t: 'Garrafinha de água do lado da cama', d: 'O que está à vista, você bebe. Chá não substitui a água do dia.' },
];

export const FAQ = [
  ['Posso tomar tudo de uma vez para ir mais rápido?', 'Não. O limite é 3 xícaras por dia somando todos. Chá é para ser gostoso, não para tomar em quantidade.'],
  ['Preciso comprar chá importado?', 'Não. Todos os 7 são ervas comuns, vendidas em mercado, casa de produtos naturais ou loja de ervas.'],
  ['Pode usar sachê?', 'Pode, mas a erva solta costuma ter mais sabor e dosagem mais clara. Siga a instrução da embalagem quando for sachê.'],
  ['Substitui o ritual?', 'Não. O chá é um complemento de rotina. O ritual é o seu movimento do dia.'],
  ['Estou grávida, amamentando ou tomo remédio contínuo. Posso?', 'São chás leves de uso comum, mas nesses casos confirme com o seu médico antes de começar.'],
  ['Quanto tempo até notar diferença?', 'Varia de pessoa para pessoa e não prometemos prazo nem número. Cada corpo responde de um jeito. O app oferece a rotina; use o Termômetro do Inchaço (aba Barriga) para acompanhar como você se sente.'],
];
