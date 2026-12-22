/* LANCHE DA CAMA — item do Acelerador Bumbum Cheio (22/12). 21 lanches de 2 minutos para comer antes de dormir.
   A ideia vendida na oferta: "enche o bumbum enquanto você dorme" (proteína à noite, sem cozinhar, com coisa de mercado).
   O Lanche do Dia 1 é PRESENTE para todas as compradoras do ritual (devolutiva da ficha); os outros 20 abrem com o acompanhamento.
   Cada lanche: ingredientes (2–4, de mercado) e como montar (1–2 frases, sem fogão). Texto para aprovação do dono. */

export const INTRO = {
  titulo: 'Lanche da Cama',
  sub: '2 minutos antes de dormir. Sem fogão, com coisa de mercado.',
  porque: 'O músculo do bumbum se refaz enquanto você dorme, e pra isso ele precisa de proteína. Um lanche pequeno, com proteína, 30 minutos antes de deitar, é o “material de obra” da noite. Não precisa ser muito: precisa ser todo dia.',
  regra: 'Coma devagar, sentada, longe do celular. Escove os dentes depois e vá deitar.',
};

export const LANCHES = [
  { t: 'Iogurte com canela', ico: '🥣', ing: ['1 pote de iogurte natural', 'Canela a gosto', '1 colher de chá de mel (opcional)'], como: 'Mistura a canela no iogurte e come gelado.' },
  { t: 'Queijo com uva', ico: '🧀', ing: ['2 fatias de queijo branco', '1 punhado de uvas'], como: 'Corta o queijo em cubos e come junto com as uvas.' },
  { t: 'Ovo cozido com sal e orégano', ico: '🥚', ing: ['2 ovos cozidos (deixa pronto de manhã)', 'Sal e orégano'], como: 'Corta ao meio, tempera e pronto.' },
  { t: 'Banana com pasta de amendoim', ico: '🍌', ing: ['½ banana', '1 colher de sopa de pasta de amendoim'], como: 'Corta a banana em rodelas e passa a pasta por cima.' },
  { t: 'Leite morno com cacau', ico: '🥛', ing: ['1 copo de leite', '1 colher de chá de cacau 100%'], como: 'Esquenta 40 segundos no micro-ondas e mexe o cacau.' },
  { t: 'Ricota com mel', ico: '🍯', ing: ['3 colheres de sopa de ricota', '1 fio de mel'], como: 'Amassa a ricota com o garfo e põe o mel por cima.' },
  { t: 'Iogurte com aveia', ico: '🥣', ing: ['1 pote de iogurte natural', '2 colheres de sopa de aveia'], como: 'Mistura e espera 1 minuto pra aveia amolecer.' },
  { t: 'Torrada com cottage', ico: '🍞', ing: ['1 torrada integral', '2 colheres de sopa de queijo cottage', 'Tomate e sal'], como: 'Espalha o cottage, põe o tomate em fatias e uma pitada de sal.' },
  { t: 'Castanhas e 1 quadradinho de chocolate', ico: '🌰', ing: ['1 punhado de castanhas', '1 quadradinho de chocolate 70%'], como: 'Come devagar. É o lanche do dia em que deu vontade de doce.' },
  { t: 'Wrap de peito de peru', ico: '🌯', ing: ['1 fatia de queijo', '2 fatias de peito de peru', 'Folha de alface'], como: 'Enrola tudo na folha de alface, como um charutinho.' },
  { t: 'Vitamina de banana', ico: '🥤', ing: ['1 copo de leite', '½ banana', 'Canela'], como: 'Bate no liquidificador por 20 segundos.' },
  { t: 'Iogurte grego com morango', ico: '🍓', ing: ['1 pote de iogurte grego natural', '4 morangos'], como: 'Corta os morangos por cima do iogurte.' },
  { t: 'Tapioca de queijo pronta', ico: '🫓', ing: ['1 tapioca pronta de mercado', '1 fatia de queijo'], como: 'Esquenta 30 segundos no micro-ondas com o queijo dentro e dobra.' },
  { t: 'Maçã com pasta de amendoim', ico: '🍎', ing: ['½ maçã', '1 colher de sopa de pasta de amendoim'], como: 'Fatia a maçã fininho e mergulha na pasta.' },
  { t: 'Leite com aveia e canela', ico: '🥛', ing: ['1 copo de leite morno', '2 colheres de sopa de aveia', 'Canela'], como: 'Mistura e toma de colher, como um mingau rápido.' },
  { t: 'Queijo minas com goiabada', ico: '🧀', ing: ['2 fatias de queijo minas', '1 fatia fina de goiabada'], como: 'O Romeu e Julieta da noite: pouca goiabada, mais queijo.' },
  { t: 'Iogurte com chia', ico: '🥣', ing: ['1 pote de iogurte natural', '1 colher de sopa de chia'], como: 'Mistura e deixa 2 minutos pra chia inchar.' },
  { t: 'Atum com torrada', ico: '🐟', ing: ['2 colheres de sopa de atum em água', '1 torrada', 'Limão'], como: 'Escorre o atum, espreme o limão e põe na torrada.' },
  { t: 'Kefir ou coalhada com fruta', ico: '🥛', ing: ['1 copo de kefir ou coalhada', '½ fruta picada'], como: 'Mistura a fruta e come gelado.' },
  { t: 'Omelete de caneca', ico: '☕', ing: ['2 ovos', 'Sal', '1 fatia de queijo picada'], como: 'Bate tudo numa caneca e leva 1 minuto e meio ao micro-ondas.' },
  { t: 'O lanche do dia 21', ico: '🏆', ing: ['O seu preferido dos últimos 20 dias'], como: 'Escolhe o que você mais gostou. A partir de hoje, ele é o seu lanche da cama.' },
];
