// Homologação LOCAL: imita os webhooks do n8n (mesmas funções SQL que os workflows chamam) + a Graph API.
// Não é produção: serve para testar site, banco e régua no navegador sem enviar nada real.
// Uso: PGHOST=/var/tmp/ebpg PGPORT=5499 PGUSER=postgres PGDATABASE=eb_homolog node scripts/homolog/stub.mjs [porta]
// Rotas n8n: /webhook/eb-collect|eb-form|eb-cakto|eb-dash|eb-r|eb-progresso|eb-acesso|eb-pix-info|eb-pix-criar|eb-pix-status   (CORS aberto, só local)
// Graph: POST /graph/<v>/<phone>/messages  → grava em graph.log (JSONL), responde com wamid fake.
//        GET /_graph  → chamadas gravadas · POST /_graph/falhar {codigo,vezes} → próximas N respostas falham · POST /_graph/limpar
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const PORT = +(process.argv[2] || 8787);
const LOG = process.env.GRAPH_LOG || '/tmp/graph.log';
let falha = { codigo: 0, vezes: 0 };
const esperas = [];   // pausas (espera_seg) que o Wait do n8n aplicaria antes de cada resposta automática
const repasses = [];   // o que o workflow repassaria ao Chatwoot (corpo + assinatura)
let seq = 0;

function sql(query, vars) {
  return new Promise((ok, err) => {
    const a = ['-X', '-At', '-q', '-v', 'ON_ERROR_STOP=1'];
    for (const [k, v] of Object.entries(vars || {})) a.push('-v', `${k}=${v}`);
    const p = spawn('psql', a);
    let out = '', er = '';
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => er += d);
    p.on('close', c => c === 0 ? ok(out.trim()) : err(new Error(er || ('psql ' + c))));
    p.stdin.end(query);
  });
}
const json = (r, code, o, h) => { r.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', ...(h || {}) }); r.end(JSON.stringify(o)); };
const body = req => new Promise(ok => { const c = []; req.on('data', d => c.push(d)); req.on('end', () => ok(Buffer.concat(c).toString('utf8'))); });
const ip = req => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString();

// Mesma lógica do workflow `Escola · WhatsApp entrada`: verify, assinatura (no banco), status/mensagem → SQL, respostas pela Graph, repasse.
async function enviarGraph(telefone, msg) {
  const j = Object.assign({ messaging_product: 'whatsapp', recipient_type: 'individual', to: telefone }, msg);
  fs.appendFileSync(LOG, JSON.stringify({ t: new Date().toISOString(), phone_id: 'resposta', body: j }) + '\n');
  if (falha.vezes > 0) { falha.vezes--; return { ok: false, erro: { code: falha.codigo, message: 'falha simulada' } }; }
  return { ok: true, wamid: 'wamid.HOMOLOGR' + (++seq) + Date.now() };
}
async function whatsapp(req, res, u) {
  if (req.method === 'GET') {
    const ok = (await sql(`select (:'t' <> '' and eb.cfg('wa_verify_token') = :'t')::text`, { t: u.searchParams.get('hub.verify_token') || '' })) === 'true';
    if (ok) { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(u.searchParams.get('hub.challenge') || ''); }
    res.writeHead(403, { 'content-type': 'text/plain' }); return res.end('token invalido');
  }
  const raw = await body(req); const sig = String(req.headers['x-hub-signature-256'] || '');
  res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}');   // onReceived: a Meta sempre recebe 200 na hora
  const a = JSON.parse(await sql(`select eb.wa_assinatura(jsonb_build_object('corpo', :'c', 'assinatura', :'s'))`, { c: raw, s: sig }));
  let payload = null; try { payload = JSON.parse(raw); } catch { /* ok */ }
  if (!a.configurado || !a.ok || !payload) {
    await sql(`select case when not exists (select 1 from eb.alerts where tipo = 'webhook_ignorado' and criado_em > now() - interval '1 hour') then eb.alerta('whatsapp', 'webhook_ignorado', 'webhook da Meta ignorado (segredo vazio ou assinatura inválida)', 'critico') end`);
    return;
  }
  let repassar = false; const acoes = [];
  for (const en of payload.entry || []) for (const ch of en.changes || []) {
    const v = ch.value || {};
    for (const m of v.messages || []) {
      let pl = '', tx = '';
      if (m.type === 'interactive' && m.interactive) { const r = m.interactive.button_reply || m.interactive.list_reply || {}; pl = r.id || ''; tx = r.title || ''; }
      else if (m.type === 'button' && m.button) { pl = m.button.payload || ''; tx = m.button.text || ''; }
      else if (m.type === 'text' && m.text) tx = m.text.body || ''; else tx = '[' + m.type + ']';
      const b = JSON.stringify({ telefone: m.from, wamid: m.id, tipo: m.type, payload: pl, texto: tx, origem: 'meta' });
      const r = JSON.parse(await sql(`select eb.wa_entrada(:'b'::jsonb)`, { b }));
      if (r.repassar) repassar = true;
      for (const x of r.acoes || []) { acoes.push(x); esperas.push({ envio_id: x.envio_id, espera_seg: x.espera_seg }); }
    }
    for (const s of v.statuses || []) {
      const e = (s.errors || [])[0] || null;
      const b = JSON.stringify({ status: s.status, wamid: s.id, telefone: s.recipient_id, ts: new Date(Number(s.timestamp) * 1000).toISOString(), erro: e ? { code: e.code, title: e.title } : null });
      const r = JSON.parse(await sql(`select eb.wa_status(:'b'::jsonb)`, { b }));
      if (r.repassar || r.espelho) repassar = true;
    }
  }
  if (repassar) repasses.push({ corpo: raw, assinatura: sig });
  for (const x of acoes) {
    if (x.enviar === false) continue;
    let wamid = null, ok = true, erro = null;
    for (const m of x.mensagens || []) {
      const r = await enviarGraph(x.telefone, m);
      if (!r.ok) { ok = false; erro = r.erro; } else if (!wamid) wamid = r.wamid;
    }
    await sql(`select eb.wa_resultado(:'b'::jsonb)`, { b: JSON.stringify({ envio_id: x.envio_id, canal: 'whatsapp', ok, wamid, erro }) });
  }
}

const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); const p = u.pathname;
  try {
    if (req.method === 'OPTIONS') return json(res, 204, {}, { 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' });
    // ---- Graph fake
    const g = p.match(/^\/graph\/[^/]+\/(\d+)\/messages$/);
    if (g && req.method === 'POST') {
      const b = await body(req); let j = {}; try { j = JSON.parse(b); } catch { return json(res, 400, { error: { message: 'json inválido', code: 100 } }); }
      fs.appendFileSync(LOG, JSON.stringify({ t: new Date().toISOString(), phone_id: g[1], body: j }) + '\n');
      if (falha.vezes > 0) { falha.vezes--; return json(res, falha.codigo >= 500 || falha.codigo === 429 ? falha.codigo : 400, { error: { message: 'falha simulada', code: falha.codigo, error_data: { details: 'simulado' } } }); }
      return json(res, 200, { messaging_product: 'whatsapp', contacts: [{ input: j.to, wa_id: j.to }], messages: [{ id: 'wamid.HOMOLOG' + (++seq) + Date.now() }] });
    }
    if (p === '/_graph') return json(res, 200, fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : []);
    if (p === '/_graph/limpar') { fs.rmSync(LOG, { force: true }); repasses.length = 0; return json(res, 200, { ok: true }); }
    if (p === '/_repasse') return json(res, 200, repasses);
    if (p === '/_esperas') return json(res, 200, esperas);
    if (p === '/_graph/falhar') { const j = JSON.parse(await body(req) || '{}'); falha = { codigo: +j.codigo || 500, vezes: +j.vezes || 1 }; return json(res, 200, falha); }
    // ---- webhooks
    const w = p.match(/^\/webhook\/(eb-[a-z-]+)$/);
    if (!w) return json(res, 404, { erro: 'rota' });
    const rota = w[1];
    if (rota === 'eb-collect' && req.method === 'POST') {
      const b = await body(req); JSON.parse(b);
      const r = await sql(`select eb.ingest_events(:'b'::jsonb, :'ip', :'ua')`, { b, ip: ip(req), ua: req.headers['user-agent'] || '' });
      return json(res, 200, JSON.parse(r));
    }
    if (rota === 'eb-form' && req.method === 'POST') {
      const b = await body(req); JSON.parse(b);
      return json(res, 200, JSON.parse(await sql(`select eb.ingest_form(:'b'::jsonb)`, { b })));
    }
    if (rota === 'eb-cakto' && req.method === 'POST') {
      const b = await body(req); JSON.parse(b);
      return json(res, 200, JSON.parse(await sql(`select eb.ingest_cakto(:'b'::jsonb)`, { b })));
    }
    if (rota === 'eb-dash') {
      const b = JSON.stringify({ token: req.headers['x-dash-token'] || '', q: u.searchParams.get('q') || 'resumo', de: u.searchParams.get('de') || '', ate: u.searchParams.get('ate') || '', email: u.searchParams.get('email') || '', testes: u.searchParams.get('testes') || '' });
      const r = JSON.parse(await sql(`select eb.dash_api(:'b'::jsonb)`, { b }));
      return json(res, r.status || 200, r.body ?? r);
    }
    if (rota === 'eb-r') {
      const r = JSON.parse(await sql(`select eb.r_resolver(:'id', :'ip', :'ua')`, { id: u.searchParams.get('id') || '', ip: ip(req), ua: req.headers['user-agent'] || '' }));
      if (!r.destino) return json(res, 404, r);
      res.writeHead(302, { location: r.destino }); return res.end();
    }
    if (rota === 'eb-progresso') {
      if (req.method === 'GET') return json(res, 200, JSON.parse(await sql(`select eb.progresso_ler(:'e')`, { e: u.searchParams.get('e') || '' })));
      const b = await body(req); JSON.parse(b);
      return json(res, 200, JSON.parse(await sql(`select eb.progresso_salvar(:'b'::jsonb)`, { b })));
    }
    /* Escola · Acesso ao app e Escola · Pix na tela: em produção leem a tabela EB · Vendas; aqui, eb.orders */
    const e = String(u.searchParams.get('e') || '').trim().toLowerCase();
    if (rota === 'eb-acesso') {
      const r = await sql(`with em as (select coalesce(nullif(:'e', ''), (select email from eb.orders where order_id = :'t' and status = 'paid')) e),
          o as (select o.* from eb.orders o, em where o.email = em.e and o.status = 'paid')
        select case when not exists (select 1 from o) then '{"ok":false}'::jsonb else jsonb_build_object('ok', true, 'email', (select e from em),
          'products', (select jsonb_agg(distinct produto) from o), 'startedAt', (select min(pago_em) from o), 'nome', (select split_part(nome, ' ', 1) from o order by pago_em limit 1),
          'anamnese', eb.anamnese_info((select e from em))) end`, { e, t: u.searchParams.get('t') || '' });
      return json(res, 200, JSON.parse(r));
    }
    const OF = { oferta: ['qtkoksn', 97, 'upsell'], downsell: ['tfjsxbn', 47, 'downsell'] };
    if (rota === 'eb-pix-info') {
      const r = await sql(`select coalesce((select jsonb_build_object('ok', true, 'metodo', f.metodo, 'recente', f.pago_em > now() - interval '6 hours', 'email', f.email,
          'ja_tem', exists (select 1 from eb.orders a where a.email = f.email and a.status = 'paid' and a.oferta_id in ('qtkoksn', 'tfjsxbn')))
        from eb.orders f where f.produto = 'front' and f.status = 'paid' and (f.email = :'e' or f.visitor_id = nullif(:'v', '')) order by f.pago_em desc limit 1), '{"ok":false}')`,
        { e, v: u.searchParams.get('v') || '' });
      return json(res, 200, JSON.parse(r));
    }
    if (rota === 'eb-pix-criar') {
      const [id, valor, tipo] = OF[u.searchParams.get('o')] || [];
      const f = JSON.parse(await sql(`select coalesce((select to_jsonb(f) from eb.orders f where f.produto = 'front' and f.status = 'paid' and f.email = :'e' order by f.pago_em desc limit 1), 'null')`, { e }) || 'null');
      if (!id || !f) return json(res, 200, { ok: false, reason: 'sem_compra' });
      const pedido = 'pix-up-' + (++seq) + '-' + Date.now(), qr = '00020126580014br.gov.bcb.pix0136' + pedido, expira = new Date(Date.now() + 60 * 60000).toISOString();
      const b = JSON.stringify({ secret: await sql(`select eb.cfg('cakto_secret')`), event: 'pix_gerado', data: { id: pedido, sck: u.searchParams.get('sck') || '', customer: { name: f.nome, email: e, phone: f.telefone },
        offer: { id }, offer_type: tipo, product: { id: '8a20c2b8-1fbb-4fab-af35-942ae815e624', name: 'Acelerador Bumbum Cheio' }, status: 'waiting_payment', paymentMethod: 'pix', amount: valor,
        createdAt: new Date().toISOString(), pix: { qrCode: qr, expirationDate: expira } } });
      await sql(`select eb.ingest_cakto(:'b'::jsonb)`, { b });
      return json(res, 200, { ok: true, qr, expira, valor, desde: new Date(Date.now() - 120000).toISOString(), pedido });
    }
    if (rota === 'eb-pix-status') {
      const [id] = OF[u.searchParams.get('o')] || [''];
      return json(res, 200, { ok: true, pago: (await sql(`select exists (select 1 from eb.orders where email = :'e' and oferta_id = :'id' and status = 'paid' and pago_em >= :'d'::timestamptz)`, { e, id, d: u.searchParams.get('d') || 'epoch' })) === 't' });
    }
    if (rota === 'eb-whatsapp') return await whatsapp(req, res, u);
    return json(res, 404, { erro: 'rota' });
  } catch (e) { return json(res, 500, { erro: String(e.message).slice(0, 300) }); }
});
srv.listen(PORT, '127.0.0.1', () => console.log('stub n8n+graph em :' + PORT));
