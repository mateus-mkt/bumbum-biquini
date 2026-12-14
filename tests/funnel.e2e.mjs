/* E2E do funil Efeito Biquíni (Playwright, viewport de celular).
   Uso:  BASE_URL=http://localhost:8765 node tests/funnel.e2e.mjs
         SHOTS=./shots  → salva screenshot de cada página
   Cenário 1 (checkout 'none'): quiz inteiro → oferta (autoplay, nada trava) → CTA só rastreia → back → popup 50% com vídeo → back → /saida.
   Cenário 2 (?ck=mock): oferta → checkout simulado → upsell (recusa) → downsell (aceita 1 clique) → obrigado → app.
   Cenário 3: todo PENDENTE #n das páginas existe no PENDENCIAS.md.
   Cenário 5: app — token, ritual guiado (?speed), check-in, Acelerador, Lista, Barriga. */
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

async function newPage() {
  const ctx = await browser.newContext(ctxOpts);
  /* tracking 'live': nada de teste pode chegar no Pixel, no PostHog nem no n8n de produção (nem no smoke do CI) */
  await ctx.route(/connect\.facebook\.net|facebook\.com\/tr|posthog\.com|caktoscripts\.nyc3/, r => r.abort());
  await ctx.route(/pay\.cakto\.com\.br/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>checkout cakto (stub)</h1>' }));
  const ext = [];
  await ctx.route('https://n8n.automato.pro/webhook/**', async r => {
    const u = new URL(r.request().url());
    ext.push({ path: u.pathname, t: u.searchParams.get('t'), e: u.searchParams.get('e'), body: r.request().postData() || '' });
    const cors = { 'access-control-allow-origin': '*' };
    if (u.pathname.endsWith('/eb-acesso')) {
      const t = u.searchParams.get('t') || '';
      let resp = { ok: false };
      if (t === 'pedido-teste' && !globalThis.__revogado) resp = { ok: true, products: ['front'], startedAt: new Date().toISOString(), nome: 'Bia' };
      else {   // token do checkout simulado (base64 de {p,s,n}): o n8n real devolveria o que a venda guardou
        try { const j = JSON.parse(Buffer.from(t.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()); if (Array.isArray(j.p)) resp = { ok: true, products: j.p, startedAt: j.s, nome: j.n }; } catch (e) { /* inválido */ }
      }
      return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(resp) });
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

/* ---------------- Cenário 1 ---------------- */
async function scenarioQuiz() {
  console.log('\n— Cenário 1: quiz → oferta (checkout desligado)');
  const p = await newPage();
  await p.goto(`${BASE}/?${UTM}&fast=1&idle=600000&ck=none`);   // idle alto: o popup de 'parado' não corre com os cliques do teste
  await shot(p, '01-quiz-capa');
  ok((await p.textContent('h1')).includes('CANGA'), 'capa usa o ângulo do utm_content (praia)');
  await p.waitForLoadState('load');
  ok(await imgsOk(p, '.cover .provas img'), 'capa mostra foto de aluna (carregada)');
  ok((await p.textContent('.cover')).includes('+2.000 alunas'), 'capa mostra +2.000 alunas');
  ok((await p.$$eval('.cover .ig-c, .cover .ig-comments', e => e.length)) === 0, 'capa sem comentários estilo Instagram');
  ok(await imgsOk(p, '.logo img'), 'logo (wordmark) do cabeçalho carregou');
  ok(!(await p.textContent('body')).includes('foto autorizada'), 'sem legenda "foto autorizada"');
  { const r = await p.$eval('#start', e => e.getBoundingClientRect().bottom); ok(r <= p.viewportSize().height, `botão da capa acima da dobra (${Math.round(r)}px de ${p.viewportSize().height})`); }
  await collectProofs(p, 'capa');
  await p.click('#start');

  let vslBtn = false;
  for (let guard = 0; guard < 60 && !p.url().includes('/oferta/'); guard++) {
    await p.waitForTimeout(150);
    if (p.url().includes('/oferta/')) break;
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
  ok(ev.some(e => e.name === 'vsl_play' && e.props.vsl === 'vsl1'), 'mini VSL 1 deu play sozinha (autoplay)');
  ok(ev.every(e => e.attribution.utm_campaign === 'testeA'), 'todo evento carrega a utm_campaign');
  ok(new Set(ev.map(e => e.event_id)).size === ev.length, 'event_id único por evento');
  ok(new Set(ev.map(e => e.arm)).size === 1, `braço de preço sticky (${ev[0].arm})`);
  const fbc = ev[ev.length - 1].attribution.fbc || '';
  ok(fbc.endsWith('.TESTFBCLID'), '_fbc montado a partir do fbclid');

  // oferta
  ok(['prova', 'prova2'].every(id => ev.some(e => e.name === 'quiz_step_view' && e.props.id === id)), 'quiz mostrou as 2 telas de prova');
  ok((await p.textContent('h1')).includes('JOANA'), 'oferta personalizada com o nome');
  await p.waitForLoadState('load');
  ok(await imgsOk(p, '#hero-provas img'), 'resultado: foto de aluna no topo, antes do vídeo');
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
  /* nada trava: botão e página inteira já abertos no load; vídeo toca sozinho */
  ok(await p.$eval('#cta-top', e => !e.classList.contains('hidden')) && await p.$eval('#sales', e => !e.classList.contains('hidden')), 'botão e página de vendas abertos de cara, sem assistir');
  ok(await p.$eval('#sticky', e => !e.classList.contains('hidden')), 'botão fixo aparece de cara');
  ok(!(await p.$('#wait')) && !(await p.$('#disc20')), 'sem aviso "botão aparece durante o vídeo" e sem miniatura de 20%');
  await p.waitForTimeout(800);
  ok((await events(p)).some(e => e.name === 'vsl_play' && e.props.vsl === 'vsl2'), 'VSL 2 deu play sozinha (autoplay)');
  await p.click('.mock-player');                               // pausa manual
  await p.waitForTimeout(200);
  ok((await events(p)).some(e => e.name === 'vsl_pause' && e.props.vsl === 'vsl2'), 'clique no player pausa');
  await shot(p, '02-oferta');

  const before = p.url();
  await p.click('#cta-top .cta');
  await p.waitForTimeout(500);
  ok(p.url() === before, 'checkout desligado: CTA não sai da página');
  const ev2 = await events(p);
  const cta = ev2.filter(e => e.name === 'cta_click').pop();
  ok(cta && cta.props.platform === 'none', 'cta_click registrado (platform none)');
  const ob = await outbox(p);
  ok(ob.some(o => o.dest === 'meta' && o.payload.call[1] === 'InitiateCheckout' && o.payload.call[3].eventID === cta.event_id), 'Pixel: InitiateCheckout com eventID do clique');
  ok(ob.some(o => o.dest === 'capi_n8n' && o.payload.event_name === 'InitiateCheckout' && o.payload.event_id === cta.event_id), 'CAPI (n8n): InitiateCheckout com o mesmo event_id');
  ok(p.ext.some(x => x.path.endsWith('/eb-events') && x.body.includes(cta.event_id)), 'evento do clique chegou no endpoint eb-events (interceptado)');
  ok(ob.some(o => o.dest === 'meta' && o.payload.call[1] === 'ViewContent'), 'Pixel: ViewContent na oferta');

  await p.goBack();
  await p.waitForTimeout(300);
  const popOn = () => p.$eval('#exit-pop', e => !e.classList.contains('hidden'));
  ok(await popOn() && (await p.textContent('#exit-yes')).includes('50%') && !(await p.textContent('#exit-pop')).includes('20%'), '1º voltar → popup de 50% (sem 20%), sem precisar assistir o vídeo');
  ok((await p.textContent('#pop-half')).length > 2, 'popup 50% mostra o preço com desconto');
  await p.waitForTimeout(700);
  ok(await p.$('#pop-pl .mock-player') !== null && (await events(p)).some(e => e.name === 'vsl_play' && e.props.vsl === 'popup'), 'popup tem vídeo e ele toca sozinho (vsl popup)');
  ok(await p.$eval('#exit-yes', e => { const r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).display !== 'none'; }), 'botão do popup liberado de cara');
  await shot(p, '03-oferta-popup');
  await p.click('#exit-no');
  ok(!(await popOn()) && (await p.$('#pop-pl .mock-player')) === null, 'fechar o popup tira o vídeo');
  await p.goBack();
  await p.waitForURL(/\/saida\//, { timeout: 5000 }).catch(() => {});
  ok(p.url().includes('/saida/'), 'voltar com o 50% já visto → /saida/');
  ok((await p.textContent('#half')).length > 2, 'saída mostra preço com 50%');
  await shot(p, '04-saida');
  ok(p.errors.length === 0, 'sem erro de JS no cenário 1' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();
}

/* ---------------- Cenário 2 ---------------- */
async function scenarioCheckout() {
  console.log('\n— Cenário 2: checkout simulado → upsell → downsell → obrigado → app');
  const p = await newPage();
  await p.goto(`${BASE}/oferta/?${UTM}&ck=mock&reveal=1&arm=37`);
  await p.click('#cta-top .cta');
  await p.waitForURL(/\/checkout-mock\//);
  ok(p.url().includes('utm_source=facebook') && p.url().includes('p=front'), 'checkout recebeu produto + UTMs');
  await shot(p, '05-checkout-mock');
  await p.click('[data-a="card"]');
  await p.waitForURL(/\/upsell\//);
  ok(true, 'cartão aprovado → upsell');
  await shot(p, '06-upsell');
  await p.click('#no');
  await p.waitForURL(/\/downsell\//);
  ok(true, 'recusou upsell → downsell');
  await shot(p, '07-downsell');
  await p.click('#yes');
  await p.waitForURL(/\/obrigado\//);
  ok(true, 'aceitou downsell em 1 clique (cartão) → obrigado');
  await shot(p, '08-obrigado');

  const ev = await events(p);
  const purch = ev.filter(e => e.name === 'purchase');
  const front = purch.filter(e => e.props.product === 'front');
  const lista = purch.filter(e => e.props.product === 'lista');
  ok(front.length === 2 && front[0].event_id === front[1].event_id, 'Purchase front: server + browser com o MESMO event_id (dedupe)');
  ok(lista.length === 2 && lista[0].event_id === lista[1].event_id, 'Purchase lista: server + browser com o MESMO event_id');
  ok(front.some(e => e.props.value === 37), 'valor do front = braço 37');
  const ob = await outbox(p);
  ok(ob.filter(o => o.dest === 'platform_postback' && o.payload.event === 'purchase_approved').length === 2, '2 postbacks de venda aprovada simulados');
  ok(ob.some(o => o.dest === 'platform_postback' && o.payload.tracking.utm_campaign === 'testeA'), 'postback leva UTMs + visitor_id');
  ok(ev.some(e => e.name === 'upsell_decline') && ev.some(e => e.name === 'downsell_accept'), 'upsell_decline e downsell_accept registrados');

  await p.click('#open-app');
  await p.waitForURL(/\/app\//);
  await p.waitForSelector('#start');
  ok(!(await p.$('#gate')), 'app reconhece a compra (sem tela de entrada nem modo demonstração)');
  await p.waitForFunction(() => !/[?&]t=/.test(location.search), null, { timeout: 5000 }).catch(() => {});   // a validação no n8n é assíncrona
  ok(!/[?&]t=/.test(p.url()), 'app abriu pelo link com token e limpou a URL');
  await shot(p, '09-app-hoje');
  await p.click('#done');
  ok((await events(p)).some(e => e.name === 'ritual_complete'), 'ritual_complete registrado');
  await p.click('[data-tab="bonus"]');
  await p.click('a[href="#bonus/pose"]');
  await p.waitForSelector('.back');
  ok((await p.textContent('#view h2')).includes('Pose de Biquíni'), 'bônus Pose de Biquíni abre');
  await shot(p, '10-app-bonus');
  await p.click('[data-tab="prato"]');
  await p.waitForSelector('.subtabs');
  ok((await p.textContent('#view')).includes('Lista Bumbum Cheio'), 'aba Prato: Lista liberada (comprou no downsell)');
  await p.click('a[href="#prato/cardapio"]');
  await p.waitForSelector('.lp-over');
  ok(true, 'Lista: cardápio trancado com CTA pro Acelerador');
  await shot(p, '11-app-prato-lista');
  await p.click('[data-tab="barriga"]');
  await p.waitForSelector('.offer-card.dim');
  ok((await p.textContent('#view')).includes('dia 21'), 'aba Barriga trancada até o dia 21');
  await p.goto(`${BASE}/app/?dia=21#barriga`);
  await p.waitForSelector('[data-buy="barriga"]');
  ok(true, 'dia 21 libera a oferta Barriga de Biquíni');
  ok(p.errors.length === 0, 'sem erro de JS no cenário 2' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();
}

/* ---------------- Cenário 10: voltar do checkout ---------------- */
async function scenarioVoltaCheckout() {
  console.log('\n— Cenário 10: voltou do checkout sem comprar → pop-up 50% na hora');
  let p = await newPage();
  await p.goto(`${BASE}/oferta/?ck=cakto&idle=600000`);
  await p.waitForSelector('#cta-top .cta');
  await p.click('#cta-top .cta');
  await p.waitForURL(/pay\.cakto\.com\.br/);
  ok(/^https:\/\/pay\.cakto\.com\.br\/[a-z0-9]+\?/.test(p.url()), 'CTA abre o checkout da Cakto (pay.cakto.com.br/<oferta>)');
  await p.goBack();
  await p.waitForSelector('#exit-pop:not(.hidden)', { timeout: 4000 }).catch(() => {});
  ok(await p.$eval('#exit-pop', e => !e.classList.contains('hidden')), 'voltar do checkout abre o pop-up de 50% sem precisar de outro voltar');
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
  await p.waitForSelector('#cta-top .cta');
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
  // preço de lançamento (13/12): sem ?arm= o visitante cai no braço 47 → oferta nova da Cakto (R$47), upsell R$97, downsell R$47
  const p47 = await newPage();
  await p47.goto(`${BASE}/oferta/?${UTM}`);
  await p47.waitForSelector('#cta-top .cta');
  const def = await p47.evaluate(async () => {
    sessionStorage.setItem('eb_ck', 'cakto');
    const cfg = await import('/assets/js/config.js');
    const ab = await import('/assets/js/ab.js');
    const ck = await import('/assets/js/checkout.js');
    return { arm: ab.getArm(), front: ab.price('front'), up: ab.price('acelerador'), down: ab.price('lista'), url: ck.buildCheckoutUrl('front', {}), offer: cfg.CONFIG.checkout.links.cakto.front['47'] };
  });
  ok(def.arm === '47' && def.front === 47 && def.up === 97 && def.down === 47, `braço padrão 47: front R$${def.front}, upsell R$${def.up}, downsell R$${def.down}`);
  ok(def.offer === 'z3eh8ft' && def.url.startsWith('https://pay.cakto.com.br/z3eh8ft?'), 'CTA do braço 47 aponta para a oferta R$47 da Cakto (z3eh8ft)');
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

/* botões 1-clique da Cakto na página de upsell (só com platform cakto) */
async function scenarioUpsellCakto() {
  console.log('\n— Cenário 9: upsell com botões 1-clique da Cakto');
  let p = await newPage();
  await p.goto(`${BASE}/upsell/?ck=cakto`);
  await p.waitForTimeout(500);
  const a = await p.evaluate(() => { const e = document.querySelector('cakto-upsell-accept'); return e && { offer: e.getAttribute('offer-id'), ok: e.getAttribute('upsell-accept-url'), no: e.getAttribute('upsell-reject-url'), box: !document.querySelector('#cakto-box').classList.contains('hidden'), ours: document.querySelector('#yes').classList.contains('hidden') }; });
  ok(a && a.offer === '4dks4u3' && a.ok === 'https://escoladobumbum.com.br/obrigado/' && a.no === 'https://escoladobumbum.com.br/downsell/', 'upsell: botão Cakto da oferta do Acelerador R$97 (aceita → obrigado, recusa → downsell)');
  ok(a && a.box && a.ours, 'com platform cakto os botões da Cakto aparecem e os nossos somem');
  await p.waitForTimeout(5300);   // script da Cakto está bloqueado no teste → cai no fallback (botões nossos)
  const fb = await p.evaluate(() => ({ box: document.querySelector('#cakto-box').classList.contains('hidden'), yes: !document.querySelector('#yes').classList.contains('hidden'), no: !document.querySelector('#no').classList.contains('hidden') }));
  ok(fb.box && fb.yes && fb.no, 'upsell: se o script da Cakto não carregar, os botões nossos voltam (fallback em 5 s)');
  await p.goto(`${BASE}/downsell/?ck=cakto`);
  await p.waitForTimeout(500);
  const d = await p.evaluate(() => { const e = document.querySelector('cakto-upsell-accept'); return e && { offer: e.getAttribute('offer-id'), ok: e.getAttribute('upsell-accept-url'), no: e.getAttribute('upsell-reject-url'), box: !document.querySelector('#cakto-box').classList.contains('hidden') }; });
  ok(d && d.offer === 'x7tv2b3' && d.ok === 'https://escoladobumbum.com.br/obrigado/' && d.no === d.ok && d.box, 'downsell: botão Cakto da Lista R$47 (aceita e recusa → obrigado)');
  await p.context().close();
  p = await newPage();
  await p.goto(`${BASE}/upsell/?ck=mock`);
  await p.waitForTimeout(300);
  ok(await p.$eval('#cakto-box', e => e.classList.contains('hidden')) && !(await p.$eval('#yes', e => e.classList.contains('hidden'))), 'sem platform cakto (mock/none) os botões nossos seguem');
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
  console.log('\n— Cenário 5: app (token, ritual guiado, check-in, Acelerador, Barriga)');
  const p = await newPage();
  await p.goto(`${BASE}/`);
  await p.evaluate(() => localStorage.setItem('eb_quiz', JSON.stringify({ nome: 'Bia', r: { evita: ['praia'], desejo: ['canga'], horas: '8+', escada: 'coxa', formato: 'achatado', acorda: '6-7' } })));
  await p.goto(`${BASE}/app/?t=token-invalido`);
  await p.waitForTimeout(600);
  ok(!!(await p.$('#gate')) && !(await p.$('#start')), 'token inválido (n8n responde ok:false): app mostra a tela de entrada, sem ritual');
  await p.evaluate(() => localStorage.removeItem('eb_token'));
  await p.goto(`${BASE}/app/?t=pedido-teste`);
  await p.waitForSelector('#start');
  ok(!(await p.$('#gate')), 'token libera o app (front) via n8n (eb-acesso interceptado)');
  ok(p.ext.some(x => x.path.endsWith('/eb-acesso') && x.t === 'pedido-teste'), 'app consultou eb-acesso?t=<pedido>');
  /* reembolso/chargeback: o n8n passa a responder ok:false pro mesmo token, e o app tira o acesso na próxima abertura */
  globalThis.__revogado = true;
  await p.goto(`${BASE}/app/`);
  await p.waitForSelector('#gate');
  ok(!(await p.$('#start')), 'token revogado no n8n: app volta pra tela de entrada (acesso saiu do aparelho)');
  globalThis.__revogado = false;
  /* tela de entrada: e-mail inválido não chama o n8n; e-mail válido chama eb-recuperar?e= e a resposta não revela se há compra */
  await p.fill('#rec-mail', 'sem-arroba');
  await p.click('#rec-btn');
  ok((await p.textContent('#rec-msg')).includes('incompleto') && !p.ext.some(x => x.path.endsWith('/eb-recuperar')), 'e-mail inválido: avisa e não chama o n8n');
  await p.fill('#rec-mail', 'Maria@Exemplo.com');
  await p.click('#rec-btn');
  await p.waitForSelector('#rec-msg.ok');
  ok(p.ext.some(x => x.path.endsWith('/eb-recuperar') && x.e === 'maria@exemplo.com'), 'recuperar acesso: chama eb-recuperar?e=<e-mail em minúsculas>');
  ok(!(await p.textContent('#rec-msg')).toLowerCase().includes('não encontr'), 'resposta é genérica (não revela se o e-mail tem compra)');
  await shot(p, '10-app-entrada');
  await p.goto(`${BASE}/app/?t=pedido-teste`);
  await p.waitForSelector('#start');
  ok(await p.evaluate(() => !/[?&]t=/.test(location.search)), 'token sai da URL');
  ok((await p.$$('.asc')).length === 0, 'dia 1: nenhuma oferta (primeiro a vitória)');
  ok((await p.textContent('.dor-line')).includes('canga'), 'Hoje fala a dor dela (canga)');

  await p.goto(`${BASE}/app/?dia=2&speed=60`);
  await p.click('#start');
  await p.waitForSelector('.rplayer');
  ok((await p.$$('.pose-svg')).length === 0, 'player sem boneco palito (ilustração SVG removida)');
  await shot(p, '12-app-player');
  await p.waitForSelector('.rplayer', { state: 'detached', timeout: 30000 });
  const ev = await events(p);
  ok(ev.filter(e => e.name === 'ritual_step').length === 9, 'player passa pelos 9 movimentos');
  ok(await p.evaluate(() => !!JSON.parse(localStorage.getItem('eb_ritual')).days[2]), 'fim do player marca o dia 2 como feito');

  await p.goto(`${BASE}/app/?dia=3`);
  await p.waitForSelector('#checkin');
  await p.click('#checkin label:has(input[value="bumbum"])');
  await p.fill('#checkin textarea', 'Senti na escada!');
  await p.click('#checkin input[name="auth"]');
  await p.click('#checkin button[type="submit"]');
  await p.waitForSelector('.checkin.done');
  ok((await outbox(p)).some(o => o.dest === 'relato' && o.payload.auth && o.payload.day === 3), 'check-in do dia 3 vira relato autorizado');
  ok((await p.$$('.asc')).length === 1, 'dia 3: banner do Acelerador aparece');

  await p.goto(`${BASE}/app/?dia=7`);
  await p.waitForSelector('.asc.big', { timeout: 10000 }).catch(() => {});
  ok((await p.$$('.asc.big[data-asc="acelerador"]')).length === 1, 'dia 7: card grande do Acelerador');
  await p.click('[data-tab="prato"]');
  await p.waitForSelector('[data-buy="acelerador"]');
  ok((await p.$$('[data-buy="lista"]')).length === 1, 'aba Prato trancada abre oferta do Acelerador com saída pra Lista');

  await liberar(p, 'acelerador');
  await p.goto(`${BASE}/app/?dia=4#prato/cardapio`);
  await p.waitForSelector('.dia.today .refeicao');
  ok((await p.$$('.refeicao')).length === 84, 'cardápio com 84 refeições (21 dias × 4)');
  ok((await p.textContent('.dia.today summary')).includes('Dia 4'), 'cardápio abre no dia do ritual');
  await shot(p, '13-app-cardapio');
  await p.goto(`${BASE}/app/?dia=4#prato/compras`);
  await p.click('.compras[open] .ck input >> nth=0');
  await p.reload();
  await p.waitForSelector('.compras[open]');
  ok(await p.$eval('.compras[open] .ck input', i => i.checked), 'item da lista de compras continua marcado depois de recarregar');
  await p.goto(`${BASE}/app/?dia=4#prato/receitas`);
  await p.waitForSelector('.receita', { state: 'attached' });
  ok((await p.$$('.receita')).length === 10, '10 receitas (presente do Acelerador)');

  await liberar(p, 'barriga');
  await p.goto(`${BASE}/app/?dia=22#barriga`);
  await p.waitForSelector('.ck.hab');
  ok((await p.$$('.ck.hab')).length === 8 && (await p.$$('.dots.d14 i')).length === 14, 'Barriga: checklist de 8 hábitos e 14 dias');
  await shot(p, '14-app-barriga');

  let txt = '';
  for (const h of ['hoje', 'prato', 'prato/cardapio', 'bonus', 'bonus/pose', 'bonus/rua', 'barriga', 'barriga/como', 'perfil']) {
    await p.goto(`${BASE}/app/?dia=5#${h}`); await p.waitForTimeout(150);
    txt += await p.textContent('body');
  }
  ok(!/m[ée]dic|procure um profissional|sentiu dor/i.test(txt), 'app sem aviso médico/"procure um profissional"');
  ok(p.errors.length === 0, 'sem erro de JS no cenário 5' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();
}

/* ---------------- Cenário 7: popup 50% só em 2 casos (voltar, 60 s parado) + sem rodapé ---------------- */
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
  await p.waitForTimeout(2600);                                // sem tocar em nada (?fast: 1,5 s em vez de 60 s)
  ok(await popOn() && (await p.textContent('#exit-yes')).includes('50%'), 'parado (sem interação) → popup de 50%');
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
    return { treinaNao: ['agacha', 'obj_agacha'].map(id => by(id).cond({ treina: 'nao' })), treinaSim: ['agacha', 'obj_agacha'].map(id => by(id).cond({ treina: 'regular' })),
      treinaAntes: m.SCREENS.findIndex(x => x.id === 'treina') < m.SCREENS.findIndex(x => x.id === 'agacha'),
      formatoImgs: by('formato').options.filter(o => o[3]).length, carla: !!by('sozinha').below, espelho: !!by('espelho') };
  });
  ok(r.treinaNao.every(x => x === false) && r.treinaSim.every(x => x === true) && r.treinaAntes, 'pergunta "você treina?" vem antes; quem não treina pula o agachamento');
  ok(r.formatoImgs === 4, 'formato do bumbum: 4 opções com foto/ilustração');
  ok(r.carla && !r.espelho, 'tela "não está sozinha" tem card de prova abaixo do botão; sem tela do espelho');
  { const c = await p.evaluate(async () => { const m = await import('/assets/js/config.js'); return { img: m.CONFIG.depoCarla.img, txt: !!m.CONFIG.depoCarla.texto }; });
    const q = await p.request.get(BASE + c.img); ok(c.txt && q.status() === 200 && (q.headers()['content-type'] || '').includes('image'), 'caso da Carla preenchido (foto + texto) e a imagem carrega'); }
  { const cp = await p.evaluate(async () => { const m = await import('/assets/js/config.js'); return m.CONFIG.coupons.metade.products; });
    ok(Array.isArray(cp) && cp.length === 1 && cp[0] === 'front', 'cupom METADE vale só no produto front (Cakto: nome de cupom único)'); }
  { const q = await p.request.get(`${BASE}/assets/vendor/mediapipe/vision_bundle.js`); ok(q.status() === 404 || !(q.headers()['content-type'] || '').includes('javascript'), 'MediaPipe/espelho não é mais servido'); }
  await p.context().close();

  p = await newPage();
  for (const u of ['/', '/oferta/?reveal=1', '/saida/', '/upsell/', '/downsell/', '/obrigado/', '/app/']) {
    await p.goto(BASE + u);
    await p.waitForTimeout(400);
    const t = await p.evaluate(() => document.body.innerText);
    ok(!(await p.$('footer')) && !/CNPJ|Política de Privacidade|Termos de Uso|não é afiliado/i.test(t), `sem rodapé de avisos/CNPJ/política em ${u.split('?')[0]}`);
  }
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
  for (const u of ['/', '/oferta/?reveal=1', '/saida/', '/upsell/', '/downsell/', '/obrigado/', '/app/', '/app/#bonus', '/app/#prato', '/app/#barriga', '/app/#perfil', '/legal/privacidade.html', '/checkout-mock/']) {
    await p.goto(BASE + u);
    await p.waitForTimeout(300);
    (await p.$$eval('[data-pend]', els => els.map(e => +e.dataset.pend))).forEach(n => found.add(n));
  }
  const missing = [...found].filter(n => !listed.has(n));
  ok(missing.length === 0, `ids nas páginas (${[...found].sort((a, b) => a - b).join(',')}) estão no PENDENCIAS.md` + (missing.length ? ' — faltando: ' + missing.join(',') : ''));
  await p.context().close();
}

try {
  await scenarioQuiz();
  await scenarioCheckout();
  await scenarioDor();
  await scenarioApp();
  await scenarioSaida();
  await scenarioCakto();
  await scenarioUpsellCakto();
  await scenarioVoltaCheckout();
  await scenarioPendencias();
} catch (e) {
  fails++;
  console.error('❌ erro inesperado:', e.message);
}
await browser.close();
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo ✅');
process.exit(fails ? 1 : 0);
