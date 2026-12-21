/* Devolutiva da anamnese: regras puras (sem DOM), testáveis.
   - complementoDe(): escolhe UM complemento (Bumbum Sob Medida = 'acelerador' ou Barriga de Biquíni = 'barriga') pelo objetivo
     da ficha, ou null (grávida, pós-parto < 6 meses ou já tem os dois). O quiz só fala de bumbum, então não entra no placar.
   - devolutiva(): os 4 blocos da carta da Bia em HTML. Cruza a ficha (objetivo, tempo, motivo, horário, saúde, texto, altura, peso)
     com o QUIZ que ela já respondeu (formato, o que evita, o que ouviu, o que tentou, dor principal) — sem perguntar de novo.
   Honestidade (docs/revisao-copy.md): nada de número de resultado (kg, cm), nada de prescrição, nada de julgamento de peso (IMC);
   altura e peso são só o registro do dia 0. O Sob Medida adapta jornada, rotina e acompanhamento; a Barriga são 14 dias de hábitos. */
import { TELAS, OBJETIVO, TEMPO, MOTIVO, HORARIO, QUIZ_EVITA, QUIZ_OUVIU, QUIZ_TENTOU, QUIZ_FORMATO } from './anamnese-data.js';
import { dores } from './dor.js';

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lista = a => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]);
const conta = (tela, v) => (TELAS.find(t => t.id === tela)?.opcoes.find(o => o[0] === v) || [])[3] || null;
const arr = v => (Array.isArray(v) ? v : v ? [v] : []);
const rot = (mapa, v) => arr(v).filter(x => mapa[x]).map(x => mapa[x]);

export const semOferta = r => (r.saude || []).some(s => s === 'gravida' || s === 'posparto');

/* r = respostas da ficha; tem = produtos que ela já tem (eb_ent / eb-acesso) */
export function complementoDe(r = {}, { tem = [] } = {}) {
  if (semOferta(r)) return null;
  const temSm = tem.includes('acelerador') || tem.includes('combo');
  const temBar = tem.includes('barriga') || tem.includes('combo');
  if (temSm && temBar) return null;
  if (temSm) return 'barriga';
  if (temBar) return 'acelerador';
  return conta('objetivo', r.objetivo) === 'bar' ? 'barriga' : 'acelerador';   // sem objetivo → Sob Medida (é o "plano")
}

export function medidas(r = {}) {
  const a = +r.altura, p = +r.peso;
  return a && p ? `${(a / 100).toFixed(2).replace('.', ',')} m · ${p} kg` : '';
}

/* q = respostas do quiz (answers().r ou o que o n8n devolver pelo pedido) */
export function devolutiva(r = {}, nome = '', produto = null, q = {}) {
  const obj = OBJETIVO[r.objetivo] || OBJETIVO.empinado;
  const mot = MOTIVO[r.motivo] || MOTIVO.desanimo;
  const hor = HORARIO[r.horario] || HORARIO.livre;
  const saude = r.saude || [];
  const texto = String(r.texto || '').trim().slice(0, 200);
  const bumbum = conta('objetivo', r.objetivo) !== 'bar';
  const evita = rot(QUIZ_EVITA, q.evita), ouviu = rot(QUIZ_OUVIU, q.ouviu), tentou = rot(QUIZ_TENTOU, q.tentou);
  const formato = QUIZ_FORMATO[q.formato];
  const temQuiz = !!(formato || evita.length || ouviu.length || arr(q.tentou).length);

  /* 🎯 objetivo (+ o dia 21 da dor principal do quiz, quando o objetivo é bumbum) */
  let b1 = `<p>Você me disse que quer <b>${esc(obj.o)}</b>. Isso não é vaidade. É querer ${esc(obj.g)}.</p>`;
  if (bumbum && temQuiz) b1 += `<p>E pelo que você me contou no seu teste, eu já sei como eu quero o seu dia 21: ${dores(q)[0].dia21}</p>`;

  /* 💔 o que trava: o quiz (formato, evita, ouviu) + tempo + tentou/motivo + texto livre */
  let b2 = '';
  if (temQuiz) {
    const partes = [];
    if (formato) partes.push(`o seu bumbum está <b>${esc(formato)}</b>`);
    if (evita.length) partes.push(`hoje você evita <b>${esc(lista(evita))}</b>`);
    b2 += partes.length ? `<p>No seu teste você me contou que ${partes.join(' e que ')}.` : '<p>';
    b2 += ouviu.length ? ` E que ${esc(lista(ouviu))}. Ninguém deveria passar por isso.</p>` : '</p>';
  }
  b2 += `<p>Você convive com isso <b>${esc(TEMPO[r.tempo] || 'há muito tempo')}</b>.`;
  const nada = arr(q.tentou).includes('nada') || !tentou.length;
  b2 += nada
    ? ` Nunca tinha tentado nada de verdade, e o que mais te travaria é <b>${esc(mot.m)}</b>. ${esc(mot.t)}</p>`
    : ` Já tentou ${esc(lista(tentou))} e parou por <b>${esc(mot.m)}</b>. ${esc(mot.t)}</p>`;
  if (texto) b2 += `<blockquote>“${esc(texto)}”</blockquote><p>Eu guardei isso. É por isso que dessa vez vai ser diferente.</p>`;

  /* 🧭 ponto de partida no Efeito Biquíni (o que ela já comprou) */
  const seg = [];
  if (saude.includes('joelho')) seg.push('<li><b>Joelho:</b> faça só a amplitude que não doer, sem forçar.</li>');
  if (saude.includes('lombar')) seg.push('<li><b>Lombar:</b> mantenha a lombar apoiada e pare se doer.</li>');
  if (semOferta(r)) seg.push('<li><b>Gravidez ou bebê com menos de 6 meses:</b> antes de começar, mostre o programa ao seu médico. A sua segurança vem primeiro.</li>');
  const med = saude.includes('gravida') ? '' : medidas(r);   // grávida: peso não é ponto de partida
  const b3 = `<ul class="dv-lista">
      ${med ? `<li><b>Seu dia 0:</b> ${med}. Fica salvo no seu Perfil, só pra você. No dia 21 quem vai falar é a foto e a roupa, não a balança.</li>` : ''}
      <li><b>Horário:</b> o seu ritual vai ser ${esc(hor.ritual)}.</li>
      <li><b>Dia 1:</b> faça o ritual de 7 minutos e tire a foto do dia 1 no diário. Ninguém vê, só você. É ela que vai te provar no dia 21 que valeu.</li>
      <li><b>A sua dica:</b> ${esc(mot.dica)}</li>
      ${seg.join('')}
    </ul>`;

  /* ✨ onde o complemento entra */
  let b4 = '';
  if (produto === 'acelerador') {
    const falta = ['desanimo', 'tempo'].includes(r.motivo)
      ? 'chegar até o fim. Quem para no dia 4 não para por falta de exercício, para por falta de acompanhamento'
      : 'saber o que fazer no SEU corpo, todo dia, sem adivinhar';
    b4 = `<p>O Efeito Biquíni já é completo pra acordar o seu bumbum, e ele é seu. Mas pelo que você me contou, tem uma parte que ele sozinho não cobre: <b>${falta}</b>.</p>
      <p>O <b>Bumbum Sob Medida</b> é o seu plano dos 21 dias, ajustado a esta ficha: rotina no seu horário, diário com fotos que só você vê, a lupa dos movimentos (pra fazer certo), o ritual em áudio e o plano anti-desistência, com +3 escudos pro dia em que nada der certo. De presente, 10 receitas rápidas.</p>`;
  } else if (produto === 'barriga') {
    b4 = `<p>O Efeito Biquíni já é completo pra acordar o seu bumbum, e ele é seu. Mas você me disse que o que mais dói é <b>a barriga</b>, e eu preciso ser honesta: <b>o ritual não foi feito pra barriga estufada.</b></p>
      <p>Boa parte dessa barriga não é gordura: é inchaço. Água presa, gás, intestino parado, sal escondido. Por isso ela amanhece lisa e à noite está pra frente.</p>
      <p>O <b>Barriga de Biquíni</b> são 14 dias de hábitos simples, com o Termômetro do Inchaço (você vê a SUA barriga mudando ao longo dos dias), a Pausa Anti-Estufa de 3 minutos e a respiração guiada.</p>`;
  }

  return {
    abertura: `<h1>Sua devolutiva${nome ? ', ' + esc(nome) : ''}.</h1><p class="dv-lead">Eu li tudo: a sua ficha e o seu teste, cada resposta. E antes de qualquer coisa, preciso te dizer: o que você sente não é frescura. E você não está sozinha.</p>`,
    blocos: [
      { ico: '🎯', t: 'O seu objetivo', html: b1 },
      { ico: '💔', t: 'O que está te travando', html: b2 },
      { ico: '🧭', t: 'O seu ponto de partida no Efeito Biquíni', html: b3 },
      ...(b4 ? [{ ico: '✨', t: 'Onde o complemento entra', html: b4 }] : []),
    ],
    objetivo: obj.o,
    amanha: hor.amanha,
  };
}
