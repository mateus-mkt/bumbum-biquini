/* Telas visuais da BARRIGA (Termômetro do Inchaço, respiração guiada, Pausa Anti-Estufa) e do SHOT (cards com timer de infusão, agenda visual). */
import * as BA from './produtos/barriga.js';
import * as CH from './produtos/chas.js';
import * as TE from './produtos/termometro.js';

const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const alertasHTML = l => `<div class="card alerta"><b>🤍 Antes de começar</b><ul>${l.map(a => `<li>${a}</li>`).join('')}</ul></div>`;

/* ----- Termômetro ----- */
export function termometroHTML(ctx) {
  const hoje = TE.dia(), dias = TE.ultimos(14);
  const nivel = (per, rot) => `<div class="termo-row"><b>${rot}</b><div class="niveis">${BA.NIVEIS.map(n => `<button class="nivel ${hoje[per] === n.v ? 'on' : ''}" data-termo="${per}|${n.v}" aria-label="${n.t}" title="${n.t}"><span>${n.ico}</span><small>${n.v}</small></button>`).join('')}</div></div>`;
  const gat = (hoje.g || []);
  const ins = TE.insights(BA.GATILHOS);
  const nMarc = dias.filter(d => d.m || d.n).length;
  return `<div class="card termo"><small class="rc-eye">🌡️ TERMÔMETRO DO INCHAÇO · HOJE</small>
    <p class="small muted">1 é barriga leve, 5 é bem estufada. É só como você se sente: não é medida nem diagnóstico.</p>
    ${nivel('m', '☀️ Manhã')}${nivel('n', '🌙 Noite')}
    <p class="small"><b>O que rolou hoje</b></p><div class="chips gat">${BA.GATILHOS.map(g => `<button class="chip ${gat.includes(g.id) ? 'on' : ''}" data-termo-g="${g.id}">${g.t}</button>`).join('')}</div>
    ${TE.graficoSVG(dias)}<p class="small muted legenda"><i class="lm"></i> manhã <i class="ln"></i> noite · últimos 14 dias${nMarc ? '' : ' · marque hoje para começar o gráfico'}</p>
    ${ins.length ? `<div class="tip">${ins.map(i => `💡 Nos dias em que você marcou “${i.g.t}”, a barriga à noite ficou em média <b>${i.com.toFixed(1)}</b> (nos outros, ${i.sem.toFixed(1)}).`).join('<br>')}<br><small>Baseado só nos seus registros. É uma pista, não uma conclusão.</small></div>` : '<p class="small muted">Com uns 6 dias de registro, o app mostra o que parece pesar e o que ajuda no SEU corpo.</p>'}</div>`;
}
export function bindTermometro(v, ctx) {
  v.querySelectorAll('[data-termo]').forEach(b => b.addEventListener('click', () => { const [p, n] = b.dataset.termo.split('|'); TE.marcarNivel(p, +n); ctx.track('termometro_marca', { periodo: p, nivel: +n }); ctx.render(); }));
  v.querySelectorAll('[data-termo-g]').forEach(b => b.addEventListener('click', () => { TE.alternarGatilho(b.dataset.termoG); ctx.render(); }));
}

/* ----- Respiração guiada (bolinha que sobe e desce; sem apneia) ----- */
export function respiracaoHTML() {
  const R = BA.RESPIRACAO;
  return `<div class="card step resp"><h3>🫁 ${R.t}</h3>${alertasHTML(R.alertas)}
    <div class="resp-box" id="resp" data-ciclos="${R.ritmo.ciclos}" data-in="${R.ritmo.inspira}" data-out="${R.ritmo.solta}"><div class="resp-bola"><span id="resp-txt">Toque para começar</span></div><small id="resp-cont"></small></div>
    <button class="btn grad" id="resp-go">▶ Começar (${R.ritmo.ciclos} respirações)</button>
    <ol>${R.passos.map(p => `<li>${p}</li>`).join('')}</ol></div>`;
}
export function pausaHTML() {
  const P = BA.PAUSA, tot = P.etapas.reduce((s, e) => s + e.s, 0);
  return `<div class="card step pausa"><small class="rc-eye">⏸ PAUSA ANTI-ESTUFA · ${Math.round(tot / 60)} MIN</small><h3>${P.d}</h3>${alertasHTML(P.alertas)}
    <div id="pausa-box" class="pausa-box"><b id="pausa-t">${P.etapas[0].t}</b><p id="pausa-d">${P.etapas[0].d}</p><div class="pausa-ring"><span id="pausa-s">${fmt(tot)}</span></div></div>
    <button class="btn grad" id="pausa-go">▶ Começar a pausa</button></div>`;
}
export function bindCorpo(v, ctx) {
  const resp = v.querySelector('#resp');
  if (resp) {
    const go = v.querySelector('#resp-go'); let run = null;
    go.onclick = () => {
      if (run) { clearInterval(run); run = null; go.textContent = '▶ Recomeçar'; resp.classList.remove('in', 'out'); return; }
      const nIn = +resp.dataset.in, nOut = +resp.dataset.out, ciclos = +resp.dataset.ciclos;
      let c = 0, t = 0, fase = 'in'; go.textContent = '⏸ Parar'; ctx.track('respiracao_start', {});
      const set = () => { resp.classList.toggle('in', fase === 'in'); resp.classList.toggle('out', fase === 'out'); resp.style.setProperty('--d', (fase === 'in' ? nIn : nOut) + 's'); v.querySelector('#resp-txt').textContent = fase === 'in' ? 'Inspira pelo nariz' : 'Solta devagar'; v.querySelector('#resp-cont').textContent = `${c + 1} de ${ciclos}`; };
      set();
      run = setInterval(() => { if (!resp.isConnected) { clearInterval(run); run = null; return; } t++; if (fase === 'in' && t >= nIn) { fase = 'out'; t = 0; set(); } else if (fase === 'out' && t >= nOut) { c++; if (c >= ciclos) { clearInterval(run); run = null; resp.classList.remove('in', 'out'); v.querySelector('#resp-txt').textContent = 'Pronto. Respire normal.'; go.textContent = '▶ Fazer de novo'; ctx.track('respiracao_fim', {}); try { navigator.vibrate?.(150); } catch (e) { /* ok */ } return; } fase = 'in'; t = 0; set(); } }, 1000);
    };
  }
  const pb = v.querySelector('#pausa-go');
  if (pb) {
    let iv = null;
    pb.onclick = () => {
      if (iv) { clearInterval(iv); iv = null; pb.textContent = '▶ Recomeçar'; return; }
      const E = BA.PAUSA.etapas, tot = E.reduce((s, e) => s + e.s, 0); let e = 0, t = 0, el = 0; pb.textContent = '⏸ Parar'; ctx.track('pausa_start', {});
      const show = () => { v.querySelector('#pausa-t').textContent = E[e].t; v.querySelector('#pausa-d').textContent = E[e].d; };
      show();
      iv = setInterval(() => { if (!pb.isConnected) { clearInterval(iv); iv = null; return; } t++; el++; v.querySelector('#pausa-s').textContent = fmt(Math.max(0, tot - el)); if (t >= E[e].s) { e++; t = 0; try { navigator.vibrate?.(120); } catch (x) { /* ok */ } if (e >= E.length) { clearInterval(iv); iv = null; v.querySelector('#pausa-t').textContent = 'Pausa feita ✓'; v.querySelector('#pausa-d').textContent = 'Volte ao seu dia mais leve.'; pb.textContent = '▶ Fazer de novo'; ctx.track('pausa_fim', {}); return; } show(); } }, 1000);
    };
  }
  /* chá: timer de infusão */
  v.querySelectorAll('[data-infusao]').forEach(b => b.addEventListener('click', () => {
    const out = b.nextElementSibling; let s = +b.dataset.infusao * 60; b.hidden = true; out.hidden = false; ctx.track('cha_timer', { cha: b.dataset.cha });
    const f = () => { out.textContent = s > 0 ? `⏱ Infusão: ${fmt(s)}` : 'Pronto! Coe e tome morno ☕'; if (s-- <= 0) { clearInterval(iv); try { navigator.vibrate?.([200, 100, 200]); } catch (e) { /* ok */ } } };
    f(); const iv = setInterval(f, 1000);
  }));
}

/* ----- Shot: cards com foto + timer ----- */
export function chaCardsHTML(ctx) {
  return `<div class="cha-grid">${CH.CHAS.map(c => `<details class="card chacard"><summary><span class="cha-foto"><img src="/assets/img/chas/${c.id}.webp" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('i'),{textContent:'${c.ico}'}))"></span><b>${c.nome}</b><small>${c.resumo}</small></summary>
    <p><b>Quando tomar:</b> ${c.quando}</p>
    <p class="err">⚠️ ${c.alerta}</p><a class="btn ghost sm" href="#cha/receitas">Ver a receita →</a></details>`).join('')}</div>`;
}
/* ----- Shot: aba Receitas (ingredientes, passo a passo, timer) ----- */
export function chaReceitasHTML() {
  return `<div class="card"><b>☕ 7 receitas de chá</b><p>Todas sem açúcar, para 1 xícara. Abra a receita, toque no timer e deixe a infusão no ponto certo.</p></div>
  <div class="cha-grid cha-rec">${CH.CHAS.map(c => { const r = CH.RECEITAS[c.id]; return `<details class="card chacard cha-receita" id="rc-${c.id}"><summary><span class="cha-foto"><img src="/assets/img/chas/${c.id}.webp" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('i'),{textContent:'${c.ico}'}))"></span><b>${c.nome}</b><small>⏱ ${c.min} min · ${r.rende}</small></summary>
    <h4>Ingredientes</h4><ul class="ing">${r.ing.map(i => `<li>${i}</li>`).join('')}</ul>
    <h4>Modo de preparo</h4><ol class="passos">${r.passos.map(p => `<li>${p}</li>`).join('')}</ol>
    <button class="btn grad sm" data-infusao="${c.min}" data-cha="${c.id}">⏱ Timer de ${c.min} min</button><div class="coz-timer" hidden></div>
    <p><b>Quando tomar:</b> ${c.quando}</p><p class="dica-cha">💡 ${r.dica}</p>
    <p class="err">⚠️ ${c.alerta}</p></details>`; }).join('')}</div>`;
}
/* agenda visual: grade dia × (manhã/tarde/noite) com o dia de hoje destacado */
export function agendaVisualHTML() {
  const dow = (new Date().getDay() + 6) % 7;
  return `<div class="agenda-v">${CH.AGENDA.map((a, i) => `<div class="ag-dia ${i === dow ? 'hoje' : ''}"><b>${a.dia.slice(0, 3)}</b><span>☀️ ${a.manha}</span><span>🌤️ ${a.tarde}</span><span>🌙 ${a.noite}</span></div>`).join('')}</div>`;
}
