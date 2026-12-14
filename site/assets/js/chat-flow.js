/* Roteiro do chat de upsell (Acelerador Bumbum Cheio) e compra.
   Fluxo: início → problema → apresenta → prova → oferta R$ 67 → (recusa) downsell R$ 33,50 → (recusa) app. */
import { CONFIG } from './config.js';
import { track } from './track.js';
import { decorate, store } from './attribution.js';
import { goCheckout, platform } from './checkout.js';
import { approve, fireBrowserPurchases, lastMethod } from './purchase.js';
import { brl } from './catalogo.js';
import { createChat } from './chat.js';

const U = CONFIG.upsellChat;
const PRODUTO = U.product;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function emailDaUrl() {
  const q = new URLSearchParams(location.search);
  const e = (q.get('email') || q.get('e') || q.get('Email') || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : '';
}

export async function run({ list, actions, bar, nome }) {
  fireBrowserPurchases();                                   // Purchase do front no browser (mesmo event_id do servidor)
  const speed = Math.max(1, +new URLSearchParams(location.search).get('speed') || 1);
  const email = emailDaUrl() || store.get('eb_email') || '';
  if (email) store.set('eb_email', email);
  const c = createChat({ list, actions, bar, speed });
  const ofertaPreco = U.oferta.price, downPreco = U.downsell.price, cheio = CONFIG.products[PRODUTO].price;
  track('upsell_view', { product: PRODUTO, value: ofertaPreco, method_prev: lastMethod() });

  /* ---- compra: botão 1-clique da Cakto, com fallback pro checkout normal se o script não carregar em 5 s ---- */
  function comprar(kind, cfg) {
    return new Promise(res => {
      const value = cfg.price;
      const aceitar = source => {
        track(kind + '_accept', { product: PRODUTO, value, source });
        if (platform() === 'mock') {
          approve({ product: PRODUTO, value, coupon: '', method: lastMethod() || 'card', customer: { email } });
          location.href = decorate('/obrigado/'); return;
        }
        goCheckout(PRODUTO, { source: 'upsell_chat_' + kind, eventName: kind + '_checkout', offer: cfg.offerId, email, value });
      };
      const normal = document.createElement('button');
      normal.className = 'opt primary'; normal.textContent = `Quero o Acelerador por ${brl(value)}`;
      normal.onclick = () => aceitar('checkout');
      if (platform() !== 'cakto' || !cfg.offerId) { res({ normal, aceitar }); return; }
      const box = document.createElement('cakto-upsell-buttons');
      box.innerHTML = `<cakto-upsell-accept bg-color="#C4664A" text-color="#ffffff" upsell-accept-url="${location.origin}/obrigado/" offer-id="${esc(cfg.offerId)}" app-base-url="https://app.cakto.com.br" offer-type="${kind === 'downsell' ? 'downsell' : 'upsell'}">Quero o Acelerador por ${brl(value)}</cakto-upsell-accept>`;
      box.addEventListener('click', e => { if (e.target.closest && e.target.closest('cakto-upsell-accept')) track(kind + '_accept', { product: PRODUTO, value, source: 'cakto_1click' }); });
      if (!document.getElementById('cakto-upsell-js')) {
        const sc = document.createElement('script'); sc.id = 'cakto-upsell-js'; sc.src = 'https://caktoscripts.nyc3.cdn.digitaloceanspaces.com/upsell.js'; document.body.appendChild(sc);
      }
      res({ box, normal, aceitar, cakto: true });
      setTimeout(() => {
        if (customElements.get('cakto-upsell-accept')) return;
        track('cakto_upsell_fallback', { page: 'upsell_chat', kind });
        const n = box.parentElement; if (n) { box.replaceWith(normal); }
      }, 5000);
    });
  }

  async function oferta(kind, cfg) {
    const b = await comprar(kind, cfg);
    const decl = { label: kind === 'upsell' ? 'Agora não' : 'Não, só quero meu acesso', id: 'decline', ghost: true };
    const bt = document.createElement('button'); bt.className = 'opt ghost'; bt.textContent = decl.label;
    return new Promise(res => {
      bt.onclick = () => { c.clear(); c.me(decl.label); track(kind + '_decline', { product: PRODUTO, value: cfg.price }); res('decline'); };
      c.setActions([b.cakto ? b.box : b.normal, bt]);
    });
  }

  /* ---- 1. início ---- */
  await c.say(`Oi, ${nome}! 🎉 Seu pedido do **Efeito Biquíni** foi confirmado.`);
  await c.say('Antes de abrir o seu app, preciso te mostrar uma coisa. Leva 1 minutinho. Posso?');
  await c.ask([{ label: 'Pode falar 👀', primary: true, id: 'ok' }], { stepName: 'inicio' });

  /* ---- 2. problema ---- */
  await c.say('Amanhã cedo, na cama, o seu bumbum vai **acordar** com o ritual de 7 minutos.');
  await c.say('Mas quase ninguém te conta isso: músculo acordado sem comida certa vira músculo acordado… e **vazio**.');
  await c.say('Me conta: quando você come mais pra “dar volume”, quem enche primeiro?');
  const r = await c.ask([{ label: 'A barriga 😩', id: 'barriga' }, { label: 'Nem sei direito', id: 'nao_sei' }], { stepName: 'problema' });
  await c.say(r === 'barriga' ? 'Era isso que eu imaginava. Acontece com quase todas.' : 'Sem problema, a maioria nunca ouviu isso mesmo.');
  await c.say('**O ritual acorda. O prato enche.** Sem um, o outro não funciona inteiro.');

  /* ---- 3. apresenta ---- */
  await c.say('Por isso criamos o **Acelerador Bumbum Cheio**:', { img: '/assets/img/capa-acelerador.webp', alt: 'Capa do Acelerador Bumbum Cheio' });
  await c.say('✅ O que pôr no prato em cada refeição pra o bumbum encher **sem engordar a barriga**\n✅ Cardápio pronto de **21 dias**, o mesmo tempo do seu ritual\n✅ Lista de compras de supermercado comum. Nada de suplemento caro\n✅ Regra do prato pela mão: sem balança, sem contar caloria', { wait: 1800 });
  await c.say('🎁 E só aqui no chat: as **10 receitas rápidas que enchem o bumbum** (crepioca de 3 minutos, panqueca de banana…).');
  await c.say('Ele entra como uma **nova aba no seu app**, do lado do ritual.');

  /* ---- 4. prova (só imagens reais de config.provas) ---- */
  if ((CONFIG.provas || []).length) {
    await c.say('Olha quem já começou:');
    await c.carousel(CONFIG.provas.slice(0, 6), 'Resultados de alunas do ritual. Cada corpo responde no seu tempo.');
  }

  /* ---- 5. oferta ---- */
  await c.say(`Normalmente o Acelerador custa ${brl(cheio)}. Pra quem acabou de entrar, liberei uma condição só nesta tela:`);
  await c.say('', {
    card: true,
    html: `<div class="oferta-card"><small>SÓ AGORA · NESTE CHAT</small><p>De <s>${brl(cheio)}</s> por apenas</p><span class="big">${brl(ofertaPreco)}</span><p class="inst">pagamento único · entra no seu app na hora</p><p class="gar">🛡️ Garantia de ${U.garantiaDias} dias: se não gostar, devolvemos tudo.</p></div>`,
    wait: 1200,
  });
  c.progress(9);
  let r2 = await oferta('upsell', U.oferta);

  /* ---- 6. downsell 50% ---- */
  if (r2 === 'decline') {
    track('downsell_view', { product: PRODUTO, value: downPreco });
    await c.say('Espera, ' + nome + '. Antes de você ir…');
    await c.say(`Não quero que o seu bumbum acorde e fique sem o prato certo. Então liberei **50% de desconto**, só agora.`);
    await c.say('', {
      card: true,
      html: `<div class="oferta-card"><small>ÚLTIMA CHANCE · 50% OFF</small><p>De <s>${brl(ofertaPreco)}</s> por apenas</p><span class="big">${brl(downPreco)}</span><p class="inst">mesmo Acelerador, mesmas 10 receitas de presente</p><p class="gar">🛡️ Garantia de ${U.garantiaDias} dias.</p></div>`,
      wait: 1200,
    });
    c.progress(10);
    r2 = await oferta('downsell', U.downsell);
  }

  /* ---- 7. recusou tudo → app ---- */
  await c.say('Tudo bem, sem pressão! 💛 O seu acesso ao **Efeito Biquíni** está pronto.');
  await c.say('Amanhã cedo, na cama: ritual de 7 minutos. A gente se vê lá. O Acelerador continua disponível dentro do app, no preço normal.');
  c.progress(11);
  const go = document.createElement('a');
  go.className = 'opt primary opt-link'; go.textContent = 'Acessar meu app';
  go.href = decorate(U.next + (email ? (U.next.includes('?') ? '&' : '?') + 'email=' + encodeURIComponent(email) : ''));
  go.onclick = () => track('upsell_to_app', {});
  c.setActions([go]);
}
