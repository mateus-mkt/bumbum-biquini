/* Engine do quiz: renderiza SCREENS, salva respostas, rastreia cada passo. */
import { dores } from './dor.js';
import { indice } from './indice.js';
import { provasStrip, alunasLine, provaCapa } from './provas.js';
import { CONFIG, ANGLES } from './config.js';
import { epoca } from './epoca.js';
import { SCREENS, LABELS } from './quiz-data.js';
import { initTracking, track } from './track.js';
import { getAngle } from './ab.js';
import { armBackRedirect, disarmBackRedirect } from './backredirect.js';
import { mountPlayer } from './player.js';
import { decorate } from './attribution.js';
import { $, applyFlags } from './ui.js';
import { mascara, foneOk, fone55, digitos, salvarContato, enviarLead } from './captura.js';

const FAST = new URLSearchParams(location.search).has('fast');
const KEY = 'eb_quiz';
const S = load();
let idx = 0;

function load() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') || fresh(); } catch (e) { return fresh(); }
}
function fresh() { return { nome: '', r: {}, started: null, completed: null }; }
function save() { localStorage.setItem(KEY, JSON.stringify(S)); }

const visible = () => SCREENS.filter(s => !s.cond || s.cond(S.r));
const nm = () => (S.nome || CONFIG.quiz.nameFallback).split(' ')[0];
const fill = t => (t || '')
  .replace(/\{nome\}/g, esc(nm()))
  .replace(/\{horasTxt\}/g, LABELS.horas[S.r.horas] || 'horas demais')
  .replace(/\{acordaTxt\}/g, LABELS.acorda[S.r.acorda] || 'a hora que você acorda');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* Comentários estilo Instagram na capa (PENDENTE #44). SÓ comentários reais e autorizados, em CONFIG.comentarios:
   [{ user, text, time, likes, replies: [{ user, text, time, likes, owner }] }]. Vazio = caixa marcada como pendente. */
function comentarios() {
  const L = CONFIG.comentarios || [];
  if (!L.length) return '';   // PENDENTE #44: sem comentários reais, o bloco não aparece
  const one = (c, sub) => `<div class="ig-c${sub ? ' ig-sub' : ''}"><span class="ig-av${c.owner ? ' ig-own' : ''}">${esc((c.user || '?').charAt(0).toUpperCase())}</span><div class="ig-b"><div><b>${esc(c.user)}</b> <span>${esc(c.text)}</span></div><small>${esc(c.time || '')}${c.likes ? ` · ${c.likes} curtida${c.likes > 1 ? 's' : ''}` : ''}</small></div></div>${(c.replies || []).map(r => one(r, true)).join('')}`;
  return `<div class="ig-comments"><p class="ig-h"><b>${L.length} comentários</b> · veja o que estão dizendo</p>${L.map(c => one(c)).join('')}</div>`;
}

const root = $('#quiz');
const bar = $('#progress i');

function go(i) {
  const list = visible();
  idx = Math.max(0, Math.min(i, list.length - 1));
  const s = list[idx];
  bar.style.width = Math.round(idx / (list.length - 1) * 100) + '%';
  $('#progress').classList.toggle('hidden', s.type === 'cover');
  root.innerHTML = '';
  root.className = 'screen t-' + s.type;
  delete root.dataset.locked;   // trava anti-duplo-clique é por tela
  RENDER[s.type](s);
  window.scrollTo(0, 0);
  fitScreen();
  if (s.type !== 'cover') track('quiz_step_view', { step: idx, id: s.id, total: list.length });
  if (s.track) track(s.track, { id: s.id, triagem: S.r.triagem, filhos: S.r.filhos });
}
function next() { go(idx + 1); }

/* Toda tela cabe no celular sem rolar: se passar da altura, aperta espaços (tight) e, se ainda passar, fontes e imagens (tighter).
   Vídeo do quiz: o player ocupa só o que sobra acima do botão. Refaz quando imagem/fonte carrega ou a tela muda (resposta, aviso). */
/* sobra = quanto o último elemento da tela passa do fim da tela visível */
const sobra = () => { let b = 0; root.querySelectorAll('*').forEach(e => { if (e.offsetParent !== null) b = Math.max(b, e.getBoundingClientRect().bottom); }); return Math.ceil(b + 6 - innerHeight); };
function fitVideo() {
  const box = root.querySelector('#pl .native-player, #pl .mock-player'), btn = root.querySelector('#cont');
  if (!box || !btn) return;
  box.style.maxHeight = 'none';
  const top = box.getBoundingClientRect().top + scrollY;
  const h = Math.max(220, innerHeight - top - btn.offsetHeight - 26);
  box.style.width = `min(100%, ${Math.round(h * 9 / 16)}px)`;
}
let fitting = false;
function fitScreen() {
  if (fitting) return; fitting = true;
  root.classList.remove('tight', 'tighter');
  fitVideo();
  if (sobra() > 1) root.classList.add('tight');
  if (sobra() > 1) root.classList.add('tighter');
  fitVideo();
  fitting = false;
}
let fitT = 0;
const refit = () => { clearTimeout(fitT); fitT = setTimeout(fitScreen, 60); };
new MutationObserver(refit).observe(root, { childList: true, subtree: true });
if ('ResizeObserver' in window) new ResizeObserver(refit).observe(root);   // imagem carregou, aviso apareceu: a altura mudou
root.addEventListener('load', refit, true);
addEventListener('resize', refit);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
/* ilustração de época nas laterais do cabeçalho, em todas as telas do quiz, só dentro da janela da época (epoca.js).
   Não muda nada do cabeçalho (logo e barra de progresso) nem a altura. Fora de época (PADRAO, faixa vazia): cabeçalho de sempre. */
const QHEAD = document.querySelector('.qhead'), FAIXA = epoca().faixa;
if (FAIXA) { QHEAD.style.setProperty('--ep-l', `url(/assets/img/epoca/${FAIXA}-l.webp)`); QHEAD.style.setProperty('--ep-r', `url(/assets/img/epoca/${FAIXA}-r.webp)`); QHEAD.classList.add('ep-faixa'); }


function answer(s, value) {
  S.r[s.id] = value; save();
  track('quiz_answer', { step: idx, id: s.id, value });
}

/* ---------------- renderizadores ---------------- */
const RENDER = {
  cover() {
    const a = ANGLES[getAngle()] || ANGLES.paradoxo;
    const pills = `<div class="pills">${(a.p || []).map(x => `<span>✓ ${x}</span>`).join('')}</div>`;
    const proof = provaCapa();
    root.innerHTML = proof ? `
      <div class="cover has-proof">
        <h1 class="center cover-h">${a.h}</h1>
        <p class="center lead">${a.s}</p>
        ${proof}
        <p class="center test-cta">👇 <b>Teste do Bumbum Adormecido</b> · 3 minutos</p>
        <button class="btn pulse" id="start">Fazer meu teste grátis →</button>
        ${pills}
        <p class="ticks center small">✓ 3 minutos · ✓ Resultado na hora · ✓ 100% gratuito</p>
        <p class="center once">⚠️ Este teste é programado para ser feito <b>uma única vez</b> por pessoa.</p>
        ${comentarios()}
      </div>` : `
      <div class="cover">
        <h1 class="center cover-h">${a.h}</h1>
        <p class="center lead">${a.s}</p>
        ${pills}
        <p class="center test-cta">👇 Faça o <b>Teste do Bumbum Adormecido</b> e descubra em 3 minutos se o seu bumbum está dormindo</p>
        <div class="pend pend-box cover-img sensitive" data-pend="13"><span class="pend-tag">PENDENTE #13 — imagem da etapa 1 (ângulo: ${esc(getAngle())})</span>imagem 4:3 · cena do dia a dia do ângulo (sem close)</div>
        <button class="btn pulse" id="start">Fazer meu teste grátis →</button>
        <p class="ticks center small">✓ 3 minutos · ✓ Resultado na hora · ✓ 100% gratuito</p>
        ${alunasLine() || `<p class="center small pend-inline" data-pend="8">[contador de alunas aparece aqui quando houver número real]</p>`}
        <p class="center once">⚠️ Este teste é programado para ser feito <b>uma única vez</b> por pessoa.</p>
        ${comentarios()}
      </div>`;
    $('#start').onclick = () => {
      S.started = S.started || new Date().toISOString(); save();
      track('quiz_start', { angle: getAngle() });
      SCREENS.filter(x => x.photo).forEach(x => { const i = new Image(); i.src = x.photo; });   // pré-carrega fotos das perguntas
      armBackRedirect('quiz', onBackQuiz);
      next();
    };
  },

  single(s) {
    const grid = s.options.some(o => o[3]);   // 4º item = imagem: opções viram fotos clicáveis (grade 2×2)
    const btn = ([v, e, l, im]) => im
      ? `<button class="opt has-img" data-v="${v}"><img src="${im}" alt="${esc(l)}" width="420" height="420" decoding="async"></button>`
      : `<button class="opt" data-v="${v}"><span class="e">${e}</span><span>${l}</span></button>`;
    root.innerHTML = head(s) + img(s) + `<div class="opts${grid ? ' grid' : ''}">${s.options.map(btn).join('')}</div><div class="after hidden"></div>`;
    root.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      if (root.dataset.locked) return; root.dataset.locked = 1;
      b.classList.add('sel'); answer(s, b.dataset.v);
      if (s.after) { const a = $('.after', root); a.innerHTML = fill(s.after); a.classList.remove('hidden'); setTimeout(next, FAST ? 200 : 1800); }
      else setTimeout(next, FAST ? 60 : 320);
    });
  },

  multi(s) {
    const sel = new Set(S.r[s.id] || []);
    root.innerHTML = head(s) + `<div class="opts">${s.options.map(([v, e, l]) => `<button class="opt multi${sel.has(v) ? ' sel' : ''}" data-v="${v}"><span class="e">${e}</span><span>${l}</span><i class="box"></i></button>`).join('')}</div>
      <button class="btn" id="cont" ${sel.size ? '' : 'disabled'}>Continuar</button>`;
    const cont = $('#cont');
    root.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      const v = b.dataset.v;
      if (sel.has(v)) sel.delete(v); else {
        if (s.exclusive === v) sel.clear(); else sel.delete(s.exclusive);
        sel.add(v);
      }
      root.querySelectorAll('.opt').forEach(o => o.classList.toggle('sel', sel.has(o.dataset.v)));
      cont.disabled = !sel.size;
    });
    cont.onclick = () => { answer(s, [...sel]); next(); };
  },

  info(s) {
    root.innerHTML = `<div class="info">${fill(s.html(S.r))}</div><button class="btn" id="cont">${s.cta || 'Continuar'}</button>${s.below ? fill(s.below(S.r)) : ''}`;
    $('#cont').onclick = next;
  },

  name(s) {
    root.innerHTML = head(s) + `<input id="nm" class="inp" autocomplete="given-name" placeholder="Seu primeiro nome" maxlength="40" value="${esc(S.nome)}"><button class="btn" id="cont">Continuar</button>`;
    const i = $('#nm'); i.focus();
    const go2 = () => { S.nome = i.value.trim().slice(0, 40); save(); track('quiz_answer', { step: idx, id: 'nome', value: S.nome ? 'preenchido' : 'vazio' }); next(); };
    $('#cont').onclick = go2;
    i.onkeydown = e => { if (e.key === 'Enter') go2(); };
  },

  video(s) {
    /* autoplay, nada travado: o botão já vem liberado */
    root.innerHTML = head(s) + `<div id="pl"></div><button class="btn" id="cont">${s.cta}</button>`;
    mountPlayer($('#pl'), s.video, { label: s.label });
    $('#cont').onclick = next;
  },

  timeline() {
    const steps = [
      ['Dia 3', 'Você sente o bumbum <b>trabalhar pela primeira vez</b>, subindo a escada.'],
      ['Semana 1', 'A calça jeans começa a <b>vestir diferente atrás</b>.'],
      ['Semana 2', 'A legging e o short <b>param de sobrar</b> atrás.'],
      ['Dia 21', dores(S.r)[0].dia21],
    ];
    root.innerHTML = `<div class="info"><div class="eyebrow center">Previsão do seu ritual</div>
      <h2 class="center">{nome}, olha o que acontece quando o seu bumbum <mark>acorda</mark>:</h2>
      <svg class="curve" viewBox="0 0 320 150" aria-hidden="true">
        <defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#C4664A"/><stop offset="1" stop-color="#2F7A4A"/></linearGradient></defs>
        <path d="M10 130 C 90 125, 120 95, 170 70 S 270 22, 310 16" fill="none" stroke="url(#g)" stroke-width="6" stroke-linecap="round"/>
        <circle cx="10" cy="130" r="7" fill="#C4664A"/><circle cx="310" cy="16" r="9" fill="#2F7A4A"/>
        <text x="14" y="146" font-size="11" fill="#7A7570">hoje: adormecido</text><text x="232" y="40" font-size="11" fill="#2F7A4A" font-weight="700">dia 21 👙</text>
      </svg>
      <ol class="tl">${steps.map(([d, t]) => `<li><b>${d}</b><span>${t}</span></li>`).join('')}</ol></div>
      <button class="btn" id="cont">Quero isso pra mim</button>`.replace(/\{nome\}/g, esc(nm()));
    $('#cont').onclick = next;
  },

  /* braço 'quiz' do A/B de captura: nome (se ainda não deu) + WhatsApp, obrigatórios. Validação básica: só dígitos, 10–11 com DDD. */
  whatsapp() {
    const pedeNome = !S.nome;
    root.innerHTML = `<div class="info"><div class="info-ico">📲</div><h2>${pedeNome ? 'Seu resultado está pronto!' : '{nome}, seu resultado está pronto!'}</h2>
      <p>Vou te mandar <b>o seu resultado e o seu ritual pelo WhatsApp</b>, pra você não perder. Qual o seu número com DDD?</p></div>
      ${pedeNome ? '<input id="wa-nome" class="inp" autocomplete="given-name" placeholder="Seu primeiro nome" maxlength="40">' : ''}
      <input id="wa" class="inp" inputmode="tel" autocomplete="tel-national" placeholder="(11) 91234-5678" maxlength="22">
      <p class="cap-err" id="wa-err" aria-live="polite"></p>
      <button class="btn" id="cont">Ver o meu resultado →</button>`.replace(/\{nome\}/g, esc(pedeNome ? 'linda' : nm()));
    const i = $('#wa'), c = $('#cont'), err = $('#wa-err'), n = $('#wa-nome');
    mascara(i);
    track('capture_view', { where: 'quiz', pede_nome: pedeNome });
    (n || i).focus();
    c.onclick = () => {
      if (root.dataset.locked) return;
      if (n && !n.value.trim()) { err.textContent = 'Coloca o seu primeiro nome.'; n.classList.add('bad'); track('capture_invalid', { where: 'quiz', campos: ['nome'] }); return; }
      if (!foneOk(i.value)) {
        err.textContent = 'Confere o número: DDD + número, só os dígitos.'; i.classList.add('bad');
        track('capture_invalid', { where: 'quiz', campos: ['whatsapp'], digitos: digitos(i.value).length });
        return;
      }
      root.dataset.locked = 1;
      if (n) { S.nome = n.value.trim().slice(0, 40); }
      const phone = fone55(i.value);
      S.whatsapp = phone; save();
      salvarContato({ nome: S.nome, phone });
      enviarLead({ nome: S.nome, phone, source: 'quiz', respostas: S.r });
      track('capture_submit', { where: 'quiz' });
      next();
    };
    i.onkeydown = e => { if (e.key === 'Enter') c.click(); };
  },

  loading() {
    const r = S.r;
    const items = [
      `Analisando ${LABELS.horas[r.horas] || 'suas horas'} sentada por dia`,
      `Teste do aperto: ${LABELS.aperta[r.aperta] || 'resposta do bumbum'}`,
      `Bumbum ${LABELS.formato[r.formato] || 'adormecido'}: escolhendo os movimentos`,
      'Calculando o seu Índice de Bumbum Adormecido',
      `Encaixando 7 minutos ${LABELS.acorda[r.acorda] ? LABELS.acorda[r.acorda] + ', ' : ''}antes de você levantar`,
    ];
    root.innerHTML = `<div class="info center"><div class="spinner"></div><h2>Preparando o seu resultado, ${esc(nm())}…</h2>
      <ul class="load">${items.map(t => `<li>${t}</li>`).join('')}</ul><p class="small muted">Não feche esta página.</p></div>`;
    const lis = root.querySelectorAll('.load li');
    const step = FAST ? 120 : 900;
    lis.forEach((li, k) => setTimeout(() => li.classList.add('done'), step * (k + 1)));
    setTimeout(() => {
      S.completed = new Date().toISOString(); save();
      const ds = dores(S.r);
      // dor principal = base da personalização (oferta, recuperação). O nome vai só pro banco próprio (private), não pros analytics.
      const ix = indice(S.r);
      track('quiz_complete', { answers: S.r, has_name: !!S.nome, dor: ds[0].key, dores: ds.map(d => d.key), indice: ix.pct, indice_nivel: ix.nivel }, { private: S.nome ? { nome: S.nome } : undefined });
      disarmBackRedirect();
      location.href = decorate('/oferta/');
    }, step * (lis.length + 1.2));
  },
};

function head(s) { return `${s.lock ? `<p class="lock">${s.lock}</p>` : ''}<h2 class="q">${fill(s.q)}</h2>${s.sub ? `<p class="sub">${fill(s.sub)}</p>` : ''}`; }
function img(s) {
  if (s.photo) return `<img class="q-photo" src="${s.photo}" alt="${esc(s.imgLabel || '')}" width="720" height="540" decoding="async">`;
  return s.img ? `<div class="pend pend-box q-img sensitive" data-pend="${s.img}"><span class="pend-tag">PENDENTE #${s.img} — ${s.imgLabel}</span>${s.imgLabel}</div>` : '';
}

/* Saiu no meio → "Seu resultado está quase pronto" (sem desconto) */
function onBackQuiz() {
  if ($('#almost')) return;
  const m = document.createElement('div');
  m.className = 'modal'; m.id = 'almost';
  m.innerHTML = `<div class="card"><div class="info-ico">⏳</div><h2>Espera, ${esc(nm())}!</h2><p><b>Seu resultado está quase pronto.</b> Faltam poucas perguntas pra montar o seu ritual.</p>
    <button class="btn" id="stay">Terminar meu teste</button></div>`;
  document.body.appendChild(m);
  track('quiz_abandon_intercept', { step: idx });
  $('#stay').onclick = () => { m.remove(); track('quiz_abandon_recovered', { step: idx }); };
}

/* boot */
applyFlags();
initTracking('quiz', { angle: getAngle() });
const startAt = new URLSearchParams(location.search).get('step');
go(startAt ? +startAt : 0);
if (startAt) armBackRedirect('quiz', onBackQuiz);
