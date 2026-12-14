/* SHOT ATIVA BUMBUM (7 chás asiáticos) — order bump (R$ 14,90) e item do catálogo do app.
   Copy própria do Efeito Biquíni. Foco: rotina de bebida morna que acompanha o ritual.
   SEM promessa de emagrecimento ou de resultado: é hábito de bebida morna sem açúcar + informação prática.
   REVISAR com profissional de saúde antes de escalar (PENDENCIAS #38). Todos os alertas abaixo são obrigatórios na tela. */

export const INTRO = {
  titulo: 'Shot Ativa Bumbum',
  gancho: 'O ritual acorda o bumbum. O shot é o hábito gostoso que acompanha a sua manhã.',
  texto: [
    'O shot é um chá morno, sem açúcar, de manhã: 7 chás de mercado, o jeito certo de fazer e a hora certa de tomar. Um ritual de cuidado que cabe no seu dia.',
    'Ele não substitui o ritual. Entra como o hábito gostoso que deixa a manhã mais agradável, e que você faz sem esforço.',
  ],
};

export const ALERTAS_GERAIS = [
  'Chá é bebida, não remédio. Não trata doença e não substitui acompanhamento médico.',
  'Grávidas, mulheres amamentando, crianças e pessoas com doença crônica (pressão, rim, fígado, coração, diabetes) ou que tomam remédio contínuo devem falar com o médico antes de usar qualquer um deles.',
  'Teve reação (coceira, enjoo, diarreia, palpitação)? Para na hora e procure atendimento se continuar.',
  'Sem açúcar. Adoçar derruba o motivo de tomar o chá.',
  'Não use mais de 3 xícaras por dia no total, somando todos os chás.',
];

/* nome, o que é, como fazer, quando tomar, cuidado */
export const CHAS = [
  {
    id: 'hibisco', min: 8, nome: 'Hibisco', ico: '🌺',
    resumo: 'Vermelho, azedinho e bom gelado. Um clássico de verão.',
    fazer: '1 colher de sopa de flores secas em 250 ml de água quase fervendo. Tampa e deixa 8 minutos. Coa.',
    quando: 'Entre as refeições, de manhã ou no meio da tarde. Pode tomar gelado.',
    alerta: 'Pode baixar a pressão. Quem tem pressão baixa, está grávida ou toma remédio para pressão deve evitar. Não tome à noite se ele te deixa com frio.',
  },
  {
    id: 'cavalinha', min: 5, nome: 'Cavalinha', ico: '🌿',
    resumo: 'Erva leve, de sabor suave, tradicional nas casas brasileiras.',
    fazer: '1 colher de chá da erva seca em 250 ml de água fervente. Abafa 5 minutos e coa.',
    quando: 'Pela manhã ou até o começo da tarde.',
    alerta: 'Não use por mais de 5 dias seguidos. Evitar em doença renal ou cardíaca, na gravidez e na amamentação.',
  },
  {
    id: 'verde', min: 3, nome: 'Chá Verde', ico: '🍵',
    resumo: 'O clássico: leve e com um pouco de cafeína para a manhã render.',
    fazer: 'Água a 80 °C, não fervendo (ferver amarga). 1 colher de chá de folhas em 250 ml por 3 minutos.',
    quando: 'Manhã ou depois do almoço. Nunca à noite: tem cafeína e atrapalha o sono.',
    alerta: 'Contém cafeína. Evitar na gravidez, com ansiedade, insônia, gastrite ou em uso de anticoagulante. Não tome de estômago vazio se enjoa.',
  },
  {
    id: 'dente', min: 10, nome: 'Dente-de-Leão', ico: '🌼',
    resumo: 'A folha de sabor amargo e marcante, boa para o meio da manhã.',
    fazer: '1 colher de sopa de folha seca em 250 ml de água fervente. Abafa 10 minutos e coa.',
    quando: 'Meio da manhã. Uma xícara basta.',
    alerta: 'Evitar com pedra na vesícula, problema nas vias biliares ou doença renal, na gravidez e se usa diurético. Pode dar azia em algumas pessoas.',
  },
  {
    id: 'gengibre', min: 5, nome: 'Gengibre com Limão', ico: '🍋',
    resumo: 'Quente, picante e cheiroso. Ótimo para o jantar leve e para o frio.',
    fazer: '3 rodelas finas de gengibre fresco em 250 ml de água. Ferve 5 minutos, desliga, espreme meio limão e coa.',
    quando: 'Depois do almoço ou do jantar, morno.',
    alerta: 'Evitar com gastrite ou refluxo ativos e em uso de anticoagulante. Na gravidez, só com liberação médica.',
  },
  {
    id: 'erva-doce', min: 8, nome: 'Erva-Doce', ico: '🌾',
    resumo: 'Suave e perfumada. Boa companheira do fim do dia.',
    fazer: '1 colher de chá de sementes em 250 ml de água fervente. Abafa 8 minutos e coa.',
    quando: 'Depois do jantar, morna. Ajuda a fechar o dia.',
    alerta: 'Evitar na gravidez e na amamentação e se tiver alergia a cenoura, aipo ou erva-doce. Não use em quantidade grande.',
  },
  {
    id: 'carqueja', min: 5, nome: 'Carqueja', ico: '🌱',
    resumo: 'Amarga e forte. Chá de uso curto e ocasional.',
    fazer: '1 colher de chá da erva seca em 250 ml de água fervente. Abafa 5 minutos. Coa. Amarga mesmo.',
    quando: 'No máximo 1 vez por dia e só 2 a 3 dias por semana. Meia hora antes do almoço.',
    alerta: 'Uso curto. Evitar com pressão baixa, problema no fígado, gravidez e amamentação. Pode interagir com remédio para diabetes.',
  },
];

/* Agenda de 7 dias (repete nas 3 semanas dos 21 dias) */
export const AGENDA = [
  { dia: 'Segunda',  manha: 'Chá Verde (cedo)',         tarde: 'Hibisco gelado',     noite: 'Erva-Doce' },
  { dia: 'Terça',    manha: 'Dente-de-Leão',            tarde: 'Hibisco',            noite: 'Gengibre com Limão' },
  { dia: 'Quarta',   manha: 'Cavalinha',                tarde: 'Chá Verde',          noite: 'Erva-Doce' },
  { dia: 'Quinta',   manha: 'Hibisco',                  tarde: 'Gengibre com Limão', noite: 'Erva-Doce' },
  { dia: 'Sexta',    manha: 'Chá Verde (cedo)',         tarde: 'Dente-de-Leão',      noite: 'Gengibre com Limão' },
  { dia: 'Sábado',   manha: 'Cavalinha',                tarde: 'Hibisco gelado',     noite: 'Erva-Doce' },
  { dia: 'Domingo',  manha: 'Carqueja (só hoje)',       tarde: 'Hibisco',            noite: 'Descanso: só água morna com limão' },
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
  ['Posso tomar tudo de uma vez para ir mais rápido?', 'Não. O limite é 3 xícaras por dia somando todos. Mais que isso só traz desconforto e nenhum benefício a mais.'],
  ['Preciso comprar chá importado?', 'Não. Todos os 7 são ervas comuns, vendidas em mercado, casa de produtos naturais ou loja de ervas.'],
  ['Pode usar sachê?', 'Pode, mas a erva solta costuma ter mais sabor e dosagem mais clara. Siga a instrução da embalagem quando for sachê.'],
  ['Substitui o ritual?', 'Não. O chá é um complemento de rotina. O ritual é o seu movimento do dia.'],
  ['Estou grávida ou amamentando. Posso?', 'Não use nenhum dos chás sem liberação do seu médico.'],
  ['Tomo remédio contínuo. Posso?', 'Fale com o seu médico antes. Vários chás interagem com remédio de pressão, diabetes e anticoagulante.'],
  ['Quanto tempo até notar diferença?', 'Varia de pessoa para pessoa e não prometemos prazo nem número. Cada corpo responde de um jeito. O app oferece a rotina; use o Termômetro do Inchaço (aba Barriga) para acompanhar como você se sente.'],
];
