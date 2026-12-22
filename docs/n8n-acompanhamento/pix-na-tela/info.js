// Como o comprador pagou o front? O chat/ficha usa isso para escolher entre Pix na tela e o 1-clique do cartão.
// A busca é por e-mail (?e=) OU por visitor_id (?v=): a página de upsell da Cakto não traz o e-mail, então acha a compra pelo visitor_id (sck) e devolve o e-mail.
// ?p=acelerador|barriga|acomp: ja_tem confere esse produto (ficha de anamnese); sem ?p = Sob Medida. acomp = ofertas 4dks4u3/x7tv2b3.
const q = $('Pix info').first().json.query || {};
const prod = ['acelerador', 'barriga', 'acomp'].includes(String(q.p)) ? String(q.p) : 'acelerador';
const ACOMP = ['4dks4u3', 'x7tv2b3'];
// 4dks4u3/x7tv2b3 já existiam (Acelerador R$ 97 e Lista R$ 47 antigos): só conta compra a partir do lançamento do acompanhamento.
const ACOMP_DESDE = Date.parse('2026-12-22T00:00:00-03:00');
const ehAcomp = r => ACOMP.includes(r.oferta_id) && (Date.parse(r.pago_em || r.recebido_em || '') || 0) >= ACOMP_DESDE;
const rows = $input.all().map(i => i.json).filter(r => r && r.email);
const revog = new Set(rows.filter(r => r.evento === 'refund' || r.evento === 'chargeback').map(r => r.pedido));
const ativos = rows.filter(r => r.evento === 'purchase_approved' && !revog.has(r.pedido));
const quando = r => Date.parse(r.pago_em || r.recebido_em || '') || 0;
const front = ativos.filter(r => r.produto === 'front').sort((a, b) => quando(b) - quando(a))[0];
if (!front) return [{ json: { ok: false } }];
const email = String(front.email || '').toLowerCase();
const dela = ativos.filter(r => r.email && String(r.email).toLowerCase() === email);
const ja = prod === 'acomp' ? dela.some(ehAcomp) : dela.some(r => r.produto === prod || r.produto === 'combo');
return [{ json: { ok: true, metodo: String(front.metodo || ''), ja_tem: ja, recente: Date.now() - quando(front) <= 6 * 3600 * 1000, email } }];
