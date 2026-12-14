/* Player: vturb (quando há id) ou MOCK que simula o vídeo e emite os mesmos eventos.
   Eventos: vsl_play, vsl_pause, vsl_progress{pct}, vsl_pitch, vsl_end. */
import { CONFIG } from './config.js';
import { track } from './track.js';

const PEND = { vsl1: 1, vsl2: 2, popup: 41 };

export function mountPlayer(el, key, { onPitch, onPause, onPlay, onEnd, label = '' } = {}) {
  const v = CONFIG.videos[key];
  const fast = new URLSearchParams(location.search).has('fast');
  const state = { pitched: false, marks: new Set(), playing: false, t: 0 };
  const emit = (name, extra = {}) => track(name, { vsl: key, t: Math.round(state.t), ...extra });
  const tick = (t, dur) => {
    state.t = t;
    [25, 50, 75].forEach(p => { if (!state.marks.has(p) && t / dur * 100 >= p) { state.marks.add(p); emit('vsl_progress', { pct: p }); } });
    if (!state.pitched && t >= v.pitchSeconds) { state.pitched = true; emit('vsl_pitch'); onPitch && onPitch(); }
  };

  if (v.src && !fast) return mountNative(el, key, v, state, emit, tick, { onPause, onPlay, onEnd });   // vídeo próprio (?fast = QA/e2e, usa a simulação)
  if (v.vturbId && CONFIG.videos.vturbAccount) return mountVturb(el, key, v, state, emit, tick, { onPause, onPlay, onEnd });

  /* ---------- MOCK ---------- */
  const dur = v.mockSeconds;
  el.innerHTML = `
    <div class="mock-player pend" data-pend="${PEND[key] || 4}">
      <span class="pend-tag">PENDENTE #${PEND[key] || 4} — ${label || 'vídeo vturb'}</span>
      <button class="mp-play" aria-label="Assistir">▶</button>
      <div class="mp-msg">Clique para assistir</div>
      <div class="mp-bar"><i></i></div>
    </div>`;
  const box = el.querySelector('.mock-player');
  const bar = el.querySelector('.mp-bar i');
  const msg = el.querySelector('.mp-msg');
  let timer = null;
  const speed = fast ? 20 : 1;
  const play = () => {
    state.playing = true; box.classList.add('playing'); msg.textContent = 'reproduzindo (simulação)…';
    emit('vsl_play'); onPlay && onPlay();
    timer = setInterval(() => {
      if (!box.isConnected) { clearInterval(timer); state.playing = false; return; }   // saiu da tela
      const t = Math.min(dur, state.t + 0.25 * speed);
      bar.style.width = (t / dur * 100) + '%';
      tick(t, dur);
      if (t >= dur) { clearInterval(timer); state.playing = false; box.classList.remove('playing'); msg.textContent = 'fim'; emit('vsl_end'); onEnd && onEnd(); }
    }, 250);
  };
  const pause = () => {
    clearInterval(timer); state.playing = false; box.classList.remove('playing'); msg.textContent = 'pausado — clique para continuar';
    emit('vsl_pause'); onPause && onPause();
  };
  box.addEventListener('click', () => (state.playing ? pause() : (state.t < dur && play())));
  const destroy = () => { clearInterval(timer); state.playing = false; el.innerHTML = ''; };
  if (CONFIG.videos.autoplay !== false) setTimeout(() => { if (box.isConnected && !state.playing && state.t === 0) play(); }, 0);   // autoplay
  return { play, pause, destroy, state };
}

/* ---------- VÍDEO PRÓPRIO (.mp4 hospedado no site, sem terceiro) ----------
   <video> nativo, 9:16, sem barra de progresso/seek (estilo VSL). Toque = pausa/retoma. Mesmos eventos do mock/vturb. */
function mountNative(el, key, v, state, emit, tick, { onPause, onPlay, onEnd }) {
  el.innerHTML = `<div class="native-player"><video playsinline webkit-playsinline preload="auto" ${v.poster ? `poster="${v.poster}"` : ''} src="${v.src}"></video><span class="np-pause" aria-hidden="true">▶</span></div>`;
  const box = el.querySelector('.native-player');
  const video = el.querySelector('video');
  const dur = () => (isFinite(video.duration) && video.duration) || v.mockSeconds;
  video.addEventListener('play', () => { state.playing = true; box.classList.remove('paused'); emit('vsl_play'); onPlay && onPlay(); });
  video.addEventListener('pause', () => { if (video.ended) return; state.playing = false; box.classList.add('paused'); emit('vsl_pause'); onPause && onPause(); });
  video.addEventListener('timeupdate', () => tick(video.currentTime, dur()));
  video.addEventListener('ended', () => { state.playing = false; box.classList.add('paused'); emit('vsl_end'); onEnd && onEnd(); });
  box.addEventListener('click', () => { if (el.querySelector('.snd-badge')) return; video.paused ? video.play().catch(() => {}) : video.pause(); });
  if (CONFIG.videos.autoplay !== false) autoplay(el, video, emit);
  else box.classList.add('paused');
  const destroy = () => { try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) {} state.playing = false; el.innerHTML = ''; };
  return { state, destroy, play: () => video.play().catch(() => {}), pause: () => video.pause() };
}

/* ---------- VTURB (smartplayer v4) ----------
   Usa o <video> interno da instância p/ ler tempo. Conferir no 1º deploy com o id real. */
function mountVturb(el, key, v, state, emit, tick, { onPause, onPlay, onEnd }) {
  const acc = CONFIG.videos.vturbAccount;
  el.innerHTML = `<vturb-smartplayer id="vid-${v.vturbId}" style="display:block;margin:0 auto;width:100%;max-width:400px"></vturb-smartplayer>`;
  const s = document.createElement('script');
  s.src = `https://scripts.converteai.net/${acc}/players/${v.vturbId}/v4/player.js`;
  s.async = true;
  document.head.appendChild(s);
  const iv = setInterval(() => {
    const inst = (window.smartplayer && window.smartplayer.instances || []).find(i => i.instance && i.instance.id === `vid-${v.vturbId}`) || (window.smartplayer && window.smartplayer.instances || [])[0];
    const video = inst && (inst.video || (inst.instance && inst.instance.querySelector && inst.instance.querySelector('video')));
    if (!video) return;
    clearInterval(iv);
    video.addEventListener('play', () => { state.playing = true; emit('vsl_play'); onPlay && onPlay(); });
    video.addEventListener('pause', () => { if (video.ended) return; state.playing = false; emit('vsl_pause'); onPause && onPause(); });
    video.addEventListener('timeupdate', () => tick(video.currentTime, video.duration || v.mockSeconds));
    video.addEventListener('ended', () => { state.playing = false; emit('vsl_end'); onEnd && onEnd(); });
    if (CONFIG.videos.autoplay !== false) autoplay(el, video, emit);
  }, 500);
  const destroy = () => { clearInterval(iv); try { const inst = (window.smartplayer && window.smartplayer.instances || []).find(i => i.instance && i.instance.id === `vid-${v.vturbId}`); const vd = inst && (inst.video || inst.instance.querySelector('video')); vd && vd.pause(); } catch (e) {} el.innerHTML = ''; };
  return { state, destroy };
}

/* Autoplay: tenta com som; se o navegador recusar (iPhone/Chrome sem toque prévio), toca mudo e mostra o selo pra ligar o som. */
function autoplay(el, video, emit) {
  const badge = () => {
    if (el.querySelector('.snd-badge')) return;
    el.style.position = 'relative';
    const b = document.createElement('button');
    b.className = 'snd-badge'; b.type = 'button'; b.textContent = '🔊 Toque para ativar o som';
    b.onclick = e => { e.stopPropagation(); video.muted = false; video.volume = 1; b.remove(); emit('vsl_unmute'); };
    el.appendChild(b);
  };
  const p = video.play();
  if (p && p.catch) p.catch(() => {
    video.muted = true;
    const q = video.play();
    (q && q.then ? q : Promise.resolve()).then(badge).catch(() => {});
    emit('vsl_autoplay_muted');
  });
}
