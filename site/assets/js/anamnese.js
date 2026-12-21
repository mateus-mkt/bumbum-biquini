/* Ficha de anamnese obrigatória (pós-compra): abertura + 8 perguntas (nome e idade vêm do quiz, não são perguntados de novo; altura e peso em régua, como nos modelos) → análise → devolutiva → 1 complemento (Sob Medida OU Barriga)
   → downsell 50% uma vez → acesso. Plano aprovado em 21/12 (substitui o chat de upsell para compras novas).
   Respostas: localStorage `eb_anamnese` (retoma de onde parou) + n8n.ficha com tipo 'anamnese' (o texto livre só vai pra lá).
   Modo demonstração (prints para aprovação, sem servidor): ?demo=sm|barriga|gravida&tela=<n|analise|devolutiva|downsell|final>
   e ?demo=gate | ?demo=card (tela de bloqueio e cartão do app). */
import { CONFIG } from './config.js';
import { track } from './track.js';
import { store, visitorId, decorate } from './attribution.js';
import { postJSON, outbox } from './outbox.js';
import { answers } from './ui.js';
import { TELAS } from './anamnese-data.js';
import { complementoDe, devolutiva, semOferta, esc } from './devolutiva.js';

const A = CONFIG.anamnese;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const q = new URLSearchParams(location.search);
const DEMO = q.get('demo') || '';
const FAST = q.has('fast') || !!DEMO;
const brl = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(',00', '');

/* Perfis de demonstração: respostas da ficha + do quiz (o quiz real vem do localStorage `eb_quiz` ou, em outro aparelho, do n8n pelo pedido) */
const PERFIS = {
  sm: { r: { altura: 162, peso: 68, objetivo: 'empinado', tempo: '5mais', motivo: 'desanimo', horario: 'acordar', saude: ['nenhuma'], texto: 'Tenho vergonha de usar biquíni na frente do meu marido e das minhas amigas.' },
    quiz: { nome: 'Ana', r: { idade: '35-39', formato: 'achatado', evita: ['praia', 'foto'], ouviu: ['familia'], tentou: ['academia', 'youtube'], desejo: ['canga'] } } },
  barriga: { r: { altura: 158, peso: 74, objetivo: 'inchaco', tempo: 'gravidez', motivo: 'tempo', horario: 'noite', saude: ['lombar'], texto: '' },
    quiz: { nome: 'Ana', r: { idade: '40-45', formato: 'caido', evita: ['roupa', 'luz'], ouviu: ['eu'], tentou: ['creme'], desejo: ['jeans'] } } },
  gravida: { r: { altura: 165, peso: 70, objetivo: 'firme', tempo: '1a3', motivo: 'vergonha', horario: 'livre', saude: ['gravida'], texto: '' },
    quiz: { nome: 'Ana', r: { idade: '30-34', formato: 'semvolume', evita: ['academia'], ouviu: ['olhar'], tentou: ['nada'] } } },
};
function emailDaUrl() {
  const e = (q.get('email') || q.get('e') || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : '';
}

export async function run(root, { bar, ajuda }) {
  const S = store.get('eb_anamnese') || { r: {}, i: 0 };
  const perfil = PERFIS[DEMO];
  const quiz = perfil ? perfil.quiz : answers();               // nome, idade, formato, evita, ouviu, tentou: já vêm do quiz
  if (perfil) Object.assign(S, { r: { ...perfil.r }, i: 0 });
  S.r.nome = S.r.nome || (quiz.nome || q.get('nome') || '').split(' ')[0] || '';
  S.r.idade = S.r.idade || quiz.r?.idade || '';
  const email = emailDaUrl() || store.get('eb_email') || '';
  if (email) store.set('eb_email', email);
  const pedido = q.get('t') || '';
  const nome = () => esc(S.r.nome || 'você');
  const salvar = () => { if (!DEMO) store.set('eb_anamnese', S); };
  ajuda.href = A.ajuda;

  if (DEMO === 'gate' || DEMO === 'card') return mostrarApp(root, DEMO, 'Ana');

  track('anamnese_view', { pedido: !!pedido, retomou: S.i > 0 });
  const perguntas = TELAS.length - 1;                        // a abertura não conta
  const prog = i => { bar.parentElement.classList.toggle('hidden', i === 0); bar.style.width = Math.round((i / perguntas) * 100) + '%'; };

  /* ---------- telas ---------- */
  function tela(i) {
    const t = TELAS[i]; prog(i);
    root.className = 'screen an-' + t.tipo;
    track('anamnese_step_view', { step: t.id, n: i });
    return new Promise(resolve => {
      const done = v => { if (v !== undefined) S.r[t.id] = v; track('anamnese_step', { step: t.id, value: t.id === 'texto' ? (v ? 'escreveu' : 'vazio') : t.tipo === 'medida' ? 'ok' : v }); S.i = i + 1; salvar(); resolve(); };
      const head = `<h2 class="q">${t.q || ''}</h2>${t.sub ? `<p class="sub">${t.sub}</p>` : ''}`;

      if (t.tipo === 'abertura') {
        root.innerHTML = `<div class="info an-capa">
            <span class="an-selo">FICHA DE ANAMNESE · OBRIGATÓRIA</span>
            <h1>Antes de liberar o seu acesso, eu preciso te conhecer de verdade${S.r.nome ? ', ' + nome() : ''}.</h1>
            <p>Pagamento confirmado ✅. Agora vem a parte mais importante: as respostas do seu teste eu já tenho. Faltam só <b>${perguntas} perguntas rápidas</b>, 1 minutinho. É com elas que eu monto o seu ponto de partida no Efeito Biquíni.</p>
            <p>Sem a sua ficha, eu estaria te dando o mesmo plano que dou pra todo mundo. <b>E você não pagou pra ser só mais uma.</b></p>
          </div>
          <button class="btn" id="go">Começar minha ficha ✅</button>
          <p class="secure">🔒 Suas respostas são confidenciais e usadas só para montar o seu plano.</p>`;
        root.querySelector('#go').onclick = () => done();
        return;
      }
      if (t.tipo === 'medida') {
        /* régua arrastável (como nos modelos de anamnese): 1 unidade = 12px; o valor é o tick sob o marcador central */
        const PX = 12, ini = S.r[t.id] || t.padrao;
        const ticks = [];
        for (let v = t.min; v <= t.max; v++) ticks.push(`<i class="${v % 10 === 0 ? 'M' : v % 5 === 0 ? 'm' : ''}">${v % 10 === 0 ? `<b>${v}</b>` : ''}</i>`);
        root.innerHTML = head + `<div class="an-medida">
            <div class="an-valor"><button class="an-pm" id="menos" type="button" aria-label="Diminuir">−</button><span><b id="val">${ini}</b> ${t.unidade}</span><button class="an-pm" id="mais" type="button" aria-label="Aumentar">+</button></div>
            <div class="an-regua"><div class="an-trilho" id="tr" style="--px:${PX}px">${ticks.join('')}</div><span class="an-marca"></span></div>
            <p class="an-arraste">👆 Arraste para ajustar</p>
          </div>
          <button class="btn" id="go">Continuar</button>`;
        const tr = root.querySelector('#tr'), val = root.querySelector('#val');
        const ler = () => Math.min(t.max, Math.max(t.min, t.min + Math.round(tr.scrollLeft / PX)));
        const ir = (v, suave) => tr.scrollTo({ left: (v - t.min) * PX, behavior: suave ? 'smooth' : 'auto' });
        tr.onscroll = () => { val.textContent = ler(); };
        requestAnimationFrame(() => ir(ini));
        root.querySelector('#menos').onclick = () => ir(ler() - t.passo, true);
        root.querySelector('#mais').onclick = () => ir(ler() + t.passo, true);
        root.querySelector('#go').onclick = () => done(ler());
        return;
      }
      if (t.tipo === 'um') {
        root.innerHTML = head + `<div class="opts">${t.opcoes.map(([v, e, l]) => `<button class="opt" data-v="${v}"><span class="e">${e}</span><span>${l}</span></button>`).join('')}</div>`;
        root.querySelectorAll('.opt').forEach(b => b.onclick = async () => { b.classList.add('sel'); await sleep(FAST ? 50 : 250); done(b.dataset.v); });
        return;
      }
      if (t.tipo === 'varios') {
        const sel = new Set();
        root.innerHTML = head + `<div class="opts">${t.opcoes.map(([v, e, l, , so]) => `<button class="opt multi" data-v="${v}"${so ? ' data-so="1"' : ''}><span class="e">${e}</span><span>${l}</span><i class="box"></i></button>`).join('')}</div>
          <button class="btn" id="go" disabled>Continuar</button>`;
        const go = root.querySelector('#go'), bts = [...root.querySelectorAll('.opt')];
        bts.forEach(b => b.onclick = () => {
          const v = b.dataset.v;
          if (b.dataset.so) { sel.clear(); sel.add(v); } else { sel.has(v) ? sel.delete(v) : sel.add(v); bts.filter(x => x.dataset.so).forEach(x => sel.delete(x.dataset.v)); }
          bts.forEach(x => x.classList.toggle('sel', sel.has(x.dataset.v)));
          go.disabled = !sel.size;
        });
        go.onclick = () => done([...sel]);
        return;
      }
      if (t.tipo === 'texto') {
        root.innerHTML = head + `<textarea id="tx" class="inp an-tx" maxlength="200" rows="4" placeholder="Escreva do jeito que vier. Só a Bia vai ler."></textarea>
          <div class="an-cont"><button class="btn ghost" id="pula" type="button">Prefiro não escrever</button><small id="cnt">0/200</small></div>
          <label class="an-ok"><input type="checkbox" id="ok"> Concordo que minhas respostas sejam usadas para montar o meu plano.</label>
          <button class="btn" id="go" disabled>Enviar minha ficha 💚</button>`;
        const tx = root.querySelector('#tx'), go = root.querySelector('#go'), ok = root.querySelector('#ok');
        tx.oninput = () => { root.querySelector('#cnt').textContent = tx.value.length + '/200'; };
        root.querySelector('#pula').onclick = () => { tx.value = ''; tx.oninput(); ok.focus(); };
        ok.onchange = () => { go.disabled = !ok.checked; };
        go.onclick = () => done(tx.value.trim());
      }
    });
  }

  /* ---------- envio ---------- */
  function enviar(produto) {
    const r = S.r;
    const payload = { tipo: 'anamnese', versao: 2, email, visitor_id: visitorId(), pedido, nome: r.nome, idade: r.idade, altura: r.altura, peso: r.peso, objetivo: r.objetivo,
      tempo: r.tempo, motivo: r.motivo, horario: r.horario, saude: r.saude, texto: r.texto || '', complemento: produto || '', at: new Date().toISOString() };
    store.set('eb_anamnese_ok', { at: payload.at, complemento: produto || '' });
    if (DEMO) return;
    outbox('anamnese', payload);
    postJSON(CONFIG.n8n.ficha, payload);
    const { texto, nome: _n, email: _e, altura: _a, peso: _p, ...semPii } = payload;   // texto livre, medidas e PII nunca vão pro analytics
    track('anamnese_complete', { ...semPii, escreveu: !!texto });
  }

  /* ---------- análise ---------- */
  async function analise() {
    prog(perguntas); root.className = 'screen an-analise';
    const passos = ['Lendo as suas respostas', 'Cruzando com o seu quiz', 'Montando o seu ponto de partida', 'Preparando a sua devolutiva'];
    root.innerHTML = `<div class="info center"><div class="spinner"></div><h2>Analisando a sua ficha…</h2>
      <ul class="load">${passos.map(p => `<li>${p}</li>`).join('')}</ul><div class="progress an-pct"><i></i></div></div>`;
    const lis = root.querySelectorAll('.load li'), pct = root.querySelector('.an-pct i');
    for (let k = 0; k < lis.length; k++) { await sleep(FAST ? 120 : 1250); lis[k].classList.add('done'); pct.style.width = ((k + 1) / lis.length) * 100 + '%'; }
    await sleep(FAST ? 50 : 500);
  }

  /* ---------- devolutiva + oferta ---------- */
  function cartaoOferta(produto, preco, de, selo, linha) {
    const p = CONFIG.products[produto];
    return `<div class="an-oferta">
      <small>${selo}</small>
      <img src="${produto === 'barriga' ? '/assets/img/capa-barriga-v4.webp' : '/assets/img/capa-acelerador-v4.webp'}" alt="" class="an-capa-prod">
      <h3>${esc(p.name)}</h3>
      ${de ? `<p class="an-de">De <s>${brl(de)}</s> por apenas</p>` : ''}
      <span class="big">${brl(preco)}</span>
      <p class="inst">${linha}</p>
      <p class="gar">🛡️ ${A.garantiaDias} dias de garantia: se não gostar, devolvemos tudo.</p>
    </div>`;
  }

  function mostrarDevolutiva(produto) {
    const d = devolutiva(S.r, S.r.nome || '', produto, quiz.r || {});
    bar.parentElement.classList.add('hidden');
    root.className = 'screen an-devolutiva';
    const of = produto && A.ofertas[produto];
    root.innerHTML = `<article class="an-carta">${d.abertura}
        ${d.blocos.map(b => `<section class="an-bloco"><h3><span>${b.ico}</span> ${b.t}</h3>${b.html}</section>`).join('')}
        <p class="an-ass">Com carinho,<br><b>Bia · Efeito Biquíni</b></p>
      </article>
      ${of ? cartaoOferta(produto, of.oferta.price, produto === 'acelerador' ? 192 : 0, 'PROTOCOLO COMPLEMENTAR INDICADO PARA O SEU CASO', 'pagamento único · entra no seu app na hora · preço de boas-vindas')
        + `<div class="an-acoes"><button class="btn pulse" id="sim">Quero adicionar ao meu plano</button><button class="btn ghost" id="nao">Não, quero só o Efeito Biquíni</button></div>`
        : `<div class="an-acoes"><button class="btn" id="nao">Liberar meu acesso</button></div>`}`;
    track('devolutiva_view', { product: produto || 'nenhum', sem_oferta_saude: semOferta(S.r) });
    if (of) track('upsell_offer_view', { product: produto, value: of.oferta.price, page: 'anamnese' });
    return d;
  }

  function mostrarDownsell(produto, d) {
    const of = A.ofertas[produto];
    root.className = 'screen an-downsell';
    root.innerHTML = `<div class="info an-espera">
        <h2>Espera, ${nome()}. 🥺</h2>
        <p>${S.r.texto ? 'Eu li o que você me escreveu.' : 'Eu li a sua ficha inteira.'} Não quero que o preço seja o que te separa de <b>${esc(d.objetivo)}</b>.</p>
        <p>Então fica assim: o <b>${esc(CONFIG.products[produto].name)} completo</b> por <b>${brl(of.downsell.price)}</b>. É metade do preço, e esse valor só existe nesta tela. <b>Se você fechar, ele não volta.</b></p>
      </div>
      ${cartaoOferta(produto, of.downsell.price, of.oferta.price, 'ÚLTIMA CHANCE · 50% OFF', 'o mesmo conteúdo completo, pagamento único')}
      <div class="an-acoes"><button class="btn pulse" id="sim">Quero por ${brl(of.downsell.price)}</button><button class="btn ghost" id="nao">Não, liberar meu acesso</button></div>`;
    track('downsell_offer_view', { product: produto, value: of.downsell.price, page: 'anamnese' });
  }

  function mostrarFinal(d, comprou) {
    root.className = 'screen an-final';
    const link = decorate('/app/' + (email ? '?email=' + encodeURIComponent(email) : ''));
    root.innerHTML = `<div class="info center">
        <div class="info-ico">💚</div>
        <h2>Pronto, ${nome()}. Seu acesso está liberado.</h2>
        ${comprou ? `<p><b>${esc(CONFIG.products[comprou].name)}</b> já está no seu app, junto com o Efeito Biquíni.</p>` : ''}
      </div>
      <section class="an-carta an-plano"><h3>🧭 O seu plano pra começar</h3>${d.plano}<p class="an-ass">A sua devolutiva fica salva no app, em <b>Perfil</b>.</p></section>
      <a class="btn" id="app" href="${link}">📱 Abrir meu app</a>`;
    root.querySelector('#app').onclick = () => track('anamnese_to_app', { comprou: comprou || '' });
  }

  const clique = () => new Promise(res => { root.querySelector('#sim')?.addEventListener('click', () => res('sim')); root.querySelector('#nao').addEventListener('click', () => res('nao')); });

  /* ---------- roteiro ---------- */
  const alvo = q.get('tela');
  if (DEMO && alvo && /^\d+$/.test(alvo)) { return tela(+alvo); }
  if (!(DEMO && alvo)) for (let i = S.i || 0; i < TELAS.length; i++) await tela(i);
  if (!alvo || alvo === 'analise') await analise();
  if (alvo === 'analise') return;
  const tem = (store.get('eb_ent') || {}).products || [];
  const produto = complementoDe(S.r, { tem });
  enviar(produto);
  window.scrollTo(0, 0);
  const d = mostrarDevolutiva(produto);
  if (alvo === 'devolutiva') return;
  let comprou = '';
  if (produto) {
    let r = alvo === 'downsell' || alvo === 'final' ? 'nao' : await clique();
    if (r === 'sim' && await comprar(produto, 'oferta')) comprou = produto;
    if (!comprou) {
      track('upsell_decline', { product: produto, page: 'anamnese' });
      window.scrollTo(0, 0); mostrarDownsell(produto, d);
      if (alvo === 'downsell') return;
      r = alvo === 'final' ? 'nao' : await clique();
      if (r === 'sim' && await comprar(produto, 'downsell')) comprou = produto;
    }
  } else if (alvo !== 'final') await clique();
  window.scrollTo(0, 0);
  mostrarFinal(d, comprou);
}

/* Compra do complemento: ligada ao Pix na tela / 1 clique da Cakto na etapa de integração (compra-upsell.js). */
async function comprar() { return false; }

/* Tela de bloqueio do app (compra nova sem ficha) e cartão do Início (compra antiga sem ficha). */
export function gateHtml(nome, link, ajuda) {
  return `<div class="an-gate"><div class="info center">
      <div class="info-ico">📋</div>
      <h2>Seu acesso está quase liberado${nome ? ', ' + esc(nome) : ''}.</h2>
      <p>Falta só a sua <b>ficha de anamnese</b>: 2 minutos, e é com ela que o seu plano é montado.</p>
    </div>
    <a class="btn" href="${link}">Preencher minha ficha</a>
    <a class="btn ghost" href="${ajuda}" target="_blank" rel="noopener">Preciso de ajuda</a></div>`;
}
export function cardHtml(link) {
  return `<a class="an-card" href="${link}"><span class="an-card-ico">📋</span><span><b>Sua ficha de anamnese está pendente.</b>
    Em 2 minutos você recebe a sua devolutiva e o seu ponto de partida ajustado.<em>Preencher agora →</em></span></a>`;
}

function mostrarApp(root, modo, nome) {
  document.querySelector('.qhead')?.classList.add('hidden');
  document.querySelector('.an-ajuda')?.classList.add('hidden');
  root.className = 'screen';
  root.innerHTML = modo === 'gate'
    ? gateHtml(nome, '/anamnese/', CONFIG.anamnese.ajuda)
    : `<div class="an-app-demo"><p class="eyebrow">Início</p><h2>Bom dia, ${esc(nome)} ☀️</h2>${cardHtml('/anamnese/')}<div class="an-app-fake">Dia 3 de 21 · ritual de hoje</div></div>`;
}
