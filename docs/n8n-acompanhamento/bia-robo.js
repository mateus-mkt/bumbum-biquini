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
const ctx = c.ctx || {};
const tipo = String(m.tipo || '');
const bruto = String(m.texto || '').slice(0, 1000);
// legenda de foto/vídeo: a entrada manda "[image]" quando não há legenda
const texto = /^\\[(image|video|audio|document|sticker)\\]$/i.test(bruto.trim()) ? '' : bruto;
// ramo que a entrada já decidiu (hoje só 'parar', quando ela digita "sair"): usa sem classificar
const ramoEntrada = String(m.ramo || (m.acomp || {}).ramo || '');
const classificar = !ramoEntrada && ((tipo === 'text' || tipo === 'interactive') && !m.payload || tipo === 'image' || tipo === 'video') && texto.trim().length > 0;
const PROMPT = "Você faz a triagem das mensagens de WhatsApp de um acompanhamento de 21 dias de um ritual de exercícios para o bumbum (glúteo), feito na cama, 7 minutos por dia. A aluna recebe todo dia um lembrete, faz o ritual, manda a foto e conta como foi. Você recebe a última mensagem que a equipe mandou pra ela (contexto) e a mensagem dela.\\nClassifique a mensagem dela em UM ramo:\\n- saudacao: só um cumprimento ou chamado (\\"oi\\", \\"bom dia\\", \\"Bia?\\", \\"tem alguém aí?\\")\\n- ok: só uma confirmação curta sem conteúdo (\\"ok\\", \\"tá\\", \\"blz\\", \\"combinado\\", \\"kkk\\", \\"👍\\", \\"amém\\")\\n- comecar: quer começar o acompanhamento / \\"quero começar\\" / acabou de comprar e chegou agora\\n- fez: diz que fez o ritual hoje, sem falar onde sentiu. \\"sim\\"/\\"já\\" respondendo \\"Já fez o ritual?\\" também é fez\\n- vai_fazer: vai fazer agora ou mais tarde hoje\\n- nao_fez: diz que não fez hoje (\\"não\\"/\\"ainda não\\" respondendo \\"Já fez?\\" também)\\n- nao_vai_conseguir: hoje não vai dar / sem tempo / cansada demais / sem vontade ou com preguiça hoje\\n- nao_sentiu: fez mas não sentiu nada / não sente o bumbum trabalhar\\n- bumbum: sentiu no bumbum / glúteo\\n- coxa: sentiu mais na coxa / perna do que no bumbum\\n- caimbra: deu câimbra\\n- outra_regiao: sentiu em outro lugar que não é bumbum, coxa, lombar ou joelho (virilha, panturrilha, pé, ombro, pescoço, braço, barriga)\\n- lombar_joelho: incômodo LEVE na lombar, costas, quadril ou joelho\\n- dolorido: músculo dolorido / dor muscular leve de treino nos dias seguintes\\n- menstruada: está menstruada, com cólica, TPM, e pergunta se pode fazer\\n- dor: dor forte, pontada, dor que não passa, lesão, machucou, travou, cirurgia, hérnia, diástase, tontura, desmaio, falta de ar\\n- saude: gravidez, pós-parto, amamentando, remédio, médico mandou repouso, pressão, outro problema de saúde sem dor\\n- desanimada: desânimo, não vê resultado, quer desistir, triste com o corpo\\n- gostando: elogio, agradecimento, está gostando, animada, depoimento de resultado\\n- horario: pergunta sobre horário ou quer fazer em outro horário (manhã/noite)\\n- recomecar: perdeu dias / sumiu / pergunta se precisa recomeçar do zero\\n- resultado: pergunta quando vai ver resultado / se funciona\\n- atividade: pergunta se pode fazer academia, caminhada, pilates ou outro exercício junto\\n- festa: vai a uma festa, aniversário, casamento, evento ou dia importante hoje/amanhã, quer o bumbum \\"no auge\\" (sem falar de comida)\\n- viagem: está viajando, em hotel, fora de casa ou num colchão diferente\\n- todo_dia: pergunta se a Bia vai mesmo ajudar/acompanhar todo dia ou se responde sempre\\n- dieta: pergunta o que comer, dieta, alimentação, calorias\\n- lanche: pergunta sobre o Lanche da Cama (o bônus de receitinhas)\\n- foto_duvida: dúvida ou vergonha sobre a foto, quem vê a foto, privacidade, não quer mandar foto\\n- acesso: app, aplicativo, login, senha, link, e-mail de acesso, onde ficam os vídeos ou os bônus\\n- identidade: pergunta se é robô, IA, se é a Bia de verdade, se é uma pessoa, quem está respondendo\\n- golpe: desconfia que é golpe / pergunta se é confiável\\n- golpe_nao_comprou: diz que não comprou ou não lembra de ter comprado\\n- parar: quer parar de receber os lembretes / mensagens\\n- voltar_lembretes: quer voltar a receber os lembretes\\n- ajuda: pede ajuda sem dizer com o quê (\\"preciso de ajuda\\", \\"me ajuda\\")\\n- duvida: pagamento, cobrança, parcela, reembolso, cancelar, reclamação, ou pede para falar com uma pessoa/atendente\\n- pergunta: qualquer outra pergunta sobre o ritual, os movimentos, quantas repetições, onde fazer, preço\\n- outro: qualquer outra coisa ou mensagem que não dá para entender\\nSe a mensagem tiver mais de um assunto, escolha o mais importante nesta ordem: dor, saude, duvida, golpe_nao_comprou, golpe, identidade, parar, voltar_lembretes, ajuda, acesso, todo_dia, festa, viagem, nao_vai_conseguir, menstruada, dolorido, nao_sentiu, caimbra, coxa, outra_regiao, lombar_joelho, bumbum, desanimada, recomecar, horario, resultado, atividade, lanche, dieta, foto_duvida, pergunta, nao_fez, vai_fazer, fez, comecar, gostando, saudacao, ok, outro.\\nResponda só com JSON: {\\"ramo\\": \\"<ramo>\\"}";
const pedido = { systemInstruction: { parts: [{ text: PROMPT }] }, contents: [{ role: 'user', parts: [{ text: 'Última mensagem da equipe: ' + (String(ctx.ultima_bia || '').slice(0, 400) || '(nenhuma)') + '\\nMensagem dela: ' + texto }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } };
return [{ json: { telefone: String(m.telefone || ''), tipo, texto, payload: String(m.payload || ''), wamid: String(m.wamid || ''), classificar, ramo_entrada: ramoEntrada, ultima_bia: String(ctx.ultima_bia || ''), gv: c.gv, phone_id: c.phone_id, modelo: c.modelo, pedido } }];`,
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
const OK = ["saudacao", "ok", "comecar", "fez", "vai_fazer", "nao_fez", "nao_vai_conseguir", "nao_sentiu", "bumbum", "coxa", "lombar_joelho", "caimbra", "outra_regiao", "dolorido", "menstruada", "dor", "saude", "desanimada", "gostando", "horario", "recomecar", "resultado", "atividade", "festa", "viagem", "todo_dia", "dieta", "lanche", "foto_duvida", "acesso", "identidade", "golpe", "golpe_nao_comprou", "parar", "voltar_lembretes", "ajuda", "duvida", "pergunta", "outro"];
let ramo = '', fonte = 'gemini';
try {
  const t = (((($input.first().json.candidates || [])[0] || {}).content || {}).parts || [])[0].text || '';
  const r = String(JSON.parse(t.replace(/^[^{]*/, '').replace(/[^}]*$/, '')).ramo || '');
  if (OK.includes(r)) ramo = r;
} catch (e) { ramo = ''; }
// Reserva sem IA (Gemini fora do ar ou chave inválida): palavras-chave, na mesma ordem de prioridade do prompt.
// Testada em 22/12 nas 271 frases da simulação: 1 sem ramo (a versão anterior deixava 169).
function base(texto) {
  let t = String(texto || '').slice(0, 1000).toLowerCase();
  t = t.replace(/🍑/g, ' bumbum ').replace(/(💚|❤️|❤|🥰|😍|💖|💕|😘|👏|🙌|🤩)/g, ' coracao ').replace(/(👍|👌|🆗)/g, ' ok ')
       .replace(/(😢|😭|😔|😞|💔)/g, ' tristeza ').replace(/🙏/g, ' amem ');
  const s = ' ' + t.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-z0-9 ?]/g, ' ').replace(/\\?/g, ' ? ').replace(/\\s+/g, ' ').trim() + ' ';
  const so = s.replace(/ \\? /g, ' ').trim();           // sem "?"
  const pergunta = / \\? /.test(s) || /^(posso|pode|tem como|como|qual|quais|quanto|quantas|quantos|quando|onde|preciso|precisa|e normal|da pra|devo) /.test(so);
  const tem = re => re.test(s);
  // 0) mensagem que é só cumprimento / só "ok"
  if (/^(oi+|ola|oie+|bom dia+|boa tarde|boa noite|bia|oi bia|ola bia|tudo bem|td bem|e ai|alo|ei|tem alguem ai|alguem ai)( bia)?( tudo bem| td bem)?( bia)?$/.test(so) || /^\\?+$/.test(so) || so === '') return so === '' ? 'ok' : 'saudacao';
  if (/^(ok+|okay|blz|beleza|ta|tah|ta bom|tabom|ta certo|certo|combinado|entendi|sim|siim|uhum|aham|k+|rs+|haha+|amem|ok coracao|coracao( coracao)*|show|joia|pronto mandei|mandei|ja mandei|pode ser|fechou)( (ok+|amem|coracao|k+|rs+))*$/.test(so))
    return /coracao/.test(so) ? 'gostando' : 'ok';
  if (/^(parar|pare|sair|stop|chega)$/.test(so)) return 'parar';
  if (/^mandei /.test(so)) return 'ok';
  if (tem(/ (quero comecar|ja posso comecar|posso comecar|como funciona|como comeco|recebi a mensagem|comecar meu acompanhamento) /)) return 'comecar';
  // 1) dor / saúde (equipe)
  if (tem(/ (gravid\\w*|gestante|gestacao|gestacional|pos parto|cesarea|cesaria|tive bebe|tive nenem|amament\\w*|resguardo|remedio\\w*|medic\\w*|hospital|pressao alta) /) && !tem(/ (dor (muito )?forte|muita dor|nao passa|doi muito|doeu muito|pontada|machu(c|q)\\w*|lesao|cirurgi\\w*|operei|hernia\\w*|diastase|tontura|desmai\\w*) /)) return 'saude';
  if (tem(/ (dor (muito )?forte|muita dor|a dor nao passa|dor que nao passa|nao passa|doendo muito|doi muito|doeu muito|doem muito|doi demais|pontada|fisgada|machu(c|q)\\w*|lesao|lesionei|inchou|inchado|inflam\\w*|gravid\\w*|gestante|gestacao|gestacional|pos parto|parto|cesarea|cesaria|tive bebe|tive nenem|amament\\w*|resguardo|remedio\\w*|medic\\w*|hospital|cirurgi\\w*|operei|operad\\w*|hernia\\w*|diastase|tontura|tonta|desmai\\w*|falta de ar|pressao alta|torci|torceu|trav\\w*|nao consigo (andar|abaixar|levantar|mexer|sentar)|sangr\\w*|formigament\\w*|dormente) /)) return 'dor';
  // 2) dinheiro, pessoa, reclamação (equipe)
  if (tem(/ (reembolso|dinheiro de volta|devolv\\w*|devolucao|cancel\\w*|estorn\\w*|cobran\\w*|cobrad\\w*|cobraram|paguei|pagamento|boleto|cartao|nota fiscal|reclam\\w*|absurdo|procon|enganad\\w*|atendente|falar com (alguem|uma pessoa|humano|voce de verdade|a equipe|um humano)|pessoa real|disse que nao ia) /)) return 'duvida';
  if (tem(/ (nao lembro de ter comprado|nao comprei|nao fiz (essa|nenhuma) compra|nunca comprei) /)) return 'golpe_nao_comprou';
  if (tem(/ (golpe|e confiavel|e seguro|fraude) /)) return 'golpe';
  if (tem(/ (parcel\\w*|quanto custa|qual o valor|qual valor|preco) /)) return 'pergunta';
  // 3) identidade
  if (tem(/ (robo|bot|automatic\\w*|automatizad\\w*|e voce mesm\\w*|e a bia mesmo|e a bia de verdade|bia (existe|e real|de verdade)|quem e a bia|quem e voce|quem ta falando|quem esta falando|quem fala|quem responde|pessoa de verdade|pessoa ou|uma pessoa|quem me responde|uma ia|e ia|inteligencia artificial|chatgpt|maquina) /)) return 'identidade';
  // 3b) "vai me ajudar todo dia mesmo?" (VSL, 23/12)
  if (tem(/ (todo dia mesmo|todos os dias mesmo|vai me ajudar todo|vai me acompanhar todo|voce responde sempre|responde todo dia|vai falar comigo todo dia|me ajudar todos os dias|vai estar comigo todo) /)) return 'todo_dia';
  // 4) lembretes
  if (tem(/ (volta\\w* a (me )?lembrar|quero (os )?lembretes|liga\\w* (os )?lembretes|pode voltar a mandar|voltar os lembretes) /)) return 'voltar_lembretes';
  if (tem(/ (parar (os |de )?(lembretes?|mandar)|para de (me )?mandar|pare de|nao quero mais (receber|lembrete|mensage\\w*)|chega de mensage\\w*) /)) return 'parar';
  if (tem(/ (preciso de ajuda|me ajuda|socorro) /)) return 'ajuda';
  // pergunta do Lanche da Cama vem antes de acesso ("tenho acesso ao lanche?")
  if (tem(/ lanche\\w* /) && !tem(/ (dieta|emagrec\\w*|calori\\w*|senha|login|nao abre|nao consigo) /)) return 'lanche';
  // 5) acesso / app
  if (tem(/ (app|aplicativo|acess\\w*|login|senha|link|site|nao abre|nao carrega|nao entra|nao consigo entrar|email|e mail|bonus|barriga de biquini|aula\\w*|onde (ficam|estao|vejo) os videos|video \\d+) /)) return 'acesso';
  if (tem(/ (que horas|qual horario|melhor horario|mudar o horario|trocar o horario|outro horario|de manha eu nao consigo|a noite eu consigo) /)) return 'horario';
  // 5b) festa / dia importante e viagem (VSL, 23/12): resposta própria, antes do "hoje não dá" (comida na festa fica com a dieta)
  if (tem(/ (festa\\w*|aniversario|niver|casamento|formatura|balada|evento|no auge|dia importante|encontro hoje|vou sair hoje|vou sair a noite|ensaio|sessao de fotos) /)
      && !tem(/ (comer|comida|beber|bebida|doce\\w*|alcool|cerveja|drink\\w*) /)) return 'festa';
  if (tem(/ (viag\\w*|viajando|viajar|viajo|hotel|pousada|airbnb|fora de casa|casa da (minha )?(mae|sogra|amiga|vo|avo)|colchao) /)
      && !tem(/ (nao vou conseguir|nao vai dar|nao consigo|sem tempo|nao da) /)) return 'viagem';
  // 6) hoje não dá
  if (tem(/ (nao vou conseguir|nao vai dar|nao vai rolar|nao consigo hoje|hoje nao consigo|hj nao consigo|nao (tenho|tive) tempo|sem tempo|hoje nao da|hj nao da|plantao|cansad\\w* demais|mto cansada|muito cansada|exaust\\w*|correria|corrido|nao da|faco amanha|amanha eu faco|ta doente|sem vontade|preguic\\w*|sem animo|sem pique|desmotivad\\w* hoje) /)) return 'nao_vai_conseguir';
  // 7) negação antes das regiões ("não senti nada no bumbum")
  if (tem(/ (nao senti nada|nao sinto nada|nao senti o bumbum|nao sinto o bumbum trabalhar$|nao to sentindo nada|nao sentir nada) /) && !tem(/ (coxa\\w*|perna\\w*) /)) return 'nao_sentiu';
  if (tem(/ (dolorid\\w*|dor muscular|dor de treino) /)) return 'dolorido';
  if (tem(/ (menstru\\w*|colica|regras|tpm) /)) return 'menstruada';
  if (tem(/ (caimbra\\w*|caibra\\w*|caimbras) /)) return 'caimbra';
  if (tem(/ (virilha|panturrilha\\w*|batata da perna|(no|nos|o|os|meu|meus|do|dos|dedo do|sola do) pes?|tornozel\\w*|ombro\\w*|pescoco|braco\\w*|nuca|costela\\w*|barriga|abdomen|adutor\\w*) /) && !tem(/ (coxa\\w*|bumbum|gluteo\\w*|bunda\\w*) /)) return 'outra_regiao';
  if (tem(/ (coxa\\w*|perna\\w*|quadriceps|posterior) /)) return 'coxa';
  if (tem(/ (lombar|costas|coluna|joelh\\w*|quadril) /) && !tem(/ (nao doeu|nao doi|sem dor) /)) return 'lombar_joelho';
  if (tem(/ (fazendo certo|fazendo errado|jeito certo|e assim mesmo|to fazendo direito|se to fazendo|fazendo a ponte certo) /)) return 'pergunta';
  if (tem(/ (quanto tempo|quando vou ver|em quantos dias|quando (comeca|aparece)|ver resultado|da resultado|funciona mesmo|sera que funciona) /)) return 'resultado';
  if (tem(/ (bumbum|bumbu\\w*|gluteo\\w*|bunda\\w*|popo|nadega\\w*) /) && !pergunta) return 'bumbum';
  // 8) desânimo
  if (tem(/ (desanim\\w*|desist\\w*|nao vejo diferenca|nao notei|nao to vendo|nao estou vendo|nao muda|nada muda|nada funciona|nao funciona|nao vai funcionar|feia|nao adianta|triste|tristeza|cansei|horrivel|me odeio|vale a pena|deixa pra la) /)) return 'desanimada';
  if (tem(/ (continuar|continua|continuo|mais (7|sete) dias|depois do dia 7) /)) return 'pergunta';
  // 9) perguntas frequentes
  if (tem(/ (recome\\w*|do zero|perdi (o|um|uns|dois|2) dias?|sumi|pulei) /)) return 'recomecar';
  if (pergunta && tem(/ (que horas|qual horario|melhor horario|horario|a noite|de noite|a tarde|de manha|antes de dormir|almoco|depois do trabalho) /) && !tem(/ (como|comer|comida|lanche) /)) return 'horario';
  if (tem(/ (academia|caminh\\w*|correr|corrida|pilates|muscula\\w*|crossfit|danca|natacao|bike|bicicleta|yoga) /)) return 'atividade';
  if (tem(/ lanche\\w* /) && !tem(/ (dieta|emagrec\\w*|calori\\w*) /)) return 'lanche';
  if (tem(/ (dieta|comer|como antes|comida|doce|calori\\w*|alimenta\\w*|jejum|lanche|receita|cardapio) /)) return 'dieta';
  if (tem(/ (foto|vergonha|quem ve|postar|publicar|minha imagem) /)) return pergunta || tem(/ (vergonha|nao mandei|sem foto) /) ? 'foto_duvida' : 'fez';
  // 10) fez / não fez / vai fazer
  if (pergunta && tem(/ (tem problema|pode|posso|e normal|faz mal) /)) return 'pergunta';
  if (tem(/ (nao fiz|n fiz|nao deu|esqueci(?! de tirar)|faltei|ia fazer|nao consegui) /)) return 'nao_fez';
  if (tem(/ (vou fazer|vou fazer agora|faco mais tarde|mais tarde eu faco|ja vou fazer|indo fazer) /)) return 'vai_fazer';
  if (tem(/ (fiz|feito|feitoo+|concluido|conclui|terminei|treinei|acabei|ja fiz|pronto|cumprido|fizemos) /)) return 'fez';
  if (tem(/ (amei|amando|adorei|adorando|gostando|gostei|obrigad\\w*|obg|brigad\\w*|grata|maravilh\\w*|perfeito|top|incrivel|muito bom|otimo|demais|vendo diferenca|vendo resultado|coracao|feliz|animad\\w*|nem acredito|mais justa|redondinho|durinho|dor nenhuma|sem dor|tranquil\\w*|de boa|que bom) /)) return 'gostando';
  if (/^(bom dia|boa tarde|boa noite|oi+|ola) /.test(so)) return 'saudacao';
  if (pergunta) return 'pergunta';
  return 'outro';
};
if (!ramo) {
  fonte = 'palavras';
  ramo = base(p.texto);
  const so = String(p.texto || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-z ]/g, ' ').replace(/\\s+/g, ' ').trim();
  const u = String(p.ultima_bia || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '');
  const perguntouFez = /(ja fez|fez o (seu )?ritual|fez hoje|conseguiu fazer)/.test(u);
  if ((ramo === 'ok' || ramo === 'outro') && perguntouFez && /^(sim|siim+|s|ja|jaa+|ja sim|sim ja|ja fiz|fiz sim|simm+)$/.test(so)) ramo = 'fez';
  if ((ramo === 'ok' || ramo === 'outro') && perguntouFez && /^(nao|n|ainda nao|nao ainda|naum)$/.test(so)) ramo = 'nao_fez';
}
// legenda de foto/vídeo que é só "ok"/cumprimento não muda nada: o banco trata como a foto do dia
if ((p.tipo === 'image' || p.tipo === 'video') && ['ok', 'saudacao', 'outro', 'fez'].includes(ramo)) ramo = '';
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
