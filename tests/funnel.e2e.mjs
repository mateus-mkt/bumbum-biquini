/* E2E do funil da Escola (Playwright, viewport de celular).
   Uso:  BASE_URL=http://localhost:8765 node tests/funnel.e2e.mjs
         SHOTS=./shots  → salva screenshot de cada página
   Cenário 1 (checkout 'none'): quiz inteiro → oferta (autoplay, nada trava) → CTA só rastreia → back → popup 50% com vídeo → back → /saida.
   Cenário 2 (?ck=mock): oferta → checkout simulado → chat antigo de upsell em /upsell/chat/ (R$ 67, recusa) → downsell R$ 33,50 (aceita) → obrigado → app.
   Cenário 3: todo PENDENTE #n das páginas existe no PENDENCIAS.md.
   Cenário 5: app — login por e-mail, boas-vindas, 5 abas, catálogo/combo, ritual guiado (?speed), comemoração, produtos liberados.
   Cenário 13: captura (quiz × compra; no ar só 'quiz' desde 20/12) — validação básica, lead no n8n, Cakto pré-preenchida, ninguém preenche 2x.
   Cenário 14: upsell só VSL (vídeo → oferta → downsell → acesso, app e rastreamento).
   Também: copy de época por data (?hoje=) e fallback pra copy padrão; e quiz, 1ª dobra e popup cabem no celular sem rolar.
   Os outros cenários rodam no braço 'quiz' da captura (fixado no aparelho), salvo quando dizem outro. */
import { createRequire } from 'module';
import { readFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = (process.env.BASE_URL || 'http://localhost:8765').replace(/\/$/, '');
const SHOTS = process.env.SHOTS || '';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UTM = 'utm_source=facebook&utm_medium=paid&utm_campaign=testeA&utm_content=g2_praia_corpoA&fbclid=TESTFBCLID';

const imgsOk = (p, sel) => p.$$eval(sel, els => els.length > 0 && els.every(i => i.complete && i.naturalWidth > 0));
/* fotos de prova vistas: src → telas onde apareceu (cada foto deve aparecer em UMA tela só) */
const SEEN = new Map();
async function collectProofs(p, key) {
  const srcs = await p.$$eval('.provas img', els => els.map(i => i.getAttribute('src'))).catch(() => []);
  srcs.forEach(src => { if (!SEEN.has(src)) SEEN.set(src, new Set()); SEEN.get(src).add(key); });
  return srcs;
}
let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? '✅' : '❌'} ${msg}`); if (!cond) fails++; };
const events = p => p.evaluate(() => JSON.parse(localStorage.getItem('eb_events') || '[]'));
const outbox = p => p.evaluate(() => JSON.parse(localStorage.getItem('eb_outbox') || '[]'));
/* ?unlock= só existe em localhost; em produção (smoke) libera gravando o acesso como o app grava (eb_ent) */
const liberar = (p, produto) => p.evaluate(prod => {
  const e = JSON.parse(localStorage.getItem('eb_ent') || 'null') || { products: {}, startedAt: null };
  e.products[prod] = { at: new Date().toISOString(), method: 'test' };
  localStorage.setItem('eb_ent', JSON.stringify(e));
}, produto);
const shot = async (p, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); } };

const browser = await chromium.launch();
const ctxOpts = { ...devices['iPhone 13'], reducedMotion: 'reduce' };
delete ctxOpts.defaultBrowserType;

async function newPage(opts = ctxOpts, { captura = 'quiz', configReal = false, arm = '37' } = {}) {
  const ctx = await browser.newContext(opts);
  /* Produção usa só o braço 'quiz' da captura (20/12, compra = 0). O código dos 2 braços continua e o teste cobre os dois:
     aqui o peso do 'quiz' volta a valer, e cada cenário fixa o seu braço. configReal = config como está no ar. */
  if (!configReal) await ctx.route(/\/assets\/js\/config\.js(\?|$)/, async r => {
    const res = await r.fetch();
    const body = (await res.text()).replace(/arms: \{ quiz: 100, compra: 0 \}/, 'arms: { quiz: 50, compra: 50 }');
    return r.fulfill({ response: res, body });
  });
  // sendBeacon não passa pelo ctx.route: desliga p/ o postJSON cair no fetch (interceptado) e nada de teste vazar pro n8n real
  await ctx.addInitScript(() => { try { Object.defineProperty(navigator, 'sendBeacon', { value: () => false }); } catch (e) { /* ok */ } });
  if (captura) await ctx.addInitScript(c => { if (!localStorage.getItem('eb_cap')) localStorage.setItem('eb_cap', JSON.stringify(c)); }, captura);
  /* preço: no ar é sorteio 80/20 (37 × 47, 23/12). Cada cenário roda num braço fixo (padrão 37); o cenário 8 cobre o 47. arm: null = sorteio */
  if (arm) await ctx.addInitScript(a => { if (!localStorage.getItem('eb_arm')) localStorage.setItem('eb_arm', JSON.stringify(a)); }, arm);
  /* tracking 'live': nada de teste pode chegar no Pixel, no PostHog nem no n8n de produção (nem no smoke do CI) */
  await ctx.route(/connect\.facebook\.net|facebook\.com\/tr|posthog\.com|caktoscripts\.nyc3/, r => r.abort());
  await ctx.route(/pay\.cakto\.com\.br/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>checkout cakto (stub)</h1>' }));
  const ext = [];
  await ctx.route('https://n8n.automato.pro/webhook/**', async r => {
    const u = new URL(r.request().url());
    ext.push({ path: u.pathname, q: u.search, t: u.searchParams.get('t'), e: u.searchParams.get('e'), body: r.request().postData() || '' });
    const cors = { 'access-control-allow-origin': '*' };
    if (u.pathname.endsWith('/eb-acesso')) {
      const t = u.searchParams.get('t') || '';
      const em = (u.searchParams.get('e') || '').toLowerCase();
      let resp = { ok: false };
      if (em) {
        if (globalThis.__revogado) resp = { ok: false };
        else if (em === 'ok@teste.com') resp = { ok: true, products: ['front'], startedAt: '2026-11-15T12:00:00-03:00', nome: 'Bia' };   // comprou FORA de época: sem o bônus de época (Protocolo Véspera)
        else if (em === 'natal@teste.com') resp = { ok: true, products: ['front'], startedAt: '2026-12-10T12:00:00-03:00', nome: 'Bia' };   // comprou no Natal: ganha o Protocolo Véspera
        else if (em === 'tudo@teste.com') resp = { ok: true, products: ['front', 'acelerador', 'barriga', 'cha'], startedAt: new Date().toISOString(), nome: 'Bia' };
        // upsell só vídeo (27/12): menos de 15 min da compra / liberada sem ver o vídeo / quiz feito em outro aparelho / servidor antigo
        else if (em === 'vsl@teste.com' || em === 'cartao@teste.com') resp = { ok: true, products: ['front'], startedAt: new Date().toISOString(), nome: 'Ana', anamnese: { status: 'video', ate: new Date(Date.now() + 15 * 60000).toISOString(), viu: false, quiz: { nome: 'Ana', r: { formato: 'achatado', evita: ['praia'], ouviu: 'familia', tentou: ['academia', 'youtube'] } } } };
        else if (em === 'naoviu@teste.com') resp = { ok: true, products: ['front'], startedAt: new Date().toISOString(), nome: 'Paula', anamnese: { status: 'ok', viu: false } };
        else if (em === 'viu@teste.com') resp = { ok: true, products: ['front'], startedAt: new Date().toISOString(), nome: 'Paula', anamnese: { status: 'ok', viu: true } };
        else if (em === 'velha@teste.com') resp = { ok: true, products: ['front'], startedAt: '2026-12-15T12:00:00-03:00', nome: 'Vera', anamnese: { status: 'isenta' } };
        return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(resp) });
      }
      if (t === 'pedido-teste' && !globalThis.__revogado) resp = { ok: true, products: ['front'], startedAt: new Date().toISOString(), nome: 'Bia' };
      else {   // token do checkout simulado (base64 de {p,s,n}): o n8n real devolveria o que a venda guardou
        try { const j = JSON.parse(Buffer.from(t.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()); if (Array.isArray(j.p)) resp = { ok: true, products: j.p, startedAt: j.s, nome: j.n }; } catch (e) { /* inválido */ }
      }
      return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(resp) });
    }
    if (/\/eb-pix-(info|criar|status)$/.test(u.pathname)) {   // Pix na tela (mock do n8n): o e-mail do teste escolhe o cenário
      const em = (u.searchParams.get('e') || '').toLowerCase();
      const j = b => r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(b) });
      if (u.pathname.endsWith('/eb-pix-info')) {
        const porVid = { 'vid-pix-teste': 'pix@teste.com', 'vid-cartao-teste': 'cartao@teste.com' }[u.searchParams.get('v') || ''];   // sem e-mail na URL: acha pelo visitor_id
        const email = porVid || em || '';   // como o n8n real: o front mais recente do visitor_id vence um e-mail antigo guardado
        const metodo = { 'pix@teste.com': 'pix', 'pixfalha@teste.com': 'pix', 'outro@teste.com': 'picpay', 'cartao@teste.com': 'credit_card', 'vsl@teste.com': 'pix' }[email];
        return j(metodo ? { ok: true, metodo, ja_tem: false, recente: true, email } : { ok: false });
      }
      const oN8n = u.searchParams.get('o');
      if (!u.pathname.endsWith('/eb-pix-info') && !['oferta', 'downsell'].includes(oN8n)) return j({ ok: false, reason: 'oferta_invalida' });   // como o n8n real: só 'oferta' e 'downsell'
      if (u.pathname.endsWith('/eb-pix-criar')) return j(em === 'pixfalha@teste.com' ? { ok: false, reason: 'cakto' } : { ok: true, qr: '00020126580014BR.GOV.BCB.PIX0136aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee5204000053039865406' + (u.searchParams.get('o') === 'downsell' ? '33.50' : '67.00') + '5802BR5909EFEITOBIQ6009SAO PAULO62070503***6304ABCD', expira: new Date(Date.now() + 1800000).toISOString(), valor: u.searchParams.get('o') === 'downsell' ? 33.5 : 67, oferta: u.searchParams.get('o'), desde: new Date(Date.now() - 120000).toISOString() });
      if (globalThis.__soDownsellPaga && u.searchParams.get('o') !== 'downsell') return j({ ok: true, pago: false });
      if (globalThis.__pixNaoPaga) return j({ ok: true, pago: false });   // Pix aberto e ainda não pago (ex.: recarregar com o Pix na tela)
      globalThis.__pixPolls = (globalThis.__pixPolls || 0) + 1;
      return j({ ok: true, pago: globalThis.__pixPolls >= 2 });   // 1º conferência: ainda não; 2ª: pago
    }
    if (u.pathname.endsWith('/eb-recuperar')) return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"ok":true}' });
    return r.fulfill({ status: 204, headers: cors });
  });
  const p = await ctx.newPage();
  p.ext = ext;
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) p.errors.push(m.text()); });
  return p;
}

/* ---------------- Cenário 14: upsell só vídeo (27/12) ---------------- */
async function scenarioUpsellVsl() {
  console.log('\n— Cenário 14: compra → vídeo → oferta → downsell → acesso, com o rastreamento de cada tela e do ponto de saída do vídeo');
  const nomes = async (p, n) => (await events(p)).filter(e => e.name === n);
  const visivel = (p, s, ms = 12000) => p.waitForSelector(s, { state: 'visible', timeout: ms });
  /* a tela 1 já vem no HTML, antes do código: espera ele assumir (na rede de verdade demora) antes de voltar, tocar ou recarregar */
  const pronto = p => p.waitForSelector('#pl-acomp video:not([data-cedo]), #pl-acomp .mock-player', { timeout: 12000 });
  /* a) comprou no Pix, assiste até o preço, paga */
  let p = await newPage();
  await p.goto(`${BASE}/upsell/?email=vsl%40teste.com&fast=1`);
  await visivel(p, '#selo');
  await p.waitForFunction(() => document.querySelector('#selo')?.textContent.includes('Ana'));
  { const t = await p.textContent('#up');
    ok(t.includes('Compra confirmada, Ana!') && t.includes('Seu acesso chega logo depois deste vídeo.') && t.includes('e não contou pra ninguém?') && t.includes('Lanche da Cama de hoje à noite'),
      'tela 1: compra confirmada com o nome do servidor, aviso do acesso, título e presente'); }
  ok(!(await p.$('.an-regua, #go, textarea')) && !(await p.$('#nao')), 'sem ficha e sem botão "não" antes do preço');
  { const ev = await events(p); const sujos = ev.filter(e => /vsl(%40|@)teste/.test(e.url));
    ok(!/vsl(%40|@)teste/.test(p.url()) && ev.some(e => e.name === 'page_view' && e.url.includes('/upsell/')) && !sujos.length, 'e-mail tirado da URL antes do page_view ' + sujos.map(e => e.name).join(',')); }
  const pct0 = parseInt(await p.textContent('#ac-pct')); await p.waitForTimeout(1500);
  ok(parseInt(await p.textContent('#ac-pct')) > pct0, `barra do acesso anda com o vídeo (${pct0}% → ${await p.textContent('#ac-pct')})`);
  await shot(p, '14-tela1');
  /* tela 2: voltar antes do preço pergunta uma vez; ficar volta ao vídeo */
  await p.evaluate(() => history.back());
  await visivel(p, '.pc-modal');
  ok((await p.textContent('.pc-modal')).includes('Vai desistir de você de novo, Ana?'), 'voltar antes do preço → tela 2');
  await shot(p, '14-tela2');
  await p.click('#ficar');
  ok(!(await p.$('.pc-modal')) && (await nomes(p, 'upsell_ficou')).length === 1, 'VOU FICAR fecha a pergunta e o vídeo continua');
  await visivel(p, '#preco', 40000);   // 350 s de vídeo a 20x
  { const t = await p.textContent('#up');
    ok(t.includes('Seu acesso já está garantido.') && !(await p.$('#selo')) && !(await p.$('#acesso')), 'tela 3: preço aparece embaixo do mesmo vídeo, sem o título e sem a barra');
    ok(/JÁ SABE O QUE VOCÊ RESPONDEU NO TESTE, ANA/.test(t) && t.includes('Seu bumbum hoje: achatado') && t.includes('tirar a canga na praia') && t.includes('academia e treino de YouTube, e parou') && !/ficha/i.test(t),
      'bloco do teste usa as respostas do quiz (servidor) e não cita ficha'); }
  { const pts = (await nomes(p, 'vsl_ponto')).map(e => e.props);
    ok(pts.length >= 20 && pts.every((x, i) => x.seg === i * 15) && pts[0].trecho.startsWith('01') && pts.find(x => x.seg === 345).trecho.startsWith('11') && pts.every(x => typeof x.mudo === 'boolean'),
      `vsl_ponto a cada 15 s, com o nome do trecho (${pts.length} pontos)`); }
  await shot(p, '14-tela3');
  globalThis.__pixNaoPaga = true;
  await p.click('#preco #sim', { force: true });
  await visivel(p, '.an-pix svg');
  ok(p.ext.some(x => x.path.endsWith('/eb-pix-criar') && x.q.includes('p=acomp') && x.q.includes('o=oferta')), 'pagou o front no Pix → Pix na tela (p=acomp)');
  { const s = (await nomes(p, 'vsl_saida')).pop();
    ok(s && s.props.motivo === 'pagamento' && s.props.seg >= 350 && /^1[1-6]/.test(s.props.trecho) && s.props.assistido_s > 300, 'vsl_saida ao ir pagar, com segundo e trecho ' + JSON.stringify(s?.props)); }
  const naos = () => p.$$eval('#up button', bs => bs.filter(b => /^Não/.test(b.textContent.trim()) && b.getClientRects().length > 0).length);
  ok(await naos() === 1, 'Pix aberto: só um "Não…" visível');
  await p.click('#sim3', { force: true }); await p.click('#sim2', { force: true });
  ok((await nomes(p, 'upsell_cta_click')).length === 1, 'outros botões com o Pix aberto não contam clique de novo');
  /* voltou do app do banco e a aba recarregou */
  const qr1 = await p.$eval('.an-qr svg path', e => e.getAttribute('d')), criados = p.ext.filter(x => x.path.endsWith('/eb-pix-criar')).length;
  await p.reload();
  await visivel(p, '.an-pix svg');
  ok(await p.$eval('.an-qr svg path', e => e.getAttribute('d')) === qr1 && p.ext.filter(x => x.path.endsWith('/eb-pix-criar')).length === criados && (await nomes(p, 'pix_chat_retomado')).length === 1,
    'recarregar com o Pix aberto: reabre o mesmo Pix, sem gerar outro');
  globalThis.__pixNaoPaga = false;
  await visivel(p, '#bia');
  { const t = await p.textContent('#up');
    ok(t.includes('Dessa vez você não está sozinha, Ana.') && t.includes('que horas ela te chama todo dia?') && (await p.$$('.pc-hor button')).length === 4 && await p.$eval('.pc-hor .on', b => b.dataset.h) === 'acordar', 'tela 6: comprou → escolhe a hora e chama a Bia'); }
  await shot(p, '14-tela6');
  await p.click('.pc-hor [data-h="noite"]');
  await p.waitForTimeout(300);
  ok(p.ext.some(x => x.path.endsWith('/eb-form') && x.body.includes('"tipo":"bia_horario"') && x.body.includes('"horario":"noite"') && x.body.includes('"email":"vsl@teste.com"')), 'hora escolhida vai pro banco');
  { const ev = await events(p), telas = ev.filter(e => e.name === 'upsell_tela').map(e => e.props.tela);
    ok(['1_video', '2_vai_desistir', '3_oferta', 'pix_oferta', '6_comprou'].every(t => telas.includes(t)), 'upsell_tela em cada tela: ' + telas.join(' → '));
    ok(ev.filter(e => e.name === 'upsell_tela_saida').every(e => e.props.seg >= 0 && e.props.para) && ev.some(e => e.name === 'upsell_tela_saida' && e.props.tela === '1_video'), 'upsell_tela_saida com o tempo em cada tela');
    ok(['ficar', 'sim', 'horario_noite'].every(b => ev.some(e => e.name === 'upsell_toque' && e.props.botao === b)), 'upsell_toque em cada botão');
    ok(ev.some(e => e.name === 'upsell_fim' && e.props.comprou === true) && ev.some(e => e.name === 'upsell_pix_pago'), 'upsell_pix_pago e upsell_fim');
    ok(!ev.some(e => /vsl(%40|@)teste/.test(e.url + JSON.stringify(e.props))), 'nenhum evento leva o e-mail'); }
  await p.goto(`${BASE}/app/?email=vsl%40teste.com`);
  await p.waitForSelector('#tabbar:not(.hidden)', { timeout: 8000 }).catch(() => {});
  ok(!(await p.$('.up-noapp')), 'terminou o upsell: o app abre na hora, mesmo antes dos 15 min');
  ok(!p.errors.length, 'compra pelo Pix sem erro de JS ' + JSON.stringify(p.errors));
  await p.context().close();

  /* b) sai antes do preço → 5A → recusa → acesso liberado */
  p = await newPage();
  await p.goto(`${BASE}/upsell/?email=vsl%40teste.com`);
  await visivel(p, '#selo'); await pronto(p);
  await p.evaluate(() => history.back()); await visivel(p, '.pc-modal');
  await p.click('#sair');
  await visivel(p, '.an-downsell #preco');
  { const t = await p.textContent('#up'); ok(t.includes('Vai encarar o dia 4 sozinha de novo') && t.includes('R$ 47'), 'Sair mesmo assim → tela 5A (só a Bia, R$ 47)'); }
  { const s = (await nomes(p, 'vsl_saida')).pop(); ok(s && s.props.motivo === 'saiu_antes_do_preco' && typeof s.props.seg === 'number', 'vsl_saida { motivo: saiu_antes_do_preco } ' + JSON.stringify(s?.props)); }
  ok((await p.$$('.up-ds li.sim')).length === 4, 'downsell com os 4 benefícios');
  await shot(p, '14-tela5A');
  await p.click('#nao');
  await visivel(p, 'text=Seu acesso está liberado');
  ok((await p.getAttribute('#app', 'href')).includes('/app/') && (await nomes(p, 'downsell_decline')).length === 1 && (await nomes(p, 'upsell_fim'))[0].props.comprou === false, 'recusou o downsell → tela 7, com o botão do app');
  await shot(p, '14-tela7');
  await p.reload();
  await visivel(p, 'text=Seu acesso está liberado');
  ok(true, 'recarregar no fim não mostra o vídeo de novo');
  ok(!p.errors.length, 'saída antes do preço sem erro de JS ' + JSON.stringify(p.errors));
  await p.context().close();

  /* c) vídeo com falha, "Não", voltar, botão fixo, checkout e volta */
  p = await newPage();
  await p.route(/\/assets\/video\/acomp\.mp4/, r => r.abort());
  await p.goto(`${BASE}/upsell/?email=vsl%40teste.com`);
  await visivel(p, '#preco');
  ok((await nomes(p, 'upsell_pitch_reveal')).some(e => e.props.motivo === 'video_fail'), 'vídeo com falha: o preço abre na hora');
  const fixo = () => p.evaluate(() => { const b = document.querySelector('.an-fixo'); return !!b && !b.classList.contains('wait'); });
  const centro = sel => p.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), sel).then(() => p.waitForTimeout(700));
  await centro('.up-chat'); const meio = await fixo();
  await centro('#preco .an-acoes'); const noPreco = await fixo();
  ok(meio && !noPreco, 'botão fixo aparece no meio da página e some perto dos botões');
  await shot(p, '14-tela3-fixo');
  await p.click('#nao2');
  await visivel(p, '.an-downsell #preco');
  ok((await p.textContent('#up')).includes('sozinha já deu certo alguma vez?') && (await nomes(p, 'upsell_nao_click')).pop().props.posicao === 'final', '"Não" depois do preço → tela 5');
  await shot(p, '14-tela5');
  /* app → "Chamar a Bia" (?oferta=1): preço já aberto; voltar = "Não" */
  await p.goto(`${BASE}/upsell/?oferta=1&e=vsl%40teste.com`);
  await visivel(p, '#preco');
  ok((await nomes(p, 'upsell_pitch_reveal')).pop().props.motivo !== 'pitch', 'vindo do app: preço aberto de cara');
  await p.goBack();
  await visivel(p, '.an-downsell #preco');
  ok(p.url().includes('/upsell/') && (await nomes(p, 'upsell_nao_click')).pop().props.posicao === 'voltar', 'voltar na oferta → downsell na mesma página');
  /* Pix aberto e "voltar" */
  globalThis.__pixNaoPaga = true;
  await p.goto(`${BASE}/upsell/?oferta=1&e=vsl%40teste.com`);
  await visivel(p, '#preco'); await centro('.up-chat'); await p.click('#simf');
  await visivel(p, '.an-pix'); await p.goBack();
  await visivel(p, '.an-downsell #preco');
  ok((await nomes(p, 'upsell_nao_click')).pop().props.posicao === 'voltar_pagamento', 'voltar com o Pix aberto → downsell');
  /* checkout e volta (recarregando): oferta → downsell; downsell → downsell de novo */
  await p.goto(`${BASE}/upsell/?oferta=1&e=vsl%40teste.com`);
  await visivel(p, '#preco'); await p.click('#sim'); await visivel(p, '.an-pix');
  await p.click('text=Prefiro pagar no cartão');
  await p.waitForURL(/pay\.cakto\.com\.br/, { timeout: 8000 });
  await p.goBack(); await visivel(p, '.an-downsell #sim');
  ok((await nomes(p, 'upsell_volta_checkout')).pop().props.kind === 'oferta', 'voltou do checkout da oferta → downsell');
  await p.click('#sim'); await visivel(p, '.an-pix');
  await p.click('text=Prefiro pagar no cartão');
  await p.waitForURL(/pay\.cakto\.com\.br/, { timeout: 8000 });
  await p.goBack(); await visivel(p, '.an-downsell #sim');
  ok((await nomes(p, 'upsell_volta_checkout')).pop().props.kind === 'downsell' && !(await p.$('.an-pix')), 'voltou do checkout do downsell → o downsell de novo');
  /* iPhone: o "voltar" restaura do cache (pageshow persisted) */
  await p.route(/pay\.cakto\.com\.br/, r => r.fulfill({ status: 204, body: '' }));
  const volta = async () => { await p.click('text=Prefiro pagar no cartão'); await p.waitForTimeout(600); await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))); await p.waitForTimeout(800); };
  await p.goto(`${BASE}/upsell/?oferta=1&e=vsl%40teste.com`);
  await visivel(p, '#preco'); await p.click('#sim'); await visivel(p, '.an-pix'); await volta();
  await visivel(p, '.an-downsell #sim');
  ok((await nomes(p, 'upsell_volta_checkout')).pop().props.via === 'cache' && !(await p.$('text=Gerando o seu Pix')), 'volta pelo cache (iPhone) → downsell, sem botão preso');
  await p.click('#sim'); await visivel(p, '.an-pix'); await volta();
  ok(!!(await p.$('.an-downsell #sim')) && !(await p.$('.an-pix')) && (await nomes(p, 'downsell_offer_view')).some(e => e.props.de_novo), 'volta do checkout do downsell pelo cache → o downsell de novo');
  /* link da mensagem direto no downsell, e links antigos de /anamnese/ */
  await p.goto(`${BASE}/anamnese/?etapa=downsell&e=vsl%40teste.com`);
  await p.waitForURL(/\/upsell\//); await visivel(p, '.an-downsell #preco');
  ok(true, 'link antigo /anamnese/?etapa=downsell → downsell no endereço novo');
  globalThis.__pixNaoPaga = false;
  await p.goto(`${BASE}/anamnese/?comprou=acomp&o=downsell&e=vsl%40teste.com`);
  await visivel(p, '#bia');
  ok((await nomes(p, 'upsell_volta_1clique')).pop().props.oferta === 'downsell', 'volta do 1 clique → tela 6');
  ok(!p.errors.length, 'recusas e checkout sem erro de JS ' + JSON.stringify(p.errors));
  await p.context().close();

  /* d) pagou o front no cartão → 1 clique, com o Pix como opção */
  p = await newPage();
  await p.route(/\/assets\/video\/acomp\.mp4/, r => r.abort());
  await p.goto(`${BASE}/upsell/?email=cartao%40teste.com`);
  await visivel(p, '#preco');
  ok((await p.textContent('#preco')).includes('no mesmo cartão'), 'pagou no cartão: preço "no mesmo cartão"');
  await p.click('#sim');
  await p.waitForSelector('cakto-upsell-accept', { state: 'attached', timeout: 8000 });
  ok((await p.getAttribute('cakto-upsell-accept', 'upsell-accept-url')).includes('/upsell/?comprou=acomp&o=oferta'), '1 clique da Cakto, com a volta em /upsell/');
  await shot(p, '14-cartao');
  await p.click('text=Prefiro pagar no Pix');
  await visivel(p, '.an-pix svg');
  await p.waitForTimeout(5500);
  ok(p.url().includes('/upsell/') && (await nomes(p, 'upsell_prefere_pix')).length === 1, '"Prefiro pagar no Pix" abre o QR Code e não é jogada pro checkout');
  ok(!p.errors.length, 'cartão sem erro de JS ' + JSON.stringify(p.errors));
  await p.context().close();

  /* e1) a tela 1 já vem no HTML: o vídeo começa a baixar sem esperar o código */
  p = await newPage();
  { let soltar; const espera = new Promise(r => { soltar = r; });
    await p.route(/\/assets\/js\/upsell\.js/, async r => { await espera; await r.continue(); });   // código preso na rede
    await p.goto(`${BASE}/upsell/?email=vsl%40teste.com`, { waitUntil: 'commit' });
    await visivel(p, '#pl-acomp video[data-cedo]');
    await p.waitForFunction(() => document.querySelector('#pl-acomp video')?.currentTime > 0.2, null, { timeout: 25000 }).catch(() => {});
    ok(await p.$eval('#pl-acomp video', v => v.currentTime > 0.2 && v.muted) && (await p.textContent('#up')).includes('Compra confirmada!'), 'vídeo toca (mudo) antes de o código carregar, com a tela 1 inteira');
    await p.waitForFunction(() => performance.getEntriesByType('resource').some(x => /\/assets\/js\//.test(x.name)), null, { timeout: 12000 }).catch(() => {});   // só entra na lista quando termina de chegar
    ok(await p.evaluate(() => { const r = performance.getEntriesByType('resource'), t = n => r.find(x => x.name.includes(n))?.startTime; const js = r.filter(x => /\/assets\/js\//.test(x.name)); return js.length > 0 && js.every(x => x.startTime > (t('acomp-poster') ?? 0)) && document.querySelectorAll('link[rel=modulepreload]').length === 24; }), 'código pedido só depois do vídeo');
    await p.evaluate(() => { window.__v = document.querySelector('#pl-acomp video'); });
    soltar();
    await visivel(p, '.snd-badge.big');
    await p.waitForFunction(() => document.querySelector('#selo')?.textContent.includes('Ana'));
    ok(await p.evaluate(() => window.__v === document.querySelector('#pl-acomp video') && !window.__v.paused), 'o código aproveita o mesmo vídeo (não recomeça) e põe o selo do som');
    await p.waitForTimeout(700);                                              // o ponto sai no próximo aviso de tempo do vídeo
    ok((await nomes(p, 'vsl_play')).length === 1 && (await nomes(p, 'vsl_ponto'))[0]?.props.seg === 0, 'vsl_play 1x e retenção desde o segundo 0');
    { const v = (await nomes(p, 'vsl_inicio')); ok(v.length === 1 && v[0].props.ms >= 0 && v[0].props.pagina_ms >= v[0].props.ms, 'vsl_inicio 1x: ' + JSON.stringify(v[0]?.props)); }
    await p.click('.snd-badge.big'); await p.waitForTimeout(400);
    ok(await p.$eval('#pl-acomp video', v => !v.muted && !v.paused && v.currentTime < 3) && (await nomes(p, 'vsl_unmute')).length === 1, 'toque liga o som e volta pro começo');
    /* cópia no HTML = telas de verdade (upsell-telas.js) */
    const dif = await p.evaluate(async () => {
      const { htmlVideo } = await import('/assets/js/upsell-telas.js'); const { CONFIG } = await import('/assets/js/config.js');
      const doc = new DOMParser().parseFromString(await (await fetch('/upsell/')).text(), 'text/html');
      const l = h => h.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').replace(/> </g, '><').trim();
      const v = doc.querySelector('#pl-acomp video'), src = v.getAttribute('src') === CONFIG.videos.acomp.src && v.getAttribute('poster') === CONFIG.videos.acomp.poster;
      doc.querySelector('#pl-acomp').innerHTML = '';
      const t = document.createElement('div'); t.innerHTML = htmlVideo('');
      return { igual: l(doc.querySelector('#up').innerHTML) === l(t.innerHTML), src };
    });
    ok(dif.igual && dif.src, 'tela 1 do HTML igual à do código, com o mesmo vídeo e a mesma capa ' + JSON.stringify(dif)); }
  /* tocou no selo do som antes de o código chegar */
  { const q = await newPage(); let soltar; const espera = new Promise(r => { soltar = r; });
    await q.route(/\/assets\/js\/upsell\.js/, async r => { await espera; await r.continue(); });
    await q.goto(`${BASE}/upsell/?email=vsl%40teste.com`, { waitUntil: 'commit' });
    await visivel(q, '.snd-badge.big', 25000); await q.click('.snd-badge.big');
    soltar(); await q.waitForFunction(() => document.querySelector('#selo')?.textContent.includes('Ana')); await q.waitForTimeout(700);
    ok(await q.$eval('#pl-acomp video', v => !v.muted && !v.paused) && !(await q.$('.snd-badge')) && (await nomes(q, 'vsl_unmute')).length === 1, 'tocou no som antes de o código carregar: segue com som, sem selo de novo, e fica registrado');
    await q.context().close(); }
  /* continua do meio e quem já viu o preço: a tela do HTML não aparece nem deixa vídeo tocando por trás */
  for (const [nome, st] of [['continuar do meio', { email: 'vsl@teste.com', etapa: 'video', seg: 120 }], ['já recusou tudo', { email: 'vsl@teste.com', etapa: 'final', comprou: false, fim: false }]]) {
    const q = await newPage();
    await q.addInitScript(x => { if (!localStorage.getItem('eb_upsell')) localStorage.setItem('eb_upsell', JSON.stringify(x)); }, st);
    await q.route(/\/assets\/js\/upsell\.js/, async r => { await new Promise(f => setTimeout(f, 700)); await r.continue(); });
    await q.route(/\/assets\/css\/upsell\.css/, async r => { await new Promise(f => setTimeout(f, 700)); await r.continue(); });   // visual lento (como no ar): a tela 1 fica no HTML até ele chegar, mas escondida
    /* a cada quadro: a tela 1 do HTML (vídeo data-cedo) chegou a aparecer? */
    await q.addInitScript(() => { window.__piscou = false; const f = () => { const v = document.querySelector('#up video[data-cedo]'); if (v && v.getClientRects().length) window.__piscou = true; requestAnimationFrame(f); }; f(); });
    await q.goto(`${BASE}/upsell/?email=vsl%40teste.com`, { waitUntil: 'commit' });
    await q.waitForFunction(() => [...(document.querySelector('#up')?.children || [])].some(e => e.getClientRects().length > 0), null, { timeout: 20000 });
    await q.waitForTimeout(500);
    ok(!(await q.evaluate(() => window.__piscou)) && await q.evaluate(f => (f ? !!document.querySelector('#app') && !document.querySelector('video') : document.querySelectorAll('video').length === 1), st.etapa === 'final'), `${nome}: sem piscar a tela 1`);
    await q.context().close();
  }
  await p.context().close();
  /* e0) achados da revisão: pagamento que demora a cair, quem já tem a Bia, celular dividido, navegador que bloqueia o armazenamento */
  p = await newPage();
  await p.route(/\/assets\/video\/acomp\.mp4/, r => r.abort());
  globalThis.__pixNaoPaga = true;
  await p.goto(`${BASE}/upsell/?oferta=1&e=vsl%40teste.com`);
  await visivel(p, '#preco'); await p.click('#sim'); await visivel(p, '.an-pix');
  await p.waitForTimeout(300);
  ok(await p.$eval('[data-toque=copiar_pix]', b => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'Pix aberto: o "Copiar código" fica na tela');
  await p.reload(); await visivel(p, '.an-pix'); await p.waitForTimeout(300);
  ok(await p.$eval('[data-toque=copiar_pix]', b => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'recarregou com o Pix aberto: cai direto no Pix, com o "Copiar" na tela');
  await p.goBack(); await visivel(p, '.an-downsell #preco');
  globalThis.__pixNaoPaga = false; globalThis.__pixPolls = 9;
  await visivel(p, '#bia', 15000);
  ok((await nomes(p, 'upsell_pix_pago')).pop().props.tarde === true, 'pagou, tocou em voltar e a confirmação atrasou: o downsell vira a tela de quem comprou');
  for (const u of ['?oferta=1&e=vsl%40teste.com', '?app=1&e=vsl%40teste.com', '?etapa=downsell&e=vsl%40teste.com', '?pular=1&e=vsl%40teste.com']) {
    await p.goto(`${BASE}/upsell/${u}`); await visivel(p, '#bia').catch(() => {});
    ok(!!(await p.$('#bia')) && !(await p.$('#sim')), 'já comprou a Bia: não vê outra oferta em ' + u.split('&')[0]);
  }
  { const n = (await nomes(p, 'upsell_fim')).length; await p.reload(); await visivel(p, '#bia');
    ok(n === 1 && (await nomes(p, 'upsell_fim')).length === 1, 'recarregar no fim não conta upsell_fim de novo'); }
  /* a próxima compradora no mesmo celular, com a Cakto abrindo a página sem o e-mail (acha pela visita) */
  await p.evaluate(() => { document.cookie = 'eb_vid=vid-pix-teste; path=/'; localStorage.setItem('eb_vid', 'vid-pix-teste'); sessionStorage.clear(); });
  await p.goto(`${BASE}/upsell/`);
  await visivel(p, '#preco').catch(() => {});
  ok(!(await p.$('#bia')), 'celular dividido, sem e-mail no link: a nova compradora não vê a tela da anterior');
  ok(!p.errors.length, 'pagamento atrasado sem erro de JS ' + JSON.stringify(p.errors));
  await p.context().close();
  p = await newPage();
  await p.addInitScript(() => { const erro = () => { throw new DOMException('bloqueado', 'SecurityError'); };
    Object.defineProperty(window, 'sessionStorage', { get: erro, configurable: true });
    Object.defineProperty(document, 'cookie', { get: erro, set: erro, configurable: true }); });
  await p.goto(`${BASE}/upsell/?email=vsl%40teste.com`);
  await visivel(p, '#selo').catch(() => {}); await pronto(p).catch(() => {});
  ok(!!(await p.$('#selo')) && !/vsl(%40|@)/.test(p.url()), 'navegador que bloqueia armazenamento e cookies: a página abre e o e-mail sai da URL');
  await p.context().close();
  /* recarregou no meio do vídeo: continua de onde estava */
  p = await newPage();
  await p.goto(`${BASE}/upsell/?email=vsl%40teste.com&fast=1`);
  await visivel(p, '#selo'); await pronto(p); await p.waitForTimeout(4000); await p.reload(); await visivel(p, '#selo'); await pronto(p);
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('eb_events') || '[]').some(e => e.name === 'vsl_retomou'), null, { timeout: 5000 }).catch(() => {});
  ok((await nomes(p, 'vsl_retomou')).some(e => e.props.seg >= 10), 'recarregou no meio: o vídeo continua do segundo em que estava');
  { const pts = (await nomes(p, 'vsl_ponto')).map(e => e.props.seg); ok(new Set(pts).size === pts.length, 'e os pontos já contados não se repetem ' + pts.join(',')); }
  ok((await events(p)).filter(e => /^(vsl_|upsell_)/.test(e.name)).every(e => e.props.carga_id && e.props.fluxo === 'vsl') && (await nomes(p, 'upsell_metodo')).length === 2, 'todo evento leva carga_id e fluxo; upsell_metodo 1x por carregamento');
  await p.context().close();

  /* e) sair com a aba fechada no meio do vídeo: segundo exato */
  p = await newPage();
  await p.goto(`${BASE}/upsell/?email=vsl%40teste.com&fast=1`);
  await visivel(p, '#selo'); await pronto(p); await p.waitForTimeout(3000);
  await p.goto(`${BASE}/legal/`).catch(() => {});
  { const s = (await nomes(p, 'vsl_saida')).pop();
    ok(s && s.props.seg > 10 && s.props.seg < 200 && s.props.trecho && ['fechou', 'aba_escondida'].includes(s.props.motivo), 'fechou no meio do vídeo: vsl_saida com o segundo e o trecho ' + JSON.stringify(s?.props));
    ok((await nomes(p, 'upsell_tela_saida')).pop().props.para === 'fora', 'e a saída da tela 1'); }
  await p.context().close();

  /* f) app: tela 8 (antes de 15 min), tela 9 (uma vez), entrada normal */
  p = await newPage();
  await p.goto(`${BASE}/app/?email=vsl%40teste.com`);
  await visivel(p, '.up-noapp');
  ok((await p.textContent('#view')).includes('Antes do seu app, olha isto, Ana.') && (await p.getAttribute('.up-noapp .btn.pulse', 'href')).startsWith('/upsell/?app=1'), 'app antes dos 15 min → tela 8');
  await shot(p, '14-tela8');
  await p.click('.up-noapp .btn.pulse'); await visivel(p, '#selo'); await p.waitForFunction(() => document.querySelector('#selo')?.textContent.includes('Ana'));   // a tela 1 vem antes do código
  ok((await nomes(p, 'upsell_view')).pop().props.origem === 'app_video', 'ASSISTIR AGORA → o vídeo');
  await p.context().close();
  p = await newPage();
  await p.goto(`${BASE}/app/?email=naoviu%40teste.com`);
  await visivel(p, '.up-noapp');
  ok((await p.textContent('#view')).includes('Seu app está liberado. Mas espera, Paula.'), 'app liberado sem ver o vídeo → tela 9');
  await shot(p, '14-tela9');
  await p.click('text=Pular e abrir o app'); await visivel(p, '.an-downsell #preco');
  ok((await p.textContent('#up')).includes('Vai encarar o dia 4 sozinha'), 'pular → tela 5A');
  await p.click('#nao'); await visivel(p, 'text=Seu acesso está liberado');
  await p.goto(`${BASE}/app/?email=naoviu%40teste.com`); await p.waitForTimeout(1500);
  ok(!(await p.$('.up-noapp')), 'tela 9 só aparece uma vez');
  await p.context().close();
  for (const em of ['velha', 'viu', 'ok']) {
    p = await newPage();
    await p.goto(`${BASE}/app/?email=${em}%40teste.com`); await p.waitForTimeout(1500);
    ok(!(await p.$('.up-noapp')), `app abre direto (${em})`);
    await p.context().close();
  }
}

/* ---------------- Cenário 13: captura A/B ---------------- */
async function scenarioCaptura() {
  console.log('\n— Cenário 13: captura de contato A/B (fim do quiz × janela do comprar)');
  // braço quiz: tela obrigatória antes do resultado, validação básica
  const a = await newPage(ctxOpts, { captura: 'quiz' });
  await a.goto(`${BASE}/?${UTM}&fast=1&idle=600000&ck=cakto`);
  await a.click('#start');
  for (let g = 0; g < 70 && !(await a.$('#wa')); g++) {
    await a.waitForTimeout(120);
    if (await a.$('#nm')) { await a.fill('#nm', 'Joana'); await a.click('#cont'); continue; }
    if (await a.$('#pl')) { await a.click('#cont'); continue; }
    if (await a.$('.opt.multi')) { await a.click('.opt.multi >> nth=0'); await a.click('#cont'); continue; }
    if (await a.$('.opt')) { await a.click('.opt >> nth=0'); await a.waitForTimeout(250); continue; }
    if (await a.$('.load')) break;
    if (await a.$('#cont')) { await a.click('#cont'); continue; }
  }
  ok(!!(await a.$('#wa')), 'braço quiz: tela do WhatsApp aparece antes do resultado');
  await shot(a, '13-captura-quiz');
  await a.fill('#wa', '1191234');
  await a.click('#cont');
  ok((await a.textContent('#wa-err')).includes('Confere o número'), 'número curto: aviso e não avança');
  ok(!!(await a.$('#wa')), 'número curto: continua na tela');
  await a.fill('#wa', '55 (11) 91234-5678');
  await a.click('#cont');
  await a.waitForURL(/\/oferta\//, { timeout: 20000 });
  ok(true, 'número válido (com 55 na frente): segue pro resultado');
  await a.waitForLoadState('load');
  const ca = await a.evaluate(() => JSON.parse(localStorage.getItem('eb_contato') || '{}'));
  ok(ca.phone === '5511912345678' && ca.nome === 'Joana', 'contato salvo no aparelho (55 + DDD + número) ' + JSON.stringify(ca));
  const evA = await events(a);
  ok(evA.some(e => e.name === 'capture_invalid') && evA.some(e => e.name === 'capture_submit'), 'eventos capture_invalid e capture_submit');
  ok(evA.every(e => e.captura === 'quiz'), 'todo evento leva o braço da captura');
  ok(a.ext.some(x => x.path.endsWith('/eb-form') && /"source":"quiz"/.test(x.body) && /5511912345678/.test(x.body)), 'lead (source quiz) enviado ao n8n');
  const lotes = a.ext.filter(x => x.path.endsWith('/eb-collect')).flatMap(x => { try { const j = JSON.parse(x.body); return j.events || j; } catch (e) { return []; } });
  ok(lotes.length > 3 && lotes.every(e => e.captura === 'quiz'), 'coletor (eb-collect) recebe o braço da captura em todo evento (' + lotes.length + ' eventos)');
  // checkout do braço quiz: sem janela, com nome e telefone pré-preenchidos
  await a.goto(`${BASE}/oferta/?reveal=1&ck=cakto&idle=600000`);
  await a.waitForSelector('.price .cta');
  await a.evaluate(() => document.querySelector('.price').scrollIntoView());
  await a.waitForTimeout(400);
  const [reqA] = await Promise.all([a.waitForRequest(/pay\.cakto\.com\.br/, { timeout: 8000 }).catch(() => null), a.click('.price .cta')]);
  ok(!!reqA, 'braço quiz: comprar vai direto pra Cakto (sem janela)');
  const ua = reqA && new URL(reqA.url());
  ok(ua && ua.searchParams.get('name') === 'Joana' && ua.searchParams.get('phone') === '11912345678', 'Cakto pré-preenchida (name, phone sem 55)');
  await a.waitForLoadState('load');
  ok(a.errors.length === 0, 'sem erro de JS no braço quiz' + (a.errors.length ? ': ' + a.errors.join(' | ') : ''));
  await a.context().close();

  // braço compra: quiz sem a tela; janela no comprar
  const b = await newPage(ctxOpts, { captura: 'compra' });
  await b.goto(`${BASE}/oferta/?${UTM}&reveal=1&ck=cakto&idle=600000`);
  await b.waitForSelector('.price .cta');
  await b.evaluate(() => document.querySelector('.price').scrollIntoView());
  await b.waitForTimeout(400);
  await b.click('.price .cta');
  await b.waitForSelector('.cap-modal', { timeout: 5000 }).catch(() => {});
  ok(!!(await b.$('.cap-modal')), 'braço compra: comprar abre a janela');
  await shot(b, '13-captura-compra');
  await b.fill('#cap-nome', 'Ana Paula');
  await b.fill('#cap-tel', '11 9123');
  await b.fill('#cap-email', 'ana@exemplo');
  await b.click('#cap-ok');
  ok((await b.textContent('#cap-err')).includes('Confere o número'), 'janela: número curto barrado');
  ok(!(await events(b)).some(e => e.name === 'cta_click'), 'InitiateCheckout só depois de preencher');
  await b.fill('#cap-tel', '(21) 99876-5432');
  await b.click('#cap-ok');
  ok((await b.textContent('#cap-err')).includes('e-mail'), 'janela: e-mail inválido barrado');
  await b.fill('#cap-email', 'ana@exemplo.com');
  const [reqB] = await Promise.all([b.waitForRequest(/pay\.cakto\.com\.br/, { timeout: 8000 }).catch(() => null), b.click('#cap-ok')]);
  const ub = reqB && new URL(reqB.url());
  ok(ub && ub.searchParams.get('name') === 'Ana Paula' && ub.searchParams.get('email') === 'ana@exemplo.com' && ub.searchParams.get('phone') === '21998765432',
    'Cakto abre com nome, e-mail e telefone');
  ok(ub && ub.searchParams.get('sck') && ub.searchParams.get('utm_campaign') === 'testeA', 'sck e UTMs mantidos');
  ok(b.ext.some(x => x.path.endsWith('/eb-form') && /"source":"compra"/.test(x.body) && /ana@exemplo.com/.test(x.body)), 'lead (source compra) enviado ao n8n');
  const lotesB = b.ext.filter(x => x.path.endsWith('/eb-collect')).flatMap(x => { try { const j = JSON.parse(x.body); return j.events || j; } catch (e) { return []; } });
  ok(lotesB.length > 1 && lotesB.every(e => e.captura === 'compra'), 'braço compra: coletor recebe captura=compra em todo evento (' + lotesB.length + ' eventos)');
  // 2ª vez: não pede de novo
  await b.goto(`${BASE}/oferta/?reveal=1&ck=cakto&idle=600000`);
  await b.waitForSelector('.price .cta');
  await b.evaluate(() => document.querySelector('.price').scrollIntoView());
  await b.waitForTimeout(400);
  const [reqB2] = await Promise.all([b.waitForRequest(/pay\.cakto\.com\.br/, { timeout: 8000 }).catch(() => null), b.click('.price .cta')]);
  ok(!!reqB2, 'já preencheu: segue direto pra Cakto');
  ok(b.errors.length === 0, 'sem erro de JS no braço compra' + (b.errors.length ? ': ' + b.errors.join(' | ') : ''));
  await b.context().close();
}

/* ---------------- Cenário 1 ---------------- */
async function scenarioQuiz() {
  console.log('\n— Cenário 1: quiz → oferta (checkout desligado)');
  const p = await newPage();
  await p.goto(`${BASE}/?${UTM}&fast=1&idle=600000&ck=none`);   // idle alto: o popup de 'parado' não corre com os cliques do teste
  await shot(p, '01-quiz-capa');
  ok((await p.textContent('h1')).includes('CANGA'), 'capa usa o ângulo do utm_content (praia)');
  await p.waitForLoadState('load');
  ok(await imgsOk(p, '.cover .prova-capa img'), 'capa mostra foto de aluna em zoom (as 2 metades carregadas)');
  ok((await p.$$eval('.cover .pc-lab', e => e.map(x => x.textContent))).join() === 'ANTES,DEPOIS', 'capa: etiquetas ANTES e DEPOIS sobre a foto');
  ok((await p.textContent('.cover')).includes('+4.000 alunas'), 'capa mostra +4.000 alunas');
  ok((await p.$$eval('.cover .ig-c, .cover .ig-comments', e => e.length)) === 0, 'capa sem comentários estilo Instagram');
  ok(await imgsOk(p, '.logo img'), 'logo (wordmark) do cabeçalho carregou');
  ok(!(await p.textContent('body')).includes('foto autorizada'), 'sem legenda "foto autorizada"');
  { const c = await p.textContent('.cover'); ok(c.includes('3 minutos') && !c.includes('60 segundos'), 'capa promete 3 minutos (não 60 segundos)'); }
  { const r = await p.$eval('#start', e => e.getBoundingClientRect().bottom); ok(r <= p.viewportSize().height, `botão da capa acima da dobra (${Math.round(r)}px de ${p.viewportSize().height})`); }
  await collectProofs(p, 'capa');
  await p.click('#start');

  let vslBtn = false, teaser = '', acordaAfter = '';
  for (let guard = 0; guard < 60 && !p.url().includes('/oferta/'); guard++) {
    await p.waitForTimeout(150);
    if (p.url().includes('/oferta/')) break;
    if (await p.$('.idx-lock')) teaser = await p.textContent('.idx-lock');
    if ((await p.textContent('#quiz')).includes('Que horas você costuma acordar')) { await p.click('.opt >> nth=0'); await p.waitForSelector('.after:not(.hidden)'); acordaAfter = await p.textContent('.after'); await p.waitForTimeout(400); continue; }
    if (await p.$('.info .provas')) await collectProofs(p, 'quiz:' + (await p.textContent('.info h2')).slice(0, 40));
    if (await p.$('#wa')) { await p.fill('#wa', '11912345678'); await p.click('#cont'); continue; }
    if (await p.$('#nm')) { await p.fill('#nm', 'Joana'); await p.click('#cont'); continue; }
    if (await p.$('#pl')) { vslBtn = await p.$eval('#cont', e => !e.classList.contains('hidden')); await p.waitForTimeout(500); await p.click('#cont'); continue; }
    if (await p.$('.opt.multi')) { await p.click('.opt.multi >> nth=0'); await p.click('#cont'); continue; }
    if (await p.$('.opt')) { await p.click('.opt >> nth=0'); await p.waitForTimeout(250); continue; }
    if (await p.$('.load')) { await p.waitForURL(/\/oferta\//, { timeout: 15000 }); break; }
    if (await p.$('#cont')) { await p.click('#cont'); continue; }
  }
  ok(p.url().includes('/oferta/'), 'quiz terminou e caiu na /oferta/');
  ok(p.url().includes('utm_campaign=testeA'), 'UTMs atravessaram o quiz até a oferta');

  const ev = await events(p);
  const names = ev.map(e => e.name);
  const steps = ev.filter(e => e.name === 'quiz_step_view').length;
  ok(names.includes('quiz_start') && names.includes('quiz_complete'), 'quiz_start e quiz_complete registrados');
  ok(steps >= 24, `quiz_step_view em ${steps} telas (esperado ≥ 24)`);
  ok(!names.includes('quiz_triage_flag') && !ev.some(e => e.props && e.props.id === 'triagem'), 'quiz sem triagem/aviso médico');
  ok(vslBtn, 'mini VSL 1: botão de continuar já liberado, sem assistir');
  ok(teaser.includes('Índice de Bumbum Adormecido') && teaser.includes('??%') && !/\d+%/.test(teaser), 'quebra: Índice de Bumbum Adormecido travado (??%), o número só sai no resultado');
  ok(acordaAfter.includes('antes das 6h') && acordaAfter.includes('antes de levantar'), 'acorda: a resposta vira o horário do ritual na hora');
  ok(!['filhos', 'obj_agacha', 'antes'].some(id => ev.some(e => e.name === 'quiz_step_view' && e.props.id === id)), 'sem as telas que não personalizavam nada (filhos, obj_agacha, antes)');
  ok(ev.some(e => e.name === 'vsl_play' && e.props.vsl === 'vsl1'), 'mini VSL 1 deu play sozinha (autoplay)');
  ok(ev.every(e => e.attribution.utm_campaign === 'testeA'), 'todo evento carrega a utm_campaign');
  ok(new Set(ev.map(e => e.event_id)).size === ev.length, 'event_id único por evento');
  ok(new Set(ev.map(e => e.arm)).size === 1, `braço de preço sticky (${ev[0].arm})`);
  // coletor próprio (banco eb): TODO evento sai em lote, o fim do quiz leva a dor e o nome vai só pra ele
  await p.waitForTimeout(700);   // lote da página atual sai em ~400 ms
  const obq = await outbox(p);
  const evAll = await events(p);
  const col = obq.filter(o => o.dest === 'collector').flatMap(o => o.payload.events);
  const faltou = evAll.filter(e => !col.some(c => c.event_id === e.event_id)).map(e => e.name);
  ok(!faltou.length, `coletor recebeu todos os ${evAll.length} eventos (faltou: ${faltou.join(',') || 'nenhum'})`);
  const qc = col.find(c => c.name === 'quiz_complete');
  ok(qc && qc.props.dor && Array.isArray(qc.props.dores) && qc.capi && qc.meta.event_name === 'CompleteRegistration', 'quiz_complete no coletor leva dor/dores e vai pra CAPI');
  ok(qc && qc.private && qc.private.nome === 'Joana', 'nome do quiz vai só no campo private do coletor');
  ok(qc && qc.props.indice === 88 && qc.props.indice_nivel === 'ALTO', `quiz_complete leva o Índice (${qc && qc.props.indice}%, esperado 88% ALTO)`);
  ok(!JSON.stringify(obq.filter(o => ['posthog', 'gtm', 'meta'].includes(o.dest))).includes('Joana'), 'nome não vai pra PostHog/GTM/Pixel');
  ok(!col.find(c => c.name === 'quiz_answer').capi, 'quiz_answer não vai pra CAPI');
  const fbc = ev[ev.length - 1].attribution.fbc || '';
  ok(fbc.endsWith('.TESTFBCLID'), '_fbc montado a partir do fbclid');

  // oferta
  ok(['prova', 'prova2'].every(id => ev.some(e => e.name === 'quiz_step_view' && e.props.id === id)), 'quiz mostrou as 2 telas de prova');
  ok((await p.textContent('h1')).includes('JOANA'), 'oferta personalizada com o nome');
  ok(await p.$eval('#idx', e => !e.classList.contains('hidden')) && (await p.textContent('#idx')).includes('88% · ALTO'), 'resultado revela o Índice de Bumbum Adormecido (88% · ALTO)');
  ok((await p.textContent('#diag')).includes('No teste do aperto, a coxa apertou junto'), 'diagnóstico do resultado usa o autoteste do aperto');
  ok((await p.textContent('#app-hora')).includes('antes das 6h'), 'oferta: o ritual aparece marcado pro horário que ela acorda');
  await p.waitForLoadState('load');
  ok(await imgsOk(p, '#hero-provas img'), 'resultado: foto de aluna logo abaixo do vídeo');
  ok(!(await p.$('#hero-provas .prova-badge')) && !(await p.$('#pre-preco-provas .prova-badge')), 'oferta: sem selo "+4.000 alunas" em cima de foto de antes/depois');
  ok(await p.$eval('#pl', e => e.getBoundingClientRect().bottom + scrollY) <= await p.evaluate(() => innerHeight), 'oferta: vídeo inteiro na 1ª dobra');
  ok(await p.$$eval('#provas-full .prova', els => els.length) >= 2, 'bloco de prova com fotos');
  ok(!!(await p.$('#pre-preco-provas h3')), 'chamada antes do preço');
  { const srcs = await collectProofs(p, 'oferta');
    ok(srcs.length === new Set(srcs).size, `oferta: nenhuma foto repetida na página (${srcs.length} fotos)`);
    const rep = [...SEEN].filter(([, where]) => where.size > 1).map(([src, where]) => `${src} em ${[...where].join(' + ')}`);
    ok(rep.length === 0, rep.length ? `foto repetida: ${rep.join('; ')}` : `cada foto aparece em uma tela só (${SEEN.size} fotos distintas no funil)`); }
  ok((await p.textContent('#urg')).includes('HOJE') && (await p.textContent('.vagas-age')).includes('HOJE'), 'turma começa HOJE (barra e aviso de vagas)');
  { const shown = +(await p.textContent('#vagas'));
    const exp = await p.evaluate(() => { const n = new Date(); return Math.max(2, 34 - Math.floor((n.getHours() * 60 + n.getMinutes()) / 45)); });
    ok(shown === exp, `vagas do dia: ${shown} (34 → 2, −1 a cada 45 min)`); }
  { const cd = await p.textContent('#cd'); ok(/^\d\d:\d\d:\d\d$/.test(cd), `contagem até meia-noite (${cd})`); }
  ok((await p.textContent('#prova-h')).includes('canga') && (await p.textContent('#pre-preco-provas h3')).includes('canga'), 'dor = canga (marcou praia/canga) → "tirou a canga" na prova e antes do preço');
  ok((await p.textContent('#dor')).includes('canga'), 'topo do resultado: "Chega de…" com a dor dela');
  ok(ev.find(e => e.name === 'offer_view')?.props.dor === 'praia' || (await events(p)).find(e => e.name === 'offer_view')?.props.dor === 'praia', 'offer_view leva a dor principal (praia)');
  /* página de vendas aberta no load; botões do topo e fixo só no pitch da VSL 2 (?fast: 53 s / 20); vídeo toca sozinho */
  ok(await p.$eval('#sales', e => !e.classList.contains('hidden')), 'página de vendas aberta de cara, sem assistir');
  ok(!(await events(p)).some(e => e.name === 'vsl_pitch') ? await p.$eval('#cta-top', e => e.classList.contains('wait')) && await p.$eval('#sticky', e => e.classList.contains('wait')) : true, 'botões do topo e fixo escondidos antes do pitch');
  ok(!(await p.$('#wait')) && !(await p.$('#disc20')), 'sem aviso "botão aparece durante o vídeo" e sem miniatura de 20%');
  await p.waitForTimeout(800);
  ok((await events(p)).some(e => e.name === 'vsl_play' && e.props.vsl === 'vsl2'), 'VSL 2 deu play sozinha (autoplay)');
  await p.waitForSelector('#cta-top:not(.wait)', { timeout: 8000 }).catch(() => {});
  ok(await p.$eval('#sticky', e => !e.classList.contains('wait')) && (await events(p)).some(e => e.name === 'offer_reveal' && e.props.reason === 'pitch'), 'botões aparecem no pitch (offer_reveal reason pitch)');
  await p.click('.mock-player');                               // pausa manual
  await p.waitForTimeout(200);
  ok((await events(p)).some(e => e.name === 'vsl_pause' && e.props.vsl === 'vsl2'), 'clique no player pausa');
  await shot(p, '02-oferta');

  const before = p.url();
  await p.evaluate(() => scrollTo(0, 0));
  await p.click('#cta-top .cta');
  await p.waitForTimeout(900);
  { const e1 = await events(p);
    ok(e1.some(e => e.name === 'cta_scroll' && e.props.src === 'topo') && !e1.some(e => e.name === 'cta_click'), 'botão do topo (preço ainda não visto) rola até o preço, sem InitiateCheckout');
    ok(await p.$eval('.price', e => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), 'bloco de preço na tela depois do clique'); }
  await p.click('.price .cta');
  await p.waitForTimeout(500);
  ok(p.url() === before, 'checkout desligado: CTA não sai da página');
  const ev2 = await events(p);
  const cta = ev2.filter(e => e.name === 'cta_click').pop();
  ok(cta && cta.props.platform === 'none', 'cta_click registrado (platform none)');
  const ob = await outbox(p);
  ok(ob.some(o => o.dest === 'meta' && o.payload.call[1] === 'InitiateCheckout' && o.payload.call[3].eventID === cta.event_id), 'Pixel: InitiateCheckout com eventID do clique');
  ok(ob.some(o => o.dest === 'capi_n8n' && o.payload.event_name === 'InitiateCheckout' && o.payload.event_id === cta.event_id), 'CAPI (n8n): InitiateCheckout com o mesmo event_id');
  ok(p.ext.some(x => x.path.endsWith('/eb-collect') && x.body.includes(cta.event_id) && x.body.includes('"capi":true')), 'clique chegou no coletor eb-collect na hora, marcado pra CAPI (interceptado)');
  ok(!p.ext.some(x => x.path.endsWith('/eb-events')), 'endpoint antigo eb-events não é mais chamado');
  ok(ob.some(o => o.dest === 'meta' && o.payload.call[1] === 'ViewContent'), 'Pixel: ViewContent na oferta');

  await p.goBack();
  await p.waitForTimeout(300);
  const popOn = () => p.$eval('#exit-pop', e => !e.classList.contains('hidden'));
  ok(await popOn() && (await p.textContent('#exit-yes')).includes('50%') && !(await p.textContent('#exit-pop')).includes('20%'), '1º voltar → popup de 50% (sem 20%), sem precisar assistir o vídeo');
  ok(await p.$eval('#pl .mock-player', e => !e.classList.contains('playing')), 'popup aberto → VSL 2 parada');
  ok((await p.textContent('#pop-half')).length > 2, 'popup 50% mostra o preço com desconto');
  ok(/até 4x de R\$\s*5,23/.test(await p.textContent('#pop-inst')), 'popup 50%: "até 4x de R$ 5,23" (R$ 18,50 na Cakto)');
  ok(/R\$\s*18,50/.test(await p.textContent('#pop-half')) && /R\$\s*37(,00)?\b/.test(await p.textContent('#exit-pop .pop-de')), 'popup 50%: de R$ 37 por R$ 18,50');
  await p.waitForTimeout(700);
  ok(await p.$('#pop-pl .mock-player') !== null && (await events(p)).some(e => e.name === 'vsl_play' && e.props.vsl === 'popup'), 'popup tem vídeo e ele toca sozinho (vsl popup)');
  ok(await p.$eval('#exit-yes', e => { const r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).display !== 'none'; }), 'botão do popup liberado de cara');
  await shot(p, '03-oferta-popup');
  await p.click('#exit-no');
  ok(!(await popOn()) && (await p.$('#pop-pl .mock-player')) === null, 'fechar o popup tira o vídeo');
  await p.goBack();
  await p.waitForURL(/\/saida\//, { timeout: 5000 }).catch(() => {});
  ok(p.url().includes('/saida/'), 'voltar com o 50% já visto → /saida/');
  await p.waitForFunction(() => document.querySelector('#half-inst')?.textContent.length > 3).catch(() => {});
  ok(/até 4x de R\$\s*5,23/.test(await p.textContent('#half-inst')), '/saida: "até 4x de R$ 5,23"');
  ok((await p.textContent('#half')).length > 2, 'saída mostra preço com 50%');
  await shot(p, '04-saida');
  ok(p.errors.length === 0, 'sem erro de JS no cenário 1' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();
}

/* chat de upsell: responde as perguntas até aparecer a oferta de R$ 67 */
async function chatAteOferta(p) {
  const btn = t => p.locator('.chat-actions button, .chat-actions a', { hasText: t }).first();
  for (const t of ['Bora', 'O bumbum cheio', 'Barriga', 'Quero que fique', 'Quero muito isso', 'Já, mais de uma vez', 'Quero ver isso', 'E o que vem dentro', 'AGORA sim']) await btn(t).click({ force: true, timeout: 40000 });
  await p.waitForSelector('.oferta-card', { timeout: 40000 });
  await p.waitForSelector('.chat-actions button:has-text("Agora não")', { timeout: 40000 });
  return btn;
}

/* ---------------- Cenário 2 ---------------- */
async function scenarioCheckout() {
  console.log('\n— Cenário 2: checkout simulado → chat de upsell → downsell → obrigado → app');
  const p = await newPage();
  await p.goto(`${BASE}/oferta/?${UTM}&ck=mock&reveal=1&arm=37`);
  await p.click('.price .cta');
  await p.waitForURL(/\/checkout-mock\//);
  ok(p.url().includes('utm_source=facebook') && p.url().includes('p=front'), 'checkout recebeu produto + UTMs');
  await shot(p, '05-checkout-mock');
  await p.click('[data-a="card"]');
  await p.waitForURL(/\/upsell\//);
  ok(true, 'cartão aprovado → chat de upsell');
  await p.goto(`${BASE}/upsell/?ck=mock&speed=40&email=teste%40exemplo.com`);   // speed: o "digitando…" fica rápido no teste
  const btn = await chatAteOferta(p);
  const chat = await p.textContent('.chat-list');
  ok(/R\$\s?192/.test(chat) && /R\$\s?67/.test(chat) && /boas-vindas/i.test(chat), 'chat: valor R$ 192 e oferta de boas-vindas R$ 67');
  ok(chat.includes('parabéns') && chat.includes('Semana 3') && chat.includes('selos de 3, 7, 14 e 21'), 'chat: parabéns, linha do tempo das 3 semanas e selos (consciência e jornada)');
  ok(chat.includes('O ritual acorda. O seu plano faz chegar.') && chat.includes('por volta do dia 4') && chat.includes('O risco é todo meu'), 'chat: problema novo (largar no dia 4), mecanismo e garantia');
  ok(['Meu Plano', 'Diário da Evolução', 'Lupa do Movimento', 'Ritual em Áudio', 'Plano Anti-Desistência', '10 receitas'].every(t => chat.includes(t)) && !/card[áa]pio|84 refei/i.test(chat), 'chat lista os 3 entregáveis + 3 bônus (sem cardápio)');
  ok((await p.evaluate(() => JSON.parse(localStorage.getItem('eb_chat') || '{}'))).area === 'a barriga', 'respostas do chat ficam salvas no aparelho (eb_chat) para o Meu plano');
  await shot(p, '06-upsell-chat');
  await btn('Agora não').click({ force: true });
  await p.waitForSelector('.chat-actions button:has-text("33,50")', { timeout: 30000 });
  ok((await p.textContent('.chat-list')).includes('50%'), 'recusou R$ 67 → downsell 50% (R$ 33,50) no mesmo chat');
  await shot(p, '07-downsell-chat');
  await btn('33,50').click({ force: true });
  await p.waitForURL(/\/obrigado\//);
  ok(true, 'aceitou o downsell → obrigado');
  await shot(p, '08-obrigado');

  const ev = await events(p);
  const purch = ev.filter(e => e.name === 'purchase');
  const front = purch.filter(e => e.props.product === 'front');
  const acel = purch.filter(e => e.props.product === 'acelerador');
  ok(front.length === 2 && front[0].event_id === front[1].event_id, 'Purchase front: server + browser com o MESMO event_id (dedupe)');
  ok(acel.length === 2 && acel[0].event_id === acel[1].event_id && acel.some(e => e.props.value === 33.5), 'Purchase acelerador (R$ 33,50): server + browser com o MESMO event_id');
  ok(front.some(e => e.props.value === 37), 'valor do front = braço 37');
  const ob = await outbox(p);
  ok(ob.filter(o => o.dest === 'platform_postback' && o.payload.event === 'purchase_approved').length === 2, '2 postbacks de venda aprovada simulados');
  ok(ob.some(o => o.dest === 'platform_postback' && o.payload.tracking.utm_campaign === 'testeA'), 'postback leva UTMs + visitor_id');
  ok(ev.some(e => e.name === 'upsell_decline') && ev.some(e => e.name === 'downsell_accept'), 'upsell_decline e downsell_accept registrados');
  ok(ev.some(e => e.name === 'chat_step'), 'chat_step registrado');
  ok(ev.some(e => e.name === 'chat_step_view' && e.props.etapa === 'meta' && e.props.n >= 1) && ev.filter(e => e.name === 'chat_step').every(e => typeof e.props.seg_resposta === 'number'), 'chat: cada pergunta mostrada (chat_step_view) e o tempo até responder');
  ok(ev.some(e => e.name === 'upsell_offer_view' && e.props.value === 67) && ev.some(e => e.name === 'downsell_offer_view' && e.props.value === 33.5), 'chat: card de preço do upsell e do downsell viram eventos próprios');
  ok(ev.some(e => e.name === 'upsell_botao' && e.props.rota) && ev.some(e => e.name === 'downsell_botao'), 'chat: qual botão de pagamento apareceu (rota)');
  ok(ev.some(e => e.name === 'upsell_decline' && e.props.ultima_etapa === 'oferta'), 'recusa do upsell registra a etapa');
  { const lv = ev.filter(e => e.name === 'chat_leave').pop(); ok(lv && lv.props.viu_oferta && lv.props.viu_downsell && lv.props.resultado === 'downsell_checkout' && lv.props.ultima_etapa === 'downsell', 'saída do chat: etapa, ofertas vistas e resultado ' + JSON.stringify(lv && lv.props)); }

  await p.click('#open-app');
  await p.waitForURL(/\/app\//);
  await p.waitForSelector('.welcome, #start');
  ok(!(await p.$('#login')), 'app reconhece a compra (sem tela de login)');
  await p.waitForFunction(() => !/[?&]t=/.test(location.search), null, { timeout: 5000 }).catch(() => {});   // a validação no n8n é assíncrona
  ok(!/[?&]t=/.test(p.url()), 'app abriu pelo link com token e limpou a URL');
  await shot(p, '09-app-hoje');
  ok(p.errors.length === 0, 'sem erro de JS no cenário 2' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();

  /* /downsell/ saiu: links antigos caem no chat (regra do nginx; o servidor de teste estático só confere que a rota não é mais uma página própria) */
  const q = await (await newPage()).request.get(`${BASE}/downsell/`, { maxRedirects: 0 });
  ok(q.status() === 404 || q.status() === 302 || q.status() === 301, '/downsell/ não é mais uma página (nginx redireciona pro chat)');
}

/* ---------------- Cenário 10: voltar do checkout ---------------- */
async function scenarioVoltaCheckout() {
  console.log('\n— Cenário 10: voltou do checkout sem comprar → pop-up 50% na hora');
  let p = await newPage();
  await p.goto(`${BASE}/oferta/?ck=cakto&idle=600000`);
  await p.waitForSelector('.price .cta');
  await p.click('.price .cta');
  await p.waitForURL(/pay\.cakto\.com\.br/);
  ok(/^https:\/\/pay\.cakto\.com\.br\/[a-z0-9]+(_\d+)?\?/.test(p.url()), 'CTA abre o checkout da Cakto (pay.cakto.com.br/<oferta>[_<checkout>])');
  await p.goBack();
  await p.waitForSelector('#exit-pop:not(.hidden)', { timeout: 4000 }).catch(() => {});
  ok(await p.$eval('#exit-pop', e => !e.classList.contains('hidden')), 'voltar do checkout abre o pop-up de 50% sem precisar de outro voltar');
  await p.waitForTimeout(2500);   // tempo de o autoplay da VSL 2 (recarregada) tentar de novo
  ok(await p.$eval('#pl video', v => v.paused) && await p.$eval('#pop-pl video', v => !v.paused), 'com o pop-up aberto, a VSL 2 fica pausada e só o vídeo do pop-up toca');
  ok((await events(p)).some(e => e.name === 'checkout_return'), 'evento checkout_return registrado');
  await p.context().close();
  // entrou no checkout com o cupom 50% e voltou: não repete a oferta
  p = await newPage();
  await p.goto(`${BASE}/oferta/?ck=cakto&idle=600000`);
  await p.evaluate(async () => { const c = await import('/assets/js/checkout.js'); c.goCheckout('front', { coupon: 'METADE', source: 'teste' }); });
  await p.waitForURL(/pay\.cakto\.com\.br/);
  await p.goBack(); await p.waitForTimeout(800);
  ok(await p.$eval('#exit-pop', e => e.classList.contains('hidden')), 'quem já estava com o 50% e voltou não vê o pop-up de novo');
  await p.context().close();
}

/* ---------------- Cenário 8: Cakto + privacidade do tracking ---------------- */
async function scenarioCakto() {
  console.log('\n— Cenário 8: link do checkout Cakto + hash do WhatsApp só no CAPI');
  const p = await newPage();
  await p.goto(`${BASE}/oferta/?${UTM}&arm=37`);
  await p.waitForSelector('.price .cta');
  const url = await p.evaluate(async () => {
    const cfg = await import('/assets/js/config.js');
    sessionStorage.setItem('eb_ck', 'cakto');
    const ck = await import('/assets/js/checkout.js');
    // config real guarda só o ID da oferta: tem que virar link completo (bug 13/12: virava URL relativa → tela inicial)
    const real = { '37': ck.buildCheckoutUrl('front', {}), id: cfg.CONFIG.checkout.links.cakto.front['37'] };
    cfg.CONFIG.checkout.links.cakto.front['37'] = 'https://pay.cakto.com.br/TESTE01';
    return { real, plain: ck.buildCheckoutUrl('front', {}), coupon: ck.buildCheckoutUrl('front', { coupon: 'METADE' }), vid: localStorage.getItem('eb_vid') };
  });
  ok(url.real['37'].startsWith('https://pay.cakto.com.br/' + url.real.id + '?'), 'ID da oferta no config vira https://pay.cakto.com.br/<ID> (não relativo)');
  ok(!/[?&](ck|debug)=/.test(url.real['37']), 'flags de dev não vão pro checkout externo');
  const u = new URL(url.coupon);
  ok(u.origin === 'https://pay.cakto.com.br' && u.pathname === '/TESTE01', 'link Cakto usa pay.cakto.com.br/<oferta>');
  ok(u.searchParams.get('coupon') === 'METADE', 'cupom vai em ?coupon= (art. 61 da central Cakto)');
  ok(u.searchParams.get('utm_source') === 'facebook' && u.searchParams.get('utm_campaign') === 'testeA', 'UTMs seguem pro checkout (voltam no webhook)');
  ok(u.searchParams.get('sck') === JSON.parse(url.vid), 'sck = visitor_id (n8n liga venda ao clique)');
  ok(!u.searchParams.has('callback'), 'não manda callback (precisa de liberação do Compliance)');
  ok(!new URL(url.plain).searchParams.has('coupon'), 'sem cupom quando não pedido');
  // preço do front: braço 37 → oferta R$37 da Cakto (6qqyuyb), Sob Medida R$67 (decisão 14/12). No ar é sorteio 80/20 (37 × 47, 23/12)
  const p47 = await newPage();
  await p47.goto(`${BASE}/oferta/?${UTM}`);
  await p47.waitForSelector('.price .cta');
  const def = await p47.evaluate(async () => {
    sessionStorage.setItem('eb_ck', 'cakto');
    const cfg = await import('/assets/js/config.js');
    const ab = await import('/assets/js/ab.js');
    const ck = await import('/assets/js/checkout.js');
    return { arm: ab.getArm(), front: ab.price('front'), up: ab.price('acelerador'), down: ab.price('barriga'), url: ck.buildCheckoutUrl('front', {}), offer: cfg.CONFIG.checkout.links.cakto.front['37'],
      inst: document.querySelector('.price [data-inst="front"]')?.textContent, now: document.querySelector('.price .now')?.textContent };
  });
  ok(def.arm === '37' && def.front === 37 && def.up === 67 && def.down === 67, `braço padrão 37: front R$${def.front}, Sob Medida R$${def.up}, Barriga R$${def.down}`);
  ok(def.offer === '6qqyuyb' && def.url.startsWith('https://pay.cakto.com.br/6qqyuyb?'), 'CTA do braço 37 aponta para a oferta R$37 da Cakto (6qqyuyb)');
  ok(/R\$\s*37(,00)?\b/.test(def.now) && /até 8x de R\$\s*5,47/.test(def.inst), `bloco de preço: R$ 37,00 e "até 8x de R$ 5,47" (${def.now} · ${def.inst})`);
  // braço 47 (teste 80/20 de 23/12): fica no 47 (sticky), R$ 47 em até 11x de R$ 5,24, checkout próprio (z3eh8ft no checkout 1532179, banner de R$ 47)
  const ctx47 = p47.context();
  await ctx47.addInitScript(() => { try { localStorage.setItem('eb_arm', JSON.stringify('47')); } catch (e) {} });
  const p47b = await ctx47.newPage();
  await p47b.goto(`${BASE}/oferta/?${UTM}`);
  await p47b.waitForSelector('.price .cta');
  const b47 = await p47b.evaluate(async () => {
    sessionStorage.setItem('eb_ck', 'cakto');
    const ab = await import('/assets/js/ab.js'); const ck = await import('/assets/js/checkout.js');
    return { arm: ab.getArm(), front: ab.price('front'), url: ck.buildCheckoutUrl('front', {}), metade: ck.buildCheckoutUrl('front', { coupon: 'METADE' }),
      inst: document.querySelector('.price [data-inst="front"]')?.textContent, now: document.querySelector('.price .now')?.textContent };
  });
  ok(b47.arm === '47' && b47.front === 47, `braço 47 gravado no aparelho fica no 47 (R$${b47.front})`);
  ok(b47.url.startsWith('https://pay.cakto.com.br/z3eh8ft_1532179?') && new URL(b47.metade).searchParams.get('coupon') === 'METADE',
     'CTA do braço 47 abre o checkout de R$ 47 (z3eh8ft_1532179), com METADE quando pedido');
  ok(/R\$\s*47(,00)?\b/.test(b47.now) && /até 11x de R\$\s*5,24/.test(b47.inst), `bloco de preço do 47: R$ 47,00 e "até 11x de R$ 5,24" (${b47.now} · ${b47.inst})`);
  await p47b.close();
  await p47.close();
  // hash do WhatsApp (user_data.ph) não pode vazar p/ PostHog/GTM
  await p.evaluate(async () => {
    const t = await import('/assets/js/track.js');
    t.track('lead', { user_data: { ph: ['abc123hash'] }, source: 'teste' });
  });
  const ob = await outbox(p);
  ok(!JSON.stringify(ob.filter(o => o.dest === 'posthog' || o.dest === 'gtm')).includes('abc123hash'), 'hash do telefone não vai pra PostHog nem GTM');
  ok(JSON.stringify(ob.filter(o => o.dest === 'capi_n8n')).includes('abc123hash'), 'hash do telefone vai pro CAPI (via n8n)');
  ok(p.errors.length === 0, 'sem erro de JS no cenário 8' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();
}

/* chat de upsell com platform cakto: botão 1-clique só quando há oferta própria (R$ 67 / R$ 33,50) e fallback de 5 s */
async function scenarioUpsellCakto() {
  console.log('\n— Cenário 9: chat de upsell com a Cakto');
  const p = await newPage();
  await p.goto(`${BASE}/upsell/?ck=cakto&speed=40&email=teste%40exemplo.com`);
  const btn = await chatAteOferta(p);
  ok(await p.$eval('.chat-actions', e => e.querySelector('cakto-upsell-accept')?.getAttribute('offer-id') === '46iuyhf'), 'oferta R$ 67 (46iuyhf) vira botão 1-clique da Cakto no chat');
  /* script da Cakto não carrega no teste (rede bloqueada) → em 5 s volta o botão normal de checkout, sem deixar a venda parada */
  await p.waitForSelector('.chat-actions button:has-text("Quero o Bumbum Sob Medida")', { timeout: 12000 });
  ok(await p.$eval('.chat-actions', e => !e.querySelector('cakto-upsell-accept')), 'sem o script da Cakto em 5 s o botão normal de checkout assume (fallback)');
  const [nav] = await Promise.all([p.waitForURL(/pay\.cakto\.com\.br\/46iuyhf/, { timeout: 8000 }).then(() => true).catch(() => false), btn("Quero o Bumbum Sob Medida").click({ force: true })]);
  ok(nav && p.url().includes('email=teste%40exemplo.com'), 'checkout da oferta R$ 67 (pay.cakto.com.br/46iuyhf) abre com o e-mail do ?email= pré-preenchido');
  await p.context().close();
}

/* Pix na tela: quem pagou o front no Pix vê o QR no chat; PicPay/outros vão pro checkout; cartão segue o 1-clique */
async function scenarioPixChat() {
  console.log('\n— Cenário 9b: Pix na tela do chat de upsell');
  let p = await newPage();
  await p.goto(`${BASE}/upsell/?ck=cakto&speed=40&email=pix%40teste.com`);
  let btn = await chatAteOferta(p);
  ok(await p.$eval('.chat-actions', e => !e.querySelector('cakto-upsell-accept')), 'quem pagou o front no Pix NÃO vê o botão 1-clique (vê o botão de Pix)');
  await btn('Quero o Bumbum Sob Medida').click({ force: true });
  await p.waitForSelector('.pix-card .pix-qr svg', { timeout: 10000 });
  ok(await p.$eval('.pix-qr svg', e => e.querySelectorAll('path')[0].getAttribute('d').length > 500), 'QR Code do Pix desenhado no chat (SVG local)');
  ok((await p.textContent('.pix-card')).includes('R$') && (await p.textContent('.pix-card')).includes('67'), 'cartão do Pix mostra o valor R$ 67');
  ok(await p.locator('.chat-actions button', { hasText: 'Copiar código Pix' }).count() === 1, 'botão "Copiar código Pix" disponível');
  ok(await p.locator('.chat-actions button', { hasText: 'Prefiro pagar no checkout' }).count() === 1, 'saída pro checkout normal continua disponível');
  await p.waitForURL(/\/obrigado\//, { timeout: 20000 });
  ok(p.url().includes('/obrigado/') && (await p.getAttribute('#open-app', 'href')).includes('pix%40teste.com'), 'Pix pago (conferido pelo n8n) → /obrigado/ com o e-mail');
  { const ev = await events(p); ok(ev.some(e => e.name === 'upsell_botao' && e.props.rota === 'pix_na_tela' && e.props.metodo_front === 'pix') && ev.some(e => e.name === 'upsell_pix_pago' && typeof e.props.seg_ate_pagar === 'number'), 'Pix na tela: rota registrada e tempo até pagar'); }
  await p.context().close();

  globalThis.__pixPolls = 0;
  p = await newPage();
  await p.goto(`${BASE}/upsell/?ck=cakto&speed=40&email=pixfalha%40teste.com`);
  btn = await chatAteOferta(p);
  const [nav] = await Promise.all([p.waitForURL(/pay\.cakto\.com\.br\/46iuyhf/, { timeout: 12000 }).then(() => true).catch(() => false), btn('Quero o Bumbum Sob Medida').click({ force: true })]);
  ok(nav, 'cobrança Pix recusada pela Cakto → cai no checkout normal (a venda não para)');
  await p.context().close();

  p = await newPage();
  await p.goto(`${BASE}/upsell/?ck=cakto&speed=40&email=outro%40teste.com`);
  btn = await chatAteOferta(p);
  ok(await p.$eval('.chat-actions', e => !e.querySelector('cakto-upsell-accept') && !!e.querySelector('button.primary')), 'PicPay/outros: sem 1-clique, botão de checkout normal');
  await p.context().close();

  p = await newPage();
  await p.goto(`${BASE}/upsell/?ck=cakto&speed=40&email=cartao%40teste.com`);
  await chatAteOferta(p);
  ok(await p.$eval('.chat-actions', e => e.querySelector('cakto-upsell-accept')?.getAttribute('offer-id') === '46iuyhf'), 'quem pagou no cartão segue o 1-clique da Cakto');
  ok(p.errors.length === 0, 'sem erro de JS no Pix na tela' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();

  /* A Cakto abre o upsell SEM e-mail na URL: o chat acha a compra pelo visitor_id (n8n devolve o e-mail) — bug do teste real */
  const comVid = async vid => { const q = await newPage(); await q.goto(`${BASE}/`); await q.evaluate(v => { localStorage.removeItem('eb_email'); localStorage.setItem('eb_vid', v); document.cookie = 'eb_vid=' + v + '; path=/'; }, vid); return q; };
  /* E-mail ANTIGO guardado no aparelho (compra de outro dia, outro e-mail) — bug do teste real de 15/12: o chat mandava só o e-mail
     velho, o n8n não achava front recente e o upsell caía no checkout da Cakto. Agora vai o visitor_id junto e vale a compra nova. */
  p = await comVid('vid-pix-teste');
  await p.evaluate(() => localStorage.setItem('eb_email', JSON.stringify('velho@teste.com')));
  await p.goto(`${BASE}/upsell/?ck=cakto&speed=40`);
  btn = await chatAteOferta(p);
  ok(await p.$eval('.chat-actions', e => !e.querySelector('cakto-upsell-accept')), 'e-mail antigo no aparelho: acha o Pix pelo visitor_id e NÃO mostra o 1-clique');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('eb_email') || 'null')) === 'pix@teste.com', 'e-mail antigo é trocado pelo da compra nova (eb_email)');
  await btn('Quero o Bumbum Sob Medida').click({ force: true });
  await p.waitForSelector('.pix-card .pix-qr svg', { timeout: 10000 });
  ok((await p.textContent('.pix-card')).includes('67'), 'e-mail antigo no aparelho: QR do upsell (R$ 67) aparece no chat');
  ok(p.errors.length === 0, 'sem erro de JS (e-mail antigo)' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();

  globalThis.__pixPolls = 0; globalThis.__soDownsellPaga = true;
  p = await comVid('vid-pix-teste');
  await p.goto(`${BASE}/upsell/?ck=cakto&speed=40`);
  btn = await chatAteOferta(p);
  ok(await p.$eval('.chat-actions', e => !e.querySelector('cakto-upsell-accept')), 'sem e-mail na URL: acha o Pix pelo visitor_id e NÃO mostra o 1-clique');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('eb_email') || 'null')) === 'pix@teste.com', 'e-mail devolvido pelo n8n fica guardado (eb_email)');
  await btn('Quero o Bumbum Sob Medida').click({ force: true });
  await p.waitForSelector('.pix-card .pix-qr svg', { timeout: 10000 });
  ok((await p.textContent('.pix-card')).includes('67'), 'sem e-mail na URL: QR do upsell (R$ 67) aparece no chat');
  await btn('Agora não').click({ force: true });                    // sai do Pix do upsell sem pagar → vai pro downsell
  await p.waitForSelector('.oferta-card', { timeout: 40000 });
  await p.waitForSelector('.chat-actions button:has-text("Quero o Bumbum Sob Medida")', { timeout: 40000 });
  ok(await p.$eval('.chat-actions', e => !e.querySelector('cakto-upsell-accept')), 'downsell também fica no Pix (não cai no 1-clique/checkout da Cakto)');
  await btn('Quero o Bumbum Sob Medida').click({ force: true });
  await p.waitForFunction(() => document.querySelectorAll('.pix-card .pix-qr svg').length >= 2, null, { timeout: 10000 });   // o cartão do upsell continua na conversa
  ok((await p.locator('.pix-card').last().textContent()).includes('33,50'), 'QR do downsell (R$ 33,50) aparece depois do "Agora não"');
  await p.waitForURL(/\/obrigado\//, { timeout: 20000 });
  ok(p.url().includes('/obrigado/') && !p.url().includes('pix%40') && (await p.getAttribute('#open-app', 'href')).includes('pix%40teste.com'), 'downsell pago → /obrigado/ com o e-mail resolvido, fora do endereço');
  globalThis.__soDownsellPaga = false;
  ok(p.errors.length === 0, 'sem erro de JS (Pix sem e-mail na URL)' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();

  /* cartão sem e-mail na URL: segue o 1-clique; voltando do checkout (bfcache) o botão não fica preso em "processando" */
  p = await comVid('vid-cartao-teste');
  await p.goto(`${BASE}/upsell/?ck=cakto&speed=40`);
  await chatAteOferta(p);
  const pageshow = () => p.evaluate(() => window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })));
  ok(await p.$eval('.chat-actions', e => e.querySelector('cakto-upsell-accept')?.getAttribute('offer-id') === '46iuyhf'), 'cartão sem e-mail na URL: segue o 1-clique');
  const velha = await p.$eval('.chat-actions cakto-upsell-buttons', e => (e.dataset.t = 'velha', 1));
  await pageshow();
  ok(await p.$eval('.chat-actions', e => !!e.querySelector('cakto-upsell-accept') && !e.querySelector('[data-t="velha"]')), 'voltou do cache sem ter clicado: botão 1-clique recriado do zero');
  await p.locator('.chat-actions cakto-upsell-accept').click({ force: true });
  await pageshow();
  ok(await p.$eval('.chat-actions', e => !e.querySelector('cakto-upsell-accept') && !!e.querySelector('button.primary')), 'clicou no 1-clique e voltou do checkout: troca por botão normal (nada de "processando" eterno)');
  await p.context().close();
}

/* App no computador (≥ 1024 px): menu lateral à esquerda, conteúdo largo em grade; no celular continua a barra de baixo */
async function scenarioAppDesktop() {
  console.log('\n— Cenário 12: app responsivo no computador');
  const entra = async (p) => { await p.goto(`${BASE}/`); await p.evaluate(() => { localStorage.setItem('eb_onb', JSON.stringify({ done: 1 })); localStorage.setItem('eb_welcome', '1'); }); await p.goto(`${BASE}/app/?email=ok%40teste.com`); await p.waitForSelector('.hero', { timeout: 15000 }); };
  let p = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await entra(p);
  const tb = await p.locator('#tabbar').boundingBox();
  ok(tb.x === 0 && tb.width > 240 && tb.width < 280 && tb.height >= 880, 'desktop: menu lateral fixo à esquerda (~256 px, altura da tela)');
  ok(await p.$eval('.side-brand', e => getComputedStyle(e).display !== 'none'), 'desktop: logo no topo do menu lateral');
  const vw = await p.locator('#view').boundingBox();
  ok(vw.x >= 256 && vw.width > 700, 'desktop: conteúdo ao lado do menu e mais largo que a coluna do celular');
  ok(await p.$eval('#view', e => getComputedStyle(e).display === 'grid' && e.dataset.view === 'hoje'), 'desktop: Home em grade');
  ok(await p.$eval('.hero', e => getComputedStyle(e).display === 'grid'), 'desktop: cartão do dia com vídeo ao lado do texto');
  await p.locator('#tabbar button[data-tab="treinos"]').click();
  await p.waitForSelector('.dia-card');
  const [a, b2] = await p.$$eval('.dia-card', els => els.slice(0, 2).map(e => e.getBoundingClientRect().top));
  ok(Math.abs(a - b2) < 2, 'desktop: Treinos mostra 2 dias lado a lado');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'desktop: sem rolagem horizontal');
  ok(p.errors.length === 0, 'sem erro de JS no app desktop' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();
  p = await newPage();
  await entra(p);
  const m = await p.locator('#tabbar').boundingBox();
  const vh = await p.evaluate(() => window.innerHeight);
  ok(m.x === 0 && m.width >= 380 && Math.abs(m.y + m.height - vh) < 2 && m.height < 120, 'celular: barra de baixo continua (sem menu lateral)');
  ok(await p.$eval('.side-brand', e => getComputedStyle(e).display === 'none'), 'celular: logo do menu lateral escondido');
  await p.context().close();
}

/* ---------------- Cenário 4 ---------------- */
async function scenarioDor() {
  console.log('\n— Cenário 4: frases do resultado seguem a dor marcada no quiz');
  const p = await newPage();
  await p.goto(`${BASE}/`);
  await p.evaluate(() => localStorage.setItem('eb_quiz', JSON.stringify({ nome: 'Ana', r: { evita: ['luz', 'foto'], desejo: ['luz'], biquini: 'short' } })));
  await p.goto(`${BASE}/oferta/?reveal=1`);
  await p.waitForSelector('#prova-h');
  ok((await p.textContent('#prova-h')).includes('luz'), 'dor = luz → título da prova fala da luz');
  ok(await p.$$eval('.refs .ref-list li', l => l.length) === 8 && !(await p.$('.refs [data-pend="29"]')), 'oferta: 8 referências científicas no ar (sem molde pendente #29)');
  ok((await p.textContent('#pre-preco-provas h3')).includes('luz'), 'dor = luz → antes do preço fala da luz');
  const dor = await p.textContent('#dor');
  ok(dor.includes('luz') && dor.includes('foto de costas'), '2 maiores dores no topo (luz + foto)');
  ok((await p.textContent('#tl-21')).includes('acesa'), 'dia 21 da linha do tempo segue a dor');
  await p.context().close();
}

/* ---------------- Cenário 5 ---------------- */
async function scenarioApp() {
  console.log('\n— Cenário 5: app (login por e-mail, 5 abas, catálogo/combo, ritual guiado, comemoração)');
  const p = await newPage();
  await p.goto(`${BASE}/`);
  await p.evaluate(() => localStorage.setItem('eb_quiz', JSON.stringify({ nome: 'Bia', r: { evita: ['praia'], desejo: ['canga'], horas: '8+', escada: 'coxa', formato: 'achatado', acorda: '6-7' } })));
  await p.goto(`${BASE}/app/?email=ok%40teste.com`);
  await p.waitForSelector('.welcome, #start');
  ok(!(await p.$('#login')) && p.ext.some(x => x.e === 'ok@teste.com'), 'link com ?email= (fim do chat / obrigado) entra logado no app');
  ok(!/[?&]email=/.test(p.url()), 'e-mail sai da URL depois de entrar');
  await p.evaluate(() => { localStorage.removeItem('eb_session'); localStorage.removeItem('eb_ent'); localStorage.removeItem('eb_welcome'); });
  await p.goto(`${BASE}/app/?email=sem%40compra.com`);
  await p.waitForSelector('#login');
  ok((await p.inputValue('#login-mail')) === 'sem@compra.com', '?email= sem compra aprovada: cai no login com o e-mail preenchido');
  await p.goto(`${BASE}/app/?t=token-invalido&ck=mock`);
  await p.waitForSelector('#login');
  ok(!(await p.$('#start')), 'token inválido (n8n responde ok:false): app mostra o login, sem ritual');
  ok(!!(await p.$('#login-mail')) && !(await p.$('input[type="password"]')), 'login só com e-mail (sem senha)');
  await shot(p, '10-app-login');
  await p.fill('#login-mail', 'sem-arroba'); await p.click('#login-btn', { force: true });
  await p.waitForSelector('#login-msg.err');
  ok(!p.ext.some(x => x.e === 'sem-arroba'), 'e-mail inválido: avisa e não chama o n8n');
  await p.fill('#login-mail', 'nao@teste.com'); await p.click('#login-btn', { force: true });
  await p.waitForFunction(() => /compra aprovada/.test(document.querySelector('#login-msg')?.textContent || ''));
  ok(p.ext.some(x => x.path.endsWith('/eb-acesso') && x.e === 'nao@teste.com') && !(await p.$('#start')), 'e-mail sem compra aprovada: não entra');
  await p.fill('#login-mail', 'OK@teste.com'); await p.click('#login-btn', { force: true });
  await p.waitForSelector('.welcome');
  ok(p.ext.some(x => x.e === 'ok@teste.com'), 'login chama eb-acesso?e=<e-mail em minúsculas>');
  await shot(p, '11-app-boasvindas');
  await p.click('[data-next]', { force: true });
  await p.click('input[value="barriga"] + span', { force: true });
  await p.click('[data-next]', { force: true });
  await p.waitForSelector('#start');
  ok((await p.textContent('#view')).includes('Dia 1 de 21'), 'Home: treino do dia = Dia 1 de 21');
  ok((await p.$$('#tabbar button:not(.hidden)')).length === 5, 'barra com 5 abas: Home, Treinos, Bia, Protocolos e Perfil (Ofertas só aparece se houver itens em config.ofertasApp)');
  await shot(p, '12-app-home');

  /* revogação: o n8n passa a responder ok:false e o app tira o acesso na próxima validação */
  globalThis.__revogado = true;
  await p.evaluate(() => localStorage.setItem('eb_sync_at', '0'));
  await p.reload();
  await p.waitForSelector('#login');
  ok(!(await p.$('#start')), 'acesso revogado no n8n: app volta pro login');
  globalThis.__revogado = false;
  await p.fill('#login-mail', 'ok@teste.com'); await p.click('#login-btn', { force: true });
  await p.waitForSelector('#start');

  /* abas */
  await p.evaluate(() => { location.hash = 'treinos'; });
  await p.waitForSelector('.dia-card');
  ok((await p.$$('.dia-card')).length === 21 && (await p.textContent('#view')).includes('Semana 3'), 'Treinos: 21 dias em 3 semanas');
  await shot(p, '13-app-treinos');
  await p.evaluate(() => { location.hash = 'protocolos'; });
  await p.waitForSelector('.pcard');
  const proto = await p.textContent('#view');
  ok(proto.includes('Shot Ativa Bumbum') && /R\$\s*19,90\b/.test(proto) && proto.includes('Bloqueado'.toUpperCase()), 'Protocolos: não comprou → bloqueado com preço (Shot R$ 19,90)');
  ok(proto.includes('Bumbum Lisinho') && proto.includes('Bumbum na Cadeira') && /R\$\s*37\b/.test(proto) && /R\$\s*27\b/.test(proto) && !/R\$\s*47\b/.test(proto), 'Protocolos: Lisinho (R$ 37) e Cadeira (R$ 27) no catálogo, sem o preço antigo');
  ok((await p.$$('.combo-orange')).length === 1 && /97/.test(proto) && /237,80/.test(await p.textContent('.combo-orange')) && (await p.textContent('.combo-orange')).includes('Sob Medida, Barriga, Shot, Lisinho, Cadeira e Protocolo Véspera'), 'Protocolos: cartão do combo (6 programas, de R$ 237,80 por R$ 97)');
  ok(await p.evaluate(() => { const c = document.querySelector('#view .combo-orange'), f = document.querySelector('#view .pcard'); return !!c && !!f && !!(c.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'Protocolos: kit "recomendado pra você" vem antes dos protocolos');
  ok(/Protocolo Véspera/.test(proto) && (await p.$$('a.pcard[href="#oferta/vespera"] .st.lock')).length === 1 && (await p.$$('a[href="#bonus/vespera"]')).length === 0, 'comprou fora de época: Protocolo Véspera bloqueado no catálogo (R$ 19,90), fora dos bônus do ritual');
  await p.evaluate(() => { location.hash = 'vespera'; });
  await p.waitForSelector('[data-checkout="vespera"]', { state: 'attached' });
  ok(/R\$\s*19,90\b/.test(await p.textContent('#view')) && (await p.$$('.card.step')).length === 0, '#vespera sem o bônus: vira oferta de R$ 19,90 (conteúdo fechado)');
  await p.evaluate(() => { location.hash = 'bonus'; });
  await p.waitForSelector('.tile');
  ok(!(await p.textContent('#view')).includes('Véspera'), 'aba Bônus do ritual não lista o Protocolo Véspera');
  await p.evaluate(() => { location.hash = 'protocolos'; });
  await p.waitForSelector('.pcard');
  await shot(p, '14-app-protocolos');
  await p.evaluate(() => { location.hash = 'oferta/acelerador'; });
  await p.waitForSelector('.combo-box');
  ok(/97/.test(await p.textContent('.combo-box')) && (await p.$$('[data-checkout="combo"]')).length === 1 && (await p.$$('[data-checkout="acelerador"]')).length === 1, 'tocar em comprar abre o combo R$ 97 com a opção "só este"');
  ok((await p.$$('.combo-box .combo-list li')).length === 6 && /LEVE OS 6/.test(await p.textContent('.combo-box')), 'kit lista os 6 programas (com o Protocolo Véspera)');
  await shot(p, '15-app-combo');
  await p.evaluate(() => sessionStorage.setItem('eb_ck', 'mock'));   // o app não lê ?ck=: no teste o checkout simulado vem da sessão
  await p.click('[data-checkout="combo"]');
  await p.waitForURL(/checkout-mock\/\?.*p=combo/, { waitUntil: 'commit', timeout: 10000 }).catch(() => {});
  ok(/checkout-mock\/\?.*p=combo/.test(p.url()), 'botão do combo vai pro checkout do combo');
  await p.goto(`${BASE}/app/#perfil`);
  await p.waitForSelector('#pf-save');
  ok((await p.textContent('#view')).includes('Suas conquistas'), 'Perfil: conquistas');
  await shot(p, '16-app-perfil');

  /* player: abertura → confirmar saída → ritual inteiro → comemoração */
  await p.goto(`${BASE}/app/?speed=60#hoje`);
  await p.waitForSelector('#start');
  await p.click('#start', { force: true });
  await p.waitForSelector('.rp-intro');
  ok((await p.$$('.pi-list li')).length === 9 && (await p.$$('.pose-svg')).length === 0, 'abertura do ritual lista os 9 movimentos (sem boneco palito)');
  await shot(p, '17-app-intro');
  await p.click('[data-go]', { force: true });
  await p.waitForSelector('.rp-pct');
  await p.click('.rp-x', { force: true });
  await p.waitForSelector('.rp-confirm');
  ok((await p.textContent('.rp-confirm')).includes('não conta'), 'sair do ritual pede confirmação ("o dia não conta como concluído")');
  await shot(p, '18-app-sair');
  await p.click('[data-stay]', { force: true });
  await p.waitForSelector('.celebra', { timeout: 40000 });
  const ev = await events(p);
  ok(ev.filter(e => e.name === 'ritual_step').length === 9, 'player passa pelos 9 movimentos');
  ok((await p.textContent('.celebra')).includes('1/21'), 'comemoração: dia 1 de 21 concluído');
  ok(await p.evaluate(() => !!JSON.parse(localStorage.getItem('eb_prog'))['ritual:1']), 'fim do ritual grava o dia 1 em eb_prog');
  await shot(p, '19-app-comemoracao');
  await p.click('[data-close]', { force: true });
  ok((await p.textContent('#day-pill')).includes('Dia 2 de 21'), 'dia de hoje = primeiro não concluído (Dia 2 de 21)');

  /* ficha de garantia: só aparece a partir do dia seguinte ao 1º acesso, abre sozinha uma vez e some depois de enviada */
  await p.goto(`${BASE}/app/#hoje`);
  await p.waitForSelector('#start');
  ok((await p.$$('.ficha-card')).length === 0, 'ficha de garantia não aparece no dia do 1º acesso');
  await p.evaluate(() => { const d = new Date(Date.now() - 86400000); localStorage.setItem('eb_ficha_first', JSON.stringify([d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'))); });
  await p.reload();
  await p.waitForSelector('.ficha-card');
  await p.waitForSelector('.modal.ficha', { timeout: 6000 });
  ok(true, 'dia seguinte: cartão "Ficha de garantia" na Home e a ficha abre sozinha (1 vez)');
  ok((await p.textContent('.modal.ficha')).includes('O que fez você escolher o Efeito Biquíni?'), 'ficha com as perguntas de motivo, quase desistiu e produto ideal');
  await shot(p, '19b-app-ficha');
  await p.click('#ficha-send');
  ok(!(await p.$eval('#ficha-msg', e => e.classList.contains('hidden'))), 'ficha incompleta: avisa e não envia');
  await p.fill('#f-idade', '34');
  await p.check('input[name="sexo"][value="Feminino"]', { force: true });
  await p.fill('#f-motivo', 'Quero o bumbum mais cheio.');
  await p.fill('#f-quase', 'O preço.');
  await p.fill('#f-ideal', 'Algo que caiba na minha rotina.');
  await p.click('#ficha-send');
  await p.waitForSelector('.ficha-ok');
  ok((await p.textContent('.ficha-ok')).includes('Ficha recebida'), 'ficha enviada: "Ficha recebida!"');
  ok((await outbox(p)).some(o => o.dest === 'ficha' && o.payload.email === 'ok@teste.com' && o.payload.idade === 34), 'ficha vai pro n8n com o e-mail da compra');
  ok(!JSON.stringify((await events(p)).filter(e => e.name === 'ficha_submit')).includes('bumbum mais cheio'), 'texto livre da ficha não vai pro analytics (só pro n8n)');
  await p.click('.ficha-ok [data-fechar]');
  await p.reload(); await p.waitForSelector('#start');
  ok((await p.$$('.ficha-card')).length === 0, 'depois de enviada a ficha não volta');

  /* só o Sob Medida liberado: faltam 5 (R$ 170,80 > kit R$ 97) → o kit aparece */
  await liberar(p, 'acelerador');
  await p.goto(`${BASE}/app/#protocolos`);
  await p.waitForSelector('.pcard');
  ok((await p.$$('.combo-orange')).length === 1 && /5 programas que faltam/.test(await p.textContent('.combo-orange')), 'quem já tem o Sob Medida vê o kit com os 5 que faltam');
  /* Sob Medida + Barriga + Lisinho: faltam Shot + Cadeira + Véspera (R$ 66,80 < kit R$ 97) → nada de kit, só os avulsos */
  for (const pr of ['barriga', 'lisinho']) await liberar(p, pr);
  await p.goto(`${BASE}/app/#protocolos`); await p.reload();   // mesma URL: o goto não recarrega e o app não relê o que foi liberado
  await p.waitForSelector('.pcard');
  ok((await p.$$('.combo-orange')).length === 0 && !/economiza R\$\s*0\b/.test(await p.textContent('#view')), 'faltando só Shot + Cadeira + Véspera: sem kit (sairia mais caro que os avulsos)');
  await p.goto(`${BASE}/app/#oferta/cadeira`);
  await p.waitForSelector('.combo-box');
  ok((await p.$$('[data-checkout="combo"]')).length === 0 && (await p.$$('[data-checkout="cadeira"]')).length === 1, 'oferta da Cadeira sem kit: só o botão de comprar a Cadeira');
  await p.goto(`${BASE}/app/#oferta/combo`);
  await p.waitForSelector('#view');
  ok(p.url().includes('#protocolos'), '#oferta/combo sem vantagem volta pra Protocolos');

  /* compra liberada: os 6 programas */
  for (const pr of ['acelerador', 'barriga', 'cha', 'lisinho', 'cadeira', 'vespera']) await liberar(p, pr);
  await p.goto(`${BASE}/app/#protocolos`);
  await p.waitForSelector('.pcard');
  ok((await p.$$('.st.ok')).length >= 6 && (await p.$$('.combo-orange')).length === 0, 'comprou → "Desbloqueado" e o combo some');
  /* front reembolsado, mas Sob Medida/Barriga/Shot pagos: ritual (Home, Treinos, bônus) bloqueado e comprável; produtos seguem abertos */
  await p.evaluate(() => { const e = JSON.parse(localStorage.getItem('eb_ent')); delete e.products.front; localStorage.setItem('eb_ent', JSON.stringify(e)); });
  for (const h of ['hoje', 'treinos', 'bonus']) {
    await p.goto(`${BASE}/app/#${h}`);
    await p.waitForSelector('[data-checkout="front"]', { state: 'attached' });
    ok(/Ritual bloqueado/.test(await p.textContent('#view')) && (await p.$$('[data-start]')).length === 0, `sem o front: #${h} mostra "Ritual bloqueado" (sem treino) com opção de voltar ao ritual`);
  }
  await p.goto(`${BASE}/app/#protocolos`);
  await p.waitForSelector('.pcard');
  ok((await p.$$('a.promo[href="#hoje"]')).length === 1 && (await p.$$('[href^="#bonus/"]')).length === 0, 'sem o front: Protocolos mostra "Ritual bloqueado" e esconde os bônus do ritual');
  ok((await p.$$('#view .pcard[data-prod="acelerador"] .st.ok')).length === 1, 'Protocolos lista o Bumbum Sob Medida como desbloqueado (categoria Plano)');
  await p.goto(`${BASE}/app/#hoje`);
  await p.waitForSelector('[data-checkout="front"]', { state: 'attached' });
  ok((await p.$$('#view .pcard[data-prod="acelerador"]')).length === 1 && (await p.$$('#view .combo-list')).length === 0, 'tela "Ritual bloqueado" mostra o Sob Medida como cartão de acesso (visual dos Protocolos)');
  await p.goto(`${BASE}/app/#plano`);
  await p.waitForSelector('.plano-card, #curto, .subtabs', { state: 'attached' });
  ok((await p.textContent('#view')).includes('Bumbum Sob Medida') && !/Ritual bloqueado/.test(await p.textContent('#view')), 'sem o front: o Sob Medida (produto pago à parte) continua aberto');
  await liberar(p, 'front');
  await p.goto(`${BASE}/app/?dia=4#prato`);
  await p.waitForSelector('.plano-card, #curto');
  ok(p.url().includes('#plano') && (await p.textContent('#view')).includes('Bumbum Sob Medida'), '#prato (link antigo) leva ao Bumbum Sob Medida');
  ok(!/card[áa]pio|84 refei|palma|punho|enche o bumbum/i.test(await p.textContent('body')), 'sem cardápio, porções ou "enche o bumbum" no app');
  await p.goto(`${BASE}/app/#plano/receitas`);
  await p.waitForSelector('.rec-card');
  ok((await p.$$('.rec-card')).length === 10, 'Receitas: 10 receitas');
  await p.goto(`${BASE}/app/#plano/receitas/crepioca`); await p.waitForSelector('[data-rec-lista]');
  await p.click('[data-rec-lista]');
  await p.goto(`${BASE}/app/#plano/receitas/lista`); await p.waitForSelector('.ck.item');
  ok((await p.$$('.ck.item')).length === 4, 'Receitas: "pôr na minha lista" monta a lista de mercado (4 ingredientes da crepioca)');
  await p.goto(`${BASE}/app/#plano/lupa`); await p.waitForSelector('#lupa-v');
  ok((await p.$$('[data-lupa-clip]')).length === 6 && (await p.$$('#duv-lista details')).length >= 30, 'Lupa: 6 movimentos e tira-dúvidas');
  await p.goto(`${BASE}/app/#plano/audio`); await p.waitForSelector('audio');
  ok((await p.$$('audio')).length === 2 && (await p.request.get(`${BASE}/assets/audio/ritual-longo/ritual-7min.mp3`)).status() === 200, 'Ritual em Áudio: 7 e 3 min (arquivos existem)');
  await p.goto(`${BASE}/app/#plano/constancia`); await p.waitForSelector('.ck');
  ok((await p.textContent('#view')).includes('5 escudos'), 'Anti-Desistência: 5 escudos (2 + 3)');
  await p.goto(`${BASE}/app/#plano/diario`); await p.waitForSelector('#dia-file', { state: 'attached' });
  ok((await p.textContent('#view')).includes('só neste aparelho'), 'Diário avisa que fotos ficam só no aparelho');
  await p.goto(`${BASE}/app/#barriga/termometro`); await p.waitForSelector('[data-termo]');
  await p.click('[data-termo="n|4"]'); await p.waitForTimeout(150);
  ok((await p.$$('.nivel.on')).length === 1, 'Termômetro do Inchaço registra o nível do dia');
  await p.goto(`${BASE}/app/#barriga/respirar`); await p.waitForSelector('#resp-go');
  ok((await p.textContent('.resp')).includes('Grávida') && !(await p.textContent('.resp')).includes('puxa o umbigo'), 'Respiração guiada leva os alertas e não usa mais o vácuo abdominal');
  await p.goto(`${BASE}/app/#cha/chas`);
  await p.waitForSelector('.chacard', { state: 'attached' });
  { const t = await p.textContent('#view'), velhos = t.match(/hibisco|cavalinha|carqueja|dente-de-le/i);
    ok((await p.$$('.chacard')).length === 7 && !t.includes('⚠️') && (await p.$$('#view .card.alerta')).length === 0 && t.includes('Grávida, amamentando ou com remédio contínuo') && !velhos && !/desentope|limpar/i.test(t),
      `Chás: 7 chás leves, sem caixa de alerta, 1 linha discreta${velhos ? ` (achou: ${velhos[0]})` : ''}`); }
  await p.goto(`${BASE}/app/#cha/receitas`);
  await p.waitForSelector('.cha-receita', { state: 'attached' });
  ok((await p.$$('.cha-receita')).length === 7 && (await p.$$('.cha-receita [data-infusao]')).length === 7 && (await p.$$('.cha-receita ol.passos li')).length >= 28 && !/desentope|limpar/i.test(await p.textContent('#view')), 'Chás: aba Receitas com 7 receitas (ingredientes, passo a passo, timer)');
  ok(!(await p.textContent('#view')).includes('⚠️'), 'Chás: receitas sem aviso ⚠️');
  await p.click('#rc-camomila summary'); await p.click('#rc-camomila [data-infusao]');
  ok(/Infusão: \d+:\d\d/.test(await p.textContent('#rc-camomila .coz-timer')), 'Receita da camomila: timer de infusão inicia');
  await p.goto(`${BASE}/app/#barriga`);
  await p.waitForSelector('.ck.hab');
  ok((await p.$$('.ck.hab')).length === 8, 'Barriga: checklist de 8 hábitos');
  /* Bumbum na Cadeira e Bumbum Lisinho */
  await p.goto(`${BASE}/app/#cadeira`);
  await p.waitForSelector('.ck.hab');
  ok((await p.$$('.ck.hab')).length === 5 && (await p.$$('[data-cad-lem]')).length === 2, 'Cadeira: 5 pausas no checklist de hoje e lembrete 60/90 min');
  await p.click('.ck.hab input'); await p.goto(`${BASE}/app/#hoje`); await p.waitForSelector('#view .dark-card');
  ok(/1 de 5 pausas hoje/.test(await p.textContent('#view')), 'Home: cartão da Cadeira conta as pausas do dia');
  await p.goto(`${BASE}/app/#cadeira/pausas`); await p.waitForSelector('.step .bimg');
  ok((await p.$$('#view .step')).length === 5 && (await p.$$('#view .step img.bimg')).length === 5 && (await p.textContent('#view')).includes('Grávida'), 'Cadeira: 5 pausas com imagem e alertas');
  ok((await Promise.all([1, 2, 3, 4, 5].map(i => p.request.get(`${BASE}/assets/img/cadeira/p${i}.webp`).then(r => r.status())))).every(x => x === 200), 'imagens das 5 pausas existem');
  await p.goto(`${BASE}/app/#lisinho`); await p.waitForSelector('.ck.hab');
  ok((await p.$$('.ck.hab')).length >= 2 && (await p.textContent('#view')).includes('dermatologista'), 'Lisinho: checklist do dia e alerta do dermatologista');
  await p.goto(`${BASE}/app/#lisinho/passos`); await p.waitForSelector('.step .bimg');
  { const n = (await p.$$('#view .step')).length, m = (await p.textContent('#view')).match(/.{0,30}(some a celulite|elimina|\bcura)/i);
    ok(n === 4 && !m, `Lisinho: 4 passos, sem promessa de tratamento${n !== 4 || m ? ` (passos: ${n}; achou: ${m && m[0]})` : ''}`);
    const ag = (await p.textContent('#view')).match(/escova seca|açúcar|café|ureia/i);
    ok(!ag && (await p.textContent('#view')).includes('aveia'), `Lisinho: só cuidado suave (aveia, sem escova/açúcar/café)${ag ? ` (achou: ${ag[0]})` : ''}`); }
  await p.goto(`${BASE}/app/#lisinho/semana`); await p.waitForSelector('.step');
  ok((await p.$$('#view .step')).length === 7, 'Lisinho: semana de 7 dias');
  ok(!/card[áa]pio/i.test(await p.textContent('#view')), 'Barriga sem cardápio');

  let txt = '';
  for (const h of ['hoje', 'treinos', 'protocolos', 'prato', 'bonus', 'bonus/pose', 'barriga', 'perfil']) {
    await p.goto(`${BASE}/app/#${h}`); await p.waitForTimeout(150);
    txt += await p.textContent('body');
  }
  ok(!/m[ée]dic|procure um profissional|sentiu dor/i.test(txt), 'app sem aviso médico genérico');
  ok(p.errors.length === 0, 'sem erro de JS no cenário 5' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();
}

/* ---------------- Cenário 7: popup 50% só em 2 casos (voltar, 60 s parado com a VSL parada) + sem rodapé ---------------- */
async function scenarioSaida() {
  console.log('\n— Cenário 7: popup 50% só por voltar/parado, e sem rodapé');
  let p = await newPage();
  await p.goto(`${BASE}/oferta/?fast=1`);
  const popOn = () => p.$eval('#exit-pop', e => !e.classList.contains('hidden'));
  /* sinais que NÃO abrem mais: trocar de aba, mouse no topo, rolar rápido pra cima */
  await p.evaluate(() => {
    const vis = v => { Object.defineProperty(document, 'visibilityState', { get: () => v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
    vis('hidden'); vis('visible');
    document.dispatchEvent(new MouseEvent('mouseout', { clientY: -1, bubbles: true }));
    window.scrollTo(0, 1600);
  });
  await p.waitForTimeout(90);
  await p.evaluate(() => window.scrollTo(0, 1000));
  await p.waitForTimeout(400);
  ok(!(await popOn()), 'aba / mouse no topo / rolar pra cima NÃO abrem o popup');
  /* assistindo à VSL não conta como parada: o relógio só corre com o vídeo pausado ou terminado.
     ?fast usa a simulação do player (89 s a 20x ≈ 4,5 s), sem <video>. */
  const tocando = () => p.$eval('#pl .mock-player', e => e.classList.contains('playing'));
  ok(await tocando(), 'VSL 2 tocando sozinha na oferta');
  await p.waitForTimeout(1900);                                // > 1,5 s sem tocar em nada, mas com o vídeo rodando
  ok(await tocando() && !(await popOn()), 'VSL tocando + sem interação → popup NÃO abre no meio do vídeo');
  await p.$eval('#pl .mock-player', e => e.click());           // pausou → 60 s (?fast: 1,5 s) contam a partir daqui
  ok(!(await tocando()), 'VSL pausada');
  await p.waitForTimeout(700);
  ok(!(await popOn()), 'logo depois de pausar ainda não abre (o relógio recomeça na pausa)');
  await p.waitForTimeout(1900);
  ok(await popOn() && (await p.textContent('#exit-yes')).includes('50%'), 'parado (sem interação, vídeo pausado) → popup de 50%');
  const ev = await events(p);
  ok(ev.some(e => e.name === 'exit_signal' && e.props.kind === 'idle') && !ev.some(e => e.name === 'exit_signal' && ['tab', 'scroll', 'mouse'].includes(e.props.kind)), 'exit_signal rastreado como idle (e nenhum tab/scroll/mouse)');
  ok(ev.filter(e => e.name === 'exit_offer_view').length === 1, 'popup abriu uma vez só');
  await p.click('#exit-yes');
  ok((await events(p)).some(e => e.name === 'exit_offer_click' && e.props.coupon === 'METADE'), 'clicou no 50% → exit_offer_click com cupom METADE');
  ok(p.errors.length === 0, 'sem erro de JS' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();

  /* Chrome Android só respeita entrada de histórico criada com ativação: rolar não conta, tocar conta */
  p = await newPage();
  await p.goto(`${BASE}/oferta/`);
  const h0 = await p.evaluate(() => history.length);
  await p.evaluate(() => window.scrollTo(0, 800));
  await p.waitForTimeout(300);
  ok(await p.evaluate(() => history.length) === h0, 'rolar sem tocar não empilha a entrada do voltar (não conta como ativação no Chrome)');
  await p.tap('h1');
  await p.waitForTimeout(200);
  ok(await p.evaluate(() => history.length) === h0 + 1, 'o 1º toque empilha a entrada do voltar (com ativação do usuário)');
  await p.context().close();

  p = await newPage();
  await p.goto(`${BASE}/oferta/?exit=1`);
  await p.waitForTimeout(300);
  ok((await p.textContent('#exit-yes')).includes('50%') && await p.$eval('#exit-pop', e => !e.classList.contains('hidden')), '?exit=1 abre o popup de 50% direto (revisão)');
  await p.context().close();

  /* ajustes do quiz: quem não treina pula o agachamento; formato vira 4 fotos; card da Carla abaixo do botão */
  p = await newPage();
  await p.goto(`${BASE}/`);
  const r = await p.evaluate(async () => {
    const m = await import('/assets/js/quiz-data.js');
    const by = id => m.SCREENS.find(x => x.id === id);
    return { treinaNao: ['agacha'].map(id => by(id).cond({ treina: 'nao' })), treinaSim: ['agacha'].map(id => by(id).cond({ treina: 'regular' })),
      treinaAntes: m.SCREENS.findIndex(x => x.id === 'treina') < m.SCREENS.findIndex(x => x.id === 'agacha'),
      formatoImgs: by('formato').options.filter(o => o[3]).length, carla: !!by('sozinha').below, espelho: !!by('espelho') };
  });
  ok(r.treinaNao.every(x => x === false) && r.treinaSim.every(x => x === true) && r.treinaAntes, 'pergunta "você treina?" vem antes; quem não treina pula o agachamento');
  ok(r.formatoImgs === 4, 'formato do bumbum: 4 opções com foto/ilustração');
  { const ix = await p.evaluate(async () => {
      const { indice } = await import('/assets/js/indice.js'); const all = [indice({})];
      for (const aperta of ['nada', 'coxa', 'demorou', 'fraco', undefined]) for (const horas of ['8+', '6-8', '4-6', '<4', undefined])
        for (const [treina, agacha, escada] of [['regular', 'coxa'], ['regular', 'joelho'], ['regular', 'naofaco'], ['regular', 'poucobumbum'], ['nao', undefined, 'coxa'], ['nao', undefined, 'nunca'], ['nao', undefined, 'igual'], ['nao', undefined, undefined]])
          for (const formato of ['semvolume', 'achatado', 'caido', 'quadrado', undefined]) all.push(indice({ aperta, horas, treina, agacha, escada, formato }));
      return { min: Math.min(...all.map(x => x.pct)), max: Math.max(...all.map(x => x.pct)), niveis: [...new Set(all.map(x => x.nivel))].sort() };
    });
    ok(ix.min > 80 && ix.max <= 97 && ix.niveis.join() === 'ALTO,MUITO ALTO', `Índice sempre acima de 80% em qualquer resposta (${ix.min}–${ix.max}%, níveis ${ix.niveis.join(' / ')})`); }
  ok(r.carla && !r.espelho, 'tela "não está sozinha" tem card de prova abaixo do botão; sem tela do espelho');
  { const c = await p.evaluate(async () => { const m = await import('/assets/js/config.js'); return { img: m.CONFIG.depoCarla.img, txt: !!m.CONFIG.depoCarla.texto }; });
    const q = await p.request.get(BASE + c.img); ok(c.txt && q.status() === 200 && (q.headers()['content-type'] || '').includes('image'), 'caso da Carla preenchido (foto + texto) e a imagem carrega'); }
  { const cp = await p.evaluate(async () => { const m = await import('/assets/js/config.js'); return m.CONFIG.coupons.metade.products; });
    ok(Array.isArray(cp) && cp.length === 1 && cp[0] === 'front', 'cupom METADE vale só no produto front (Cakto: nome de cupom único)'); }
  { const q = await p.request.get(`${BASE}/assets/vendor/mediapipe/vision_bundle.js`); ok(q.status() === 404 || !(q.headers()['content-type'] || '').includes('javascript'), 'MediaPipe/espelho não é mais servido'); }
  await p.context().close();

  p = await newPage();
  for (const u of ['/', '/oferta/?reveal=1', '/saida/', '/upsell/', '/obrigado/', '/app/']) {
    await p.goto(BASE + u);
    await p.waitForTimeout(400);
    const t = await p.evaluate(() => document.body.innerText);
    ok(!(await p.$('footer')) && !/CNPJ|Política de Privacidade|Termos de Uso|não é afiliado/i.test(t), `sem rodapé de avisos/CNPJ/política em ${u.split('?')[0]}`);
  }
  await p.context().close();
}

/* ---------------- Painel /dash (?demo=1) ---------------- */
async function scenarioDashLogin(p) {
  ok(await p.isVisible('#usuario') && await p.isVisible('#senha') && await p.isVisible('#botao'), 'login do painel: tela própria com usuário, senha e botão');
  let dialogo = false; p.on('dialog', d => { dialogo = true; d.dismiss(); });
  await p.fill('#usuario', 'teste-e2e'); await p.fill('#senha', 'senha-errada-e2e'); await p.click('#botao');
  await p.waitForSelector('#erro:not([hidden])', { timeout: 8000 });
  ok(!dialogo && /\w/.test(await p.textContent('#erro')) && /\/dash\/entrar\//.test(p.url()), 'login errado mostra aviso na tela, sem diálogo do navegador');
  ok(!(await p.evaluate(() => (window.__eb_events || []).length)), 'o login não rastreia ninguém');
  ok(p.errors.length === 0, 'login sem erro de JS' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
}

async function scenarioDash() {
  console.log('\n— Painel /dash: login e dados de exemplo');
  const pl = await newPage();
  const rl = await pl.goto(BASE + '/dash/entrar/');
  if (rl && rl.status() === 200) await scenarioDashLogin(pl); else console.log(`  (login pulado: /dash/entrar/ respondeu ${rl && rl.status()})`);
  await pl.context().close();
  const p = await newPage();
  const r = await p.goto(BASE + '/dash/?demo=1');
  if (!r || r.status() !== 200 || /\/dash\/entrar\//.test(p.url())) { console.log(`  (painel pulado: ${r && r.status()} ${p.url()}, protegido por login neste ambiente)`); await p.context().close(); return; }
  await p.waitForTimeout(800);
  const et = await p.textContent('#etapas'), rs = await p.textContent('#respostas');
  ok(/pararam aqui/.test(et) && /~\d+ s/.test(et), 'quiz no painel: onde param e tempo por tela');
  ok(rs.includes('Qual a sua idade?') && rs.includes('30 a 34 anos') && rs.includes('Compraram'), 'respostas do quiz com texto da pergunta e rótulo da opção');
  const ch = await p.textContent('#chatResumo') + await p.textContent('#chatEtapas');
  ok(ch.includes('Viram o downsell') && ch.includes('saíram aqui') && ch.includes('Card R$ 67'), 'chat do upsell/downsell no painel: funil e onde saem');
  ok(await p.isHidden('#avisoTestes'), 'testes desligados por padrão');
  await p.click('#testes'); await p.waitForTimeout(300);
  ok(await p.isVisible('#avisoTestes') && (await p.getAttribute('#testes', 'aria-pressed')) === 'true' && (await p.evaluate(() => localStorage.getItem('dash_testes'))) === '1', 'botão Testes liga o aviso e fica salvo');
  await p.click('#testes'); await p.waitForTimeout(200);
  ok(!(await p.evaluate(() => (window.__eb_events || []).length)) && !(await p.evaluate(() => localStorage.getItem('eb_events'))), 'o painel não rastreia ninguém');
  ok(p.errors.length === 0, 'painel sem erro de JS' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();
}

/* ---------------- Cenário 3 ---------------- */
async function scenarioPendencias() {
  console.log('\n— Cenário 3: todo PENDENTE #n está no PENDENCIAS.md');
  let md = '';
  try { md = readFileSync(path.join(ROOT, 'PENDENCIAS.md'), 'utf8'); } catch (e) { ok(false, 'PENDENCIAS.md existe'); return; }
  const listed = new Set([...md.matchAll(/^\|\s*#(\d+)\s*\|/gm)].map(m => +m[1]));
  const p = await newPage();
  const found = new Set();
  for (const u of ['/', '/oferta/?reveal=1', '/saida/', '/upsell/', '/obrigado/', '/app/', '/app/#bonus', '/app/#plano', '/app/#barriga', '/app/#cha', '/app/#cadeira', '/app/#lisinho', '/app/#protocolos', '/app/#perfil', '/legal/privacidade.html', '/checkout-mock/']) {
    await p.goto(BASE + u);
    await p.waitForTimeout(300);
    (await p.$$eval('[data-pend]', els => els.map(e => +e.dataset.pend))).forEach(n => found.add(n));
  }
  const missing = [...found].filter(n => !listed.has(n));
  ok(missing.length === 0, `ids nas páginas (${[...found].sort((a, b) => a - b).join(',')}) estão no PENDENCIAS.md` + (missing.length ? ' — faltando: ' + missing.join(',') : ''));
  await p.context().close();
}

/* ---------------- Cenário 11: botões da oferta e pop-up × VSL ---------------- */
async function scenarioOfertaBotoes() {
  console.log('\n— Cenário 11: vídeo com falha libera os botões; pop-up de "parado" não atropela a VSL');
  let p = await newPage();
  await p.route(/\/assets\/video\/vsl2\.mp4/, r => r.abort());
  await p.goto(`${BASE}/oferta/?ck=none&idle=600000`);
  await p.waitForSelector('#cta-top:not(.wait)', { timeout: 6000 }).catch(() => {});
  ok(await p.$eval('#cta-top', e => !e.classList.contains('wait')) && (await events(p)).some(e => e.name === 'offer_reveal' && e.props.reason === 'video_fail'), 'vídeo não carrega → botões na hora (reason video_fail)');
  await p.context().close();
  // vídeo tocando, antes do pitch: rolou até o 1º preço ("trocando tudo isso" → R$37) → botões aparecem; o fixo ainda rola até o bloco de preço
  p = await newPage();
  await p.goto(`${BASE}/oferta/?ck=none&idle=600000`);
  await p.waitForTimeout(1500);
  ok(await p.$eval('#sticky', e => e.classList.contains('wait')), 'antes do pitch e sem rolar: botão fixo escondido');
  ok(await p.$eval('#cta-hint', e => !e.classList.contains('off') && getComputedStyle(e).visibility === 'visible' && /acesso aparece aqui/.test(e.textContent)), 'antes do botão: aviso "o seu acesso aparece aqui" no espaço dele');
  await p.$eval('.trade', e => e.scrollIntoView({ block: 'start' }));          // começo da seção na tela, retângulo verde ainda abaixo
  await p.waitForTimeout(600);
  ok(!(await p.$eval('.trade-list .win', e => e.getBoundingClientRect().top < innerHeight)) ? await p.$eval('#sticky', e => e.classList.contains('wait')) : true, 'início do "trocando tudo isso" sem o retângulo verde na tela → botão fixo ainda escondido');
  const y0 = await p.$eval('.trade-list .win', e => { e.scrollIntoView({ block: 'center' }); return e.getBoundingClientRect().top; });
  await p.waitForSelector('#sticky:not(.wait)', { timeout: 3000 }).catch(() => {});
  ok(Math.abs(await p.$eval('.trade-list .win', e => e.getBoundingClientRect().top) - y0) < 1, 'botões aparecem sem mover a página (retângulo verde no mesmo lugar)');
  ok(await p.$eval('#cta-hint', e => e.classList.contains('off')), 'botão surgiu → aviso sai');
  ok(await p.$eval('#sticky', e => !e.classList.contains('wait')) && (await events(p)).some(e => e.name === 'offer_reveal' && e.props.reason === 'scroll'), 'retângulo verde do preço na tela → botão fixo aparece (reason scroll)');
  await p.click('#sticky .cta');
  await p.waitForTimeout(900);
  { const e1 = await events(p); ok(e1.some(e => e.name === 'cta_scroll' && e.props.src === 'sticky') && !e1.some(e => e.name === 'cta_click'), 'fixo antes de ver o bloco de preço → rola até ele, sem InitiateCheckout'); }
  await p.context().close();
  // com o checkout ligado (Cakto): 1º toque mostra o preço sem sair da página; com o preço visto, o mesmo botão vai pro checkout
  for (const src of ['topo', 'sticky']) {
    p = await newPage();
    await p.route(/\/assets\/video\/vsl2\.mp4/, r => r.abort());                // libera os botões na hora
    await p.goto(`${BASE}/oferta/?idle=600000`);
    await p.waitForSelector('#cta-top:not(.wait)', { timeout: 8000 });
    await p.waitForTimeout(700);
    await p.click(`[data-src="${src}"]`, { force: true });
    await p.waitForFunction(() => { const r = document.querySelector('.price').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight / 2; }, null, { timeout: 6000 }).catch(() => {});
    await p.waitForTimeout(700);
    ok(/\/oferta\//.test(p.url()) && await p.$eval('.price', e => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), `botão ${src}, preço não visto → desce até o preço e fica na página`);
    await p.$eval(`[data-src="${src}"]`, e => e.click());
    await p.waitForURL(/pay\.cakto\.com\.br/, { timeout: 6000 }).catch(() => {});
    ok(/pay\.cakto\.com\.br\/6qqyuyb/.test(p.url()), `botão ${src}, preço já visto → checkout da Cakto (${p.url().slice(0, 40)})`);
    await p.context().close();
  }
  // ?fast: VSL simulada de ~4,5 s, "parado" de 1,5 s → o pop-up só pode abrir depois do fim do vídeo
  p = await newPage();
  await p.goto(`${BASE}/oferta/?ck=none&fast=1`);
  await p.waitForTimeout(3000);
  ok(await p.$eval('#exit-pop', e => e.classList.contains('hidden')), 'parada assistindo a VSL: pop-up de 50% não abre');
  await p.waitForSelector('#exit-pop:not(.hidden)', { timeout: 8000 }).catch(() => {});
  const ev = await events(p);
  const iEnd = ev.findIndex(e => e.name === 'vsl_end' && e.props.vsl === 'vsl2'), iPop = ev.findIndex(e => e.name === 'exit_offer_view');
  ok(iEnd >= 0 && iPop > iEnd, 'pop-up de "parado" só depois do fim da VSL');
  ok(p.errors.length === 0, 'sem erro de JS no cenário 11' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();
  // um som por vez: quando um vídeo ganha som, o outro que toca fica mudo (com o selo); vídeo removido da tela para
  p = await newPage();
  await p.goto(`${BASE}/oferta/?ck=none&idle=600000`);
  await p.waitForTimeout(1500);
  if (await p.$('#pl .snd-badge')) await p.click('#pl .snd-badge');           // toque = liga o som da VSL 2
  await p.waitForTimeout(300);
  ok(await p.$eval('#pl video', v => !v.paused && !v.muted), 'VSL 2 tocando com som');
  /* o toque no som volta o vídeo pro começo: espera ele andar antes de medir (máquina lenta ainda está no 0) */
  await p.waitForFunction(() => { const v = document.querySelector('#pl video'), i = document.querySelector('#pl .np-bar i'); return v.currentTime > 0.2 && parseFloat(i.style.width) > 0; }, null, { timeout: 10000 }).catch(() => {});
  { const b = await p.$eval('#pl', el => { const v = el.querySelector('video'), i = el.querySelector('.np-bar i'); return { w: parseFloat(i.style.width) || 0, real: v.currentTime / v.duration * 100 }; });
    ok(b.w > 0 && b.w > b.real, `barra de progresso embaixo do vídeo, adiantada no começo (${b.w.toFixed(1)}% na barra × ${b.real.toFixed(1)}% do vídeo)`); }
  await p.evaluate(async () => { const d = document.createElement('div'); d.id = 't2'; document.body.appendChild(d); const m = await import('/assets/js/player.js'); m.mountPlayer(d, 'popup'); });
  await p.waitForTimeout(1200);
  if (await p.$('#t2 .snd-badge')) await p.click('#t2 .snd-badge');
  await p.waitForTimeout(400);
  ok(await p.$eval('#t2 video', v => !v.paused && !v.muted) && await p.$eval('#pl video', v => !v.paused && v.muted) && !!(await p.$('#pl .snd-badge')), 'outro vídeo ganhou o som → VSL 2 continua tocando, mas muda e com o selo');
  await p.click('#pl .snd-badge');                                             // religou o som da VSL 2
  await p.waitForTimeout(400);
  ok(await p.$eval('#t2 video', v => v.muted) && await p.$eval('#pl video', v => !v.muted), 'religou o som da VSL 2 → o outro fica mudo');
  await p.evaluate(() => { window.__v2 = document.querySelector('#t2 video'); document.getElementById('t2').remove(); });
  await p.waitForTimeout(800);
  ok(await p.evaluate(() => window.__v2.paused), 'vídeo removido da tela para de tocar (sem som escondido)');
  ok(p.errors.length === 0, 'sem erro de JS (um som por vez)' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();
}

/* ---------------- Cenário 14: copy de época (epoca.js) + fallback padrão ---------------- */
const EPOCAS = [
  // [nome, ?hoje=, época?, popSub, faixa, linha do Carnaval visível?]
  ['natal', '2026-12-18', true, 'Presente de Natal', 'natal', true],
  ['anonovo', '2026-12-28', true, 'Presente de Ano Novo', 'anonovo', true],
  ['carnaval', '2027-01-10', true, 'Presente de Carnaval', 'carnaval', true],
  ['verao', '2027-01-25', true, 'Presente de Verão', 'verao', false],
  ['padrao-antes', '2026-11-15', false, 'Última chance', '', true],
  ['padrao-depois', '2027-02-10', false, 'Última chance', '', false],
];
async function scenarioEpoca() {
  console.log('\n— Cenário 14: copy de época (Natal → Ano Novo → Carnaval → Verão) e fallback pra copy padrão');
  for (const [nome, d, ep, popSub, faixa, carnaval] of EPOCAS) {
    const p = await newPage();
    await p.goto(`${BASE}/oferta/?hoje=${d}&fast=1&idle=600000&ck=none&exit=1`);
    await p.waitForLoadState('load');
    await p.waitForTimeout(400);
    const vis = sel => p.$eval(sel, e => !e.closest('.hidden') && e.offsetParent !== null).catch(() => false);
    ok(await vis('#ep-block') === ep, `${nome}: bloco da época ${ep ? 'aparece' : 'some'}`);
    ok(await vis('#ep-bonus') === ep, `${nome}: bônus Protocolo Véspera ${ep ? 'na pilha' : 'fora da pilha'}`);
    const total = await p.$eval('[data-anchor-total]', e => e.textContent).catch(() => '');
    ok(total.includes(ep ? '245' : '208'), `${nome}: ancoragem ${ep ? 'R$ 245 (com o bônus da época)' : 'R$ 208 (padrão)'} → ${total}`);
    ok((await p.textContent('#pop-sub')).trim() === popSub, `${nome}: popup "${popSub}"`);
    ok((await p.$eval('#ep-carnaval', e => !e.classList.contains('hidden'))) === carnaval, `${nome}: linha "21 dias antes do Carnaval" ${carnaval ? 'aparece' : 'some'}`);
    if (!ep) ok((await p.textContent('#ep-de')).trim() === 'Tudo isso de', `${nome}: preço "de" com a copy padrão`);
    await p.goto(`${BASE}/?hoje=${d}&a=paradoxo`);
    await p.waitForLoadState('load');
    const cab = async () => p.$eval('.qhead', e => ({ cls: e.classList.contains('ep-faixa'), bg: getComputedStyle(e).backgroundImage }));
    let h = await cab();
    ok(h.cls === !!faixa && (faixa ? h.bg.includes(`${faixa}-l.webp`) && h.bg.includes(`${faixa}-r.webp`) : h.bg === 'none'), `${nome}: cabeçalho do quiz ${faixa ? 'com a ilustração ' + faixa : 'sem ilustração (padrão)'}`);
    if (faixa) {
      ok(await p.evaluate(async f => (await Promise.all(['l', 'r'].map(s => new Promise(res => { const i = new Image(); i.onload = () => res(i.naturalWidth > 0); i.onerror = () => res(false); i.src = `/assets/img/epoca/${f}-${s}.webp`; })))).every(Boolean), faixa), `${nome}: as 2 imagens da ilustração carregam`);
      await p.click('#start');
      await p.waitForTimeout(300);
      h = await cab();
      ok(h.cls && h.bg.includes(`${faixa}-l.webp`), `${nome}: ilustração continua nas perguntas`);
    }
    ok(p.errors.length === 0, `${nome}: sem erro de JS` + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
    await p.context().close();
  }
  /* config real (como está no ar desde 20/12): captura só no quiz, sem janela antes do checkout */
  const r = await newPage(ctxOpts, { captura: 'compra', configReal: true });
  await r.goto(`${BASE}/?fast=1&idle=600000&ck=none`);
  await r.waitForLoadState('load');
  ok(await r.evaluate(async () => (await import('/assets/js/ab.js')).getCaptura()) === 'quiz', 'config no ar: captura só no quiz (braço compra com peso 0 é ignorado mesmo se gravado no aparelho)');
  ok(await r.evaluate(async () => (await import('/assets/js/captura.js')).precisaCapturar('front')) === false, 'config no ar: comprar não abre a janela de contato antes da Cakto');
  await r.context().close();
}

/* ---------------- Cenário 15: cabe no celular sem rolar ---------------- */
/* Toda tela do quiz, a 1ª dobra da oferta (vídeo inteiro) e o popup 50% (até o "Não, prefiro…") cabem na tela, em 4 celulares. */
const CELULARES = [[390, 844], [375, 667], [360, 780], [412, 915]];
/* ---------------- Cenário 16 ---------------- */
async function scenarioVespera() {
  console.log('\n— Cenário 16: Protocolo Véspera (bônus de quem comprou em época; produto de R$ 27 pra quem não ganhou)');
  const p = await newPage();
  await p.goto(`${BASE}/app/?email=natal%40teste.com`);
  await p.waitForSelector('.welcome, #start');
  await p.evaluate(() => localStorage.setItem('eb_welcome', '1'));
  await p.goto(`${BASE}/app/#protocolos`); await p.reload();
  await p.waitForSelector('.pcard');
  ok((await p.$$('a.pcard[href="#vespera"] .st.ok')).length === 1 && (await p.$$('a.pcard[href="#oferta/vespera"]')).length === 0, 'comprou o ritual no Natal: Protocolo Véspera desbloqueado sem pagar à parte');
  ok((await p.textContent('.combo-orange')).includes('5 programas que faltam'), 'kit oferece só os 5 que faltam (o Véspera ela já tem)');
  await p.evaluate(() => { location.hash = 'vespera'; });
  await p.waitForSelector('.card.step');
  ok((await p.$$('.card.step')).length === 5 && (await p.$$('[data-checkout="vespera"]')).length === 0, '#vespera abre o conteúdo (5 passos), sem botão de compra');
  await shot(p, '60-app-vespera');
  await p.context().close();
}

async function scenarioCabe() {
  console.log('\n— Cenário 15: quiz, 1ª dobra da oferta e popup cabem no celular sem rolar');
  for (const [w, hgt] of CELULARES) {
    const p = await newPage({ viewport: { width: w, height: hgt }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await p.context().addInitScript(() => localStorage.setItem('eb_quiz', JSON.stringify({ nome: 'Ana', r: { idade: '30-34', horas: '8h', aperta: 'nada', treina: 'nao' } })));
    const over = [];
    for (let st = 0; st < 32; st++) {
      await p.goto(`${BASE}/?hoje=2026-12-18&a=paradoxo&idle=600000&step=${st}`, { waitUntil: 'load' });
      await p.waitForTimeout(600);
      const r = await p.evaluate(() => ({ b: Math.ceil(Math.max(0, ...[...document.querySelectorAll('#quiz *')].filter(e => e.offsetParent !== null).map(e => e.getBoundingClientRect().bottom))), ih: innerHeight }));
      if (r.b > r.ih + 1) over.push(`${st}:+${r.b - r.ih}px`);
    }
    ok(over.length === 0, `${w}×${hgt}: todas as telas do quiz cabem` + (over.length ? ' — passam: ' + over.join(', ') : ''));
    for (const d of ['2026-11-15', '2026-12-18', '2027-01-10']) {
      await p.goto(`${BASE}/oferta/?hoje=${d}&idle=600000&ck=none`, { waitUntil: 'load' });
      await p.waitForTimeout(1200);
      const pl = await p.$eval('#pl', e => Math.round(e.getBoundingClientRect().bottom - innerHeight));
      ok(pl <= 0, `${w}×${hgt} ${d}: vídeo da oferta inteiro na 1ª dobra (${pl}px)`);
      await p.goto(`${BASE}/oferta/?hoje=${d}&idle=600000&ck=none&exit=1`, { waitUntil: 'load' });
      await p.waitForTimeout(1200);
      const pop = await p.evaluate(() => { const c = document.querySelector('#exit-pop .card'); return { scroll: c.scrollHeight - c.clientHeight, no: Math.round(document.querySelector('#exit-no').getBoundingClientRect().bottom - innerHeight) }; });
      ok(pop.scroll <= 0 && pop.no <= 0, `${w}×${hgt} ${d}: popup 50% cabe sem rolar (sobra ${pop.scroll}px, botão "não" ${pop.no}px)`);
    }
    await p.context().close();
  }
}

try {
  await scenarioQuiz();
  await scenarioCaptura();
  await scenarioOfertaBotoes();
  await scenarioCheckout();
  await scenarioDor();
  await scenarioApp();
  await scenarioSaida();
  await scenarioCakto();
  await scenarioUpsellCakto();
  await scenarioPixChat();
  await scenarioUpsellVsl();
  await scenarioAppDesktop();
  await scenarioVoltaCheckout();
  await scenarioDash();
  await scenarioPendencias();
  await scenarioEpoca();
  await scenarioCabe();
  await scenarioVespera();
} catch (e) {
  fails++;
  console.error('❌ erro inesperado:', e.message);
}
await browser.close();
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo ✅');
process.exit(fails ? 1 : 0);
