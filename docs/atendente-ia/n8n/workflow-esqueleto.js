// Esqueleto do workflow "Escola · Atendente IA (compradoras)" (n8n nq8AJB1WLZ6kPh3l, DESLIGADO).
// O código dos 4 nós grandes fica nos arquivos ao lado (contexto-e-limites.sql, decidir.js, ler-resposta-da-ia.js, registrar.sql).
import { workflow, node, trigger, ifElse, expr } from '@n8n/workflow-sdk';

/* Escola · Atendente IA (compradoras) — 24/12. DESLIGADO até o "pode lançar". Sub-workflow chamado pela "Escola · WhatsApp entrada"
   para mensagem de quem COMPROU e não está no acompanhamento da Bia (essa vai para o robô da Bia).
   1. contexto + limites (banco)  2. pré-triagem sem IA (dor, saúde, dinheiro, golpe → equipe; áudio/foto → texto fixo)
   3. OpenRouter (modelo barato, JSON) com travas na saída  4. envia, registra em eb.events (log, custo e limites), espelha no Chatwoot
   5. equipe → wa_humano 12 h (IA e régua quietas) + etiqueta humano e conversa aberta no Chatwoot (caixa 2, sem AgentBot). */


const entrada = trigger({ type: 'n8n-nodes-base.executeWorkflowTrigger', version: 1.1, config: { name: 'Mensagem da compradora', parameters: { inputSource: 'passthrough' } } });

const contexto = node({ type: 'n8n-nodes-base.postgres', version: 2.6, config: { name: 'Contexto e limites', executeOnce: true,
  parameters: { operation: 'executeQuery', query: "select 1", options: { queryReplacement: expr("{{ JSON.stringify({ tel: String($('Mensagem da compradora').first().json.telefone || ''), wamid: String($('Mensagem da compradora').first().json.wamid || '') }) }}") } },
  credentials: { postgres: { id: 'pi7OjAFnDIPsKHKj', name: 'Postgres · Efeito Biquíni' } } } });

const decidir = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Decidir', parameters: { mode: 'runOnceForAllItems', jsCode: "// preenchido em seguida" } } });

const temAcao = ifElse({ version: 2.2, config: { name: 'Responder?', parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' }, conditions: [{ leftValue: expr("{{ $json.acao !== 'nada' }}"), operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' } } } });

const lida = node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: 'Marcar lida e digitando', onError: 'continueRegularOutput',
  parameters: { method: 'POST', url: expr("{{ 'https://graph.facebook.com/' + $json.gv + '/' + $json.phone_id + '/messages' }}"), authentication: 'predefinedCredentialType', nodeCredentialType: 'whatsAppApi',
    sendBody: true, contentType: 'json', specifyBody: 'json', jsonBody: expr('{{ JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: $json.wamid, typing_indicator: { type: "text" } }) }}'),
    options: { response: { response: { neverError: true } }, timeout: 10000 } }, credentials: { whatsAppApi: { id: '2jV2mEzCd0wHir1N', name: 'WhatsApp · Efeito Biquíni' } } } });

const usaIA = ifElse({ version: 2.2, config: { name: 'Chamar a IA?', parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' }, conditions: [{ leftValue: expr("{{ $('Decidir').first().json.acao === 'ia' }}"), operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' } } } });

const openrouter = node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: 'OpenRouter', onError: 'continueRegularOutput',
  parameters: { method: 'POST', url: 'https://openrouter.ai/api/v1/chat/completions', authentication: 'predefinedCredentialType', nodeCredentialType: 'openRouterApi',
    sendBody: true, contentType: 'json', specifyBody: 'json', jsonBody: expr("{{ JSON.stringify(Object.assign({}, $('Decidir').first().json.pedido, { messages: $('Decidir').first().json.pedido.messages.map(m => m.role !== 'system' || $('Contexto e limites').first().json.c.bia_vendendo ? m : Object.assign({}, m, { content: m.content.replace(/\\n5\\. Se ela pedir[\\s\\S]*?(?=\\n\\n## Base)/, '') })) })) }}"),
    options: { response: { response: { neverError: true } }, timeout: 25000 } } } });

const lerIA = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Ler resposta da IA', parameters: { mode: 'runOnceForAllItems', jsCode: "// preenchido em seguida" } } });

const fixo = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Resposta fixa', parameters: { mode: 'runOnceForAllItems', jsCode: "return [{ json: $('Decidir').first().json }];" } } });

const enviar = node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: 'Enviar pelo WhatsApp', onError: 'continueRegularOutput',
  parameters: { method: 'POST', url: expr("{{ 'https://graph.facebook.com/' + $json.gv + '/' + $json.phone_id + '/messages' }}"), authentication: 'predefinedCredentialType', nodeCredentialType: 'whatsAppApi',
    sendBody: true, contentType: 'json', specifyBody: 'json', jsonBody: expr("{{ JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: $json.telefone, type: 'text', text: { body: $json.resposta, preview_url: false } }) }}"),
    options: { response: { response: { fullResponse: true, neverError: true } }, timeout: 20000 } }, credentials: { whatsAppApi: { id: '2jV2mEzCd0wHir1N', name: 'WhatsApp · Efeito Biquíni' } } } });

const dados = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Dados do registro', parameters: { mode: 'runOnceForAllItems',
  jsCode: "const r = $('Enviar pelo WhatsApp').first().json || {};\nconst a = $('Decidir').first().json.acao === 'ia' ? $('Ler resposta da IA').first().json : $('Resposta fixa').first().json;\nconst w = ((((r.body || {}).messages) || [])[0] || {}).id || '';\nreturn [{ json: { ...a, enviado: !!w, wamid_saida: w, reg: JSON.stringify({ ...a, enviado: !!w, wamid_saida: w }) } }];" } } });

const registrar = node({ type: 'n8n-nodes-base.postgres', version: 2.6, config: { name: 'Registrar (eb.events)', onError: 'continueRegularOutput', retryOnFail: true, maxTries: 3, waitBetweenTries: 1000,
  parameters: { operation: 'executeQuery', query: "select 1", options: { queryReplacement: expr('{{ $json.reg }}') } }, credentials: { postgres: { id: 'pi7OjAFnDIPsKHKj', name: 'Postgres · Efeito Biquíni' } } } });

const saiu = ifElse({ version: 2.2, config: { name: 'Saiu?', parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' }, conditions: [{ leftValue: expr("{{ $('Dados do registro').first().json.enviado }}"), operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' } } } });

const dadosCw = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Dados pro Chatwoot', parameters: { mode: 'runOnceForAllItems',
  jsCode: "const d = $('Dados do registro').first().json;\nreturn [{ json: { telefone: d.telefone, nome: d.nome || '', texto: d.resposta, wamid: d.wamid_saida } }];" } } });

const espelhar = node({ type: 'n8n-nodes-base.executeWorkflow', version: 1.2, config: { name: 'Espelhar no Chatwoot', onError: 'continueRegularOutput',
  parameters: { source: 'database', workflowId: { __rl: true, mode: 'id', value: 'g7QuFoq7whrUIp2Y' }, options: { waitForSubWorkflow: false } } } });

const foiEquipe = ifElse({ version: 2.2, config: { name: 'Passou pra equipe?', parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' }, conditions: [{ leftValue: expr("{{ $('Dados do registro').first().json.equipe === true }}"), operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' } } } });

const buscaContato = node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: 'Chatwoot: achar a conversa', executeOnce: true, onError: 'continueRegularOutput',
  parameters: { method: 'GET', url: expr("{{ 'https://crm.automato.pro/api/v1/accounts/1/contacts/search?q=' + encodeURIComponent($('Decidir').first().json.telefone.slice(-8)) }}"),
    authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', options: { response: { response: { neverError: true } }, timeout: 15000 } }, credentials: { httpHeaderAuth: { id: 'oTn1vFVZC3HCXIIV', name: 'Chatwoot · API' } } } });

const escolher = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Escolher contato', parameters: { mode: 'runOnceForAllItems',
  jsCode: "const tel = $('Decidir').first().json.telefone;\nconst so = s => String(s || '').replace(/\\D/g, '');\nconst base = t => (t.length === 13 ? t.slice(0, 4) + t.slice(5) : t);\nconst lista = ($input.first().json.payload || []);\nconst c = lista.find(x => base(so(x.phone_number)) === base(tel)) || null;\nreturn c ? [{ json: { contato: c.id } }] : [];" } } });

const conversas = node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: 'Chatwoot: conversas do contato', onError: 'continueRegularOutput',
  parameters: { method: 'GET', url: expr("{{ 'https://crm.automato.pro/api/v1/accounts/1/contacts/' + $json.contato + '/conversations' }}"),
    authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', options: { response: { response: { neverError: true } }, timeout: 15000 } }, credentials: { httpHeaderAuth: { id: 'oTn1vFVZC3HCXIIV', name: 'Chatwoot · API' } } } });

const etiquetas = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Etiqueta humano', parameters: { mode: 'runOnceForAllItems',
  jsCode: "const cs = ($input.first().json.payload || []).filter(c => Number(c.inbox_id) === 2).sort((a, b) => (b.last_activity_at || 0) - (a.last_activity_at || 0));\nconst c = cs[0];\nif (!c) return [];\nconst labels = [...new Set([...(c.labels || []).filter(l => l !== 'bot'), 'humano', 'ia'])];\nreturn [{ json: { conversa: c.id, labels } }];" } } });

const gravar = node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: 'Chatwoot: etiqueta humano', onError: 'continueRegularOutput',
  parameters: { method: 'POST', url: expr("{{ 'https://crm.automato.pro/api/v1/accounts/1/conversations/' + $json.conversa + '/labels' }}"), authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    sendBody: true, contentType: 'json', specifyBody: 'json', jsonBody: expr('{{ JSON.stringify({ labels: $json.labels }) }}'), options: { response: { response: { neverError: true } }, timeout: 15000 } }, credentials: { httpHeaderAuth: { id: 'oTn1vFVZC3HCXIIV', name: 'Chatwoot · API' } } } });

const abrir = node({ type: 'n8n-nodes-base.httpRequest', version: 4.2, config: { name: 'Chatwoot: abrir conversa', onError: 'continueRegularOutput',
  parameters: { method: 'POST', url: expr("{{ 'https://crm.automato.pro/api/v1/accounts/1/conversations/' + $('Etiqueta humano').item.json.conversa + '/toggle_status' }}"), authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    sendBody: true, contentType: 'json', specifyBody: 'json', jsonBody: '{"status":"open"}', options: { response: { response: { neverError: true } }, timeout: 15000 } }, credentials: { httpHeaderAuth: { id: 'oTn1vFVZC3HCXIIV', name: 'Chatwoot · API' } } } });

export default workflow('eb-atendente-ia', 'Escola · Atendente IA (compradoras)')
  .add(entrada)
  .to(contexto)
  .to(decidir)
  .to(temAcao.onTrue(lida.to(usaIA.onTrue(openrouter.to(lerIA.to(enviar))).onFalse(fixo.to(enviar)))))
  .add(enviar)
  .to(dados)
  .to(registrar)
  .to(saiu.onTrue(dadosCw.to(espelhar.to(foiEquipe.onTrue(buscaContato.to(escolher.to(conversas.to(etiquetas.to(gravar.to(abrir)))))))))
    .onFalse(foiEquipe));
