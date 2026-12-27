/* Upsell "só vídeo" (27/12): comprou o front → cai direto na VSL. Sem ficha, sem devolutiva.
   Telas: 1 vídeo → 3 oferta no mesmo vídeo (abre no segundo do preço) → 5 downsell (só a Bia) → 6 comprou / 7 acesso liberado.
   Toda saída passa pelo downsell: "voltar" antes do preço → 2 ("vai desistir?", 1x) → 5A; "Não" ou "voltar" depois do preço, voltar com o
   Pix aberto e voltar do checkout → 5; pular o vídeo no app (?pular=1) → 5A.
   O acesso ao app sai por e-mail 15 min depois da compra (banco); quem termina aqui (comprou ou recusou tudo) abre o app na hora.
   Entradas: Cakto (?email=…) · mensagem (?e=…) · E1/E2 (?e=…&etapa=downsell) · app (?oferta=1, ?pular=1) · volta do 1 clique (?comprou=acomp&o=…).
   Estado: localStorage `eb_upsell` { email, etapa, variante, pix, checkout, fim, comprou, horario }. ?refazer=1 zera (teste). */
import { CONFIG } from './config.js';
import { store, visitorId, decorate } from './attribution.js';
import { goCheckout, platform } from './checkout.js';
import { metodoDoFront, pixCriar, pixPago, qrSvg, copiar } from './pix-chat.js';
import { answers } from './ui.js';
import { mountPlayer } from './player.js';
import { ev, tela, telaAtual } from './upsell-rastreio.js';
import { comContexto, emailConhecido } from './track.js';
import { daUrl } from './privado.js';
import { esc, seloCompra, htmlVideo, andarAcesso, htmlModal, ALERTA_OFERTA, htmlOferta, htmlQuiz, ligarOferta, htmlDownsell, htmlComprou, htmlLiberado, ligarFixo } from './upsell-telas.js';

const U = CONFIG.upsell;
const P = 'acomp';
const RECUSA = { oferta: 'Não, prefiro tentar sozinha de novo', downsell: 'Não, vou tentar sozinha de novo' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const brl = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(',00', '');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const q = new URLSearchParams(location.search);
/* e-mail na URL (?email= da Cakto, ?e= da régua): o privado.js já tirou da barra de endereço, antes de qualquer rastreamento. Fica no
   sessionStorage desta aba: recarregar (voltou do app do banco) e vir do app ou do 1 clique continuam tratando o e-mail como confiável. */
const guarda = { ler: k => { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } }, por: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* ok */ } } };
const EMAIL_URL = (() => {
  const v = EMAIL_RE.test(daUrl.mail) ? daUrl.mail : '';
  if (v) guarda.por('eb_up_email', v);
  return v || guarda.ler('eb_up_email');
})();
/* de onde ela veio; guardada na aba, porque a URL perde os parâmetros e recarregar não pode virar 'compra' */
const ORIGEM = (() => {
  const o = q.has('comprou') ? 'volta_1clique' : q.has('oferta') ? 'app_oferta' : q.has('pular') ? 'app_pulou' : q.has('app') ? 'app_video'
    : q.get('etapa') === 'downsell' ? 'mensagem_downsell' : 'e' in daUrl ? 'mensagem' : 'email' in daUrl ? 'compra' : guarda.ler('eb_up_origem') || 'compra';
  guarda.por('eb_up_origem', o);
  return o;
})();
/* a volta do 1 clique vale uma vez: recarregar não conta outra compra */
const COMPROU = q.get('comprou'), COMPROU_O = q.get('o');
if (COMPROU) { try { const u = new URL(location.href); u.searchParams.delete('comprou'); u.searchParams.delete('o'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) { /* ok */ } }

async function getJSON(url, ms = 3500) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { cache: 'no-store', signal: ctl.signal }); return r.ok ? await r.json() : null; }
  catch (e) { return null; } finally { clearTimeout(t); }
}
/* e-mail da URL é confiável; o guardado no aparelho pode ser de outra compra/pessoa: o n8n acha o front mais recente pelo
   e-mail OU pelo visitor_id e devolve o e-mail dessa compra (mesma correção do chat em 15/12) */
async function doServidor(email, confiavel) {
  if (!confiavel && CONFIG.n8n.pixInfo) {
    const j = await getJSON(`${CONFIG.n8n.pixInfo}?${new URLSearchParams(email ? { e: email, v: visitorId() } : { v: visitorId() })}`);
    if (j?.ok && EMAIL_RE.test(String(j.email || ''))) {
      const novo = String(j.email).toLowerCase();
      if (novo !== email) ev('upsell_email_resolvido', { trocou: !!email });
      email = novo;
    }
  }
  if (!email || !CONFIG.n8n.acesso) return email ? { email } : null;
  const j = await getJSON(`${CONFIG.n8n.acesso}?e=${encodeURIComponent(email)}`);
  if (!j) return { email };                                  // servidor fora: segue com o que o aparelho sabe
  if (!j.ok) return { email, products: [] };                 // "sem compra com este e-mail": os produtos guardados no aparelho são de outra conta
  return { email, products: j.products || [], nome: j.nome || '', quiz: j.anamnese?.quiz || null };
}

/* a hora escolhida na tela 6 vai pro banco (eb.forms, tipo 'bia_horario') antes de ela chamar a Bia */
async function mandarHorario(horario, email) {
  if (!CONFIG.n8n.ficha) return;
  const body = JSON.stringify({ tipo: 'bia_horario', horario, email, visitor_id: visitorId(), at: new Date().toISOString() });
  for (let k = 0; k < 3; k++) {
    try { await fetch(CONFIG.n8n.ficha, { method: 'POST', body, keepalive: true, mode: 'no-cors', headers: { 'Content-Type': 'text/plain' } }); return; }
    catch (e) { await sleep(1500 * (k + 1)); }
  }
  ev('upsell_horario_falhou', {});
}

export function run(root, { ajuda }) {
  comContexto({ fluxo: 'vsl', origem: ORIGEM });
  if (q.has('refazer')) ['eb_upsell', 'eb_upsell_ok', 'eb_acomp_viu', 'eb_acomp_revelado', 'eb_acomp_timer', 'eb_acomp_timer_fim'].forEach(k => store.set(k, null));   // teste: começar do zero
  let email = EMAIL_URL || String(store.get('eb_email') || '').toLowerCase();
  if (email) { store.set('eb_email', email); emailConhecido(); }
  let S = store.get('eb_upsell') || {};
  let quiz = answers();                                        // nome e respostas do quiz deste aparelho
  const outraPessoa = () => { S = { email }; quiz = { r: {} }; };   // celular dividido / compra de outra pessoa
  if (S.email && email && S.email !== email) outraPessoa();
  if (email) S.email = email;
  const salvar = () => store.set('eb_upsell', S);
  const primeiro = s => String(s || '').trim().split(' ')[0];
  let nome = primeiro(quiz.nome);
  const logada = String((store.get('eb_session') || {}).email || '').toLowerCase();
  let produtos = !logada || !email || logada === email ? Object.keys((store.get('eb_ent') || {}).products || {}) : [];
  /* o acompanhamento vem do servidor como 'acompanhamento' (ofertas qtkoksn/tfjsxbn), não pelo produto da Cakto */
  const jaTem = () => produtos.includes('acompanhamento') || produtos.includes(P);
  ajuda.href = U.ajuda;

  /* ---------- servidor em paralelo: o vídeo nunca espera ---------- */
  const servidor = doServidor(email, !!EMAIL_URL).then(srv => {
    if (!srv) return;
    if (srv.email && srv.email !== email) { const antes = email; email = srv.email; store.set('eb_email', email); guarda.por('eb_up_email', email); emailConhecido(); if (antes && S.email && S.email !== email) outraPessoa(); S.email = email; }
    if (srv.products) produtos = srv.products;
    if (srv.quiz?.r && !Object.keys(quiz.r || {}).length) quiz = { nome: srv.quiz.nome || '', r: srv.quiz.r };
    if (!nome) nome = primeiro(quiz.nome || srv.nome);
    salvar();
    const selo = root.querySelector('#selo'), teste = root.querySelector('#teste');
    if (selo) selo.innerHTML = seloCompra(nome);
    if (teste) teste.innerHTML = htmlQuiz(quiz.r, nome);
  });
  let metodoP = null;
  const metodoDe = () => (metodoP = metodoP || servidor.then(() => metodoDoFront({ email, vid: visitorId(), p: P })).catch(() => ({ metodo: '' })));
  let metodo = '';
  const metodoLogo = async () => { metodo = (await Promise.race([metodoDe(), sleep(2500).then(() => null)]))?.metodo || metodo; return metodo; };
  metodoDe().then(m => {
    metodo = m.metodo || '';
    comContexto({ metodo_front: metodo || 'desconhecido' });                 // a partir daqui, em todo evento (inclusive os do vídeo)
    ev('upsell_metodo', { metodo_front: metodo || 'desconhecido' });           // 1x por carregamento: liga o método a quem saiu antes do preço
  });

  /* ---------- "voltar" do celular: um só lugar ----------
     Uma entrada extra no histórico por vez; cada tela diz o que o "voltar" faz nela. */
  let armado = false, aoVoltar = null;
  const armar = f => { aoVoltar = f; if (armado) return; try { history.pushState({ eb: 'upsell' }, ''); armado = true; } catch (e) { /* sem histórico: só os botões */ } };
  addEventListener('popstate', () => { armado = false; const f = aoVoltar; aoVoltar = null; if (f) f(); });

  /* ---------- pagamento ----------
     Pix na tela é o padrão. Front pago no cartão há pouco → 1 clique da Cakto (volta em /upsell/?comprou=). Sem e-mail → checkout.
     Devolve true (pagou aqui), false (recusou / voltou do checkout) ou, no downsell, 'de_novo' (voltou do checkout do downsell). */
  let segurarVideo = () => {};
  const pixVivo = kind => (S.pix && S.pix.qr && S.pix.kind === kind && Date.parse(S.pix.expira || '') > Date.now() ? S.pix : null);
  let aoVoltarCheckout = null;
  /* foi pro checkout e voltou sem comprar: vale como "Não". Pelo cache do navegador (iPhone) = pageshow; recarregando = na retomada */
  const voltaCheckout = (c, via) => ev('upsell_volta_checkout', { kind: c.kind, product: P, source: c.source, via, seg_fora: Math.round((Date.now() - c.at) / 1000) });
  addEventListener('pageshow', e => {
    if (!e.persisted || !S.checkout) return;
    const c = S.checkout; S.checkout = null; salvar();
    voltaCheckout(c, 'cache');
    const f = aoVoltarCheckout; aoVoltarCheckout = null;
    if (f) f();
  });
  function comprar(kind, retomar = null) {
    const of = U.ofertas[P][kind], value = of.price, evt = kind === 'downsell' ? 'downsell' : 'upsell';
    const nomeP = kind === 'downsell' ? 'Acompanhamento com a Bia' : CONFIG.products[P].name;
    const irCheckout = source => {   // o evento <evt>_checkout é registrado pelo goCheckout (eventName)
      S.checkout = { kind, source, at: Date.now() }; salvar();
      goCheckout(P, { source: 'upsell_' + kind + '_' + source, eventName: evt + '_checkout', offer: of.offerId, email, value });
    };
    if (!retomar) ev(evt + '_accept', { product: P, value });
    return new Promise(async res0 => {
      let parar = () => {}, vivo = true;
      const res = v => { if (!vivo) return; vivo = false; parar(); aoVoltar = null; aoVoltarCheckout = null; res0(v); };
      const recusar = posicao => { S.pix = null; salvar(); ev(evt + '_nao_click', { posicao }); res(false); };
      if (platform() !== 'cakto') return res(false);
      armar(() => recusar('voltar_pagamento'));                                    // voltar com o Pix ou o 1 clique aberto = "Não"
      aoVoltarCheckout = () => res(kind === 'downsell' ? 'de_novo' : false);
      const ac = root.querySelector('#preco .an-acoes');
      /* as recusas de fora da caixa de pagamento ficariam mortas: a recusa agora fica dentro da caixa */
      root.querySelectorAll('#nao, #nao2').forEach(b => { b.hidden = true; });
      segurarVideo('pagamento');
      const botao = (texto, toque, f, ghost = true) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (ghost ? ' ghost' : ''); b.dataset.toque = toque; b.textContent = texto; b.onclick = f; return b; };
      const nao = () => botao(RECUSA[kind], 'nao_no_pagamento', () => recusar('pagamento'));
      const cartao = () => botao('Prefiro pagar no cartão', 'prefere_cartao', () => { parar(); irCheckout('prefere_cartao'); });

      const mostrarPix = j => {
        tela(kind === 'downsell' ? 'pix_downsell' : 'pix_oferta');
        const geradoEm = j.em || Date.now();
        ac.innerHTML = `<div class="an-pix"><small>PIX · ${esc(nomeP)} · ${brl(j.valor || value).replace(' ', '\u00a0')}</small><div class="an-qr">${qrSvg(j.qr)}</div>
          <p>Abra o app do seu banco, escolha <b>Pix → Copia e Cola</b> e cole o código.</p><p class="an-pix-st" aria-live="polite">⏳ Aguardando o pagamento…</p></div>`;
        const copia = botao('📋 Copiar código Pix', 'copiar_pix', async () => { const ok = await copiar(j.qr); ev('pix_chat_copiar', { kind, ok }); copia.textContent = ok ? '✅ Copiado! Cole no app do banco' : 'Segure no código e copie'; }, false);
        ac.append(copia, cartao(), nao());
        let rodando = true, busy = false;
        const expira = Date.parse(j.expira || '') || Date.now() + 30 * 60 * 1000;
        const confere = async () => {
          if (!rodando || busy) return; busy = true;
          const pago = await pixPago(email, kind, j.desde, P); busy = false;
          if (!rodando) return;
          if (pago) { S.pix = null; salvar(); ev(evt + '_pix_pago', { product: P, value, seg_ate_pagar: Math.round((Date.now() - geradoEm) / 1000), ...(retomar ? { retomou: true } : {}) }); res(true); }
          else if (Date.now() > expira) { parar(); ev('pix_chat_expirou', { kind });
            ac.innerHTML = '<p class="an-pix-st">⌛ Esse Pix expirou.</p>'; ac.append(botao('Gerar um novo Pix', 'novo_pix', () => pix(), false), cartao(), nao()); }
        };
        const volta = () => { if (document.visibilityState === 'visible') confere(); };
        const timer = setInterval(confere, 4000);
        document.addEventListener('visibilitychange', volta);
        parar = () => { rodando = false; clearInterval(timer); document.removeEventListener('visibilitychange', volta); };
        if (retomar) confere();   // voltou do banco: confere já, sem esperar os 4 s
      };
      const pix = async () => {
        ac.innerHTML = '<button class="btn" disabled>Gerando o seu Pix…</button>';
        const j = await pixCriar(email, kind, P);
        if (!vivo) return;
        if (!j.ok) { ev('pix_chat_falha', { kind }); irCheckout('pix_falhou'); return; }
        ev('pix_chat_gerado', { kind, value });
        /* recarregou a página (voltou do app do banco)? reabre este mesmo Pix e confere o pagamento */
        S.pix = { kind, desde: j.desde, qr: j.qr, valor: j.valor || value, expira: j.expira || new Date(Date.now() + 30 * 60 * 1000).toISOString(), em: Date.now() };
        salvar(); retomar = null;
        mostrarPix(S.pix);
      };

      if (retomar) { ev('pix_chat_retomado', { kind, product: P }); return mostrarPix(retomar); }
      ac.innerHTML = '<button class="btn" disabled>Preparando o pagamento…</button>';
      const m = (await metodoDe()).metodo;
      if (!vivo) return;
      if (!email) { irCheckout('sem_email'); return; }
      if (m === 'cartao') {                                         // 1 clique da Cakto (só funciona logo depois do checkout)
        ev(evt + '_botao', { rota: 'cakto_1clique', metodo_front: m });
        tela(kind === 'downsell' ? 'cartao_downsell' : 'cartao_oferta');
        const volta = `${location.origin}/upsell/?comprou=${P}&o=${kind}`;   // sem o e-mail: fica na aba (eb_up_email) e no aparelho
        guarda.por('eb_up_email', email);
        ac.innerHTML = `<cakto-upsell-buttons><cakto-upsell-accept data-toque="confirmar_1clique" bg-color="#1f8a4c" text-color="#ffffff" upsell-accept-url="${esc(volta)}" offer-id="${esc(of.offerId)}" app-base-url="https://app.cakto.com.br" offer-type="${kind === 'downsell' ? 'downsell' : 'upsell'}">Confirmar ${esc(nomeP)} por ${brl(value)}</cakto-upsell-accept></cakto-upsell-buttons>`;
        let noCartao = true;
        ac.querySelector('cakto-upsell-accept').addEventListener('click', () => {
          S.checkout = { kind, source: '1clique', at: Date.now() }; salvar();   // o 1 clique abre a Cakto: voltar sem pagar = "Não"
          ev(evt + '_1clique_confirmar', { product: P, value });
        });
        ac.append(botao('Prefiro pagar no Pix', 'prefere_pix', () => { noCartao = false; S.checkout = null; salvar(); ev(evt + '_prefere_pix', { value }); pix(); }), nao());
        if (!document.getElementById('cakto-upsell-js')) { const sc = document.createElement('script'); sc.id = 'cakto-upsell-js'; sc.src = 'https://caktoscripts.nyc3.cdn.digitaloceanspaces.com/upsell.js'; document.body.appendChild(sc); }
        setTimeout(() => { if (noCartao && vivo && !customElements.get('cakto-upsell-accept')) { ev('cakto_upsell_fallback', { kind }); irCheckout('fallback_1clique'); } }, 5000);
        return;
      }
      ev(evt + '_botao', { rota: 'pix_na_tela', metodo_front: m || 'desconhecido' });
      pix();
    });
  }

  /* qual botão ela tocou: sim3 = logo depois do vídeo, sim = no bloco de preço, sim2 = no fim da página, simf = fixo do rodapé.
     Só a 1ª resposta conta. O "voltar" vale como "Não". */
  const POS = { sim3: 'topo', sim: 'preco', sim2: 'final', simf: 'fixo', nao: 'preco', nao2: 'final', voltar: 'voltar' };
  const rolarAtePreco = () => root.querySelector('#preco .an-acoes')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const resposta = evt => new Promise(res => {
    const em = Date.now(); let respondeu = false;
    const responder = (id, r) => {
      if (respondeu) return; respondeu = true; aoVoltar = null;
      ev(evt + (r === 'sim' ? '_cta_click' : '_nao_click'), { posicao: POS[id] || id, seg_na_tela: Math.round((Date.now() - em) / 1000), metodo_front: metodo || 'desconhecido' });
      res(r);
    };
    armar(() => responder('voltar', 'nao'));
    [['sim', 'sim'], ['sim2', 'sim'], ['sim3', 'sim'], ['simf', 'sim'], ['nao', 'nao'], ['nao2', 'nao']].forEach(([id, r]) =>
      document.getElementById(id)?.addEventListener('click', () => { if (id === 'sim2' || id === 'sim3') rolarAtePreco(); responder(id, r); }));
  });

  /* ---------- 1, 2 e 3 · vídeo e oferta na mesma tela ----------
     aberto = motivo para abrir já com o preço ('app' | 'retomou_pix' | 'ja_viu'). Devolve 'comprou' ou a variante do downsell. */
  function telaVideo(aberto) {
    return new Promise(async resolve => {
      S.etapa = 'video'; salvar();
      root.className = 'screen up an-oferta-acomp';
      root.innerHTML = htmlVideo(nome);
      if (aberto) { root.querySelector('#antes').hidden = root.querySelector('#acesso').hidden = true; root.querySelector('#alerta').innerHTML = ALERTA_OFERTA; }
      scrollTo(0, 0);
      const t0 = Date.now();
      const v = CONFIG.videos.acomp;
      let revelado = false, fim = false, fx = null, relogio = 0, seguro = 0, vistoS = 0, pl = null, modal = null;
      const sair = (r, motivo) => {
        if (fim) return; fim = true;
        clearInterval(seguro); clearInterval(relogio); fx?.desligar(); modal?.remove(); segurarVideo = () => {};
        try { pl.destroy(motivo); } catch (e) { /* ok */ }
        resolve(r);
      };
      segurarVideo = motivo => { try { pl.saida(motivo); pl.hold(true); } catch (e) { /* ok */ } };

      const revelar = async motivo => {
        if (revelado || fim) return; revelado = true;
        clearInterval(seguro);
        /* com a aba escondida ninguém viu o preço: espera ela voltar (nem conta como oferta vista, nem começa a contagem, nem gera mensagem) */
        if (document.visibilityState === 'hidden') await new Promise(ok => { const f = () => { if (document.visibilityState !== 'hidden') { document.removeEventListener('visibilitychange', f); ok(); } }; document.addEventListener('visibilitychange', f); });
        await metodoLogo();
        if (fim) return;
        comContexto({ preco_aberto: true });
        modal?.remove(); modal = null;
        const video = root.querySelector('.up-player'), y0 = video.getBoundingClientRect().top;
        root.querySelector('#alerta').innerHTML = ALERTA_OFERTA;
        root.querySelector('#antes').remove(); root.querySelector('#acesso').remove();
        const resto = root.querySelector('#resto');
        resto.innerHTML = htmlOferta(quiz.r || {}, nome, { metodo });
        resto.hidden = false;
        if (scrollY > 0) scrollBy(0, video.getBoundingClientRect().top - y0);    // o vídeo não pula de lugar pra quem tinha rolado
        S.etapa = 'oferta'; salvar();
        tela('3_oferta', motivo);
        ev('upsell_pitch_reveal', { motivo });
        ev('upsell_offer_view', { product: P, value: U.ofertas[P].oferta.price, metodo_front: metodo || 'desconhecido', motivo, seg_ate_preco: Math.round((Date.now() - t0) / 1000) });
        if (email) store.set('eb_acomp_revelado', email);
        ligarOferta(root);
        fx = ligarFixo(root, { id: 'simf', texto: `<span>QUERO A BIA COMIGO POR <span class="nw">${brl(U.ofertas[P].oferta.price)}</span></span><small class="fixo-timer" hidden></small>`,
          alvos: '#sim3, #preco .an-acoes, #sim2', aoTocar: rolarAtePreco });
        /* mesma contagem de 15 min do bloco de preço. Só mostra o tempo: ao zerar, some, e a oferta continua valendo (dono, 25/12) */
        relogio = setInterval(() => {
          const el = document.querySelector('.an-fixo .fixo-timer'); if (!el) return;
          const seg = Math.round(((+store.get('eb_acomp_timer') || 0) + (U.acomp.timerMin || 15) * 60000 - Date.now()) / 1000);
          el.hidden = seg <= 0;
          if (seg > 0) el.textContent = `⏳ esta condição some em ${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(seg % 60).padStart(2, '0')}`;
        }, 1000);

        const pixO = motivo === 'retomou_pix' ? pixVivo('oferta') : null;
        if (pixO) root.querySelectorAll('#sim2, #sim3').forEach(b => b.addEventListener('click', rolarAtePreco));
        const r = pixO ? 'sim' : await resposta('upsell');
        if (r === 'sim' && await comprar('oferta', pixO) === true) return sair('comprou', 'comprou');
        ev('upsell_decline', { product: P, seg_total: Math.round((Date.now() - t0) / 1000) });
        sair('5', 'recusou_oferta');
      };

      /* voltar antes do preço: a 1ª vez pergunta (tela 2); na 2ª, ou em "Sair mesmo assim", vai pro downsell */
      let perguntou = false;
      const desistir = () => { modal?.remove(); modal = null; ev('upsell_saiu_antes_do_preco', { t_video: Math.round(pl?.state.t || 0) }); sair('5A', 'saiu_antes_do_preco'); };
      const voltar = () => {
        if (revelado || fim) return;
        if (perguntou) return desistir();
        perguntou = true;
        const tocando = pl?.state.playing;
        pl?.pause();
        document.body.insertAdjacentHTML('beforeend', htmlModal(nome));
        modal = document.body.lastElementChild;
        tela('2_vai_desistir', 'voltar');
        modal.querySelector('#ficar').onclick = () => { modal.remove(); modal = null; ev('upsell_ficou', { t_video: Math.round(pl?.state.t || 0) }); if (!revelado) tela('1_video', 'ficou'); if (tocando !== false || !pl.state.t) pl.play(); };
        modal.querySelector('#sair').onclick = desistir;
        armar(voltar);
      };

      tela(aberto ? '3_oferta' : '1_video', aberto || ORIGEM);
      pl = mountPlayer(root.querySelector('#pl-acomp'), P, {
        label: 'VSL do upsell',
        onTick: (t, dur) => andarAcesso(root, t, dur),
        onPitch: () => revelar('pitch'), onEnd: () => revelar('fim'), onError: () => revelar('video_fail'),
      });
      if (aberto) return revelar(aberto);
      armar(voltar);
      /* rede de segurança: vídeo travado ou pausado, a oferta abre 60 s depois do segundo do preço, contando só o tempo com a página na tela */
      seguro = setInterval(() => { if (document.visibilityState !== 'hidden' && ++vistoS >= v.pitchSeconds + 60) revelar('seguranca'); }, 1000);
      servidor.then(() => { if (!fim && !revelado && jaTem()) sair('ja_tem', 'ja_tem'); });
    });
  }

  /* ---------- 5A / 5 · downsell ---------- */
  async function telaDownsell(variante, motivo) {
    let deNovo = false;
    S.variante = variante;
    for (;;) {
      S.etapa = 'downsell'; salvar();
      if (!store.get('eb_acomp_viu')) store.set('eb_acomp_viu', Date.now());   // app: card da Bia na Home no lugar do Kit
      await metodoLogo();
      if (jaTem()) return 'ja_tem';                                              // comprou por outro caminho (link de mensagem antiga): não oferece de novo
      root.className = 'screen an-downsell up';
      root.innerHTML = htmlDownsell(nome, variante, { metodo });
      scrollTo(0, 0);
      tela(variante + '_downsell', motivo);
      const de = U.ofertas[P].downsell;
      ev('downsell_offer_view', { product: P, value: de.price, variante, motivo, ...(deNovo ? { de_novo: true } : {}) });
      const fx = ligarFixo(root, { id: 'simf', texto: `<span>QUERO A BIA POR <span class="nw">${brl(de.price)}</span></span><small>⚠️ se você fechar, esse preço não volta</small>`, alvos: '#preco .an-acoes', atraso: 800, aoTocar: rolarAtePreco });
      const pixD = deNovo ? null : pixVivo('downsell');
      const v = pixD || await resposta('downsell') === 'sim' ? await comprar('downsell', pixD) : false;
      fx.desligar();
      if (v === 'de_novo') { deNovo = true; motivo = 'voltou_checkout'; continue; }
      if (v !== true) ev('downsell_decline', { product: P, variante });
      return v === true;
    }
  }

  /* ---------- 6 / 7 · fim ---------- */
  function telaFinal(comprou, retomou) {
    S.etapa = 'final'; S.comprou = !!comprou; S.pix = null; S.checkout = null; salvar();
    aoVoltar = null;
    document.querySelectorAll('.an-fixo').forEach(e => e.remove()); document.body.classList.remove('tem-fixo');
    store.set('eb_upsell_ok', { at: new Date().toISOString(), email });          // app deste aparelho: abre na hora, mesmo antes dos 15 min
    /* 1x por pessoa neste aparelho. O banco usa pra abrir o app em qualquer aparelho (eb.anamnese_info). NÃO é a venda: venda = `purchase` do servidor */
    if (S.fim !== !!comprou) { S.fim = !!comprou; salvar(); ev('upsell_fim', { comprou: !!comprou, ...(retomou ? { retomou: true } : {}) }); }
    const link = decorate('/app/');                                               // o app entra com o e-mail do eb_upsell_ok (nunca no link)
    root.className = 'screen up up-fim';
    let horario = S.horario || 'acordar';
    root.innerHTML = comprou ? htmlComprou(nome, horario, link) : htmlLiberado(nome, link);
    scrollTo(0, 0);
    tela(comprou ? '6_comprou' : '7_liberado', retomou ? 'retomou' : '');
    root.querySelector('#app').addEventListener('click', () => ev('upsell_to_app', { comprou: !!comprou }));
    if (!comprou) return;
    let enviado = '';
    const mandar = () => { if (enviado === horario) return; enviado = horario; S.horario = horario; salvar(); mandarHorario(horario, email); };
    root.querySelectorAll('[data-h]').forEach(b => b.addEventListener('click', () => {
      horario = b.dataset.h;
      root.querySelectorAll('[data-h]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      ev('upsell_horario', { horario }); mandar();
    }));
    root.querySelector('#bia').addEventListener('click', () => { mandar(); ev('acomp_start_click', { horario }); });
  }

  /* ---------- roteiro ---------- */
  (async () => {
    /* onde ela parou neste aparelho */
    const ck = S.checkout && Date.now() - (S.checkout.at || 0) < 6 * 3600 * 1000 ? S.checkout : null;
    S.checkout = null; salvar();
    ev('upsell_view', { origem: ORIGEM, product: P, retomou: S.etapa || '', has_email: !!email });
    if (COMPROU === P) {
      const o = COMPROU_O;
      ev('upsell_volta_1clique', { product: P, oferta: ['oferta', 'downsell'].includes(o) ? o : 'desconhecida' });
      return telaFinal(true);
    }
    if (jaTem()) return telaFinal(true, true);
    if (S.pix) {   // Pix pago enquanto ela estava no app do banco
      const x = S.pix;
      await servidor;
      if (email && await pixPago(email, x.kind, x.desde, P)) { ev((x.kind === 'downsell' ? 'downsell' : 'upsell') + '_pix_pago', { product: P, value: U.ofertas[P][x.kind].price, retomou: true }); return telaFinal(true); }
    }
    let r = null, motivo = '';
    if (ck) {                                                                      // voltou do checkout recarregando = "Não" (oferta e downsell → downsell)
      voltaCheckout(ck, 'recarregou'); if (ck.kind !== 'downsell') ev('upsell_decline', { product: P, via: 'voltou_checkout' }); S.pix = null; motivo = 'voltou_checkout'; r = ck.kind === 'downsell' ? S.variante || '5' : '5';
    } else if (q.has('oferta')) r = null;
    else if (q.get('etapa') === 'downsell') { r = S.variante || '5'; motivo = 'mensagem'; }
    else if (q.has('pular')) { r = '5A'; motivo = 'pulou_no_app'; }
    else if (S.etapa === 'downsell') { r = S.variante || '5'; motivo = 'retomou'; }
    else if (S.etapa === 'final' && ORIGEM !== 'app_video') return telaFinal(S.comprou, true);

    if (!r) {
      const aberto = pixVivo('oferta') ? 'retomou_pix' : q.has('oferta') ? 'do_app' : S.etapa === 'oferta' || (email && store.get('eb_acomp_revelado') === email) ? 'ja_viu' : '';
      if (!store.get('eb_acomp_viu')) store.set('eb_acomp_viu', Date.now());
      r = await telaVideo(aberto);
      if (r === 'comprou') return telaFinal(true);
      if (r === 'ja_tem') return telaFinal(true, true);
      motivo = r === '5A' ? 'saiu_antes_do_preco' : 'recusou_oferta';
    }
    servidor.then(() => { if (jaTem() && /_downsell$/.test(telaAtual())) telaFinal(true, true); });
    const ok = await telaDownsell(r, motivo);
    if (S.etapa !== 'final') telaFinal(!!ok, ok === 'ja_tem');
  })();
}
