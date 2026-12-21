/* Devolutiva da anamnese: regras puras (sem DOM), testáveis.
   - complementoDe(): placar que escolhe UM complemento (Bumbum Sob Medida = 'acelerador' ou Barriga de Biquíni = 'barriga'),
     ou null (grávida, pós-parto < 6 meses ou já tem os dois).
   - devolutiva(): os 4 blocos da carta da Bia (objetivo, o que trava, ponto de partida, onde o complemento entra) em HTML.
   Honestidade (docs/revisao-copy.md): nada de número de resultado (kg, cm), nada de prescrição; o Sob Medida adapta jornada,
   rotina e acompanhamento; a Barriga são 14 dias de hábitos contra o inchaço. */
import { TELAS, OBJETIVO, SITUACAO, TEMPO, TENTOU, MOTIVO, HORARIO } from './anamnese-data.js';

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lista = a => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]);
const conta = (tela, v) => (TELAS.find(t => t.id === tela)?.opcoes.find(o => o[0] === v) || [])[3] || null;

export const semOferta = r => (r.saude || []).some(s => s === 'gravida' || s === 'posparto');

/* r = respostas da ficha; dorQuiz = eb.quiz.dor_principal (ou dor.js no aparelho); tem = produtos que ela já tem */
export function complementoDe(r = {}, { dorQuiz = '', tem = [] } = {}) {
  if (semOferta(r)) return null;
  const temSm = tem.includes('acelerador') || tem.includes('combo');
  const temBar = tem.includes('barriga') || tem.includes('combo');
  if (temSm && temBar) return null;
  if (temSm) return 'barriga';
  if (temBar) return 'acelerador';
  let sm = 0, bar = 0;
  const o = conta('objetivo', r.objetivo); if (o === 'sm') sm += 2; else if (o === 'bar') bar += 2;
  const e = conta('espelho', r.espelho); if (e === 'sm') sm += 1; else if (e === 'bar') bar += 1; else if (e === 'ambos') { sm += 1; bar += 1; }
  if (['barriga', 'inchaco'].includes(dorQuiz)) bar += 1;
  return bar > sm ? 'barriga' : 'acelerador';   // empate → Sob Medida (é o "plano": casa com a anamnese)
}

export function devolutiva(r = {}, nome = '', produto = null) {
  const obj = OBJETIVO[r.objetivo] || OBJETIVO.empinado;
  const mot = MOTIVO[r.motivo] || MOTIVO.desanimo;
  const hor = HORARIO[r.horario] || HORARIO.livre;
  const sit = (r.situacoes || []).filter(s => SITUACAO[s]).map(s => SITUACAO[s]);
  const tent = (r.tentou || []).filter(t => TENTOU[t]).map(t => TENTOU[t]);
  const saude = r.saude || [];
  const texto = String(r.texto || '').trim().slice(0, 200);

  const b1 = `<p>Você me disse que quer <b>${esc(obj.o)}</b>. Isso não é vaidade. É querer ${esc(obj.g)}.</p>`;

  let b2 = `<p>Você vive com isso <b>${esc(TEMPO[r.tempo] || 'há muito tempo')}</b>.`
    + (sit.length ? ` E já ${esc(lista(sit))}. Ninguém deveria passar por isso.` : '') + '</p>';
  b2 += tent.length
    ? `<p>Você já tentou ${esc(lista(tent))} e parou por <b>${esc(mot.m)}</b>. ${esc(mot.t)}</p>`
    : `<p>Você nunca tinha tentado nada de verdade, e o que mais te travaria é <b>${esc(mot.m)}</b>. ${esc(mot.t)}</p>`;
  if (texto) b2 += `<blockquote>“${esc(texto)}”</blockquote><p>Eu guardei isso. É por isso que dessa vez vai ser diferente.</p>`;

  const seg = [];
  if (saude.includes('joelho')) seg.push('<li><b>Joelho:</b> faça só a amplitude que não doer, sem forçar.</li>');
  if (saude.includes('lombar')) seg.push('<li><b>Lombar:</b> mantenha a lombar apoiada e pare se doer.</li>');
  if (semOferta(r)) seg.push('<li><b>Gravidez ou bebê com menos de 6 meses:</b> antes de começar, mostre o programa ao seu médico. A sua segurança vem primeiro.</li>');
  const b3 = `<ul class="dv-lista">
      <li><b>Horário:</b> o seu ritual vai ser ${esc(hor.ritual)}.</li>
      <li><b>Dia 1:</b> faça o ritual de 7 minutos e tire a foto do dia 1 no diário. Ninguém vê, só você. É ela que vai te provar no dia 21 que valeu.</li>
      <li><b>A sua dica:</b> ${esc(mot.dica)}</li>
      ${seg.join('')}
    </ul>`;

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
    abertura: `<h1>Sua devolutiva, ${esc(nome)}.</h1><p class="dv-lead">Eu li tudo, cada resposta. E antes de qualquer coisa, preciso te dizer: o que você sente não é frescura. E você não está sozinha.</p>`,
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
