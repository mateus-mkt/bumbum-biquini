/* BARRIGA DE BIQUÍNI — oferta do dia 21: desinchar a barriga em 14 dias.
   Checklist diário (8 hábitos), foco do dia, estufa × desincha, cardápio desinchar de 3 dias rotativo.
   Sem número de resultado. REVISAR com profissional (PENDENCIAS #38). */

export const CAUSA = {
  h: 'Sua barriga não é toda gordura. Boa parte é INCHAÇO.',
  p: [
    'Sabe quando você acorda com a barriga lisa e à noite ela está estufada? Gordura não aparece e some no mesmo dia. Inchaço sim.',
    'Água presa, gás, intestino parado e sal escondido. É isso que empurra a barriga pra frente e faz o biquíni marcar.',
    'A boa notícia: inchaço responde rápido. Em poucos dias de hábito certo, a calça fecha mais fácil e a barriga para de roubar a atenção do bumbum que você acabou de acordar.',
  ],
};

export const REGRAS = [
  { t: '1. Água PRENDE quando falta', d: 'Pouca água = corpo segurando líquido. Bebe mais e a barriga solta.' },
  { t: '2. Sal é inchaço com outro nome', d: 'Não é o sal do arroz: é o sal escondido em pacote, embutido, tempero pronto e salgadinho.' },
  { t: '3. Gás estufa em minutos', d: 'Refrigerante, água com gás, chiclete, canudo e comer rápido enchem a barriga de ar.' },
  { t: '4. Intestino parado é barriga pra frente', d: 'Fibra + água + movimento. Os três juntos. Um sem os outros não funciona.' },
  { t: '5. Barriga se desincha deitada também', d: 'A respiração que murcha a barriga ativa o músculo que segura a barriga pra dentro, como uma cinta natural. E é na cama, depois do ritual.' },
];

export const HABITOS = [
  { id: 'agua1', t: 'Copo de água ao acordar', d: 'Antes do café. Ainda na beira da cama.' },
  { id: 'agua', t: 'Garrafa cheia de manhã e outra à tarde', d: 'Deixa a garrafa na sua frente. O que está à vista você bebe.' },
  { id: 'respira', t: 'Respiração que murcha a barriga (2 min)', d: 'Na cama, logo depois do ritual. Veja como fazer abaixo.' },
  { id: 'fibra', t: 'Metade do prato de verdura no almoço', d: 'Folha, legume, salada. Antes do resto.' },
  { id: 'sal', t: 'Zero pacote hoje', d: 'Sem salgadinho, embutido, tempero em cubo e comida pronta.' },
  { id: 'mastiga', t: 'Garfo no prato entre as garfadas', d: 'Comer devagar = menos ar engolido = menos barriga estufada.' },
  { id: 'anda', t: '10 minutos andando depois do almoço ou jantar', d: 'Pode ser dentro de casa. Destrava o intestino e solta o gás.' },
  { id: 'cha', t: 'Chá depois do jantar', d: 'Hortelã, gengibre, camomila ou erva-doce. Morno, sem açúcar.' },
];

export const RESPIRACAO = {
  t: 'Respiração que murcha a barriga',
  passos: [
    'Deitada de barriga pra cima, joelhos dobrados (a mesma posição do ritual).',
    'Puxa o ar pelo nariz enchendo a barriga.',
    'Solta TODO o ar pela boca, devagar, até não ter mais nada.',
    'Sem ar, puxa o umbigo pra dentro e pra cima, como se fosse fechar uma calça apertada. Segura 10 segundos.',
    'Solta, respira normal 2 vezes e repete. 6 vezes.',
  ],
};

export const FOCO = [
  null,
  'Dia 1: a primeira garrafa de água é a mais difícil. Enche e deixa na sua frente.',
  'Dia 2: lê o rótulo de 1 coisa da sua despensa. Se o sódio é alto, sai do carrinho.',
  'Dia 3: o dia que a barriga costuma acordar mais lisa. Repara de manhã.',
  'Dia 4: troca o refrigerante por água com limão e hortelã. Gelada.',
  'Dia 5: caminhada de 10 minutos depois do almoço. Mesmo que seja no corredor.',
  'Dia 6: a calça que apertava na cintura. Veste e repara.',
  'Dia 7: semana 1. A barriga já não estufa como estufava à noite.',
  'Dia 8: feijão? Deixa de molho de véspera e troca a água. Estufa muito menos.',
  'Dia 9: come devagar hoje em TODAS as refeições. Garfo no prato.',
  'Dia 10: sem chiclete e sem canudo. Ar engolido também é barriga.',
  'Dia 11: dobra a respiração que murcha: 6 de manhã e 6 à noite.',
  'Dia 12: veste o biquíni em casa e olha de lado. Bumbum acordado, barriga mais lisa.',
  'Dia 13: amanhã é o dia 14. Separa a roupa que você quer usar.',
  'Dia 14: barriga de biquíni. Agora é manter os hábitos que você já tem.',
];

export const ESTUFA = ['Refrigerante (inclusive zero) e água com gás', 'Chiclete e bala', 'Salgadinho, biscoito, comida de pacote', 'Embutidos (presunto, salsicha, mortadela)', 'Tempero em cubo e molho pronto', 'Feijão sem deixar de molho', 'Excesso de adoçante e produto "diet"', 'Comer rápido, falando ou de pé', 'Álcool, principalmente cerveja'];
export const DESINCHA = ['Água o dia inteiro', 'Pepino, melancia, abacaxi, mamão', 'Hortelã, gengibre, camomila, erva-doce', 'Abobrinha, chuchu, abóbora, folhas', 'Iogurte natural', 'Aveia', 'Ovo, frango e peixe grelhados', 'Limão na água e na salada', 'Ervas no lugar do sal: salsinha, orégano, alho'];

export const CARDAPIO_DESINCHA = [
  { cafe: 'Copo de água + iogurte natural com mamão e aveia', almoco: 'Salada grande primeiro + frango grelhado + arroz + abobrinha', lanche: 'Melancia ou abacaxi + castanhas', jantar: 'Omelete de 2 ovos com espinafre + salada de pepino + chá de hortelã' },
  { cafe: 'Copo de água + crepioca com queijo branco + 1 fruta', almoco: 'Salada grande primeiro + peixe assado + batata-doce + chuchu', lanche: 'Iogurte natural + canela', jantar: 'Sopa de legumes com frango desfiado + chá de gengibre' },
  { cafe: 'Copo de água + 2 ovos mexidos + mamão', almoco: 'Salada grande primeiro + carne magra + arroz + feijão (de molho) + legumes', lanche: 'Água de coco ou fruta + 1 ovo cozido', jantar: 'Frango grelhado + abóbora assada + folhas + chá de camomila' },
];
