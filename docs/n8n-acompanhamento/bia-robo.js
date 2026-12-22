import { workflow, node, trigger, ifElse, splitInBatches, nextBatch, expr } from '@n8n/workflow-sdk';

/* Escola · Bia (robô do acompanhamento) — sub-workflow, 22/12. Chamado pelo "Escola · WhatsApp entrada" quando eb.wa_entrada
   devolve `acomp` (telefone com acompanhamento aguardando/ativo e fora do atendimento humano). A mensagem dela já foi repassada
   ao Chatwoot pela entrada; aqui só sai a resposta.
   1. marca como lida + "digitando…"  2. texto livre → Gemini escolhe o ramo (foto e botão não precisam)
   3. eb.acomp_decidir → mensagens do roteiro aprovado (eb.acomp_roteiro)  4. manda uma por vez, com pausa de digitação,
   e espelha no Chatwoot  5. passou pra humano → etiqueta `humano` e conversa aberta no Chatwoot. */

const entrada = trigger({
  type: 'n8n-nodes-base.executeWorkflowTrigger',
  version: 1.1,
  config: { name: 'Mensagem da aluna', parameters: { inputSource: 'passthrough' } },
});

const cfg = node({
  type: 'n8n-nodes-base.postgres',
  version: 2.6,
  config: {
    name: 'Config do número',
    executeOnce: true,
    parameters: {
      operation: 'executeQuery',
      query: "select coalesce(eb.cfg('graph_version'), 'v23.0') as gv, eb.cfg('wa_phone_id') as phone_id, coalesce(eb.cfg('acomp_modelo'), 'gemini-flash-latest') as modelo",
      options: {},
    },
    credentials: { postgres: { id: 'pi7OjAFnDIPsKHKj', name: 'Postgres · Efeito Biquíni' } },
  },
});

const preparar = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Preparar',
    parameters: {
      mode: 'runOnceForAllItems',
      jsCode: `const m = $('Mensagem da aluna').first().json;
const c = $input.first().json;
const tipo = String(m.tipo || '');
const texto = String(m.texto || '').slice(0, 1000);
const classificar = (tipo === 'text' || tipo === 'interactive') && !m.payload && texto.trim().length > 0;
const PROMPT = "Você faz a triagem das mensagens de WhatsApp de um acompanhamento de 7 dias de um ritual de exercícios para o bumbum (glúteo), feito na cama, 7 minutos por dia. A aluna recebe todo dia um lembrete, faz o ritual, manda a foto e conta como foi.\\nClassifique a mensagem dela em UM ramo:\\n- fez: diz que fez o ritual / treinou hoje, sem falar onde sentiu\\n- nao_fez: diz que não fez hoje\\n- nao_vai_conseguir: diz que hoje não vai dar / está sem tempo / cansada demais\\n- bumbum: sentiu no bumbum / glúteo\\n- coxa: sentiu mais na coxa / perna do que no bumbum\\n- lombar_joelho: incômodo LEVE na lombar, costas ou joelho\\n- dor: dor forte, lesão, machucou, dor que não passa, qualquer problema de saúde, gravidez, remédio, médico\\n- desanimada: desânimo, não vê resultado, quer desistir, triste com o corpo\\n- gostando: elogio, está gostando, agradecimento, animada\\n- identidade: pergunta se é robô, se é a Bia de verdade, se é uma pessoa, quem está respondendo\\n- duvida: pergunta sobre pagamento, reembolso, acesso ao app, reclamação, ou pede para falar com uma pessoa/atendente\\n- outro: qualquer outra coisa ou mensagem que não dá para entender\\nSe a mensagem tiver mais de um assunto, escolha o mais importante nesta ordem: dor, duvida, identidade, nao_vai_conseguir, coxa, lombar_joelho, bumbum, desanimada, nao_fez, fez, gostando, outro.\\nResponda só com JSON: {\\"ramo\\": \\"<ramo>\\"}";
const pedido = { systemInstruction: { parts: [{ text: PROMPT }] }, contents: [{ role: 'user', parts: [{ text: texto }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } };
return [{ json: { telefone: String(m.telefone || ''), tipo, texto, payload: String(m.payload || ''), wamid: String(m.wamid || ''), classificar, gv: c.gv, phone_id: c.phone_id, modelo: c.modelo, pedido } }];`,
    },
  },
});

const lida = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Marcar lida e digitando',
    onError: 'continueRegularOutput',
    parameters: {
      method: 'POST',
      url: expr("{{ 'https://graph.facebook.com/' + $json.gv + '/' + $json.phone_id + '/messages' }}"),
      authentication: 'predefinedCredentialType',
      nodeCredentialType: 'whatsAppApi',
      sendBody: true,
      contentType: 'json',
      specifyBody: 'json',
      jsonBody: expr('{{ JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: $json.wamid, typing_indicator: { type: "text" } }) }}'),
      options: { response: { response: { neverError: true } }, timeout: 10000 },
    },
    credentials: { whatsAppApi: { id: '2jV2mEzCd0wHir1N', name: 'WhatsApp · Efeito Biquíni' } },
  },
});

const precisa = ifElse({
  version: 2.2,
  config: {
    name: 'Texto livre?',
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' },
        conditions: [{ leftValue: expr("{{ $('Preparar').item.json.classificar }}"), operator: { type: 'boolean', operation: 'true', singleValue: true } }],
        combinator: 'and',
      },
    },
  },
});


const gemini = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Classificar (Gemini)',
    onError: 'continueRegularOutput',
    parameters: {
      method: 'POST',
      url: expr("{{ 'https://generativelanguage.googleapis.com/v1beta/models/' + $('Preparar').item.json.modelo + ':generateContent' }}"),
      authentication: 'predefinedCredentialType',
      nodeCredentialType: 'googlePalmApi',
      sendBody: true,
      contentType: 'json',
      specifyBody: 'json',
      jsonBody: expr("{{ JSON.stringify($('Preparar').item.json.pedido) }}"),
      options: { response: { response: { neverError: true } }, timeout: 20000 },
    },
    credentials: { googlePalmApi: { id: 'Ek6xHuOLeZSBKBRL', name: 'Google Gemini(PaLM) Api account' } },
  },
});

const lerRamo = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Ler ramo',
    parameters: {
      mode: 'runOnceForAllItems',
      jsCode: `const p = $('Preparar').first().json;
const OK = ['fez', 'nao_fez', 'nao_vai_conseguir', 'bumbum', 'coxa', 'lombar_joelho', 'dor', 'desanimada', 'gostando', 'identidade', 'duvida', 'outro'];
let ramo = '', fonte = 'gemini';
try {
  const t = (((($input.first().json.candidates || [])[0] || {}).content || {}).parts || [])[0].text || '';
  const r = String(JSON.parse(t.replace(/^[^{]*/, '').replace(/[^}]*$/, '')).ramo || '');
  if (OK.includes(r)) ramo = r;
} catch (e) { ramo = ''; }
// Reserva sem IA (Gemini fora do ar ou chave inválida): palavras-chave, na mesma ordem de prioridade do prompt.
if (!ramo) {
  fonte = 'palavras';
  const s = ' ' + p.texto.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\\s+/g, ' ') + ' ';
  const tem = re => re.test(s);
  if (tem(/ (dor forte|doendo muito|doi muito|machuquei|machucou|lesao|inchou|inflam|gravida|gestante|remedio|medic|hospital|torci|estalou|nao consigo andar) /)) ramo = 'dor';
  else if (tem(/ (reembolso|dinheiro de volta|cancelar|estorno|cobran|paguei|pagamento|nao consigo acessar|acesso|senha|reclama|atendente|falar com (alguem|uma pessoa|humano|voce de verdade)|pessoa real) /)) ramo = 'duvida';
  else if (tem(/ (robo|bot|automatic|e voce mesmo|e a bia mesmo|pessoa de verdade|quem ta falando|quem esta falando|ia |inteligencia artificial) /)) ramo = 'identidade';
  else if (tem(/ (nao vou conseguir|nao vai dar|sem tempo|hoje nao da|plantao|cansada demais|exausta|correria) /)) ramo = 'nao_vai_conseguir';
  else if (tem(/ (coxa|perna|quadriceps) /)) ramo = 'coxa';
  else if (tem(/ (lombar|costas|coluna|joelho) /)) ramo = 'lombar_joelho';
  else if (tem(/ (bumbum|gluteo|bunda|popo) /)) ramo = 'bumbum';
  else if (tem(/ (desanim|desistir|nao vejo diferenca|nao to vendo|nao estou vendo|nao muda|nada muda|triste|cansei) /)) ramo = 'desanimada';
  else if (tem(/ (nao fiz|esqueci|nao deu) /)) ramo = 'nao_fez';
  else if (tem(/ (fiz|feito|concluido|terminei|treinei) /)) ramo = 'fez';
  else if (tem(/ (amei|adorei|gostando|obrigad|maravilh|perfeito|top|incrivel) /)) ramo = 'gostando';
  else ramo = 'outro';
}
return [{ json: { ...p, ramo, fonte } }];`,
    },
  },
});

const semRamo = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Foto ou botão',
    parameters: { mode: 'runOnceForAllItems', jsCode: "return [{ json: { ...$('Preparar').first().json, ramo: null } }];" },
  },
});

const decidir = node({
  type: 'n8n-nodes-base.postgres',
  version: 2.6,
  config: {
    name: 'Decidir resposta (acomp_decidir)',
    parameters: {
      operation: 'executeQuery',
      query: 'select eb.acomp_decidir($1, $2, $3, nullif($4, \'\')) as r',
      options: { queryReplacement: expr("{{ [$json.telefone, $json.tipo === 'button' || $json.tipo === 'interactive' && $json.payload ? 'botao' : $json.tipo === 'image' ? 'imagem' : $json.tipo === 'text' || $json.tipo === 'interactive' ? 'texto' : $json.tipo, $json.payload ? $json.texto || $json.payload : $json.texto, $json.ramo || ''] }}") },
    },
    credentials: { postgres: { id: 'pi7OjAFnDIPsKHKj', name: 'Postgres · Efeito Biquíni' } },
  },
});

const mensagens = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Uma mensagem por item',
    parameters: {
      mode: 'runOnceForAllItems',
      jsCode: `const p = $('Preparar').first().json;
const r = $input.first().json.r || {};
const msgs = (r.responder === false ? [] : (r.mensagens || [])).map(String).filter(t => t.trim());
const handoff = r.handoff === true;
// pausa de "digitando": 2 s + 1 s a cada 45 caracteres, no máximo 9 s (a 1ª um pouco maior: ela acabou de mandar)
return msgs.map((t, i) => ({ json: { telefone: p.telefone, texto: t, ordem: i, ultima: i === msgs.length - 1, handoff, nome: r.nome || '',
  espera: Math.min(9, 2 + Math.round(t.length / 45) + (i === 0 ? 2 : 0)), gv: p.gv, phone_id: p.phone_id } }));`,
    },
  },
});

const umaPorVez = splitInBatches({ version: 3, config: { name: 'Uma por vez', parameters: { batchSize: 1, options: {} } } });

const pausa = node({
  type: 'n8n-nodes-base.wait',
  version: 1.1,
  config: { name: 'Pausa de digitação', parameters: { resume: 'timeInterval', amount: expr('{{ Number($json.espera) || 3 }}'), unit: 'seconds' } },
});

const enviar = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Enviar pelo WhatsApp',
    onError: 'continueRegularOutput',
    parameters: {
      method: 'POST',
      url: expr("{{ 'https://graph.facebook.com/' + $('Uma por vez').item.json.gv + '/' + $('Uma por vez').item.json.phone_id + '/messages' }}"),
      authentication: 'predefinedCredentialType',
      nodeCredentialType: 'whatsAppApi',
      sendBody: true,
      contentType: 'json',
      specifyBody: 'json',
      jsonBody: expr("{{ JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: $('Uma por vez').item.json.telefone, type: 'text', text: { body: $('Uma por vez').item.json.texto, preview_url: false } }) }}"),
      options: { response: { response: { fullResponse: true, neverError: true } }, timeout: 20000 },
    },
    credentials: { whatsAppApi: { id: '2jV2mEzCd0wHir1N', name: 'WhatsApp · Efeito Biquíni' } },
  },
});

const espelhoDados = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Dados do espelho',
    parameters: {
      mode: 'runOnceForAllItems',
      jsCode: `const m = $('Uma por vez').first().json;
const j = $input.first().json || {};
const wamid = ((((j.body || {}).messages) || [])[0] || {}).id || '';
// não saiu (wamid vazio): não espelha, mas o laço segue pra próxima (o erro fica na execução)
return [{ json: { telefone: m.telefone, nome: m.nome || '', texto: m.texto, wamid, saiu: !!wamid } }];`,
    },
  },
});

const espelhar = node({
  type: 'n8n-nodes-base.executeWorkflow',
  version: 1.2,
  config: {
    name: 'Espelhar no Chatwoot',
    onError: 'continueRegularOutput',
    parameters: { source: 'database', workflowId: { __rl: true, mode: 'id', value: 'g7QuFoq7whrUIp2Y' }, options: { waitForSubWorkflow: false } },
  },
});

const saiu = ifElse({
  version: 2.2,
  config: {
    name: 'Saiu?',
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' },
        conditions: [{ leftValue: expr('{{ $json.saiu }}'), operator: { type: 'boolean', operation: 'true', singleValue: true } }],
        combinator: 'and',
      },
    },
  },
});

const fimLote = node({
  type: 'n8n-nodes-base.noOp',
  version: 1,
  config: { name: 'Próxima mensagem' },
});

const foiHumano = ifElse({
  version: 2.2,
  config: {
    name: 'Passou pra humano?',
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose' },
        conditions: [{ leftValue: expr("{{ $('Decidir resposta (acomp_decidir)').first().json.r?.handoff === true }}"), operator: { type: 'boolean', operation: 'true', singleValue: true } }],
        combinator: 'and',
      },
    },
  },
});

const cwCred = { httpHeaderAuth: { id: 'oTn1vFVZC3HCXIIV', name: 'Chatwoot · API' } };

const buscaContato = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Chatwoot: achar a conversa',
    executeOnce: true,
    onError: 'continueRegularOutput',
    parameters: {
      method: 'GET',
      url: expr("{{ 'https://crm.automato.pro/api/v1/accounts/1/contacts/search?q=' + encodeURIComponent($('Preparar').first().json.telefone.slice(-8)) }}"),
      authentication: 'genericCredentialType',
      genericAuthType: 'httpHeaderAuth',
      options: { response: { response: { neverError: true } }, timeout: 15000 },
    },
    credentials: cwCred,
  },
});

const escolherConversa = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Escolher contato',
    parameters: {
      mode: 'runOnceForAllItems',
      jsCode: `const tel = $('Preparar').first().json.telefone;
const so = s => String(s || '').replace(/\\D/g, '');
const base = t => (t.length === 13 ? t.slice(0, 4) + t.slice(5) : t);   // 55 31 9xxxx-xxxx → sem o 9: compara 12 e 13 dígitos
const lista = ($input.first().json.payload || []);
const c = lista.find(x => base(so(x.phone_number)) === base(tel)) || null;
return c ? [{ json: { contato: c.id } }] : [];`,
    },
  },
});

const conversas = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Chatwoot: conversas do contato',
    onError: 'continueRegularOutput',
    parameters: {
      method: 'GET',
      url: expr("{{ 'https://crm.automato.pro/api/v1/accounts/1/contacts/' + $json.contato + '/conversations' }}"),
      authentication: 'genericCredentialType',
      genericAuthType: 'httpHeaderAuth',
      options: { response: { response: { neverError: true } }, timeout: 15000 },
    },
    credentials: cwCred,
  },
});

const montarHumano = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Etiqueta humano',
    parameters: {
      mode: 'runOnceForAllItems',
      jsCode: `const cs = ($input.first().json.payload || []).filter(c => Number(c.inbox_id) === 2).sort((a, b) => (b.last_activity_at || 0) - (a.last_activity_at || 0));
const c = cs[0];
if (!c) return [];
const labels = [...new Set([...(c.labels || []).filter(l => l !== 'bot'), 'humano', 'acompanhamento'])];
return [{ json: { conversa: c.id, labels } }];`,
    },
  },
});

const gravarHumano = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Chatwoot: etiqueta humano',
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
    credentials: cwCred,
  },
});

const abrir = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'Chatwoot: abrir conversa',
    onError: 'continueRegularOutput',
    parameters: {
      method: 'POST',
      url: expr("{{ 'https://crm.automato.pro/api/v1/accounts/1/conversations/' + $('Etiqueta humano').item.json.conversa + '/toggle_status' }}"),
      authentication: 'genericCredentialType',
      genericAuthType: 'httpHeaderAuth',
      sendBody: true,
      contentType: 'json',
      specifyBody: 'json',
      jsonBody: '{"status":"open"}',
      options: { response: { response: { neverError: true } }, timeout: 15000 },
    },
    credentials: cwCred,
  },
});

export default workflow('eb-bia-robo', 'Escola · Bia (robô do acompanhamento)')
  .add(entrada)
  .to(cfg)
  .to(preparar)
  .to(lida)
  .to(precisa.onTrue(gemini.to(lerRamo.to(decidir))).onFalse(semRamo.to(decidir)))
  .add(decidir)
  .to(mensagens)
  .to(umaPorVez
    .onDone(foiHumano.onTrue(buscaContato.to(escolherConversa.to(conversas.to(montarHumano.to(gravarHumano.to(abrir)))))))
    .onEachBatch(pausa.to(enviar.to(espelhoDados.to(saiu.onTrue(espelhar.to(fimLote)).onFalse(fimLote))))))
  .add(fimLote)
  .to(nextBatch(umaPorVez));
