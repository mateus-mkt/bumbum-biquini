/* E2E do funil Efeito Biquíni (Playwright, viewport de celular).
   Uso:  BASE_URL=http://localhost:8765 node tests/funnel.e2e.mjs
         SHOTS=./shots  → salva screenshot de cada página
   Cenário 1 (checkout 'none'): quiz inteiro → oferta → CTA só rastreia → back → pop-up → back → /saida.
   Cenário 2 (?ck=mock): oferta → checkout simulado → upsell (recusa) → downsell (aceita 1 clique) → obrigado → app.
   Cenário 3: todo PENDENTE #n das páginas existe no PENDENCIAS.md.
   Cenário 6: espelho do dia 21 (câmera falsa, pose, efeito, foto local).
   Cenário 5: app — token, ritual guiado (?speed), check-in, Acelerador, Lista, Barriga. */
import { createRequire } from 'module';
import { readFileSync, mkdirSync } from 'fs';
import { tmpdir } from 'os';
import { execFileSync } from 'child_process';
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
const shot = async (p, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); } };

const browser = await chromium.launch();
const ctxOpts = { ...devices['iPhone 13'], reducedMotion: 'reduce' };
delete ctxOpts.defaultBrowserType;

async function newPage() {
  const ctx = await browser.newContext(ctxOpts);
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) p.errors.push(m.text()); });
  return p;
}

/* ---------------- Cenário 1 ---------------- */
async function scenarioQuiz() {
  console.log('\n— Cenário 1: quiz → oferta (checkout desligado)');
  const p = await newPage();
  await p.goto(`${BASE}/?${UTM}&fast=1`);
  await shot(p, '01-quiz-capa');
  ok((await p.textContent('h1')).includes('CANGA'), 'capa usa o ângulo do utm_content (praia)');
  await p.waitForLoadState('load');
  ok(await imgsOk(p, '.cover .provas img'), 'capa mostra foto de aluna (carregada)');
  ok((await p.textContent('.cover')).includes('+2.000 alunas'), 'capa mostra +2.000 alunas');
  ok(!(await p.textContent('body')).includes('foto autorizada'), 'sem legenda "foto autorizada"');
  { const r = await p.$eval('#start', e => e.getBoundingClientRect().bottom); ok(r <= p.viewportSize().height, `botão da capa acima da dobra (${Math.round(r)}px de ${p.viewportSize().height})`); }
  await collectProofs(p, 'capa');
  await p.click('#start');

  let espelhoVisto = false;
  for (let guard = 0; guard < 60 && !p.url().includes('/oferta/'); guard++) {
    await p.waitForTimeout(150);
    if (p.url().includes('/oferta/')) break;
    if (await p.$('.info .provas')) await collectProofs(p, 'quiz:' + (await p.textContent('.info h2')).slice(0, 40));
    if (await p.$('#esp-skip')) { espelhoVisto = true; await p.click('#esp-skip'); continue; }
    if (await p.$('#wa')) { await p.fill('#wa', '11912345678'); await p.click('#cont'); continue; }
    if (await p.$('#nm')) { await p.fill('#nm', 'Joana'); await p.click('#cont'); continue; }
    if (await p.$('#pl')) { await p.click('.mock-player'); await p.waitForSelector('#cont:not(.hidden)', { timeout: 15000 }); await p.click('#cont'); continue; }
    if (await p.$('.opt.multi')) { await p.click('.opt.multi >> nth=0'); await p.click('#cont'); continue; }
    if (await p.$('.opt')) { await p.click('.opt >> nth=0'); await p.waitForTimeout(250); continue; }
    if (await p.$('.load')) { await p.waitForURL(/\/oferta\//, { timeout: 15000 }); break; }
    if (await p.$('#cont')) { await p.click('#cont'); continue; }
  }
  ok(espelhoVisto, 'quiz mostrou a tela do espelho do dia 21 (e dá pra pular)');
  ok(p.url().includes('/oferta/'), 'quiz terminou e caiu na /oferta/');
  ok(p.url().includes('utm_campaign=testeA'), 'UTMs atravessaram o quiz até a oferta');

  const ev = await events(p);
  const names = ev.map(e => e.name);
  const steps = ev.filter(e => e.name === 'quiz_step_view').length;
  ok(names.includes('quiz_start') && names.includes('quiz_complete'), 'quiz_start e quiz_complete registrados');
  ok(steps >= 24, `quiz_step_view em ${steps} telas (esperado ≥ 24)`);
  ok(!names.includes('quiz_triage_flag') && !ev.some(e => e.props && e.props.id === 'triagem'), 'quiz sem triagem/aviso médico');
  ok(names.includes('vsl_play') && names.includes('vsl_pitch'), 'mini VSL 1 emitiu play e pitch');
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
  await p.click('.mock-player');                               // play na mini VSL 2
  await p.waitForSelector('#sales:not(.hidden)', { timeout: 15000 });
  ok(true, 'página de vendas abriu no pitch');
  await p.click('.mock-player');                               // pause → 20%
  ok(!(await p.$eval('#disc20', e => e.classList.contains('hidden'))), 'pausou a mini VSL 2 → miniatura de 20%');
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
  ok(ob.some(o => o.dest === 'meta' && o.payload.call[1] === 'ViewContent'), 'Pixel: ViewContent na oferta');

  await p.goBack();
  await p.waitForTimeout(300);
  const popOn = () => p.$eval('#exit-pop', e => !e.classList.contains('hidden'));
  ok(await popOn() && (await p.textContent('#exit-yes')).includes('20%'), '1º sinal (voltar) → popup de 20% na própria página, sem precisar assistir o vídeo todo');
  ok((await p.textContent('#pop-half')).length > 2, 'popup 20% mostra o preço com desconto');
  await shot(p, '03-oferta-popup');
  await p.click('#exit-no');
  await p.waitForTimeout(8500);                                // cooldown entre sinais
  await p.evaluate(() => document.dispatchEvent(new MouseEvent('mouseout', { clientY: -1, bubbles: true })));
  ok(await popOn() && (await p.textContent('#exit-yes')).includes('50%'), '2º sinal (mouse saindo pelo topo) → popup de 50%');
  await shot(p, '03b-oferta-popup-50');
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
  ok((await p.$eval('#demo', e => e.classList.contains('hidden'))), 'app reconhece a compra (sem modo demonstração)');
  ok(!p.url().includes('t='), 'app abriu pelo link com token e limpou a URL');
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

/* ---------------- Cenário 4 ---------------- */
async function scenarioDor() {
  console.log('\n— Cenário 4: frases do resultado seguem a dor marcada no quiz');
  const p = await newPage();
  await p.goto(`${BASE}/`);
  await p.evaluate(() => localStorage.setItem('eb_quiz', JSON.stringify({ nome: 'Ana', r: { evita: ['luz', 'foto'], desejo: ['luz'], biquini: 'short' } })));
  await p.goto(`${BASE}/oferta/?reveal=1`);
  await p.waitForSelector('#prova-h');
  ok((await p.textContent('#prova-h')).includes('luz'), 'dor = luz → título da prova fala da luz');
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
  const tok = await p.evaluate(() => btoa(JSON.stringify({ p: ['front'], s: new Date().toISOString(), n: 'Bia' })).replace(/=+$/, ''));
  await p.goto(`${BASE}/app/?t=${tok}`);
  await p.waitForSelector('#start');
  ok(await p.$eval('#demo', e => e.classList.contains('hidden')), 'token libera o app (front)');
  ok(await p.evaluate(() => !location.search.includes('t=')), 'token sai da URL');
  ok((await p.$$('.asc')).length === 0, 'dia 1: nenhuma oferta (primeiro a vitória)');
  ok((await p.textContent('.dor-line')).includes('canga'), 'Hoje fala a dor dela (canga)');

  await p.goto(`${BASE}/app/?dia=2&speed=60`);
  await p.click('#start');
  await p.waitForSelector('.rplayer');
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
  ok((await p.$$('.asc.big[data-asc="acelerador"]')).length === 1, 'dia 7: card grande do Acelerador');
  await p.click('[data-tab="prato"]');
  await p.waitForSelector('[data-buy="acelerador"]');
  ok((await p.$$('[data-buy="lista"]')).length === 1, 'aba Prato trancada abre oferta do Acelerador com saída pra Lista');

  await p.goto(`${BASE}/app/?unlock=acelerador&dia=4#prato/cardapio`);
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

  await p.goto(`${BASE}/app/?unlock=barriga&dia=22#barriga`);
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

/* ---------------- Cenário 6 ---------------- */
async function scenarioEspelho() {
  console.log('\n— Cenário 6: espelho do dia 21 (câmera falsa → pose → efeito → foto hoje × dia 21)');
  /* vídeo falso da câmera: foto de perfil do quiz (precisa de ffmpeg); sem ffmpeg, padrão de teste do Chrome */
  let y4m = '';
  try {
    y4m = path.join(tmpdir(), 'eb-perfil.y4m');
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-loop', '1', '-i', path.join(ROOT, 'site/assets/img/quiz/silhueta.webp'), '-t', '2', '-vf', 'scale=720:540,format=yuv420p', '-r', '10', y4m]);
  } catch (e) { y4m = ''; }
  const args = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
  if (y4m) args.push(`--use-file-for-fake-video-capture=${y4m}`);
  const b = await chromium.launch({ args });
  const ctx = await b.newContext({ ...ctxOpts, permissions: ['camera'] });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  await p.goto(`${BASE}/`);
  await p.evaluate(() => localStorage.setItem('eb_quiz', JSON.stringify({ nome: 'Ana', r: {} })));
  await p.evaluate(async () => {
    const m = await import('/assets/js/espelho.js');
    const root = document.querySelector('#quiz'); root.className = 'screen t-espelho';
    window.__next = false;
    m.mountEspelho(root, { nome: 'Ana', track: (n, pr) => import('/assets/js/track.js').then(t => t.track(n, pr)), onNext: () => { window.__next = true; } });
  });
  ok((await p.textContent('.esp-intro')).includes('não é enviada nem salva'), 'avisa que a imagem fica só no celular');
  await p.click('#esp-go');
  const hasEv = n => p.waitForFunction(n => (JSON.parse(localStorage.getItem('eb_events') || '[]')).some(e => e.name === n), n, { timeout: 60000 }).catch(() => {});
  await hasEv('espelho_camera_ok');
  await hasEv('espelho_model_ready');
  if (y4m) await hasEv('espelho_pose_found');
  let names = (await events(p)).map(e => e.name);
  ok(names.includes('espelho_camera_ok'), 'câmera abriu');
  ok(names.includes('espelho_model_ready'), 'modelo de pose carregou do próprio site (/assets/vendor)');
  if (y4m) ok(names.includes('espelho_pose_found'), 'achou a pose na foto de perfil');
  const px = await p.$eval('.esp-stage canvas', c => c.width);
  ok(px > 0, `efeito renderizando no canvas (${px}px)`);
  if (!names.includes('espelho_pose_found')) { await p.click('.esp-stage canvas', { position: { x: 120, y: 200 } }); }
  await p.click('#esp-photo');
  await p.waitForSelector('.esp-shot:not(.hidden) img[src^="data:image/jpeg"]', { timeout: 5000 });
  ok(true, 'foto hoje × dia 21 gerada no aparelho');
  await shot(p, '15-espelho');
  const ob = await outbox(p);
  ok(!JSON.stringify(ob).includes('data:image'), 'nenhuma imagem sai do aparelho (outbox sem imagem)');
  await p.click('#esp-next');
  ok(await p.evaluate(() => window.__next), 'botão segue o quiz');
  ok(await p.$eval('.esp-stage video', v => !v.srcObject || v.srcObject.getTracks().every(t => t.readyState === 'ended')).catch(() => true), 'câmera desligada ao sair');
  ok(p.errors.length === 0, 'sem erro de JS no cenário 6' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await b.close();
}

/* ---------------- Cenário 7: sinais de saída + rodapé ---------------- */
async function scenarioSaida() {
  console.log('\n— Cenário 7: sinais de saída (aba, rolagem, ?exit) e sem rodapé');
  let p = await newPage();
  await p.goto(`${BASE}/oferta/?reveal=1&fast=1`);
  await p.mouse.click(8, 8);
  await p.waitForTimeout(600);
  const popOn = () => p.$eval('#exit-pop', e => !e.classList.contains('hidden'));
  ok(!(await popOn()), 'sem sinal de saída: popup fechado');
  await p.evaluate(() => {
    const vis = v => { Object.defineProperty(document, 'visibilityState', { get: () => v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
    vis('hidden'); vis('visible');
  });
  ok(await popOn() && (await p.textContent('#exit-yes')).includes('20%'), 'trocou de aba e voltou → popup de 20%');
  await p.click('#exit-no');
  await p.waitForTimeout(600);
  await p.evaluate(() => window.scrollTo(0, 1600));
  await p.waitForTimeout(90);
  await p.evaluate(() => window.scrollTo(0, 1000));
  await p.waitForTimeout(200);
  ok(await popOn() && (await p.textContent('#exit-yes')).includes('50%'), 'rolou rápido pra cima → popup de 50%');
  const ev = await events(p);
  ok(['tab', 'scroll'].every(k => ev.some(e => e.name === 'exit_signal' && e.props.kind === k)), 'exit_signal rastreado com o tipo (tab, scroll)');
  ok(ev.filter(e => e.name === 'exit_offer_view').map(e => e.props.level).join() === '1,2', 'exit_offer_view com level 1 e 2');
  await p.click('#exit-yes');
  ok((await events(p)).some(e => e.name === 'exit_offer_click' && e.props.coupon === 'METADE'), 'clicou no 50% → exit_offer_click com cupom METADE');
  ok(p.errors.length === 0, 'sem erro de JS' + (p.errors.length ? ': ' + p.errors.join(' | ') : ''));
  await p.context().close();

  p = await newPage();
  await p.goto(`${BASE}/oferta/?exit=1`);
  await p.waitForTimeout(300);
  ok((await p.textContent('#exit-yes')).includes('20%') && await p.$eval('#exit-pop', e => !e.classList.contains('hidden')), '?exit=1 abre o popup de 20% direto (revisão)');
  await p.click('#exit-yes');
  ok((await events(p)).some(e => e.name === 'discount20_click' && e.props.coupon === 'VINTE'), 'clicou no 20% → discount20_click com cupom VINTE');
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
  await scenarioEspelho();
  await scenarioSaida();
  await scenarioPendencias();
} catch (e) {
  fails++;
  console.error('❌ erro inesperado:', e.message);
}
await browser.close();
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo ✅');
process.exit(fails ? 1 : 0);
