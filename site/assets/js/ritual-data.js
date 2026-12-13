/* Ritual Efeito Biquíni — 7 minutos na cama, antes de levantar. O MESMO todo dia.
   REVISAR: conteúdo escrito pela equipe, validar com profissional antes de escalar (PENDENCIAS #38).
   Cada passo: prep (segundos para se posicionar, com fala curta) + work (segundos de execução, com ritmo falado).
   O ritmo muda por semana NOS MESMOS movimentos: sem 2 segura mais no alto, sem 3 desce mais devagar. */

export const PREP = 6;   // segundos de preparação antes de cada passo

/* Vídeos (IA, 3D) dos movimentos: clipes MUDOS de ~6 s em loop, com `reps` repetições do movimento em `dur` segundos.
   O player toca em loop durante o passo e ajusta a velocidade ao ritmo da semana. Passo com `flip` espelha o clipe (outro lado do corpo).
   Sem o arquivo (ou sem rede), o player mostra só o texto e a contagem: não existe mais ilustração de boneco palito. */
export const CLIPS = {
  /* reps = quantas repetições do movimento cabem no arquivo; dur = segundos do arquivo (já cortado onde volta à pose inicial) */
  costas:  { src: '/assets/video/ritual/costas.mp4',  reps: 1, dur: 2.17 },
  ponte:   { src: '/assets/video/ritual/ponte.mp4',   reps: 1, dur: 4.33 },
  segura:  { src: '/assets/video/ritual/segura.mp4',  reps: 2, dur: 4.83 },
  concha:  { src: '/assets/video/ritual/concha.mp4',  reps: 2, dur: 5.08 },
  abducao: { src: '/assets/video/ritual/abducao.mp4', reps: 2, dur: 5.67 },
  /* marcha.mp4 ainda não existe (clipe da cena 6 gerado depois do zip): o passo cai no texto + contagem */
  marcha:  { src: '/assets/video/ritual/marcha.mp4',  reps: 2, dur: 6 },
};

/* ritmo = lista de [fala, segundos], repetida em loop durante o passo */
const ponteRitmo = sem => sem === 1 ? [['Sobe e aperta', 2], ['Desce', 2]]
  : sem === 2 ? [['Sobe', 1], ['Segura e aperta', 2], ['Desce', 2]]
  : [['Sobe', 1], ['Segura, aperta forte', 2], ['Desce devagar', 3]];
const conchaRitmo = sem => sem === 1 ? [['Abre', 2], ['Fecha', 2]]
  : sem === 2 ? [['Abre', 1], ['Segura', 2], ['Fecha', 2]]
  : [['Abre', 1], ['Segura, aperta', 2], ['Fecha devagar', 3]];
const abduRitmo = conchaRitmo;

export const RITUAL = [
  {
    id: 'acordar', clip: 'costas', work: 30,
    nome: 'Acorda o bumbum',
    fala: 'Deitada de barriga pra cima, joelhos dobrados, pés na cama. Aperta o bumbum e solta.',
    como: 'Deitada de barriga pra cima, joelhos dobrados, pés apoiados na cama na largura do quadril. Aperta o bumbum com toda a força por 3 segundos e solta. Só o bumbum: a barriga e a coxa ficam soltas.',
    cue: 'É aqui que ele percebe que voltou a ter trabalho.',
    tecnica: 'Não sentiu nada? Coloca as mãos no bumbum e aperta até sentir ele endurecer debaixo da mão.',
    ritmo: () => [['Aperta', 3], ['Solta', 2]],
  },
  {
    id: 'ponte', clip: 'ponte', work: 55,
    nome: 'Ponte na cama',
    fala: 'Mesma posição. Empurra pelo calcanhar, sobe o quadril e aperta lá em cima.',
    como: 'Mesma posição. Empurra a cama com os CALCANHARES e sobe o quadril até o corpo fazer uma rampa do ombro até o joelho. Lá em cima, aperta o bumbum. Desce sem desabar.',
    cue: 'Quem sobe é o bumbum. A coxa só acompanha.',
    tecnica: 'Sentiu na coxa da frente? Afasta os pés um pouco do bumbum e empurra pelo calcanhar. Puxou na lombar? Sobe menos e aperta mais.',
    ritmo: ponteRitmo,
  },
  {
    id: 'ponte-segura', clip: 'segura', work: 40,
    nome: 'Ponte segurando',
    fala: 'Sobe a ponte e fica lá em cima, apertando. Não desce.',
    como: 'Sobe a ponte e FICA lá em cima. Aperta o bumbum como se fosse segurar uma moeda entre ele. Respira normal, quadril alto.',
    cue: 'Esse é o momento em que o bumbum queima. É ele acordando.',
    tecnica: 'O quadril começou a cair? Aperta mais forte e sobe de novo. Se precisar, desce 2 segundos e volta.',
    ritmo: sem => sem === 1 ? [['Segura', 5], ['Aperta mais', 5]] : [['Segura', 4], ['Aperta mais forte', 4], ['Não desce', 4]],
  },
  {
    id: 'concha-d', clip: 'concha', work: 45,
    nome: 'Concha · lado direito',
    fala: 'Deita de lado, joelhos dobrados, pés juntos. Abre o joelho de cima sem separar os pés.',
    como: 'Deita sobre o lado ESQUERDO, joelhos dobrados e pés juntos, cabeça apoiada no braço. Sem separar os pés, abre o joelho de cima como uma concha abrindo. Fecha devagar.',
    cue: 'Esse acorda a lateral do bumbum, a parte que deixa ele redondo.',
    tecnica: 'O quadril tá girando pra trás junto? Abre menos. Quem abre é o joelho, o quadril fica parado.',
    ritmo: conchaRitmo,
  },
  {
    id: 'concha-e', clip: 'concha', work: 45, flip: true,
    nome: 'Concha · lado esquerdo',
    fala: 'Vira pro outro lado. Mesma coisa: abre o joelho de cima.',
    como: 'Vira e deita sobre o lado DIREITO. Mesma coisa: pés juntos, abre o joelho de cima, fecha devagar.',
    cue: 'Os dois lados iguais. Bumbum redondo é bumbum simétrico.',
    tecnica: 'Coloca a mão no bumbum de cima: tem que sentir ele endurecer quando o joelho abre.',
    ritmo: conchaRitmo,
  },
  {
    id: 'abdu-d', clip: 'abducao', work: 40,
    nome: 'Perna pro alto · lado direito',
    fala: 'Deita de lado de novo, perna de cima esticada. Sobe a perna e desce devagar.',
    como: 'Deita sobre o lado ESQUERDO, a perna de baixo dobrada pra dar apoio e a de cima ESTICADA. Sobe a perna de cima até a altura do quadril, com o pé apontando pra frente, e desce devagar.',
    cue: 'Esse é o que tira o “quadrado” e desenha a curva do lado.',
    tecnica: 'Calcanhar um pouquinho pra trás, ponta do pé pra frente. Se o pé virar pra cima, quem trabalha é a coxa.',
    ritmo: abduRitmo,
  },
  {
    id: 'abdu-e', clip: 'abducao', work: 40, flip: true,
    nome: 'Perna pro alto · lado esquerdo',
    fala: 'Vira. Mesma coisa do outro lado.',
    como: 'Vira pro lado DIREITO. Perna de cima esticada, sobe até a altura do quadril e desce devagar.',
    cue: 'Falta pouco. Não alivia agora.',
    tecnica: 'Não balança o corpo pra subir a perna. Devagar vale mais que alto.',
    ritmo: abduRitmo,
  },
  {
    id: 'marcha', clip: 'marcha', work: 50,
    nome: 'Ponte marchando',
    fala: 'De barriga pra cima. Sobe a ponte e, lá em cima, tira um pé da cama de cada vez.',
    como: 'Volta de barriga pra cima e sobe a ponte. Lá em cima, sem deixar o quadril cair, tira um pé da cama, apoia, e tira o outro. Como se estivesse marchando deitada.',
    cue: 'O lado que fica apoiado faz o trabalho sozinho. É o mais forte do ritual.',
    tecnica: 'O quadril tá caindo pro lado? Tira o pé só um pouquinho da cama. Quadril reto é o que importa.',
    ritmo: sem => sem === 3 ? [['Direito', 3], ['Esquerdo', 3]] : [['Direito', 2], ['Esquerdo', 2]],
  },
  {
    id: 'final', clip: 'costas', work: 25,
    nome: 'Aperto final',
    fala: 'Última. Aperta o bumbum com toda a força e segura até eu mandar soltar.',
    como: 'Ainda deitada, joelhos dobrados: aperta o bumbum com TODA a força e segura 15 segundos. Solta, se espreguiça inteira e levanta. Seu bumbum já está acordado pro dia.',
    cue: 'Você começou o dia pelo bumbum, e não pelo celular.',
    tecnica: 'Respira enquanto segura. Apertar não é prender o ar.',
    ritmo: () => [['Aperta tudo', 5], ['Segura', 5], ['Mais forte', 5], ['Solta e se espreguiça', 10]],
  },
];

/* Frase falada ao terminar o ritual (áudio pré-gravado). */
export const ENCERRAMENTO = 'Pronto! Seu bumbum está acordado. Pode levantar.';

export const RITUAL_TOTAL = RITUAL.reduce((s, p) => s + p.work + PREP, 0);   // ≈ 7 min

export const semana = day => (day <= 7 ? 1 : day <= 14 ? 2 : 3);
export const INTENSIDADE = {
  1: { t: 'Semana 1 · Acordar', d: 'Ritmo normal. O objetivo é SENTIR o bumbum trabalhar. Se sentiu, funcionou.' },
  2: { t: 'Semana 2 · Segurar', d: 'Mesmos movimentos, mas agora você SEGURA lá em cima. É aqui que a calça começa a vestir diferente.' },
  3: { t: 'Semana 3 · Encher', d: 'Mesmos movimentos, descida mais lenta. Mais tempo de bumbum trabalhando em cada repetição.' },
};
