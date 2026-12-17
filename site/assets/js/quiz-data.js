/* ============================================================
   TELAS DO QUIZ — "Teste do Bumbum Adormecido"
   Estrutura do doc (etapas 1–13) + SPIN + padrões VTurb/Marina.
   Regra: nenhuma resposta deixa ela dizer "não" pra solução.
   {nome}, {horas} etc. são trocados pelas respostas dela.
   ============================================================ */
import { dores } from './dor.js';
import { CONFIG } from './config.js';
import { getCaptura } from './ab.js';
import { contato } from './captura.js';
import { provasStrip, provasDe } from './provas.js';

const brl = v => (v == null ? 'R$ ??' : 'R$' + v);
const A = CONFIG.ancoragem;


/* Prova social abaixo do botão da tela "você não está sozinha" (PENDENTE #42: caso real da Carla + antes/depois).
   Sem texto/imagem em CONFIG.depoCarla, mostra o molde marcado como pendente (nada inventado como real). */
function depoCarla() {
  const d = CONFIG.depoCarla || {};
  const nome = d.nome || 'Carla', prof = d.profissao || 'contadora';
  const media = d.img
    ? `<img class="depo-img" src="${d.img}" alt="Antes e depois da ${nome}" loading="lazy" decoding="async">`
    : `<div class="pend pend-box depo-img" data-pend="42"><span class="pend-tag">PENDENTE #42 — foto/gif antes × depois da ${nome}</span>[ANTES / DEPOIS]</div>`;
  const texto = d.texto || `${nome}, ${prof}, passa o dia todo sentada. Depois do nosso método, ela <span class="pend-inline" data-pend="42">[resultado real da ${nome}]</span>.`;
  return `<div class="depo"><p class="depo-h">Quem também passa o dia sentada:</p>${media}<p class="depo-t">${texto}</p></div>`;
}

export const SCREENS = [
  /* ---------- 1. ABERTURA (renderizada à parte: capa com ângulo) ---------- */
  { id: 'capa', type: 'cover' },

  /* ---------- 2. SITUAÇÃO ---------- */
  { id: 'idade', type: 'single', q: 'Qual a sua idade?', sub: 'O seu ritual muda conforme a idade.',
    options: [['25-29', '🌸', '25 a 29 anos'], ['30-34', '🌺', '30 a 34 anos'], ['35-39', '🌷', '35 a 39 anos'], ['40-45', '💐', '40 a 45 anos'], ['46+', '🌼', '46 anos ou mais']] },
  { id: 'horas', type: 'single', q: 'Quantas horas por dia você passa <mark>sentada</mark>?', sub: 'Trabalho, carro, sofá, celular… soma tudo.',
    options: [['<4', '🙂', 'Menos de 4 horas'], ['4-6', '😐', 'De 4 a 6 horas'], ['6-8', '😕', 'De 6 a 8 horas'], ['8+', '😩', 'Mais de 8 horas']] },
  { id: 'sozinha', type: 'info', html: r => `<div class="info-ico">🫂</div>
      <h2>Você <mark>não está sozinha.</mark></h2>
      <p>${r.horas === '<4' ? 'Mesmo com menos horas sentada, o' : 'Passar ' + ({ '4-6': 'de 4 a 6 horas', '6-8': 'de 6 a 8 horas', '8+': 'mais de 8 horas' }[r.horas] || 'horas') + ' sentada por dia é a rotina de quase toda mulher que trabalha, dirige e cuida da casa. E o'} seu bumbum paga essa conta <b>calado</b>.</p>
      <p>Não é preguiça. Não é falta de força de vontade. <b>É o músculo que desligou.</b></p>`, cta: 'Entendi, quero continuar',
    below: () => depoCarla() },
  { id: 'filhos', type: 'single', q: 'Você tem filhos?',
    options: [['nao', '🙋‍♀️', 'Não tenho'], ['maiores', '👧', 'Tenho, já estão maiores'], ['pequeno', '👶', 'Tenho filho pequeno'], ['recente', '🍼', 'Tive bebê há menos de 6 meses']] },


  { id: 'nome', type: 'name', q: 'Como posso te chamar?', sub: 'Seu resultado vai sair no seu nome.' },

  /* ---------- 4. MINI VSL 1 — o ritual ---------- */
  { id: 'compromisso', type: 'single', q: '{nome}, você se compromete a <mark>assistir 1 minutinho</mark> e me dar uma resposta sincera?',
    sub: 'No próximo vídeo você vai descobrir:<br>✓ por que o agachamento nunca acordou o seu bumbum<br>✓ por que 7 minutos deitada fazem o que o agachamento não fez<br>✓ o sinal, no dia 3, de que ele acordou',
    options: [['sim', '🤝', 'Eu me comprometo'], ['olhar', '👀', 'Vou só dar uma olhada rápida']] },
  { id: 'vsl1', type: 'video', video: 'vsl1', q: '{nome}, não precisa fazer agora. <mark>Só olha.</mark>',
    sub: 'Em um minuto e meio você entende por que o agachamento nunca funcionou pra você.', cta: 'Continuar meu teste', label: 'Mini VSL 1 · o ritual (~1 min, 9:16)' },

  /* ---------- 5. SINAIS DO DIA A DIA ---------- */
  { id: 'escada', type: 'single', q: 'De costas, subindo a escada de jeans, <mark>o que a sua calça mostra</mark>?', photo: '/assets/img/quiz/escada.webp', imgLabel: 'Mulher subindo escada de jeans',
    options: [['coxa', '🦵', 'Só a coxa aparece, o bumbum some'], ['igual', '👖', 'Sobra tecido, fica sem forma'], ['nada', '🫥', 'Não mostra volume nenhum'], ['nunca', '🤔', 'Nunca reparei']] },
  { id: 'treina', type: 'single', q: 'Você treina hoje?', sub: 'Pra eu adaptar o seu ritual.',
    options: [['regular', '🏋️‍♀️', 'Treino 3x ou mais por semana'], ['asvezes', '🚶‍♀️', 'Treino às vezes'], ['nao', '🛋️', 'Não treino']] },
  { id: 'agacha', type: 'single', cond: r => r.treina !== 'nao', q: 'No agachamento, <mark>onde arde</mark>?',
    options: [['coxa', '🔥', 'Na frente da coxa'], ['joelho', '🦿', 'No joelho'], ['poucobumbum', '🍑', 'Um pouquinho no bumbum'], ['naofaco', '🙅‍♀️', 'Não faço agachamento']] },

  /* ---------- 6. ONDE INCOMODA ---------- */
  { id: 'formato', type: 'single', q: 'Qual formato é mais parecido com o <mark>seu bumbum hoje</mark>?', lock: '🔒 Responda o teste e receba o seu ritual de 21 dias no seu nome',
    options: [['caido', '⬇️', 'Caído', '/assets/img/quiz/formato-caido.webp'], ['achatado', '➖', 'Achatado / reto', '/assets/img/quiz/formato-achatado.webp'], ['quadrado', '⬜', '"Quadrado"', '/assets/img/quiz/formato-quadrado.webp'], ['semvolume', '🫥', 'Sem volume nenhum', '/assets/img/quiz/formato-semvolume.webp']] },
  { id: 'calca', type: 'single', q: 'E na calça jeans ou na legging?',
    options: [['sobra', '👖', 'Sobra tecido atrás'], ['semforma', '😕', 'Fica sem forma nenhuma'], ['evito', '🙈', 'Evito roupa justa'], ['blusa', '👚', 'Uso blusa comprida pra esconder']] },
  { id: 'biquini', type: 'single', q: 'E de biquíni?', photo: '/assets/img/quiz/canga.webp', imgLabel: 'Mulher de costas na praia com canga amarrada',
    options: [['naouso', '🚫', 'Nem uso mais'], ['canga', '🏖️', 'Só com a canga amarrada'], ['vergonha', '😳', 'Uso, mas morro de vergonha'], ['short', '🩳', 'Coloco um shortinho por cima']] },

  /* ---------- 6b. AUTOTESTE: a prova sai do corpo dela (Ouro VTurb, Copy 8: prova testável na hora) ---------- */
  { id: 'aperta', type: 'single', q: 'Faz agora, sentada mesmo: <mark>aperta só o bumbum</mark>, sem mexer a coxa.', sub: 'Leva 3 segundos. Põe a mão atrás pra sentir. O que aconteceu?',
    options: [['coxa', '🦵', 'A coxa apertou junto'], ['fraco', '😕', 'Senti, mas bem fraquinho'], ['demorou', '⏳', 'Demorou pra eu sentir'], ['nada', '🫥', 'Quase não senti nada']],
    after: 'Guarda essa resposta. Na próxima tela você entende o que ela quer dizer.' },

  /* ---------- 7. QUEBRA EMOCIONAL ---------- */
  { id: 'quebra', type: 'info', html: r => `<div class="info-ico">😴</div>
      <h2>{nome}, seu bumbum <mark>não sumiu</mark>.<br>Ele está <span class="red">DORMINDO.</span></h2>
      ${r.aperta ? `<p>No teste, ${LABELS.aperta[r.aperta]}. É o sinal: <b>o comando do cérebro não chega nele.</b></p>` : ''}
      <p>São <b>{horasTxt}</b> sentada por dia, com ele esmagado e parado. Ele <b>desligou</b>.</p>
      <p>${r.treina === 'nao' ? 'Aí, na escada e na cadeira, quem atende é a <b>coxa</b>. Por isso ela cresce e o bumbum some.' : 'Aí, no agachamento, quem atende é a <b>coxa</b>. Quanto mais você treinou, mais ela roubou. <b>Não foi falta de esforço.</b>'}</p>
      <p><b>A canga amarrada, a blusa puxada, a luz apagada:</b> não era o seu corpo. Era um músculo dormindo.</p>
      <div class="analogy">Ele virou o <b>funcionário que dorme no expediente</b>, e a coxa faz o trabalho dele.</div>`, cta: 'Faz todo sentido. Continuar' },

  /* ---------- 7b. PROVA (só aparece se sobrar foto inédita p/ este lugar: ver provas.js) ---------- */
  { id: 'prova', type: 'info', cond: () => provasDe('prova').length > 0, html: r => `
      <h2>{nome}, é isso que acontece quando o bumbum <mark>ACORDA</mark></h2>
      <p>Mesma mulher. Mesmo quarto. <b>Bumbum acordado.</b> Não é genética: é músculo que voltou a trabalhar.</p>
      ${provasStrip({ place: 'prova', badge: true })}`, cta: 'Eu quero isso. Continuar' },

  /* ---------- 8. PROBLEMA E IMPACTO ---------- */
  { id: 'evita', type: 'multi', q: 'O que você já deixou de fazer por vergonha do bumbum?', sub: 'Pode marcar mais de uma. Ninguém vai ver.',
    options: [['praia', '🏖️', 'Tirar a canga na praia'], ['academia', '🏋️‍♀️', 'Treinar no meio da academia'], ['roupa', '👗', 'Usar roupa justa / vestido'], ['foto', '📸', 'Tirar foto de costas'], ['luz', '💡', 'Ficar com a luz acesa'], ['escada', '🪜', 'Subir a escada na frente']] },
  { id: 'ouviu', type: 'single', q: 'Alguém já comentou sobre o seu bumbum?',
    options: [['piada', '😬', 'Já fizeram piada ("tábua", "reta"…)'], ['familia', '🍽️', 'Ouvi no almoço de família'], ['olhar', '👀', 'Ninguém fala, mas sinto o olhar'], ['eu', '🪞', 'Eu mesma me cobro no espelho']] },
  { id: 'tentou', type: 'multi', q: 'O que você já tentou pra resolver?', sub: 'Selecione todas.',
    options: [['academia', '🏋️‍♀️', 'Academia'], ['agachamento', '🦵', 'Agachamento todo dia'], ['creme', '🧴', 'Creme / massagem'], ['youtube', '📱', 'Treino de YouTube'], ['clinica', '💉', 'Procedimento de clínica'], ['nada', '🤷‍♀️', 'Ainda não tentei nada']], exclusive: 'nada' },
  { id: 'gasto', type: 'info', html: () => `<div class="info-ico">💸</div>
      <h2>Quanto custa continuar <mark>tentando do jeito errado</mark>?</h2>
      <div class="anchor-list">
        <div><span>🏋️‍♀️ Academia</span><b class="pend-inline" data-pend="17">${brl(A.academiaMes)}/mês</b></div>
        <div><span>🧴 Creme pra bumbum</span><b class="pend-inline" data-pend="17">${brl(A.creme)}</b></div>
        <div><span>💉 Procedimento de clínica</span><b class="pend-inline" data-pend="17">${brl(A.clinica)}</b></div>
      </div>
      <p>E o bumbum <b>continua dormindo</b>, porque nenhum deles acorda o músculo.</p>
      <p class="big">7 minutos na cama, antes de levantar: <b class="green">sem academia, sem creme, sem dieta.</b></p>`, cta: 'Quero saber como' },

  /* ---------- 8b. COMO: mecanismo da solução (por que deitada, por que de manhã, por que 7 min bastam) ---------- */
  { id: 'como', type: 'info', html: () => `<div class="info-ico">🛏️</div>
      <h2>Por que <mark>7 minutos deitada</mark> fazem o que o agachamento não fez</h2>
      <p>Tem mulher que nunca pisou numa academia e tem mais bumbum que quem agacha toda semana. <b>Não é carga. É comando.</b></p>
      <div class="analogy">Bumbum dormindo é lâmpada com fio solto: trocar por uma mais forte não acende. Treinar mais pesado também não. <b>Tem que religar o fio.</b></div>
      <p><b>Deitada, a coxa fica de fora.</b> Em pé, ela sempre ganha: é mais forte e chega primeiro. Deitada, de joelho dobrado, não tem como roubar. O comando vai direto pro bumbum.</p>`, cta: 'E por que antes de levantar?' },
  { id: 'como2', type: 'info', html: () => `<div class="info-ico">⏰</div>
      <h2>Os 7 minutos são o <mark>despertador</mark>. Quem treina é o seu dia.</h2>
      <p><b>Antes de levantar, ele liga pro dia inteiro.</b> O primeiro comando do dia é o caminho que o corpo repete até a noite. Ligado cedo, ele trabalha em cada degrau e cada vez que você levanta da cadeira.</p>
      <div class="analogy">É trilha no mato: passou uma vez, a grama volta. Passou todo dia, vira estrada. <b>Em 21 dias ele trabalha sem você pensar.</b></div>`, cta: 'Agora faz sentido. Continuar' },

  /* ---------- 9. OBJEÇÕES ---------- */
  { id: 'obj_agacha', type: 'single', cond: r => r.treina !== 'nao', q: '“Mas eu já faço agachamento…”', sub: 'Qual é a sua?',
    options: [['coxa', '😤', 'Faço, e só a coxa cresce'], ['asvezes', '🙃', 'Faço de vez em quando'], ['parei', '😮‍💨', 'Parei porque não via resultado'], ['nunca', '🆕', 'Nunca fiz direito']] },
  { id: 'tempo', type: 'single', q: 'Quanto tempo livre você tem por dia, de verdade?',
    options: [['zero', '⏳', 'Quase nenhum'], ['15', '⏱️', 'Uns 15 minutos'], ['30', '🕐', 'Uns 30 minutos'], ['1h', '🕒', '1 hora ou mais']], after: 'Perfeito: o ritual leva <b>7 minutos</b>, <b>antes de levantar da cama</b>. O resto do dia, quem treina é a sua rotina. Não precisa de tempo extra.' },

  /* ---------- 10. ROTINA ---------- */
  { id: 'acorda', type: 'single', q: 'Que horas você costuma acordar?',
    options: [['<6', '🌙', 'Antes das 6h'], ['6-7', '🌅', 'Entre 6h e 7h'], ['7-8', '☀️', 'Entre 7h e 8h'], ['8+', '😴', 'Depois das 8h']] },
  { id: 'antes', type: 'single', q: 'E antes de levantar, você…',
    options: [['susto', '⏰', 'Levanto no susto'], ['celular', '📱', 'Fico uns minutos no celular'], ['enrolo', '🛌', 'Enrolo uns 10 minutos'], ['depende', '🔄', 'Depende do dia']] },

  /* ---------- desejo + previsão ---------- */
  { id: 'desejo', type: 'multi', q: 'O que você quer <mark>primeiro</mark>?', sub: 'Selecione todas.',
    options: [['canga', '👙', 'Tirar a canga no Carnaval'], ['jeans', '👖', 'Jeans e legging sem sobrar atrás'], ['academia', '💪', 'Treinar sem vergonha'], ['luz', '💡', 'Luz acesa, sem desculpa'], ['foto', '📸', 'Foto de costas sem apagar'], ['bonita', '✨', 'Me sentir bonita de novo']] },
  { id: 'previsao', type: 'timeline' },

  /* ---------- 11. PRÉ-PITCH ---------- */
  /* ---------- 12b. PROVA 2 antes do compromisso (fotos 4–6; sem elas, repete as primeiras) ---------- */
  { id: 'prova2', type: 'info', cond: () => provasDe('prova2').length > 0, html: r => `
      <h2>Daqui a 21 dias, {nome}, <mark>pode ser você</mark></h2>
      <p>${dores(r)[0].quiz}</p>
      ${provasStrip({ place: 'prova2', badge: true })}`, cta: 'Quero ser a próxima →' },
  { id: 'topa', type: 'single', q: '{nome}, você topa <mark>7 minutos na cama</mark>, antes de levantar?', sub: 'Pra liberar o seu ritual, preciso saber:', lock: '✅🔓 Seu ritual está pronto e prestes a ser liberado!',
    options: [['amanha', '😍', 'Topo! Começo amanhã cedo'], ['hoje', '🤩', 'Topo, quero começar hoje'], ['duvida', '🙂', 'Topo, mas ainda tenho dúvidas']] },

  /* ---------- Captura (braço 'quiz' do A/B): nome + WhatsApp obrigatórios antes do resultado ---------- */
  { id: 'whatsapp', type: 'whatsapp', cond: () => getCaptura() === 'quiz' && !contato().phone },

  /* ---------- 12. MONTANDO O RITUAL ---------- */
  { id: 'loading', type: 'loading' },
];

/* rótulos legíveis p/ personalização */
export const LABELS = {
  horas: { '<4': 'menos de 4 horas', '4-6': 'de 4 a 6 horas', '6-8': 'de 6 a 8 horas', '8+': 'mais de 8 horas' },
  escada: { coxa: 'vê só a coxa aparecer e o bumbum sumir na calça', igual: 'vê a calça sobrando atrás, sem forma', nada: 'não vê volume nenhum atrás', nunca: 'nunca reparou como o bumbum aparece na calça' },
  formato: { caido: 'caído', achatado: 'achatado', quadrado: '"quadrado"', semvolume: 'sem volume' },
  aperta: { coxa: 'a coxa apertou junto', fraco: 'ele respondeu bem fraquinho', demorou: 'ele demorou pra responder', nada: 'ele quase não respondeu' },
};
