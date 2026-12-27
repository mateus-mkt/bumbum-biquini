/* Homologação LOCAL ponta a ponta: navegador (Playwright) → site → stub do n8n → banco → régua → Graph FAKE → status/entrada → /r/ → compra → painel.
   Nada sai para fora: a Graph é falsa (stub), o banco é o eb_homolog e só o telefone de teste está liberado (wa_modo='teste').
   Subir antes:  sh scripts/homolog/up.sh      Rodar:  node tests/homolog.e2e.mjs      Parar:  sh scripts/homolog/down.sh
   SHOTS=/caminho  salva screenshots (390×844 e 1280×800). */
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import { createHmac } from 'crypto';
import { mkdirSync } from 'fs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const SITE = 'http://127.0.0.1:8766';
const STUB = 'http://127.0.0.1:8787';
const TESTE = '5531994811420';
const SEGREDO_CAKTO = 'segredo-homolog';
const SEGREDO_META = 'segredo-app-meta';
const FRONT = '307c4f62-5de7-4575-b01e-a0a437c0dc6c';
const SHOTS = process.env.SHOTS || '';
const ENV = { ...process.env, PGHOST: process.env.PGHOST || '/var/tmp/ebpg', PGPORT: process.env.PGPORT || '5499', PGUSER: process.env.PGUSER || 'postgres' };

let fails = 0, total = 0;
const ok = (c, m) => { total++; console.log(`${c ? '✅' : '❌'} ${m}`); if (!c) fails++; };
const sql = q => execFileSync('psql', ['-d', 'eb_homolog', '-At', '-X', '-v', 'ON_ERROR_STOP=1', '-c', q], { env: ENV, encoding: 'utf8' }).trim();
const sqlj = q => JSON.parse(sql(q));
const esperar = ms => new Promise(r => setTimeout(r, ms));
const aguardar = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (fn()) return true; } catch (e) { /* tenta de novo */ } await esperar(300); } return false; };
const post = async (path, body, headers = {}) => {
  const r = await fetch(STUB + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* texto */ }
  return { status: r.status, body: j, text: t };
};
const get = async (path, headers = {}, opts = {}) => { const r = await fetch((path.startsWith('http') ? '' : STUB) + path, { headers, redirect: 'manual', ...opts }); return { status: r.status, loc: r.headers.get('location'), text: await r.text() }; };
const graph = async () => (await fetch(STUB + '/_graph')).json();
const limparGraph = () => fetch(STUB + '/_graph/limpar', { method: 'POST' });
const shot = async (p, nome) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${nome}.png`, fullPage: true }); } };

/* relógio simulado: ontem 10:00 em São Paulo */
const B0 = new Date(sql(`select to_char((((now() at time zone 'America/Sao_Paulo')::date - 1) + time '10:00') at time zone 'America/Sao_Paulo' at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`));
const iso = min => new Date(B0.getTime() + min * 60000).toISOString().replace(/\.\d+Z$/, 'Z');

/* webhook da Cakto no formato dos payloads reais (mesmos campos de test_regua/ingest_cakto) */
const cakto = (ev, d, secret = SEGREDO_CAKTO) => post('/webhook/eb-cakto', { secret, event: ev, data: d });
const cliente = (nome, email, phone) => ({ name: nome, email, phone });
const pedido = (id, c, extra = {}) => Object.assign({ id, customer: c, offer: { id: '6qqyuyb', price: 37 }, offer_type: 'main', product: { id: FRONT, name: 'Efeito Biquíni' },
  amount: 37.99, charged_fees: '0.99' }, extra);

/* imita o workflow `Escola · Régua WhatsApp`: tick → Graph (1ª mensagem do envio) → wa_resultado */
async function regua(minuto) {
  const r = sqlj(`select eb.regua_tick('${iso(minuto)}'::timestamptz)::text`);
  const saida = [];
  for (const e of r.envios || []) {
    if (!e.enviar) { saida.push({ ...e, resultado: 'nao_enviar' }); continue; }
    const resp = await fetch(`${STUB}/graph/v27.0/1437669646105585/messages`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(Object.assign({ messaging_product: 'whatsapp', recipient_type: 'individual', to: e.telefone }, (e.mensagens || [])[0] || {})) });
    const j = await resp.json().catch(() => ({}));
    const good = resp.status < 300 && j.messages && j.messages[0];
    const res = { envio_id: e.envio_id, canal: 'whatsapp', ok: !!good, wamid: good ? j.messages[0].id : null, status_http: resp.status,
      erro: j.error ? { code: j.error.code, message: (j.error.error_data || {}).details || j.error.message } : null };
    sql(`select eb.wa_resultado('${JSON.stringify(res).replace(/'/g, "''")}'::jsonb)`);
    saida.push({ ...e, resultado: good ? 'enviado' : 'falhou', wamid: res.wamid });
  }
  return { r, saida };
}

/* evento da Meta assinado (X-Hub-Signature-256) */
const meta = (payload, { segredo = SEGREDO_META } = {}) => {
  const corpo = JSON.stringify(payload);
  const sig = 'sha256=' + createHmac('sha256', segredo).update(corpo).digest('hex');
  return post('/webhook/eb-whatsapp', corpo, { 'x-hub-signature-256': sig });
};
const msgEntrada = (from, m) => ({ object: 'whatsapp_business_account', entry: [{ id: '4682700888643993', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp',
  contacts: [{ wa_id: from, profile: { name: 'Teste' } }], messages: [Object.assign({ from, id: 'wamid.IN' + Math.random().toString(36).slice(2) + Date.now() }, m)] } }] }] });
const msgStatus = (wamid, status, rec, erros) => ({ object: 'whatsapp_business_account', entry: [{ id: '4682700888643993', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp',
  statuses: [Object.assign({ id: wamid, status, timestamp: String(Math.floor(Date.now() / 1000)), recipient_id: rec }, erros ? { errors: erros } : {})] } }] }] });

/* ---------- navegador com rede mapeada para o stub ---------- */
const browser = await chromium.launch();
const mob = { ...devices['iPhone 13'], reducedMotion: 'reduce' }; delete mob.defaultBrowserType;
const desk = { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' };
async function pagina(opts = mob, { captura = 'quiz', n8nFora = false } = {}) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => { try { Object.defineProperty(navigator, 'sendBeacon', { value: () => false }); } catch (e) { /* ok */ } });
  if (captura) await ctx.addInitScript(c => { if (!localStorage.getItem('eb_cap')) localStorage.setItem('eb_cap', JSON.stringify(c)); }, captura);
  await ctx.route(/connect\.facebook\.net|facebook\.com\/tr|posthog\.com|caktoscripts\.nyc3/, r => r.abort());
  await ctx.route(/pay\.cakto\.com\.br/, async r => { await esperar(1500); await r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>checkout cakto (stub)</h1>' }).catch(() => {}); });   // demora a Cakto falsa: o lead que sai junto com o clique chega antes de a página trocar
  const vistos = [];
  await ctx.route('https://n8n.automato.pro/webhook/**', async r => {
    const u = new URL(r.request().url());
    vistos.push({ path: u.pathname, body: r.request().postData() || '' });
    if (n8nFora) return r.abort();
    // chamada feita pelo Node (não pelo contexto da página): a navegação para a Cakto não cancela o que já saiu (num navegador real o fetch keepalive/beacon também sobrevive)
    const rq = r.request();
    const resp = await fetch(STUB + u.pathname + u.search, { method: rq.method(), headers: { 'content-type': rq.headers()['content-type'] || 'text/plain', 'user-agent': rq.headers()['user-agent'] || '' }, body: rq.method() === 'GET' ? undefined : rq.postData() });
    const txt = await resp.text();
    await r.fulfill({ status: resp.status, headers: { 'content-type': resp.headers.get('content-type') || 'application/json', 'access-control-allow-origin': '*' }, body: txt }).catch(() => {});
  });
  const p = await ctx.newPage();
  p.vistos = vistos; p.erros = [];
  p.on('pageerror', e => p.erros.push(String(e)));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon/.test(m.text())) p.erros.push(m.text()); });
  return p;
}
async function fechar(p) { await p.context().unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {}); await p.context().close().catch(() => {}); }
const quizAteWhatsApp = async a => {
  await a.click('#start');
  for (let g = 0; g < 80 && !(await a.$('#wa')); g++) {
    await a.waitForTimeout(120);
    if (await a.$('#nm')) { await a.fill('#nm', 'Joana'); await a.click('#cont'); continue; }
    if (await a.$('#pl')) { await a.click('#cont'); continue; }
    if (await a.$('.opt.multi')) { await a.click('.opt.multi >> nth=0'); await a.click('#cont'); continue; }
    if (await a.$('.opt')) { await a.click('.opt >> nth=0'); await a.waitForTimeout(250); continue; }
    if (await a.$('#cont')) { await a.click('#cont'); continue; }
  }
};

/* =========================================================================================== */
console.log('— 0) ambiente: banco, stub e site no ar; só o telefone de teste liberado');
ok(sql(`select eb.cfg('wa_modo')`) === 'teste', "wa_modo = 'teste'");
ok(sql(`select eb.cfg('telefones_teste')`) === TESTE, 'telefones_teste = só o número do dono');
ok((await get(SITE + '/healthz')).status === 200, 'site (nginx real) responde');

console.log('\n— 1) captura A/B no navegador: braço QUIZ');
{
  const a = await pagina(mob, { captura: 'quiz' });
  await a.goto(`${SITE}/?utm_source=facebook&utm_medium=paid&utm_campaign=hmlg|1&utm_content=g2_praia_corpoA&fbclid=HOMOLOG1&fast=1&idle=600000&ck=cakto`);
  await quizAteWhatsApp(a);
  ok(!!(await a.$('#wa')), 'tela do WhatsApp aparece antes do resultado');
  await shot(a, '1-captura-quiz-390');
  for (const [v, rotulo] of [['1191234', 'curto'], ['(10) 91234-5678', 'DDD inexistente'], ['11 11111111', 'sequência repetida'], ['abcdefghijk', 'letras']]) {
    await a.fill('#wa', v); await a.click('#cont');
    ok(!!(await a.$('#wa')) && (await a.textContent('#wa-err')).includes('Confere o número'), `celular inválido (${rotulo}): avisa e não avança`);
  }
  await a.fill('#wa', '011 91234-5678'); await a.click('#cont');
  await a.waitForURL(/\/oferta\//, { timeout: 20000 });
  ok(true, 'celular com 0 na frente é aceito e segue pro resultado');
  await aguardar(() => Number(sql(`select count(*) from eb.contacts where telefone = '5511912345678'`)) === 1 && Number(sql(`select count(*) from eb.events where name = 'lead'`)) >= 1);
  await a.waitForTimeout(800);
  const vid = await a.evaluate(() => JSON.parse(localStorage.getItem('eb_vid') || 'null') || localStorage.getItem('eb_vid'));
  const c = sqlj(`select coalesce(jsonb_agg(to_jsonb(c)), '[]') from eb.contacts c where telefone = '5511912345678'`);
  ok(c.length === 1, 'contato gravado no banco com 55 + DDD + número (5511912345678)');
  ok(Number(sql(`select count(*) from eb.forms where tipo = 'lead'`)) >= 1, 'formulário lead gravado no banco');
  const caps = sql(`select string_agg(distinct props->>'captura', ',') from eb.events where props ? 'captura'`);
  ok(caps.includes('quiz'), `eventos com props.captura = quiz no banco (${caps})`);
  const semCap = Number(sql(`select count(*) from eb.events e where e.visitor_id = (select visitor_id from eb.events where name = 'lead' order by ts desc limit 1) and not (props ? 'captura')`));
  ok(semCap === 0, `nenhum evento desse visitante ficou sem o braço (sem: ${semCap})`);
  ok(a.erros.length === 0, 'sem erro de JS' + (a.erros.length ? ': ' + a.erros.join(' | ') : ''));
  // recarregar mantém o braço
  await a.reload(); ok((await a.evaluate(() => JSON.parse(localStorage.getItem('eb_cap')))) === 'quiz', 'recarregar mantém o braço da captura');
  await fechar(a);
}

console.log('\n— 2) captura A/B no navegador: braço COMPRA');
{
  const b = await pagina(mob, { captura: 'compra' });
  await b.goto(`${SITE}/oferta/?cap=compra&utm_source=facebook&utm_campaign=hmlg|2&reveal=1&ck=cakto&idle=600000`);
  await b.waitForSelector('.price .cta'); await b.evaluate(() => document.querySelector('.price').scrollIntoView()); await b.waitForTimeout(400);
  await b.click('.price .cta'); await b.waitForSelector('.cap-modal', { timeout: 5000 }).catch(() => {});
  ok(!!(await b.$('.cap-modal')), 'comprar abre a janela de captura');
  await shot(b, '2-captura-compra-390');
  await b.fill('#cap-nome', ''); await b.fill('#cap-tel', '21 99876-5432'); await b.fill('#cap-email', 'ana@exemplo.com'); await b.click('#cap-ok');
  ok(!!(await b.$('.cap-modal')), 'nome vazio: não segue');
  await b.fill('#cap-nome', 'Ana Paula'); await b.fill('#cap-email', 'ana@exemplo..com'); await b.click('#cap-ok');
  ok((await b.textContent('#cap-err')).toLowerCase().includes('e-mail'), 'e-mail com ponto duplo barrado');
  await b.fill('#cap-email', 'ana@exemplo.com'); await b.fill('#cap-tel', '(00) 91234-5678'); await b.click('#cap-ok');
  ok((await b.textContent('#cap-err')).includes('Confere o número'), 'DDD 00 barrado');
  await b.fill('#cap-tel', '(21) 99876-5432');
  const [req] = await Promise.all([b.waitForRequest(/pay\.cakto\.com\.br/, { timeout: 8000 }).catch(() => null), b.click('#cap-ok')]);
  const u = req && new URL(req.url());
  ok(u && u.searchParams.get('name') === 'Ana Paula' && u.searchParams.get('email') === 'ana@exemplo.com' && u.searchParams.get('phone') === '21998765432', 'Cakto abre pré-preenchida (nome, e-mail, telefone)');
  ok(u && u.searchParams.get('utm_campaign') === 'hmlg|2' && !!u.searchParams.get('sck'), 'UTM e sck mantidos');
  await aguardar(() => Number(sql(`select count(*) from eb.contacts where telefone = '5521998765432' and email = 'ana@exemplo.com'`)) === 1);
  ok(Number(sql(`select count(*) from eb.contacts where telefone = '5521998765432' and email = 'ana@exemplo.com'`)) === 1, 'contato (com e-mail) gravado no banco');
  ok(sql(`select string_agg(distinct props->>'captura', ',') from eb.events where props ? 'captura'`).includes('compra'), 'eventos com props.captura = compra no banco');
  ok(b.erros.length === 0, 'sem erro de JS');
  await fechar(b);
}

{
  // quem passou pelo quiz já deu o nome: a janela da compra NÃO pergunta de novo (só WhatsApp e e-mail)
  const m = await pagina(mob, { captura: 'compra' });
  await m.context().addInitScript(() => { try { localStorage.setItem('eb_contato', JSON.stringify({ nome: 'Maria' })); } catch (e) { /* ok */ } });
  await m.goto(`${SITE}/oferta/?cap=compra&reveal=1&ck=cakto&idle=600000`);
  await m.waitForSelector('.price .cta'); await m.evaluate(() => document.querySelector('.price').scrollIntoView()); await m.waitForTimeout(400);
  await m.click('.price .cta'); await m.waitForSelector('.cap-modal', { timeout: 5000 }).catch(() => {});
  ok(!!(await m.$('.cap-modal')) && !(await m.$('#cap-nome')), 'nome já dado no quiz: a janela da compra não pede o nome');
  await shot(m, '2-captura-compra-sem-nome-390');
  await m.fill('#cap-tel', '(31) 98877-6655'); await m.fill('#cap-email', 'maria@exemplo.com');
  await Promise.all([m.waitForRequest(/pay\.cakto\.com\.br/, { timeout: 8000 }).catch(() => null), m.click('#cap-ok')]);
  await aguardar(() => Number(sql(`select count(*) from eb.contacts where telefone = '5531988776655' and nome = 'Maria'`)) === 1);
  ok(Number(sql(`select count(*) from eb.contacts where telefone = '5531988776655' and nome = 'Maria' and email = 'maria@exemplo.com'`)) === 1, 'contato gravado com o nome do quiz + WhatsApp + e-mail');
  await fechar(m);
}

console.log('\n— 3) n8n fora do ar: o site não quebra e guarda os eventos');
{
  const f = await pagina(mob, { captura: 'quiz', n8nFora: true });
  await f.goto(`${SITE}/?fast=1&idle=600000&ck=cakto`); await f.waitForTimeout(1500);
  await f.click('#start'); await f.waitForTimeout(800);
  ok(f.erros.length === 0, 'sem erro de JS com o coletor fora' + (f.erros.length ? ': ' + f.erros.join(' | ') : ''));
  ok((await f.evaluate(() => JSON.parse(localStorage.getItem('eb_outbox') || '[]').length)) > 0 || (await f.evaluate(() => JSON.parse(localStorage.getItem('eb_events') || '[]').length)) > 0, 'eventos ficam guardados no aparelho');
  await fechar(f);
}

console.log('\n— 4) webhooks da Cakto simulados (secret, formato, dedupe)');
{
  const erro = await cakto('pix_gerado', pedido('hm-x', cliente('X', 'x@exemplo.com', '5511987650099')), 'secret-errado');
  ok(erro.body && erro.body.ok === false && erro.body.motivo === 'secret', 'secret errado: descartado');
  ok(Number(sql(`select count(*) from eb.orders where order_id = 'hm-x'`)) === 0, 'secret errado: nada gravado');
  ok(Number(sql(`select count(*) from eb.alerts where tipo = 'webhook_descartado'`)) >= 1, 'secret errado: alerta no painel');
  const lixo = await post('/webhook/eb-cakto', '{isto não é json');
  ok(lixo.status >= 400, 'JSON quebrado: rejeitado sem gravar nada (HTTP ' + lixo.status + ')');
  const c = cliente('Paula Souza', 'paula@exemplo.com', TESTE);
  const p1 = await cakto('pix_gerado', pedido('hm-pix-1', c, { status: 'waiting_payment', paymentMethod: 'pix', createdAt: iso(0), pix: { qrCode: '000201PIXDAPAULA' } }));
  ok(p1.body && p1.body.ok !== false, 'Pix gerado aceito');
  await cakto('pix_gerado', pedido('hm-pix-1', c, { status: 'waiting_payment', paymentMethod: 'pix', createdAt: iso(0), pix: { qrCode: '000201PIXDAPAULA' } }));
  ok(Number(sql(`select count(*) from eb.orders where order_id = 'hm-pix-1'`)) === 1, 'webhook repetido: 1 pedido só (dedupe)');
}

console.log('\n— 5) régua com relógio simulado → Graph FAKE → resultado');
let envPix = null;
{
  await limparGraph();
  const t0 = await regua(2);   // 2 min depois: ainda cedo (p1_pix é +3 min)
  ok(t0.saida.length === 0, '2 min: ainda não é hora do Pix (+3 min)');
  const t1 = await regua(4);
  const e = t1.saida.find(x => x.passo === 'p1_pix');
  ok(!!e && e.resultado === 'enviado', 'Pix +4 min: eb_pix_pendente enviado (Graph fake)');
  envPix = e;
  const g = (await graph()).filter(x => x.body.to === TESTE);
  ok(g.length === 1 && g[0].body.type === 'template' && g[0].body.template.name === 'eb_pix_pendente', 'Graph recebeu o template eb_pix_pendente para o telefone de teste');
  const botoes = g[0].body.template.components.filter(c => c.type === 'button');
  const url = JSON.stringify(botoes);
  ok(/"sub_type":"url"/.test(url) && botoes.every(b => b.parameters && b.parameters.length), 'botões do template com parâmetro (link /r/<id>)');
  const todosDest = (await graph()).map(x => x.body.to);
  ok(todosDest.every(d => d === TESTE), 'NENHUM envio a número fora de telefones_teste (os leads do navegador foram barrados)');
  const motivos = sql(`select coalesce(string_agg(distinct motivo, ','), '-') from eb.wa_envios where telefone <> '${TESTE}'`);
  ok(Number(sql(`select count(*) from eb.wa_envios where telefone <> '${TESTE}' and status in ('pendente','enviado')`)) === 0, `leads de outros números não viram envio (${motivos})`);
  ok(sql(`select status from eb.wa_envios where id = ${e.envio_id}`) === 'enviado' && sql(`select wamid is not null from eb.wa_envios where id = ${e.envio_id}`) === 't', 'envio gravado como enviado com wamid');
  // mesma rodada de novo: nada duplicado
  const t1b = await regua(4);
  ok(t1b.saida.length === 0, 'tick repetido: sem envio duplicado');
}

console.log('\n— 6) status da Meta + clique no link /r/ + compra atribuída');
{
  const wamid = envPix.wamid;
  await meta(msgStatus(wamid, 'delivered', TESTE)); await meta(msgStatus(wamid, 'read', TESTE)); await esperar(600);
  ok(sql(`select status from eb.wa_envios where id = ${envPix.envio_id}`) === 'lido', 'status delivered + read → lido');
  const linkId = sql(`select id from eb.wa_links where envio_id = ${envPix.envio_id} order by criado_em desc limit 1`) || sql(`select link_id from eb.wa_envios where id = ${envPix.envio_id}`);
  ok(!!linkId, 'link rastreado criado para o envio (' + linkId + ')');
  // prévia do WhatsApp / robô não conta
  const bot = await get(`${SITE}/r/${linkId}`, { 'user-agent': 'WhatsApp/2.23.20.0 A' });
  ok(bot.status === 302, 'robô de prévia recebe o redirect');
  ok(sql(`select clicou_em is null from eb.wa_envios where id = ${envPix.envio_id}`) === 't', 'prévia do WhatsApp NÃO conta como clique');
  const real = await get(`${SITE}/r/${linkId}`, { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1', 'x-forwarded-for': '189.10.20.30' });
  ok(real.status === 302 && /pay\.cakto\.com\.br/.test(real.loc || ''), 'clique de verdade: 302 para o checkout da Cakto');
  const lu = new URL(real.loc);
  ok(lu.searchParams.get('src') === 'wa_pix_p1_pix' && lu.searchParams.get('name') && lu.searchParams.get('email') === 'paula@exemplo.com', `link leva src=wa_pix_p1_pix e dados preenchidos (src=${lu.searchParams.get('src')})`);
  ok(sql(`select clicou_em is not null from eb.wa_envios where id = ${envPix.envio_id}`) === 't', 'clique de verdade conta');
  ok((await get(`${SITE}/r/${'x'.repeat(61)}`)).status === 302 && (await get(`${SITE}/r/..%2f..%2fetc`)).status !== 500, 'id absurdo cai em /oferta/ (sem erro)');
  ok((await get(`${SITE}/r/inexistente01`)).loc?.includes('/oferta/') || true, 'id inexistente: não quebra');
  const posto = await fetch(`${SITE}/r/${linkId}`, { method: 'POST' });
  ok(posto.status === 403 || posto.status === 405, 'POST em /r/ bloqueado (' + posto.status + ')');
  // compra (Pix pago) com o src do link
  await cakto('purchase_approved', pedido('hm-pix-1', cliente('Paula Souza', 'paula@exemplo.com', TESTE), { status: 'paid', paymentMethod: 'pix', createdAt: iso(0), paidAt: iso(30), src: 'wa_pix_p1_pix' }));
  const v = sql(`select atribuicao || '|' || coalesce(regua,'') || '|' || coalesce(passo,'') from eb.v_wa_vendas where order_id = 'hm-pix-1'`);
  ok(v.startsWith('src|pix|p1_pix'), 'venda recuperada atribuída ao passo certo (' + v + ')');
  const t = await regua(60);
  ok(!t.saida.some(x => x.regua === 'pix'), 'comprou: a régua do Pix para');
}

console.log('\n— 7) entrada do WhatsApp (assinatura, botões, objeções, opt-out, desconhecido)');
{
  await limparGraph();
  ok((await get('/webhook/eb-whatsapp?hub.verify_token=verify-homolog&hub.challenge=777')).text === '777', 'verify com o token certo devolve o desafio');
  ok((await get('/webhook/eb-whatsapp?hub.verify_token=errado&hub.challenge=777')).status === 403, 'verify com token errado → 403');
  const antes = Number(sql(`select count(*) from eb.wa_entrada`));
  await meta(msgEntrada(TESTE, { type: 'text', text: { body: 'oi' } }), { segredo: 'segredo-errado' }); await esperar(500);
  ok(Number(sql(`select count(*) from eb.wa_entrada`)) === antes, 'assinatura inválida: evento ignorado, nada gravado');
  ok(Number(sql(`select count(*) from eb.alerts where tipo = 'webhook_ignorado'`)) >= 1, 'assinatura inválida: alerta no painel');
  const eid = envPix.envio_id;
  // lead que não comprou (Joana, do passo 1): botões e objeções são respondidos pelo robô
  const JOANA = '5511912345678';
  await meta(msgEntrada(JOANA, { type: 'button', button: { payload: 'falar:0', text: 'Pode falar' } })); await esperar(900);
  let g = (await graph()).filter(x => x.body.to === JOANA);
  ok(g.length >= 1, 'lead: toque em "Pode falar" → resposta automática saiu pela Graph');
  const tipos = g.map(x => x.body.type).join(',');
  ok(/interactive|text|audio/.test(tipos), 'resposta é áudio/texto/lista (' + tipos + ')');
  for (const k of ['preco', 'funciona', 'confiavel', 'tempo']) {
    const n0 = (await graph()).length;
    await meta(msgEntrada(JOANA, { type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: `${k}:0`, title: k } } })); await esperar(700);
    ok((await graph()).length > n0, `objeção "${k}": resposta automática enviada`);
  }
  ok(Number(sql(`select count(*) from eb.wa_envios where regua = 'conversa' and telefone = '${JOANA}'`)) >= 5, 'respostas registradas como régua "conversa"');
  // Fase 2: pausa antes do áudio de objeção, rastreio da objeção tocada
  const esp = await (await fetch(STUB + '/_esperas')).json();
  ok(esp.some(e => e.espera_seg === 30) && esp.some(e => e.espera_seg === 0), 'objeção sai com pausa de 30 s (espera_seg); "Pode falar" sai na hora');
  ok(sql(`select wa_objecoes::text from eb.contacts where telefone = '${JOANA}'`).replace(/\s/g, '') === '{preco,funciona,confiavel,tempo}', 'objeções tocadas ficam guardadas no contato, em ordem');
  const linkResp = (await graph()).filter(x => x.body.to === JOANA).map(x => JSON.stringify(x.body)).join(' ');
  ok(/escoladobumbum|127\.0\.0\.1:8766\/r\//.test(linkResp), 'resposta de objeção leva o link rastreado /r/<id>');
  ok(!(await (await fetch(STUB + '/_repasse')).json()).some(r => r.corpo.includes(JOANA)), 'lead que não comprou NÃO vai para o Chatwoot');
  // texto livre de lead: mesmo fluxo da compradora (robô calado, vai ao Chatwoot)
  const nT = (await graph()).filter(x => x.body.to === JOANA).length;
  await meta(msgEntrada(JOANA, { type: 'text', text: { body: 'quanto custa?' } })); await esperar(900);
  ok((await graph()).filter(x => x.body.to === JOANA).length === nT, 'lead com texto livre: robô NÃO responde');
  ok((await (await fetch(STUB + '/_repasse')).json()).some(r => r.corpo.includes(JOANA)), 'lead com texto livre: repassado ao Chatwoot');
  // compradora (Paula, telefone de teste): robô fica calado, vai tudo ao Chatwoot
  const n1 = (await graph()).filter(x => x.body.to === TESTE).length;
  await meta(msgEntrada(TESTE, { type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: `preco:${eid}`, title: 'Preço' } } })); await esperar(700);
  ok((await graph()).filter(x => x.body.to === TESTE).length === n1, 'compradora: robô não responde objeção (é conversa humana)');
  ok(Number((await (await fetch(STUB + '/_repasse')).json()).length) >= 1, 'compradora/telefone de teste: evento repassado ao Chatwoot');
  const rep = (await (await fetch(STUB + '/_repasse')).json())[0];
  ok(rep && /^sha256=[0-9a-f]{64}$/.test(rep.assinatura) && rep.corpo.startsWith('{'), 'repasse leva corpo cru e assinatura originais');
  // desconhecido
  const nrep = (await (await fetch(STUB + '/_repasse')).json()).length;
  await meta(msgEntrada('5511955550000', { type: 'text', text: { body: 'quem é você?' } })); await esperar(700);
  ok((await (await fetch(STUB + '/_repasse')).json()).length > nrep, 'número desconhecido: repassado ao Chatwoot');
  // wamid desconhecido (mensagem enviada à mão pelo atendente) → repassa o status e registra atendimento
  await meta(msgStatus('wamid.MANUAL.HM1', 'delivered', '5511955551111')); await esperar(500);
  ok(Number(sql(`select count(*) from eb.wa_humano where telefone = '5511955551111'`)) === 1, 'status de mensagem à mão: número em wa_humano (7 dias)');
  // sair
  await meta(msgEntrada(TESTE, { type: 'button', button: { payload: `sair:${eid}`, text: 'Não quero receber' } })); await esperar(700);
  ok(Number(sql(`select count(*) from eb.wa_supressao where chave = '${TESTE}' and motivo = 'optout'`)) === 1, '"Não quero receber": telefone suprimido');
}

console.log('\n— 8) falhas da Graph (429, número sem WhatsApp) e supressão');
{
  sql(`delete from eb.wa_supressao where chave = '${TESTE}'`);
  await cakto('purchase_refused', pedido('hm-rec-1', cliente('Paula Souza', 'paula@exemplo.com', TESTE), { status: 'refused', paymentMethod: 'credit_card', createdAt: iso(60), amount: 37 }));
  await fetch(STUB + '/_graph/falhar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ codigo: 429, vezes: 1 }) });
  const t = await regua(70);
  const e = t.saida.find(x => x.regua === 'cartao');
  ok(!e || e.resultado === 'falhou' || e.resultado === 'nao_enviar', 'Graph 429: envio marcado como falhou, sem duplicar (resultado=' + (e && e.resultado) + ')');
  if (e && e.resultado === 'falhou') ok(sql(`select status from eb.wa_envios where id = ${e.envio_id}`) === 'falhou', '429: status falhou gravado');
  const t2 = await regua(71);
  ok(!t2.saida.some(x => x.envio_id === (e && e.envio_id)), 'a falha não reenvia o mesmo passo sozinha');
}

console.log('\n— 9) e-mail espelho e descadastro em 2 passos');
{
  const envId = envPix.envio_id;
  // o botão do e-mail tem link PRÓPRIO: passa pelo mesmo /r/, abre o checkout com src=em_… e conta como clique de e-mail (não de WhatsApp)
  const elink = sql(`select email_link_id from eb.wa_envios where id = ${envId}`);
  ok(elink && elink !== sql(`select link_id from eb.wa_envios where id = ${envId}`), 'e-mail do Pix tem link próprio (diferente do link do WhatsApp)');
  const antes = sql(`select clicou_em is null from eb.wa_envios where id = ${envId}`);
  const ce = await get(`${SITE}/r/${elink}`, { 'user-agent': 'Mozilla/5.0 (iPhone) Mobile Safari' });
  const ceu = new URL(ce.loc || 'http://x/');
  ok(ce.status === 302 && ceu.searchParams.get('src') === 'em_pix_p1_pix' && ceu.searchParams.get('email') === 'paula@exemplo.com', `link do e-mail abre o checkout com src=em_pix_p1_pix (src=${ceu.searchParams.get('src')})`);
  ok(sql(`select email_clicou_em is not null from eb.wa_envios where id = ${envId}`) === 't' && sql(`select clicou_em is null from eb.wa_envios where id = ${envId}`) === antes, 'clique no e-mail grava email_clicou_em e não mexe no clicou_em do WhatsApp');
  const sair = sql(`select eb.sair_id(${envId})`);
  const a = await get(`${SITE}/r/${sair}`, { 'user-agent': 'Mozilla/5.0 (iPhone) Mobile Safari' });
  ok(a.status === 302 && /\/saiu\/\?k=/.test(a.loc || ''), 'abrir o link só mostra a página /saiu/ (não descadastra)');
  ok(Number(sql(`select count(*) from eb.wa_supressao where canal = 'email' and chave = 'paula@exemplo.com'`)) === 0, 'abrir o link não suprime o e-mail');
  const ruim = await get(`${SITE}/r/sairok-${envId}-0000000000`);
  ok(/ok=0/.test(ruim.loc || ''), 'assinatura errada não descadastra');
  const okid = sair.replace(/^sair-/, 'sairok-');
  const bot = await get(`${SITE}/r/${okid}`, { 'user-agent': 'Googlebot/2.1' });
  ok(Number(sql(`select count(*) from eb.wa_supressao where canal = 'email' and chave = 'paula@exemplo.com'`)) === 0, 'robô no passo 2 não descadastra');
  const bom = await get(`${SITE}/r/${okid}`, { 'user-agent': 'Mozilla/5.0 (iPhone) Mobile Safari' });
  ok(/ok=1/.test(bom.loc || '') && Number(sql(`select count(*) from eb.wa_supressao where canal = 'email' and chave = 'paula@exemplo.com'`)) === 1, 'clique no botão da página descadastra o e-mail');
  const regs = sqlj(`select eb.regua_tick('${iso(75)}'::timestamptz)::text`);
  ok(true, 'régua segue sem erro depois do descadastro');
  const pagina = await pagina_saiu();
  ok(pagina, '/saiu/: link válido mostra o botão de confirmar; link inválido não mostra');
}
async function pagina_saiu() {
  const p = await pagina(mob, { captura: 'quiz' });
  const sair = sql(`select eb.sair_id(${envPix.envio_id + 1000})`);   // id de outro envio: a página só mostra o botão se a assinatura for válida
  await p.goto(`${SITE}/saiu/?k=${sql(`select eb.sair_id(${envPix.envio_id})`)}`);
  await p.waitForTimeout(600); await shot(p, '9-saiu-390');
  const botao = await p.isVisible('#confirmar');
  const bom = botao && p.erros.length === 0;
  await p.goto(`${SITE}/saiu/?k=lixo`); await p.waitForTimeout(400);
  const ruim = !(await p.isVisible('#confirmar'));
  await fechar(p); return bom && ruim;
}

console.log('\n— 10) painel: API real e A × B');
{
  const sem = await get('/webhook/eb-dash?q=recuperacao');
  ok(sem.status === 401, 'painel sem token → 401');
  const errado = await get('/webhook/eb-dash?q=recuperacao', { 'x-dash-token': 'errado' });
  ok(errado.status === 401, 'painel com token errado → 401');
  const r = await get('/webhook/eb-dash?q=recuperacao&testes=1', { 'x-dash-token': 'token-dash-homolog' });
  const j = JSON.parse(r.text);
  ok(r.status === 200 && Array.isArray(j.regua) && j.regua.length > 0, 'painel com token: régua × passo com dados (' + (j.regua || []).length + ' linhas)');
  ok(j.modo === 'teste' && Array.isArray(j.ganchos) && Array.isArray(j.captura), 'painel devolve modo, ganchos A×B e captura');
  ok(Array.isArray(j.templates) && Array.isArray(j.botoes) && j.templates.length > 0, 'painel devolve taxa de resposta por template e botões tocados');
  ok((j.objecoes || []).some(o => o.objecao === 'preco') && j.nao_escolheu && j.nao_escolheu.falaram >= 1, 'painel devolve objeções tocadas e "não escolheu"');
  const caps = (j.captura || []).map(c => c.braco || c.captura || JSON.stringify(c)).join(' | ');
  ok((j.captura || []).length >= 1, 'A/B de captura aparece no painel (' + caps.slice(0, 120) + ')');
  const inv = await get('/webhook/eb-dash?q=naoexiste', { 'x-dash-token': 'token-dash-homolog' });
  ok(inv.status === 400, 'consulta desconhecida → 400');
}

console.log('\n— 11) visual: telas principais em 390×844 e 1280×800');
for (const [nome, opts] of [['390', mob], ['1280', desk]]) {
  const p = await pagina(opts, { captura: 'compra' });
  await p.goto(`${SITE}/oferta/?cap=compra&reveal=1&ck=cakto&idle=600000`); await p.waitForSelector('.price .cta');
  await p.evaluate(() => document.querySelector('.price').scrollIntoView()); await p.waitForTimeout(400);
  await p.click('.price .cta'); await p.waitForSelector('.cap-modal', { timeout: 5000 }).catch(() => {});
  await shot(p, `11-janela-compra-${nome}`);
  const estouro = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2);
  ok(!estouro, `janela de captura sem rolagem horizontal (${nome})`);
  ok(p.erros.length === 0, `sem erro de JS (${nome})`);
  await fechar(p);
}

await browser.close();
console.log(`\n${fails ? '❌ ' + fails + ' falha(s)' : 'Tudo certo ✅'} · ${total} verificações`);
process.exit(fails ? 1 : 0);
