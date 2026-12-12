/* Espelho do Dia 21: câmera ao vivo + efeito que dá volume ao bumbum (simulação do resultado).
   - Pose (MediaPipe Pose Landmarker lite) roda NO CELULAR, a partir de /assets/vendor/mediapipe (nada de CDN).
   - A imagem nunca sai do aparelho: nada é enviado nem salvo. Só eventos de uso são rastreados.
   - Efeito: shader WebGL que amplia e levanta a região atrás do quadril (vista de lado).
   - Sem pose detectada: ela toca no bumbum na tela e o efeito vai pra lá. */

const VENDOR = '/assets/vendor/mediapipe';
const LEVELS = [['Hoje', 0], ['Dia 7', 0.4], ['Dia 14', 0.7], ['Dia 21', 1]];
const ASPECT = 3 / 4;   // sempre em pé: câmera deitada (iPhone) é recortada no centro em 3:4

/* ---------- carga do modelo (lazy, uma vez só) ---------- */
let landmarkerP = null;
export function preloadPose() {
  if (landmarkerP) return landmarkerP;
  landmarkerP = (async () => {
    const { FilesetResolver, PoseLandmarker } = await import(`${VENDOR}/vision_bundle.js`);
    const fileset = await FilesetResolver.forVisionTasks(`${VENDOR}/wasm`);
    const make = delegate => PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: `${VENDOR}/pose_landmarker_lite.task`, delegate },
      runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.4, minPosePresenceConfidence: 0.4, minTrackingConfidence: 0.4,
    });
    try { return await make('GPU'); } catch (e) { return await make('CPU'); }
  })();
  landmarkerP.catch(() => { landmarkerP = null; });
  return landmarkerP;
}

/* ---------- WebGL ---------- */
const VS = `attribute vec2 a; varying vec2 uv; void main(){ uv = vec2((a.x+1.0)*0.5, 1.0-(a.y+1.0)*0.5); gl_Position = vec4(a,0.0,1.0); }`;
const FS = `precision mediump float;
varying vec2 uv; uniform sampler2D tex; uniform vec2 c; uniform float R; uniform float k; uniform float asp; uniform float mir;
uniform vec2 dir; uniform vec4 crop;
void main(){
  vec2 p = uv;
  vec2 q = vec2((p.x - c.x) * asp, p.y - c.y);
  float d = length(q);
  vec2 sq = q;
  if (k > 0.0 && d < R) {
    float t = d / R;
    float w = 1.0 - t*t; w = w*w;
    sq = q * (1.0 - 0.42 * k * w);      // volume
    sq -= dir * (0.30 * R * k * w);     // empurra a curva pra trás (de lado)
    sq.y += 0.22 * R * k * w;           // levanta
  }
  vec2 s = vec2(c.x + sq.x / asp, c.y + sq.y);
  if (mir > 0.5) s.x = 1.0 - s.x;
  gl_FragColor = texture2D(tex, crop.xy + s * crop.zw);
}`;
function glSetup(canvas) {
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false }) || canvas.getContext('experimental-webgl', { preserveDrawingBuffer: true });
  if (!gl) return null;
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
  [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR));
  const U = n => gl.getUniformLocation(pr, n);
  return { gl, u: { c: U('c'), R: U('R'), k: U('k'), asp: U('asp'), mir: U('mir'), dir: U('dir'), crop: U('crop') } };
}

/* ---------- pose → centro do bumbum (coordenadas da tela, 0..1) ---------- */
function glutePoint(lm, toX, toY, asp) {
  const P = i => ({ x: toX(lm[i].x), y: toY(lm[i].y), v: lm[i].visibility ?? 1 });
  const avg = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.max(a.v, b.v) });
  const hip = avg(P(23), P(24)), knee = avg(P(25), P(26)), sh = avg(P(11), P(12)), nose = P(0);
  if (hip.v < 0.4 || knee.v < 0.3) return null;
  const ax = { x: (knee.x - hip.x) * asp, y: knee.y - hip.y };        // eixo da coxa (espaço isotrópico)
  const L = Math.hypot(ax.x, ax.y);
  if (L < 0.05) return null;
  const n = { x: ax.x / L, y: ax.y / L };
  const shoulderW = Math.abs(P(11).x - P(12).x) * asp, torso = Math.abs(hip.y - sh.y);
  const deLado = shoulderW < torso * 0.45;
  let back = { x: 0, y: 0 };
  if (deLado) {
    // pra que lado ela olha: ponta do pé × calcanhar (mais confiável); sem pé visível, nariz × quadril
    const toe = avg(P(31), P(32)), heel = avg(P(29), P(30));
    const frente = (toe.v > 0.5 && heel.v > 0.5 && Math.abs(toe.x - heel.x) > 0.01)
      ? Math.sign(toe.x - heel.x) : ((nose.v > 0.3 ? nose.x : sh.x) >= hip.x ? 1 : -1);
    back = frente > 0 ? { x: -n.y, y: n.x } : { x: n.y, y: -n.x };   // perpendicular à coxa, pro lado de trás
  }
  const off = deLado ? 0.3 : 0, down = deLado ? 0.18 : 0.25;
  return {
    x: hip.x + (back.x * off * L + n.x * down * L) / asp,
    y: hip.y + back.y * off * L + n.y * down * L,
    R: L * (deLado ? 0.62 : 0.8),
    dir: back,
    deLado,
  };
}

/* ---------- tela ---------- */
export function mountEspelho(root, { nome = 'Linda', track = () => {}, onNext }) {
  let stream = null, raf = 0, facing = 'user', alive = true;
  const st = { c: { x: 0.5, y: 0.55 }, R: 0.2, k: 0, dir: { x: 0, y: 0 }, crop: [0, 0, 1, 1], kTarget: LEVELS[3][1], manual: false, found: false, hold: false, lastT: -1, frame: 0 };
  let lmk = null;
  preloadPose().then(x => { lmk = x; track('espelho_model_ready'); }).catch(() => track('espelho_model_error'));   // baixa enquanto ela lê
  track('espelho_view');

  root.innerHTML = `
    <div class="esp-intro">
      <div class="eyebrow center">Simulação do Efeito Biquíni</div>
      <h2 class="center">${nome}, quer ver o seu bumbum <mark>no dia 21</mark>?</h2>
      <p class="center">Aponta a câmera pra você, <b>de lado</b>, e vê agora como fica o seu bumbum acordado.</p>
      <ul class="esp-tips">
        <li>📐 Fica <b>de lado</b>, do ombro até o joelho aparecendo</li>
        <li>📱 Apoia o celular ou pede pra alguém segurar</li>
        <li>🔒 Acontece só no seu celular: a imagem não é enviada nem salva</li>
      </ul>
      <button class="btn pulse" id="esp-go">📸 VER MEU BUMBUM NO DIA 21</button>
      <button class="btn ghost" id="esp-skip">Pular</button>
    </div>
    <div class="esp-live hidden">
      <div class="esp-stage">
        <video playsinline muted autoplay></video>
        <canvas></canvas>
        <span class="esp-badge">DIA 21 👙</span>
        <span class="esp-status">Procurando você… fica de lado</span>
        <button class="esp-flip" aria-label="Trocar câmera">🔄</button>
      </div>
      <div class="esp-levels">${LEVELS.map(([l], i) => `<button data-lv="${i}" class="${i === 3 ? 'on' : ''}">${l}</button>`).join('')}</div>
      <button class="esp-hold">👆 Segura aqui pra ver o <b>antes</b></button>
      <p class="small center muted esp-tap">Não achou o seu bumbum? <b>Toca nele na tela.</b></p>
      <div class="esp-shot hidden"><img alt="Seu bumbum hoje e no dia 21"><a class="btn ghost" download="meu-dia-21.jpg">💾 Salvar no meu celular</a></div>
      <button class="btn terra" id="esp-photo">📸 TIRAR FOTO: HOJE × DIA 21</button>
      <button class="btn pulse" id="esp-next">QUERO ESSE BUMBUM →</button>
    </div>`;
  const q = s => root.querySelector(s);
  const video = q('video'), canvas = q('canvas');
  const status = t => { q('.esp-status').textContent = t; };

  function stop() {
    alive = false; cancelAnimationFrame(raf);
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
  }
  const finish = how => { stop(); track('espelho_next', { how, found: st.found, manual: st.manual }); onNext && onNext(); };
  q('#esp-skip').onclick = () => { track('espelho_skip'); finish('skip'); };
  q('#esp-next').onclick = () => finish('next');

  async function startCam() {
    if (stream) stream.getTracks().forEach(t => t.stop());
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch (e) {
      track('espelho_camera_denied', { err: e.name });
      q('.esp-live').innerHTML = `<div class="info center"><div class="info-ico">📷</div><h2>Sem câmera agora?</h2><p>Sem problema. O seu ritual está quase pronto.</p></div><button class="btn" id="esp-next2">CONTINUAR →</button>`;
      q('#esp-next2').onclick = () => finish('no_camera');
      return false;
    }
    video.srcObject = stream;
    await video.play().catch(() => {});
    st.manual = false; st.found = false;
    track('espelho_camera_ok', { facing });
    return true;
  }

  q('#esp-go').onclick = async () => {
    track('espelho_start');
    q('.esp-intro').classList.add('hidden');
    q('.esp-live').classList.remove('hidden');
    const G = glSetup(canvas);
    if (!G) {
      track('espelho_no_webgl');
      q('.esp-live').innerHTML = `<div class="info center"><h2>Seu celular não abriu o efeito.</h2><p>O seu ritual está quase pronto.</p></div><button class="btn" id="esp-next2">CONTINUAR →</button>`;
      q('#esp-next2').onclick = () => finish('no_webgl');
      return;
    }
    if (!(await startCam())) return;
    loop(G);
  };
  q('.esp-flip').onclick = async () => { facing = facing === 'user' ? 'environment' : 'user'; track('espelho_flip', { facing }); await startCam(); };
  q('.esp-levels').onclick = e => {
    const b = e.target.closest('[data-lv]'); if (!b) return;
    root.querySelectorAll('.esp-levels button').forEach(x => x.classList.toggle('on', x === b));
    st.kTarget = LEVELS[+b.dataset.lv][1];
    q('.esp-badge').textContent = +b.dataset.lv === 0 ? 'HOJE' : `${LEVELS[+b.dataset.lv][0].toUpperCase()}${+b.dataset.lv === 3 ? ' 👙' : ''}`;
    track('espelho_level', { level: LEVELS[+b.dataset.lv][0] });
  };
  const hold = q('.esp-hold');
  hold.addEventListener('pointerdown', () => { st.hold = true; q('.esp-badge').classList.add('antes'); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => hold.addEventListener(ev, () => { st.hold = false; q('.esp-badge').classList.remove('antes'); }));
  canvas.addEventListener('pointerdown', e => {
    const r = canvas.getBoundingClientRect();
    st.c = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    st.R = 0.2; st.manual = true;
    status('✓ Pronto: esse é o seu bumbum no dia 21');
    track('espelho_manual_tap');
  });
  q('#esp-photo').onclick = () => {
    const before = render(0), after = render(st.kTarget || LEVELS[3][1]);
    const W = canvas.width, H = canvas.height, out = document.createElement('canvas');
    const s = Math.min(1, 540 / W); out.width = Math.round(W * s) * 2; out.height = Math.round(H * s);
    const g = out.getContext('2d');
    const draw = (img, x, label, color) => {
      g.drawImage(img, x, 0, out.width / 2, out.height);
      g.fillStyle = color; g.font = `900 ${Math.round(out.height / 14)}px Montserrat, sans-serif`;
      const pad = out.height / 60, tw = g.measureText(label).width;
      g.fillRect(x + pad, pad, tw + pad * 2, out.height / 14 + pad * 1.4);
      g.fillStyle = '#fff'; g.fillText(label, x + pad * 2, pad + out.height / 14);
    };
    Promise.all([before, after].map(src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; }))).then(([a, b]) => {
      draw(a, 0, 'HOJE', '#1F3A4D'); draw(b, out.width / 2, 'DIA 21', '#2F7A4A');
      const url = out.toDataURL('image/jpeg', 0.88);
      q('.esp-shot img').src = url; q('.esp-shot a').href = url;
      q('.esp-shot').classList.remove('hidden');
      q('.esp-shot').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    track('espelho_capture', { found: st.found, manual: st.manual });
  };
  q('.esp-shot a').addEventListener('click', () => track('espelho_save'));

  let G0 = null;
  function draw(G, k) {
    const { gl, u } = G;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
    gl.uniform2f(u.c, st.c.x, st.c.y); gl.uniform1f(u.R, st.R); gl.uniform1f(u.k, k);
    gl.uniform1f(u.asp, canvas.width / canvas.height); gl.uniform1f(u.mir, facing === 'user' ? 1 : 0);
    gl.uniform2f(u.dir, st.dir.x, st.dir.y); gl.uniform4f(u.crop, ...st.crop);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function render(k) { draw(G0, k); const url = canvas.toDataURL('image/jpeg', 0.9); draw(G0, st.hold ? 0 : st.k); return url; }

  function loop(G) {
    G0 = G;
    const tick = () => {
      if (!alive) return;
      raf = requestAnimationFrame(tick);
      if (video.readyState < 2 || !video.videoWidth) return;
      const vw = video.videoWidth, vh = video.videoHeight;
      if (st.vw !== vw || st.vh !== vh) {            // em pé sempre: recorta o centro se a câmera vier deitada
        st.vw = vw; st.vh = vh;
        if (vw / vh > ASPECT) { const cw = Math.round(vh * ASPECT); canvas.width = cw; canvas.height = vh; st.crop = [(vw - cw) / 2 / vw, 0, cw / vw, 1]; }
        else { canvas.width = vw; canvas.height = vh; st.crop = [0, 0, 1, 1]; }
      }
      st.frame++;
      if (lmk && st.frame % 2 === 0 && video.currentTime !== st.lastT) {
        st.lastT = video.currentTime;
        let res = null; try { res = lmk.detectForVideo(video, performance.now()); } catch (e) { res = null; }
        const [ox, oy, sx, sy] = st.crop, mirror = facing === 'user';
        const toX = x => { const d = (x - ox) / sx; return mirror ? 1 - d : d; }, toY = y => (y - oy) / sy;
        const g = res && res.landmarks && res.landmarks[0] && glutePoint(res.landmarks[0], toX, toY, canvas.width / canvas.height);
        if (g) {
          const a = st.found ? 0.35 : 1;
          st.dir = { x: st.dir.x + (g.dir.x - st.dir.x) * a, y: st.dir.y + (g.dir.y - st.dir.y) * a };
          if (!st.manual) {
            st.c = { x: st.c.x + (g.x - st.c.x) * a, y: st.c.y + (g.y - st.c.y) * a };
            st.R = st.R + (g.R - st.R) * a;
            status(g.deLado ? '✓ Achei. Esse é o seu bumbum no dia 21' : 'Vira de LADO pra ver melhor');
          }
          if (!st.found) { st.found = true; track('espelho_pose_found', { de_lado: g.deLado }); }
        } else if (!st.found && !st.manual) status('Procurando você… fica de lado, do ombro ao joelho');
      }
      const target = st.hold ? 0 : ((st.found || st.manual) ? st.kTarget : 0);
      st.k += (target - st.k) * (st.hold ? 0.5 : 0.08);
      draw(G, st.k);
    };
    tick();
    setTimeout(() => { if (alive && !st.found && !st.manual) status('Toca no seu bumbum na tela 👇'); }, 9000);
  }

  return { stop };
}
