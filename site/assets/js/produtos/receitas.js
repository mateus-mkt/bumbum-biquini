/* RECEITAS — presente do Bumbum Sob Medida (e item do Kit).
   Receita é publicação de culinária: ingredientes e modo de preparo, sem porção por pessoa, sem cardápio, sem "dia X",
   sem alegação de resultado. Informativo; não substitui orientação de nutricionista (revisão profissional: PENDENCIAS #38).
   Cada receita: tempo (min), rende, momento do dia sugerido, ingredientes (marcáveis; vão pra lista de mercado) e passos (modo cozinha).
   Foto: /assets/img/receitas/<id>.webp (sem a foto, o card mostra o ícone). */

export const MOMENTOS = { cafe: '☕ Café', almoco: '🍽️ Almoço', lanche: '🍌 Lanche', jantar: '🌙 Jantar' };

export const RECEITAS = [
  { id: 'crepioca', ico: '🥞', t: 'Crepioca em 3 minutos', tempo: 3, rende: '1 porção', momento: ['cafe', 'lanche'],
    ing: ['1 ovo', '2 colheres de sopa de goma de tapioca', 'Uma pitada de sal', 'Recheio a gosto (queijo branco, frango desfiado ou requeijão)'],
    passos: ['Bate o ovo, a goma e o sal com um garfo até ficar liso.', 'Esquenta uma frigideira antiaderente e espalha a massa.', 'Deixa 1 minuto de cada lado, até firmar.', 'Põe o recheio, dobra e serve quente.'],
    dica: 'Sem frigideira antiaderente, passa um fio de azeite no papel toalha.' },
  { id: 'panqueca-banana', ico: '🍌', t: 'Panqueca de banana', tempo: 8, rende: '1 porção', momento: ['cafe', 'lanche'],
    ing: ['1 banana madura', '1 ovo', '2 colheres de sopa de aveia', 'Canela a gosto'],
    passos: ['Amassa a banana com um garfo.', 'Mistura o ovo e a aveia até formar uma massa grossa.', 'Põe colheradas numa frigideira baixa, em fogo baixo.', 'Vira quando soltar do fundo, uns 2 minutos de cada lado. Polvilha canela.'],
    dica: 'Quanto mais madura a banana, mais doce, sem precisar de açúcar.' },
  { id: 'omelete-forno', ico: '🍳', t: 'Omelete de forno', tempo: 35, rende: '3 porções', momento: ['cafe', 'almoco', 'jantar'],
    ing: ['6 ovos', 'Legumes picados (tomate, abobrinha, cenoura)', '100 g de queijo branco', 'Sal a gosto', 'Azeite para untar'],
    passos: ['Liga o forno a 200 °C e unta uma forma com azeite.', 'Bate os ovos com o sal e mistura os legumes e o queijo em cubos.', 'Despeja na forma e leva ao forno por 25 minutos, até dourar.', 'Corta em quadrados e guarda o que sobrar na geladeira.'],
    dica: 'Guarda bem por até 3 dias na geladeira, em pote fechado.' },
  { id: 'frango-desfiado', ico: '🍗', t: 'Frango desfiado da semana', tempo: 30, rende: 'rende vários usos', momento: ['almoco', 'jantar'],
    ing: ['1 kg de peito de frango', '1 cebola', '2 dentes de alho', '2 tomates', 'Sal a gosto'],
    passos: ['Cozinha o frango na panela de pressão com água e sal por 20 minutos.', 'Desfia com dois garfos.', 'Refoga a cebola, o alho e o tomate picados e junta o frango.', 'Usa em tapioca, sanduíche, sopa ou salada.'],
    dica: 'Congela em porções pequenas: descongela rápido.' },
  { id: 'overnight', ico: '🥣', t: 'Overnight oats', tempo: 5, rende: '1 porção', momento: ['cafe'],
    ing: ['1 pote de iogurte natural', '3 colheres de sopa de aveia', '½ banana ou outra fruta', 'Canela a gosto'],
    passos: ['Mistura o iogurte e a aveia num pote com tampa.', 'Corta a fruta por cima e polvilha canela.', 'Fecha e deixa na geladeira de um dia pro outro.', 'De manhã, é só abrir e comer gelado.'],
    dica: 'Prepara 3 potes de uma vez e a semana começa resolvida.' },
  { id: 'escondidinho', ico: '🥔', t: 'Escondidinho de mandioca', tempo: 40, rende: '3 porções', momento: ['almoco', 'jantar'],
    ing: ['500 g de mandioca cozida', '300 g de carne moída refogada', '1 colher de sopa de requeijão', 'Sal e temperos a gosto'],
    passos: ['Amassa a mandioca quente com o requeijão e o sal até virar um purê.', 'Põe a carne moída refogada no fundo de um refratário.', 'Cobre com o purê.', 'Leva ao forno por 15 minutos para gratinar.'],
    dica: 'Dá pra congelar já montado, antes de ir ao forno.' },
  { id: 'hamburguer', ico: '🍔', t: 'Hambúrguer caseiro de patinho', tempo: 20, rende: '5 hambúrgueres', momento: ['almoco', 'jantar'],
    ing: ['500 g de patinho moído', '1 cebola ralada', 'Sal e pimenta a gosto'],
    passos: ['Mistura a carne com a cebola, o sal e a pimenta.', 'Faz 5 bolinhas e achata cada uma.', 'Separa com plástico e congela o que não for usar.', 'Na hora, grelha 4 minutos de cada lado na frigideira.'],
    dica: 'Fica ótimo com salada e batata-doce assada.' },
  { id: 'estrogonofe', ico: '🥘', t: 'Estrogonofe de frango com iogurte', tempo: 25, rende: '3 porções', momento: ['almoco', 'jantar'],
    ing: ['400 g de frango em cubos', '1 cebola', '2 tomates', '1 pote de iogurte natural', '1 colher de sopa de mostarda'],
    passos: ['Refoga a cebola e o frango até dourar.', 'Junta o tomate picado e cozinha até desmanchar.', 'Desliga o fogo e mistura o iogurte e a mostarda.', 'Serve na hora, com arroz.'],
    dica: 'Só junta o iogurte com o fogo desligado para não talhar.' },
  { id: 'vitamina', ico: '🥤', t: 'Vitamina cremosa de banana', tempo: 2, rende: '1 copo', momento: ['cafe', 'lanche'],
    ing: ['1 copo de leite', '1 banana', '2 colheres de sopa de aveia', '1 colher de sopa de pasta de amendoim'],
    passos: ['Coloca tudo no liquidificador.', 'Bate por 1 minuto.', 'Serve gelada.'],
    dica: 'Congela a banana em rodelas para ficar bem cremosa.' },
  { id: 'sopa', ico: '🍲', t: 'Sopa de legumes com frango', tempo: 30, rende: '3 porções', momento: ['jantar'],
    ing: ['Frango desfiado (sobra da receita da semana)', '200 g de abóbora', '1 cenoura', '1 chuchu', '1 abobrinha', 'Cebola e alho'],
    passos: ['Refoga a cebola e o alho.', 'Junta os legumes em cubos e cobre com água.', 'Cozinha por 20 minutos, até ficar macio.', 'Põe o frango por cima no fim e serve quente.'],
    dica: 'Bate uma parte no liquidificador se quiser a sopa mais cremosa.' },
];

export const receitaDe = id => RECEITAS.find(r => r.id === id);

/* ingredientes dos receitas escolhidas → lista agrupada (sem repetir) */
export function listaDe(ids) {
  const seen = new Set(), out = [];
  ids.forEach(id => (receitaDe(id)?.ing || []).forEach(i => { const k = i.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push({ item: i, de: receitaDe(id).t }); } }));
  return out;
}
