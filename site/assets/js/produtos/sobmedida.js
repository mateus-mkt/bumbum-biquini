/* BUMBUM SOB MEDIDA — dados e regras (sem DOM). Slug técnico: `acelerador`.
   Honestidade: "sob medida" = adaptar JORNADA, ROTINA e ACOMPANHAMENTO ao perfil dela. NÃO prescreve exercício nem dieta:
   os movimentos são sempre os do ritual e os gatilhos do bônus "Bumbum na Rua". Tudo calculado no aparelho a partir das
   respostas do quiz (eb_quiz), do onboarding do app (eb_onb) e do chat de upsell (eb_chat). REVISAR com profissional (PENDENCIAS #38). */
import { LABELS } from '../quiz-data.js';

/* Se o quiz não está neste aparelho (comprou em outro celular), o app refaz 3 perguntas curtas. */
export const PERGUNTAS_CURTAS = [
  { k: 'horas', q: 'Quanto tempo você passa sentada por dia?', o: [['<4', 'Menos de 4 horas'], ['4-6', 'De 4 a 6 horas'], ['6-8', 'De 6 a 8 horas'], ['8+', 'Mais de 8 horas']] },
  { k: 'escada', q: 'Quando você se olha de costas na calça, o que vê?', o: [['coxa', 'Só a coxa aparece e o bumbum some'], ['igual', 'A calça sobra atrás, sem forma'], ['nada', 'Nenhum volume atrás'], ['nunca', 'Nunca reparei']] },
  { k: 'formato', q: 'Como você descreve o formato do seu bumbum?', o: [['caido', 'Caído'], ['achatado', 'Achatado'], ['quadrado', '"Quadrado"'], ['semvolume', 'Sem volume']] },
];

export const DESISTE = { tempo: 'falta de tempo', cansaco: 'cansaço', esquecer: 'esquecer de fazer', resultado: 'não ver resultado' };
export const FOCOS = { bumbum: 'dar forma ao bumbum', barriga: 'a barriga estufada', inchaco: 'o inchaço do dia', prato: 'ter ideias de receitas rápidas' };
const HORA_ACORDA = { cedo: 'antes das 6h', manha: 'entre 6h e 8h', tarde: 'depois das 8h' };

export const perfilDe = (quiz = {}, onb = {}, chat = {}, curto = {}) => ({
  horas: quiz.horas || curto.horas, escada: quiz.escada || curto.escada, formato: quiz.formato || curto.formato,
  acorda: quiz.acorda, foco: onb.foco, desiste: onb.desiste, dias: onb.dias, acordaApp: onb.acorda,
  meta: chat.meta, area: chat.area, comp: chat.comp, recaida: chat.recaida,
});
export const perfilOk = p => !!(p.horas && p.escada && p.formato);

/* Cartões do relatório. Cada um: o que ela respondeu → o que o app faz com isso (sempre na linguagem de rotina/jornada). */
export function cartoes(p) {
  const out = [];
  const h = p.horas;
  out.push({ ico: '🪑', t: 'Seu dia', v: h ? `Você passa ${LABELS.horas[h]} sentada por dia.` : 'Conte como é o seu dia.',
    d: h === '8+' || h === '6-8' ? 'Dia longo de cadeira: o plano coloca lembretes curtos de levantar e apertar ao longo do dia (veja a aba Constância).' : 'Dia mais ativo: o foco do plano é não perder o ritual da manhã.' });
  if (p.escada) out.push({ ico: '🪜', t: 'Onde a coxa assume', v: `Na calça, ${LABELS.escada[p.escada]}.`, d: 'É o sinal de que a coxa está trabalhando no lugar do bumbum. Na aba Lupa você vê onde sentir cada movimento e o erro mais comum.', link: 'lupa' });
  if (p.formato) out.push({ ico: '👙', t: 'Seu formato', v: `Você descreveu o seu bumbum como ${LABELS.formato[p.formato]}.`, d: 'O bônus Biquíni Certo mostra o corte e a cor que valorizam o seu formato.', href: '#bonus/certo' });
  const foco = p.foco, meta = p.meta;
  out.push({ ico: '🎯', t: 'O que você quer primeiro', v: foco ? `Foco: ${FOCOS[foco] || foco}.` : 'Defina o seu foco no seu perfil.', d: meta ? `E o seu objetivo: ${meta}.` : 'O diário da evolução registra o que muda no espelho e na roupa, não só na balança.' });
  if (p.desiste) out.push({ ico: '🛡️', t: 'O que te faz desistir', v: `Você disse: ${DESISTE[p.desiste]}.`, d: p.desiste === 'tempo' ? 'Use a versão de 3 minutos (Ritual em Áudio) nos dias corridos.' : p.desiste === 'cansaco' ? 'Nos dias sem energia, só dê play no áudio, de olhos fechados.' : p.desiste === 'esquecer' ? 'Ative o lembrete na agenda no seu horário (abaixo).' : 'Veja a evolução no Diário: o espelho engana, a linha do tempo não.', link: 'constancia' });
  const quando = p.acorda ? { '<6': 'antes das 6h', '6-7': 'entre 6h e 7h', '7-8': 'entre 7h e 8h', '8+': 'depois das 8h' }[p.acorda] : HORA_ACORDA[p.acordaApp];
  out.push({ ico: '⏰', t: 'Seu horário', v: quando ? `Você acorda ${quando}.` : 'Escolha o seu horário.', d: 'O ritual funciona melhor no mesmo horário todo dia, antes de levantar. O lembrete abaixo põe isso na sua agenda.' });
  return out;
}

/* Rotina do dia: o ritual da manhã + gatilhos do bônus "Bumbum na Rua" + diário. Sem exercício novo. */
export function rotina(p) {
  const longa = p.horas === '8+' || p.horas === '6-8';
  const itens = [
    { q: 'Ao acordar', t: 'Ritual de 7 minutos', d: 'Ainda na cama. Se o dia está corrido, use a versão de 3 minutos (aba Áudio).' },
    { q: 'Durante o dia', t: longa ? 'A cada 1 hora sentada: levanta e aperta' : 'Escada e fila', d: longa ? 'Levanta, empurra pelo calcanhar e aperta o bumbum 10 vezes. 30 segundos.' : 'Escada pelo calcanhar e 10 apertos na fila (bônus Bumbum na Rua).' },
    { q: 'À noite', t: 'Um minuto no Diário', d: 'Uma foto por semana e uma anotação: o que você reparou na roupa hoje?' },
  ];
  if (p.foco === 'barriga' || p.foco === 'inchaco') itens.splice(2, 0, { q: 'Meio do dia', t: 'Pausa Anti-Estufa', d: 'Se você tem a Barriga de Biquíni, 3 minutos sentada na aba Barriga.' });
  return itens;
}

/* "Dia corrido": só 4 dos 9 passos do ritual (mesmos movimentos, na mesma ordem). */
export const DIA_CORRIDO = ['acordar', 'ponte', 'ponte-segura', 'final'];

/* PLANO ANTI-DESISTÊNCIA */
export const MENSAGENS = {
  4: 'Dia 4 é onde a maioria some. Se você perdeu um dia, tudo bem: seus escudos cobrem. Faça a versão de 1 minuto hoje e a sequência segue.',
  10: 'Dia 10: a parte difícil já passou. Olhe o seu Diário: vê alguma coisa diferente na roupa ou na foto?',
  15: 'Dia 15: faltam poucos dias. Se hoje não está fácil, faça a versão de 3 minutos. Falhar um dia não zera nada.',
};
export const MINIMA = {
  t: 'Versão de 1 minuto', d: 'Para o dia em que nada deu certo. Conta como dia feito no seu coração, mas só o ritual completo marca o dia no app.',
  passos: ['Deitada, joelhos dobrados, pés na cama.', 'Aperta o bumbum por 3 segundos e solta. 8 vezes.', 'Sobe a ponte devagar, aperta lá em cima e desce. 4 vezes.', 'Aperta tudo por 10 segundos. Pronto: não zerou.'],
};
export const COMBINADOS = [
  'Se eu perder 1 dia, eu volto no dia seguinte sem me cobrar.',
  'Se não der tempo, eu faço a versão de 3 minutos.',
  'Se eu estiver sem energia, eu só dou play no áudio de olhos fechados.',
];
export const mensagemDo = (dia, perdeu) => perdeu ? MENSAGENS[4] : MENSAGENS[dia] || null;
