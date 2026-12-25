/* App Efeito Biquíni (PWA). Abas: Home · Treinos · Ofertas · Perfil.
   Estrutura inspirada no app irmão (treino do dia, jornada, conquistas, escudos, catálogo, combo); conteúdo e copy são nossos.
   - Home: treino do dia (primeiro dia ainda não concluído), jornada, missão, check-ins.
   - Treinos: lista de programas (Ritual 21 dias aberto; Barriga e futuros liberam na compra).
   - Ofertas: catálogo completo. Comprou → "Acessar". Não comprou → preço + "Desbloquear" → tela do COMBO (leve todos por R$ 97).
   - Perfil: resultado do quiz, conquistas, produtos, sair. */
import { CONFIG } from './config.js';
import { track, outbox } from './track.js';
import { goCheckout } from './checkout.js';
import { store } from './attribution.js';
import { postJSON } from './outbox.js';
import { brl, price } from './ab.js';
import { has, entitlements, userEmail, logout } from './entitlements.js';
import { fireBrowserPurchases } from './purchase.js';
import { LABELS } from './quiz-data.js';
import { BONUS, OFFERS } from './bonus-content.js';
/* bônus do ritual = todos menos o de época (Protocolo Véspera), que é produto do catálogo */
const BONUS_RITUAL = Object.keys(BONUS).filter(k => k !== 'vespera');
import { dores } from './dor.js';
import { provasStrip } from './provas.js';
import { RITUAL, RITUAL_TOTAL, semana, INTENSIDADE } from './ritual-data.js';
import { openRitual } from './ritual-player.js';
import { diaDe, CHECKINS, lembreteICS } from './jornada.js';
import { fichaCard, bindFicha } from './ficha.js';
import { convidada, cardHtml, linkFicha } from './anamnese-app.js';
import { CATALOGO, infoDe, tituloDe, precoDe, faltam, somaIndividual, economia, kitVale } from './catalogo.js';
import { diaAtual, feito, total, marcar, sequencia, MARCOS, marcosAtingidos, marcarVisto, jaViu, carregarRemoto, ESCUDOS_INICIAIS, dataMarco } from './progresso.js';
import * as BA from './produtos/barriga.js';
import * as CH from './produtos/chas.js';
import * as CA from './produtos/cadeira.js';
import * as LI from './produtos/lisinho.js';
import * as LA from './produtos/lanche.js';
import { planoView, bindPlano } from './plano-ui.js';
import { termometroHTML, bindTermometro, respiracaoHTML, pausaHTML, bindCorpo, chaCardsHTML, chaReceitasHTML, agendaVisualHTML } from './corpo-ui.js';
import { $, $$, answers, nome } from './ui.js';

/* app.js (entrada) já validou o acesso e iniciou o rastreamento; este módulo só carrega com compra liberada. */
fireBrowserPurchases();

const DIAS = 21;
let DAY = 1;                      // dia de hoje = primeiro não concluído (1..21; 21 também quando o programa acabou)
const nm = nome();
const A = answers().r || {};
const DOR = dores(A)[0];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const map = k => store.get(k) || {};
const setIn = (k, key, v) => { const m = map(k); if (v) m[key] = v; else delete m[key]; store.set(k, m); };
const fmtMin = s => `${Math.round(s / 60)} min`;
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ck = (store_, key, label, cls = '') => `<label class="ck ${cls}"><input type="checkbox" data-ck="${store_}|${esc(key)}" ${map(store_)[key] ? 'checked' : ''}><span>${label}</span></label>`;
const sub = (base, items, cur) => `<nav class="subtabs">${items.map(([k, l]) => `<a href="#${base}/${k}" class="${k === cur ? 'on' : ''}">${l}</a>`).join('')}</nav>`;
const refreshDay = () => {
  const d = diaAtual('ritual', DIAS);
  DAY = Math.min(d, DIAS);
  const pill = $('#day-pill');
  pill.hidden = !has('front');   // sem o ritual (reembolsado), não há "dia X de 21"
  pill.textContent = d > DIAS ? '21 de 21 ✓' : `Dia ${DAY} de ${DIAS}`;
};
const complete = () => diaAtual('ritual', DIAS) > DIAS;
const ONB = () => store.get('eb_onb') || {};
/* resposta do quiz já marcada no onboarding do app (ela já disse que horas acorda: não pergunta do zero) */
const ONB_QUIZ = { acorda: { '<6': 'cedo', '6-7': 'manha', '7-8': 'manha', '8+': 'tarde' }[A.acorda] };
const PROMISE = d => d < 3 ? 'No dia 3, repara na escada: você vai sentir o bumbum trabalhar pela primeira vez.'
  : d <= 7 ? 'Semana 1: a calça jeans começa a vestir diferente atrás.'
  : d <= 14 ? 'Semana 2: a legging e o short param de sobrar atrás.'
  : 'Dia 21: você para de esconder o bumbum.';

track('app_open', { day: diaAtual('ritual', DIAS), products: Object.keys(entitlements().products), dor: DOR.key, email: !!userEmail() });

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

/* ---------------- catálogo: próximo produto recomendado ---------------- */
function recomendado() {
  const foco = ONB().foco;
  const ordem = foco === 'barriga' ? ['barriga', 'cha', 'cadeira', 'lisinho', 'acelerador', 'vespera']
    : foco === 'inchaco' ? ['cha', 'barriga', 'cadeira', 'lisinho', 'acelerador', 'vespera']
    : ['acelerador', 'lisinho', 'cadeira', 'barriga', 'cha', 'vespera'];
  return ordem.filter(p => !has(p));
}
/* ---------------- ícones (traço, estilo lucide) ---------------- */
const SV = (d, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  play: '<svg class="ic" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
  clock: SV('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
  flame: SV('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>'),
  dumb: SV('<path d="M14.4 14.4 9.6 9.6"/><path d="M18.66 21.49a2 2 0 1 1-2.83-2.83l-1.77 1.77a2 2 0 1 1-2.83-2.83l6.36-6.36a2 2 0 1 1 2.83 2.83l-1.77 1.77a2 2 0 1 1 2.83 2.83z"/><path d="m21.5 21.5-1.4-1.4"/><path d="M3.9 3.9 2.5 2.5"/><path d="M6.4 12.77a2 2 0 1 1-2.83-2.83l1.77-1.77a2 2 0 1 1-2.83-2.83l2.83-2.83a2 2 0 1 1 2.83 2.83l1.77-1.77a2 2 0 1 1 2.83 2.83z"/>'),
  lock: SV('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'),
  check: SV('<path d="M20 6 9 17l-5-5"/>'),
  right: SV('<path d="m9 18 6-6-6-6"/>'),
  down: SV('<path d="m6 9 6 6 6-6"/>'),
  arrow: SV('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
  spark: SV('<path d="M9.94 14.06 3 12l6.94-2.06L12 3l2.06 6.94L21 12l-6.94 2.06L12 21z"/>'),
  shield: SV('<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>'),
  user: SV('<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
  mail: SV('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>'),
  save: SV('<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>'),
  vol: SV('<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A2 2 0 0 1 5 8.2H3a1 1 0 0 0-1 1v5.6a1 1 0 0 0 1 1h2a2 2 0 0 1 1.4.6l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 5.6a10 10 0 0 1 0 12.8"/>'),
};
const chip = t => `<span class="chip-o">${IC.spark}${t}</span>`;

/* ---------------- views ---------------- */
const VIEWS = {
  hoje() {
    const seq = sequencia('ritual', DIAS);
    const done = complete();
    const sem = semana(DAY);
    const dj = diaDe(DAY, DOR.key);
    const cd = done ? DIAS : DAY - 1;
    const ci = CHECKINS[cd] && feito('ritual', cd) && !map('eb_checkin')[cd] ? checkinCard(cd) : '';
    const h = new Date().getHours();
    const sauda = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const fase = INTENSIDADE[sem].t.split(' · ')[1] || INTENSIDADE[sem].t;
    return `
      <h1 class="pg">${sauda}, ${esc(nm)}!</h1>
      <p class="pg-sub">Bem-vinda ao Ritual Efeito Biquíni</p>
      <section class="hero">
        <small>${done ? 'PROGRAMA CONCLUÍDO' : `TREINO DO DIA · DIA ${DAY} DE ${DIAS}`}</small>
        <h2>${done ? 'Ritual dos 21 dias' : `Ritual de ${fmtMin(RITUAL_TOTAL)} · ${esc(fase)}`}</h2>
        <button class="hero-video" data-start="${DAY}" aria-label="Começar o ritual de hoje"><img src="/assets/img/ritual/capa.webp" alt="" width="640" height="360" onerror="this.remove()"><span class="play">${IC.play}</span></button>
        <p class="hero-meta">${fmtMin(RITUAL_TOTAL)} · ${RITUAL.length} movimentos</p>
        <button class="btn-white" data-start="${DAY}" id="start">${IC.play}${done ? 'Fazer o ritual de novo' : 'Começar treino de hoje'}</button>
        <a class="hero-link" href="#treinos">Ver todos os treinos</a>
      </section>
      ${jornadaCard(seq)}
      ${store.get('eb_anamnese_ok') ? '' : fichaCard()}
      ${ci}
      ${done ? '' : `<div class="card missao"><small class="rc-eye">🎯 MISSÃO DE HOJE</small><p>${dj.m}</p>${ck('eb_missao', String(DAY), 'Cumpri a missão')}<p class="quote">“${dj.f}”</p></div>`}
      ${anamneseCard()}
      ${biaHome()}
      ${comboCard('home')}
      ${planoHome()}
      ${cadeiraHome()}
      ${lisinhoHome()}
      ${feedProdutos()}
      ${store.get('eb_lembrete') ? '' : `<button class="btn ghost" id="lembrete">⏰ Me lembra todo dia antes de levantar</button>`}`;
  },

  treinos() {
    const t = total('ritual', DIAS), pct = Math.round(t / DIAS * 100);
    const sems = [1, 2, 3].map(s => {
      const [, fase = ''] = INTENSIDADE[s].t.split(' · ');
      return `<h2 class="sem-h">Semana ${s} — <span>${esc(fase)}</span></h2><p class="pg-sub">${INTENSIDADE[s].d}</p>
        ${[1, 2, 3, 4, 5, 6, 7].map(i => diaCard((s - 1) * 7 + i, s, fase)).join('')}`;
    }).join('');
    const extra = has('barriga') ? `<nav class="subtabs"><a class="on" href="#treinos">Ritual · 21 dias</a><a href="#barriga">Barriga · 14 dias</a></nav>` : '';
    return `<h1 class="pg">Treinos do Desafio</h1><p class="pg-sub">Os 21 dias do desafio, um ritual por dia. Marque cada dia como concluído.</p>
      ${extra}
      <div class="card prog-geral"><h3>Progresso Geral</h3><div class="bar"><i style="width:${pct}%"></i></div><p>${t} de ${DIAS} treinos concluídos</p></div>
      ${sems}`;
  },

  protocolos() {
    const meus = [...CATALOGO.filter(c => has(c.id)).map(c => c.id)];
    const bonus = BONUS_RITUAL;
    const f = faltam(has);
    const grupos = cat => CATALOGO.filter(c => c.cat === cat);
    const meusCat = cat => grupos(cat).filter(c => has(c.id)).map(c => cardMeu(c.id)).join('');
    const bloqCat = cat => grupos(cat).filter(c => !has(c.id)).map(c => cardBloq(c.id)).join('');
    const sec = (nome, n, html) => html ? `<h3 class="cat">${nome} <em>${n}</em></h3>${html}` : '';
    const comRitual = has('front');
    const nMeus = meus.length + (comRitual ? bonus.length : 0);
    const nFalta = CATALOGO.filter(c => !has(c.id)).length;
    const combo = comboCard('protocolos');
    const prox = recomendado()[0];
    const promo = prox ? `<a class="promo" href="#oferta/${prox}"><span class="pr-img"><img src="${infoDe(prox).capa}" alt="" onerror="this.remove()"></span>
        <div><span class="chip-o w">RECOMENDADO PRA VOCÊ</span><h3>${tituloDe(prox)}</h3><p>${infoDe(prox).resumo}</p><span class="btn-white sm">Ver detalhes ${IC.arrow}</span></div></a>` : '';
    return `<small class="eyebrow-p">BIBLIOTECA DE PROTOCOLOS</small><h1 class="pg">Seus protocolos</h1>
      <p class="pg-sub">Programas bônus pra intensificar sua transformação. Desbloqueia individualmente.</p>
      ${comRitual ? '' : `<a class="promo" href="#hoje"><span class="pr-img"><img src="/assets/img/ritual/capa.webp" alt="" onerror="this.remove()"></span>
        <div><span class="chip-o w">${IC.lock}RITUAL BLOQUEADO</span><h3>O ritual de 7 minutos</h3><p>Seu reembolso do ritual foi processado. Você pode voltar quando quiser.</p><span class="btn-white sm">Ver detalhes ${IC.arrow}</span></div></a>`}
      ${combo || promo}
      <h2 class="blk meus">MEUS PROTOCOLOS <b>${nMeus}</b></h2>
      ${sec('ALIMENTAÇÃO', grupos('Alimentação').filter(c => has(c.id)).length, meusCat('Alimentação'))}
      ${sec('PLANO', grupos('Plano').filter(c => has(c.id)).length, meusCat('Plano'))}
      ${sec('CORPO', grupos('Corpo').filter(c => has(c.id)).length, meusCat('Corpo'))}
      ${comRitual ? sec('BÔNUS DO RITUAL', bonus.length, bonus.map((k, i) => cardBonus(k, i)).join('')) : ''}
      ${nFalta ? `<h2 class="blk desc">DESCOBRIR MAIS <b>${nFalta}</b></h2>
        ${sec('ALIMENTAÇÃO', grupos('Alimentação').filter(c => !has(c.id)).length, bloqCat('Alimentação'))}
        ${sec('PLANO', grupos('Plano').filter(c => !has(c.id)).length, bloqCat('Plano'))}
        ${sec('CORPO', grupos('Corpo').filter(c => !has(c.id)).length, bloqCat('Corpo'))}` : ''}`;
  },

  ofertas() {
    const L = CONFIG.ofertasApp || [];
    const dest = L.filter(o => o.destaque), resto = L.filter(o => !o.destaque);
    const card = (o, w = '') => `<div class="oferta ${w}">${o.img ? `<img src="${o.img}" alt="" loading="lazy">` : ''}<div><h3>${esc(o.titulo)}</h3><p>${esc(o.desc || '')}</p><b>${esc(o.preco || '')}</b>
      <a class="btn" href="${o.url}" target="_blank" rel="noopener" data-oferta="${esc(o.titulo)}">Comprar Agora</a></div></div>`;
    return `<h1 class="pg">Ofertas pra você</h1><p class="pg-sub">Acessórios e produtos pra potencializar o seu ritual</p>
      ${dest.length ? `<small class="eyebrow-p">ESCOLHA DA SEMANA</small>${dest.map(o => card(o, 'dest')).join('')}` : ''}${resto.map(o => card(o)).join('')}`;
  },

  plano(sec) {
    if (has('acelerador')) return planoView(sec || 'plano', ctx, (location.hash.split('/')[2] || ''));
    return ofertaTela('acelerador');
  },

  bonus() {
    return `<div class="eyebrow">Seus bônus</div><h2>Use hoje. Funciona <mark>na hora</mark>.</h2>
      ${BONUS_RITUAL.map(k => [k, BONUS[k]]).map(([k, b], i) => {
        const n = (b.items || b.table).length, feitos = Object.keys(map('eb_bonus')).filter(x => x.startsWith(k + '-')).length;
        return `<a class="tile" href="#bonus/${k}"><span class="tile-img cover-${k}"><img src="/assets/img/capa-${k}-v2.webp" alt="" loading="lazy" onerror="this.remove()"></span>
          <div><small>BÔNUS ${i + 1}</small><b>${b.title}</b><p>${b.hook.split('. ')[0]}.</p>${b.items ? `<span class="tile-prog">${feitos}/${n} feitos</span>` : ''}</div></a>`;
      }).join('')}`;
  },
  vespera() { return VIEWS.bonusDetail('vespera'); },
  bia() { return biaView(); },
  bonusDetail(key) {
    if (key === 'vespera' && !has('vespera')) return ofertaTela('vespera');   // bônus de época também é produto: sem ele, vira oferta
    const b = BONUS[key];
    if (!b) return VIEWS.bonus();
    track('app_bonus_view', { bonus: key });
    const body = b.table
      ? `<div class="btable">${b.table.map(r => `<div class="brow ${A.formato && LABELS.formato[A.formato] && r.f.toLowerCase().includes(LABELS.formato[A.formato].replace(/"/g, '').split(' ')[0]) ? 'mine' : ''}"><h4>${r.f}</h4><p>✅ ${r.yes}</p><p>❌ ${r.no}</p></div>`).join('')}</div>`
      : b.items.map((it, i) => `<div class="card step">${it.img ? `<img class="bimg" src="/assets/img/bonus/${it.img}.webp" alt="${esc(it.t)}" loading="lazy" width="520" height="520">` : ''}<h3>${it.t}</h3><p>${it.how}</p><p class="err">${it.err}</p>${ck('eb_bonus', `${key}-${i}`, key === 'rua' ? 'Fiz hoje' : 'Treinei')}</div>`).join('');
    const hero = b.hero ? `<img class="bhero" src="/assets/img/bonus/${b.hero}.webp" alt="${esc(b.title)}: o que achata e o que levanta" width="900" height="478">` : '';
    const tipImg = b.tipImg ? `<img class="btip-img" src="/assets/img/bonus/${b.tipImg}.webp" alt="" width="72" height="72">` : '';
    return `<a class="back" href="#protocolos">← Protocolos</a><h2>${b.title}</h2><p class="lead">${b.hook}</p>${hero}${body}
      <div class="tip">${tipImg}<span>💡 ${b.tip}</span></div>`;
  },


  barriga(sec) {
    if (has('barriga')) return barrigaOwned(sec || 'hoje');
    return ofertaTela('barriga');
  },

  cha(sec) {
    if (!has('cha')) return ofertaTela('cha');
    return chasOwned(sec || 'hoje');
  },

  cadeira(sec) {
    if (!has('cadeira')) return ofertaTela('cadeira');
    return cadeiraOwned(sec || 'hoje');
  },

  lisinho(sec) {
    if (!has('lisinho')) return ofertaTela('lisinho');
    return lisinhoOwned(sec || 'hoje');
  },

  perfil() {
    const row = (k, v) => v ? `<div class="res-row"><span>${k}</span><b>${esc(v)}</b></div>` : '';
    const seq = sequencia('ritual', DIAS);
    const mail = userEmail();
    const t = total('ritual', DIAS);
    const fmt = iso => iso ? new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '') : '';
    const conq = MARCOS.map(m => {
      const ok = t >= m.n;
      return ok ? `<div class="conq ok"><span>${m.ico}</span><b>${m.nome}</b><small>${fmt(dataMarco('ritual', DIAS, m.n))}</small></div>`
        : `<div class="conq">${IC.lock}<span class="dim">${m.ico}</span><b>${m.nome}</b><small>Complete ${m.n} treinos</small></div>`;
    }).join('');
    const e = CONFIG.empresa;
    return `
      <h1 class="pg">Meu Perfil</h1><p class="pg-sub">Gerencie suas informações e preferências</p>
      <div class="card">
        <div class="perfil-head"><span class="avatar">${esc((nm || 'E')[0].toUpperCase())}</span><div><b>${esc(nm)}</b><small>${esc(mail)}</small></div></div>
        <label class="fld" for="pf-nome">Nome Completo</label>
        <div class="inp">${IC.user}<input id="pf-nome" value="${esc(nm)}" autocomplete="name"></div>
        <label class="fld" for="pf-mail">E-mail</label>
        <div class="inp dis">${IC.mail}<input id="pf-mail" value="${esc(mail)}" disabled></div>
        <button class="btn grad" id="pf-save">${IC.save} Salvar Alterações</button>
      </div>
      <div class="card">
        <h3>Suas conquistas</h3><p class="pg-sub">Marcos que você desbloqueou pelo caminho</p>
        <div class="conqs">${conq}</div>
        <p class="small muted">🔥 ${seq.seq} ${seq.seq === 1 ? 'dia seguido' : 'dias seguidos'} · 🛡️ ${seq.escudos} ${seq.escudos === 1 ? 'escudo' : 'escudos'} (cada um cobre 1 dia perdido; você ganha mais aos 7 e 14 dias)</p>
      </div>
      <div class="card">
        <h3>Preferências</h3>
        <div class="pref"><div><b>Lembrete diário</b><small>${store.get('eb_lembrete') ? `Às ${store.get('eb_lembrete')} no seu calendário` : 'Antes de levantar, todo dia'}</small></div><button class="btn ghost sm" id="lembrete">${store.get('eb_lembrete') ? 'Refazer' : 'Ativar'}</button></div>
        <div class="pref"><div><b>Meu perfil no app</b><small>Foco, horário e rotina</small></div><button class="btn ghost sm" id="refazer-onb">Refazer</button></div>
      </div>
      ${A.horas ? `<div class="card"><h3>Resultado do seu teste</h3>
        ${row('Horas sentada por dia', LABELS.horas[A.horas])}${row('Na escada', LABELS.escada[A.escada])}${row('Formato', LABELS.formato[A.formato])}
        ${row('O que mais te incomoda', DOR.chega.replace(/<[^>]+>/g, '').replace(/^Chega de /, '').replace(/\.$/, ''))}</div>` : ''}
      <p class="small center">${e.whatsapp ? `<a href="https://wa.me/${e.whatsapp}">Falar com o suporte</a>` : ''}${e.whatsapp && !/[\[\]]/.test(e.email) ? ' · ' : ''}${/[\[\]]/.test(e.email) ? '' : `<a href="mailto:${e.email}">${e.email}</a>`}</p>
      <button class="btn dark" id="sair">Sair</button>`;
  },
};

/* contexto para os módulos de tela (plano-ui, corpo-ui) */
const ctx = {
  esc, map, setIn, ck, sub, track, toast, store, nm, A, DIAS, IC,
  get DAY() { return DAY; },
  ONB: () => ONB(), render: () => render(),
};

/* ---------------- Home: jornada, cartões ---------------- */
function jornadaCard(seq) {
  const t = total('ritual', DIAS), pct = Math.round((t / DIAS) * 100);
  const grupos = [1, 2, 3].map(s => `<span class="dgrp">${[1, 2, 3, 4, 5, 6, 7].map(i => {
    const d = (s - 1) * 7 + i;
    return `<i class="${feito('ritual', d) ? 'ok' : ''}${!complete() && d === DAY ? ' now' : ''}"></i>`;
  }).join('')}</span>`).join('');
  return `<section class="card jornada">
    <div class="jr-row"><span><small class="rc-eye inl">SUA JORNADA</small><span class="shield" title="Cada escudo cobre 1 dia perdido sem zerar a sequência">${IC.shield}${seq.escudos}</span></span><b class="pct">${pct}%</b></div>
    <div class="jr-row"><h2>${complete() ? '21' : `Dia ${DAY}`} <span>de ${DIAS}</span></h2><small class="mut">CONCLUÍDOS</small></div>
    <div class="dots3">${grupos}</div>
    <div class="dlab"><small>SEMANA 1</small><small>SEMANA 2</small><small>SEMANA 3</small></div>
    <p class="small muted">🔥 ${seq.seq} ${seq.seq === 1 ? 'dia seguido' : 'dias seguidos'}</p></section>`;
}
/* Home: compra antiga sem ficha de anamnese → convite (some quando ela envia) */
function anamneseCard() { return convidada() ? cardHtml(linkFicha(userEmail())) : ''; }
/* Home: atalho do Sob Medida para quem comprou (foto nos dias 1/7/14/21; mensagem de retomada) */
/* ---------- Bia: acompanhamento no WhatsApp + Lanche da Cama (Acelerador Bumbum Cheio, 22/12) ----------
   Comprou (acomp ou só o downsell 'acompanhamento'): botão do WhatsApp da Bia + o que veio junto.
   Não comprou: o Lanche do Dia 1 aberto (presente da ficha) e o resto trancado, com a oferta (/anamnese/?oferta=1). */
const BIA_WA = () => CONFIG.anamnese?.acomp?.whatsapp || '';
const linkOfertaBia = () => '/anamnese/?oferta=1' + (userEmail() ? '&e=' + encodeURIComponent(userEmail()) : '');
function lancheCard(i, aberto) {
  const l = LA.LANCHES[i];
  return `<div class="card lanche${aberto ? '' : ' tranc'}"><small class="rc-eye">🌙 LANCHE DA CAMA · DIA ${i + 1}</small><h3>${l.ico} ${esc(l.g || l.t)}</h3>${l.g ? `<p class="lanche-nome"><b>${esc(l.t)}</b></p>` : ''}
    ${aberto ? `<ul>${l.ing.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p>${esc(l.como)}</p>${ck('eb_lanche', String(i + 1), 'Comi hoje')}` : ''}</div>`;
}
/* rodapé do Lanche da Cama (só receitas, não é dieta: pedido do dono 22/12) */
const lancheAviso = () => `<p class="lanche-aviso">${esc(LA.INTRO.aviso)}</p>`;
function biaView() {
  const tem = has('acompanhamento');
  const lanche = has('lanche');
  const dia = Math.min(Math.max(DAY, 1), LA.LANCHES.length);
  track('bia_view', { tem, lanche, day: DAY });
  if (!tem) {
    const of = CONFIG.anamnese.ofertas.acomp;
    return `<small class="eyebrow-p">ACOMPANHAMENTO</small><h1 class="pg">A Bia</h1>
      <div class="card bia-presente"><img src="/assets/img/up/04.webp" alt="" width="1344" height="756" loading="lazy"><small class="rc-eye">🎁 PRESENTE LIBERADO · HOJE À NOITE</small>
        <h3>Lanche da Cama do Dia 1</h3><p>O ritual acorda o bumbum de manhã. À noite, o que você come antes de deitar pode ajudar ou atrapalhar. O primeiro dos 21 lanchinhos de 2 minutos é seu, de presente, pra hoje à noite:</p></div>
      ${lancheCard(0, true)}${lancheAviso()}
      <div class="bia-tranc">
        <div class="it"><span>💬 Dia 1 · primeiro check-in com a Bia</span><span>⏰</span></div>
        <div class="it"><span>💬 Dia 4 · o dia em que todas param</span><span>🛡️</span></div>
        <div class="it"><span>📸 Dia 7 · foto de comparação</span><span>📷</span></div>
        <div class="it"><span>🌙 Lanche da Cama · 21 opções</span><span>🔒</span></div>
        <div class="it"><span>🎁 Barriga de Biquíni</span><span>14 dias</span></div>
        <div class="it"><span>💬 Correções no seu movimento</span><span>✍️</span></div>
        <div class="bia-cad"><div class="card"><span class="ic">🔒</span><b>A Bia ainda não está com você</b><p>Nos 7 dias que decidem tudo, ela te chama todo dia no WhatsApp e não te deixa parar no dia 4.</p>
          <a class="btn pulse" id="bia-oferta" href="${linkOfertaBia()}">CHAMAR A BIA POR ${brl(of.oferta.price).replace('R$', 'R$ ')}</a>
          <p class="small">de <s>R$ ${of.de}</s> · + Barriga de Biquíni de bônus</p></div></div>
      </div>`;
  }
  const extras = [
    has('acelerador') && `<a class="tile" href="#plano/constancia"><span class="tile-img"><img src="/assets/img/up/13-sq.webp" alt="" loading="lazy"></span><div><b>Plano Anti-Desistência</b><p>O que fazer no dia em que você pensar em largar.</p></div></a>`,
    has('barriga') && `<a class="tile" href="#barriga"><span class="tile-img"><img src="/assets/img/up/05-sq.webp" alt="" loading="lazy"></span><div><b>Barriga de Biquíni</b><p>14 dias de hábitos contra o inchaço.</p></div></a>`,
    has('acomp') && has('vespera') && `<a class="tile" href="#vespera"><span class="tile-img"><img src="/assets/img/up/11-sq.webp" alt="" loading="lazy"></span><div><b>Manhã do Dia Importante</b><p>Festa, praia ou foto: o bumbum no auge.</p></div></a>`,
  ].filter(Boolean).join('');
  return `<small class="eyebrow-p">ACOMPANHAMENTO</small><h1 class="pg">A Bia está com você</h1>
    <div class="card bia-wa"><b>💬 Seu acompanhamento é no WhatsApp</b>
      <p>${biaAcabou() ? 'Seu acompanhamento de 7 dias terminou 💚 O ritual e os bônus continuam aqui. Se tiver dor ou alguma dúvida de saúde, fala com a gente no WhatsApp.' : 'Todo dia, no horário da sua ficha, a Bia te chama. Mande a foto do dia, conte onde sentiu, e ela te responde. Ainda não falou com ela? Toque no botão e mande a mensagem que já vai escrita.'}</p>
      <a class="btn whats" id="bia-wa" href="${esc(BIA_WA())}" target="_blank" rel="noopener">Falar com a Bia no WhatsApp</a></div>
    ${lanche ? `<h2 class="sem-h">🌙 Lanche da Cama</h2><p class="pg-sub">${esc(LA.INTRO.sub)} ${esc(LA.INTRO.regra)}</p>
      ${lancheCard(dia - 1, true)}
      <details class="card"><summary><b>Ver os 21 lanches</b></summary>${LA.LANCHES.map((_, i) => i === dia - 1 ? '' : lancheCard(i, true)).join('')}</details>${lancheAviso()}` : lancheCard(0, true) + lancheAviso()}
    ${extras ? `<h2 class="sem-h">Veio junto</h2>${extras}` : ''}`;
}
/* Depois dos 7 dias (dono, 23/12): a aba Bia para de prometer "te chama todo dia". O app não sabe o dia em que ela começou no WhatsApp:
   conta a partir da liberação do acompanhamento neste aparelho (compra + até 1 dia de folga para o "Oi Bia"), ou seja, 9 dias. */
function biaAcabou() {
  const p = entitlements().products, at = Date.parse((p.acompanhamento || p.acomp || {}).at || '');
  return !isNaN(at) && Date.now() - at > 9 * 864e5;
}
function biaHome() {
  if (!has('front')) return '';
  if (has('acompanhamento') && biaAcabou()) return has('lanche') ? `<a class="dark-card sm" href="#bia"><div><span class="chip-o">🌙 LANCHE DA CAMA</span><h3>Seu Lanche da Cama de hoje</h3><p>2 minutos antes de dormir. Liberado pra você.</p><span class="btn-white sm">Ver ${IC.arrow}</span></div></a>` : '';   // acabou: sem "mande a foto de hoje"
  if (has('acompanhamento')) return `<a class="dark-card sm" href="#bia"><div><span class="chip-o">💬 ACOMPANHAMENTO</span><h3>A Bia está com você</h3><p>Mande a foto de hoje pra ela no WhatsApp${has('lanche') ? ' e veja o Lanche da Cama da noite' : ''}.</p><span class="btn-white sm">Abrir ${IC.arrow}</span></div></a>`;
  return `<a class="dark-card sm" href="#bia"><div><span class="chip-o">🎁 PRESENTE</span><h3>Seu Lanche da Cama de hoje</h3><p>2 minutos antes de dormir. Liberado pra você.</p><span class="btn-white sm">Ver ${IC.arrow}</span></div></a>`;
}

function planoHome() {
  if (!has('acelerador')) return '';
  const seq = sequencia('ritual', DIAS);
  const foto = [1, 7, 14, 21].includes(DAY) && !complete();
  const txt = foto ? `📸 Dia ${DAY}: bom dia para uma foto no Diário da Evolução.` : (!seq.hojeFeito && seq.usados > 0 ? '🛡️ Perdeu um dia? Seus escudos cobrem. Faça a versão de 3 minutos hoje.' : 'Seu plano, seu diário, a lupa dos movimentos e as receitas.');
  return `<a class="dark-card sm plano-home" href="#plano${foto ? '/diario' : ''}"><div><span class="chip-o">${IC.spark}BUMBUM SOB MEDIDA</span><h3>Seu plano está aqui</h3><p>${txt}</p><span class="btn-white sm">Abrir ${IC.arrow}</span></div></a>`;
}
/* feed da Home: cartões escuros dos protocolos que ainda faltam */
/* Kit Biquíni Completo em destaque ("recomendado pra você"): topo da Home e de Protocolos.
   Só aparece quando o kit compensa (kitVale: falta mais de 1 produto e sai mais barato que os avulsos). */
/* card da Bia na Home (no lugar do Kit, para quem viu a oferta e não comprou): textos da aba Bia, já aprovados */
function biaCard() {
  const of = CONFIG.anamnese.ofertas.acomp;
  track('bia_card_view', { from: 'home', day: DAY });
  return `<div class="card bia-home-oferta"><small class="rc-eye">💬 ACOMPANHAMENTO</small><b>A Bia ainda não está com você</b><p>Nos 7 dias que decidem tudo, ela te chama todo dia no WhatsApp e não te deixa parar no dia 4.</p>
    <a class="btn pulse" data-bia-home href="${linkOfertaBia()}">CHAMAR A BIA POR ${brl(of.oferta.price).replace('R$', 'R$ ')}</a>
    <p class="small">de <s>R$ ${of.de}</s> · + Barriga de Biquíni de bônus</p></div>`;
}
function comboCard(from) {
  const f = faltam(has);
  if (!kitVale(f)) return '';
  // quem viu a oferta da Bia (R$ 97) e ainda não comprou: no lugar do Kit de R$ 97 entra o card da Bia (decisão do dono, 22/12).
  // O Kit continua em Protocolos. eb_acomp_viu = abriu a oferta (ou o downsell) da Bia neste aparelho, mesmo sem chegar no preço;
  // eb_acomp_timer = começou a contagem do preço (aparelhos que viram a oferta antes da marca eb_acomp_viu existir).
  if (from === 'home' && has('front') && !has('acompanhamento') && (store.get('eb_acomp_viu') || store.get('eb_acomp_timer'))) return biaCard();
  track('combo_card_view', { from, faltam: f.join(','), day: DAY });
  const todos = f.length === CONFIG.products.combo.libera.length;
  return `<a class="combo-orange cb-rec" href="#oferta/combo" data-combo="${from}">
    <span class="chip-o w cb-chip">${IC.spark}RECOMENDADO PRA VOCÊ</span>
    <span class="cb-img"><img src="/assets/img/capa-combo-v6.webp" alt="" onerror="this.remove()"></span>
    <div><h3>${CONFIG.products.combo.name}</h3>
    <p>${todos ? 'Sob Medida, Barriga, Shot, Lisinho, Cadeira e Protocolo Véspera.' : `Os ${f.length} programas que faltam.`} Num pagamento só, libera na hora.</p></div>
    <div class="cb-foot"><p class="cb-price"><s>De ${brl(somaIndividual(f)).replace('R$', 'R$ ')}</s> <b>${brl(precoDe('combo')).replace('R$', 'R$ ')}</b> <span class="cb-eco">economize ${brl(economia(f)).replace('R$', 'R$ ')}</span></p>
    <span class="btn-white">Quero o kit completo ${IC.arrow}</span></div></a>`;
}
function feedProdutos() {
  const l = recomendado();
  if (!l.length) return '';
  return l.map(p => {
    const o = infoDe(p);
    track('app_ascension_view', { product: p, day: DAY });
    return `<a class="dark-card" href="#oferta/${p}" data-asc="${p}"><span class="dc-img"><img src="${o.capa}" alt="" loading="lazy" onerror="this.remove()"></span>
      <div>${chip(o.tag)}<h3>${tituloDe(p)}</h3><p>${o.resumo}</p><div class="dc-row"><span class="btn-white sm">Desbloquear ${IC.arrow}</span><b>${brl(precoDe(p)).replace('R$', 'R$ ')}</b></div></div></a>`;
  }).join('');
}
function diaCard(d, s, fase) {
  const ok = feito('ritual', d), hoje = !complete() && d === DAY, dj = diaDe(d, DOR.key);
  return `<article class="dia-card ${ok ? 'ok' : ''} ${hoje ? 'hoje' : ''}">
    <span class="dc-check">${ok ? IC.check : ''}</span>
    <div class="dc-body">
      <div class="dc-tags"><span class="tg">DIA ${d}</span><span class="tg fill">${esc(fase.toUpperCase())}</span>${hoje ? '<span class="tg hl">HOJE</span>' : ''}</div>
      <h3 class="${ok ? 'strike' : ''}">${hoje ? 'Bora começar! ' : ''}Ritual de ${fmtMin(RITUAL_TOTAL)}</h3>
      <p>${dj.f}</p>
      <div class="dc-meta"><span>${IC.clock}${fmtMin(RITUAL_TOTAL)}</span><span>${IC.flame}${INTENSIDADE[s].t.split(' · ')[1] || ''}</span><span>${IC.dumb}${RITUAL.length} movimentos</span></div>
      <details><summary>Ver movimentos do dia ${IC.down}</summary><ol>${RITUAL.map(p => `<li>${p.nome} <em>${p.work}s</em></li>`).join('')}</ol><p class="mis">🎯 <b>Missão:</b> ${dj.m}</p></details>
      <button class="btn ${ok ? 'ghost' : 'grad'} sm" data-start="${d}">${IC.play}${ok ? 'Fazer de novo' : 'Iniciar treino guiado'}</button>
    </div></article>`;
}
const cardMeu = id => { const o = infoDe(id); return `<a class="pcard" href="#${o.rota}" data-prod="${id}"><span class="pc-img cover-${id}"><img src="${o.capa}" alt="" loading="lazy" onerror="this.remove()"></span>
  <div><span class="st ok">${IC.check} DESBLOQUEADO</span><h3>${tituloDe(id)}</h3><p>${o.resumo}</p><span class="acc">Acessar programa ${IC.right}</span></div></a>`; };
const cardBloq = id => { const o = infoDe(id); return `<a class="pcard" href="#oferta/${id}" data-prod="${id}"><span class="pc-img lk cover-${id}"><img src="${o.capa}" alt="" loading="lazy" onerror="this.remove()"><i>${IC.lock}</i></span>
  <div><span class="st lock">${IC.lock} BLOQUEADO</span><h3>${tituloDe(id)}</h3><p>${o.resumo}</p><span class="acc"><b>${brl(precoDe(id)).replace('R$', 'R$ ')}</b> Ver detalhes ${IC.right}</span></div></a>`; };
const cardBonus = (k, i) => { const b = BONUS[k]; return `<a class="pcard" href="#bonus/${k}"><span class="pc-img cover-${k}"><img src="/assets/img/capa-${k}-v2.webp" alt="" loading="lazy" onerror="this.remove()"></span>
  <div><span class="st ok">${IC.check} DESBLOQUEADO</span><h3>${b.title}</h3><p>${b.hook.split('. ')[0]}.</p><span class="acc">Acessar programa ${IC.right}</span></div></a>`; };

/* ---------------- Chás (order bump) ---------------- */
function chasOwned(sec) {
  const tabs = [['hoje', 'Hoje'], ['chas', '7 chás'], ['receitas', 'Receitas'], ['agenda', 'Agenda'], ['faq', 'Dúvidas']];
  const head = `<div class="eyebrow">✅ Shot Ativa Bumbum</div><h2>Seu shot da <mark>manhã</mark></h2>${sub('cha', tabs, sec)}`;
  const alertas = `<p class="small muted">${CH.NOTA}</p>`;
  if (sec === 'chas') return head + chaCardsHTML(ctx) + alertas;
  if (sec === 'receitas') return head + chaReceitasHTML() + alertas;
  if (sec === 'agenda') return head + `<p>${CH.AGENDA_NOTA}</p>${agendaVisualHTML()}
      <h3>Seu plano de 21 dias</h3>${CH.SEMANAS.map(s => `<div class="card step"><h3>${s.t}</h3><p>${s.d}</p></div>`).join('')}
      <h3>6 dicas</h3>${CH.BOOSTERS.map(b => `<div class="card step"><h3>${b.t}</h3><p>${b.d}</p></div>`).join('')}`;
  if (sec === 'faq') return head + CH.FAQ.map(([q, a]) => `<details class="card"><summary><b>${q}</b></summary><p>${a}</p></details>`).join('') + alertas;
  const dow = (new Date().getDay() + 6) % 7, ag = CH.AGENDA[dow], sem = Math.min(3, Math.ceil(DAY / 7)), s = CH.SEMANAS[sem - 1], k = ymd();
  return head + `<div class="card"><small class="rc-eye">${ag.dia.toUpperCase()} · ${s.t.toUpperCase()}</small><p>${s.d}</p>
      ${ck('eb_cha', `${k}|manha`, `☀️ ${ag.manha}`)}${ck('eb_cha', `${k}|tarde`, `🌤️ ${ag.tarde}`)}${ck('eb_cha', `${k}|noite`, `🌙 ${ag.noite}`)}</div>
    <p class="small muted">Escolha 1 ou 2 por dia. Máximo de 3 xícaras no total.</p>${alertas}`;
}

/* ---------------- Bumbum na Cadeira (dono) ---------------- */
const pausasHoje = (k = ymd()) => CA.PAUSAS.filter(p => map('eb_cadeira')[`${k}|${p.id}`]).length;
function pausasSemana() {
  const d = new Date(); let n = 0;
  for (let i = 0; i < 7; i++) { n += pausasHoje(ymd(d)); d.setDate(d.getDate() - 1); }
  return n;
}
const pausaCard = (p, i, k) => `<div class="card step" id="pausa-${p.id}"><img class="bimg" src="${p.img}" alt="${esc(p.nome)}" loading="lazy" width="520" height="520" onerror="this.remove()">
  <small class="rc-eye">PAUSA ${i + 1} · ${p.onde.toUpperCase()}${p.discreta ? ' · NINGUÉM PERCEBE' : ''}</small><h3>${p.nome}</h3>
  <ol>${p.como.map(c => `<li>${c}</li>`).join('')}</ol>
  <p><b>Onde sentir:</b> ${p.sentir}</p><p class="err">${p.erro}</p><p class="small muted">💡 ${p.dica}</p>
  ${k ? ck('eb_cadeira', `${k}|${p.id}`, 'Fiz agora') : ''}</div>`;
function cadeiraOwned(sec) {
  const tabs = [['hoje', 'Hoje'], ['pausas', '5 pausas'], ['porque', 'Por que funciona'], ['faq', 'Dúvidas']];
  const head = `<div class="eyebrow">✅ Bumbum na Cadeira</div><h2>Bumbum <mark>ligado</mark> o dia todo</h2>${sub('cadeira', tabs, sec)}`;
  const alertas = `<div class="card alerta"><b>🤍 O seu cuidado vem primeiro</b><ul>${CA.ALERTAS.map(a => `<li>${a}</li>`).join('')}</ul></div>`;
  if (sec === 'pausas') return head + CA.PAUSAS.map((p, i) => pausaCard(p, i, ymd())).join('') + alertas;
  if (sec === 'porque') return head + `<h3>${CA.PORQUE.h}</h3>${CA.PORQUE.p.map(p => `<p>${p}</p>`).join('')}<p class="tip">💡 ${CA.INTRO.gancho}</p>`;
  if (sec === 'faq') return head + CA.FAQ.map(([q, a]) => `<details class="card"><summary><b>${q}</b></summary><p>${a}</p></details>`).join('') + alertas;
  const k = ymd(), n = pausasHoje(k), lem = store.get('eb_cadeira_lembrete');
  const prox = CA.PAUSAS.find(p => !map('eb_cadeira')[`${k}|${p.id}`]);
  return head + `<div class="card"><small class="rc-eye">HOJE · ${n} DE ${CA.PAUSAS.length} PAUSAS${n >= CA.META_DIA ? ' · DIA VALEU ✓' : ''}</small>
      <div class="bar"><i style="width:${Math.round(n / CA.PAUSAS.length * 100)}%"></i></div>
      ${CA.PAUSAS.map(p => ck('eb_cadeira', `${k}|${p.id}`, `<b>${p.nome}</b><small>${p.onde}${p.discreta ? ' · ninguém percebe' : ''}</small>`, 'hab')).join('')}
      <p class="small muted">${CA.META_DIA} pausas já fazem o dia valer. As 5 fecham o dia completo. Nesta semana: ${pausasSemana()} pausas.</p></div>
    ${prox ? `<a class="dark-card sm" href="#cadeira/pausas" data-pausa="${prox.id}"><div><h3>Próxima: ${prox.nome}</h3><p>${prox.sentir}</p><span class="btn-white sm">Ver como fazer ${IC.arrow}</span></div></a>` : ''}
    <div class="card"><h3>⏰ Lembrete de pausa</h3>
      <p class="small">Com o app aberto (pode ficar numa aba do computador), ele te chama a cada ${lem || 60} minutos pra uma pausa.</p>
      ${lem ? `<p><b>Ligado: a cada ${lem} min.</b></p><button class="btn ghost sm" data-cad-lem="0">Desligar</button>` : `<button class="btn grad sm" data-cad-lem="60">A cada 60 min</button> <button class="btn ghost sm" data-cad-lem="90">A cada 90 min</button>`}</div>
    ${alertas}`;
}
function cadeiraHome() {
  if (!has('cadeira')) return '';
  const n = pausasHoje();
  return `<a class="dark-card sm" href="#cadeira"><div><span class="chip-o">${IC.spark}BUMBUM NA CADEIRA</span><h3>${n >= CA.PAUSAS.length ? 'Pausas de hoje feitas ✓' : `${n} de ${CA.PAUSAS.length} pausas hoje`}</h3><p>${n >= CA.META_DIA ? 'O bumbum ficou ligado hoje.' : 'Sentada agora? 1 minuto e o bumbum não volta a dormir.'}</p><span class="btn-white sm">Fazer uma pausa ${IC.arrow}</span></div></a>`;
}
/* lembrete enquanto o app está aberto: toast + vibração e, se ela deixou, notificação do navegador */
let cadTimer = null;
function cadeiraTimer() {
  clearInterval(cadTimer); cadTimer = null;
  const min = +store.get('eb_cadeira_lembrete') || 0;
  if (!min || !has('cadeira')) return;
  cadTimer = setInterval(() => {
    const p = CA.PAUSAS.find(x => !map('eb_cadeira')[`${ymd()}|${x.id}`]) || CA.PAUSAS[0];
    const msg = `Hora da pausa: ${p.nome} (1 minuto)`;
    track('cadeira_lembrete_fire', { min, pausa: p.id });
    try { if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification('Bumbum na Cadeira', { body: msg, icon: '/assets/img/icon-192.png', tag: 'eb-cadeira' }); } catch (e) { /* ok */ }
    navigator.vibrate?.(200);
    toast('🪑 ' + msg);
  }, min * 60000);
}

/* ---------------- Bumbum Lisinho (dono) ---------------- */
const dow = () => (new Date().getDay() + 6) % 7;   // 0 = segunda
function lisinhoOwned(sec) {
  const tabs = [['hoje', 'Hoje'], ['passos', 'Passo a passo'], ['semana', 'Semana'], ['faq', 'Dúvidas'], ['alertas', 'Alertas']];
  const head = `<div class="eyebrow">✅ Bumbum Lisinho</div><h2>A pele do bumbum <mark>pronta pro biquíni</mark></h2>${sub('lisinho', tabs, sec)}`;
  const alertas = `<div class="card alerta"><b>🤍 Quando procurar o dermatologista</b><ul>${LI.ALERTAS.map(a => `<li>${a}</li>`).join('')}</ul></div>`;
  if (sec === 'passos') return head + LI.PASSOS.map((p, i) => `<div class="card step"><img class="bimg" src="${p.img}" alt="${esc(p.nome)}" loading="lazy" width="520" height="520" onerror="this.remove()">
      <small class="rc-eye">PASSO ${i + 1} · ${p.quando.toUpperCase()}</small><h3>${p.nome}</h3><ol>${p.como.map(c => `<li>${c}</li>`).join('')}</ol>
      <p class="err">${p.erro}</p><p class="small muted">💡 ${p.dica}</p></div>`).join('') + alertas;
  if (sec === 'semana') return head + `<p>Banho morno e hidratante são todo dia; a máscara de aveia é no domingo.</p>` + LI.SEMANA.map((d, i) => `<div class="card step ${i === dow() ? 'hoje' : ''}"><h3>${d.dia}${i === dow() ? ' · hoje' : ''}</h3><ul>${d.passos.map(x => `<li>${LI.CURTO[x]}</li>`).join('')}</ul></div>`).join('');
  if (sec === 'faq') return head + LI.FAQ.map(([q, a]) => `<details class="card"><summary><b>${q}</b></summary><p>${a}</p></details>`).join('') + alertas;
  if (sec === 'alertas') return head + alertas;
  const k = ymd(), d = LI.SEMANA[dow()];
  const feitos = d.passos.filter(x => map('eb_lisinho')[`${k}|${x}`]).length;
  return head + `<p class="lead">${LI.INTRO.gancho}</p>
    <div class="card"><small class="rc-eye">${d.dia.toUpperCase()} · ${feitos} DE ${d.passos.length}</small>
      ${d.passos.map(x => ck('eb_lisinho', `${k}|${x}`, LI.CURTO[x], 'hab')).join('')}
      <p class="small muted">5 minutos no banho. Não sabe como fazer? Veja o passo a passo.</p></div>
    <a class="dark-card sm" href="#lisinho/passos"><div><h3>Passo a passo com fotos</h3><p>Banho morno sem bucha, máscara de aveia e o truque da pele úmida.</p><span class="btn-white sm">Abrir ${IC.arrow}</span></div></a>
    ${alertas}`;
}
function lisinhoHome() {
  if (!has('lisinho')) return '';
  const k = ymd(), d = LI.SEMANA[dow()];
  const feitos = d.passos.filter(x => map('eb_lisinho')[`${k}|${x}`]).length;
  return `<a class="dark-card sm" href="#lisinho"><div><span class="chip-o">${IC.spark}BUMBUM LISINHO</span><h3>${feitos >= d.passos.length ? 'Pele cuidada hoje ✓' : `Hoje: ${d.passos.map(x => LI.CURTO[x].split(' (')[0]).join(' + ')}`}</h3><p>${feitos >= d.passos.length ? 'Amanhã tem mais 5 minutos.' : '5 minutos no banho.'}</p><span class="btn-white sm">Abrir ${IC.arrow}</span></div></a>`;
}

/* ---------------- Barriga (dono) ---------------- */
function barrigaDay() {
  let st = store.get('eb_barriga_start');
  if (!st) { st = new Date().toISOString(); store.set('eb_barriga_start', st); }
  const a = new Date(st); a.setHours(0, 0, 0, 0);
  const b = new Date(); b.setHours(0, 0, 0, 0);
  return Math.round((b - a) / 864e5) + 1;
}
function barrigaOwned(sec) {
  const tabs = [['hoje', 'Hoje'], ['termometro', '🌡️ Termômetro'], ['respirar', 'Respirar'], ['pausa', 'Pausa'], ['como', 'Como funciona']];
  const bd = barrigaDay(), d = Math.min(bd, 14);
  const head = `<div class="eyebrow">✅ Barriga de Biquíni</div><h2>${bd > 14 ? '14 dias feitos. <mark>Agora é manter.</mark>' : `Dia ${d} de 14: <mark>hábitos que ajudam</mark>.`}</h2>${sub('barriga', tabs, sec)}`;
  if (sec === 'termometro') return head + termometroHTML(ctx);
  if (sec === 'respirar') return head + respiracaoHTML();
  if (sec === 'pausa') return head + pausaHTML();
  if (sec === 'como') return head + `<h3>${BA.CAUSA.h}</h3>${BA.CAUSA.p.map(p => `<p>${p}</p>`).join('')}` + BA.REGRAS.map(r => `<div class="card step"><h3>${r.t}</h3><p>${r.d}</p></div>`).join('')
    + `<h3>O que costuma pesar × o que cai bem</h3><p class="small muted">Dicas gerais. Cada corpo reage de um jeito: use o Termômetro para descobrir o seu.</p><div class="two"><div class="brow cut"><h4>⚠️ Costuma pesar</h4><ul>${BA.ESTUFA.map(i => `<li>${i}</li>`).join('')}</ul></div><div class="brow mine"><h4>✅ Costuma cair bem</h4><ul>${BA.DESINCHA.map(i => `<li>${i}</li>`).join('')}</ul></div></div>`;
  const log = map('eb_barriga');
  const feitos = BA.HABITOS.filter(h => log[`${d}|${h.id}`]).length;
  const dots = Array.from({ length: 14 }, (_, i) => `<i class="${BA.HABITOS.filter(h => log[`${i + 1}|${h.id}`]).length >= 6 ? 'ok' : ''}${i + 1 === d ? ' now' : ''}"></i>`).join('');
  return head + `<p class="tip">💡 ${BA.FOCO[d]}</p>
    <div class="card"><small class="rc-eye">CHECKLIST DE HOJE · ${feitos}/${BA.HABITOS.length}</small>
      ${BA.HABITOS.map(h => ck('eb_barriga', `${d}|${h.id}`, `<b>${h.t}</b><small>${h.d}</small>`, 'hab')).join('')}</div>
    <div class="dots d14">${dots}</div><p class="small muted">Dia completo = 6 dos 8 hábitos.</p>
    <a class="dark-card sm" href="#barriga/termometro"><div><h3>🌡️ Como está a sua barriga hoje?</h3><p>Marque manhã e noite no Termômetro do Inchaço.</p></div></a>`;
}

/* ---------------- Oferta in-app: produto + COMBO "leve todos" ---------------- */
function ofertaTela(p) {
  if (p !== 'combo' && has(p)) { location.hash = infoDe(p)?.rota || 'ofertas'; return ''; }
  const f = faltam(has);
  if (!f.length) { location.hash = 'ofertas'; return ''; }
  const kit = kitVale(f);
  if (p === 'combo' && !kit) { location.hash = 'protocolos'; return ''; }   // kit não compensa: sem kit, só os produtos avulsos
  const o = OFFERS[p];
  track('combo_view', { from: p, faltam: f.join(','), day: DAY });
  const lista = f.map(x => `<li><img src="${infoDe(x).capa}" alt="" onerror="this.remove()"><span><b>${tituloDe(x)}</b><small>${brl(precoDe(x))}</small></span></li>`).join('');
  const soUm = p !== 'combo' && CONFIG.products[p] ? `<button class="link" data-checkout="${p}">Prefiro só ${tituloDe(p)}, por ${brl(precoDe(p))} →</button>` : '';
  return `<a class="back" href="#protocolos">← Protocolos</a>
    ${o ? `<div class="eyebrow">${has('front') ? 'Só pra quem já está no ritual' : 'Programa à parte'}</div><h2 class="shout-s big">${o.shout}</h2><p class="lead"><b>${esc(nm)}, ${o.parabens.charAt(0).toLowerCase() + o.parabens.slice(1)}</b></p><p>${o.text}</p>` : `<div class="eyebrow">Kit completo · pague 1 vez</div><h2>O corpo todo, <mark>de uma vez</mark>.</h2><p>${f.length === CONFIG.products.combo.libera.length ? 'Os 6 programas no mesmo app: o Bumbum Sob Medida, a Barriga de Biquíni, o Shot da manhã, o Bumbum Lisinho, o Bumbum na Cadeira e o Protocolo Véspera, com as receitas de presente.' : `Tudo que falta no seu app: ${f.map(tituloDe).join(', ')}.`} Separados, ${brl(somaIndividual(f))}. Você não precisa comprar aos poucos.</p>`}
    ${o?.itens ? `<div class="card oitens"><b>O que você leva</b><ul>${o.itens.map(i => `<li>${i}</li>`).join('')}</ul></div>` : ''}
    ${provasStrip({ place: 'full' })}
    ${!kit ? `<div class="combo-box">
      <small>${tituloDe(p).toUpperCase()}</small>
      <ul class="combo-list"><li><img src="${infoDe(p).capa}" alt="" onerror="this.remove()"><span><b>${tituloDe(p)}</b><small>${brl(precoDe(p))}</small></span></li></ul>
      <p class="combo-price"><b>${brl(precoDe(p))}</b></p>
      <p class="small">Libera no app na hora. Garantia de 7 dias: se não gostar, devolvemos tudo.</p>
      <button class="btn pulse" data-checkout="${p}">QUERO DESBLOQUEAR →</button>
    </div>` : `<div class="combo-box">
      <small>KIT · LEVE ${f.length === CONFIG.products.combo.libera.length ? `OS ${f.length}` : 'O QUE FALTA'} POR UM PREÇO SÓ</small>
      <h3>${CONFIG.products.combo.name}</h3>
      <ul class="combo-list">${lista}</ul>
      <p class="combo-price"><s>${brl(somaIndividual(f))}</s> <b>${brl(precoDe('combo'))}</b></p>
      ${f.length === CONFIG.products.combo.libera.length ? `<p class="small">Você economiza ${brl(economia(f))}. Libera tudo no app na hora. Garantia de 7 dias: se não gostar, devolvemos tudo.</p>` : '<p class="small">Libera tudo que falta no app na hora. Garantia de 7 dias: se não gostar, devolvemos tudo.</p>'}
      <button class="btn pulse" data-checkout="combo">QUERO O KIT COMPLETO →</button>
      ${soUm}
    </div>`}
    <p class="small center muted">Compra 100% segura.</p>`;
}

/* ---------------- Check-in (prova) ---------------- */
function checkinCard(day) {
  const c = CHECKINS[day];
  return `<form class="card checkin" id="checkin" data-day="${day}">
    <small class="rc-eye">💬 CHECK-IN DO DIA ${day}</small>
    <h3>${c.q}</h3>
    <div class="ci-opts">${c.opts.map(([v, l]) => `<label><input type="radio" name="ci" value="${v}" required><span>${l}</span></label>`).join('')}</div>
    <textarea name="txt" rows="3" placeholder="Conta com as suas palavras (opcional): o que você sentiu, o que mudou na roupa…"></textarea>
    <label class="ck"><input type="checkbox" name="auth"><span>Autorizo usar o meu relato (sem foto e só com o primeiro nome) pra inspirar outras mulheres.</span></label>
    <button class="btn" type="submit">ENVIAR</button>
  </form>`;
}
function bindCheckin(v) {
  const f = $('#checkin', v);
  if (!f) return;
  f.addEventListener('submit', ev => {
    ev.preventDefault();
    const day = +f.dataset.day, fd = new FormData(f);
    const res = { opt: fd.get('ci'), txt: (fd.get('txt') || '').toString().slice(0, 600), auth: !!fd.get('auth'), at: new Date().toISOString() };
    setIn('eb_checkin', day, res);
    const payload = { day, ...res, nome: nm, dor: DOR.key, products: Object.keys(entitlements().products) };
    outbox('relato', payload);
    postJSON(CONFIG.n8n.relato, payload);
    track('checkin_submit', { day, opt: res.opt, auth: res.auth, has_text: !!res.txt });
    f.outerHTML = `<div class="card checkin done"><small class="rc-eye">💬 CHECK-IN DO DIA ${day}</small><h3>${CHECKINS[day].resp[res.opt]}</h3></div>`;
  });
}


/* ---------------- Comemoração ---------------- */
function celebrar(dia, novos) {
  const t = total('ritual', DIAS), seq = sequencia('ritual', DIAS), pct = Math.round((t / DIAS) * 100);
  const amanha = dia < DIAS ? diaDe(dia + 1, DOR.key) : null;
  const novo = novos[novos.length - 1];
  novos.forEach(m => marcarVisto(m.id));
  const el = document.createElement('div');
  el.className = 'modal celebra';
  el.innerHTML = `<div class="modal-box">
    <div class="cel-ico">${novo ? novo.ico : '🎉'}</div>
    <small class="rc-eye">${dia >= DIAS ? 'PROGRAMA CONCLUÍDO' : 'DIA CONCLUÍDO'}</small>
    <h2>${novo ? `Conquista: <mark>${novo.nome}</mark>` : dia >= DIAS ? 'Você fez os 21 dias!' : `Dia ${dia} feito, ${esc(nm)}!`}</h2>
    <p>${novo ? novo.texto : dia >= DIAS ? 'O ritual virou rotina. O bumbum acordou.' : 'Mais um dia que o seu bumbum acordou antes de você levantar.'}</p>
    <div class="cel-stats"><div><b>${t}/${DIAS}</b><small>dias feitos</small></div><div><b>${pct}%</b><small>do programa</small></div><div><b>🔥 ${seq.seq}</b><small>sequência</small></div><div><b>🛡️ ${seq.escudos}</b><small>escudos</small></div></div>
    <div class="conqs">${MARCOS.map(m => `<div class="conq ${t >= m.n ? 'ok' : ''}"><span>${t >= m.n ? m.ico : '🔒'}</span><small>${m.n}</small></div>`).join('')}</div>
    ${amanha ? `<p class="small"><b>Amanhã, dia ${dia + 1}:</b> ${amanha.f}</p>` : ''}
    <button class="btn pulse" data-share>📲 Compartilhar no WhatsApp</button>
    <button class="btn ghost" data-close>Continuar</button></div>`;
  document.body.appendChild(el);
  const share = `Concluí o dia ${dia} do ritual Efeito Biquíni 🍑 ${t}/${DIAS} dias, ${seq.seq} seguidos. 7 minutos, ainda na cama: ${location.origin}/`;
  el.querySelector('[data-share]').onclick = () => { track('celebration_share', { day: dia }); window.open('https://wa.me/?text=' + encodeURIComponent(share), '_blank'); };
  el.querySelector('[data-close]').onclick = () => { el.remove(); render(); };
  track('celebration_view', { day: dia, total: t, marco: novo?.id || null });
}

/* ---------------- Boas-vindas + onboarding (1ª vez) ---------------- */
const PERGUNTAS = [
  { k: 'foco', q: 'O que mais te incomoda hoje?', o: [['bumbum', 'Bumbum sem forma'], ['barriga', 'Barriga estufada'], ['inchaco', 'Inchaço no fim do dia'], ['prato', 'Quero ideias de receitas rápidas']] },
  { k: 'acorda', q: 'A que horas você acorda?', o: [['cedo', 'Antes das 6h'], ['manha', 'Entre 6h e 8h'], ['tarde', 'Depois das 8h']] },
  { k: 'desiste', q: 'O que mais te faz desistir?', o: [['tempo', 'Falta de tempo'], ['cansaco', 'Cansaço'], ['esquecer', 'Esquecer de fazer'], ['resultado', 'Não ver resultado']] },
  { k: 'dias', q: 'Quantos dias por semana você quer fazer?', o: [['7', 'Todos os dias'], ['5', '5 dias'], ['3', '3 dias']] },
];
function boasVindas(force = false, startAt = 0) {
  if (!force && store.get('eb_welcome')) return;
  const el = document.createElement('div');
  el.className = 'modal welcome';
  const item = (n, ico, t, d) => `<li><span class="wi">${ico}<i>${n}</i></span><div><b>${t}</b><p>${d}</p></div></li>`;
  const passos = [
    `<button class="x" data-skip aria-label="Fechar">✕</button><span class="w-ico">👋</span><h2>Bem-vinda!</h2><p class="small">Veja como funciona em 30 segundos</p>
      <ul class="w-list">${item(1, '🎯', 'Treino do dia', 'Fica no topo da tela inicial: toque no vídeo pra começar o seu ritual.')}${item(2, '🔊', 'Voz e vídeo guiando', 'Uma voz avisa cada movimento e o vídeo 3D mostra como fazer. Os intervalos são automáticos.')}${item(3, '✅', 'Marque seu progresso', 'Ao terminar o ritual o dia é marcado como concluído. Mantenha a sequência e ganhe escudos.')}</ul>`,
    `<h2>Conta pra gente</h2><p class="small">4 perguntas rápidas pra organizar o app pra você.</p>${PERGUNTAS.map(p => `<fieldset><legend>${p.q}</legend>${p.o.map(([v, l]) => `<label class="opt"><input type="radio" name="${p.k}" value="${v}" ${(ONB()[p.k] ?? ONB_QUIZ[p.k]) === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>`).join('')}`,
  ];
  let i = startAt;
  const draw = () => {
    el.innerHTML = `<div class="modal-box">${passos[i]}<button class="btn grad" data-next>${i < passos.length - 1 ? 'Bora começar!' : 'Salvar'}</button></div>`;
    el.querySelector('[data-next]').onclick = () => {
      if (i < passos.length - 1) { i++; draw(); return; }
      const onb = {};
      PERGUNTAS.forEach(p => { const c = el.querySelector(`input[name="${p.k}"]:checked`); if (c) onb[p.k] = c.value; });
      store.set('eb_onb', onb); store.set('eb_welcome', 1);
      track('onboarding_done', onb);
      el.remove(); render();
    };
    const sk = el.querySelector('[data-skip]');
    if (sk) sk.onclick = () => { store.set('eb_welcome', 1); track('onboarding_skip', { step: i }); el.remove(); };
  };
  document.body.appendChild(el); draw();
}

/* ---------------- ritual bloqueado (front reembolsado, mas ainda há outro produto pago) ---------------- */
const RITUAL_TABS = ['hoje', 'treinos', 'bonus'];
function ritualBloqueado() {
  const meus = CATALOGO.filter(c => has(c.id));
  const lista = meus.map(c => cardMeu(c.id)).join('');
  track('ritual_locked_view', { owns: meus.map(c => c.id).join(',') });
  return `<div class="eyebrow">Ritual bloqueado</div><h2>O ritual de 7 minutos <mark>não está ativo</mark> neste e-mail.</h2>
    <p>${esc(nm)}, o reembolso do ritual foi processado, então a Home, os treinos e os bônus do ritual ficam bloqueados. O que você comprou separado continua liberado:</p>
    ${lista}
    <div class="combo-box">
      <small>QUER VOLTAR PRO RITUAL?</small><h3>Efeito Biquíni · o ritual de 7 minutos</h3>
      <p class="combo-price"><b>${brl(precoDe('front'))}</b></p>
      <p class="small">Libera na hora, aqui no app. Garantia de 7 dias.</p>
      <button class="btn pulse" data-checkout="front">VOLTAR AO RITUAL →</button>
    </div>
    <a class="back" href="#protocolos">← Ver meus protocolos</a>`;
}

/* ---------------- roteador ---------------- */
const TAB_DE = { bia: 'bia', hoje: 'hoje', treinos: 'treinos', protocolos: 'protocolos', oferta: 'protocolos', plano: 'protocolos', bonus: 'protocolos', barriga: 'protocolos', cha: 'protocolos', cadeira: 'protocolos', lisinho: 'protocolos', vespera: 'protocolos', ofertas: 'ofertas', perfil: 'perfil' };
function render() {
  refreshDay();
  const [tab, subk] = (location.hash.replace('#', '') || 'hoje').split('/');
  const v = $('#view');
  if (tab === 'prato') { location.hash = 'plano'; return; }
  const semRitual = !has('front');
  if (semRitual && !location.hash) { location.hash = (CATALOGO.find(c => has(c.id))?.rota) || 'protocolos'; return; }   // sem o ritual, abre direto no que a pessoa ainda tem
  let html;
  if (semRitual && RITUAL_TABS.includes(tab)) html = ritualBloqueado();
  else if (tab === 'oferta') html = ofertaTela(subk || 'combo');
  else if (tab === 'bonus' && subk) html = VIEWS.bonusDetail(subk);
  else html = (VIEWS[tab] || VIEWS.hoje)(subk);
  if (!html) return;   // oferta já comprada: redirecionou
  v.innerHTML = html;
  v.dataset.view = semRitual && RITUAL_TABS.includes(tab) ? 'oferta' : (tab === 'bonus' && subk) || (tab === 'vespera' && has('vespera')) ? 'bonusDetail' : (VIEWS[tab] || tab === 'oferta') ? tab : 'hoje';   // o CSS do desktop escolhe grade ou coluna única por aqui
  const cur = TAB_DE[tab] || 'hoje';
  $$('#tabbar button').forEach(b => { b.classList.toggle('on', b.dataset.tab === cur); if (b.dataset.tab === 'ofertas') b.classList.toggle('hidden', !(CONFIG.ofertasApp || []).length); });
  window.scrollTo(0, 0);
  track('app_tab_view', { tab, sub: subk || null, day: DAY });
  bind(v);
}

function startRitual(dia) {
  const jaFeito = feito('ritual', dia);
  openRitual({
    day: dia, track,
    onComplete: () => concluir(dia, 'player', jaFeito),
  });
}
function concluir(dia, how, jaFeito = false) {
  const r = marcar('ritual', dia);
  const seq = sequencia('ritual', DIAS);
  track('ritual_complete', { day: dia, total: total('ritual', DIAS), how, streak: seq.seq, repeat: jaFeito });
  refreshDay();
  if (jaFeito) { render(); return; }
  celebrar(dia, r.novos);
}

function bind(v) {
  $$('[data-start]', v).forEach(b => b.addEventListener('click', () => startRitual(+b.dataset.start)));
  $$('[data-manual]', v).forEach(b => b.addEventListener('click', () => concluir(+b.dataset.manual, 'manual')));
  $$('#lembrete', v).forEach(b => b.addEventListener('click', () => {
    const { blob, hora } = lembreteICS(A.acorda);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'ritual-efeito-biquini.ics';
    document.body.appendChild(a); a.click(); a.remove();
    store.set('eb_lembrete', hora);
    track('reminder_add', { hora });
    setTimeout(render, 300);
  }));
  $$('[data-ck]', v).forEach(i => i.addEventListener('change', () => {
    const [k, key] = i.dataset.ck.split(/\|(.+)/);
    setIn(k, key, i.checked ? new Date().toISOString() : null);
    track('app_check', { list: k, item: key, on: i.checked });
  }));
  $$('[data-asc]', v).forEach(a => a.addEventListener('click', () => track('app_ascension_click', { product: a.dataset.asc, day: DAY })));
  $('#bia-oferta', v)?.addEventListener('click', () => track('bia_oferta_click', { page: 'app', day: DAY }));
  $('[data-bia-home]', v)?.addEventListener('click', () => track('bia_oferta_click', { page: 'app_home', day: DAY }));
  $('#bia-wa', v)?.addEventListener('click', () => track('acomp_start_click', { page: 'app', day: DAY }));
  $$('[data-prod]', v).forEach(a => a.addEventListener('click', () => track('product_click', { product: a.dataset.prod, owned: has(a.dataset.prod) })));
  $$('[data-checkout]', v).forEach(b => b.addEventListener('click', () => {
    const p = b.dataset.checkout;
    track(p === 'combo' ? 'combo_click' : 'app_locked_cta', { product: p, day: DAY });
    const url = goCheckout(p, { source: 'app_' + p });
    if (!url) toast('Checkout em configuração. Fale com o suporte pra liberar agora.');
  }));
  $('#sair', v)?.addEventListener('click', () => { if (confirm('Sair deste aparelho? Seu progresso fica salvo no seu e-mail.')) { track('app_logout'); logout(); location.href = '/app/'; } });
  $('#refazer-onb', v)?.addEventListener('click', () => boasVindas(true, 1));
  $('#pf-save', v)?.addEventListener('click', () => {
    const n = $('#pf-nome', v).value.trim().slice(0, 60);
    if (!n) return toast('Digite o seu nome.');
    try { const q = JSON.parse(localStorage.getItem('eb_quiz') || 'null') || { nome: '', r: {} }; q.nome = n; localStorage.setItem('eb_quiz', JSON.stringify(q)); } catch (e) { /* ok */ }
    track('profile_save', {}); toast('Pronto! Nome atualizado.'); setTimeout(() => location.reload(), 700);
  });
  bindFicha(v);
  bindCheckin(v);
  bindPlano(v, ctx);
  bindTermometro(v, ctx);
  bindCorpo(v, ctx);
  $$('[data-cad-lem]', v).forEach(b => b.addEventListener('click', async () => {
    const min = +b.dataset.cadLem;
    store.set('eb_cadeira_lembrete', min || null);
    if (min && 'Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (e) { /* ok */ } }
    track('cadeira_lembrete', { min });
    cadeiraTimer();
    toast(min ? `Pronto: te chamo a cada ${min} minutos enquanto o app estiver aberto.` : 'Lembrete desligado.');
    render();
  }));
}

$$('#tabbar button').forEach(b => b.addEventListener('click', () => { location.hash = b.dataset.tab; }));
addEventListener('hashchange', render);
render();
boasVindas();
cadeiraTimer();
carregarRemoto().then(mudou => { if (mudou) render(); });

/* PWA: offline-first simples */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => {});
