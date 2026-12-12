/* ACELERADOR BUMBUM CHEIO — "o ritual acorda, o prato enche".
   Regra do prato pela mão, 3 leis, cardápio de 21 dias, lista de compras por semana, trocas e 10 receitas.
   Comida de mercado comum, sem suplemento, sem caloria, sem número de resultado.
   REVISAR com nutricionista antes de escalar (PENDENCIAS #38). */

export const PRATO = [
  { ico: '✋', t: 'Uma PALMA de proteína', d: 'Frango, carne, peixe, ovo, iogurte, queijo branco. Em TODA refeição. É a proteína que vira bumbum.' },
  { ico: '✊', t: 'Um PUNHO de carboidrato bom', d: 'Arroz, feijão, batata-doce, mandioca, aveia, pão, fruta. É a energia pra o bumbum trabalhar no ritual.' },
  { ico: '👍', t: 'Um POLEGAR de gordura boa', d: 'Azeite, castanha, amendoim, abacate, gema. Pouco, mas todo dia.' },
  { ico: '🥬', t: 'DOIS punhos de verdura e legume', d: 'Metade do prato. Enche o estômago sem encher a barriga.' },
];

export const LEIS = [
  { t: 'Lei 1 · Proteína em TODA refeição', d: 'Café sem proteína é café que vai pra barriga. Ovo, iogurte, queijo, frango: escolhe um, sempre. O bumbum acordado pede material pra encher.' },
  { t: 'Lei 2 · Carboidrato de dia, não de noite', d: 'O punho de carbo vai no café, no almoço e no lanche. No jantar, troca por mais verdura. O bumbum usa de dia, a barriga guarda de noite.' },
  { t: 'Lei 3 · Corta o que vai direto pra barriga', d: 'Refrigerante, suco de caixinha, biscoito recheado, salgadinho, comida de pacote. Não enchem o bumbum: enchem a barriga e incham.' },
];

const R = (cafe, almoco, lanche, jantar) => ({ cafe, almoco, lanche, jantar });

/* 21 dias = 3 semanas diferentes. Dia 7, 14 e 21: uma refeição livre (com a palma de proteína). */
export const CARDAPIO = [
  null,
  R('2 ovos mexidos + 1 pão francês + café com leite', 'Arroz + feijão + frango grelhado + salada de alface e tomate com azeite', 'Iogurte natural + banana + 1 colher de aveia', 'Omelete de 2 ovos com queijo branco + salada de pepino'),
  R('Tapioca com ovo e queijo branco + café', 'Arroz + feijão + carne moída com abobrinha + cenoura ralada', 'Pão integral com pasta de amendoim + café com leite', 'Filé de tilápia + batata-doce + brócolis'),
  R('Crepioca com requeijão + 1 fruta', 'Arroz + lentilha + frango desfiado + couve refogada', 'Iogurte natural com granola sem açúcar', 'Sopa de legumes com frango desfiado'),
  R('2 ovos cozidos + 1 banana + café com leite', 'Macarrão com carne moída ao sugo + salada verde', 'Sanduíche de atum no pão integral', 'Frango grelhado + purê de abóbora + salada'),
  R('Mingau de aveia com leite e banana', 'Arroz + feijão + bife de patinho + beterraba e alface', 'Queijo branco + 1 fruta + um punhado de castanhas', 'Omelete de forno com legumes'),
  R('Pão francês com ovo e queijo + café', 'Arroz + feijão + peixe assado + vinagrete', 'Vitamina de banana com leite e aveia', 'Wrap de frango com folhas (tortilha ou pão sírio)'),
  R('Tapioca com frango desfiado', '🎉 LIVRE: come o que quiser, mas com a palma de proteína no prato', 'Iogurte + 1 fruta', 'Ovos mexidos com tomate + pão integral'),
  R('Omelete de 2 ovos com espinafre + pão integral', 'Arroz + feijão + sobrecoxa assada sem pele + salada de repolho', 'Iogurte natural + mamão', 'Carne moída com purê de batata + salada'),
  R('Cuscuz com ovo + café com leite', 'Arroz + grão-de-bico + frango com açafrão + cenoura', 'Panqueca de banana', 'Sardinha com salada de tomate, cebola e batata cozida'),
  R('Pão francês + queijo minas + 1 ovo + café', 'Arroz + feijão + omelete recheada + salada', 'Maçã + 1 colher de pasta de amendoim', 'Tilápia + arroz + abobrinha refogada'),
  R('Overnight oats (aveia + iogurte + fruta)', 'Escondidinho de mandioca com carne moída + salada', '1 ovo cozido + 1 fruta', 'Caldo de feijão com carne desfiada'),
  R('Crepioca com frango + café', 'Arroz + feijão + bife acebolado + couve', 'Iogurte com aveia e 1 colher de chá de mel', 'Salada completa: folhas, frango, ovo, grão-de-bico e azeite'),
  R('Vitamina de mamão com leite e aveia + 1 ovo', 'Macarrão com atum, tomate e azeite', 'Sanduíche de queijo branco e frango desfiado', 'Frango xadrez caseiro com pouco arroz'),
  R('Tapioca com ovo', '🎉 LIVRE: come o que quiser, mas com a palma de proteína no prato', '1 fruta + um punhado de castanhas', 'Omelete com queijo + salada'),
  R('1 ovo + 3 claras mexidos + pão + 1 fruta', 'Arroz + feijão + peito de frango ao forno + legumes assados', 'Iogurte natural + banana + canela', 'Hambúrguer caseiro de patinho no prato + salada + batata-doce'),
  R('Cuscuz com queijo e ovo', 'Arroz + lentilha + carne de panela + chuchu', 'Panqueca de banana', 'Moqueca simples de peixe + pouco arroz'),
  R('Mingau de aveia com pasta de amendoim', 'Arroz + feijão + estrogonofe de frango com iogurte + salada', '1 ovo cozido + tomate-cereja', 'Omelete de forno com frango e legumes'),
  R('Pão integral com ovo e abacate', 'Arroz + feijão + bife acebolado + salada de beterraba', 'Iogurte + granola sem açúcar', 'Sopa de legumes com carne moída'),
  R('Tapioca com queijo branco e tomate', 'Arroz + feijão-preto + linguiça de frango assada + couve', 'Vitamina de banana com aveia', 'Salada de atum com ovo e batata'),
  R('Ovos mexidos + mandioca cozida + café', 'Macarrão com frango desfiado ao sugo + salada', 'Queijo minas + 1 fruta', 'Tilápia + purê de mandioquinha + brócolis'),
  R('Panqueca de aveia com iogurte e fruta', '🎉 LIVRE (dia 21!): comemora, com a palma de proteína no prato', 'Iogurte + castanhas', 'Frango grelhado + legumes + pouco arroz'),
];
export const REFEICOES = [['cafe', '☕ Café'], ['almoco', '🍽️ Almoço'], ['lanche', '🍌 Lanche'], ['jantar', '🌙 Jantar']];

/* Lista de compras por semana (pessoa sozinha; dobra se cozinhar pra família) */
export const COMPRAS = {
  1: {
    'Proteínas': ['Ovos · 2 dúzias', 'Peito de frango · 1 kg', 'Carne moída de patinho · 500 g', 'Bife de patinho · 300 g', 'Filé de tilápia · 500 g', 'Peixe para assar · 400 g', 'Atum em lata · 1', 'Iogurte natural · 6 potes', 'Queijo branco/minas · 1 peça', 'Requeijão · 1', 'Leite · 2 L'],
    'Carboidratos': ['Arroz', 'Feijão', 'Lentilha · 500 g', 'Batata-doce · 1 kg', 'Macarrão · 500 g', 'Pão francês', 'Pão integral · 1', 'Goma de tapioca · 500 g', 'Aveia · 1', 'Granola sem açúcar · 1', 'Tortilha ou pão sírio · 1'],
    'Hortifruti': ['Banana · 1 penca', 'Frutas da estação · 4', 'Alface', 'Tomate · 6', 'Pepino · 2', 'Cenoura · 4', 'Abobrinha · 2', 'Couve · 1 maço', 'Brócolis · 1', 'Beterraba · 2', 'Abóbora · 1 pedaço', 'Cebola e alho'],
    'Outros': ['Azeite', 'Pasta de amendoim (só amendoim)', 'Castanhas · 1 pacote', 'Café'],
  },
  2: {
    'Proteínas': ['Ovos · 2 dúzias', 'Sobrecoxa · 600 g', 'Peito de frango · 800 g', 'Carne moída de patinho · 800 g', 'Bife de patinho · 300 g', 'Filé de tilápia · 300 g', 'Sardinha em lata · 1', 'Atum em lata · 1', 'Iogurte natural · 6 potes', 'Queijo branco/minas · 1 peça', 'Leite · 2 L'],
    'Carboidratos': ['Arroz', 'Feijão', 'Grão-de-bico · 500 g', 'Batata · 1 kg', 'Mandioca · 1 kg', 'Flocão de milho (cuscuz) · 1', 'Macarrão · 500 g', 'Pão francês', 'Pão integral · 1', 'Goma de tapioca', 'Aveia'],
    'Hortifruti': ['Banana · 1 penca', 'Mamão · 1', 'Maçã · 3', 'Espinafre · 1 maço', 'Repolho · ½', 'Alface', 'Tomate · 6', 'Cenoura · 3', 'Abobrinha · 2', 'Couve · 1 maço', 'Pimentão · 1', 'Cebola e alho'],
    'Outros': ['Azeite', 'Açafrão (cúrcuma)', 'Mel', 'Castanhas', 'Café'],
  },
  3: {
    'Proteínas': ['Ovos · 2 dúzias', 'Peito de frango · 1 kg', 'Patinho moído · 500 g', 'Carne de panela (acém/músculo) · 500 g', 'Bife de patinho · 300 g', 'Linguiça de frango · 400 g', 'Peixe para moqueca · 400 g', 'Filé de tilápia · 300 g', 'Atum em lata · 1', 'Iogurte natural · 8 potes', 'Queijo branco/minas · 1 peça', 'Leite · 2 L'],
    'Carboidratos': ['Arroz', 'Feijão-preto e carioca', 'Lentilha', 'Batata-doce · 500 g', 'Batata · 500 g', 'Mandioca · 500 g', 'Mandioquinha · 500 g', 'Flocão de milho (cuscuz)', 'Macarrão · 500 g', 'Pão integral · 1', 'Goma de tapioca', 'Aveia', 'Granola sem açúcar'],
    'Hortifruti': ['Banana · 1 penca', 'Frutas da estação · 4', 'Abacate · 1', 'Tomate-cereja · 1 bandeja', 'Tomate · 4', 'Chuchu · 2', 'Couve · 1 maço', 'Brócolis · 1', 'Beterraba · 2', 'Legumes para assar e sopa', 'Pimentão e coentro', 'Cebola e alho'],
    'Outros': ['Azeite', 'Leite de coco (moqueca) · 1 pequeno', 'Pasta de amendoim', 'Castanhas', 'Canela', 'Café'],
  },
};

export const TROCAS = [
  ['Frango', 'Peixe, ovos, carne magra (patinho, músculo), atum, sardinha'],
  ['Arroz', 'Batata, batata-doce, mandioca, macarrão, cuscuz'],
  ['Feijão', 'Lentilha, grão-de-bico, ervilha'],
  ['Pão', 'Tapioca, cuscuz, crepioca, 2 colheres de aveia'],
  ['Iogurte', 'Leite, queijo branco, coalhada, requeijão'],
  ['Castanha', 'Amendoim, pasta de amendoim, abacate, azeite'],
  ['🌱 Vegetariana', 'Troca a carne por 2 ovos, ou por feijão + lentilha/grão-de-bico juntos, ou tofu, ou queijo branco. Proteína em toda refeição continua valendo.'],
];

/* 🎁 Presente do Acelerador: 10 receitas que enchem o bumbum (a Lista não leva). */
export const RECEITAS = [
  { t: 'Crepioca em 3 minutos', i: '1 ovo · 2 colheres de goma de tapioca · sal', m: 'Bate tudo com um garfo, joga na frigideira antiaderente quente, 1 minuto de cada lado. Recheia com queijo branco, frango ou requeijão.' },
  { t: 'Panqueca de banana', i: '1 banana madura · 1 ovo · 2 colheres de aveia · canela', m: 'Amassa a banana, mistura o ovo e a aveia. Frigideira baixa, 2 minutos de cada lado. Doce sem açúcar.' },
  { t: 'Omelete de forno (rende 3 dias)', i: '6 ovos · legumes picados (tomate, abobrinha, cenoura) · queijo branco · sal', m: 'Bate os ovos, mistura o resto, forma untada, 25 min a 200 °C. Corta em quadrados e guarda na geladeira.' },
  { t: 'Frango desfiado da semana', i: '1 kg de peito de frango · cebola · alho · tomate · sal', m: 'Panela de pressão com água, 20 min. Desfia, refoga com cebola, alho e tomate. Usa em tapioca, sanduíche, sopa e salada a semana inteira.' },
  { t: 'Overnight oats', i: '1 pote de iogurte natural · 3 colheres de aveia · ½ banana ou fruta · canela', m: 'Mistura tudo num pote à noite. De manhã está pronto, gelado, cremoso. Café da manhã que se faz sozinho.' },
  { t: 'Escondidinho de mandioca', i: '500 g de mandioca cozida · 300 g de carne moída refogada · 1 colher de requeijão', m: 'Amassa a mandioca com o requeijão. Carne embaixo, purê em cima, 15 min no forno. Rende 3 almoços.' },
  { t: 'Hambúrguer caseiro de patinho', i: '500 g de patinho moído · cebola ralada · sal e pimenta', m: 'Mistura, faz 5 bolinhas achatadas, congela separadas com plástico. Na hora, 4 min de cada lado na frigideira.' },
  { t: 'Estrogonofe de frango com iogurte', i: 'Frango em cubos · cebola · tomate · 1 pote de iogurte natural · mostarda', m: 'Refoga o frango com cebola e tomate. Desliga o fogo e mistura o iogurte e 1 colher de mostarda. Cremoso, sem creme de leite.' },
  { t: 'Vitamina que enche', i: '1 copo de leite · 1 banana · 2 colheres de aveia · 1 colher de pasta de amendoim', m: 'Bate tudo. Lanche de 1 minuto com proteína, carbo e gordura boa no mesmo copo.' },
  { t: 'Sopa de legumes com frango', i: 'Frango desfiado · abóbora · cenoura · chuchu · abobrinha · cebola e alho', m: 'Refoga cebola e alho, joga os legumes em cubos e água, 20 min. Põe o frango no fim. Jantar leve que não estufa.' },
];
