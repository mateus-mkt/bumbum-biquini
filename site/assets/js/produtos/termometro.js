/* TERMÔMETRO DO INCHAÇO — diário de percepção (localStorage `eb_termometro`: { 'AAAA-MM-DD': { m: 1-5, n: 1-5, g: [ids] } }).
   Só no aparelho. Não é diagnóstico nem medida: é ela anotando como a barriga está e o que fez no dia. */
const K = 'eb_termometro';
const ler = () => { try { return JSON.parse(localStorage.getItem(K) || '{}'); } catch (e) { return {}; } };
const gravar = d => { try { localStorage.setItem(K, JSON.stringify(d)); } catch (e) { /* ok */ } };
export const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dia = (k = ymd()) => ler()[k] || {};
export function marcarNivel(periodo, v, k = ymd()) { const d = ler(); d[k] = { ...(d[k] || {}), [periodo]: v }; gravar(d); }
export function alternarGatilho(id, k = ymd()) {
  const d = ler(); const x = d[k] = d[k] || {}; const g = new Set(x.g || []);
  g.has(id) ? g.delete(id) : g.add(id); x.g = [...g]; gravar(d);
}
export function ultimos(n = 14) {
  const d = ler(), out = [];
  for (let i = n - 1; i >= 0; i--) { const t = new Date(); t.setDate(t.getDate() - i); const k = ymd(t); out.push({ k, ...(d[k] || {}) }); }
  return out;
}
/* Gráfico SVG (manhã = marinho, noite = terracota). Linhas só ligam pontos consecutivos marcados. */
export function graficoSVG(dias) {
  const W = 320, H = 130, px = 14, py = 12, n = dias.length;
  const x = i => px + (i * (W - 2 * px)) / Math.max(1, n - 1), y = v => H - py - ((v - 1) * (H - 2 * py)) / 4;
  const serie = (key, cor) => {
    let d = '', pts = '';
    dias.forEach((o, i) => { const v = o[key]; if (!v) return; d += (d && dias[i - 1]?.[key] ? 'L' : 'M') + `${x(i).toFixed(1)} ${y(v).toFixed(1)} `; pts += `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3.4" fill="${cor}"/>`; });
    return `<path d="${d}" fill="none" stroke="${cor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>${pts}`;
  };
  const grade = [1, 3, 5].map(v => `<line x1="${px}" x2="${W - px}" y1="${y(v)}" y2="${y(v)}" stroke="#e6ddd0" stroke-dasharray="3 4"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="termo-svg" role="img" aria-label="Gráfico dos últimos ${n} dias: 1 é barriga leve, 5 é bem estufada">${grade}${serie('m', '#1F3A4D')}${serie('n', '#C4664A')}</svg>`;
}
/* Insight "feito pra você": compara a média da noite nos dias com × sem cada hábito (precisa de ≥ 3 dias de cada lado). */
export function insights(GATILHOS) {
  const d = ler(), regs = Object.values(d).filter(x => x.n);
  const res = [];
  GATILHOS.forEach(g => {
    const com = regs.filter(x => (x.g || []).includes(g.id)).map(x => x.n), sem = regs.filter(x => !(x.g || []).includes(g.id)).map(x => x.n);
    if (com.length < 3 || sem.length < 3) return;
    const m = a => a.reduce((s, v) => s + v, 0) / a.length;
    const dif = m(com) - m(sem);
    if (Math.abs(dif) >= 0.5) res.push({ g, dif, com: m(com), sem: m(sem), nCom: com.length, nSem: sem.length });
  });
  return res.sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif)).slice(0, 3);
}
