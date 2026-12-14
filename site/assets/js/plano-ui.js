/* Telas do BUMBUM SOB MEDIDA (rota #plano/<seção>[/<id>]): Meu plano · Diário · Lupa · Áudio · Receitas · Constância.
   Recebe `ctx` do app-main (helpers e estado do app) para não duplicar nada. Tudo local; só o que o app já envia vai ao n8n. */
import { CLIPS, RITUAL, PREP } from './ritual-data.js';
import { LONGO } from './ritual-longo-map.js';
import * as SM from './produtos/sobmedida.js';
import { LUPA, VELOCIDADES, DUVIDAS, TEMAS } from './produtos/lupa.js';
import * as DI from './produtos/diario.js';
import { RECEITAS, MOMENTOS, receitaDe, listaDe } from './produtos/receitas.js';
import { sequencia, ESCUDOS_INICIAIS, ESCUDOS_ANTI } from './progresso.js';

const TABS = [['plano', 'Meu plano'], ['diario', 'Diário'], ['lupa', 'Lupa'], ['audio', 'Áudio'], ['receitas', 'Receitas'], ['constancia', 'Constância']];
const st = { clip: 0, vel: 0.5, tema: 'todos', busca: '', mom: 'todos', antes: null, depois: null };
const lerJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch (e) { return d; } };
const fmtMin = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export const perfilAtual = ctx => SM.perfilDe(ctx.A, ctx.ONB(), lerJSON('eb_chat', {}), lerJSON('eb_curto', {}));

export function planoView(sec, ctx, id) {
  sec = TABS.some(t => t[0] === sec) ? sec : 'plano';
  const head = `<div class="eyebrow">✅ Bumbum Sob Medida</div><h2>O ritual acorda. <mark>O seu plano faz chegar.</mark></h2>${ctx.sub('plano', TABS, sec)}`;
  ctx.track('plano_view', { sec });
  return head + ({ plano: meuPlano, diario: diario, lupa: lupa, audio: audio, receitas: receitas, constancia: constancia }[sec])(ctx, id);
}

/* ---------------- Meu plano ---------------- */
function meuPlano(ctx) {
  const p = perfilAtual(ctx);
  if (!SM.perfilOk(p)) {
    return `<p class="lead">Para montar o seu plano, preciso de 3 respostas rápidas (o seu teste não está neste aparelho).</p>
      <form class="card" id="curto">${SM.PERGUNTAS_CURTAS.map(q => `<fieldset><legend>${q.q}</legend>${q.o.map(([v, l]) => `<label class="opt"><input type="radio" name="${q.k}" value="${v}" required><span>${l}</span></label>`).join('')}</fieldset>`).join('')}
      <button class="btn grad" type="submit">Montar o meu plano</button></form>`;
  }
  const cards = SM.cartoes(p).map(c => `<div class="card plano-card"><span class="pc-ico">${c.ico}</span><div><small class="rc-eye">${c.t.toUpperCase()}</small><b>${ctx.esc(c.v)}</b><p>${ctx.esc(c.d)}</p>${c.link ? `<a class="lnk" href="#plano/${c.link}">Ver ${c.link === 'lupa' ? 'a Lupa' : 'a Constância'} →</a>` : ''}${c.href ? `<a class="lnk" href="${c.href}">Abrir o bônus →</a>` : ''}</div></div>`).join('');
  const rot = SM.rotina(p).map(r => `<li><span>${r.q}</span><div><b>${r.t}</b><p>${r.d}</p></div></li>`).join('');
  const corrido = SM.DIA_CORRIDO.map(id => RITUAL.find(x => x.id === id)).map(x => `<li>${x.nome} <em>${x.work}s</em></li>`).join('');
  return `<h3>O seu perfil</h3><p class="small muted">Montado só com as suas respostas, neste aparelho. É um perfil para adaptar a sua rotina, não um diagnóstico.</p>
    <div class="plano-cards">${cards}</div>
    <h3>A sua rotina</h3><ol class="rotina">${rot}</ol>
    <button class="btn grad" id="lembrete">⏰ Pôr na minha agenda (ritual diário)</button>
    <div class="card step"><h3>Dia corrido: versão de 3 minutos</h3><p>Os mesmos movimentos, só os 4 principais. Com o áudio guiando, de olhos fechados.</p><ul class="mini">${corrido}</ul><a class="btn ghost sm" href="#plano/audio">Ouvir a versão de 3 min</a></div>
    <button class="link" id="refazer-curto">Refazer as 3 perguntas</button>`;
}

/* ---------------- Áudio ---------------- */
function audio(ctx) {
  const it = (a, t, d) => `<div class="card audio"><small class="rc-eye">${t}</small><h3>${d}</h3><audio controls preload="none" data-audio="${t}" src="/assets/audio/ritual-longo/${a.f}"></audio><p class="small muted">${fmtMin(a.d)} · pode bloquear a tela e fechar os olhos</p></div>`;
  return `<p class="lead">O mesmo ritual, só na voz. Dá o play, deita e fecha os olhos.</p>
    ${it(LONGO.completo, 'RITUAL COMPLETO', 'Os 9 movimentos, com a voz guiando')}
    ${it(LONGO.curto, 'DIA CORRIDO', 'A versão de 3 minutos, 4 movimentos')}
    <p class="small muted">Dica: se o áudio parar ao bloquear a tela, deixe a tela ligada. Conclua o dia no app depois (o áudio não marca o dia).</p>`;
}

/* ---------------- Lupa ---------------- */
function lupa(ctx) {
  const L = LUPA[st.clip], c = CLIPS[L.clip];
  const sel = `<div class="chips">${LUPA.map((l, i) => `<button class="chip ${i === st.clip ? 'on' : ''}" data-lupa-clip="${i}">${l.nome}</button>`).join('')}</div>`;
  const duv = DUVIDAS.filter(d => (st.tema === 'todos' || d.t === st.tema) && (!st.busca || (d.q + ' ' + d.a).toLowerCase().includes(st.busca.toLowerCase())));
  return `${sel}
    <div class="lupa-video"><video id="lupa-v" src="${c.src}" muted loop playsinline autoplay aria-label="${ctx.esc(L.nome)}"></video><span class="lupa-mark" style="left:${L.x}%;top:${L.y}%"><i></i><b>sinta aqui</b></span></div>
    <div class="chips vel">${VELOCIDADES.map(([v, l]) => `<button class="chip ${v === st.vel ? 'on' : ''}" data-lupa-vel="${v}">${l}</button>`).join('')}</div>
    <div class="card step"><h3>${L.nome}</h3><p><b>Onde sentir:</b> ${L.sente}</p><p class="err">❌ Erro comum: ${L.erro}</p><p class="ok-txt">✅ Certo: ${L.certo}</p><p class="small muted">💡 ${L.dica}</p></div>
    <h3>Tira-dúvidas</h3>
    <input class="busca" id="duv-busca" type="search" placeholder="Buscar: coxa, lombar, esqueci um dia…" value="${ctx.esc(st.busca)}">
    <div class="chips">${TEMAS.map(([k, l]) => `<button class="chip ${k === st.tema ? 'on' : ''}" data-duv-tema="${k}">${l}</button>`).join('')}</div>
    <div id="duv-lista">${duvidasHTML(duv, ctx)}</div>
    <p class="small muted">Conteúdo informativo sobre a execução dos movimentos. Não substitui orientação de profissional de saúde. Dor forte ou que persiste: pare e procure atendimento.</p>`;
}
const duvidasHTML = (l, ctx) => l.length ? l.map(d => `<details class="card"><summary><b>${ctx.esc(d.q)}</b></summary><p>${ctx.esc(d.a)}</p></details>`).join('') : '<p class="small muted">Nenhuma dúvida encontrada. Tente outra palavra.</p>';

/* ---------------- Constância (Plano Anti-Desistência) ---------------- */
function constancia(ctx) {
  const seq = sequencia('ritual', ctx.DIAS);
  const perdeu = !seq.hojeFeito && seq.usados > 0;
  const msg = SM.mensagemDo(ctx.DAY, perdeu);
  return `<p class="lead">A maioria desiste por volta do dia 4. Aqui está o que mantém você no jogo.</p>
    <div class="card"><small class="rc-eye">🛡️ SEUS ESCUDOS</small><h3>${seq.escudos} ${seq.escudos === 1 ? 'escudo' : 'escudos'} · 🔥 ${seq.seq} ${seq.seq === 1 ? 'dia seguido' : 'dias seguidos'}</h3>
      <p>Cada escudo cobre 1 dia perdido sem zerar a sequência. Você começa com ${ESCUDOS_INICIAIS + ESCUDOS_ANTI} (${ESCUDOS_INICIAIS} do programa + ${ESCUDOS_ANTI} do Sob Medida) e ganha mais aos 7 e 14 dias.</p></div>
    ${msg ? `<div class="tip">💬 ${msg}</div>` : ''}
    <h3>Os seus combinados</h3><p class="small muted">Marque os que valem para você. É a regra para o dia em que a vontade some.</p>
    <div class="card">${SM.COMBINADOS.map((c, i) => ctx.ck('eb_combinados', String(i), c)).join('')}</div>
    <div class="card step"><h3>${SM.MINIMA.t}</h3><p>${SM.MINIMA.d}</p><ol>${SM.MINIMA.passos.map(x => `<li>${x}</li>`).join('')}</ol></div>
    <button class="btn grad" id="lembrete">⏰ Lembrete diário na minha agenda</button>`;
}

/* ---------------- Diário ---------------- */
function diario(ctx) {
  if (!DI.suportado()) return '<p class="lead">O seu navegador não guarda fotos neste modo (navegação privada?). Abra o app no navegador normal para usar o Diário.</p>';
  const hoje = Math.min(ctx.DAY, 21);
  const sug = [1, 7, 14, 21].includes(hoje) ? `<div class="tip">📸 Hoje (dia ${hoje}) é um bom dia para uma foto: mesma roupa, mesma pose e mesma luz de sempre.</div>` : '';
  return `<p class="lead">O espelho engana. A linha do tempo não.</p>
    <p class="privacy">🔒 As suas fotos e medidas ficam <b>só neste aparelho</b>. Nada sobe para a internet e ninguém vê, a menos que você toque em compartilhar. Se trocar de celular ou limpar os dados do navegador, elas se perdem: baixe as que quiser guardar.</p>
    ${sug}
    <div class="card"><h3>Nova foto</h3>
      <div class="chips" id="dia-tipo">${[['costas', 'De costas'], ['lado', 'De lado'], ['frente', 'De frente']].map(([k, l], i) => `<label class="chip ${i === 0 ? 'on' : ''}"><input type="radio" name="tipo" value="${k}" ${i === 0 ? 'checked' : ''} hidden>${l}</label>`).join('')}</div>
      <label class="btn grad file-btn">📷 Tirar ou escolher foto<input type="file" accept="image/*" id="dia-file" hidden></label></div>
    <div id="dia-box"><p class="small muted">Carregando o seu diário…</p></div>
    <div class="card"><h3>Medidas (opcional)</h3><p class="small muted">Em centímetros. Mede só se você quiser: o espelho e a roupa já contam muito.</p>
      <form id="dia-med" class="med"><label>Quadril<input name="quadril" type="number" inputmode="decimal" step="0.1" min="30" max="250"></label><label>Cintura<input name="cintura" type="number" inputmode="decimal" step="0.1" min="30" max="250"></label><label>Coxa<input name="coxa" type="number" inputmode="decimal" step="0.1" min="20" max="150"></label>
      <button class="btn ghost sm" type="submit">Salvar de hoje</button></form><div id="dia-med-lista">${medidasHTML()}</div></div>`;
}
function medidasHTML() {
  const m = DI.medidas(), ks = Object.keys(m).sort();
  if (!ks.length) return '';
  const fmt = k => new Date(k + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
  return `<table class="med-tab"><tr><th></th><th>Quadril</th><th>Cintura</th><th>Coxa</th></tr>${ks.slice(-6).map(k => `<tr><td>${fmt(k)}</td><td>${m[k].quadril ?? '–'}</td><td>${m[k].cintura ?? '–'}</td><td>${m[k].coxa ?? '–'}</td></tr>`).join('')}</table>`;
}
async function preencherDiario(v, ctx) {
  const box = v.querySelector('#dia-box'); if (!box) return;
  let fotos = []; try { fotos = await DI.listar(); } catch (e) { box.innerHTML = '<p class="small muted">Não consegui abrir o diário neste navegador.</p>'; return; }
  fotos.forEach(f => { f.url = f.url || URL.createObjectURL(f.blob); });
  if (!fotos.length) { box.innerHTML = '<p class="small muted">Ainda não há fotos. Tire a primeira hoje: é o seu ponto de partida.</p>'; return; }
  const fmt = f => f.dia ? `Dia ${f.dia}` : new Date(f.ts).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  const opt = (sel) => fotos.map((f, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${fmt(f)} · ${f.tipo}</option>`).join('');
  const a = Math.min(st.antes ?? 0, fotos.length - 1), d = Math.min(st.depois ?? fotos.length - 1, fotos.length - 1);
  box.innerHTML = `<div class="linha-tempo">${fotos.map(f => `<figure><img src="${f.url}" alt="Foto ${fmt(f)}" loading="lazy"><figcaption>${fmt(f)}</figcaption><span class="fig-act"><a href="${f.url}" download="evolucao-${f.ts}.jpg" aria-label="Baixar foto">⬇</a><button data-dia-del="${f.id}" aria-label="Apagar foto">🗑</button></span></figure>`).join('')}</div>
    ${fotos.length >= 2 ? `<div class="card"><h3>Antes × depois</h3>
      <div class="comp" id="comp"><img class="c-a" src="${fotos[a].url}" alt="Antes"><img class="c-d" src="${fotos[d].url}" alt="Depois" style="clip-path:inset(0 0 0 50%)"><i class="c-bar" style="left:50%"></i></div>
      <input type="range" min="0" max="100" value="50" id="comp-r" aria-label="Comparar antes e depois">
      <div class="comp-sel"><label>Antes<select id="comp-a">${opt(a)}</select></label><label>Depois<select id="comp-d">${opt(d)}</select></label></div>
      <button class="btn grad" id="dia-video">🎬 Gerar o vídeo da minha evolução</button><div id="dia-video-out"></div></div>` : '<p class="small muted">Com 2 fotos você já compara o antes e o depois e gera o vídeo da evolução.</p>'}`;
  ctx.fotos = fotos;
  const r = box.querySelector('#comp-r'), im = box.querySelector('.c-d'), bar = box.querySelector('.c-bar');
  r?.addEventListener('input', () => { im.style.clipPath = `inset(0 0 0 ${r.value}%)`; bar.style.left = r.value + '%'; });
  box.querySelector('#comp-a')?.addEventListener('change', e => { st.antes = +e.target.value; box.querySelector('.c-a').src = fotos[st.antes].url; });
  box.querySelector('#comp-d')?.addEventListener('change', e => { st.depois = +e.target.value; im.src = fotos[st.depois].url; });
  box.querySelectorAll('[data-dia-del]').forEach(b => b.addEventListener('click', async () => { if (!confirm('Apagar esta foto do aparelho?')) return; await DI.remover(+b.dataset.diaDel); ctx.track('diario_foto_del'); preencherDiario(v, ctx); }));
  box.querySelector('#dia-video')?.addEventListener('click', async e => {
    const out = box.querySelector('#dia-video-out'); e.target.disabled = true; out.innerHTML = '<p class="small muted">Gerando no seu aparelho… (alguns segundos)</p>';
    try {
      const r2 = await DI.resumo(fotos, { nome: ctx.nm });
      const url = URL.createObjectURL(r2.blob);
      out.innerHTML = `${r2.tipo === 'video' ? `<video src="${url}" controls playsinline class="resumo"></video>` : `<img src="${url}" class="resumo" alt="Fotos lado a lado">`}
        <button class="btn pulse" id="dia-share">📲 Compartilhar</button><a class="btn ghost sm" href="${url}" download="minha-evolucao.${r2.ext}">⬇ Baixar</a>${r2.tipo === 'imagem' ? '<p class="small muted">O seu navegador não grava vídeo: gerei uma imagem com as fotos lado a lado.</p>' : ''}`;
      out.querySelector('#dia-share').onclick = async () => { ctx.track('diario_share', { tipo: r2.tipo }); const res = await DI.compartilharOuBaixar(r2.blob, `minha-evolucao.${r2.ext}`); if (res === 'baixado') ctx.toast('Salvo no seu aparelho.'); };
      ctx.track('diario_resumo', { tipo: r2.tipo, n: fotos.length });
    } catch (err) { out.innerHTML = '<p class="small muted">Não consegui gerar agora. Tente de novo com fotos menores.</p>'; }
    e.target.disabled = false;
  });
}

/* ---------------- Receitas ---------------- */
function receitas(ctx, id) {
  const fav = ctx.map('eb_fav'), lista = Object.keys(ctx.map('eb_lista'));
  const sub2 = `<div class="chips"><a class="chip ${!id || id !== 'lista' ? 'on' : ''}" href="#plano/receitas">Receitas</a><a class="chip ${id === 'lista' ? 'on' : ''}" href="#plano/receitas/lista">🛒 Minha lista (${lista.length})</a></div>`;
  if (id === 'lista') return sub2 + listaMercado(ctx, lista);
  if (id && receitaDe(id)) return detalheReceita(ctx, receitaDe(id), !!fav[id], lista.includes(id));
  const ms = [['todos', 'Todas'], ...Object.entries(MOMENTOS)];
  const rs = RECEITAS.filter(r => st.mom === 'todos' || r.momento.includes(st.mom));
  return `${sub2}<div class="tip">🎁 Presente do Sob Medida: 10 receitas rápidas. Marque as que quer fazer e a lista de mercado se monta sozinha.</div>
    <div class="chips">${ms.map(([k, l]) => `<button class="chip ${k === st.mom ? 'on' : ''}" data-rec-mom="${k}">${l}</button>`).join('')}</div>
    <div class="rec-grid">${rs.map(r => `<a class="rec-card" href="#plano/receitas/${r.id}"><span class="rc-img"><img src="/assets/img/receitas/${r.id}.webp" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('i'),{textContent:'${r.ico}'}))"></span><div><b>${r.t}</b><small>⏱ ${r.tempo} min · ${r.rende}</small></div>${fav[r.id] ? '<em>♥</em>' : ''}</a>`).join('')}</div>
    <p class="small muted">Receitas de culinária para o dia a dia. Não são plano alimentar nem orientação nutricional; se você tem alergia, restrição ou condição de saúde, adapte com o seu profissional.</p>`;
}
function detalheReceita(ctx, r, fav, naLista) {
  const got = ctx.map('eb_ing');
  return `<a class="back" href="#plano/receitas">← Receitas</a>
    <div class="rec-hero"><img src="/assets/img/receitas/${r.id}.webp" alt="${ctx.esc(r.t)}" onerror="this.parentNode.classList.add('semfoto');this.remove()"><span class="rec-ico">${r.ico}</span></div>
    <h2>${r.t}</h2><p class="small muted">⏱ ${r.tempo} min · ${r.rende} · ${r.momento.map(m => MOMENTOS[m]).join(' · ')}</p>
    <div class="rec-acts"><button class="btn ${fav ? 'ghost' : 'grad'} sm" data-rec-fav="${r.id}">${fav ? '♥ Nos favoritos' : '♡ Favoritar'}</button><button class="btn ${naLista ? 'ghost' : 'grad'} sm" data-rec-lista="${r.id}">${naLista ? '✓ Na minha lista' : '🛒 Pôr na minha lista'}</button></div>
    <h3>Ingredientes</h3><div class="card">${r.ing.map(i => ctx.ck('eb_ing', `${r.id}|${i}`, i, 'item')).join('')}</div>
    <h3>Modo de preparo</h3><ol class="passos">${r.passos.map(p => `<li>${p}</li>`).join('')}</ol>
    <div class="tip">💡 ${r.dica}</div>
    <button class="btn pulse" data-cozinha="${r.id}">👩‍🍳 Modo cozinha (tela acesa, passo a passo)</button>`;
}
function listaMercado(ctx, ids) {
  if (!ids.length) return '<p class="lead">A sua lista está vazia. Abra uma receita e toque em "Pôr na minha lista".</p>';
  const got = ctx.map('eb_compras');
  const itens = listaDe(ids);
  return `<p>Marca o que já está em casa. O que sobrar, vai pro carrinho.</p><div class="card">${itens.map(i => ctx.ck('eb_compras', `lista|${i.item}`, `${i.item} <small>· ${i.de}</small>`, 'item')).join('')}</div>
    <button class="btn ghost small-btn" data-wa-lista>📲 Mandar o que falta pro meu WhatsApp</button><button class="link" data-lista-limpar>Limpar a lista</button>`;
}
export const faltaDaLista = ctx => { const got = ctx.map('eb_compras'); return listaDe(Object.keys(ctx.map('eb_lista'))).filter(i => !got[`lista|${i.item}`]).map(i => i.item); };

/* modo cozinha: tela cheia, um passo por vez, timer do passo e tela acesa */
function cozinha(ctx, r) {
  const el = document.createElement('div'); el.className = 'modal cozinha';
  let i = 0, wl = null, tm = null;
  const min = t => { const m = t.match(/(\d+)\s*(?:minutos?|min)\b/); return m ? +m[1] : 0; };
  const fechar = () => { clearInterval(tm); try { wl?.release(); } catch (e) { /* ok */ } el.remove(); };
  const draw = () => {
    clearInterval(tm); const m = min(r.passos[i]);
    el.innerHTML = `<div class="modal-box"><button class="x" data-x aria-label="Fechar">✕</button><small class="rc-eye">${r.t.toUpperCase()} · PASSO ${i + 1} DE ${r.passos.length}</small><p class="coz-passo">${r.passos[i]}</p>
      ${m ? `<button class="btn ghost" data-timer>⏱ Timer de ${m} min</button><div class="coz-timer" hidden></div>` : ''}
      <div class="coz-nav"><button class="btn ghost" data-prev ${i === 0 ? 'disabled' : ''}>← Voltar</button><button class="btn grad" data-next>${i === r.passos.length - 1 ? 'Pronto ✓' : 'Próximo →'}</button></div></div>`;
    el.querySelector('[data-x]').onclick = fechar;
    el.querySelector('[data-prev]').onclick = () => { i = Math.max(0, i - 1); draw(); };
    el.querySelector('[data-next]').onclick = () => { if (i === r.passos.length - 1) { ctx.track('receita_feita', { id: r.id }); fechar(); ctx.toast('Bom apetite! 🍽️'); } else { i++; draw(); } };
    const tb = el.querySelector('[data-timer]');
    if (tb) tb.onclick = () => { let s = m * 60; const out = el.querySelector('.coz-timer'); out.hidden = false; tb.hidden = true; const f = () => { out.textContent = fmtMin(s); if (s-- <= 0) { clearInterval(tm); out.textContent = 'Pronto! ⏰'; try { navigator.vibrate?.([200, 100, 200]); } catch (e) { /* ok */ } } }; f(); tm = setInterval(f, 1000); };
  };
  document.body.appendChild(el); draw();
  navigator.wakeLock?.request('screen').then(l => { wl = l; }).catch(() => {});
  ctx.track('cozinha_start', { id: r.id });
}

/* ---------------- bind ---------------- */
export function bindPlano(v, ctx) {
  if (!v.querySelector('.eyebrow')?.textContent.includes('Sob Medida')) return;
  const re = () => ctx.render();
  v.querySelector('#curto')?.addEventListener('submit', e => { e.preventDefault(); const fd = new FormData(e.target); const o = {}; SM.PERGUNTAS_CURTAS.forEach(q => { o[q.k] = fd.get(q.k); }); localStorage.setItem('eb_curto', JSON.stringify(o)); ctx.track('plano_curto', o); re(); });
  v.querySelector('#refazer-curto')?.addEventListener('click', () => { localStorage.removeItem('eb_curto'); if (!Object.keys(ctx.A).length) re(); else ctx.toast('O seu teste original está salvo neste aparelho.'); });
  /* lupa */
  const vid = v.querySelector('#lupa-v'); if (vid) { const ap = () => { vid.playbackRate = st.vel; }; ap(); vid.addEventListener('loadedmetadata', ap); vid.play?.().catch(() => {}); }
  v.querySelectorAll('[data-lupa-clip]').forEach(b => b.addEventListener('click', () => { st.clip = +b.dataset.lupaClip; ctx.track('lupa_clip', { clip: LUPA[st.clip].clip }); re(); }));
  v.querySelectorAll('[data-lupa-vel]').forEach(b => b.addEventListener('click', () => { st.vel = +b.dataset.lupaVel; re(); }));
  v.querySelectorAll('[data-duv-tema]').forEach(b => b.addEventListener('click', () => { st.tema = b.dataset.duvTema; re(); }));
  v.querySelector('#duv-busca')?.addEventListener('input', e => {
    st.busca = e.target.value;
    v.querySelector('#duv-lista').innerHTML = duvidasHTML(DUVIDAS.filter(d => (st.tema === 'todos' || d.t === st.tema) && (!st.busca || (d.q + ' ' + d.a).toLowerCase().includes(st.busca.toLowerCase()))), ctx);
  });
  /* áudio */
  v.querySelectorAll('[data-audio]').forEach(a => a.addEventListener('play', () => ctx.track('audio_play', { versao: a.dataset.audio })));
  /* receitas */
  v.querySelectorAll('[data-rec-mom]').forEach(b => b.addEventListener('click', () => { st.mom = b.dataset.recMom; re(); }));
  v.querySelectorAll('[data-rec-fav]').forEach(b => b.addEventListener('click', () => { const id = b.dataset.recFav; ctx.setIn('eb_fav', id, ctx.map('eb_fav')[id] ? null : 1); ctx.track('receita_fav', { id }); re(); }));
  v.querySelectorAll('[data-rec-lista]').forEach(b => b.addEventListener('click', () => { const id = b.dataset.recLista; const on = !ctx.map('eb_lista')[id]; ctx.setIn('eb_lista', id, on ? 1 : null); ctx.track('receita_lista', { id, on }); ctx.toast(on ? 'Na sua lista de mercado 🛒' : 'Tirei da lista.'); re(); }));
  v.querySelectorAll('[data-cozinha]').forEach(b => b.addEventListener('click', () => cozinha(ctx, receitaDe(b.dataset.cozinha))));
  v.querySelector('[data-lista-limpar]')?.addEventListener('click', () => { localStorage.removeItem('eb_lista'); re(); });
  v.querySelector('[data-wa-lista]')?.addEventListener('click', () => {
    const f = faltaDaLista(ctx); ctx.track('shopping_list_share', { n: f.length });
    window.open(`https://wa.me/?text=${encodeURIComponent(`🛒 Minha lista de mercado\n\n${f.length ? f.map(x => '▫️ ' + x).join('\n') : 'Tudo em casa ✅'}`)}`, '_blank');
  });
  /* diário */
  if (v.querySelector('#dia-box')) {
    preencherDiario(v, ctx);
    v.querySelectorAll('#dia-tipo .chip').forEach(l => l.addEventListener('click', () => { v.querySelectorAll('#dia-tipo .chip').forEach(x => x.classList.remove('on')); l.classList.add('on'); }));
    v.querySelector('#dia-file')?.addEventListener('change', async e => {
      const f = e.target.files?.[0]; if (!f) return;
      const tipo = v.querySelector('#dia-tipo input:checked')?.value || 'costas';
      try { await DI.salvarFoto(f, { dia: ctx.DAY, tipo }); ctx.track('diario_foto', { tipo, dia: ctx.DAY }); ctx.toast('Foto salva só no seu aparelho 🔒'); preencherDiario(v, ctx); }
      catch (err) { ctx.toast('Não consegui salvar a foto. Tente outra.'); }
      e.target.value = '';
    });
    v.querySelector('#dia-med')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target), m = {};
      ['quadril', 'cintura', 'coxa'].forEach(k => { const n = parseFloat(String(fd.get(k)).replace(',', '.')); if (n) m[k] = n; });
      if (!Object.keys(m).length) return ctx.toast('Digite pelo menos uma medida.');
      DI.salvarMedida(new Date().toISOString().slice(0, 10), m); ctx.track('diario_medida', { n: Object.keys(m).length }); v.querySelector('#dia-med-lista').innerHTML = medidasHTML(); ctx.toast('Medida salva.'); e.target.reset();
    });
  }
}
