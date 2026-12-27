/* LANCHE DA CAMA — item do Acelerador Bumbum Cheio (22/12). 21 lanches de 2 minutos para comer antes de dormir.
   Títulos podem falar do bumbum (aprovado 22/12); o aviso fica só no rodapé do produto no app (INTRO.aviso).
   São SÓ RECEITAS (ideias de lanchinho), nunca dieta, prescrição ou orientação nutricional (pedido do dono, 22/12: evitar risco legal).
   Nada de quantidade "recomendada", horário "obrigatório", nutriente "necessário" ou promessa de efeito do alimento no corpo.
   O Lanche do Dia 1 é PRESENTE para todas as compradoras do ritual (a VSL do upsell cita); os outros 20 abrem com o acompanhamento.
   Cada lanche: gancho (g, título apelativo, aprovado: "Mais apelativo" 22/12), nome do lanche (t), ingredientes (2–4, de mercado) e como montar (1–2 frases, sem fogão). Texto para aprovação do dono. */

export const INTRO = {
  titulo: 'Lanche da Cama',
  sub: '21 receitinhas de 2 minutos pra fechar a noite. Sem fogão, com coisa de mercado.',
  porque: 'O ritual acorda o bumbum de manhã. À noite, o que você come antes de deitar pode ajudar ou atrapalhar. Aqui estão 21 ideias de lanchinho gostoso, rápido e sem fogão pra fechar a noite do bumbum cheio, no lugar da bolacha do sofá.',
  aviso: 'São só receitas, não são dieta nem orientação nutricional. Se você tem alergia, restrição ou acompanhamento com nutricionista, siga o que ele te orientou.',
  regra: 'Dica: come devagar, sentada, longe do celular. Depois escova os dentes e vai deitar.',
};

export const LANCHES = [
  { g: 'O docinho que trabalha pelo seu bumbum enquanto você dorme', t: 'Iogurte com canela', ico: '🥣', ing: ['1 pote de iogurte natural', 'Canela a gosto', '1 colher de chá de mel (opcional)'], como: 'Mistura a canela no iogurte e come gelado.' },
  { g: 'O lanche que dá vontade de ir dormir', t: 'Queijo com uva', ico: '🧀', ing: ['2 fatias de queijo branco', '1 punhado de uvas'], como: 'Corta o queijo em cubos e come junto com as uvas.' },
  { g: '2 ovos e o seu bumbum agradece de manhã', t: 'Ovo cozido com sal e orégano', ico: '🥚', ing: ['2 ovos cozidos (deixa pronto de manhã)', 'Sal e orégano'], como: 'Corta ao meio, tempera e pronto.' },
  { g: 'O docinho proibido que é liberado', t: 'Banana com pasta de amendoim', ico: '🍌', ing: ['½ banana', '1 colher de sopa de pasta de amendoim'], como: 'Corta a banana em rodelas e passa a pasta por cima.' },
  { g: 'O chocolate quente do bumbum cheio', t: 'Leite morno com cacau', ico: '🥛', ing: ['1 copo de leite', '1 colher de chá de cacau 100%'], como: 'Esquenta 40 segundos no micro-ondas e mexe o cacau.' },
  { g: 'A sobremesa que o seu bumbum aprova', t: 'Ricota com mel', ico: '🍯', ing: ['3 colheres de sopa de ricota', '1 fio de mel'], como: 'Amassa a ricota com o garfo e põe o mel por cima.' },
  { g: 'O pote que segura a fome e ajuda o bumbum', t: 'Iogurte com aveia', ico: '🥣', ing: ['1 pote de iogurte natural', '2 colheres de sopa de aveia'], como: 'Mistura e espera 1 minuto pra aveia amolecer.' },
  { g: 'A torrada que não estraga o seu dia 21', t: 'Torrada com cottage', ico: '🍞', ing: ['1 torrada integral', '2 colheres de sopa de queijo cottage', 'Tomate e sal'], como: 'Espalha o cottage, põe o tomate em fatias e uma pitada de sal.' },
  { g: 'Pra noite que deu vontade de doce (e não estraga nada)', t: 'Castanhas e 1 quadradinho de chocolate', ico: '🌰', ing: ['1 punhado de castanhas', '1 quadradinho de chocolate 70%'], como: 'Come devagar. É o lanche do dia em que deu vontade de doce.' },
  { g: 'O charutinho das que chegam no dia 21', t: 'Wrap de peito de peru', ico: '🌯', ing: ['1 fatia de queijo', '2 fatias de peito de peru', 'Folha de alface'], como: 'Enrola tudo na folha de alface, como um charutinho.' },
  { g: 'O shake de 20 segundos do bumbum cheio', t: 'Vitamina de banana', ico: '🥤', ing: ['1 copo de leite', '½ banana', 'Canela'], como: 'Bate no liquidificador por 20 segundos.' },
  { g: 'O pote rosa que parece pecado', t: 'Iogurte grego com morango', ico: '🍓', ing: ['1 pote de iogurte grego natural', '4 morangos'], como: 'Corta os morangos por cima do iogurte.' },
  { g: 'A tapioca que dá saudade de ir pra cama', t: 'Tapioca de queijo pronta', ico: '🫓', ing: ['1 tapioca pronta de mercado', '1 fatia de queijo'], como: 'Esquenta 30 segundos no micro-ondas com o queijo dentro e dobra.' },
  { g: 'O crocante que ajuda o seu bumbum a noite inteira', t: 'Maçã com pasta de amendoim', ico: '🍎', ing: ['½ maçã', '1 colher de sopa de pasta de amendoim'], como: 'Fatia a maçã fininho e mergulha na pasta.' },
  { g: 'O mingau de 1 minuto que aquece e enche', t: 'Leite com aveia e canela', ico: '🥛', ing: ['1 copo de leite morno', '2 colheres de sopa de aveia', 'Canela'], como: 'Mistura e toma de colher, como um mingau rápido.' },
  { g: 'O Romeu e Julieta do bumbum cheio', t: 'Queijo minas com goiabada', ico: '🧀', ing: ['2 fatias de queijo minas', '1 fatia fina de goiabada'], como: 'O Romeu e Julieta da noite: pouca goiabada, mais queijo.' },
  { g: 'O pudim de 2 minutos que não vai pra barriga', t: 'Iogurte com chia', ico: '🥣', ing: ['1 pote de iogurte natural', '1 colher de sopa de chia'], como: 'Mistura e deixa 2 minutos pra chia inchar.' },
  { g: 'O salgado de quem quer o bumbum cheio rápido', t: 'Atum com torrada', ico: '🐟', ing: ['2 colheres de sopa de atum em água', '1 torrada', 'Limão'], como: 'Escorre o atum, espreme o limão e põe na torrada.' },
  { g: 'O gelado que o seu bumbum e a sua barriga agradecem', t: 'Kefir ou coalhada com fruta', ico: '🥛', ing: ['1 copo de kefir ou coalhada', '½ fruta picada'], como: 'Mistura a fruta e come gelado.' },
  { g: 'A omelete de caneca do bumbum cheio', t: 'Omelete de caneca', ico: '☕', ing: ['2 ovos', 'Sal', '1 fatia de queijo picada'], como: 'Bate tudo numa caneca e leva 1 minuto e meio ao micro-ondas.' },
  { g: 'O seu lanche, pra sempre', t: 'O lanche do dia 21', ico: '🏆', ing: ['O seu preferido dos últimos 20 dias'], como: 'Escolhe o que você mais gostou. A partir de hoje, ele é o seu lanche da cama.' },
];
