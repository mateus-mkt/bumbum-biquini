/* Progresso do programa (modelo do app de referência, regras próprias):
   - "dia de hoje" = primeiro dia ainda NÃO concluído (sequencial). ?dia=N só para teste.
   - progresso guardado por "programa:dia" → ISO da conclusão. Local (localStorage) + n8n por e-mail (CONFIG.n8n.progresso).
   - sequência = dias de calendário seguidos com ritual feito; ESCUDOS cobrem 1 dia perdido cada (começa com 2;
     +1 ao concluir 7 dias, +1 ao concluir 14).
   - conquistas por marcos de dias concluídos: 3, 7, 14, 21. */
import { CONFIG } from './config.js';
import { store } from './attribution.js';
import { postJSON } from './outbox.js';
import { userEmail, diaTeste, has } from './entitlements.js';

const KEY = 'eb_prog';

export const MARCOS = [
  { n: 3,  id: 'sinal',   nome: 'Primeiro Sinal',   ico: '✨', texto: '3 dias feitos. O bumbum já percebeu que voltou a ter trabalho.' },
  { n: 7,  id: 'habito',  nome: 'Hábito Feito',     ico: '🔥', texto: 'Semana 1 completa. Você ganhou +1 escudo de sequência.', escudo: 1 },
  { n: 14, id: 'acordado',nome: 'Bumbum Acordado',  ico: '🍑', texto: 'Metade dos 21 dias. Você ganhou +1 escudo de sequência.', escudo: 1 },
  { n: 21, id: 'efeito',  nome: 'Efeito Biquíni',   ico: '👙', texto: '21 dias. O ritual virou rotina. O bumbum acordou.' },
];
export const ESCUDOS_INICIAIS = 2;
export const ESCUDOS_ANTI = 3;   // Plano Anti-Desistência (Bumbum Sob Medida): +3 escudos

const all = () => store.get(KEY) || {};
const k = (prog, dia) => `${prog}:${dia}`;

/* migra o histórico antigo (eb_ritual.days) uma vez */
(function migrar() {
  const old = store.get('eb_ritual');
  if (!old?.days || store.get('eb_prog_migrado')) return;
  const p = all();
  Object.entries(old.days).forEach(([d, iso]) => { if (!p[k('ritual', d)]) p[k('ritual', d)] = iso; });
  store.set(KEY, p); store.set('eb_prog_migrado', 1);
})();

export const feito = (prog, dia) => !!all()[k(prog, dia)];
export const feitos = (prog, dias) => Array.from({ length: dias }, (_, i) => i + 1).filter(d => feito(prog, d));
export const total = (prog, dias) => feitos(prog, dias).length;

/* primeiro dia não concluído; dias+1 = programa completo */
export function diaAtual(prog, dias) {
  const t = diaTeste();
  if (t) return Math.min(t, dias + 1);
  for (let d = 1; d <= dias; d++) if (!feito(prog, d)) return d;
  return dias + 1;
}

export function marcar(prog, dia) {
  const p = all();
  if (!p[k(prog, dia)]) { p[k(prog, dia)] = new Date().toISOString(); store.set(KEY, p); salvarRemoto(prog, dia); }
  return { novos: marcosAtingidos(prog, 21).filter(m => !jaViu(m.id)) };   // conquistas ainda não comemoradas
}
const viu = () => store.get('eb_marcos_vistos') || {};
export const jaViu = id => !!viu()[id];
export const marcarVisto = id => { const v = viu(); v[id] = 1; store.set('eb_marcos_vistos', v); };
export const marcosAtingidos = (prog, dias) => MARCOS.filter(m => m.n <= total(prog, dias));

/* ---------- sequência + escudos (simulação dia a dia, sempre recalculável) ---------- */
const diaKey = iso => { const d = new Date(iso); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
export function sequencia(prog, dias, hoje = new Date()) {
  const datas = feitos(prog, dias).map(d => ({ d, t: diaKey(all()[k(prog, d)]) })).sort((a, b) => a.t - b.t);
  let escudos = ESCUDOS_INICIAIS + (has('acelerador') ? ESCUDOS_ANTI : 0), seq = 0, melhor = 0, usados = 0;
  if (!datas.length) return { seq: 0, melhor: 0, escudos, usados, hojeFeito: false };
  const set = new Set(datas.map(x => x.t));
  const t0 = datas[0].t, tH = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
  let concl = 0;
  const cur = new Date(t0);
  for (let t = cur.getTime(); t <= tH; cur.setDate(cur.getDate() + 1), t = cur.getTime()) {
    if (set.has(t)) {
      seq++; melhor = Math.max(melhor, seq);
      const n = datas.filter(x => x.t === t).length; concl += n;
      MARCOS.forEach(m => { if (m.escudo && concl - n < m.n && concl >= m.n) escudos += m.escudo; });
    } else if (t < tH) {
      if (escudos > 0) { escudos--; usados++; } else seq = 0;
    }
  }
  return { seq, melhor, escudos, usados, hojeFeito: set.has(tH) };
}

/* ---------- n8n (opcional): progresso por e-mail ---------- */
function salvarRemoto(prog, dia) {
  const e = userEmail();
  if (CONFIG.n8n.progresso && e) postJSON(CONFIG.n8n.progresso, { e, programa: prog, dia, done: true, at: new Date().toISOString() });
}
export async function carregarRemoto() {
  const e = userEmail();
  if (!CONFIG.n8n.progresso || !e) return false;
  try {
    const r = await fetch(`${CONFIG.n8n.progresso}?e=${encodeURIComponent(e)}`, { cache: 'no-store' });
    const j = await r.json();
    if (!j?.days) return false;
    const p = all(); let mudou = false;
    Object.entries(j.days).forEach(([key, iso]) => { if (!p[key]) { p[key] = iso; mudou = true; } });
    if (mudou) store.set(KEY, p);
    return mudou;
  } catch (err) { return false; }
}

/* data (ISO) em que o N-ésimo dia foi concluído = data da conquista de N dias */
export function dataMarco(prog, dias, n) {
  const d = feitos(prog, dias).map(x => all()[k(prog, x)]).sort();
  return d[n - 1] || null;
}
