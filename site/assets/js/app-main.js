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
import { dores } from './dor.js';
import { provasStrip } from './provas.js';
import { RITUAL, RITUAL_TOTAL, semana, INTENSIDADE } from './ritual-data.js';
import { openRitual } from './ritual-player.js';
import { diaDe, CHECKINS, lembreteICS } from './jornada.js';
import { fichaCard, bindFicha } from './ficha.js';
import { CATALOGO, infoDe, tituloDe, precoDe, faltam, somaIndividual, economia } from './catalogo.js';
import { diaAtual, feito, total, marcar, sequencia, MARCOS, marcosAtingidos, marcarVisto, jaViu, carregarRemoto, ESCUDOS_INICIAIS, dataMarco } from './progresso.js';
import * as AC from './produtos/acelerador.js';
import * as LI from './produtos/lista.js';
import * as BA from './produtos/barriga.js';
import * as CH from './produtos/chas.js';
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
  pill.textContent = d > DIAS ? '21 de 21 ✓' : `Dia ${DAY} de ${DIAS}`;
};
const complete = () => diaAtual('ritual', DIAS) > DIAS;
const ONB = () => store.get('eb_onb') || {};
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
  const ordem = foco === 'barriga' ? ['barriga', 'cha', 'acelerador', 'lista']
    : foco === 'inchaco' ? ['cha', 'barriga', 'acelerador', 'lista']
    : foco === 'prato' ? ['acelerador', 'lista', 'barriga', 'cha']
    : ['acelerador', 'barriga', 'cha', 'lista'];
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
      ${fichaCard()}
      ${ci}
      ${done ? '' : `<div class="card missao"><small class="rc-eye">🎯 MISSÃO DE HOJE</small><p>${dj.m}</p>${ck('eb_missao', String(DAY), 'Cumpri a missão')}<p class="quote">“${dj.f}”</p></div>`}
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
    const bonus = Object.keys(BONUS);
    const f = faltam(has);
    const grupos = cat => CATALOGO.filter(c => c.cat === cat);
    const meusCat = cat => grupos(cat).filter(c => has(c.id)).map(c => cardMeu(c.id)).join('');
    const bloqCat = cat => grupos(cat).filter(c => !has(c.id)).map(c => cardBloq(c.id)).join('');
    const sec = (nome, n, html) => html ? `<h3 class="cat">${nome} <em>${n}</em></h3>${html}` : '';
    const nMeus = meus.length + bonus.length;
    const nFalta = f.length;
    const combo = f.length ? `<div class="combo-orange">
        <span class="cb-img"><img src="/assets/img/capa-combo-v3.webp" alt="" onerror="this.remove()"></span>
        <div><span class="chip-o w">KIT COMPLETO · PAGUE 1 VEZ</span><h3>${CONFIG.products.combo.name}</h3>
        <p>${f.length === 4 ? 'O prato, o mercado, a barriga e o shot: tudo num pagamento só.' : `Os ${f.length} que faltam, num pagamento só. Libera na hora.`}</p>
        <p class="cb-price"><s>De ${brl(somaIndividual(f)).replace('R$', 'R$ ')}</s> <b>${brl(precoDe('combo')).replace('R$', 'R$ ')}</b></p>
        <p class="cb-eco">Você economiza ${brl(economia(f)).replace('R$', 'R$ ')}</p>
        <a class="btn-white sm" href="#oferta/combo" data-combo="protocolos">Quero o kit completo ${IC.arrow}</a></div></div>` : '';
    const prox = recomendado()[0];
    const promo = prox ? `<a class="promo" href="#oferta/${prox}"><span class="pr-img"><img src="${infoDe(prox).capa}" alt="" onerror="this.remove()"></span>
        <div><span class="chip-o w">RECOMENDADO PRA VOCÊ</span><h3>${tituloDe(prox)}</h3><p>${infoDe(prox).resumo}</p><span class="btn-white sm">Ver detalhes ${IC.arrow}</span></div></a>` : '';
    return `<small class="eyebrow-p">BIBLIOTECA DE PROTOCOLOS</small><h1 class="pg">Seus protocolos</h1>
      <p class="pg-sub">Programas bônus pra intensificar sua transformação. Desbloqueia individualmente.</p>
      ${promo}
      <h2 class="blk meus">MEUS PROTOCOLOS <b>${nMeus}</b></h2>
      ${sec('ALIMENTAÇÃO', grupos('Alimentação').filter(c => has(c.id)).length, meusCat('Alimentação'))}
      ${sec('CORPO', grupos('Corpo').filter(c => has(c.id)).length, meusCat('Corpo'))}
      ${sec('BÔNUS DO RITUAL', bonus.length, bonus.map((k, i) => cardBonus(k, i)).join(''))}
      ${nFalta ? `<h2 class="blk desc">DESCOBRIR MAIS <b>${nFalta}</b></h2>${combo}
        ${sec('ALIMENTAÇÃO', grupos('Alimentação').filter(c => !has(c.id)).length, bloqCat('Alimentação'))}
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

  prato(sec) {
    if (has('acelerador')) return pratoAcelerador(sec || 'regra');
    if (has('lista')) return pratoLista(sec || 'enche');
    return ofertaTela('acelerador');
  },

  bonus() {
    return `<div class="eyebrow">Seus bônus</div><h2>Use hoje. Funciona <mark>na hora</mark>.</h2>
      ${Object.entries(BONUS).map(([k, b], i) => {
        const n = (b.items || b.table).length, feitos = Object.keys(map('eb_bonus')).filter(x => x.startsWith(k + '-')).length;
        return `<a class="tile" href="#bonus/${k}"><span class="tile-img cover-${k}"><img src="/assets/img/capa-${k}-v2.webp" alt="" loading="lazy" onerror="this.remove()"></span>
          <div><small>BÔNUS ${i + 1}</small><b>${b.title}</b><p>${b.hook.split('. ')[0]}.</p>${b.items ? `<span class="tile-prog">${feitos}/${n} feitos</span>` : ''}</div></a>`;
      }).join('')}`;
  },
  bonusDetail(key) {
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
/* feed da Home: cartões escuros dos protocolos que ainda faltam */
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
const cardMeu = id => { const o = infoDe(id); return `<a class="pcard" href="#${o.rota}" data-prod="${id}"><span class="pc-img"><img src="${o.capa}" alt="" loading="lazy" onerror="this.remove()"></span>
  <div><span class="st ok">${IC.check} DESBLOQUEADO</span><h3>${tituloDe(id)}</h3><p>${o.resumo}</p><span class="acc">Acessar programa ${IC.right}</span></div></a>`; };
const cardBloq = id => { const o = infoDe(id); return `<a class="pcard" href="#oferta/${id}" data-prod="${id}"><span class="pc-img lk"><img src="${o.capa}" alt="" loading="lazy" onerror="this.remove()"><i>${IC.lock}</i></span>
  <div><span class="st lock">${IC.lock} BLOQUEADO</span><h3>${tituloDe(id)}</h3><p>${o.resumo}</p><span class="acc"><b>${brl(precoDe(id)).replace('R$', 'R$ ')}</b> Ver detalhes ${IC.right}</span></div></a>`; };
const cardBonus = (k, i) => { const b = BONUS[k]; return `<a class="pcard" href="#bonus/${k}"><span class="pc-img cover-${k}"><img src="/assets/img/capa-${k}-v2.webp" alt="" loading="lazy" onerror="this.remove()"></span>
  <div><span class="st ok">${IC.check} DESBLOQUEADO</span><h3>${b.title}</h3><p>${b.hook.split('. ')[0]}.</p><span class="acc">Acessar programa ${IC.right}</span></div></a>`; };

/* ---------------- Chás (order bump) ---------------- */
function chasOwned(sec) {
  const tabs = [['hoje', 'Hoje'], ['chas', '7 chás'], ['agenda', 'Agenda'], ['faq', 'Dúvidas']];
  const head = `<div class="eyebrow">✅ Shot Ativa Bumbum</div><h2>Seu shot da <mark>manhã</mark></h2>${sub('cha', tabs, sec)}`;
  const alertas = `<div class="card alerta"><b>🤍 O seu cuidado vem primeiro</b><ul>${CH.ALERTAS_GERAIS.map(a => `<li>${a}</li>`).join('')}</ul></div>`;
  if (sec === 'chas') return head + CH.CHAS.map(c => `<details class="card chacard"><summary><span>${c.ico}</span><b>${c.nome}</b><small>${c.resumo}</small></summary>
      <p><b>Como fazer:</b> ${c.fazer}</p><p><b>Quando tomar:</b> ${c.quando}</p><p class="err">⚠️ ${c.alerta}</p></details>`).join('') + alertas;
  if (sec === 'agenda') return head + `<p>${CH.AGENDA_NOTA}</p><div class="btable">${CH.AGENDA.map(a => `<div class="brow"><h4>${a.dia}</h4><p>☀️ ${a.manha}</p><p>🌤️ ${a.tarde}</p><p>🌙 ${a.noite}</p></div>`).join('')}</div>
      <h3>Seu plano de 21 dias</h3>${CH.SEMANAS.map(s => `<div class="card step"><h3>${s.t}</h3><p>${s.d}</p></div>`).join('')}
      <h3>6 boosters</h3>${CH.BOOSTERS.map(b => `<div class="card step"><h3>${b.t}</h3><p>${b.d}</p></div>`).join('')}`;
  if (sec === 'faq') return head + CH.FAQ.map(([q, a]) => `<details class="card"><summary><b>${q}</b></summary><p>${a}</p></details>`).join('') + alertas;
  const dow = (new Date().getDay() + 6) % 7, ag = CH.AGENDA[dow], sem = Math.min(3, Math.ceil(DAY / 7)), s = CH.SEMANAS[sem - 1], k = ymd();
  return head + `<div class="card"><small class="rc-eye">${ag.dia.toUpperCase()} · ${s.t.toUpperCase()}</small><p>${s.d}</p>
      ${ck('eb_cha', `${k}|manha`, `☀️ ${ag.manha}`)}${ck('eb_cha', `${k}|tarde`, `🌤️ ${ag.tarde}`)}${ck('eb_cha', `${k}|noite`, `🌙 ${ag.noite}`)}</div>
    <p class="small muted">Escolha 1 ou 2 por dia. Máximo de 3 xícaras no total.</p>${alertas}`;
}

/* ---------------- Prato: Acelerador ---------------- */
function pratoAcelerador(sec) {
  const tabs = [['regra', 'Regra'], ['cardapio', 'Cardápio'], ['compras', 'Compras'], ['receitas', '🎁 Receitas'], ['trocas', 'Trocas']];
  const head = `<div class="eyebrow">✅ Prato Que Empina</div><h2>O ritual acorda. <mark>O prato enche.</mark></h2>${sub('prato', tabs, sec)}`;
  const today = Math.min(Math.max(DAY, 1), 21);
  if (sec === 'cardapio') {
    return head + `<p class="small">Hoje é o seu <b>dia ${today}</b>. Ele já está aberto.</p>` + AC.CARDAPIO.slice(1).map((d, i) => `
      <details class="dia ${i + 1 === today ? 'today' : ''}" ${i + 1 === today ? 'open' : ''}><summary>Dia ${i + 1}${i + 1 === today ? ' · HOJE' : ''}${(i + 1) % 7 === 1 ? ` <em>semana ${Math.ceil((i + 1) / 7)}</em>` : ''}</summary>
        ${AC.REFEICOES.map(([k, l]) => `<div class="refeicao"><span>${l}</span><p>${d[k]}</p></div>`).join('')}</details>`).join('');
  }
  if (sec === 'compras') return head + comprasHTML(AC.COMPRAS, Math.min(semana(today), 3));
  if (sec === 'receitas') return head + `<div class="tip">🎁 Presente do Acelerador: 10 receitas rápidas que enchem o bumbum.</div>` + AC.RECEITAS.map(r => `
      <details class="card receita"><summary><b>${r.t}</b></summary><p><b>Vai:</b> ${r.i}</p><p>${r.m}</p></details>`).join('');
  if (sec === 'trocas') return head + `<p>Não gosta ou não achou? Troca por qualquer item da mesma linha.</p><div class="btable">${AC.TROCAS.map(([a, b]) => `<div class="brow"><h4>${a}</h4><p>${b}</p></div>`).join('')}</div>`;
  return head + pratoRegraHTML() + AC.LEIS.map(l => `<div class="card step"><h3>${l.t}</h3><p>${l.d}</p></div>`).join('');
}
const pratoRegraHTML = () => `<h3>A regra do prato pela mão</h3><p>Sem balança, sem contar nada. A sua mão é do tamanho do seu corpo.</p>
  <div class="mao">${AC.PRATO.map(p => `<div><span>${p.ico}</span><b>${p.t}</b><p>${p.d}</p></div>`).join('')}</div>`;

function comprasHTML(lists, open) {
  const weeks = Object.entries(lists);
  return `<p>Marca o que já está em casa. O que sobrar, vai pro carrinho.</p>` + weeks.map(([w, groups]) => `
    <details class="compras" ${+w === open ? 'open' : ''}><summary>${weeks.length > 1 ? `Semana ${w}` : 'Sua lista'}</summary>
      ${Object.entries(groups).map(([g, items]) => `<h4>${g}</h4>${items.map(it => ck('eb_compras', `${w}|${it}`, it, 'item')).join('')}`).join('')}
      <button class="btn ghost small-btn" data-wa="${w}">📲 Mandar ${weeks.length > 1 ? `a semana ${w}` : 'a lista'} pro meu WhatsApp</button>
    </details>`).join('');
}

/* ---------------- Prato: Lista ---------------- */
function pratoLista(sec) {
  const tabs = [['enche', 'Enche'], ['barriga', 'Corta'], ['compras', 'Compras'], ['cardapio', '🔒 Cardápio']];
  const head = `<div class="eyebrow">✅ Mercado do Bumbum</div><h2>O que pôr no prato pra o bumbum <mark>encher</mark>.</h2>${sub('prato', tabs, sec)}`;
  if (sec === 'barriga') return head + `<h3>Vai direto pra barriga: corta hoje</h3>` + LI.BARRIGA.map(([t, d]) => `<div class="brow cut"><h4>❌ ${t}</h4><p>${d}</p></div>`).join('');
  if (sec === 'compras') return head + comprasHTML({ 1: LI.LISTA_BASE }, 1);
  if (sec === 'cardapio') {
    return head + `<div class="locked-preview">${AC.CARDAPIO.slice(1, 4).map((d, i) => `<div class="dia fake"><b>Dia ${i + 1}</b>${AC.REFEICOES.map(([k, l]) => `<p>${l}: ${d[k]}</p>`).join('')}</div>`).join('')}
      <div class="lp-over"><b>🔒 O cardápio pronto de 21 dias + 10 receitas estão no Acelerador.</b><a class="btn pulse" href="#oferta/acelerador">VER O ACELERADOR →</a></div></div>`;
  }
  return head + pratoRegraHTML() + Object.entries(LI.ENCHE).map(([g, items]) => `<div class="card step"><h3>${g}</h3><ul class="checks">${items.map(i => `<li>${i}</li>`).join('')}</ul></div>`).join('');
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
  const tabs = [['hoje', 'Hoje'], ['como', 'Como'], ['listas', 'Estufa × Desincha'], ['cardapio', 'Cardápio']];
  const bd = barrigaDay(), d = Math.min(bd, 14);
  const head = `<div class="eyebrow">✅ Barriga de Biquíni</div><h2>${bd > 14 ? 'Barriga desinchada. <mark>Agora é manter.</mark>' : `Dia ${d} de 14: <mark>desinchar</mark>.`}</h2>${sub('barriga', tabs, sec)}`;
  if (sec === 'como') return head + `<h3>${BA.CAUSA.h}</h3>${BA.CAUSA.p.map(p => `<p>${p}</p>`).join('')}` + BA.REGRAS.map(r => `<div class="card step"><h3>${r.t}</h3><p>${r.d}</p></div>`).join('') + respiracaoHTML();
  if (sec === 'listas') return head + `<div class="two"><div class="brow cut"><h4>❌ Estufa</h4><ul>${BA.ESTUFA.map(i => `<li>${i}</li>`).join('')}</ul></div><div class="brow mine"><h4>✅ Desincha</h4><ul>${BA.DESINCHA.map(i => `<li>${i}</li>`).join('')}</ul></div></div>`;
  if (sec === 'cardapio') return head + `<p>3 dias que se repetem. Hoje é o dia <b>${((bd - 1) % 3) + 1}</b>.</p>` + BA.CARDAPIO_DESINCHA.map((c, i) => `
      <details class="dia ${i === (bd - 1) % 3 ? 'today' : ''}" ${i === (bd - 1) % 3 ? 'open' : ''}><summary>Dia ${i + 1}</summary>${AC.REFEICOES.map(([k, l]) => `<div class="refeicao"><span>${l}</span><p>${c[k]}</p></div>`).join('')}</details>`).join('');
  const log = map('eb_barriga');
  const feitos = BA.HABITOS.filter(h => log[`${d}|${h.id}`]).length;
  const dots = Array.from({ length: 14 }, (_, i) => `<i class="${BA.HABITOS.filter(h => log[`${i + 1}|${h.id}`]).length >= 6 ? 'ok' : ''}${i + 1 === d ? ' now' : ''}"></i>`).join('');
  return head + `<p class="tip">💡 ${BA.FOCO[d]}</p>
    <div class="card"><small class="rc-eye">CHECKLIST DE HOJE · ${feitos}/${BA.HABITOS.length}</small>
      ${BA.HABITOS.map(h => ck('eb_barriga', `${d}|${h.id}`, `<b>${h.t}</b><small>${h.d}</small>`, 'hab')).join('')}</div>
    <div class="dots d14">${dots}</div><p class="small muted">Dia completo = 6 dos 8 hábitos.</p>` + respiracaoHTML();
}
const respiracaoHTML = () => `<div class="card step"><h3>🫁 ${BA.RESPIRACAO.t}</h3><ol>${BA.RESPIRACAO.passos.map(p => `<li>${p}</li>`).join('')}</ol></div>`;

/* ---------------- Oferta in-app: produto + COMBO "leve todos" ---------------- */
function ofertaTela(p) {
  if (p !== 'combo' && has(p)) { location.hash = infoDe(p)?.rota || 'ofertas'; return ''; }
  const f = faltam(has);
  if (!f.length) { location.hash = 'ofertas'; return ''; }
  const o = OFFERS[p];
  track('combo_view', { from: p, faltam: f.join(','), day: DAY });
  const lista = f.map(x => `<li><img src="${infoDe(x).capa}" alt="" onerror="this.remove()"><span><b>${tituloDe(x)}</b><small>${brl(precoDe(x))}</small></span></li>`).join('');
  const soUm = p !== 'combo' && CONFIG.products[p] ? `<button class="link" data-checkout="${p}">Prefiro só ${tituloDe(p)}, por ${brl(precoDe(p))} →</button>` : '';
  return `<a class="back" href="#protocolos">← Protocolos</a>
    ${o ? `<div class="eyebrow">Só pra quem já está no ritual</div><h2 class="shout-s big">${o.shout}</h2><p class="lead"><b>${esc(nm)}, ${o.parabens.charAt(0).toLowerCase() + o.parabens.slice(1)}</b></p><p>${o.text}</p>` : `<div class="eyebrow">Kit completo · pague 1 vez</div><h2>O corpo todo, <mark>de uma vez</mark>.</h2><p>O prato que enche, o mercado, a barriga de biquíni e o shot da manhã. Você não precisa comprar aos poucos.</p>`}
    ${o?.itens ? `<div class="card oitens"><b>O que você leva</b><ul>${o.itens.map(i => `<li>${i}</li>`).join('')}</ul></div>` : ''}
    ${provasStrip({ place: 'full' })}
    <div class="combo-box">
      <small>KIT · LEVE ${f.length === 4 ? 'OS 4' : 'O QUE FALTA'} POR UM PREÇO SÓ</small>
      <h3>${CONFIG.products.combo.name}</h3>
      <ul class="combo-list">${lista}</ul>
      <p class="combo-price"><s>${brl(somaIndividual(f))}</s> <b>${brl(precoDe('combo'))}</b></p>
      ${f.length === 4 ? `<p class="small">Você economiza ${brl(economia(f))}. Libera tudo no app na hora. Garantia de 7 dias: se não gostar, devolvemos tudo.</p>` : '<p class="small">Libera tudo que falta no app na hora. Garantia de 7 dias: se não gostar, devolvemos tudo.</p>'}
      <button class="btn pulse" data-checkout="combo">QUERO O KIT COMPLETO →</button>
      ${soUm}
    </div>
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
  { k: 'foco', q: 'O que mais te incomoda hoje?', o: [['bumbum', 'Bumbum sem forma'], ['barriga', 'Barriga estufada'], ['inchaco', 'Inchaço e retenção'], ['prato', 'Não sei o que comer']] },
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
    `<h2>Conta pra gente</h2><p class="small">4 perguntas rápidas pra organizar o app pra você.</p>${PERGUNTAS.map(p => `<fieldset><legend>${p.q}</legend>${p.o.map(([v, l]) => `<label class="opt"><input type="radio" name="${p.k}" value="${v}" ${ONB()[p.k] === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>`).join('')}`,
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

/* ---------------- roteador ---------------- */
const TAB_DE = { hoje: 'hoje', treinos: 'treinos', protocolos: 'protocolos', oferta: 'protocolos', prato: 'protocolos', bonus: 'protocolos', barriga: 'protocolos', cha: 'protocolos', ofertas: 'ofertas', perfil: 'perfil' };
function render() {
  refreshDay();
  const [tab, subk] = (location.hash.replace('#', '') || 'hoje').split('/');
  const v = $('#view');
  let html;
  if (tab === 'oferta') html = ofertaTela(subk || 'combo');
  else if (tab === 'bonus' && subk) html = VIEWS.bonusDetail(subk);
  else html = (VIEWS[tab] || VIEWS.hoje)(subk);
  if (!html) return;   // oferta já comprada: redirecionou
  v.innerHTML = html;
  v.dataset.view = tab === 'bonus' && subk ? 'bonusDetail' : (VIEWS[tab] || tab === 'oferta') ? tab : 'hoje';   // o CSS do desktop escolhe grade ou coluna única por aqui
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
  $$('[data-wa]', v).forEach(b => b.addEventListener('click', () => {
    const w = b.dataset.wa, lists = has('acelerador') ? AC.COMPRAS : { 1: LI.LISTA_BASE };
    const got = map('eb_compras');
    const falta = Object.entries(lists[w]).map(([g, items]) => {
      const f = items.filter(it => !got[`${w}|${it}`]);
      return f.length ? `*${g}*\n${f.map(x => '▫️ ' + x).join('\n')}` : '';
    }).filter(Boolean).join('\n\n');
    track('shopping_list_share', { week: w });
    window.open(`https://wa.me/?text=${encodeURIComponent(`🛒 Mercado do Bumbum${Object.keys(lists).length > 1 ? ` · semana ${w}` : ''}\n\n${falta || 'Tudo em casa ✅'}`)}`, '_blank');
  }));
  $$('[data-asc]', v).forEach(a => a.addEventListener('click', () => track('app_ascension_click', { product: a.dataset.asc, day: DAY })));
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
}

$$('#tabbar button').forEach(b => b.addEventListener('click', () => { location.hash = b.dataset.tab; }));
addEventListener('hashchange', render);
render();
boasVindas();
carregarRemoto().then(mudou => { if (mudou) render(); });

/* PWA: offline-first simples */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => {});
