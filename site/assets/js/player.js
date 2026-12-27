/* Player: vturb (quando há id) ou MOCK que simula o vídeo e emite os mesmos eventos.
   Eventos: vsl_play, vsl_pause, vsl_progress{pct}, vsl_pitch, vsl_end, vsl_error. onError: o vídeo não carrega (arquivo/rede/script).
   Vídeo com `trechos` no config.js (o do upsell) ganha a retenção fina: vsl_ponto a cada 15 s e vsl_saida com o segundo exato em que ela saiu. */
import { CONFIG } from './config.js';
import { track } from './track.js';

const PEND = { vsl1: 1, vsl2: 2, popup: 41 };

/* Um som por vez (decisão do dono 15/12): quando um vídeo começa a tocar com som, ou alguém liga o som dele,
   os outros que estão tocando com som ficam MUDOS (sem pausar) e ganham o selo "Toque para ativar o som".
   Vídeo que sai da tela (ex.: troca de tela no quiz) para de tocar: nada de som escondido. */
const LIVE = new Map();   // <video> → { badge }
function soloSound(video) {
  if (video.muted || video.paused) return;
  LIVE.forEach((x, v) => { if (v !== video && !v.paused && !v.muted) { v.muted = true; x.badge && x.badge(); } });
}
const othersPlaying = video => [...LIVE.keys()].some(v => v !== video && !v.paused && v.isConnected);
function register(el, video) {
  const entry = { badge: null, blocked: false };   // blocked = segurado (ex.: pop-up aberto por cima): nenhum play passa
  LIVE.set(video, entry);
  video.addEventListener('play', () => { if (entry.blocked) { video.pause(); return; } soloSound(video); });
  video.addEventListener('volumechange', () => soloSound(video));
  video.addEventListener('timeupdate', () => { if (!el.isConnected) { video.pause(); LIVE.delete(video); } });
  return entry;
}

/* Barra de progresso "inteligente" (Ouro VTurb, João Campos: começa rápida pra parecer curto e desacelera;
   só os parâmetros dão 4-7% de retenção). Curva moderada: 10% do vídeo → 16% da barra, metade → 67%, fim → 100%.
   Só mostra o progresso: não dá pra tocar nela e pular trecho. Vale pros 3 vídeos (vsl1, vsl2, popup). */
const barPct = p => (1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 1.6)) * 100;

/* Retenção segundo a segundo (27/12, dono: "em qual parte do vídeo as pessoas estão saindo"). Só para vídeo com v.trechos = [[segundo, nome], …].
   - vsl_ponto { seg, trecho, mudo }: 1x a cada 15 s de vídeo alcançados. É a curva de retenção (sobrevive a fechamento brusco).
   - vsl_saida { seg, trecho, max_seg, assistido_s, comecou, tocando, mudo, motivo, vez }: o segundo exato em que ela largou. Sai quando a aba
     some ou fecha e quando ela troca de tela (motivo). Se voltar e sair de novo, manda outra: vale a última por pessoa. Depois do fim, não sai.
     assistido_som_s = parte ouvida com som. Indo pagar (motivo 'pagamento') o vídeo fica parado: ir ao banco e voltar não gera outra saída.
   - vsl_volta { seg, seg_fora }: a aba reapareceu. */
const PASSO = 15;
export const trechoDe = (trechos, t) => ((trechos || []).filter(([s]) => t >= s).pop() || [0, ''])[1];
function retencao(v, state, emit) {
  if (!v.trechos) return { andou() {}, saida() {}, acabou() {}, desligar() {}, retomar() {} };
  let prox = 0, max = 0, som = 0, mudo = 0, fim = false, saiu = false, tSaida = 0, segurado = false, vez = 0, fora = 0;
  const andou = t => {
    const d = t - state.t;
    const pulou = d >= 8;                                  // 8 s: o passo da simulação (?fast) é de 5 s; pulo maior não conta como assistido
    if (d > 0 && !pulou) { if (state.mudo()) mudo += d; else som += d; }
    max = Math.max(max, t);
    for (; prox <= t; prox += PASSO) emit('vsl_ponto', { t: prox, seg: prox, trecho: trechoDe(v.trechos, prox), mudo: state.mudo(), ...(pulou ? { pulou: true } : {}) });
    if (saiu && Math.abs(t - tSaida) > 1) { saiu = false; segurado = false; }   // o vídeo andou depois da última saída (até com a aba escondida): a próxima vale
  };
  const saida = (motivo = 'trocou_de_tela') => {
    if (fim || saiu) return;
    saiu = true; tSaida = state.t; segurado = motivo === 'pagamento';
    emit('vsl_saida', { seg: Math.floor(state.t), trecho: trechoDe(v.trechos, state.t), max_seg: Math.floor(max), assistido_s: Math.round(som + mudo), assistido_som_s: Math.round(som),
      comecou: max > 0, tocando: state.playing, mudo: state.mudo(), motivo, vez: ++vez });
  };
  const vis = () => {
    if (segurado) return;                                  // pagando, com o vídeo parado: ir ao app do banco não é sair do vídeo
    if (document.visibilityState === 'hidden') { fora = Date.now(); saida('aba_escondida'); return; }
    if (!fora) return;
    if (!fim) emit('vsl_volta', { seg: Math.floor(state.t), seg_fora: Math.round((Date.now() - fora) / 1000) });
    fora = 0; saiu = false;
  };
  const fechou = () => saida('fechou');
  document.addEventListener('visibilitychange', vis);
  addEventListener('pagehide', fechou);
  /* recarregou no meio: continua do segundo em que estava, sem repetir os pontos já contados */
  const retomar = t => { prox = Math.ceil(t / PASSO) * PASSO; max = t; state.t = t; emit('vsl_retomou', { seg: Math.floor(t) }); };
  return { andou, saida, retomar, acabou: () => { fim = true; }, desligar: () => { document.removeEventListener('visibilitychange', vis); removeEventListener('pagehide', fechou); } };
}

export function mountPlayer(el, key, { onPitch, onPause, onPlay, onEnd, onError, onTick, label = '', comecar = 0 } = {}) {
  const v = CONFIG.videos[key];
  const fast = new URLSearchParams(location.search).has('fast');
  const state = { pitched: false, marks: new Set(), playing: false, t: 0, mudo: () => false };
  const emit = (name, extra = {}) => track(name, { vsl: key, t: Math.round(state.t), ...extra });
  const ret = retencao(v, state, emit);
  const tick = (t, dur) => {
    ret.andou(t);
    state.t = t;
    onTick && onTick(t, dur);
    [25, 50, 75].forEach(p => { if (!state.marks.has(p) && t / dur * 100 >= p) { state.marks.add(p); emit('vsl_progress', { pct: p }); } });
    if (!state.pitched && t >= v.pitchSeconds) { state.pitched = true; emit('vsl_pitch'); onPitch && onPitch(); }
  };

  const com = pl => { const d = pl.destroy; return { ...pl, saida: ret.saida, destroy: motivo => { ret.saida(motivo); ret.desligar(); d(); } }; };
  { const fim = onEnd; onEnd = () => { ret.acabou(); fim && fim(); }; }

  if (v.src && !fast) return com(mountNative(el, key, v, state, emit, tick, { onPause, onPlay, onEnd, onError, comecar, retomar: ret.retomar }));   // vídeo próprio (?fast = QA/e2e, usa a simulação)
  if (v.vturbId && CONFIG.videos.vturbAccount) return com(mountVturb(el, key, v, state, emit, tick, { onPause, onPlay, onEnd, onError }));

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
  if (comecar) ret.retomar(comecar);
  let held = false;
  const play = () => {
    if (held) return;
    state.playing = true; box.classList.add('playing'); msg.textContent = 'reproduzindo (simulação)…';
    emit('vsl_play'); onPlay && onPlay();
    timer = setInterval(() => {
      if (!box.isConnected) { clearInterval(timer); state.playing = false; return; }   // saiu da tela
      const t = Math.min(dur, state.t + 0.25 * speed);
      bar.style.width = barPct(t / dur) + '%';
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
  if (CONFIG.videos.autoplay !== false) setTimeout(() => { if (box.isConnected && !state.playing && state.t === comecar) play(); }, 0);   // autoplay
  const hold = on => { held = on; if (on && state.playing) pause(); };
  return com({ play, pause, destroy, state, hold });
}

/* ---------- VÍDEO PRÓPRIO (.mp4 hospedado no site, sem terceiro) ----------
   <video> nativo, 9:16, sem controles nem seek (estilo VSL), com a barra de progresso inteligente embaixo (só exibe).
   Toque = pausa/retoma. Mesmos eventos do mock/vturb. */
function mountNative(el, key, v, state, emit, tick, { onPause, onPlay, onEnd, onError, comecar = 0, retomar = () => {} }) {
  /* vídeo que já veio escrito no HTML (data-cedo, /upsell/): começou a baixar e a tocar (mudo) antes deste código chegar. Aproveita o mesmo <video> */
  let cedo = el.querySelector('video[data-cedo]');
  if (cedo && cedo.getAttribute('src') !== v.src) cedo = null;
  if (cedo) cedo.removeAttribute('data-cedo');
  else el.innerHTML = `<div class="native-player${v.horizontal ? ' h169' : ''}"><video playsinline webkit-playsinline preload="auto" ${v.poster ? `poster="${v.poster}"` : ''} src="${v.src}"></video><span class="np-pause" aria-hidden="true">▶</span><div class="np-bar" aria-hidden="true"><i></i></div></div>`;
  const box = el.querySelector('.native-player');
  let video = el.querySelector('video');
  state.mudo = () => video.muted;
  /* ms = do vídeo aparecer na tela até começar a andar de verdade (1º 'playing'); pagina_ms = desde que ela abriu a página */
  const t0 = cedo ? window.__ebCedo?.dom || 0 : performance.now();
  video.addEventListener('playing', () => { const em = (cedo && window.__ebCedo?.andou) || performance.now();
    emit('vsl_inicio', { ms: Math.round(em - t0), pagina_ms: Math.round(em), buffer_s: video.buffered.length ? Math.round(video.buffered.end(0)) : 0 }); }, { once: true });
  /* continua de onde parou: só depois de o vídeo andar (o autoplay e o ▶ de segurança olham o segundo zero) */
  let ir = comecar;
  video.addEventListener('playing', () => { if (!ir) return; const t = ir; ir = 0; if (t === comecar) retomar(t); video.currentTime = t; });
  const bar = el.querySelector('.np-bar i');
  const dur = () => (isFinite(video.duration) && video.duration) || v.mockSeconds;
  /* barra: anda a cada quadro enquanto toca (o timeupdate só vem ~4x/s e daria trancos) */
  let raf = 0;
  const paint = () => { bar.style.width = barPct(video.currentTime / dur()) + '%'; };
  const loop = () => { paint(); raf = !video.paused && !video.ended && box.isConnected ? requestAnimationFrame(loop) : 0; };
  video.addEventListener('playing', () => { if (!raf) raf = requestAnimationFrame(loop); });
  video.addEventListener('play', () => { state.playing = true; box.classList.remove('paused', 'tap'); emit('vsl_play'); onPlay && onPlay(); });
  video.addEventListener('pause', () => { paint(); if (video.ended) return; state.playing = false; box.classList.add('paused'); emit('vsl_pause'); onPause && onPause(); });
  video.addEventListener('timeupdate', () => { if (ir) return; tick(video.currentTime, dur()); if (!raf) paint(); });
  video.addEventListener('ended', () => { bar.style.width = '100%'; state.playing = false; box.classList.add('paused'); emit('vsl_end'); onEnd && onEnd(); });
  let tentou = false;
  video.addEventListener('error', () => {
    if (!video.getAttribute('src')) return;
    emit('vsl_error', { code: video.error ? video.error.code : 0, tentativa: tentou ? 2 : 1 });
    if (!tentou) {   // rede caiu no meio: 1 nova tentativa no mesmo segundo antes de desistir
      tentou = true; ir = state.t > 1 ? state.t : ir;
      video.load(); video.play().catch(() => {});
      return;
    }
    state.playing = false; onError && onError();
  });
  box.addEventListener('click', () => {
    if (el.querySelector('.snd-badge')) return;
    box.classList.remove('tap');
    if (!video.paused) return video.pause();
    if (video.currentTime === 0) video.muted = false;   // nunca começou (autoplay barrado): o toque é gesto, então já começa com som
    video.play().catch(() => {});
  });
  const live = register(el, video);
  if (cedo) {   // o que já aconteceu antes de este código chegar: repete os avisos para os ouvintes de cima
    if (video.error) video.dispatchEvent(new Event('error'));
    else if (!video.paused && window.__ebCedo?.tocou) { video.dispatchEvent(new Event('play')); if (window.__ebCedo?.andou) video.dispatchEvent(new Event('playing')); }
  }
  if (CONFIG.videos.autoplay !== false) autoplay(el, video, emit, live, !!cedo);
  else box.classList.add('paused');
  const destroy = () => { LIVE.delete(video); try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) {} state.playing = false; el.innerHTML = ''; };
  /* hold(true): pausa e segura (nem autoplay, nem nova tentativa, nem toque passam); hold(false): solta, sem dar play sozinho */
  const hold = on => { live.blocked = on; box.classList.toggle('segurado', on); if (on) video.pause(); };   // segurado: sem ▶ nem selo de som (seriam botões mortos)
  /* play() vem sempre de um toque: se o vídeo nunca andou (autoplay barrado), começa já com som; se o navegador recusar, mudo com o selo */
  const play = () => {
    if (video.currentTime > 0 || el.querySelector('.snd-badge')) return video.play().catch(() => {});
    video.muted = false;
    return video.play().catch(() => { video.muted = true; return video.play().then(() => live.badge && live.badge()).catch(() => {}); });
  };
  return { state, destroy, hold, play, pause: () => video.pause() };
}

/* ---------- VTURB (smartplayer v4) ----------
   Usa o <video> interno da instância p/ ler tempo. Conferir no 1º deploy com o id real. */
function mountVturb(el, key, v, state, emit, tick, { onPause, onPlay, onEnd, onError }) {
  const acc = CONFIG.videos.vturbAccount;
  el.innerHTML = `<vturb-smartplayer id="vid-${v.vturbId}" style="display:block;margin:0 auto;width:100%;max-width:400px"></vturb-smartplayer>`;
  const s = document.createElement('script');
  s.src = `https://scripts.converteai.net/${acc}/players/${v.vturbId}/v4/player.js`;
  s.async = true;
  s.onerror = () => { emit('vsl_error', { code: 'script' }); onError && onError(); };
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
    state.mudo = () => video.muted;
    const live = register(el, video);
    live.blocked = heldV; vidRef = video; liveRef = live;
    if (heldV) video.pause();
    if (CONFIG.videos.autoplay !== false) autoplay(el, video, emit, live);
  }, 500);
  let heldV = false, vidRef = null, liveRef = null;
  const hold = on => { heldV = on; if (liveRef) liveRef.blocked = on; if (on && vidRef) vidRef.pause(); };
  const destroy = () => { clearInterval(iv); LIVE.forEach((x, vd) => { if (!vd.isConnected || el.contains(vd)) LIVE.delete(vd); }); try { const inst = (window.smartplayer && window.smartplayer.instances || []).find(i => i.instance && i.instance.id === `vid-${v.vturbId}`); const vd = inst && (inst.video || inst.instance.querySelector('video')); vd && vd.pause(); } catch (e) {} el.innerHTML = ''; };
  return { state, destroy, hold, pause: () => vidRef && vidRef.pause() };
}

/* Autoplay de TODO vídeo do funil (decisão do dono 14/12: sempre toca sozinho, com ou sem som):
   0) página sem nenhum toque ainda (navigator.userActivation): já começa mudo, com o selo grande "Seu vídeo já começou";
   1) senão tenta com som; 2) se o navegador recusar, toca mudo e mostra o selo. Tocar no selo liga o som e, se ela viu
      menos de 20 s, volta pro começo (padrão VTurb);
   3) se recusar até o mudo (iPhone em Modo de Pouca Energia, navegador do Instagram), começa no 1º toque/rolagem/tecla
      em qualquer lugar da página; e em 2,5 s mostra o ▶ "Toque para assistir" (nunca fica só a capa parada).
   Não reinicia vídeo que a pessoa pausou. */
function autoplay(el, video, emit, live, cedo = false) {
  /* selo de som. restart = veio do autoplay mudo: ao ligar o som, volta pro começo (se ela viu menos de 20 s) pra ouvir o gancho.
     Sem restart = outro vídeo ganhou o som e este ficou mudo no meio: só religa. */
  const badge = (restart = false) => {
    if (!video.muted || el.querySelector('.snd-badge')) return;
    el.style.position = 'relative';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'snd-badge' + (restart ? ' big' : '');
    b.innerHTML = restart ? '<b>🔊 Seu vídeo já começou</b><span>Toque aqui para ouvir</span>' : '🔊 Toque para ativar o som';
    b.onclick = e => {
      e.stopPropagation();
      if (restart && video.currentTime < 20) video.currentTime = 0;
      video.muted = false; video.volume = 1; b.remove();
      if (video.paused) video.play().catch(() => {});
      emit('vsl_unmute', { restart: restart && video.currentTime < 1 });
    };
    el.appendChild(b);
  };
  if (live) live.badge = () => badge(false);   // se outro vídeo ganhar o som, este fica mudo e mostra o selo
  const muted = () => { video.muted = true; video.setAttribute('muted', ''); return video.play(); };
  /* rede de segurança: se nada começou em 2,5 s (iPhone em modo economia, navegador do Instagram, play() que nunca responde),
     mostra o ▶ com "Toque para assistir" em vez de deixar só a capa parada. O toque (gesto) começa com som. */
  const box = el.querySelector('.native-player');
  setTimeout(() => {
    if (!el.isConnected || !video.paused || video.ended || video.currentTime > 0 || (live && live.blocked)) return;
    if (box) box.classList.add('paused', 'tap');
    el.querySelector('.snd-badge')?.remove();
    emit('vsl_autoplay_stuck');
  }, 2500);
  const retryOnInteraction = () => {
    const EVS = ['click', 'keydown', 'scroll'];   // bolha (não captura): o clique no próprio player é tratado por ele primeiro
    const off = () => EVS.forEach(ev => removeEventListener(ev, go));
    function go(e) {
      if (!el.isConnected || !video.paused || video.ended || video.currentTime > 0) return off();   // saiu, já toca ou foi pausado
      if (othersPlaying(video) || (live && live.blocked)) return;                               // outro vídeo tocando ou segurado (ex.: pop-up): espera
      const gesture = e.type !== 'scroll';                                                        // rolagem não libera som
      if (gesture) video.muted = false;
      const p = gesture ? video.play() : muted();
      (p && p.then ? p : Promise.resolve()).then(() => { off(); badge(true); if (box) box.classList.remove('tap'); emit('vsl_autoplay_retry', { via: e.type, muted: video.muted }); })
        .catch(() => { if (gesture) muted().then(() => { off(); badge(true); emit('vsl_autoplay_retry', { via: e.type, muted: true }); }).catch(() => {}); });
    }
    EVS.forEach(ev => addEventListener(ev, go, { passive: true }));
  };
  const blocked = () => { if (live && live.blocked) return; emit('vsl_autoplay_blocked'); retryOnInteraction(); };
  /* Página nova sem nenhum toque nela (ex.: /oferta/ logo depois do quiz): o navegador nunca deixa começar com som.
     Tentar com som primeiro só atrasa e, no iPhone/Instagram, às vezes trava o plano B. Então já começa mudo. */
  const ua = navigator.userActivation;
  if (cedo || (ua && !ua.hasBeenActive)) {   // cedo: já está tocando mudo desde o HTML, falta só o selo do som
    emit('vsl_autoplay_muted', { direto: true });
    if (cedo && window.__ebCedo?.som) { emit('vsl_unmute', { restart: true }); return; }   // já ligou o som pelo selo do HTML
    if (cedo) el.querySelector('.snd-badge')?.remove();                                    // troca o selo do HTML pelo daqui (mesmo visual, com registro)
    const q = muted();
    (q && q.then ? q : Promise.resolve()).then(() => badge(true)).catch(blocked);
    return;
  }
  const p = video.play();
  if (p && p.catch) p.catch(() => {
    if (live && live.blocked) return;   // foi segurado (pop-up abriu) antes de começar: não insiste
    emit('vsl_autoplay_muted');
    const q = muted();
    (q && q.then ? q : Promise.resolve()).then(() => badge(true)).catch(blocked);
  });
}
