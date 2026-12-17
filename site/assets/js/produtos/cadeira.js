/* BUMBUM NA CADEIRA — order bump do checkout (R$ 19,90), avulso no app (R$ 37) e item do Kit.
   Copy própria do Efeito Biquíni (17/12). 5 pausas de 1 minuto pra quem passa o dia sentada.
   SEM promessa de medida ou de resultado: são pausas de ativação simples, com alerta de segurança.
   REVISAR com profissional de educação física antes de escalar (PENDENCIAS #38). */

export const INTRO = {
  titulo: 'Bumbum na Cadeira',
  gancho: 'O ritual acorda o bumbum de manhã. A cadeira faz ele dormir de novo às 10h. As pausas não deixam.',
  texto: [
    'Sentada, o bumbum fica horas sem trabalhar e quem assume é a coxa e a lombar. É o mesmo "bumbum adormecido" do ritual, só que acontecendo o dia inteiro.',
    'São 5 pausas de 1 minuto. Três delas você faz sentada sem ninguém perceber. Duas pedem 1 minuto em pé, do lado da mesa.',
  ],
};

/* id, nome, img, onde (sentada/em pé), discreta, como (passos), sentir, erro, dica */
export const PAUSAS = [
  {
    id: 'p1', nome: 'Aperto escondido', img: '/assets/img/cadeira/p1.webp', onde: 'Sentada', discreta: true,
    como: ['Sente com a coluna reta, os dois pés apoiados no chão.', 'Aperte o bumbum como se quisesse segurar uma moeda entre os glúteos. Segure 5 segundos.', 'Solte por 5 segundos. Repita 6 vezes.'],
    sentir: 'O bumbum inteiro firme, e você "sobe" um tiquinho na cadeira.',
    erro: 'Prender a respiração ou apertar a barriga e a coxa junto. Só o bumbum trabalha; respire normal.',
    dica: 'Ninguém vê. Dá pra fazer em reunião, no carro parado ou na fila do banco.',
  },
  {
    id: 'p2', nome: 'Balança do peso', img: '/assets/img/cadeira/p2.webp', onde: 'Sentada', discreta: true,
    como: ['Sentada, passe o peso do corpo para o lado direito do quadril.', 'Aperte o bumbum do lado que está apoiado por 3 segundos.', 'Volte ao centro e troque de lado. 10 vezes de cada lado.'],
    sentir: 'O lado apoiado do bumbum trabalhando, um de cada vez.',
    erro: 'Entortar o tronco. O tronco fica reto; quem mexe é o quadril.',
    dica: 'Parece só que você está se ajeitando na cadeira.',
  },
  {
    id: 'p3', nome: 'Senta-levanta lento', img: '/assets/img/cadeira/p3.webp', onde: 'Cadeira e chão', discreta: false,
    como: ['Na beirada da cadeira, cruze os braços na frente do peito.', 'Empurre o chão com os calcanhares e levante em 2 segundos, sem usar as mãos. Em pé, aperte o bumbum.', 'Desça devagar, contando 4 segundos, até encostar na cadeira. 8 vezes.'],
    sentir: 'O bumbum fazendo força pra levantar, não só a coxa.',
    erro: 'Joelho entrando pra dentro ou subindo na ponta do pé. Joelho alinhado com o pé e o calcanhar no chão.',
    dica: 'Faça cada vez que levantar pra pegar água ou ir ao banheiro: já conta.',
  },
  {
    id: 'p4', nome: 'Coice na cadeira', img: '/assets/img/cadeira/p4.webp', onde: 'Em pé, atrás da cadeira', discreta: false,
    como: ['Em pé atrás da cadeira, segure o encosto com as duas mãos.', 'Leve uma perna esticada para trás, devagar, sem arquear a lombar. Aperte o bumbum 2 segundos lá em cima.', 'Volte sem encostar o pé no chão. 10 vezes de cada perna.'],
    sentir: 'O bumbum da perna que sobe, bem no meio.',
    erro: 'Jogar a perna alto e dobrar a lombar. A perna sobe pouco; quem trabalha é o bumbum.',
    dica: 'Cadeira com rodinha? Trave as rodas ou apoie as mãos na mesa.',
  },
  {
    id: 'p5', nome: 'Abre-joelhos', img: '/assets/img/cadeira/p5.webp', onde: 'Sentada', discreta: true,
    como: ['Na beirada da cadeira, pés no chão, mãos por fora dos joelhos.', 'Empurre os joelhos pra fora contra as mãos, com força, por 5 segundos.', 'Solte. Repita 8 vezes.'],
    sentir: 'A lateral do bumbum, perto do osso do quadril.',
    erro: 'Tirar os pés do chão ou curvar as costas. Pés firmes e coluna reta.',
    dica: 'Embaixo da mesa ninguém vê. Sem as mãos, dá pra usar uma faixa elástica nos joelhos.',
  },
];

/* Rodízio: 3 pausas por dia já fazem o dia valer (dá 3 minutos). Dia completo = as 5. */
export const META_DIA = 3;

export const PORQUE = {
  h: 'Por que a cadeira apaga o seu bumbum',
  p: [
    'Sentada, o bumbum fica esticado e sem trabalho por horas. O corpo aprende a levantar, subir escada e andar puxando pela coxa e pela lombar. É por isso que a coxa cresce e o bumbum não.',
    'O ritual da manhã acorda o bumbum. Mas se depois você passa 8 horas sentada, ele volta a desligar. As pausas são pequenos "lembretes" pro bumbum continuar participando do seu dia.',
    'Não é treino pesado e não substitui o ritual. É o que segura o resultado do ritual entre uma manhã e outra.',
  ],
};

export const FAQ = [
  ['Dá pra fazer de saia ou vestido?', 'Sim. As 3 pausas sentadas (aperto escondido, balança do peso e abre-joelhos) ninguém percebe, de saia, de calça ou de uniforme.'],
  ['Quantas vezes por dia?', 'O ideal é 1 pausa a cada 60 ou 90 minutos sentada. 3 pausas por dia já fazem o dia valer; as 5 fecham o dia completo.'],
  ['Posso fazer as 5 seguidas?', 'Pode, leva uns 5 minutos. Mas espalhar ao longo do dia é o que mantém o bumbum ligado até a noite.'],
  ['Minha cadeira tem rodinha.', 'Nas pausas em pé (senta-levanta e coice), trave as rodas, encoste a cadeira na parede ou use a mesa como apoio.'],
  ['Trabalho em pé ou em casa.', 'Funciona igual: em casa, use o sofá ou a cadeira da cozinha. Em pé o dia todo, faça o aperto escondido e o coice apoiada na bancada.'],
  ['Sinto mais a coxa do que o bumbum.', 'Normal no começo. Faça mais devagar e aperte o bumbum de propósito em cada repetição. Em uma ou duas semanas o bumbum entra mais fácil.'],
];

export const ALERTAS = [
  'Dor diferente de cansaço muscular (fisgada, dor no joelho ou na lombar)? Pare a pausa que doeu.',
  'Grávida, no pós-parto, com cirurgia recente, hérnia ou dor crônica: fale com o seu médico ou fisioterapeuta antes.',
  'Nunca faça as pausas em pé numa cadeira com rodinha solta.',
];
