const d = $('Decidir').first().json;
const j = $input.first().json || {};
const EQUIPE = 'Vou ver isso com a equipe agora e já te retorno, tá? 💚';
let out = {};
try { const t = (((j.choices || [])[0] || {}).message || {}).content || ''; out = JSON.parse(String(t).replace(/^[^{]*/, '').replace(/[^}]*$/, '')); } catch (e) { out = {}; }
const custo_brl = Math.round((Number((j.usage || {}).cost) || 0) * d.cambio * 100000) / 100000;
let resp = String(out.resposta || '').trim(), equipe = out.equipe === true, motivo = String(out.motivo || '').slice(0, 60);
// travas na SAÍDA: sem resposta, longa demais, link que não é o do app, preço, markdown → equipe
const semApp = resp.split(d.app_url).join('').split(d.app_url.replace(/\/$/, '')).join('');
const ruim = !resp ? 'ia_sem_resposta' : resp.length > 500 ? 'ia_longa' : /https?:\/\/|www\./i.test(semApp) ? 'ia_link' : /R\$ ?\d/.test(resp) ? 'ia_preco' : '';
if (ruim) { resp = EQUIPE; equipe = true; motivo = ruim; }
if (equipe) resp = EQUIPE;
// nome dela (pedido do dono, 25/12): se a IA já chamou pelo nome na conversa recente, tira o nome desta resposta ("Ana, ..." / "Que bom, Ana!")
const ctx = ($('Contexto e limites').first().json || {}).c || {};
const nome = String(ctx.nome || d.nome || '').trim();
if (!equipe && nome.length >= 2) {
  const n = nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const jaUsou = (ctx.historico || []).some(h => h.quem === 'assistente' && new RegExp('(^|[^\\p{L}])' + n + '($|[^\\p{L}])', 'iu').test(String(h.texto || '')));
  if (jaUsou) {
    let r = resp.replace(new RegExp('^' + n + '\\s*[,!.]\\s*', 'iu'), '').replace(new RegExp('\\s*,\\s*' + n + '(?=\\s*[!.?,])', 'giu'), '');
    r = r.charAt(0).toUpperCase() + r.slice(1);
    if (r.trim().length >= 2) resp = r;
  }
}
return [{ json: { telefone: d.telefone, wamid: d.wamid, nome: d.nome, gv: d.gv, phone_id: d.phone_id, entrada: d.entrada, acao: 'ia', resposta: resp, equipe, motivo,
  oferta_bia: out.oferta_bia === true, evento: 'ia_resposta', fonte: ruim ? 'ia_falhou' : 'ia', modelo: j.model || '', custo_brl, tokens_in: (j.usage || {}).prompt_tokens || 0, tokens_out: (j.usage || {}).completion_tokens || 0,
  erro_api: j.error ? String(j.error.message || j.error).slice(0, 200) : '' } }];
