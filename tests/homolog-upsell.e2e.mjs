/* Homologação LOCAL do upsell só VSL, do quiz à mensagem do dia seguinte: navegador → site → n8n falso → banco → régua → Graph falsa → link da mensagem → site.
   Nada sai para fora. Antes:  UPSELL=1 sh scripts/homolog/up.sh      Rodar:  node tests/homolog-upsell.e2e.mjs      Parar:  sh scripts/homolog/down.sh
   Partes: A) cada compradora no navegador, agora · B) o relógio delas volta para ontem às 10h · C) 48 horas de régua ·
   D) os links das mensagens abertos no navegador · E) depois da compra pelo link, a régua para. */
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import { mkdirSync } from 'fs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const SITE = 'http://127.0.0.1:8766', STUB = 'http://127.0.0.1:8787';
const ENV = { ...process.env, PGHOST: process.env.PGHOST || '/var/tmp/ebpg', PGPORT: process.env.PGPORT || '5499', PGUSER: process.env.PGUSER || 'postgres' };
const SHOTS = process.env.SHOTS || '';
let fails = 0, total = 0;
const ok = (c, m) => { total++; console.log(`${c ? '✅' : '❌'} ${m}`); if (!c) fails++; };
const sql = q => execFileSync('psql', ['-d', 'eb_homolog', '-At', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-c', q], { env: ENV, encoding: 'utf8', maxBuffer: 1 << 27 }).trim();
const sqlj = q => JSON.parse(sql(q) || 'null');
const lit = o => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;
const esperar = ms => new Promise(r => setTimeout(r, ms));
const aguardar = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await esperar(250); } return false; };
const shot = async (p, n) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true }).catch(() => {}); } };

/* ---------- navegador com o n8n e a Cakto falsos ---------- */
const browser = await chromium.launch();
const mob = { ...devices['iPhone 13'], reducedMotion: 'reduce' }; delete mob.defaultBrowserType;
async function pagina() {
  const ctx = await browser.newContext(mob);
  /* sendBeacon DE VERDADE, só que para o n8n falso: prova que a saída no meio do vídeo chega ao banco com a página já fechada */
  await ctx.addInitScript(stub => { const real = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = (u, d) => real(String(u).replace('https://n8n.automato.pro', stub), d); }, STUB);
  await ctx.route(/connect\.facebook\.net|facebook\.com\/tr|posthog\.com|caktoscripts\.nyc3/, r => r.abort());
  const p = await ctx.newPage(); p.erros = []; p.cakto = [];
  await ctx.route(/pay\.cakto\.com\.br/, async r => { p.cakto.push(r.request().url()); await r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>checkout cakto (falso)</h1>' }).catch(() => {}); });
  await ctx.route('https://n8n.automato.pro/webhook/**', async r => {
    const rq = r.request(), u = new URL(rq.url());
    const resp = await fetch(STUB + u.pathname + u.search, { method: rq.method(), headers: { 'content-type': rq.headers()['content-type'] || 'text/plain', 'user-agent': rq.headers()['user-agent'] || '' }, body: rq.method() === 'GET' ? undefined : rq.postData() });
    await r.fulfill({ status: resp.status, headers: { 'content-type': resp.headers.get('content-type') || 'application/json', 'access-control-allow-origin': '*' }, body: await resp.text() }).catch(() => {});
  });
  p.on('pageerror', e => p.erros.push(String(e)));
  return p;
}
const visivel = (p, s, ms = 15000) => p.waitForSelector(s, { state: 'visible', timeout: ms });
const fechar = async p => { ok(!p.erros.length, 'sem erro de JS' + (p.erros.length ? ': ' + p.erros.join(' | ') : '')); await p.context().unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {}); await p.context().close().catch(() => {}); };

/* ---------- Cakto falsa: o webhook ---------- */
const FRONT = { id: '307c4f62-5de7-4575-b01e-a0a437c0dc6c', name: 'Efeito Biquíni' }, ACEL = { id: '8a20c2b8-1fbb-4fab-af35-942ae815e624', name: 'Acelerador Bumbum Cheio' };
const mail = n => `${n}@exemplo.com`;
let nTel = 0; const TEL = {};
const cliente = n => ({ name: n[0].toUpperCase() + n.slice(1) + ' Silva', email: mail(n), phone: TEL[n] = TEL[n] || '55119' + String(87000000 + ++nTel) });
const cakto = async (event, data) => { const r = await fetch(STUB + '/webhook/eb-cakto', { method: 'POST', body: JSON.stringify({ secret: 'segredo-homolog', event, data }) }); const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j)); return j; };
const agora = () => new Date().toISOString();
const front = (n, { metodo = 'pix', sck = '', ev = 'purchase_approved', extra = {} } = {}) => cakto(ev, { id: 'front-' + n + '-0001', sck, customer: cliente(n), offer: { id: '6qqyuyb', price: 37 }, offer_type: 'main', product: FRONT,
  status: ev === 'purchase_approved' ? 'paid' : ev === 'pix_gerado' ? 'waiting_payment' : 'refused', paymentMethod: metodo, amount: 37.99, charged_fees: '0.99', createdAt: agora(), ...(ev === 'purchase_approved' ? { paidAt: agora() } : {}), ...extra });
const bia = (n, tipo, { ev = 'purchase_approved', metodo = 'pix', id = `bia-${tipo}-${n}` } = {}) => cakto(ev, { id, customer: cliente(n), offer: { id: tipo === 'oferta' ? 'qtkoksn' : 'tfjsxbn' }, offer_type: tipo === 'oferta' ? 'upsell' : 'downsell', product: ACEL,
  status: ev === 'purchase_approved' ? 'paid' : 'refused', paymentMethod: metodo, amount: tipo === 'oferta' ? 97 : 47, createdAt: agora(), ...(ev === 'purchase_approved' ? { paidAt: agora() } : {}) });
const pedidoPix = n => sql(`select order_id from eb.orders where email = '${mail(n)}' and order_id like 'pix-up-%' order by criado_em desc limit 1`);
const pagarPix = async (n, tipo) => bia(n, tipo, { id: pedidoPix(n) });
const temEvento = (n, nome) => aguardar(() => Number(sql(`select count(*) from eb.events e join eb.contact_visitors v using (visitor_id) join eb.contacts c using (contact_id) where c.email = '${mail(n)}' and e.name = '${nome}'`)) > 0);
const noApp = async (n, esperado, msg) => { const p = await pagina(); await p.goto(`${SITE}/app/?email=${encodeURIComponent(mail(n))}`); await p.waitForTimeout(1800);
  const t = await p.textContent('body'); const tela = t.includes('Antes do seu app') ? 8 : t.includes('Mas espera') ? 9 : 0; ok(tela === esperado, `${msg} (tela ${tela || 'do app'})`); if (tela) await shot(p, `app-${n}-${tela}`); return p; };

console.log('\n— A) cada compradora no navegador');
const personas = {
  /* do quiz até a oferta de R$ 97 no Pix */
  async ana() {
    const p = await pagina();
    await p.goto(`${SITE}/?fast=1&ck=cakto&idle=600000&utm_source=facebook&utm_campaign=hmlg`);
    await p.click('#start');
    for (let g = 0; g < 120 && !/\/oferta\//.test(p.url()); g++) {
      await p.waitForTimeout(120);
      try {
        if (await p.$('#wa')) { await p.fill('#wa', '(11) 98700-0777'); await p.click('#cont'); await p.waitForTimeout(400); continue; }
        if (await p.$('#nm')) { await p.fill('#nm', 'Ana'); await p.click('#cont'); continue; }
        if (await p.$('#pl')) { await p.click('#cont'); continue; }
        if (await p.$('.opt.multi')) { await p.click('.opt.multi >> nth=0'); await p.click('#cont'); continue; }
        if (await p.$('.opt')) { await p.click('.opt >> nth=0', { timeout: 1500 }); await p.waitForTimeout(250); continue; }
        if (await p.$('#cont')) { await p.click('#cont', { timeout: 1500 }); continue; }
      } catch (e) { /* a tela trocou no meio do toque */ }
    }
    ok(/\/oferta\//.test(p.url()), 'ana: quiz inteiro → página de venda');
    await p.goto(`${SITE}/oferta/?reveal=1&ck=cakto&idle=600000`); await visivel(p, '.price .cta', 20000);
    const sck = await p.evaluate(() => JSON.parse(localStorage.getItem('eb_vid') || 'null') || Object.entries(localStorage).map(([k, v]) => /vid|visitor/.test(k) ? v.replace(/"/g, '') : '').find(Boolean));
    TEL.ana = '5511987000777';
    await front('ana', { sck });
    await p.goto(`${SITE}/upsell/?email=${encodeURIComponent(mail('ana'))}&fast=1`);
    await visivel(p, '#selo'); ok((await p.textContent('#selo')).includes('Ana'), 'ana: comprou → vídeo na hora, com o nome');
    await visivel(p, '#preco', 45000);
    ok(/você respondeu no teste, ana/i.test(await p.textContent('#up')), 'ana: a oferta usa as respostas do quiz dela');
    await p.click('#preco #sim', { force: true }); await visivel(p, '.an-pix svg');
    ok(sql(`select status || '|' || oferta_id from eb.orders where order_id = '${pedidoPix('ana')}'`) !== '' , 'ana: Pix de R$ 97 na tela e o pedido no banco');
    await pagarPix('ana', 'oferta');
    await visivel(p, '#bia'); ok(true, 'ana: pagou → tela "comprou" sozinha'); await shot(p, 'ana-6');
    await p.click('.pc-hor [data-h="noite"]');
    ok(await aguardar(() => sql(`select count(*) from eb.forms where tipo = 'bia_horario' and email = '${mail('ana')}'`) === '1'), 'ana: escolheu à noite → gravado no banco');
    await temEvento('ana', 'upsell_fim'); await fechar(p);
    await fechar(await noApp('ana', 0, 'ana: terminou o upsell → o app abre antes dos 15 min'));
  },
  /* front no cartão → 1 clique */
  async bruna() {
    await front('bruna', { metodo: 'credit_card' });
    const p = await pagina(); await p.route(/acomp\.mp4/, r => r.abort());
    await p.goto(`${SITE}/upsell/?email=${encodeURIComponent(mail('bruna'))}`); await visivel(p, '#preco'); await p.click('#sim');
    await p.waitForSelector('cakto-upsell-accept', { state: 'attached', timeout: 8000 });
    const volta = await p.getAttribute('cakto-upsell-accept', 'upsell-accept-url');
    await bia('bruna', 'oferta', { metodo: 'credit_card' });
    await p.goto(volta.replace(/^https?:\/\/[^/]+/, SITE)); await visivel(p, '#bia'); ok(true, 'bruna: cartão → 1 clique → comprou');
    await temEvento('bruna', 'upsell_fim'); await fechar(p);
  },
  /* recusa tudo */
  async carla() {
    await front('carla'); const p = await pagina();
    await p.goto(`${SITE}/upsell/?email=${encodeURIComponent(mail('carla'))}`); await visivel(p, '#selo');
    await p.evaluate(() => history.back()); await visivel(p, '.pc-modal'); await p.click('#sair');
    await visivel(p, '.an-downsell #preco'); await p.click('#nao'); await visivel(p, 'text=Seu acesso está liberado'); ok(true, 'carla: sai do vídeo → downsell → recusa → acesso liberado');
    await temEvento('carla', 'upsell_fim'); await fechar(p);
    await fechar(await noApp('carla', 0, 'carla: recusou tudo → o app abre na hora'));
  },
  /* recusa os R$ 97 e compra os R$ 47 */
  async diana() {
    await front('diana'); const p = await pagina(); await p.route(/acomp\.mp4/, r => r.abort());
    await p.goto(`${SITE}/upsell/?email=${encodeURIComponent(mail('diana'))}`); await visivel(p, '#preco'); await p.click('#nao');
    await visivel(p, '.an-downsell #sim'); await p.click('#sim'); await visivel(p, '.an-pix svg'); await pagarPix('diana', 'downsell');
    await visivel(p, '#bia'); ok(true, 'diana: "Não" nos R$ 97 → Pix de R$ 47 → comprou'); await temEvento('diana', 'upsell_fim'); await fechar(p);
  },
  /* gera o Pix da Bia e some */
  async elis() {
    await front('elis'); const p = await pagina(); await p.route(/acomp\.mp4/, r => r.abort());
    await p.goto(`${SITE}/upsell/?email=${encodeURIComponent(mail('elis'))}`); await visivel(p, '#preco'); await p.click('#sim'); await visivel(p, '.an-pix svg');
    ok(true, 'elis: gerou o Pix de R$ 97 e fechou'); await esperar(900); await fechar(p);
  },
  /* cartão recusado no 1 clique */
  async fabi() {
    await front('fabi', { metodo: 'credit_card' }); const p = await pagina(); await p.route(/acomp\.mp4/, r => r.abort());
    await p.goto(`${SITE}/upsell/?email=${encodeURIComponent(mail('fabi'))}`); await visivel(p, '#preco'); await p.click('#sim');
    await p.waitForSelector('cakto-upsell-accept', { state: 'attached', timeout: 8000 }); await bia('fabi', 'oferta', { ev: 'purchase_refused', metodo: 'credit_card' });
    ok(true, 'fabi: cartão recusado no 1 clique'); await esperar(900); await fechar(p);
  },
  /* abre o vídeo em outro navegador (sem o visitor_id do checkout) e fecha no meio */
  async gabi() {
    await front('gabi', { sck: 'outro-navegador-gabi-01' }); const p = await pagina();
    await p.goto(`${SITE}/upsell/?email=${encodeURIComponent(mail('gabi'))}&fast=1`); await visivel(p, '#selo'); await p.waitForTimeout(2500);
    await p.goto(`${SITE}/legal/`); ok(await temEvento('gabi', 'vsl_saida'), 'gabi: fechou no meio do vídeo → o banco sabe o ponto exato');
    const s = sqlj(`select e.props from eb.events e join eb.contact_visitors v using (visitor_id) join eb.contacts c using (contact_id) where c.email = '${mail('gabi')}' and e.name = 'vsl_saida' order by e.ts desc limit 1`);
    ok(s && s.seg > 5 && !!s.trecho, `gabi: saiu no segundo ${s && s.seg}, trecho "${s && s.trecho}"`); await fechar(p);
    await fechar(await noApp('gabi', 8, 'gabi: app antes dos 15 min → pede o vídeo'));
  },
  /* nunca abre a página */
  async helena() { await front('helena'); await fechar(await noApp('helena', 8, 'helena: app antes dos 15 min → pede o vídeo')); },
  /* reembolso */
  async iris() { await front('iris'); await cakto('refund', { id: 'front-iris-0001', customer: cliente('iris'), offer: { id: '6qqyuyb' }, offer_type: 'main', product: FRONT, status: 'refunded', paymentMethod: 'pix', amount: 37.99 }); ok(true, 'iris: pediu reembolso'); },
  /* não compradora: Pix do front pendente */
  async julia() { await front('julia', { ev: 'pix_gerado', extra: { pix: { qrCode: 'PIX-JULIA', expirationDate: new Date(Date.now() + 60 * 60000).toISOString() } } }); ok(true, 'julia: gerou o Pix do Efeito Biquíni e não pagou'); },
};
await Promise.all([['ana', 'elis'], ['bruna', 'carla', 'iris'], ['diana', 'fabi', 'julia'], ['gabi', 'helena']].map(async g => {
  for (const n of g) { try { await personas[n](); } catch (e) { ok(false, `${n}: ${e.message.split('\n')[0]}`); } }
}));

console.log('\n— B) o relógio volta para ontem às 10h (São Paulo)');
sql(`do $$ declare d interval; t record; s text; begin
  select min(pago_em) - (((now() at time zone 'America/Sao_Paulo')::date - 1) + time '10:00') at time zone 'America/Sao_Paulo' into d from eb.orders where status = 'paid';
  for t in select c.table_name, string_agg(format('%1$I = %1$I - %2$L::interval', c.column_name, d), ', ') cols from information_schema.columns c join information_schema.tables b using (table_schema, table_name)
           where c.table_schema = 'eb' and b.table_type = 'BASE TABLE' and c.data_type = 'timestamp with time zone' and c.is_generated = 'NEVER'
             and c.table_name in ('orders', 'order_events', 'events', 'forms', 'contacts', 'contact_visitors', 'visitors', 'quiz', 'acompanhamento', 'wa_envios') group by 1 loop
    execute format('update eb.%I set %s', t.table_name, t.cols);
  end loop;
  /* cada uma comprou exatamente às 10h00 */
  update eb.config set valor = to_char((valor::timestamptz - d - interval '1 hour') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') where chave = 'upsell_vsl_desde';
end $$`);
const BASE = Date.parse(sql(`select to_char(((((now() at time zone 'America/Sao_Paulo')::date - 1) + time '10:00') at time zone 'America/Sao_Paulo') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`));
const inicio = Object.fromEntries((sqlj(`select jsonb_agg(jsonb_build_array(split_part(email, '@', 1), extract(epoch from pago_em) * 1000)) from eb.orders where produto = 'front' and status = 'paid'`) || []));
ok(Object.keys(inicio).length === 8, `8 compradoras com o front pago (${Object.keys(inicio)})`);
const saidas = [];
async function andar(de, ate, passo = 5) {
  for (let m = de; m <= ate; m += passo) {
    const t = new Date(BASE + m * 60000).toISOString();
    const r = sqlj(`select eb.regua_tick('${t}'::timestamptz)`);
    const lote = r.envios || []; if (!lote.length) continue;
    const res = [];
    for (const e of lote) {
      const n = Object.keys(TEL).find(k => mail(k) === (e.email && e.email.para) || TEL[k] === e.telefone) || '?';
      saidas.push({ n, m, regua: e.regua, passo: e.passo, wa: !!e.telefone && (e.mensagens || []).length > 0, em: !!(e.email && e.email.para), id: e.envio_id, e });
      if (e.telefone && (e.mensagens || []).length) {
        const g = await (await fetch(`${STUB}/graph/v27.0/1/messages`, { method: 'POST', headers: { connection: 'close' }, body: JSON.stringify({ messaging_product: 'whatsapp', to: e.telefone, ...e.mensagens[0] }) })).json();
        res.push({ envio_id: e.envio_id, canal: 'whatsapp', ok: true, wamid: g.messages[0].id });
      }
      if (e.email && e.email.para) res.push({ envio_id: e.envio_id, canal: 'email', ok: true });
    }
    sql(`update eb.wa_envios set criado_em = '${t}' where criado_em > now() - interval '1 minute';` + res.map(x => `select eb.wa_resultado(${lit(x)});`).join(''));
  }
}
const quando = (n, passo, c) => { const s = saidas.find(x => x.n === n && x.passo === passo && x[c]); return s ? s.m : null; };
const lista = n => saidas.filter(x => x.n === n).map(x => `${x.passo}${x.wa ? '·wa' : ''}${x.em ? '·email' : ''}@${x.m}`).join('  ');
console.log('\n— C) 48 horas de régua');
await andar(0, 240); await andar(270, 48 * 60, 30);
for (const n of Object.keys(TEL)) console.log(`   ${n}: ${lista(n) || '(nada)'}`);
const perto = (v, alvo, folga = 10) => v !== null && v >= alvo - 1 && v <= alvo + folga;
for (const n of ['ana', 'bruna', 'carla', 'diana', 'elis', 'fabi', 'gabi', 'helena']) {
  const q = quando(n, 'a1_acesso', 'em'); ok(perto(q, 15, 10) && quando(n, 'a1_acesso', 'wa') === null, `${n}: e-mail do acesso ${q} min depois da compra, sem WhatsApp`);
}
ok(perto(quando('helena', 'v1_video', 'wa'), 0) && perto(quando('helena', 'v1_video', 'em'), 180, 15), `helena não abriu a página: WhatsApp do vídeo aos ${quando('helena', 'v1_video', 'wa')} min e e-mail aos ${quando('helena', 'v1_video', 'em')}`);
ok(['ana', 'bruna', 'carla', 'diana', 'elis', 'fabi', 'gabi'].every(n => !saidas.some(x => x.n === n && x.regua === 'video')), 'quem abriu a página não recebe "você não viu o vídeo" (nem a gabi, em outro navegador)');
ok(perto(quando('elis', 'x1_pix', 'wa'), 15, 12) && quando('elis', 'x1_pix', 'em') >= 40 && quando('elis', 'x1_pix', 'em') <= 60, `elis: Pix da Bia no WhatsApp aos ${quando('elis', 'x1_pix', 'wa')} e e-mail aos ${quando('elis', 'x1_pix', 'em')}`);
ok(perto(quando('fabi', 'x1_recusado', 'wa'), 5, 12) && perto(quando('fabi', 'x1_recusado', 'em'), 65, 15), `fabi: cartão recusado no WhatsApp aos ${quando('fabi', 'x1_recusado', 'wa')} e e-mail aos ${quando('fabi', 'x1_recusado', 'em')}`);
ok(perto(quando('carla', 'd1_downsell', 'wa'), 90, 12) && perto(quando('carla', 'd1_downsell', 'em'), 210, 15), `carla: Bia por R$ 47 no WhatsApp aos ${quando('carla', 'd1_downsell', 'wa')} e e-mail aos ${quando('carla', 'd1_downsell', 'em')}`);
ok(['ana', 'bruna', 'diana', 'elis', 'fabi', 'gabi', 'helena'].every(n => quando(n, 'd1_downsell', 'wa') === null && quando(n, 'd1_downsell', 'em') === null), 'ninguém mais recebe a Bia por R$ 47');
ok(perto(quando('julia', 'p1_pix', 'wa'), 15, 12) && quando('julia', 'p1_pix', 'em') >= 40 && quando('julia', 'p1_pix', 'em') <= 60, `julia: Pix do Efeito Biquíni no WhatsApp aos ${quando('julia', 'p1_pix', 'wa')} e e-mail aos ${quando('julia', 'p1_pix', 'em')}`);
ok(!saidas.some(x => x.n === 'iris' && x.regua !== 'reembolso'), 'iris (reembolso) só recebe a mensagem do reembolso');
ok(!saidas.some(x => x.wa && x.em), 'WhatsApp e e-mail nunca saem juntos');
ok(!saidas.some(x => x.wa && saidas.some(y => y !== x && y.n === x.n && y.em && y.m === x.m && y.passo === x.passo)), 'nem o mesmo passo no mesmo horário');
ok(saidas.filter(x => x.wa && !['conversa', 'acompanhamento'].includes(x.regua)).every(x => ['pix', 'cartao', 'video', 'bia_pix', 'bia_cartao', 'downsell_ficha', 'compra', 'quebra', 'reembolso'].includes(x.regua)), 'WhatsApp só nas mensagens que vendem');
const bumps = c => saidas.filter(x => x.passo === 'b1b_bumps' && x[c]).map(x => x.m), de19 = bumps('wa'), de8 = bumps('em');
ok(de19.length === 8 && de19.every(m => m === 1980) && de8.length === 8 && de8.every(m => m >= 2760 && m <= 2790), `dia seguinte: Lisinho + Cadeira no WhatsApp às 19h (${de19.length}) e no e-mail às 8h do outro dia (${de8.length})`);

console.log('\n— D) os links das mensagens no navegador');
const link = (n, passo, canal) => sql(`select l.id from eb.wa_links l join eb.wa_envios w on w.id = l.envio_id join eb.contacts c on c.contact_id = w.contact_id where c.email = '${mail(n)}' and w.passo = '${passo}' and l.canal = '${canal}' order by l.id limit 1`);
const abrir = async (n, passo, canal) => { const p = await pagina(); const id = link(n, passo, canal); await p.goto(`${SITE}/r/${id}`); return p; };
{ const p = await abrir('helena', 'v1_video', 'whatsapp'); await visivel(p, '#selo'); ok((await p.textContent('#selo')).includes('Helena') && !p.url().includes('exemplo.com'), 'link do vídeo (WhatsApp) → tela 1 com o nome dela, sem e-mail na barra'); await fechar(p); }
{ const p = await abrir('carla', 'd1_downsell', 'whatsapp'); await visivel(p, '.an-downsell #sim'); ok(true, 'link da Bia por R$ 47 (WhatsApp) → direto no downsell');
  await p.click('#sim'); await visivel(p, '.an-pix svg'); await pagarPix('carla', 'downsell'); await visivel(p, '#bia'); ok(true, 'carla comprou pela mensagem'); await fechar(p); }
{ const p = await abrir('carla', 'd1_downsell', 'email'); await visivel(p, '#up'); await p.waitForTimeout(1500); ok(!(await p.$('.an-downsell #sim')), 'link do e-mail depois de comprar: não oferece de novo'); await fechar(p); }
for (const [n, passo, of] of [['elis', 'x1_pix', 'qtkoksn'], ['fabi', 'x1_recusado', 'qtkoksn']]) for (const c of ['whatsapp', 'email']) {
  const r = await fetch(`${SITE}/r/${link(n, passo, c)}`, { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (iPhone) Mobile Safari' } }), u = r.headers.get('location') || '';   // sem abrir a Cakto de verdade
  ok(r.status === 302 && u.startsWith('https://pay.cakto.com.br/' + of) && u.includes(`src=${c === 'email' ? 'em' : 'wa'}_bia`), `${n}: link do ${c} → checkout da oferta certa`); }
{ const p = await abrir('gabi', 'a1_acesso', 'email'); await p.waitForTimeout(2500); const t = await p.textContent('body'); ok(/\/app\//.test(p.url()) && !t.includes('Antes do seu app'), 'link do acesso (e-mail) → o app, já aberto'); await shot(p, 'gabi-app'); await fechar(p); }
{ const p = await noApp('elis', 0, 'elis depois dos 15 min: já viu o vídeo → app direto'); await fechar(p); }

console.log('\n— E) quem comprou pela mensagem para de receber a oferta');
{ const antes = saidas.length; await andar(48 * 60 + 30, 56 * 60, 60);
  const depois = saidas.slice(antes).filter(x => x.n === 'carla' && ['downsell_ficha', 'bia_pix', 'bia_cartao'].includes(x.regua)); ok(!depois.length, 'carla: nenhuma oferta da Bia depois da compra ' + depois.map(x => x.passo)); }
ok(Number(sql(`select count(*) from eb.alerts where tipo not in ('webhook_descartado')`)) === 0, 'nenhum alerta no banco: ' + sql(`select string_agg(distinct tipo, ',') from eb.alerts`));

await browser.close();
console.log(`\n${fails ? '❌ ' + fails + ' falha(s)' : 'Tudo certo ✅'} · ${total} verificações`);
process.exit(fails ? 1 : 0);
