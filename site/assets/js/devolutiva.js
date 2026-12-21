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

export const semOferta = () => false;   // 21/12: todo mundo vê oferta (gravidez e pós-parto saíram da ficha a pedido do dono)
const gestante = r => (r.saude || []).some(s => s === 'gravida' || s === 'posparto');   // só respostas antigas guardadas no aparelho

/* r = respostas da ficha; tem = produtos que ela já tem (eb_ent / eb-acesso) */
export function complementoDe(r = {}, { tem = [] } = {}) {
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

/* q = respostas do quiz (answers().r ou o que o n8n devolver pelo pedido).
   Ordem da carta: dor (💔 Eu te ouvi) → sonho (🎯 Aonde a gente vai) → amanhã (🧭, 1 linha) → ponte (✨ o complemento).
   O plano detalhado (dia 0, horário, dica, joelho/lombar) vai para a tela final em `plano`. */
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
export function devolutiva(r = {}, nome = '', produto = null, q = {}) {
  const obj = OBJETIVO[r.objetivo] || OBJETIVO.empinado;
  const mot = MOTIVO[r.motivo] || MOTIVO.desanimo;
  const hor = HORARIO[r.horario] || HORARIO.livre;
  const saude = r.saude || [];
  const gravida = gestante(r);
  const texto = String(r.texto || '').trim().slice(0, 200);
  const bumbum = conta('objetivo', r.objetivo) !== 'bar';
  const evita = rot(QUIZ_EVITA, q.evita), ouviu = rot(QUIZ_OUVIU, q.ouviu).slice(0, 2), tentou = rot(QUIZ_TENTOU, q.tentou);
  const formato = QUIZ_FORMATO[q.formato];
  const temQuiz = !!(formato || evita.length || ouviu.length || arr(q.tentou).length);
  const tempo = TEMPO[r.tempo] || 'há muito tempo';

  /* 💔 Eu te ouvi */
  const com = bumbum
    ? (formato ? `um bumbum <b>${esc(formato)}</b>` : 'um bumbum que não é o que você queria')
    : (r.objetivo === 'inchaco' ? 'essa barriga <b>estufada</b>' : 'essa barriga que <b>salta por cima da calça</b>');
  /* o quiz só fala de bumbum: com objetivo barriga, cita só o que ela evita (roupa, praia, luz…) e o que tentou que não é de bumbum */
  const ouviuV = bumbum ? ouviu : [], tentouV = bumbum ? tentou : rot(QUIZ_TENTOU, arr(q.tentou).filter(x => x !== 'agachamento'));
  let b1 = `<p><b>${esc(cap(tempo))}</b>, você convive com ${com}.`;
  if (evita.length) b1 += ` Você evita ${esc(lista(evita))}.`;
  ouviuV.forEach((o, k) => { b1 += k ? ` E ${esc(o)}.` : ` Você ${esc(o)}.`; });
  b1 += '</p>';
  const nada = arr(q.tentou).includes('nada') || !tentouV.length;
  b1 += nada
    ? `<p>Você ainda não tinha achado um jeito que coubesse na sua vida. O que te segurava era <b>${esc(mot.m)}</b>, e isso tem saída.</p>`
    : `<p>Você tentou ${esc(lista(tentouV))}, e parou. ${esc(mot.t)}</p>`;
  if (texto) b1 += `<blockquote>“${esc(texto)}”</blockquote><p>Eu guardei isso.</p>`;

  /* 🎯 Aonde a gente vai */
  let b2 = `<p><b>${esc(cap(obj.o))}.</b> Não é vaidade: é ${esc(obj.g)}.</p>`;
  if (bumbum && temQuiz && !gravida) {
    const d21 = String(dores(q)[0].dia21 || '');
    b2 += `<p>E eu já sei como quero o seu dia 21: ${/^[A-ZÀ-Ú][a-zà-ú]/.test(d21) ? d21.charAt(0).toLowerCase() + d21.slice(1) : d21}</p>`;
  }

  /* 🧭 amanhã (1 linha; grávida: o médico primeiro) */
  const b3 = gravida
    ? '<p><b>Antes de começar:</b> mostre o programa ao seu médico. Gravidez ou bebê com menos de 6 meses pede a liberação dele. A sua segurança vem primeiro.</p>'
    : `<p><b>Amanhã, ${esc(hor.amanha)}:</b> ritual de 7 minutos e a foto do dia 1. O resto do seu plano está no app.</p>`;

  /* ✨ a ponte */
  let b4 = '';
  if (produto === 'acelerador') {
    b4 = `<p>O Efeito Biquíni é completo pra acordar o seu bumbum. Mas ${esc(mot.ponte)}</p>
      <p>O <b>Bumbum Sob Medida</b> é o seu plano dos 21 dias montado em cima desta ficha: rotina no seu horário, a lupa dos movimentos pra fazer certo e o plano anti-desistência pros dias em que você pensar em largar. <b>${esc(mot.fecho)}</b></p>`;
  } else if (produto === 'barriga') {
    b4 = (bumbum
      ? `<p>O Efeito Biquíni é completo pra acordar o seu bumbum. E se a barriga também te incomoda no fim do dia, eu preciso ser honesta: <b>o ritual não foi feito pra barriga estufada.</b></p>`
      : `<p>O Efeito Biquíni é completo pra acordar o seu bumbum. Mas o que mais te dói é a barriga${r.tempo === 'gravidez' ? ', desde a gravidez' : ''}, e eu preciso ser honesta: <b>o ritual não foi feito pra barriga estufada.</b></p>`)
      + `<p>Boa parte dessa barriga não é gordura: é inchaço. É por isso que ela amanhece lisa e às 6 da tarde você está abrindo o botão da calça.</p>
      <p>O <b>Barriga de Biquíni</b> é um plano de 14 dias de hábitos simples contra o inchaço, com o Termômetro do Inchaço pra você ver a SUA barriga mudando. <b>Dessa vez você entende a sua barriga, em vez de brigar com ela.</b></p>`;
  }

  /* plano detalhado → tela final */
  const med = gravida ? '' : medidas(r);
  const plano = [
    med && `<li><b>Seu dia 0:</b> ${med}. Fica salvo no seu Perfil, só pra você. No dia 21 quem fala é a foto e a roupa, não a balança.</li>`,
    `<li><b>Horário:</b> o seu ritual vai ser ${esc(hor.ritual)}.</li>`,
    '<li><b>Dia 1:</b> ritual de 7 minutos e a foto do dia 1 no diário. Ninguém vê, só você.</li>',
    `<li><b>A sua dica:</b> ${esc(mot.dica)}</li>`,
    saude.includes('joelho') && '<li><b>Joelho:</b> faça só a amplitude que não doer, sem forçar.</li>',
    saude.includes('lombar') && '<li><b>Lombar:</b> mantenha a lombar apoiada e pare se doer.</li>',
    gravida && '<li><b>Gravidez ou bebê com menos de 6 meses:</b> só comece depois de mostrar o programa ao seu médico.</li>',
  ].filter(Boolean);

  return {
    abertura: `<h1>Sua devolutiva${nome ? ', ' + esc(nome) : ''}.</h1><p>Eu li cada resposta. E preciso te dizer antes de tudo: <b>o que você sente não é frescura.</b> Você não está sozinha.</p>`,
    blocos: [
      { ico: '💔', t: 'Eu te ouvi', html: b1 },
      { ico: '🎯', t: 'Aonde a gente vai', html: b2 },
      { ico: '🧭', t: gravida ? 'Primeiro, a sua segurança' : 'O seu primeiro passo', html: b3 },
      ...(b4 ? [{ ico: '✨', t: 'O que o Efeito Biquíni sozinho não cobre', html: b4 }] : []),
    ],
    plano: `<ul class="dv-lista">${plano.join('')}</ul>`,
    objetivo: obj.o,
    amanha: hor.amanha,
  };
}
