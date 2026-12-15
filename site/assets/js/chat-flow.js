/* Roteiro do chat de upsell (Bumbum Sob Medida) e compra.
   Mesma mecânica de antes (11 etapas, Pix no chat, 1-clique no cartão, downsell = mesmo produto por 50%), copy nova (14/12):
   abertura → meta → área → compromisso → parabéns + 3 semanas → PROBLEMA NOVO (a maioria larga no dia 4; o espelho engana)
   → solução (o ritual acorda, o plano faz chegar) + presente cedo (Receitas) → prova + selos → 3 entregáveis + 3 bônus com valor acumulado (R$ 192)
   → R$ 67 → downsell R$ 33,50 → app logado.
   As respostas vão ao n8n E ficam em localStorage `eb_chat` (alimentam o "Meu plano" do app).
   Nada de escassez falsa: o app também vende o produto a R$ 67, então o R$ 67 aqui é “preço de boas-vindas”, nunca “só neste chat”; só o R$ 33,50 existe apenas aqui.
   Base: Ouro VTurb (upsell ≠ próximo estágio; problema novo; presente cedo; bônus que mata objeção). Ver docs/revisao-copy.md. */
import { CONFIG } from './config.js';
import { track } from './track.js';
import { decorate, store, visitorId } from './attribution.js';
import { goCheckout, platform } from './checkout.js';
import { approve, fireBrowserPurchases, lastMethod } from './purchase.js';
import { brl } from './catalogo.js';
import { createChat } from './chat.js';
import { postJSON, outbox } from './outbox.js';
import { metodoDoFront, pixCriar, pixPago, qrSvg, copiar } from './pix-chat.js';

const U = CONFIG.upsellChat;
const PRODUTO = U.product;
const NOME = CONFIG.products[PRODUTO]?.name || 'Bumbum Sob Medida';
const VALOR_CHEIO = 192;   // 37 + 47 + 37 + 27 + 17 + 27 (3 entregáveis + 3 bônus), valores de referência de cada item
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function emailDaUrl() {
  const q = new URLSearchParams(location.search);
  const e = (q.get('email') || q.get('e') || q.get('Email') || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : '';
}

export async function run({ list, actions, bar, nome }) {
  fireBrowserPurchases();                                   // Purchase do front no browser (mesmo event_id do servidor)
  const speed = Math.max(1, +new URLSearchParams(location.search).get('speed') || 1);
  let email = emailDaUrl() || store.get('eb_email') || '';
  if (email) store.set('eb_email', email);
  const c = createChat({ list, actions, bar, speed });
  const ofertaPreco = U.oferta.price, downPreco = U.downsell.price;
  const desconto = VALOR_CHEIO - ofertaPreco, pct = Math.round((desconto / VALOR_CHEIO) * 100);
  const v = {};                                              // respostas (viram texto nas mensagens seguintes)
  const T = 11; c.setTotal(T); let etapa = 0; const passo = () => c.progress(++etapa);
  track('upsell_view', { product: PRODUTO, value: ofertaPreco, method_prev: lastMethod() });   // abriu o chat (o preço aparece em upsell_offer_view)

  /* saída: 1 evento com a etapa em que a pessoa parou e o que ela chegou a ver (oferta, downsell, Pix) */
  const fim = { viu_oferta: false, viu_downsell: false, pix_aberto: '', resultado: '' };
  let saiu = false;
  window.addEventListener('pagehide', () => {
    if (saiu || fim.resultado === 'pix_pago') return; saiu = true;
    track('chat_leave', { ...c.estado(), ...fim });
  });

  /* ---- compra ----
     Pagou o front no Pix → QR Code aqui no chat (sem checkout). Cartão → botão 1-clique da Cakto (fallback pro checkout em 5 s).
     PicPay/Pagaleve/parcelado/dúvida → checkout normal. O método vem do webhook da Cakto, via n8n (pix-chat.js). */
  let metodoP = null;
  /* A página de upsell aberta pela Cakto nem sempre traz o e-mail: sem ele, o n8n acha a compra do front pelo visitor_id e devolve o e-mail. */
  const metodo = () => (metodoP ||= platform() === 'cakto' && (email || visitorId())
    ? metodoDoFront({ email, vid: visitorId() }).then(r => {
        // e-mail da compra do front (o guardado pode ser de uma compra antiga neste aparelho)
        if (r.email && r.email !== email) { track('pix_chat_email_resolvido', { trocou: !!email }); email = r.email; store.set('eb_email', email); }
        return r.metodo;
      })
    : Promise.resolve(''));
  const tentou1clique = {};                                  // oferta já tentou o 1-clique da Cakto (para não reaproveitar um botão preso em “processando”)
  function comprar(kind, cfg) {
    return new Promise(async res => {
      const value = cfg.price;
      const irCheckout = source => goCheckout(PRODUTO, { source: 'upsell_chat_' + kind, eventName: kind + '_checkout', offer: cfg.offerId, email, value });
      const aceitar = source => {
        fim.resultado = kind + '_checkout';
        track(kind + '_accept', { product: PRODUTO, value, source });
        if (platform() === 'mock') {
          approve({ product: PRODUTO, value, coupon: '', method: lastMethod() || 'card', customer: { email } });
          location.href = decorate('/obrigado/'); return;
        }
        irCheckout();
      };
      const normal = document.createElement('button');
      normal.className = 'opt primary'; normal.textContent = `Quero o ${NOME} por ${brl(value)}`;
      normal.onclick = () => aceitar('checkout');
      const rota = (r, m = '') => track(kind + '_botao', { rota: r, metodo_front: m, value });   // qual botão de pagamento apareceu
      if (platform() !== 'cakto' || !cfg.offerId) { rota('checkout'); res({ normal, aceitar }); return; }
      const m = await metodo();
      if (m === 'pix' && email) { track('pix_chat_offer', { kind }); rota('pix_na_tela', m); res({ normal, irCheckout, pix: true }); return; }
      if (m === 'outro') { track('upsell_checkout_metodo', { kind }); rota('checkout', m); res({ normal, aceitar }); return; }
      rota('cakto_1clique', m || 'desconhecido');
      const novaCaixa = () => {
        const b = document.createElement('cakto-upsell-buttons');
        b.innerHTML = `<cakto-upsell-accept bg-color="#C4664A" text-color="#ffffff" upsell-accept-url="${location.origin}/obrigado/" offer-id="${esc(cfg.offerId)}" app-base-url="https://app.cakto.com.br" offer-type="${kind === 'downsell' ? 'downsell' : 'upsell'}">Quero o ${NOME} por ${brl(value)}</cakto-upsell-accept>`;
        b.addEventListener('click', e => { if (e.target.closest && e.target.closest('cakto-upsell-accept')) { tentou1clique[kind] = true; track(kind + '_accept', { product: PRODUTO, value, source: 'cakto_1click' }); } });
        return b;
      };
      let box = novaCaixa();
      /* Voltou do checkout pelo “Voltar” (página restaurada do cache): o botão da Cakto fica em “processando” para sempre.
         Se já tinha clicado, troca pelo botão normal (checkout); senão recria o botão do zero. */
      window.addEventListener('pageshow', e => {
        if (!e.persisted || !box.isConnected) return;
        if (tentou1clique[kind]) { track('cakto_1click_voltou', { kind }); box.replaceWith(normal); box = normal; }
        else { const nova = novaCaixa(); box.replaceWith(nova); box = nova; }
      });
      if (!document.getElementById('cakto-upsell-js')) {
        const sc = document.createElement('script'); sc.id = 'cakto-upsell-js'; sc.src = 'https://caktoscripts.nyc3.cdn.digitaloceanspaces.com/upsell.js'; document.body.appendChild(sc);
      }
      res({ box, normal, aceitar, cakto: true });
      setTimeout(() => {
        if (customElements.get('cakto-upsell-accept')) return;
        track('cakto_upsell_fallback', { page: 'upsell_chat', kind });
        if (box.isConnected && box !== normal) box.replaceWith(normal);
      }, 5000);
    });
  }

  /* Pix na tela: cria a cobrança, mostra QR + "copiar código" e confere o pagamento a cada 4 s. Falhou → checkout normal. */
  async function pagarPix(kind, cfg, irCheckout, ghost, recusar, setParar) {
    const value = cfg.price;
    const gera = document.createElement('button'); gera.className = 'opt'; gera.disabled = true; gera.textContent = 'Gerando o seu Pix…';
    c.setActions([gera]);
    track(kind + '_accept', { product: PRODUTO, value, source: 'pix_chat' });
    const j = await pixCriar(email, kind);
    if (!j.ok) {
      track('pix_chat_falha', { kind });
      await c.say('Não consegui gerar o Pix por aqui agora 😔 Sem problema: vou abrir o checkout seguro pra você terminar por lá.', { wait: 900 });
      irCheckout();
      /* se o checkout não abrir (bloqueio, volta pelo cache), o botão não pode ficar preso em "Gerando o seu Pix…" */
      setTimeout(() => {
        const abrir = document.createElement('button'); abrir.className = 'opt primary'; abrir.textContent = `Abrir o checkout (${brl(value)})`;
        abrir.onclick = () => irCheckout();
        c.setActions([abrir, ghost]);
      }, 4000);
      return;
    }
    track('pix_chat_gerado', { kind, value });
    const geradoEm = Date.now(); fim.pix_aberto = kind;
    await c.say('', { card: true, wait: 700, html: `<div class="pix-card"><small>PIX · ${esc(brl(j.valor || value))}</small><div class="pix-qr">${qrSvg(j.qr)}</div><p class="pix-how">Abra o app do seu banco, escolha <b>Pix → Copia e Cola</b> e cole o código. Ou leia o QR Code com outro celular.</p><p class="pix-status" aria-live="polite">⏳ Aguardando o pagamento…</p></div>` });
    const statusEl = () => [...list.querySelectorAll('.pix-status')].pop();
    const copia = document.createElement('button'); copia.className = 'opt primary'; copia.textContent = '📋 Copiar código Pix';
    copia.onclick = async () => { const ok = await copiar(j.qr); track('pix_chat_copiar', { kind, ok }); copia.textContent = ok ? '✅ Código copiado! Cole no app do banco' : 'Segure no código acima e copie'; };
    const outro = document.createElement('button'); outro.className = 'opt ghost'; outro.textContent = 'Prefiro pagar no checkout';
    outro.onclick = () => { parar(); track(kind + '_checkout', { source: 'pix_chat_prefere_checkout' }); irCheckout(); };
    c.setActions([copia, outro, ghost]);
    let vivo = true, busy = false;
    const parar = () => { vivo = false; clearInterval(timer); document.removeEventListener('visibilitychange', volta); };
    setParar(parar);
    const expiraEm = Date.parse(j.expira || '') || Date.now() + 30 * 60 * 1000;
    const confere = async () => {
      if (!vivo || busy) return; busy = true;
      const pago = await pixPago(email, kind, j.desde);
      busy = false;
      if (!vivo) return;
      if (pago) {
        parar(); fim.resultado = 'pix_pago'; track(kind + '_pix_pago', { product: PRODUTO, value, seg_ate_pagar: Math.round((Date.now() - geradoEm) / 1000) });
        const el = statusEl(); if (el) el.textContent = '✅ Pagamento confirmado!';
        c.clear();
        await c.say(`Pagamento confirmado! 🎉 O **${NOME}** já está liberado no seu app. Te levando pra lá…`, { wait: 600 });
        setTimeout(() => { location.href = decorate('/obrigado/' + (email ? '?email=' + encodeURIComponent(email) : '')); }, 1500);
      } else if (Date.now() > expiraEm) {
        parar(); fim.pix_aberto = ''; track('pix_chat_expirou', { kind });
        const el = statusEl(); if (el) el.textContent = '⌛ Esse Pix expirou.';
        const novo = document.createElement('button'); novo.className = 'opt primary'; novo.textContent = 'Gerar um novo Pix';
        novo.onclick = () => pagarPix(kind, cfg, irCheckout, ghost, recusar, setParar);
        c.setActions([novo, ghost]);
      }
    };
    const volta = () => { if (document.visibilityState === 'visible') confere(); };   // voltou do app do banco → confere já
    const timer = setInterval(confere, 4000);
    document.addEventListener('visibilitychange', volta);
  }

  async function oferta(kind, cfg, recusa) {
    const b = await comprar(kind, cfg);
    const bt = document.createElement('button'); bt.className = 'opt ghost'; bt.textContent = recusa;
    return new Promise(res => {
      let parar = () => {};
      const recusar = () => { parar(); c.clear(); c.me(recusa); fim.resultado = kind + '_recusou'; track(kind + '_decline', { product: PRODUTO, value: cfg.price, ...c.estado() }); res('decline'); };
      bt.onclick = recusar;
      if (b.pix) b.normal.onclick = () => pagarPix(kind, cfg, b.irCheckout, bt, recusar, f => { parar = f; });
      c.setActions([b.cakto ? b.box : b.normal, bt]);
    });
  }

  /* ---- 0. abertura: gatilho de permanência ---- */
  await c.say(`Oi, ${nome}! 🥰 Parabéns pela decisão. **Não feche esta tela ainda.**`);
  await c.say('O seu acesso ao **Efeito Biquíni** está sendo preparado e fica pronto em instantes. Me responde **4 perguntinhas** aqui embaixo (uns 30 segundos) pra eu montar o **seu plano**, e **no final eu libero o seu acesso, com um presente que só aparece aqui** 🎁');
  await c.ask([{ label: 'Bora! 💪', primary: true, id: 'ok' }], { stepName: 'abertura' }); passo();

  /* ---- 1. meta ---- */
  await c.say('Fecha o olho e se imagina daqui a **1 ano**, de biquíni, de costas pro espelho. 😏 O que você mais quer ver?');
  v.meta = await c.ask([
    { label: 'O bumbum cheio, preenchendo a calça', id: 'o bumbum cheio, preenchendo a calça' },
    { label: 'Um corpo que eu tenho orgulho de mostrar', id: 'um corpo que eu tenho orgulho de mostrar' },
  ], { stepName: 'meta' }); passo();

  /* ---- 2. área ---- */
  await c.say('O ritual de 7 minutos já cuida do bumbum 💪 Que **outra** área você quer transformar junto, a que mais te faz se esconder?');
  v.area = await c.ask([
    { label: 'Barriga', id: 'a barriga' },
    { label: 'Corpo todo', id: 'o corpo todo' },
    { label: 'Pernas', id: 'as pernas' },
  ], { stepName: 'area' }); passo();

  /* ---- 3. compromisso ---- */
  await c.say('Última perguntinha antes de eu te mostrar o que vem aí: você quer um resultado que **some em um mês**… ou um corpo que **fica**?');
  v.comp = await c.ask([{ label: 'Quero que fique ✨', id: 'dura' }, { label: 'Só resultado rápido', id: 'rapido' }], { stepName: 'compromisso' }); passo();

  /* ficha do chat: as respostas viram dados da pessoa (n8n) E ficam no aparelho (eb_chat) para alimentar o "Meu plano" do app */
  const salvarFicha = extra => {
    const f = { tipo: 'chat_upsell', email, visitor_id: visitorId(), nome, ...extra, at: new Date().toISOString() };   // visitor_id liga as respostas ao quiz/pedido no banco
    outbox('chat_ficha', f); postJSON(CONFIG.n8n.ficha, f);
    try { localStorage.setItem('eb_chat', JSON.stringify({ ...JSON.parse(localStorage.getItem('eb_chat') || '{}'), ...extra })); } catch (e) { /* ok */ }
  };
  salvarFicha({ meta: v.meta, area: v.area, comp: v.comp, compromisso: v.comp });

  /* ---- 4. parabéns + linha do tempo das 3 semanas ---- */
  await c.say(`${nome}, antes de qualquer coisa: **parabéns**. Você fez hoje o que a maioria deixa pra uma segunda-feira que nunca chega.`);
  await c.say('E você não comprou mais um treino salvo no celular que nunca sai do lugar. Você comprou **21 dias guiados**, de 7 minutos, ainda na cama, com a voz e o vídeo te levando movimento por movimento.');
  await c.say('Olha o que vem pela frente 👇', { wait: 900 });
  await c.say('**Semana 1 · Acordar:** no dia seguinte você sente o bumbum trabalhando, aquele músculo que ficava dormindo. É o primeiro sinal.', { wait: 1500 });
  await c.say('**Semana 2 · Segurar:** o ritual que parecia estranho no dia 1 fica leve. Você pega o ritmo e se pega olhando de lado no espelho.', { wait: 1500 });
  await c.say('**Semana 3 · Encher:** no fim dos 21 dias, a calça começa a marcar diferente. É o primeiro degrau 😏', { wait: 1500 });
  await c.ask([{ label: 'Quero muito isso 😍', primary: true, id: 'ok' }], { stepName: 'diagnostico' }); passo();

  /* ---- 5. o problema novo: a maioria larga no dia 4 (e o espelho engana) ---- */
  await c.say(`Mas deixa eu te contar o que quase ninguém conta, ${nome}. Quase ninguém desiste porque o ritual não funciona.`);
  await c.say('A maioria larga **por volta do dia 4**: a rotina aperta, o espelho ainda não mostra nada e **ninguém está olhando** se você fez ou não.');
  await c.say('Pior: o espelho **engana**. Você se vê todo dia, então não percebe a mudança. Sem enxergar a evolução, vem o “será que está funcionando?”… e o ritual vira mais um programa parado no celular 😔', { wait: 2800 });
  await c.say('Me fala a verdade: já te aconteceu de começar um programa animada e largar antes do fim?');
  v.recaida = await c.ask([
    { label: 'Já, mais de uma vez 😔', id: 'ja' },
    { label: 'Ainda não, e não quero que aconteça', id: 'nao' },
  ], { stepName: 'problema' }); passo();
  salvarFicha({ recaida: v.recaida });

  /* ---- 6. a solução (+ presente cedo) ---- */
  await c.say(v.recaida === 'ja'
    ? `Então você sabe do que eu tô falando, e **não foi culpa sua**: ninguém acompanhou você. Foi **exatamente** por isso que eu criei o **${NOME}**.`
    : `E não vai acontecer. Foi **exatamente** por isso que eu criei o **${NOME}**.`);
  await c.say('Presta atenção na diferença: o ritual te dá o **movimento**. O seu plano te dá o **caminho até o dia 21**: no seu horário, com a sua evolução registrada e a sua dúvida respondida na hora.', { wait: 2400 });
  await c.say('**O ritual acorda. O seu plano faz chegar.**');
  await c.say('🎁 E como você **acabou de entrar**, tem um presente esperando por você: **10 receitas rápidas** com modo cozinha e lista de mercado que se monta sozinha (valor R$ 27). Já já eu te mostro.', { wait: 1500 });
  await c.ask([{ label: 'Quero ver isso acontecer 👀', primary: true, id: 'ok' }], { stepName: 'o_programa' }); passo();

  /* ---- 7. prova + selos (jornada) ---- */
  await c.say('E você não faz no escuro: o app marca cada dia que você conclui e vai liberando os **selos de 3, 7, 14 e 21 dias**. Quando bate o “hoje não”, é a sua sequência que te levanta, e no Sob Medida você ganha **+3 escudos** pra perdoar dias corridos.', { wait: 2400 });
  if ((CONFIG.provas || []).length) {
    await c.say('Olha quem já começou 👇', { wait: 900 });
    await c.carousel(CONFIG.provas.slice(0, 6), 'Resultados de alunas do ritual. Cada corpo responde no seu tempo.');
  }
  await c.say(`Os selos vão caindo sem você perceber e o ritual vira **rotina**. Daqui a um ano é **você** na foto, de frente, sem procurar ângulo, querendo ${v.meta}.`, { wait: 2000 });
  await c.ask([{ label: 'E o que vem dentro? 🎁', primary: true, id: 'ok' }], { stepName: 'prova' }); passo();

  /* ---- 8. tudo que vem dentro: 3 entregáveis + 3 bônus, cada um mata uma objeção; valor acumulado a cada item ---- */
  await c.say(`Olha tudo o que vem dentro do **${NOME}** 👇`, { wait: 1000 });
  await c.say('🎯 **Meu Plano** · valor R$ 37\nSe você pensa “será que isso é pra mim?”: um relatório do **seu perfil** (feito com as suas respostas) e a rotina **no seu horário**, com lembrete na agenda.\n**Valor até aqui: R$ 37**', { wait: 1700 });
  await c.say('📸 **Diário da Evolução** · valor R$ 47\nO espelho engana, a linha do tempo não. Suas fotos e medidas ficam **só no seu celular**, com o antes × depois e um **vídeo da sua evolução** pra compartilhar, se quiser.\n**Valor até aqui: R$ 84**', { wait: 1700 });
  await c.say('🔍 **Lupa do Movimento** · valor R$ 37\nSe você pensa “será que estou fazendo certo?”: os movimentos em **câmera lenta**, mostrando **onde sentir**, o erro comum e o certo, mais um **tira-dúvidas** com as perguntas que toda aluna faz.\n**Valor até aqui: R$ 121**', { wait: 1700 });
  await c.say('🎁 **BÔNUS · Ritual em Áudio** · valor R$ 27\nPro dia sem energia: **7 minutos ou só 3**, é só dar play e fechar os olhos.\n**Valor até aqui: R$ 148**', { wait: 1500 });
  await c.say('🎁 **BÔNUS · Plano Anti-Desistência** · valor R$ 17\nSe você já largou antes: **+3 escudos** na sua sequência, mensagens de retomada e uma versão de **1 minuto** pro dia em que nada deu certo.\n**Valor até aqui: R$ 165**', { wait: 1500 });
  await c.say('🎁 **PRESENTE · 10 receitas rápidas** · valor R$ 27\nCrepioca de 3 minutos, panqueca de banana, overnight oats… com **modo cozinha** e **lista de mercado automática**.\n**Valor total: R$ 192**', { wait: 1700 });
  await c.say(`E tudo isso entra como uma **nova aba no seu app**, do lado do ritual, na hora. Como você quer transformar ${v.area} junto com o bumbum, o seu plano já nasce pensando nisso.`, { wait: 1800 });
  await c.ask([{ label: 'AGORA sim, quanto custa? 🚀', primary: true, id: 'ok' }], { stepName: 'beneficios' }); passo();

  /* ---- 9. oferta: valor R$ 192 → R$ 67 (preço de boas-vindas, sem “só aqui”: o app vende igual) ---- */
  await c.say(`Faz a conta comigo: o **${NOME}** completo vale **${brl(VALOR_CHEIO)}**. 37 + 47 + 37 + 27 + 17 + 27.`, { wait: 1800 });
  await c.say('Mas eu não quero te ver fazer 4 dias lindos e sumir. Isso é ruim pra você, e pra mim também, que quero aluna que **chega no dia 21**, não aluna frustrada.', { wait: 2000 });
  await c.say(`Por isso, como você **acabou de entrar** no Efeito Biquíni, liberei o preço de boas-vindas: **${brl(ofertaPreco)}**, em **pagamento único**. Sem mensalidade, sem renovação. Dá **menos de R$ 3,20 por dia**, durante os 21 dias.`, { wait: 2400 });
  await c.say(`São **${brl(desconto)} a menos** que o valor cheio, ${pct}% de desconto.`, { wait: 900 });
  await c.say(`E o plano sai do que **você** respondeu: “${v.meta}”, somando **${v.area}**. ${v.comp === 'rapido' ? 'Você quer resultado **rápido**: o plano te mantém firme nos primeiros dias, que são os que decidem.' : 'Você me disse que quer que **fique**: o que faz ficar é constância, e é isso que o plano cuida.'}`, { wait: 2200 });
  await c.say(`Faz o ritual, registra a sua evolução e segue o plano: no dia 21 você compara com a foto do dia 1. E se em **${U.garantiaDias} dias** achar que não é pra você, chama o suporte e pede o dinheiro de volta. **O risco é todo meu.**`, { wait: 2400 });
  await c.say('', {
    card: true,
    html: `<div class="oferta-card"><small>OFERTA DE BOAS-VINDAS · ${NOME.toUpperCase()}</small><p>De <s>${brl(VALOR_CHEIO)}</s> por apenas</p><span class="big">${brl(ofertaPreco)}</span><p class="inst">pagamento único · menos de R$ 3,20 por dia · entra no seu app na hora</p><p class="gar">🛡️ Garantia de ${U.garantiaDias} dias: se não gostar, devolvemos tudo.</p></div>`,
    wait: 1200,
  });
  passo();
  fim.viu_oferta = true; c.marcar('oferta');
  track('upsell_offer_view', { product: PRODUTO, value: ofertaPreco, valor_cheio: VALOR_CHEIO, seg: c.estado().seg });
  let r = await oferta('upsell', U.oferta, 'Agora não');

  /* ---- 10. downsell 50% (este preço só existe aqui) ---- */
  if (r === 'decline') {
    track('downsell_view', { product: PRODUTO, value: downPreco });
    await c.say(`Espera, ${nome}. Antes de fechar essa tela. 🥺`);
    await c.say(`Eu li o que você me respondeu: “${v.meta}”. E eu não quero que o preço seja o motivo de você largar no dia 4, sem ninguém te acompanhar.`, { wait: 2400 });
    await c.say(`Então fica assim: o **${NOME} completo** por **${brl(downPreco)}**. É **metade do preço**, e esse valor só existe nesta tela.`, { wait: 2000 });
    await c.say('Mesmo plano, mesmo diário, mesma lupa, os mesmos 3 bônus, as mesmas 10 receitas, a mesma garantia. **Só o preço é outro.**', { wait: 1800 });
    await c.say(`Se você fechar esta tela, o valor de ${brl(downPreco)} **não volta**. 👇`, { wait: 1800 });
    await c.say('', {
      card: true,
      html: `<div class="oferta-card"><small>ÚLTIMA CHANCE · 50% OFF</small><p>De <s>${brl(ofertaPreco)}</s> por apenas</p><span class="big">${brl(downPreco)}</span><p class="inst">o mesmo ${NOME}, com os 3 bônus e as 10 receitas</p><p class="gar">🛡️ Garantia de ${U.garantiaDias} dias.</p></div>`,
      wait: 1000,
    });
    passo();
    fim.viu_downsell = true; c.marcar('downsell');
    track('downsell_offer_view', { product: PRODUTO, value: downPreco, seg: c.estado().seg });
    r = await oferta('downsell', U.downsell, 'Não, só quero meu acesso');
  }

  /* ---- 11. recusou tudo → app (já logado com o e-mail da compra) ---- */
  await c.say(`Tudo bem, ${nome}. Sem pressão. 🥰`);
  await c.say('O seu **Efeito Biquíni** já está garantido no app. É só clicar no botão abaixo pra entrar 👇 Amanhã cedo, na cama: ritual de 7 minutos. E o ' + NOME + ' continua te esperando na aba **Protocolos**, quando você quiser.', { wait: 1800 });
  c.progress(T);
  const go = document.createElement('a');
  go.className = 'opt primary opt-link'; go.textContent = '📱 Acessar meu app';
  go.href = decorate(U.next + (email ? (U.next.includes('?') ? '&' : '?') + 'email=' + encodeURIComponent(email) : ''));
  c.marcar('final_app');
  go.onclick = () => { fim.resultado = fim.resultado || 'foi_pro_app'; track('upsell_to_app', { logged: !!email, ...c.estado() }); };
  c.setActions([go]);
}
