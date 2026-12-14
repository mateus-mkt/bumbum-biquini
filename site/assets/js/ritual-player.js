/* Player guiado do ritual: tela cheia, contagem por passo, vídeo do movimento (IA, 3D, em loop), voz pré-gravada, bip,
   vibração e tela sempre acesa. Sem voz do navegador (speechSynthesis) e sem boneco: se faltar o vídeo ou o áudio, o passo
   segue só com texto e contagem. ?speed=N acelera o relógio (testes, sem som). */
import { RITUAL, CLIPS, PREP, semana, INTENSIDADE, ENCERRAMENTO } from './ritual-data.js';
import { AUDIO } from './ritual-audio-map.js';
import { store } from './attribution.js';

const SPEED = Math.max(1, +new URLSearchParams(location.search).get('speed') || 1);
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const AUDIO_DIR = '/assets/audio/ritual/';
/* WAV vazio: tocado dentro do clique que abre o ritual para o iPhone liberar o áudio dos passos seguintes */
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

const prepLen = p => Math.max(PREP, (AUDIO[p.fala]?.d || 0) + 0.8);   // dá tempo da instrutora terminar de falar
const cycleSec = (p, sem) => p.ritmo(sem).reduce((s, r) => s + r[1], 0);

export function openRitual({ day = 1, onComplete, onClose, track = () => {} } = {}) {
  const sem = semana(day);
  const TOTAL = RITUAL.reduce((s, p) => s + prepLen(p) + p.work, 0);
  let muted = !!store.get('eb_mute');
  let i = 0, phase = 'prep', t = 0, paused = false, beat = 0, beatT = 0, lastCount = -1, done = false, lock = null;
  const audio = (() => { try { return new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } })();
  try { audio && audio.resume(); } catch (e) { /* ok */ }

  /* voz: um <audio> só, reaproveitado (o iOS só deixa tocar depois de um toque do usuário nesse mesmo elemento) */
  const voz = new Audio();
  voz.preload = 'auto';
  try { voz.src = SILENCE; voz.play().catch(() => {}); } catch (e) { /* ok */ }
  const say = (txt, force = false) => {
    const a = AUDIO[txt];
    if (muted || SPEED > 1 || !a) return;
    try {
      if (!force && !voz.paused && !voz.ended) return;   // não corta a fala que está tocando
      voz.src = AUDIO_DIR + a.f;
      voz.currentTime = 0;
      voz.play().catch(() => {});
    } catch (e) { /* sem voz: segue com texto */ }
  };
  const warm = () => Object.values(AUDIO).forEach(a => fetch(AUDIO_DIR + a.f).catch(() => {}));   // deixa os áudios no cache antes dos passos
  const beep = (f = 880, d = 0.14) => {
    if (muted || !audio || SPEED > 1) return;
    try {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = f; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(0.18, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d);
      o.start(); o.stop(audio.currentTime + d);
    } catch (e) { /* ok */ }
  };
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* ok */ } };
  const wake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch (e) { lock = null; } };

  const el = document.createElement('div');
  el.className = 'rplayer';
  el.innerHTML = `
    <div class="rp-top">
      <button class="rp-x" aria-label="Fechar">✕</button>
      <div class="rp-prog"><i></i></div>
      <span class="rp-left">${fmt(TOTAL)}</span>
      <span class="rp-pct">0%</span>
    </div>
    <div class="rp-stage"><div class="rp-art"></div><div class="rp-phase"></div></div>
    <div class="rp-info">
      <div class="rp-count"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="rp-ring-bg"/><circle cx="60" cy="60" r="52" class="rp-ring"/></svg><b class="rp-sec">0</b></div>
      <div class="rp-txt"><small class="rp-step"></small><h2 class="rp-name"></h2><p class="rp-beat"></p></div>
    </div>
    <p class="rp-como"></p>
    <details class="rp-tec"><summary>Não sentiu no bumbum?</summary><p></p></details>
    <div class="rp-ctrl">
      <button class="rp-prev" aria-label="Voltar passo">⏮</button>
      <button class="rp-play" aria-label="Pausar">⏸</button>
      <button class="rp-next" aria-label="Pular passo">⏭</button>
      <button class="rp-mute" aria-label="Som">${muted ? '🔇' : '🔊'}</button>
    </div>`;
  document.body.appendChild(el);
  document.body.classList.add('rp-open');
  const q = s => el.querySelector(s);
  const ring = q('.rp-ring'), C = 2 * Math.PI * 52;
  ring.style.strokeDasharray = C;

  /* vídeo do passo: loop mudo; a velocidade acompanha o ritmo da semana (reps do clipe × ciclo falado) */
  let vid = null;
  function showArt(p) {
    const c = CLIPS[p.clip];
    const art = q('.rp-art');
    art.innerHTML = '';
    vid = null;
    q('.rp-stage').classList.toggle('no-art', !c);
    if (!c) return;
    const v = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto';
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    v.setAttribute('aria-label', `Demonstração: ${p.nome}`);
    if (p.flip) v.style.transform = 'scaleX(-1)';
    v.addEventListener('error', () => { q('.rp-stage').classList.add('no-art'); v.remove(); vid = null; });
    v.src = c.src;
    art.appendChild(v);
    const natural = c.dur / c.reps;                       // segundos por repetição no clipe
    v.defaultPlaybackRate = v.playbackRate = Math.min(1.25, Math.max(0.5, natural / cycleSec(p, sem)));
    vid = v;
    if (!paused) v.play().catch(() => {});
  }
  function showStep() {
    const p = RITUAL[i];
    showArt(p);
    q('.rp-step').textContent = `PASSO ${i + 1} DE ${RITUAL.length} · ${INTENSIDADE[sem].t.split(' · ')[1].toUpperCase()}`;
    q('.rp-name').textContent = p.nome;
    q('.rp-como').textContent = p.como;
    q('.rp-tec p').textContent = p.tecnica;
    q('.rp-tec').open = false;
    el.dataset.step = p.id;
  }
  function enter(newPhase) {
    phase = newPhase; t = 0; beat = 0; beatT = 0; lastCount = -1;
    const p = RITUAL[i];
    el.dataset.phase = phase;
    if (phase === 'prep') {
      showStep();
      q('.rp-phase').textContent = 'SE POSICIONA';
      q('.rp-beat').textContent = p.cue;
      beep(660);
      say(p.fala, true);
    } else {
      q('.rp-phase').textContent = 'VAI!';
      beep(990, 0.22); buzz(120);
      const r = p.ritmo(sem);
      q('.rp-beat').textContent = r[0][0];
      say(r[0][0]);
    }
  }
  const dur = () => (phase === 'prep' ? prepLen(RITUAL[i]) : RITUAL[i].work);
  const elapsedTotal = () => RITUAL.slice(0, i).reduce((s, p) => s + prepLen(p) + p.work, 0) + (phase === 'work' ? prepLen(RITUAL[i]) : 0) + t;

  function tick(dt) {
    if (paused || done) return;
    t += dt;
    const d = dur();
    const left = Math.max(0, d - t);
    q('.rp-sec').textContent = Math.ceil(left);
    ring.style.strokeDashoffset = C * Math.min(1, t / d);
    const tot = elapsedTotal();
    q('.rp-prog i').style.width = Math.min(100, (tot / TOTAL) * 100) + '%';
    q('.rp-left').textContent = fmt(Math.max(0, TOTAL - tot));
    q('.rp-pct').textContent = Math.min(100, Math.round((tot / TOTAL) * 100)) + '%';
    if (phase === 'work') {
      const r = RITUAL[i].ritmo(sem);
      beatT += dt;
      if (beatT >= r[beat % r.length][1]) {
        beatT = 0; beat++;
        const txt = r[beat % r.length][0];
        q('.rp-beat').textContent = txt;
        say(txt);
      }
      const c = Math.ceil(left);
      if (c <= 3 && c >= 1 && c !== lastCount) { lastCount = c; beep(520, 0.08); }
    }
    if (t >= d) {
      if (phase === 'prep') enter('work');
      else next(true);
    }
  }
  function next(natural = false) {
    if (phase === 'prep' && !natural) { enter('work'); return; }
    track('ritual_step', { step: RITUAL[i].id, n: i + 1, skipped: !natural });
    if (i < RITUAL.length - 1) { i++; enter('prep'); } else finish();
  }
  function prev() { if (t > 2 || i === 0) enter('prep'); else { i--; enter('prep'); } }

  let last = performance.now();
  let iv = null;

  function finish() {
    done = true; clearInterval(iv);
    beep(990, 0.3); setTimeout(() => beep(1320, 0.4), 250); buzz([100, 60, 200]);
    setTimeout(() => say(ENCERRAMENTO, true), 600);
    close(true);
    onComplete && onComplete();
  }
  function close(completed = false) {
    clearInterval(iv);
    if (!completed) { try { voz.pause(); } catch (e) { /* ok */ } }   // ao concluir, a frase final termina de tocar
    try { vid && vid.pause(); } catch (e) { /* ok */ }
    try { lock && lock.release(); } catch (e) { /* ok */ }
    el.remove();
    document.body.classList.remove('rp-open');
    if (!completed) { try { audio && audio.close(); } catch (e) { /* ok */ } track('ritual_abandon', { step: RITUAL[i].id, n: i + 1, day }); onClose && onClose(); }
  }

  /* confirmação ao sair (modelo do app irmão): "Tem certeza que quer sair? O dia não conta como concluído." */
  let inIntro = false;
  const confirmExit = () => {
    if (done) return;
    const was = paused;
    if (!inIntro && !was) q('.rp-play').click();
    const o = document.createElement('div');
    o.className = 'rp-confirm';
    o.innerHTML = `<div><p>Tem certeza que quer sair? O dia não conta como concluído.</p>
      <button class="sair" data-leave>Sair</button><button class="cont" data-stay>Continuar</button></div>`;
    el.appendChild(o);
    o.querySelector('[data-stay]').onclick = () => { o.remove(); if (!inIntro && !was) q('.rp-play').click(); track('ritual_exit_cancel', { step: RITUAL[i].id }); };
    o.querySelector('[data-leave]').onclick = () => { o.remove(); close(false); };
  };
  q('.rp-x').onclick = confirmExit;
  q('.rp-next').onclick = () => next(false);
  q('.rp-prev').onclick = prev;
  q('.rp-play').onclick = () => {
    paused = !paused;
    q('.rp-play').textContent = paused ? '▶' : '⏸';
    el.classList.toggle('paused', paused);
    if (paused) { try { voz.pause(); vid && vid.pause(); } catch (e) { /* ok */ } } else { last = performance.now(); try { vid && vid.play().catch(() => {}); } catch (e) { /* ok */ } }
    track(paused ? 'ritual_pause' : 'ritual_resume', { step: RITUAL[i].id });
  };
  q('.rp-mute').onclick = () => {
    muted = !muted; store.set('eb_mute', muted);
    q('.rp-mute').textContent = muted ? '🔇' : '🔊';
    if (muted) { try { voz.pause(); } catch (e) { /* ok */ } }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !done) wake(); });

  /* tela de abertura: lista dos movimentos; o ritual só começa no toque (também libera áudio no iPhone) */
  const startReal = () => {
    wake();
    if (!muted && SPEED === 1) warm();
    enter('prep');
  };
  const intro = document.createElement('div');
  intro.className = 'rp-intro';
  inIntro = true;
  intro.innerHTML = `<div class="pi-bar"><button class="pi-x" aria-label="Fechar">✕</button><b>Ritual de hoje</b><button class="pi-vol" aria-label="Som">${muted ? '🔇' : '🔊'}</button></div>
    <div class="pi-body"><small>PRONTA PRA COMEÇAR · DIA ${day}</small><h1>Ritual de ${Math.round(TOTAL / 60)} minutos</h1>
    <p>Vou te guiar movimento por movimento. A voz avisa cada troca e o intervalo entre eles é automático.</p>
    <div class="pi-stats"><div><b>${Math.round(TOTAL / 60)}</b><small>MINUTOS</small></div><div><b>${RITUAL.length}</b><small>MOVIMENTOS</small></div><div><b>${PREP}s</b><small>PREPARO</small></div></div>
    <ol class="pi-list">${RITUAL.map((p, n) => `<li><i>${n + 1}</i>${CLIPS[p.clip] ? `<video src="${CLIPS[p.clip].src}#t=0.4" muted playsinline preload="metadata" ${p.flip ? 'style="transform:scaleX(-1)"' : ''}></video>` : ''}<span>${p.nome}</span></li>`).join('')}</ol>
    <button class="pi-go" data-go><svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>Começar</button></div>`;
  el.appendChild(intro);
  paused = true;
  intro.querySelector('.pi-x').onclick = confirmExit;
  intro.querySelector('.pi-vol').onclick = e => { muted = !muted; store.set('eb_mute', muted); e.currentTarget.textContent = muted ? '🔇' : '🔊'; q('.rp-mute').textContent = muted ? '🔇' : '🔊'; };
  intro.querySelector('[data-go]').onclick = () => { intro.remove(); inIntro = false; paused = false; last = performance.now(); iv = setInterval(() => { const now = performance.now(); tick(((now - last) / 1000) * SPEED); last = now; }, 100); startReal(); };
  track('ritual_start', { day, semana: sem, speed: SPEED, voz: Object.keys(AUDIO).length > 0, video: RITUAL.some(p => !!CLIPS[p.clip]) });
  return { close };
}
