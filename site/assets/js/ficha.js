/* Ficha de garantia (mesma ideia do app de referência): depois do 1º dia de uso o app convida a pessoa a responder
   perguntinhas (nome, idade, sexo + 3 abertas). As respostas decidem os próximos treinos/programas.
   Regras: não aparece no dia do 1º acesso · some pra sempre depois de enviada · "Agora não" esconde por 3 dias · abre sozinha 1 vez.
   Envio: n8n (config.n8n.ficha) com o e-mail da sessão; sem n8n fica só no aparelho (eb_ficha) e no log local. */
import { CONFIG } from './config.js';
import { track } from './track.js';
import { postJSON, outbox } from './outbox.js';
import { store, visitorId } from './attribution.js';
import { session } from './entitlements.js';

const SENT = 'eb_ficha_sent', DISMISS = 'eb_ficha_dismiss', AUTO = 'eb_ficha_auto', DADOS = 'eb_ficha';
const SNOOZE = 3 * 24 * 3600 * 1000;
const hojeISO = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nomeConhecido = () => (session()?.nome || (store.get('eb_quiz') || {}).nome || '').trim();

/* primeiro dia de uso (guardado uma vez) → a ficha só aparece a partir do dia seguinte */
function primeiroDia() {
  let d = store.get('eb_ficha_first');
  if (!d) { d = hojeISO(); store.set('eb_ficha_first', d); }
  return d;
}

export function fichaElegivel() {
  if (store.get(SENT)) return false;
  if (hojeISO() <= primeiroDia()) return false;
  return Date.now() - (store.get(DISMISS) || 0) >= SNOOZE;
}

const perguntas = () => [
  !nomeConhecido() && 'nome', 'idade', 'sexo', 'motivo_escolha', 'quase_desistiu', 'produto_ideal',
].filter(Boolean);

export function fichaCard() {
  primeiroDia();
  if (!fichaElegivel()) return '';
  return `<div class="ficha-card"><button class="x" data-ficha-skip aria-label="Agora não">✕</button>
    <div class="fc-row"><span class="fc-ico">📋</span><div><small>FICHA DE GARANTIA</small><b>Me conta de você (${perguntas().length} perguntinhas, 2 minutos)</b><p>É com as suas respostas que eu monto o seu próximo passo e garanto que o ritual entregue o que você quer.</p></div></div>
    <button class="btn-white sm" data-ficha-open>Responder</button></div>`;
}

export function abrirFicha() {
  const qs = perguntas(), n = k => qs.indexOf(k) + 1;
  const el = document.createElement('div');
  el.className = 'modal ficha';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  const marca = 'Efeito Biquíni';
  el.innerHTML = `<div class="modal-box left"><button class="x" data-fechar aria-label="Fechar">✕</button>
    <form id="ficha-form" novalidate>
      <small class="eyebrow-p">${marca.toUpperCase()}</small><h2>Ficha de garantia</h2>
      <p class="small">${qs.length} perguntinhas, uns 2 minutos, pra gente garantir que o seu ritual te entregue o resultado que você quer. É com as suas respostas que a gente decide os próximos treinos e programas do app. Responde do seu jeito: não tem resposta certa.</p>
      ${qs.includes('nome') ? `<label class="fld" for="f-nome">${n('nome')}. Nome</label><div class="inp"><input id="f-nome" name="nome" maxlength="80" autocomplete="name" required></div>` : ''}
      <label class="fld" for="f-idade">${n('idade')}. Idade</label><div class="inp"><input id="f-idade" name="idade" type="number" inputmode="numeric" min="12" max="99" required></div>
      <fieldset class="fset"><legend class="fld">${n('sexo')}. Sexo</legend>
        ${['Feminino', 'Masculino', 'Prefiro não dizer'].map(o => `<label class="opt"><input type="radio" name="sexo" value="${o}" required><span>${o}</span></label>`).join('')}</fieldset>
      <label class="fld" for="f-motivo">${n('motivo_escolha')}. O que fez você escolher o ${marca}?</label>
      <textarea id="f-motivo" name="motivo_escolha" rows="4" maxlength="2000" required></textarea>
      <label class="fld" for="f-quase">${n('quase_desistiu')}. Teve algo que te fez pensar duas vezes antes de comprar? Se não teve, o que poderia ter feito você desistir?</label>
      <textarea id="f-quase" name="quase_desistiu" rows="4" maxlength="2000" required></textarea>
      <label class="fld" for="f-ideal">${n('produto_ideal')}. Se existisse um produto que resolvesse o seu maior problema hoje, o que ele precisaria resolver?</label>
      <textarea id="f-ideal" name="produto_ideal" rows="4" maxlength="2000" required></textarea>
      <div id="ficha-msg" class="err hidden" role="alert"></div>
      <button class="btn grad" type="submit" id="ficha-send">Enviar minha ficha</button>
    </form></div>`;
  document.body.appendChild(el);
  track('ficha_open', { questions: qs.length });
  const fechar = () => el.remove();
  el.querySelector('[data-fechar]').onclick = () => { track('ficha_close', {}); fechar(); };
  const msg = t => { const m = el.querySelector('#ficha-msg'); m.textContent = t; m.classList.remove('hidden'); };
  el.querySelector('#ficha-form').addEventListener('submit', e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const nome = (f.nome || nomeConhecido()).trim(), idade = +f.idade;
    if (!nome) return msg('Faltou o seu nome.');
    if (!(idade >= 12 && idade <= 99)) return msg('A idade precisa ser um número entre 12 e 99.');
    if (!f.sexo) return msg('Faltou marcar uma opção em "Sexo".');
    if (!['motivo_escolha', 'quase_desistiu', 'produto_ideal'].every(k => (f[k] || '').trim())) return msg('Faltou responder alguma das perguntas abertas.');
    const payload = { tipo: 'ficha_garantia', email: session()?.email || '', visitor_id: visitorId(), nome, idade, sexo: f.sexo,
      motivo_escolha: f.motivo_escolha.trim(), quase_desistiu: f.quase_desistiu.trim(), produto_ideal: f.produto_ideal.trim(), at: new Date().toISOString() };
    store.set(DADOS, payload); store.set(SENT, '1');
    outbox('ficha', payload);
    postJSON(CONFIG.n8n.ficha, payload);
    track('ficha_submit', { has_name: !!nome, age: idade, sexo: f.sexo });   // texto livre NÃO vai pro analytics: só pro n8n
    el.querySelector('.modal-box').innerHTML = `<div class="ficha-ok"><span class="w-ico">💛</span><h2>Ficha recebida! 💛</h2>
      <p>Obrigada por dividir isso com a gente. Cada resposta é lida: é com elas que a gente decide os próximos treinos e programas do app.</p>
      <button class="btn grad" data-fechar>Fechar</button></div>`;
    el.querySelector('[data-fechar]').onclick = () => { fechar(); document.querySelectorAll('.ficha-card').forEach(c => c.remove()); };
  });
}

/* liga os botões do cartão da Home e abre a ficha sozinha uma vez (quando não há outra janela aberta) */
export function bindFicha(root) {
  root.querySelector('[data-ficha-open]')?.addEventListener('click', () => { track('ficha_card_click', {}); abrirFicha(); });
  root.querySelector('[data-ficha-skip]')?.addEventListener('click', e => {
    store.set(DISMISS, Date.now()); track('ficha_dismiss', {}); e.currentTarget.closest('.ficha-card').remove();
  });
  if (root.querySelector('.ficha-card') && !store.get(AUTO)) {
    const t = setInterval(() => {
      if (!document.querySelector('.modal')) { clearInterval(t); store.set(AUTO, '1'); track('ficha_auto_open', {}); abrirFicha(); }
    }, 1000);
    setTimeout(() => clearInterval(t), 60000);
  }
}
