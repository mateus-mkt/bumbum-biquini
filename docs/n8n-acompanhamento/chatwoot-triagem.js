import { workflow, node, trigger, ifElse, expr } from '@n8n/workflow-sdk';

/* Escola · Chatwoot triagem (etiquetas) — 22/12, criado DESATIVADO.
   Webhook de conta do Chatwoot (conversation_created, message_created, conversation_status_changed) → eb.wa_perfil(telefone)
   → etiquetas na conversa (compradora | lead, prod-*, acompanhamento) + atributos do contato (eb_contact_id, compradora, produtos,
   acompanhamento_status, acompanhamento_dia). Conversa resolvida de quem está no acompanhamento → eb.acomp_devolver (volta pro robô).
   Só a caixa de entrada 2 (WhatsApp oficial). As etiquetas que não são nossas ficam como estão (o POST do Chatwoot substitui a lista). */

const hook = trigger({
  type: 'n8n-nodes-base.webhook',
  version: 2.2,
  config: {
    name: 'Evento do Chatwoot',
    parameters: { httpMethod: 'POST', path: 'eb-chatwoot', responseMode: 'onReceived', options: {} },
  },
});

const ler = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Ler evento',
    parameters: {
      mode: 'runOnceForAllItems',
      jsCode: `const j = $input.first().json;
const b = j.body || {};
const q = j.query || {};
const ev = String(b.event || '');
const conv = ev === 'message_created' ? (b.conversation || {}) : b;
const inbox = Number(conv.inbox_id || (b.inbox || {}).id || 0);
const sender = ((conv.meta || {}).sender) || b.sender || {};
const tel = String(sender.phone_number || '').replace(/\\D/g, '');
const labels = Array.isArray(conv.labels) ? conv.labels : [];
const out = { ok: false, k: String(q.k || ''), evento: ev, conversa: Number(conv.id || 0), contato: Number(sender.id || 0), telefone: tel, labels, status: String(conv.status || ''), inbox };
if (!['conversation_created', 'message_created', 'conversation_status_changed'].includes(ev)) return [{ json: out }];
if (ev === 'message_created' && b.message_type !== 'incoming') return [{ json: out }];
if (inbox !== 2 || !out.conversa || tel.length < 12) return [{ json: out }];
out.ok = true;
return [{ json: out }];`,
    },
  },
});

const valido = ifElse({
  version: 2.2,
  config: {
    name: 'É da caixa 2?',
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' },
        conditions: [{ leftValue: expr('{{ $json.ok }}'), operator: { type: 'boolean', operation: 'true', singleValue: true } }],
        combinator: 'and',
      },
    },
  },
});

const perfil = node({
  type: 'n8n-nodes-base.postgres',
  version: 2.6,
  config: {
    name: 'Perfil no banco',
    parameters: {
      operation: 'executeQuery',
      query: `select (coalesce(eb.cfg('chatwoot_hook_token'), '') <> '' and eb.cfg('chatwoot_hook_token') = $1) as token_ok,
  eb.wa_perfil($2) as p,
  case when $3 = 'conversation_status_changed' and $4 = 'resolved' and coalesce(eb.cfg('chatwoot_hook_token'), '') = $1
       then eb.acomp_devolver($2) end as devolvido`,
      options: { queryReplacement: expr('{{ [$json.k, $json.telefone, $json.evento, $json.status] }}') },
    },
    credentials: { postgres: { id: 'pi7OjAFnDIPsKHKj', name: 'Postgres · Efeito Biquíni' } },
  },
});

const montar = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Montar etiquetas e atributos',
    parameters: {
      mode: 'runOnceForAllItems',
      jsCode: `const e = $('Ler evento').first().json;
const r = $input.first().json;
if (r.token_ok !== true) return [];
const p = r.p || {};
const NOSSAS = ['compradora', 'lead', 'prod-front', 'prod-acelerador', 'prod-barriga', 'prod-kit', 'prod-lisinho', 'prod-cadeira', 'prod-vespera', 'prod-cha', 'prod-dupla', 'acompanhamento'];
const SLUG = { front: 'prod-front', acelerador: 'prod-acelerador', barriga: 'prod-barriga', combo: 'prod-kit', lisinho: 'prod-lisinho', cadeira: 'prod-cadeira', vespera: 'prod-vespera', cha: 'prod-cha', dupla: 'prod-dupla' };
const novas = [p.comprador ? 'compradora' : 'lead'];
for (const s of (p.produtos || [])) if (SLUG[s]) novas.push(SLUG[s]);
const ac = p.acompanhamento || null;
if (ac && ['aguardando', 'ativo', 'humano', 'pausado', 'concluido'].includes(ac.status)) novas.push('acompanhamento');
let fica = (e.labels || []).filter(l => !NOSSAS.includes(l));
if (r.devolvido) fica = fica.filter(l => l !== 'humano').concat(['bot']);   // resolvida → volta pro robô
const labels = [...new Set([...fica, ...novas])].sort();
const mudou = JSON.stringify(labels) !== JSON.stringify([...(e.labels || [])].sort());
const attrs = { eb_contact_id: String((p.contact_ids || [])[0] || ''), compradora: !!p.comprador, produtos: (p.produtos || []).join(', '),
  acompanhamento_status: ac ? ac.status : '', acompanhamento_dia: ac && ac.dia != null ? Number(ac.dia) : null };
return [{ json: { conversa: e.conversa, contato: e.contato, labels, mudou, attrs } }];`,
    },
  },
});

const cred = { httpHeaderAuth: { id: 'oTn1vFVZC3HCXIIV', name: 'Chatwoot · API' } };

const etiquetas = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Gravar etiquetas na conversa',
    onError: 'continueRegularOutput',
    parameters: {
      method: 'POST',
      url: expr("{{ 'https://crm.automato.pro/api/v1/accounts/1/conversations/' + $json.conversa + '/labels' }}"),
      authentication: 'genericCredentialType',
      genericAuthType: 'httpHeaderAuth',
      sendBody: true,
      contentType: 'json',
      specifyBody: 'json',
      jsonBody: expr('{{ JSON.stringify({ labels: $json.labels }) }}'),
      options: { response: { response: { neverError: true } }, timeout: 15000 },
    },
    credentials: cred,
  },
});

const atributos = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Gravar atributos do contato',
    onError: 'continueRegularOutput',
    parameters: {
      method: 'PUT',
      url: expr("{{ 'https://crm.automato.pro/api/v1/accounts/1/contacts/' + $('Montar etiquetas e atributos').item.json.contato }}"),
      authentication: 'genericCredentialType',
      genericAuthType: 'httpHeaderAuth',
      sendBody: true,
      contentType: 'json',
      specifyBody: 'json',
      jsonBody: expr("{{ JSON.stringify({ custom_attributes: $('Montar etiquetas e atributos').item.json.attrs }) }}"),
      options: { response: { response: { neverError: true } }, timeout: 15000 },
    },
    credentials: cred,
  },
});

const mudou = ifElse({
  version: 2.2,
  config: {
    name: 'Etiquetas mudaram?',
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' },
        conditions: [{ leftValue: expr('{{ $json.mudou }}'), operator: { type: 'boolean', operation: 'true', singleValue: true } }],
        combinator: 'and',
      },
    },
  },
});

export default workflow('eb-chatwoot-triagem', 'Escola · Chatwoot triagem (etiquetas)')
  .add(hook)
  .to(ler)
  .to(valido.onTrue(perfil.to(montar.to(mudou.onTrue(etiquetas.to(atributos)).onFalse(atributos)))));
