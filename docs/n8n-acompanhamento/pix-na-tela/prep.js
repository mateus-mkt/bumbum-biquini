// Valida a compra do front e monta o corpo da cobrança. Oferta e valor vêm DAQUI (servidor), nunca do navegador.
// Sem ?p= (chat de upsell): só Sob Medida, front no Pix há até 6 h. Com ?p=acelerador|barriga|acomp (ficha de anamnese):
// a ficha pode ser preenchida dias depois e por quem pagou no cartão, então não há limite de tempo nem de método.
// acomp (22/12): Acelerador Bumbum Cheio = acompanhamento com a Bia. Oferta 4dks4u3 (produto acelerador, R$ 97);
// downsell x7tv2b3 (produto lista, R$ 47). "Já tem" = comprou uma dessas 2 ofertas (o produto sozinho não diz, há compras antigas).
const q = $('Pix criar').first().json.query || {};
const hd = $('Pix criar').first().json.headers || {};
const CAT = {
  acelerador: { oferta: { id: '46iuyhf', valor: 67 }, downsell: { id: 'p6iomc3', valor: 33.5 } },
  barriga: { oferta: { id: '35jo33w', valor: 67 }, downsell: { id: 's6k6bqr', valor: 33.5 } },
  acomp: { oferta: { id: '4dks4u3', valor: 97 }, downsell: { id: 'x7tv2b3', valor: 47 } },
};
const ACOMP = ['4dks4u3', 'x7tv2b3'];
// 4dks4u3/x7tv2b3 já existiam (Acelerador R$ 97 e Lista R$ 47 antigos): só conta compra a partir do lançamento do acompanhamento.
const ACOMP_DESDE = Date.parse('2026-12-22T00:00:00-03:00');
const ehAcomp = r => ACOMP.includes(r.oferta_id) && (Date.parse(r.pago_em || r.recebido_em || '') || 0) >= ACOMP_DESDE;
const limpa = (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n || 120);
const fail = reason => [{ json: { ok: false, reason } }];
const ficha = !!q.p;
const prod = ficha ? String(q.p) : 'acelerador';
if (!CAT[prod]) return fail('produto_invalido');
const of = CAT[prod][String(q.o || '')];
if (!of) return fail('oferta_invalida');
const rows = $input.all().map(i => i.json).filter(r => r && r.email);
const revog = new Set(rows.filter(r => r.evento === 'refund' || r.evento === 'chargeback').map(r => r.pedido));
const ativos = rows.filter(r => r.evento === 'purchase_approved' && !revog.has(r.pedido));
const jaTem = prod === 'acomp' ? ativos.some(ehAcomp) : ativos.some(r => r.produto === prod || r.produto === 'combo');
if (jaTem) return fail('ja_tem');
const quando = r => Date.parse(r.pago_em || r.recebido_em || '') || 0;
const front = ativos.filter(r => r.produto === 'front').sort((a, b) => quando(b) - quando(a))[0];
if (!front) return fail('sem_compra');
if (!ficha && Date.now() - quando(front) > 6 * 3600 * 1000) return fail('compra_antiga');
if (!ficha && String(front.metodo) !== 'pix') return fail('nao_pix');
let tel = String(front.telefone || '').replace(/\D/g, '');
if (tel.length === 10 || tel.length === 11) tel = '55' + tel;
if (tel.length < 12 || tel.length > 13) return fail('sem_telefone');
const email = String(front.email).toLowerCase();
const ip = limpa(String(hd['x-forwarded-for'] || hd['x-real-ip'] || '').split(',')[0], 60);
const meta = {};
for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']) { if (q[k]) meta[k] = limpa(q[k], 150); }
const sck = limpa(q.sck || front.visitor_id, 80);
if (sck) meta.sck = sck;
if (ficha) meta.src = 'anamnese';
const customer = { name: limpa(front.nome, 100) || 'Cliente', email, phone: tel };
if (ip) customer.ip = ip;
if (sck) customer.fingerprint = sck;
const body = { paymentMethod: 'pix', customer, items: [{ offerId: of.id }], metadata: meta };
// A Cakto recusa a mesma chave com corpo diferente (IP/sck mudam entre aparelhos): a chave inclui um hash do corpo.
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const idem = ('ebpix-' + prod + '-' + String(q.o) + '-' + email + '-' + Math.floor(Date.now() / 600000) + '-' + hash(JSON.stringify(body))).slice(0, 250);
return [{ json: { ok: true, body, idem, oferta: String(q.o), produto: prod, valor: of.valor } }];
