// O Pix foi pago? Procura uma venda aprovada da oferta, depois do momento em que a cobrança foi criada.
// ?p=acelerador|barriga|acomp (ficha de anamnese); sem ?p = Sob Medida (chat).
const q = $('Pix status').first().json.query || {};
const CAT = { acelerador: { oferta: '46iuyhf', downsell: 'p6iomc3' }, barriga: { oferta: '35jo33w', downsell: 's6k6bqr' }, acomp: { oferta: '4dks4u3', downsell: 'x7tv2b3' } };
const id = (CAT[String(q.p || 'acelerador')] || {})[String(q.o || '')];
const desde = Date.parse(String(q.d || '')) || 0;
const rows = $input.all().map(i => i.json).filter(r => r && r.email);
const pago = !!id && rows.some(r => r.evento === 'purchase_approved' && r.oferta_id === id && (Date.parse(r.pago_em || r.recebido_em || '') || 0) >= desde);
return [{ json: { ok: true, pago } }];
