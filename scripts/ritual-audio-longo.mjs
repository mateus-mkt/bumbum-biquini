// Monta o "Ritual em Áudio" (7 min e 3 min) juntando as falas JÁ gravadas do ritual (ritual-audio-map.js) numa linha do tempo.
// Uso: node scripts/ritual-audio-longo.mjs   (precisa de ffmpeg). Saída: site/assets/audio/ritual-longo/{ritual-7min,ritual-3min}.mp3 + site/assets/js/ritual-longo-map.js
import { RITUAL, PREP, ENCERRAMENTO } from '../site/assets/js/ritual-data.js';
import { AUDIO } from '../site/assets/js/ritual-audio-map.js';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIR = path.join(ROOT, 'site/assets/audio/ritual');
const OUT = path.join(ROOT, 'site/assets/audio/ritual-longo');
mkdirSync(OUT, { recursive: true });
const SR = 24000, SEM = 2;
const prepLen = p => Math.max(PREP, (AUDIO[p.fala]?.d || 0) + 0.8);

function pcm(file) { return new Int16Array(execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 's16le', '-ac', '1', '-ar', String(SR), '-'], { maxBuffer: 1 << 28 }).buffer.slice(0)); }
const cache = {};
const voz = txt => (cache[txt] ??= pcm(path.join(DIR, AUDIO[txt].f)));
function beep(f, d, vol = 0.18) { const n = Math.floor(SR * d), a = new Int16Array(n); for (let i = 0; i < n; i++) a[i] = Math.round(Math.sin(2 * Math.PI * f * i / SR) * 32767 * vol * Math.exp(-4 * i / n)); return a; }

function monta(ids, nome) {
  const passos = ids.map(id => RITUAL.find(p => p.id === id));
  const total = passos.reduce((s, p) => s + prepLen(p) + p.work, 0) + 6;
  const buf = new Int16Array(Math.ceil((total + 2) * SR));
  const mix = (a, at) => { const o = Math.floor(at * SR); for (let i = 0; i < a.length && o + i < buf.length; i++) buf[o + i] = Math.max(-32768, Math.min(32767, buf[o + i] + a[i])); };
  let t = 0, falaAte = 0;
  const say = (txt, at, force) => { if (!AUDIO[txt]) return; if (!force && at < falaAte) return; mix(voz(txt), at); falaAte = at + AUDIO[txt].d; };
  passos.forEach(p => {
    mix(beep(660, 0.14), t); say(p.fala, t + 0.1, true);
    const w0 = t + prepLen(p); mix(beep(990, 0.22), w0);
    const r = p.ritmo(SEM); let off = 0, k = 0;
    while (off < p.work - 0.5) { say(r[k % r.length][0], w0 + off, false); off += r[k % r.length][1]; k++; }
    for (let s = 3; s >= 1; s--) if (p.work - s > 0) mix(beep(520, 0.08), w0 + p.work - s);
    t = w0 + p.work;
  });
  mix(beep(990, 0.3), t); mix(beep(1320, 0.4), t + 0.25); say(ENCERRAMENTO, t + 0.8, true);
  const dur = t + 0.8 + (AUDIO[ENCERRAMENTO]?.d || 3) + 0.5;
  const tmp = mkdtempSync(path.join(tmpdir(), 'rl-')), raw = path.join(tmp, 'a.raw');
  writeFileSync(raw, Buffer.from(buf.buffer, 0, Math.ceil(dur * SR) * 2));
  const f = path.join(OUT, nome);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 's16le', '-ar', String(SR), '-ac', '1', '-i', raw, '-codec:a', 'libmp3lame', '-b:a', '64k', f]);
  return { f: nome, d: Math.round(dur) };
}
const mapa = {
  completo: monta(RITUAL.map(p => p.id), 'ritual-7min.mp3'),
  curto: monta(['acordar', 'ponte', 'ponte-segura', 'final'], 'ritual-3min.mp3'),
};
writeFileSync(path.join(ROOT, 'site/assets/js/ritual-longo-map.js'), `/* GERADO por scripts/ritual-audio-longo.mjs. Não editar à mão. */\nexport const LONGO = ${JSON.stringify(mapa, null, 1)};\n`);
console.log(mapa);
