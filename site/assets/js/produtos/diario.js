/* DIÁRIO DA EVOLUÇÃO — fotos e medidas SÓ NO APARELHO (IndexedDB `eb_diario` + localStorage `eb_medidas`). Nada sobe para a internet.
   Compartilhar só por ação dela (Web Share / download). O vídeo-resumo é gerado no aparelho com canvas + MediaRecorder;
   sem suporte, o plano B é uma imagem com as fotos lado a lado. */
const DB = 'eb_diario', ST = 'fotos';
const abrir = () => new Promise((res, rej) => {
  if (!window.indexedDB) return rej(new Error('sem indexedDB'));
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id', autoIncrement: true });
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const tx = async (modo, fn) => { const db = await abrir(); return new Promise((res, rej) => { const t = db.transaction(ST, modo), s = t.objectStore(ST), r = fn(s); t.oncomplete = () => res(r.result); t.onerror = () => rej(t.error); }); };

export const suportado = () => !!window.indexedDB;
export const listar = async () => ((await tx('readonly', s => s.getAll())) || []).sort((a, b) => a.ts - b.ts);
export const remover = id => tx('readwrite', s => s.delete(id));

/* reduz para no máx. 1080 px no lado maior e comprime (JPEG) para não lotar o armazenamento */
export async function reduzir(file, max = 1080) {
  const bmp = await (window.createImageBitmap ? createImageBitmap(file) : new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }));
  const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight, k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(b => res(b), 'image/jpeg', 0.86));
}
export async function salvarFoto(file, { dia = null, tipo = 'costas' } = {}) {
  const blob = await reduzir(file);
  const ts = Date.now();
  await tx('readwrite', s => s.add({ ts, dia, tipo, blob }));
  return ts;
}

/* medidas em cm (opcional): { 'AAAA-MM-DD': { quadril, cintura, coxa } } */
const KM = 'eb_medidas';
export const medidas = () => { try { return JSON.parse(localStorage.getItem(KM) || '{}'); } catch (e) { return {}; } };
export function salvarMedida(k, m) { const d = medidas(); d[k] = { ...(d[k] || {}), ...m }; try { localStorage.setItem(KM, JSON.stringify(d)); } catch (e) { /* ok */ } }

/* ---------- vídeo-resumo ---------- */
const imgDe = blob => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); });
function cobrir(ctx, img, W, H) {
  const k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k;
  ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
}
export function videoSuportado() {
  return !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream && pickMime());
}
function pickMime() { return ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(m => window.MediaRecorder?.isTypeSupported?.(m)) || ''; }
/* fotos: [{ts, dia, blob}], ordem cronológica. Retorna { blob, ext, tipo:'video' } ou { blob, ext:'jpg', tipo:'imagem' } (plano B). */
export async function resumo(fotos, { nome = '' } = {}) {
  const imgs = await Promise.all(fotos.map(f => imgDe(f.blob)));
  const W = 720, H = 960;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const rotulo = (f, i) => f.dia ? `Dia ${f.dia}` : new Date(f.ts).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  const quadro = (i, a = 1, prox = null, pa = 0) => {
    ctx.fillStyle = '#1F3A4D'; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1; cobrir(ctx, imgs[i], W, H);
    if (prox !== null) { ctx.globalAlpha = pa; cobrir(ctx, imgs[prox], W, H); ctx.globalAlpha = 1; }
    const g = ctx.createLinearGradient(0, H - 190, 0, H); g.addColorStop(0, 'rgba(31,58,77,0)'); g.addColorStop(1, 'rgba(31,58,77,.9)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 190, W, 190);
    ctx.fillStyle = '#fff'; ctx.font = '800 44px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(rotulo(fotos[prox !== null && pa > 0.5 ? prox : i], i), 36, H - 92);
    ctx.font = '600 26px sans-serif'; ctx.fillStyle = '#FFD54A';
    ctx.fillText(nome ? `A evolução de ${nome}` : 'Minha evolução · Efeito Biquíni', 36, H - 48);
  };
  if (!videoSuportado() || imgs.length < 2) {
    /* plano B: imagem com as fotos lado a lado (máx. 4) */
    const n = Math.min(imgs.length, 4), w = 540, h = 720;
    const o = document.createElement('canvas'); o.width = w * n; o.height = h + 90;
    const x = o.getContext('2d'); x.fillStyle = '#1F3A4D'; x.fillRect(0, 0, o.width, o.height);
    const idx = imgs.length <= 4 ? imgs.map((_, i) => i) : [0, Math.floor(imgs.length / 3), Math.floor(2 * imgs.length / 3), imgs.length - 1];
    idx.forEach((ii, j) => { x.save(); x.beginPath(); x.rect(j * w, 0, w, h); x.clip(); const k = Math.max(w / imgs[ii].width, h / imgs[ii].height); x.drawImage(imgs[ii], j * w + (w - imgs[ii].width * k) / 2, (h - imgs[ii].height * k) / 2, imgs[ii].width * k, imgs[ii].height * k); x.restore(); x.fillStyle = '#fff'; x.font = '800 34px sans-serif'; x.textAlign = 'center'; x.fillText(rotulo(fotos[ii], ii), j * w + w / 2, h + 58); });
    const blob = await new Promise(r => o.toBlob(r, 'image/jpeg', 0.9));
    return { blob, ext: 'jpg', tipo: 'imagem' };
  }
  const mime = pickMime(), stream = c.captureStream(30), rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 });
  const parts = []; rec.ondataavailable = e => e.data.size && parts.push(e.data);
  const fim = new Promise(r => { rec.onstop = r; });
  rec.start(250);
  const HOLD = 1400, FADE = 500;
  for (let i = 0; i < imgs.length; i++) {
    quadro(i);
    await new Promise(r => setTimeout(r, HOLD));
    if (i < imgs.length - 1) {
      const t0 = performance.now();
      await new Promise(res => { const f = () => { const p = Math.min(1, (performance.now() - t0) / FADE); quadro(i, 1, i + 1, p); p < 1 ? requestAnimationFrame(f) : res(); }; f(); });
    }
  }
  quadro(imgs.length - 1); await new Promise(r => setTimeout(r, 900));
  rec.stop(); await fim;
  return { blob: new Blob(parts, { type: mime.split(';')[0] }), ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm', tipo: 'video' };
}
export async function compartilharOuBaixar(blob, nome, titulo = 'Minha evolução') {
  const file = new File([blob], nome, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: titulo }); return 'compartilhado'; } catch (e) { if (e.name === 'AbortError') return 'cancelado'; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  return 'baixado';
}
