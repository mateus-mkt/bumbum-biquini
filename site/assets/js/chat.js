/* Motor do chat estilo WhatsApp (upsell). Sem dependências.
   Uso: const c = createChat({ list, actions, bar, speed });  await c.say('texto', {img}); await c.ask([...]); */
import { track } from './track.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createChat({ list, actions, bar, avatar = '/assets/img/icon-192.png', speed = 1 }) {
  let lastBot = false, steps = 0, total = 10;
  /* rastreio por etapa: cada pergunta mostrada (chat_step_view) e respondida (chat_step, com o tempo até responder) */
  const t0 = Date.now(), seg = t => Math.round((Date.now() - t) / 1000);
  const est = { etapa: 'inicio', n: 0, respondida: true };
  const scroll = () => requestAnimationFrame(() => list.parentElement.scrollTo({ top: list.parentElement.scrollHeight, behavior: 'smooth' }));
  const row = (cls, inner) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = inner; list.appendChild(d); scroll(); return d; };
  const progress = n => { steps = n ?? steps + 1; if (bar) bar.style.width = Math.min(100, (steps / total) * 100) + '%'; };

  async function typing(ms) {
    const t = row('bot-row' + (lastBot ? ' cont' : ''), `<span class="av">${lastBot ? '' : `<img src="${avatar}" alt="">`}</span><div class="bubble typing"><i></i><i></i><i></i></div>`);
    await sleep(ms / speed); t.remove();
  }

  /* fala do bot. texto vira bolha; opts.img = imagem; opts.html = HTML cru (já confiável); opts.wait = ms de "digitando…" */
  async function say(text, opts = {}) {
    const len = (text || '').length;
    await typing(opts.wait ?? Math.min(2400, 700 + len * 18));
    const first = !lastBot;
    const body = (opts.img ? `<img class="pic" src="${esc(opts.img)}" alt="${esc(opts.alt || '')}">` : '') + (opts.html || (text ? `<p>${esc(text).replace(/\n/g, '<br>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</p>` : ''));
    row('bot-row' + (first ? '' : ' cont'), `<span class="av">${first ? `<img src="${avatar}" alt="">` : ''}</span><div class="bubble${first ? ' first' : ''}${opts.card ? ' card' : ''}">${body}</div>`);
    lastBot = true;
  }

  /* carrossel de imagens (provas) */
  async function carousel(imgs, legenda) {
    await typing(900);
    row('bot-row cont', `<span class="av"></span><div class="bubble wide"><div class="car">${imgs.map(i => `<img src="${esc(i.img)}" alt="${esc(i.alt || '')}" loading="lazy">`).join('')}</div>${legenda ? `<p class="cap">${esc(legenda)}</p>` : ''}</div>`);
    lastBot = true;
  }

  /* resposta da pessoa */
  function me(text) { row('me-row', `<div class="bubble me">${esc(text)}</div>`); lastBot = false; }

  /* botões de escolha (some ao clicar e vira a bolha da pessoa). opts = [{label, id, primary, html}] */
  function ask(opts, { stepName = '' } = {}) {
    return new Promise(res => {
      actions.innerHTML = '';
      const shown = Date.now();
      est.etapa = stepName; est.n += 1; est.respondida = false;
      track('chat_step_view', { etapa: stepName, n: est.n, seg: seg(t0) });   // 'etapa' (texto): no PostHog 'step' é numérico (quiz)
      opts.forEach(o => {
        const b = document.createElement('button');
        b.className = 'opt' + (o.primary ? ' primary' : '') + (o.ghost ? ' ghost' : '');
        b.innerHTML = o.html || esc(o.label);
        b.onclick = () => {
          actions.innerHTML = '';
          if (!o.silent) me(o.me || o.label);
          est.respondida = true;
          track('chat_step', { etapa: stepName, choice: o.id || o.label, n: est.n, seg_resposta: seg(shown) });
          res(o.id ?? o.label);
        };
        actions.appendChild(b);
      });
      scroll();
    });
  }

  /* coloca elementos custom (ex.: botão 1-clique da Cakto) na área de ações */
  function setActions(nodes) { actions.innerHTML = ''; nodes.forEach(n => actions.appendChild(n)); scroll(); }
  const clear = () => { actions.innerHTML = ''; };
  const setTotal = n => { total = n; };

  /* marca uma etapa sem botão de resposta (ex.: card de oferta) para o evento de saída saber onde a pessoa parou */
  const marcar = nome => { est.etapa = nome; est.n += 1; est.respondida = false; };
  const estado = () => ({ ultima_etapa: est.etapa, n: est.n, respondeu: est.respondida, seg: seg(t0) });

  return { say, carousel, me, ask, setActions, clear, sleep, progress, setTotal, marcar, estado };
}
