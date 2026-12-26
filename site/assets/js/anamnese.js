/* Ficha de anamnese obrigatória (pós-compra): abertura + 8 perguntas (nome e idade vêm do quiz, não são perguntados de novo; altura e peso em régua, como nos modelos) → análise
   → devolutiva curta + presente → oferta do Acelerador Bumbum Cheio (acompanhamento com a Bia, R$ 97, vídeo) → downsell só a Bia (R$ 47) → acesso.
   22/12: substitui o complemento único de 21/12 (Sob Medida OU Barriga, R$ 67 → 33,50), que continua aqui só para quem retoma uma oferta antiga.
   Respostas: localStorage `eb_anamnese` (retoma de onde parou) + n8n.ficha com tipo 'anamnese' (o texto livre só vai pra lá).
   Modo demonstração (prints para aprovação, sem servidor): ?demo=sm|barriga|gravida&tela=<n|analise|devolutiva|oferta|downsell|final>[&metodo=cartao][&comprou=acomp]
   e ?demo=gate | ?demo=card (tela de bloqueio e cartão do app). */
import { CONFIG } from './config.js';
import { track } from './track.js';
import { store, visitorId, decorate } from './attribution.js';
import { outbox } from './outbox.js';
import { goCheckout, platform } from './checkout.js';
import { metodoDoFront, pixCriar, pixPago, qrSvg, copiar } from './pix-chat.js';
import { answers } from './ui.js';
import { TELAS } from './anamnese-data.js';
import { complementoDe, devolutiva, semOferta, esc } from './devolutiva.js';
import { gateHtml, cardHtml } from './anamnese-app.js';
import { htmlDevolutiva, htmlOferta, ligarOferta, htmlDownsell, htmlComecar, ligarFixo, aquecerVideo } from './acomp-oferta.js';
import { MOTIVO } from './anamnese-data.js';

const A = CONFIG.anamnese;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const q = new URLSearchParams(location.search);
/* e-mail na URL (?email= da Cakto/upsell, ?e= da régua, do app e da volta do 1 clique): lido aqui e tirado da barra de endereço
   ANTES de o rastreamento começar (o index.html só chama initTracking depois que este módulo carrega), pra ele não ir na URL
   dos eventos (Meta Pixel, PostHog). Fica no sessionStorage desta aba: recarregar (voltou do app do banco) continua tratando
   o e-mail como "veio do link" (confiável), sem ele na URL. */
const EMAIL_URL = (() => {
  const e = (q.get('email') || q.get('e') || '').trim();
  const valido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : '';
  try {
    if (valido) sessionStorage.setItem('eb_an_email', valido);
    if (q.has('email') || q.has('e')) {
      const u = new URL(location.href); u.searchParams.delete('email'); u.searchParams.delete('e');
      history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    }
    return valido || sessionStorage.getItem('eb_an_email') || '';
  } catch (err) { return valido; }
})();
const DEMO = q.get('demo') || '';
const FAST = q.has('fast') || !!DEMO;
const brl = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(',00', '');

/* Perfis de demonstração: respostas da ficha + do quiz (o quiz real vem do localStorage `eb_quiz` ou, em outro aparelho, do n8n pelo pedido) */
const PERFIS = {
  sm: { r: { altura: 162, peso: 68, objetivo: 'empinado', tempo: '5mais', motivo: 'desanimo', horario: 'acordar', saude: ['nenhuma'], texto: 'Tenho vergonha de usar biquíni na frente do meu marido e das minhas amigas.' },
    quiz: { nome: 'Ana', r: { idade: '35-39', formato: 'achatado', evita: ['praia', 'foto'], ouviu: ['familia'], tentou: ['academia', 'youtube'], desejo: ['canga'] } } },
  barriga: { r: { altura: 158, peso: 74, objetivo: 'inchaco', tempo: 'gravidez', motivo: 'tempo', horario: 'noite', saude: ['lombar'], texto: '' },
    quiz: { nome: 'Ana', r: { idade: '40-45', formato: 'caido', evita: ['roupa', 'luz'], ouviu: ['eu'], tentou: ['creme'], desejo: ['jeans'] } } },
  gravida: { r: { altura: 165, peso: 70, objetivo: 'firme', tempo: '1a3', motivo: 'vergonha', horario: 'livre', saude: ['joelho'], texto: '' },
    quiz: { nome: 'Ana', r: { idade: '30-34', formato: 'semvolume', evita: ['academia'], ouviu: ['olhar'], tentou: ['nada'] } } },
};
async function getJSON(url, ms = 4000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { cache: 'no-store', signal: ctl.signal }); return r.ok ? await r.json() : null; }
  catch (e) { return null; } finally { clearTimeout(t); }
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/* e-mail da URL (link da régua) é confiável; o guardado no aparelho pode ser de outra compra/pessoa: o n8n acha o front mais
   recente pelo e-mail OU pelo visitor_id e devolve o e-mail dessa compra (mesma correção do chat em 15/12) */
async function doServidor(email, confiavel) {
  if (!confiavel && CONFIG.n8n.pixInfo) {
    const j = await getJSON(`${CONFIG.n8n.pixInfo}?${new URLSearchParams(email ? { e: email, v: visitorId() } : { v: visitorId() })}`, 3500);
    if (j?.ok && EMAIL_RE.test(String(j.email || ''))) {
      const novo = String(j.email).toLowerCase();
      if (novo !== email) track('anamnese_email_resolvido', { trocou: !!email });
      email = novo;
    }
  }
  if (!email || !CONFIG.n8n.acesso) return email ? { email } : null;
  const j = await getJSON(`${CONFIG.n8n.acesso}?e=${encodeURIComponent(email)}`, 3500);
  if (!j) return { email };                                  // servidor fora: segue com o que o aparelho sabe
  if (!j.ok) return { email, products: [] };                 // respondeu "sem compra com este e-mail": os produtos guardados no aparelho são de outra conta
  return { email, products: j.products || [], nome: j.nome || '', status: j.anamnese?.status || '', quiz: j.anamnese?.quiz || null };
}

function emailDaUrl() { return EMAIL_URL; }

/* saúde é dado sensível (LGPD): nos eventos de analytics vai só "tem alguma restrição?"; a lista vai só na ficha (n8n) */
const temRestricao = v => Array.isArray(v) && v.some(x => x && x !== 'nenhuma');
const brlNb = v => brl(v).replace(' ', '\u00a0');   // "R$ 97" sem quebrar entre o R$ e o valor

/* ficha enviada que não chegou (sem rede): reenvia até o navegador confirmar a entrega. Sem a ficha no servidor o acesso não sai. */
async function entregar(payload) {
  if (!CONFIG.n8n.ficha) return false;
  store.set('eb_anamnese_fila', payload);
  for (let k = 0; k < 5; k++) {
    try {
      await fetch(CONFIG.n8n.ficha, { method: 'POST', body: JSON.stringify(payload), keepalive: true, mode: 'no-cors', headers: { 'Content-Type': 'text/plain' } });
      store.set('eb_anamnese_fila', null); return true;
    } catch (e) { await sleep(1500 * (k + 1)); }
  }
  track('anamnese_envio_falhou', {}); return false;
}

export async function run(root, { bar, ajuda }) {
  if (q.has('refazer')) ['eb_anamnese', 'eb_anamnese_ok', 'eb_anamnese_fila'].forEach(k => store.set(k, null));   // teste: começar do zero neste aparelho
  const perfil = PERFIS[DEMO];
  let email = emailDaUrl();
  const daUrl = !!email;
  email = email || store.get('eb_email') || '';
  if (!DEMO) {
    const fila = store.get('eb_anamnese_fila');
    if (fila?.email) entregar(fila);
    root.innerHTML = '<div class="info center"><div class="spinner"></div><p>Abrindo a sua ficha…</p></div>';
  }
  /* o que o servidor sabe (Escola · Acesso): produtos, ficha já enviada, quiz feito em outro aparelho e o nome da compra.
     Sem e-mail (a página da Cakto nem sempre manda), acha a compra pelo visitor_id. Falha = segue só com o aparelho. */
  const srv = DEMO ? null : await doServidor(email, daUrl);
  if (srv?.email) email = srv.email;
  if (email) store.set('eb_email', email);
  /* respostas e "ficha feita" guardadas neste aparelho valem só para o mesmo e-mail (celular dividido / compra de outra pessoa) */
  let S = store.get('eb_anamnese') || { r: {}, i: 0 };
  const outra = !perfil && S.email && email && S.email !== email;
  if (outra) S = { r: {}, i: 0 };
  if (email && !perfil) S.email = email;
  let quiz = perfil ? perfil.quiz : outra ? { r: {} } : answers();   // nome, idade, formato, evita, ouviu, tentou: já vêm do quiz
  if (perfil) Object.assign(S, { r: { ...perfil.r }, i: 0 });
  S.r.nome = S.r.nome || (quiz.nome || q.get('nome') || '').split(' ')[0] || '';
  S.r.idade = S.r.idade || quiz.r?.idade || '';
  if (srv?.quiz?.r && !Object.keys(quiz.r || {}).length) quiz = { nome: srv.quiz.nome || '', r: srv.quiz.r };
  if (!quiz.nome && srv?.nome) quiz = { ...quiz, nome: srv.nome };
  if (!S.r.nome) S.r.nome = (quiz.nome || '').split(' ')[0];
  if (!S.r.idade) S.r.idade = quiz.r?.idade || '';
  const pedido = q.get('t') || '';
  const isenta = srv?.status === 'isenta';                  // comprou antes do corte: já tem o app, a ficha é convite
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
      const done = v => {
        if (v !== undefined) S.r[t.id] = v;
        track('anamnese_step', t.id === 'saude' ? { step: t.id, tem_restricao: temRestricao(v) }
          : { step: t.id, value: t.id === 'texto' ? (v ? 'escreveu' : 'vazio') : t.tipo === 'medida' ? 'ok' : v });
        S.i = i + 1; salvar(); resolve();
      };
      const head = `<h2 class="q">${t.q || ''}</h2>${t.sub ? `<p class="sub">${t.sub}</p>` : ''}`;

      if (t.tipo === 'abertura') {
        root.innerHTML = isenta ? `<div class="info an-capa">
            <span class="an-selo">FICHA DE ANAMNESE</span>
            <h1>Antes do seu próximo ritual, eu preciso te conhecer de verdade${S.r.nome ? ', ' + nome() : ''}.</h1>
            <p>As respostas do seu teste eu já tenho. Faltam só <b>${perguntas} perguntas rápidas</b>, 1 minutinho. É com elas que eu ajusto o seu ponto de partida no Efeito Biquíni.</p>
            <p>Sem a sua ficha, eu estaria te dando o mesmo plano que dou pra todo mundo. <b>E você não pagou pra ser só mais uma.</b></p>
          </div>
          <button class="btn" id="go">Começar minha ficha ✅</button>` : `<div class="info an-capa">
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
          ${email ? '' : '<label class="an-lbl" for="em">E-mail usado na compra</label><input id="em" class="inp" type="email" autocomplete="email" inputmode="email" placeholder="seu@email.com">'}
          <label class="an-ok"><input type="checkbox" id="ok" checked> Concordo que minhas respostas sejam usadas para montar o meu plano.</label>
          <button class="btn" id="go" disabled>Enviar minha ficha 💚</button>`;
        const tx = root.querySelector('#tx'), go = root.querySelector('#go'), ok = root.querySelector('#ok');
        tx.oninput = () => { root.querySelector('#cnt').textContent = tx.value.length + '/200'; };
        root.querySelector('#pula').onclick = () => { tx.value = ''; tx.oninput(); ok.focus(); };
        const em = root.querySelector('#em');
        const valida = () => { go.disabled = !ok.checked || (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em.value.trim())); };
        ok.onchange = valida; if (em) em.oninput = valida; valida();
        go.onclick = () => { if (em) { email = em.value.trim().toLowerCase(); store.set('eb_email', email); } done(tx.value.trim()); };
      }
    });
  }

  /* ---------- envio ---------- */
  function enviar(produto) {
    const r = S.r;
    const payload = { tipo: 'anamnese', versao: 2, email, visitor_id: visitorId(), pedido, nome: r.nome, idade: r.idade, altura: r.altura, peso: r.peso, objetivo: r.objetivo,
      tempo: r.tempo, motivo: r.motivo, horario: r.horario, saude: r.saude, texto: r.texto || '', complemento: produto || '', at: new Date().toISOString() };
    if (DEMO) return;
    store.set('eb_anamnese_ok', { at: payload.at, complemento: produto || '', email });
    outbox('anamnese', payload);
    entregar(payload);
    const { texto, nome: _n, email: _e, altura: _a, peso: _p, saude: _s, ...semPii } = payload;   // texto livre, medidas, saúde e PII nunca vão pro analytics
    track('anamnese_complete', { ...semPii, escreveu: !!texto, tem_restricao: temRestricao(_s) });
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
      ${of ? cartaoOferta(produto, of.oferta.price, of.de || 0, 'PROTOCOLO COMPLEMENTAR INDICADO PARA O SEU CASO', 'pagamento único · entra no seu app na hora · preço de boas-vindas')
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
      <div class="an-acoes"><button class="btn pulse" id="sim">Quero por ${brl(of.downsell.price)}</button><button class="btn ghost" id="nao">${isenta ? 'Não, voltar pro meu app' : 'Não, liberar meu acesso'}</button></div>`;
    track('downsell_offer_view', { product: produto, value: of.downsell.price, page: 'anamnese' });
  }

  function mostrarFinal(d, comprou) {
    if (!comprou && A.acomp?.ativo && jaTem('acomp')) comprou = 'acomp';   // já comprou (voltou depois, recarregou): mostra o botão do WhatsApp
    root.className = 'screen an-final';
    const link = decorate('/app/' + (email ? '?email=' + encodeURIComponent(email) : ''));
    root.innerHTML = `<div class="info center">
        <div class="info-ico">💚</div>
        <h2>${isenta ? `Ficha recebida, ${nome()}. 💚` : `Pronto, ${nome()}. Seu acesso está liberado.`}</h2>
        ${comprou && comprou !== 'acomp' ? `<p><b>${esc(CONFIG.products[comprou].name)}</b> já está no seu app, junto com o Efeito Biquíni.</p>` : ''}
      </div>
      ${comprou === 'acomp' ? htmlComecar(S.r.nome || '') : ''}
      <section class="an-carta an-plano"><h3>🧭 O seu plano pra começar</h3>${d.plano}</section>
      <a class="btn${comprou === 'acomp' ? ' ghost' : ''}" id="app" href="${link}">📱 Abrir meu app</a>`;
    root.querySelector('#app').onclick = () => track('anamnese_to_app', { comprou: comprou || '' });
    const bia = root.querySelector('#bia');
    if (bia) bia.onclick = () => track('acomp_start_click', { page: 'anamnese' });
  }


  /* ---------- compra do complemento ----------
     Pix na tela é o padrão: a ficha pode ser preenchida dias depois da compra, e o Pix não depende da sessão da Cakto.
     Cartão logo depois do front no cartão → 1-clique da Cakto (volta para /anamnese/?comprou=). Sem e-mail → checkout.
     Devolve true (pagou aqui), false (recusou) ou fica pendente enquanto o navegador vai para o checkout. */
  const acoes = () => root.querySelector('.an-acoes');
  /* oferta com vídeo: segura (pausa) a VSL enquanto a caixa de pagamento está aberta. Trocado em oferecerAcomp. */
  let segurarVideo = () => {};
  /* Pix gerado nesta compra que ainda vale (recarregou a página: voltou do app do banco) → reabre a mesma caixa, sem gerar outro */
  const pixVivo = (produto, kind) => (S.pix && S.pix.qr && S.pix.kind === kind && (S.pix.produto || produto) === produto
    && Date.parse(S.pix.expira || '') > Date.now() ? S.pix : null);
  /* 25/12 (teste do dono): foi pro checkout da Cakto e voltou sem comprar → a tela ficava presa em "Gerando o seu Pix…" e o
     downsell não aparecia. Agora quem vai pro checkout fica marcado (S.checkout) e a volta vale como "Não": oferta → downsell,
     downsell → tela final. Volta pelo cache do navegador (iPhone, "voltar") = pageshow; volta recarregando = no início (retomada). */
  let aoVoltarCheckout = null;
  window.addEventListener('pageshow', e => {
    if (!e.persisted || !S.checkout) return;
    const c = S.checkout; S.checkout = null; salvar();
    track('upsell_volta_checkout', { kind: c.kind, product: c.produto, source: c.source, via: 'cache', seg_fora: Math.round((Date.now() - c.at) / 1000), page: 'anamnese' });
    const f = aoVoltarCheckout; aoVoltarCheckout = null;
    if (f) f();
  });
  /* retomar = S.pix guardado (pixVivo): reabre direto a caixa do Pix, com a conferência do pagamento rodando */
  function comprar(produto, kind, recusa, retomar = null) {
    const of = A.ofertas[produto][kind];
    const value = of.price, evt = kind === 'downsell' ? 'downsell' : 'upsell';
    const nomeP = produto === 'acomp' && kind === 'downsell' ? 'Acompanhamento com a Bia' : CONFIG.products[produto].name;
    const irCheckout = source => {   // o evento <evt>_checkout é registrado pelo goCheckout (eventName), não aqui de novo
      S.checkout = { kind, produto, source, at: Date.now() }; salvar();
      goCheckout(produto, { source: 'anamnese_' + kind + '_' + source, eventName: evt + '_checkout', offer: of.offerId, email, value }); };
    if (!retomar) track(evt + '_accept', { product: produto, value, page: 'anamnese' });
    return new Promise(async res0 => {
      /* "voltar" do celular com a caixa de pagamento aberta (Pix/1 clique) também vale como "Não" (dono, 25/12):
         oferta → downsell, downsell → tela final. Some quando a compra termina de qualquer jeito. */
      const res = v => { window.removeEventListener('popstate', voltouHist); aoVoltarCheckout = null; res0(v); };
      const voltouHist = () => { track(evt + '_nao_click', { posicao: 'voltar_pagamento', page: 'anamnese' }); parar(); S.pix = null; salvar(); res(false); };
      if (DEMO || platform() !== 'cakto') return res(false);
      const nao = () => { const b = document.createElement('button'); b.className = 'btn ghost'; b.textContent = recusa; b.onclick = () => { parar(); S.pix = null; salvar(); res(false); }; return b; };
      const cartao = () => { const b = document.createElement('button'); b.className = 'btn ghost'; b.textContent = 'Prefiro pagar no cartão'; b.onclick = () => { parar(); irCheckout('prefere_cartao'); }; return b; };
      let parar = () => {};
      aoVoltarCheckout = () => { parar(); res(kind === 'downsell' ? 'de_novo' : false); };   // voltou do checkout sem comprar (pageshow, acima): oferta → downsell; downsell → o downsell de novo (dono, 25/12)
      if (!armado) { try { history.pushState({ eb: 'oferta' }, ''); armado = true; } catch (e) { /* sem histórico */ } }   // Pix reaberto depois de recarregar: ainda não tinha a entrada extra
      window.addEventListener('popstate', voltouHist);
      if (!email) { irCheckout('sem_email'); return; }
      const ac = acoes();
      /* os "Não, prefiro…" de fora da caixa de pagamento ficariam mortos (o clique já foi usado): some com eles; a recusa fica dentro da caixa */
      root.querySelectorAll('#nao0, #nao, #nao2').forEach(b => { if (!ac.contains(b)) b.hidden = true; });
      segurarVideo();

      const mostrarPix = j => {
        const geradoEm = j.em || Date.now();
        ac.innerHTML = `<div class="an-pix"><small>PIX · ${esc(nomeP)} · ${brlNb(j.valor || value)}</small><div class="an-qr">${qrSvg(j.qr)}</div>
          <p>Abra o app do seu banco, escolha <b>Pix → Copia e Cola</b> e cole o código.</p><p class="an-pix-st" aria-live="polite">⏳ Aguardando o pagamento…</p></div>`;
        const copia = document.createElement('button'); copia.className = 'btn'; copia.textContent = '📋 Copiar código Pix';
        copia.onclick = async () => { const ok = await copiar(j.qr); track('pix_chat_copiar', { kind, ok, page: 'anamnese' }); copia.textContent = ok ? '✅ Copiado! Cole no app do banco' : 'Segure no código e copie'; };
        ac.append(copia, cartao(), nao());
        let vivo = true, busy = false;
        const expira = Date.parse(j.expira || '') || Date.now() + 30 * 60 * 1000;
        const confere = async () => {
          if (!vivo || busy) return; busy = true;
          const pago = await pixPago(email, kind, j.desde, produto); busy = false;
          if (!vivo) return;
          if (pago) { parar(); S.pix = null; salvar(); track(evt + '_pix_pago', { product: produto, value, page: 'anamnese', seg_ate_pagar: Math.round((Date.now() - geradoEm) / 1000), ...(retomar ? { retomou: true } : {}) }); res(true); }
          else if (Date.now() > expira) { parar(); track('pix_chat_expirou', { kind, page: 'anamnese' });
            ac.innerHTML = '<p class="an-pix-st">⌛ Esse Pix expirou.</p>'; const novo = document.createElement('button'); novo.className = 'btn'; novo.textContent = 'Gerar um novo Pix'; novo.onclick = () => { novo.disabled = true; pix(); }; ac.append(novo, cartao(), nao()); }
        };
        const volta = () => { if (document.visibilityState === 'visible') confere(); };
        const timer = setInterval(confere, 4000);
        document.addEventListener('visibilitychange', volta);
        parar = () => { vivo = false; clearInterval(timer); document.removeEventListener('visibilitychange', volta); };
        if (retomar) confere();   // voltou do banco: confere já, sem esperar os 4 s
      };
      const pix = async () => {
        ac.innerHTML = '<button class="btn" disabled>Gerando o seu Pix…</button>';
        const j = await pixCriar(email, kind, produto);
        if (!j.ok) { track('pix_chat_falha', { kind, page: 'anamnese' }); irCheckout('pix_falhou'); return; }
        track('pix_chat_gerado', { kind, value, page: 'anamnese' });
        /* recarregou a página (voltou do app do banco)? reabre este mesmo Pix e confere o pagamento */
        S.pix = { kind, desde: j.desde, produto, qr: j.qr, valor: j.valor || value, expira: j.expira || new Date(Date.now() + 30 * 60 * 1000).toISOString(), em: Date.now() };
        salvar();
        retomar = null;
        mostrarPix(S.pix);
      };

      if (retomar) { track('pix_chat_retomado', { kind, product: produto, page: 'anamnese' }); return mostrarPix(retomar); }
      ac.innerHTML = '<button class="btn" disabled>Preparando o pagamento…</button>';
      const { metodo } = metodoCache && metodoCache.p === produto ? metodoCache : await metodoDoFront({ email, vid: visitorId(), p: produto });
      if (metodo === 'cartao') {                                     // 1-clique da Cakto (só funciona logo depois do checkout)
        track(evt + '_botao', { rota: 'cakto_1clique', page: 'anamnese' });
        /* o=oferta|downsell: na volta (upsell_volta_1clique) dá pra saber se foi o R$ 97 ou o R$ 47 */
        const volta = `${location.origin}/anamnese/?comprou=${produto}&o=${kind === 'downsell' ? 'downsell' : 'oferta'}&e=${encodeURIComponent(email)}`;
        ac.innerHTML = `<cakto-upsell-buttons><cakto-upsell-accept bg-color="#1f8a4c" text-color="#ffffff" upsell-accept-url="${esc(volta)}" offer-id="${esc(of.offerId)}" app-base-url="https://app.cakto.com.br" offer-type="${kind === 'downsell' ? 'downsell' : 'upsell'}">Confirmar ${esc(nomeP)} por ${brl(value)}</cakto-upsell-accept></cakto-upsell-buttons>`;
        ac.append(nao());
        ac.addEventListener('click', e => {
          if (!e.target.closest('cakto-upsell-accept')) return;
          S.checkout = { kind, produto, source: '1clique', at: Date.now() }; salvar();   // o 1 clique abre a Cakto: voltar sem pagar = "Não"
          track(evt + '_1clique_confirmar', { product: produto, value, page: 'anamnese' });
        });
        if (!document.getElementById('cakto-upsell-js')) { const sc = document.createElement('script'); sc.id = 'cakto-upsell-js'; sc.src = 'https://caktoscripts.nyc3.cdn.digitaloceanspaces.com/upsell.js'; document.body.appendChild(sc); }
        setTimeout(() => { if (!customElements.get('cakto-upsell-accept') && ac.isConnected) { track('cakto_upsell_fallback', { page: 'anamnese', kind }); irCheckout('fallback_1clique'); } }, 5000);
        return;
      }
      track(evt + '_botao', { rota: 'pix_na_tela', metodo_front: metodo || 'desconhecido', page: 'anamnese' });
      pix();
    });
  }

  /* qual botão ela tocou (rastreio 23/12): sim3 = logo depois do vídeo, sim = no bloco de preço, sim2 = no fim da página; nao/nao2 idem.
     Só a 1ª resposta conta: depois dela, os outros botões não geram evento (sim2/sim3 só rolam até a caixa de pagamento). */
  const POS = { sim3: 'topo', sim: 'preco', sim2: 'final', simf: 'fixo', nao0: 'durante_video', nao: 'preco', nao2: 'final', voltar: 'voltar' };
  const telaEvt = () => root.classList.contains('an-downsell') ? 'downsell' : 'upsell';
  const marca = (id, r) => track(telaEvt() + (r === 'sim' ? '_cta_click' : '_nao_click'),
    { posicao: POS[id] || id, page: 'anamnese', seg_na_tela: Math.round((Date.now() - (S.telaEm || Date.now())) / 1000), metodo_front: metodoCache?.metodo || 'desconhecido' });
  const rolarAtePreco = () => root.querySelector('#preco .an-acoes')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const soRolar = () => root.querySelectorAll('#sim2, #sim3').forEach(b => b.addEventListener('click', rolarAtePreco));   // Pix reaberto: sem clique() nesta tela
  /* 25/12 (dono): o "voltar" do celular na oferta vale como "Não" → abre o downsell (no downsell, leva à tela final).
     Uma entrada extra no histórico por vez: se ela já foi gasta (voltou com o Pix aberto, por ex.), a próxima tela arma outra. */
  let armado = false;
  window.addEventListener('popstate', () => { armado = false; });
  const clique = () => new Promise(res => {
    S.telaEm = Date.now();
    let respondeu = false;
    const responder = (id, r) => { if (respondeu) return; respondeu = true; window.removeEventListener('popstate', voltou); marca(id, r); res(r); };
    const voltou = () => responder('voltar', 'nao');
    if (!armado) { try { history.pushState({ eb: 'oferta' }, ''); armado = true; } catch (e) { /* sem histórico: só os botões */ } }
    window.addEventListener('popstate', voltou);
    [['sim', 'sim'], ['sim2', 'sim'], ['sim3', 'sim'], ['simf', 'sim'], ['nao', 'nao'], ['nao2', 'nao'], ['nao0', 'nao']].forEach(([id, r]) =>   // nao0: embaixo do vídeo, antes do preço; simf: botão fixo do rodapé (rola sozinho, ligarFixo)
      (root.querySelector('#' + id) || document.getElementById(id))?.addEventListener('click', () => {
        if (id === 'sim2' || id === 'sim3') rolarAtePreco();
        responder(id, r);
      }));
  });
  /* como ela pagou o front (cartão recente → 12x em destaque e 1 clique; senão Pix) e se já tem o acompanhamento */
  let metodoCache = null;
  const metodoDe = async produto => {
    if (DEMO) return (metodoCache = { p: produto, metodo: q.get('metodo') || 'pix' });
    if (metodoCache?.p === produto) return metodoCache;
    const m = await metodoDoFront({ email, vid: visitorId(), p: produto });
    return (metodoCache = { ...m, p: produto });
  };

  /* ---------- roteiro ---------- */
  const alvo = q.get('tela');
  let precoAberto = '';   // motivo para abrir a oferta já com o preço visível ('do_app'); ver oferecerAcomp
  /* ficha já enviada (neste aparelho, pelo mesmo e-mail, ou no servidor). Etapa guardada em S.etapa: quem recarregou a página
     na oferta, no downsell ou no Pix (voltou do app do banco) continua de onde parou; só vai direto pro acesso quem já passou da oferta. */
  let ok = DEMO ? null : store.get('eb_anamnese_ok');
  if (ok && (!ok.email || (email && ok.email !== email))) ok = null;   // marca antiga (demo, sem e-mail) ou de outra pessoa: não vale
  if (ok && srv?.status === 'pendente' && Date.now() - Date.parse(ok.at || 0) > 10 * 60 * 1000 && !store.get('eb_anamnese_fila')) {
    ok = null; S.etapa = ''; track('anamnese_reenvio', {});       // servidor não tem a ficha: manda de novo (respostas guardadas)
  }
  const feita = ok || (srv?.status === 'ok' ? { at: '', complemento: '' } : null);
  const comprouQ = A.ofertas[q.get('comprou')] ? q.get('comprou') : '';   // só produtos vendidos aqui (não 'lanche'/'acompanhamento')
  const tem = srv?.products || Object.keys((store.get('eb_ent') || {}).products || {});   // eb_ent.products é objeto {front: {...}}
  /* já tem? o acompanhamento vem do servidor como 'acompanhamento' (ofertas qtkoksn/tfjsxbn), não pelo produto da Cakto */
  const jaTem = p => (p === 'acomp' ? tem.includes('acompanhamento') || tem.includes('acomp') : tem.includes(p));
  if (feita && !DEMO) {
    if (comprouQ) {
      const o = q.get('o');   // o=oferta|downsell vem na URL de volta do 1 clique (comprar)
      track('upsell_volta_1clique', { product: comprouQ, oferta: o === 'oferta' || o === 'downsell' ? o : 'desconhecida', page: 'anamnese' });
      S.etapa = 'final'; S.pix = null; salvar();
    }
    let etapa = ok && !comprouQ ? S.etapa : '';
    let prod = S.produto && A.ofertas[S.produto] && !jaTem(S.produto) ? S.produto : '';
    /* 26/12: quem parou na oferta antiga (Sob Medida/Barriga R$ 67, antes de 22/12) e volta agora vê a oferta nova do Acelerador
       (vídeo + R$ 97 → R$ 47), não a antiga. Pix antigo em aberto não é reaberto. */
    if (prod && prod !== 'acomp' && A.acomp?.ativo && !jaTem('acomp') && (etapa === 'oferta' || etapa === 'downsell')) {
      track('anamnese_oferta_antiga_trocada', { de: prod, etapa });
      prod = 'acomp'; S.produto = 'acomp'; S.pix = null; etapa = 'oferta'; S.etapa = 'oferta'; salvar();
    }
    /* voltou do checkout recarregando a página (sem o cache do navegador): mesma regra do pageshow (comprar) */
    const ck = S.checkout && !comprouQ && Date.now() - (S.checkout.at || 0) < 6 * 3600 * 1000 ? S.checkout : null;
    if (S.checkout) { S.checkout = null; salvar(); }
    if (ck && prod && (etapa === 'oferta' || etapa === 'downsell')) {
      track('upsell_volta_checkout', { kind: ck.kind, product: ck.produto, source: ck.source, via: 'recarregou', seg_fora: Math.round((Date.now() - ck.at) / 1000), page: 'anamnese' });
      if (ck.kind === 'oferta') { etapa = 'downsell'; S.etapa = 'downsell'; }
      else { etapa = 'downsell'; S.etapa = 'downsell'; }   // voltou do checkout do downsell: mostra o downsell de novo (dono, 25/12)
      S.pix = null; salvar();
    }
    if (prod && S.pix && await pixPago(email, S.pix.kind, S.pix.desde, S.pix.produto || prod)) {
      track((S.pix.kind === 'downsell' ? 'downsell' : 'upsell') + '_pix_pago', { product: prod, page: 'anamnese', retomou: true });
      S.pix = null; S.etapa = 'final'; salvar(); bar.parentElement.classList.add('hidden');
      return mostrarFinal(devolutiva(S.r, S.r.nome || '', null, quiz.r || {}), prod);
    }
    /* veio do app (aba Bia → "Chamar a Bia"): mostra a oferta de novo, sem a devolutiva */
    if (q.has('oferta') && !ck && A.acomp?.ativo && !jaTem('acomp') && !comprouQ) {   // !ck: voltou do checkout = "Não", não reabre a oferta
      track('anamnese_oferta_do_app', {});
      S.produto = 'acomp'; salvar();
      precoAberto = 'do_app';   // ela tocou no preço no app: a oferta abre com o preço visível (o vídeo continua ali)
      return oferecer('acomp', 'oferta');
    }
    /* link da mensagem de 90 min (régua downsell_ficha, 005): /anamnese/?e=…&etapa=downsell → direto no downsell (R$ 47) */
    if (q.get('etapa') === 'downsell' && !ck && A.acomp?.ativo && !jaTem('acomp') && !comprouQ) {
      track('anamnese_downsell_da_regua', {});
      S.produto = 'acomp'; salvar();
      return oferecer('acomp', 'downsell');
    }
    if (prod && (etapa === 'oferta' || etapa === 'downsell')) {
      track('anamnese_retomou_oferta', { etapa, product: prod, pix: !!pixVivo(prod, etapa) });
      return oferecer(prod, etapa);
    }
    bar.parentElement.classList.add('hidden');
    if (jaTem('acomp') && S.etapa !== 'final') { S.etapa = 'final'; S.pix = null; salvar(); }
    return mostrarFinal(devolutiva(S.r, S.r.nome || '', null, quiz.r || {}), comprouQ);
  }

  if (DEMO && alvo && /^\d+$/.test(alvo)) { return tela(+alvo); }
  if (!(DEMO && alvo)) for (let i = S.i || 0; i < TELAS.length; i++) await tela(i);
  if (!alvo || alvo === 'analise') await analise();
  if (alvo === 'analise') return;
  /* 22/12: todo mundo vê o Acelerador Bumbum Cheio (menos quem já tem o acompanhamento). A.acomp.ativo = false volta para o complemento único. */
  const produto = A.acomp?.ativo ? (jaTem('acomp') ? null : 'acomp') : complementoDe(S.r, { tem });
  enviar(produto);
  S.produto = produto || ''; S.etapa = produto ? 'oferta' : 'final'; salvar();
  return oferecer(produto, produto === 'acomp' ? 'inicio' : 'oferta');

  async function oferecer(produto, desde) {
    window.scrollTo(0, 0);
    if (produto === 'acomp') return oferecerAcomp(desde);
    const d = mostrarDevolutiva(produto);
    if (alvo === 'devolutiva') return;
    let comprou = '';
    if (produto) {
      const pixO = desde === 'oferta' && !alvo ? pixVivo(produto, 'oferta') : null;
      if (pixO) soRolar();
      let r = desde === 'downsell' || alvo === 'downsell' || alvo === 'final' ? 'nao' : pixO ? 'sim' : await clique();
      if (r === 'sim' && await comprar(produto, 'oferta', 'Não, quero só o Efeito Biquíni', pixO) === true) comprou = produto;
      if (!comprou) {
        if (desde !== 'downsell') track('upsell_decline', { product: produto, page: 'anamnese' });
        S.etapa = 'downsell'; salvar();
        window.scrollTo(0, 0); mostrarDownsell(produto, d);
        if (alvo === 'downsell') return;
        const pixD = !alvo ? pixVivo(produto, 'downsell') : null;
        r = alvo === 'final' ? 'nao' : pixD ? 'sim' : await clique();
        if (r === 'sim' && await comprar(produto, 'downsell', isenta ? 'Não, voltar pro meu app' : 'Não, liberar meu acesso', pixD) === true) comprou = produto;
      }
    } else if (alvo !== 'final') await clique();
    S.etapa = 'final'; salvar();
    window.scrollTo(0, 0);
    mostrarFinal(d, comprou);
  }

  /* ---------- oferta nova (22/12): devolutiva curta → oferta com vídeo → downsell só a Bia ---------- */
  async function oferecerAcomp(desde) {
    bar.parentElement.classList.add('hidden');
    const longa = devolutiva(S.r, S.r.nome || '', null, quiz.r || {});   // a carta completa vira o "plano" da tela final
    const recusa = 'Não, prefiro tentar sozinha de novo';
    let comprou = '';
    const parar = [];
    const fim = () => { parar.forEach(f => f()); S.etapa = 'final'; S.checkout = null; salvar(); window.scrollTo(0, 0); mostrarFinal(longa, comprou); };
    if (alvo === 'final') { comprou = q.get('comprou') === 'acomp' ? 'acomp' : ''; return fim(); }

    /* 1 · devolutiva curta + presente (quem recarregou a página na oferta ou no downsell volta direto pra lá) */
    if (desde === 'inicio' && alvo !== 'oferta' && alvo !== 'downsell') {
      root.className = 'screen an-devolutiva up';
      root.innerHTML = htmlDevolutiva(S.r, S.r.nome || '', quiz.r || {});
      track('devolutiva_view', { product: 'acomp', curta: true });
      /* 25/12 (dono): o botão fica no fim da carta, fora da 1ª tela → botão fixo no rodapé até o botão de verdade aparecer */
      let botao = 'carta';
      const fx = ligarFixo(root, { id: 'verf', texto: '<span>COMO NÃO PARAR NO DIA 4 <span class="nw">DESSA VEZ ▶</span></span><small>seu acesso já está garantido</small>', terra: true, alvos: '#ver', atraso: 1200,
        aoTocar: () => { botao = 'fixo'; root.querySelector('#ver').click(); } });
      parar.push(fx.desligar);
      if (alvo === 'devolutiva') return;
      metodoDe('acomp').catch(() => {});   // já busca como ela pagou o front, pra oferta abrir sem espera
      aquecerVideo();                        // e já começa a baixar o vídeo da oferta (abre sem a espera de ~1 s)
      await new Promise(res => root.querySelector('#ver').addEventListener('click', res, { once: true }));
      fx.desligar();
      track('devolutiva_ver_oferta', { botao });
    }
    const { metodo } = await metodoDe('acomp');

    /* 2/3 · oferta */
    if (desde !== 'downsell' && alvo !== 'downsell') {
      S.etapa = 'oferta'; salvar();
      root.className = 'screen an-oferta-acomp up';
      root.innerHTML = htmlOferta(S.r, S.r.nome || '', { metodo, isenta });
      window.scrollTo(0, 0);
      /* preço aberto de cara (o vídeo continua ali): Pix desta oferta ainda vale (recarregou: voltou do app do banco), veio do app
         ("Chamar a Bia") ou ela já viu o preço neste aparelho (não esconde de novo a cada recarregar) */
      const pixO = alvo ? null : pixVivo('acomp', 'oferta');
      const quem = email || '1';
      const abrir = pixO ? 'retomou_pix' : precoAberto || (!DEMO && store.get('eb_acomp_revelado') === quem ? 'ja_viu' : '');
      /* botão fixo do rodapé: só depois que o preço aparece (antes disso furaria o vídeo); some perto dos outros botões e da caixa de pagamento */
      const fx = ligarFixo(root, { id: 'simf', texto: `<span>QUERO A BIA COMIGO POR <span class="nw">${brl(A.ofertas.acomp.oferta.price)}</span></span><small class="fixo-timer" hidden></small>`,
        alvos: '#sim3, #preco .an-acoes, #sim2', pronto: () => !root.querySelector('#resto')?.hidden, aoTocar: rolarAtePreco });
      parar.push(fx.desligar);
      /* 2ª linha: "⏳ esta condição some em mm:ss", o mesmo relógio de 15 min do bloco de preço (eb_acomp_timer, ligarTimer).
         Só mostra o tempo: ao zerar, a linha some e a oferta continua valendo (dono, 25/12: a contagem não fecha a oferta). */
      const relogio = setInterval(() => {
        const el = document.querySelector('.an-fixo .fixo-timer'); if (!el) return;
        const ini = +store.get('eb_acomp_timer') || 0;
        const seg = ini ? Math.round((ini + (A.acomp?.timerMin || 15) * 60000 - Date.now()) / 1000) : 0;
        el.hidden = seg <= 0;
        if (seg > 0) el.textContent = `⏳ esta condição some em ${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(seg % 60).padStart(2, '0')}`;
      }, 1000);
      parar.push(() => clearInterval(relogio));
      const lig = ligarOferta(root, { aberto: !!abrir, motivo: abrir, aoRevelar: () => { if (!DEMO) store.set('eb_acomp_revelado', quem); setTimeout(fx.atualizar, 50); } });
      parar.push(lig);
      segurarVideo = () => lig.segurar();
      if (!DEMO && !store.get('eb_acomp_viu')) store.set('eb_acomp_viu', Date.now());   // app: card da Bia na Home no lugar do Kit
      track('upsell_offer_view', { product: 'acomp', value: A.ofertas.acomp.oferta.price, page: 'anamnese', metodo_front: metodo || 'desconhecido', video: !!CONFIG.videos.acomp?.src, ...(abrir ? { preco_aberto: abrir } : {}) });
      if (alvo === 'oferta') return;
      if (pixO) soRolar();
      const r = pixO ? 'sim' : await clique();
      if (r === 'sim' && await comprar('acomp', 'oferta', recusa, pixO) === true) { comprou = 'acomp'; return fim(); }
      track('upsell_decline', { product: 'acomp', page: 'anamnese', seg_na_tela: Math.round((Date.now() - (S.telaEm || Date.now())) / 1000) });
    }

    /* 5 · downsell: só a Bia. Voltou do checkout do downsell sem pagar → mostra o downsell de novo (comprar devolve 'de_novo') */
    parar.splice(0).forEach(f => f());
    segurarVideo = () => {};
    let deNovo = false;
    for (;;) {
      S.etapa = 'downsell'; salvar();
      if (!DEMO && !store.get('eb_acomp_viu')) store.set('eb_acomp_viu', Date.now());
      root.className = 'screen an-downsell up';
      root.innerHTML = htmlDownsell(S.r, S.r.nome || '', MOTIVO[S.r.motivo]?.m || '', { metodo });
      window.scrollTo(0, 0);
      track('downsell_offer_view', { product: 'acomp', value: A.ofertas.acomp.downsell.price, page: 'anamnese', ...(deNovo ? { de_novo: true } : {}) });
      const fxD = ligarFixo(root, { id: 'simf', texto: `<span>QUERO A BIA POR <span class="nw">${brl(A.ofertas.acomp.downsell.price)}</span></span><small>⚠️ se você fechar, esse preço não volta</small>`, alvos: '#preco .an-acoes', atraso: 800, aoTocar: rolarAtePreco });
      parar.push(fxD.desligar);
      if (alvo === 'downsell') return;
      const pixD = deNovo ? null : pixVivo('acomp', 'downsell');
      const r2 = pixD ? 'sim' : await clique();
      const v = r2 === 'sim' ? await comprar('acomp', 'downsell', 'Não, vou tentar sozinha de novo', pixD) : false;
      if (v === true) { comprou = 'acomp'; break; }
      if (v === 'de_novo') { fxD.desligar(); deNovo = true; continue; }
      track('downsell_decline', { product: 'acomp', page: 'anamnese', seg_na_tela: Math.round((Date.now() - (S.telaEm || Date.now())) / 1000) });
      break;
    }
    fim();
  }
}

function mostrarApp(root, modo, nome) {
  document.querySelector('.qhead')?.classList.add('hidden');
  document.querySelector('.an-ajuda')?.classList.add('hidden');
  root.className = 'screen';
  root.innerHTML = modo === 'gate'
    ? gateHtml(nome, '/anamnese/', CONFIG.anamnese.ajuda)
    : `<div class="an-app-demo"><p class="eyebrow">Início</p><h2>Bom dia, ${esc(nome)} ☀️</h2>${cardHtml('/anamnese/')}<div class="an-app-fake">Dia 3 de 21 · ritual de hoje</div></div>`;
}
