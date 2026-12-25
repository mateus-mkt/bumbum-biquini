/* Telas da oferta nova da ficha (22/12, protótipo aprovado): Acelerador Bumbum Cheio = acompanhamento com a Bia no WhatsApp + bônus.
   Só HTML e comportamento de página (vídeo, revelar no pitch, contagem, "oferta vista"). A compra (Pix / 1 clique) fica em anamnese.js.
   Ordem: devolutiva curta + presente → oferta (vídeo; o bloco de preço aparece no pitch, ou já aberto sem vídeo) → downsell (só a Bia, R$ 47).
   Preço por segmento: Pix ou desconhecido → valor à vista em destaque + "ou 12x no cartão".
   Front no cartão → 1 clique da Cakto, que repete o parcelamento da compra do front (decisão do dono, 22/12: upsellInstallmentsFollowMain).
   Como não sabemos em quantas vezes ela pagou o front, o destaque é o valor cheio + "mesmo cartão e mesmo parcelamento". */
import { CONFIG } from './config.js';
import { track } from './track.js';
import { mountPlayer } from './player.js';
import { store } from './attribution.js';
import { devolutivaCurta, fichaNaOferta, esc } from './devolutiva.js';

const A = () => CONFIG.anamnese;
const OF = () => CONFIG.anamnese.ofertas.acomp;
const brl = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(',00', '');
const brlInt = v => 'R$ ' + Number(v).toLocaleString('pt-BR');
const porDia = v => brl(Math.round((v / 21) * 100) / 100);   // nos 21 dias do ritual (dono, 23/12)

/* ---------- 1 · devolutiva curta + presente ---------- */
export function htmlDevolutiva(r, nome, quiz) {
  const d = devolutivaCurta(r, nome, quiz);
  return `<article class="an-carta">
      <h1>${d.titulo}</h1>
      <p>${d.sub}</p>
      <div class="an-bloco">${d.conta}</div>
      <div class="up-diag"><b class="t">🔬 O SEU DIAGNÓSTICO</b>${d.diag}</div>
      <div class="up-presente">
        <img src="/assets/img/up/04-sq.webp" alt="" width="74" height="74">
        <div><b>🎁 PRESENTE LIBERADO NO SEU APP</b><p>O <b>Lanche da Cama de hoje à noite</b>: 2 minutos antes de dormir. É seu, comprando qualquer coisa ou não.</p></div>
      </div>
      <p class="up-gancho">${d.gancho}</p>
    </article>
    <button class="btn terra pulse" id="ver">VER O QUE EU PRECISO TE MOSTRAR ▶</button>
    <p class="up-aviso">${videoAcomp() ? '⏱️ leva menos de 5 minutos · ' : ''}seu acesso já está garantido</p>`;
}

/* ---------- 2/3 · oferta ---------- */
/* resumo do preço + botão logo abaixo da headline / do vídeo: o bloco completo (capa + 5 itens) empurra o preço ~2 telas pra baixo.
   O botão rola até o bloco de preço e já começa o pagamento lá (Pix na tela ou 1 clique). */
function miniCta(metodo) {
  const of = OF(), p = of.oferta, cartao = metodo === 'cartao';
  return `<div class="up-mini"><p>Acompanhamento com a Bia + Plano, Lanche da Cama e 2 bônus · de <s>${brlInt(of.de)}</s> por <b>${brl(p.price)}</b></p>
    <button class="btn pulse" id="sim3">QUERO A BIA COMIGO</button></div>`;
}

function blocoPreco({ metodo, isenta }) {
  const of = OF(), A1 = A().acomp, p = of.oferta;
  const cartao = metodo === 'cartao';
  const pilha = A1.pilha.map(([t, l, v, img, bonus]) => `<li class="${bonus ? 'bonus' : ''}"><img class="th" src="${img}" alt="" width="52" height="52" loading="lazy"><div><b>${bonus ? 'BÔNUS: ' : ''}${esc(t)}</b><p>${esc(l)}</p></div><span class="v">${esc(v)}</span></li>`).join('');
  const destaque = cartao
    ? `<span class="big">${brl(p.price)}</span><p class="parc">no mesmo cartão e no mesmo parcelamento da sua compra, sem digitar nada</p>`
    : `<span class="big">${brl(p.price)}</span><span class="dia">☕ ${porDia(p.price)} por dia nos 21 dias do ritual: menos que um cafezinho</span>`;
  return `<div class="up-preco" id="preco">
      <div class="c"><span class="selo">SÓ NESTA TELA · UMA ÚNICA VEZ</span></div>
      <div class="up-capa"><img src="/assets/img/up/01.webp" alt="" width="1344" height="756"><span><small>ACOMPANHAMENTO PERSONALIZADO NO SEU WHATSAPP</small>Acelerador<br>Bumbum Cheio</span></div>
      <ul class="up-pilha">${pilha}</ul>
      <div class="c">
        <p class="de">Tudo isso vale <s>${brlInt(of.de)}</s></p>
        <p class="por">Hoje você leva tudo por apenas:</p>
        ${destaque}
        <div class="an-acoes"><button class="btn pulse" id="sim">SIM! QUERO O ACOMPANHAMENTO DA BIA<small>${cartao ? 'no cartão, em 1 clique · começa hoje' : 'pagamento único · começa hoje'}</small></button></div>
        ${cartao ? '' : `<p class="parc">ou ${p.parcela.n}x de ${brl(p.parcela.valor)} no cartão</p>`}
        <div class="up-timer" hidden>⏳ Esta condição some em <b>15:00</b></div>
        <p class="up-gar-l">🛡️ Garantia “Talvez” de ${A().garantiaDias} dias: devolvemos 100%.</p>
      </div>
    </div>
    <button class="up-recusa" id="nao">${isenta ? 'Não, prefiro tentar sozinha de novo' : 'Não, prefiro tentar sozinha de novo'}</button>`;
}

/* vídeo da oferta: o mesmo player dos vídeos do quiz e da oferta do front (player.js, CONFIG.videos.acomp).
   ?demo=…&video=teste usa a VSL do front (pitch em 10 s) só pra ver o comportamento. */
const DEMO_VIDEO = () => { const q = new URLSearchParams(location.search); return q.has('demo') && q.get('video') === 'teste'; };
export function videoAcomp() {
  if (DEMO_VIDEO()) return { ...CONFIG.videos.vsl2, pitchSeconds: 10 };
  return CONFIG.videos.acomp?.src ? CONFIG.videos.acomp : null;
}
/* 26/12 (dono: "o vídeo demora 1 s pra começar"): o vídeo da oferta começa a baixar enquanto ela lê a devolutiva.
   Um <video> escondido carrega o começo do arquivo (no iPhone, um play mudo + pause força o download); na oferta, o player
   usa ESSE mesmo elemento (mountPlayer, opção pronto), já com o começo do vídeo na memória. */
let aquecido = null;
export function aquecerVideo() {
  const v = videoAcomp();
  if (!v || aquecido || DEMO_VIDEO()) return;
  const el = document.createElement('video');
  el.muted = true; el.setAttribute('muted', ''); el.playsInline = true; el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', '');
  el.preload = 'auto'; el.src = v.src;
  el.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1';
  el.setAttribute('aria-hidden', 'true'); el.tabIndex = -1;
  document.body.appendChild(el);
  aquecido = el;
  try { el.load(); } catch (e) { /* ok */ }
  const p = el.play();
  if (p && p.then) p.then(() => el.pause()).catch(() => {});
}
function pegarAquecido() { const el = aquecido; aquecido = null; return el; }
function player() {
  return videoAcomp() ? '<div class="player-wrap up-player"><div id="pl-acomp"></div></div>' : '';
}

export function htmlOferta(r, nome, { metodo, isenta }) {
  const temVideo = !!player();
  const ficha = fichaNaOferta(r);
  const of = OF();
  const porFora = A().acomp.porFora.map(([t, v]) => `<tr><td>${esc(t)}</td><td>${brlInt(v)}</td></tr>`).join('');
  return `<div class="up-alerta">⚠️ Não feche esta página<span>${temVideo ? 'Seu acesso já está liberado. Assista até o fim.' : 'Esta condição só existe aqui, uma única vez.'}</span></div>
    <div class="up-hl"><h1>Quantas vezes você já começou animada… <mark>e parou no meio?</mark></h1>
      <p>${temVideo ? 'Neste vídeo eu te mostro' : 'Aqui embaixo está'} como chegar no dia 21 com o bumbum cheio, <b>sem largar no dia 4</b> dessa vez.</p></div>
    ${player()}
    ${temVideo ? '<div id="espera"><p class="up-aviso">🔒 A sua condição especial aparece aqui embaixo durante o vídeo.</p><button class="up-recusa" id="nao0">Não, prefiro tentar sozinha de novo</button></div>' : ''}
    <div id="resto" ${temVideo ? 'hidden' : ''}>
      ${miniCta(metodo)}
      ${blocoPreco({ metodo, isenta })}
      <div class="up-bloco">
        <h2>Você não para por preguiça. Para porque <mark>está sozinha</mark>.</h2>
        <p>No dia 4 o espelho ainda não mudou, a coxa queima mais que o bumbum e ninguém te diz se você está fazendo certo. Aí falha um dia… dois… e o bumbum volta a dormir.</p>
        <p class="mb6"><b>Com a Bia é assim, todo dia:</b></p>
        ${chatDemo(nome)}
        <ul class="up-fasc">
          <li>Por que <b>sentir na coxa</b> é o sinal de que o seu bumbum ainda está dormindo, e a correção de 1 frase que a Bia te manda na hora.</li>
          <li>O que fazer no <b>dia 4</b>, quando a maioria das mulheres larga tudo.</li>
          <li>A <b>foto do dia 7</b>, lado a lado com a do dia 0, pra você ver o que o espelho ainda não mostra.</li>
          <li><b>21 receitinhas de 2 minutos</b> pra fechar a noite do bumbum cheio, sem atacar a bolacha do sofá.</li>
        </ul>
      </div>
      <div class="up-sob"><span class="t">🧬 A BIA JÁ CONHECE A SUA FICHA${nome ? ', ' + esc(nome).toUpperCase() : ''}</span><ul>${ficha.map(l => `<li>${l}</li>`).join('')}</ul></div>
      <div class="up-bloco">
        <h2>Quanto custaria fazer isso por fora?</h2>
        <table class="up-fora">${porFora}</table>
        <p class="m0">E nenhum deles sabe que o seu bumbum está <b>adormecido</b>. Aqui: <b>${brl(of.oferta.price)}, uma vez só.</b></p>
      </div>
      <div class="up-bloco">
        <h2>Daqui a 21 dias, só existem dois caminhos</h2>
        <div class="up-caminhos">
          <div class="ruim"><b>❌ SOZINHA, DE NOVO</b>Você começa animada, falha um dia, falha dois… e no dia 21 está no mesmo lugar. Mais um verão de canga amarrada e foto só de frente.</div>
          <div class="bom"><b>✅ COM A BIA</b>Ela te acompanha nos 7 dias em que todo mundo larga, te segura no dia 4, e você segue sozinha até o dia 21 sabendo o que fazer. No dia 21 você <b>tira a canga sem pensar duas vezes</b>.</div>
        </div>
      </div>
      <div class="up-bloco up-faq">
        <h2>Perguntas</h2>
        <details open><summary>Quem vai me acompanhar?</summary><p>A Bia e a equipe do Efeito Biquíni. O acompanhamento segue o método, montado em cima da sua ficha, no seu horário. Dúvida fora do comum? Uma pessoa da equipe responde.</p></details>
        <details><summary>Vai lotar o meu WhatsApp?</summary><p>Não. Uma conversa curta por dia, durante os seus 7 dias de acompanhamento, no horário que você escolheu na ficha.</p></details>
        <details><summary>E se eu falhar um dia?</summary><p>É pra isso que a Bia existe: ela te manda a versão de 1 minuto e o Plano Anti-Desistência. Você não volta pro zero.</p></details>
      </div>
      <button class="btn pulse" id="sim2">SIM! QUERO A BIA COMIGO POR ${brl(of.oferta.price)}</button>
      <button class="up-recusa" id="nao2">Não, prefiro tentar sozinha de novo</button>
    </div>`;
}

function chatDemo(nome) {
  const n = esc(nome || 'Ana');
  return `<div class="up-chat" aria-label="Exemplo de conversa com a Bia">
      <div class="top"><span class="av">B</span><div>Bia · Efeito Biquíni<small>online</small></div></div>
      <div class="msgs">
        <div class="m b">Bom dia, ${n}! ☀️ Dia 4, hein… o dia em que muita gente desanima. Fez o ritual? Me manda a sua foto de hoje 📸<i>6:32</i></div>
        <div class="m u"><img src="/assets/img/up/06-sq.webp" alt="" width="150" height="150" loading="lazy"><i>6:41</i></div>
        <div class="m b">Recebi! Que orgulho, você não pulou o dia 4 🔥 Me conta: onde você sentiu mais hoje, e o que está achando até agora?<i>6:41</i></div>
        <div class="m u">senti mais a coxa do que o bumbum 😕 mas tô gostando!<i>6:42</i></div>
        <div class="m b">Isso é super comum agora: é o seu bumbum ainda meio dormindo e a coxa fazendo o trabalho dele.<i>6:42</i></div>
        <div class="m b">Amanhã, na ponte, tenta assim: empurra o chão pelo <b>calcanhar</b>, não pela ponta do pé, e segura o bumbum apertadinho 2 segundos lá em cima. Depois me conta se mudou? 💪<i>6:43</i></div>
        <div class="m u">vou tentar! obrigada 🥰<i>6:43</i></div>
      </div>
    </div>`;
}

/* Vídeo: revela o resto da página no segundo do pitch (mesmos eventos vsl_* dos outros vídeos, com vsl: 'acomp'). Sem vídeo: nada a fazer.
   aberto = abre o preço de cara, com o vídeo ainda disponível (motivo: 'retomou_pix' | 'do_app' | 'ja_viu').
   aoRevelar = chamado quando o preço aparece (anamnese.js guarda no aparelho que ela já viu o preço).
   Devolve a função que desliga a página, com .segurar() para pausar e segurar o vídeo enquanto o pagamento está aberto. */
export function ligarOferta(root, { aberto = false, motivo = '', aoRevelar } = {}) {
  const resto = root.querySelector('#resto');
  const v = videoAcomp();
  let revelado = !resto.hidden;
  const revela = m => {
    if (revelado) return; revelado = true;
    resto.hidden = false; root.querySelector('#espera')?.remove();
    track('upsell_pitch_reveal', { motivo: m, page: 'anamnese' });
    try { aoRevelar && aoRevelar(); } catch (e) { /* só a marca no aparelho */ }
    ligarVisto(root); ligarTimer(root);
  };
  if (revelado || !v) { resto.hidden = false; ligarVisto(root); ligarTimer(root); const nada = () => {}; nada.segurar = () => {}; return nada; }   // sem vídeo: página inteira
  if (DEMO_VIDEO()) CONFIG.videos.acomp = { ...CONFIG.videos.acomp, ...v };
  const pl = mountPlayer(root.querySelector('#pl-acomp'), 'acomp', {
    label: 'VSL da oferta da ficha',
    pronto: pegarAquecido(),
    onPitch: () => revela('pitch'),
    onEnd: () => revela('fim'),
    onError: () => revela('video_fail'),
  });
  /* rede de segurança: se o vídeo travar ou ela pausar, a página abre 60 s depois do pitch (mín. 90 s) contados de quando a tela abriu */
  const pitch = +v.pitchSeconds || 0;
  const seguro = aberto ? 0 : setTimeout(() => revela(pitch ? 'seguranca' : 'sem_pitch'), pitch ? Math.max(pitch * 1000 + 60000, 90000) : 1000);
  if (aberto) revela(motivo || 'aberto');
  const desligar = () => { clearTimeout(seguro); try { pl.destroy(); } catch (e) {} };
  desligar.segurar = () => { try { pl.hold(true); } catch (e) {} };
  return desligar;
}

/* "oferta vista" = o bloco de preço apareceu na tela (não só a página abriu) */
function ligarVisto(root) {
  const el = root.querySelector('#preco');
  if (!el || !('IntersectionObserver' in window)) { track('upsell_offer_seen', { product: 'acomp', value: OF().oferta.price, page: 'anamnese' }); return; }
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); track('upsell_offer_seen', { product: 'acomp', value: OF().oferta.price, page: 'anamnese' }); } }, { threshold: 0.4 });
  io.observe(el);
  ligarRolagem(root);
}

/* até onde ela rolou a página (1x por seção por tela): dor → ficha → por fora → dois caminhos → perguntas → botão final */
function ligarRolagem(root) {
  if (!('IntersectionObserver' in window)) return;
  const blocos = [...root.querySelectorAll('#resto .up-bloco')];
  const alvos = [[blocos[0], 'dor_chat'], [root.querySelector('.up-sob'), 'ficha'], [blocos[1], 'por_fora'], [blocos[2], 'caminhos'],
                 [root.querySelector('.up-faq'), 'perguntas'], [root.querySelector('#sim2'), 'botao_final']].filter(([el]) => el);
  const nome = new Map(alvos);
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    track('upsell_scroll', { secao: nome.get(e.target), page: 'anamnese' });
  }), { threshold: 0.5 });
  alvos.forEach(([el]) => io.observe(el));
}

/* contagem de 15 min por aparelho (começa na 1ª vez que o preço aparece); zerou → some */
function ligarTimer(root) {
  const el = root.querySelector('.up-timer'); if (!el) return;
  const min = A().acomp.timerMin || 15;
  let ini = +store.get('eb_acomp_timer') || 0;
  if (!ini) { ini = Date.now(); store.set('eb_acomp_timer', ini); }
  const b = el.querySelector('b');
  const tick = () => {
    const s = Math.round((ini + min * 60000 - Date.now()) / 1000);
    if (s <= 0 || !el.isConnected) {
      if (s <= 0 && el.isConnected && !el.hidden && !store.get('eb_acomp_timer_fim')) { store.set('eb_acomp_timer_fim', 1); track('upsell_timer_fim', { page: 'anamnese' }); }
      el.hidden = true; clearInterval(t); return;
    }
    el.hidden = false;
    b.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  const t = setInterval(tick, 1000); tick();
}

/* ---------- 5 · downsell: só a Bia ---------- */
export function htmlDownsell(r, nome, motivoTexto, { metodo }) {
  const of = OF(), d = of.downsell;
  const cartao = metodo === 'cartao';
  return `<div class="up-alerta">🛑 Espera! Última chance<span>Esta tela não aparece de novo.</span></div>
    <div class="an-carta">
      <h2>${nome ? esc(nome) + ', eu' : 'Eu'} não vou deixar você tentar sozinha de novo. 🥺</h2>
      <p>${motivoTexto ? `Você me contou que das outras vezes <b>parou no meio, por ${esc(motivoTexto)}</b>.` : 'Das outras vezes, você <b>parou no meio</b>.'} Se nada mudar, o dia 4 vai chegar de novo.</p>
      <p class="m0">Então eu tirei todos os bônus e deixei <b>só a Bia com você</b>, pela metade do preço:</p>
    </div>
    <div class="up-preco c" id="preco">
      <span class="selo">ÚLTIMA CHANCE · 50% OFF</span>
      <div class="up-capa"><img src="/assets/img/up/06.webp" alt="" width="1344" height="756"><span><small>SÓ O ESSENCIAL</small>Acompanhamento<br>com a Bia</span></div>
      <ul class="up-ds">
        <li class="sim"><b>A Bia no seu WhatsApp, todos os dias</b> dos seus 7 dias</li>
        <li class="sim"><b>Correção do movimento na hora</b> (ex.: “senti na coxa”)</li>
        <li class="sim"><b>Foto do dia 7</b> lado a lado com a do dia 0</li>
        <li class="sim"><b>Ela te segura no dia 4</b>, quando todo mundo larga</li>
      </ul>
      <p class="de">De <s>${brl(of.oferta.price)}</s> por apenas</p>
      ${cartao ? `<span class="big">${brl(d.price)}</span><p class="parc">no mesmo cartão e parcelamento da sua compra · a Bia te chama hoje</p>`
        : `<span class="big">${brl(d.price)}</span><p class="parc">pagamento único · a Bia te chama hoje</p>`}
      <p class="up-ultima">Se você fechar esta tela, esse preço não volta.</p>
      <div class="an-acoes"><button class="btn pulse" id="sim">QUERO A BIA COMIGO POR ${brl(d.price)}</button></div>
    </div>
    <button class="up-recusa" id="nao">Não, vou tentar sozinha de novo</button>`;
}

/* ---------- final: comprou → começar com a Bia no WhatsApp ---------- */
export function htmlComecar(nome) {
  return `<div class="up-comecar">
      <b>💬 A Bia está te esperando${nome ? ', ' + esc(nome) : ''}</b>
      <p>Toque no botão, mande a mensagem que já vai escrita e ela começa o seu acompanhamento <b>hoje</b>.</p>
      <a class="btn whats" id="bia" href="${esc(A().acomp.whatsapp)}" target="_blank" rel="noopener">Começar meu acompanhamento</a>
    </div>`;
}

/* ---------- botão fixo no rodapé (25/12, dono) ----------
   Aparece (desliza de baixo) só quando nenhum botão de ação da tela está visível; some quando algum aparece, ou a caixa de pagamento.
   alvos = seletor dos botões/caixas de ação desta tela; pronto() = já pode aparecer (na oferta: só depois que o preço é revelado,
   pra não furar o vídeo); atraso = ms até a 1ª aparição (dá tempo de ler o título). Devolve { desligar, atualizar }. */
export function ligarFixo(root, { id, texto, terra = false, alvos, pronto = () => true, atraso = 0, aoTocar }) {
  document.querySelectorAll('.an-fixo').forEach(e => e.remove());
  const bar = document.createElement('div');
  bar.className = 'an-fixo wait'; bar.setAttribute('aria-hidden', 'true');
  bar.innerHTML = `<button class="btn${terra ? ' terra' : ''}" id="${id}" type="button" tabindex="-1">${texto}</button>`;
  document.body.appendChild(bar); document.body.classList.add('tem-fixo');
  const btn = bar.querySelector('button');
  btn.addEventListener('click', () => { try { aoTocar && aoTocar(); } catch (e) { /* o clique em si já foi registrado */ } });
  const vis = new Set();
  let liberado = !atraso, vivo = true;
  const atualizar = () => {
    if (!vivo) return;
    const mostra = liberado && pronto() && !vis.size;
    bar.classList.toggle('wait', !mostra);
    bar.setAttribute('aria-hidden', mostra ? 'false' : 'true');
    btn.tabIndex = mostra ? 0 : -1;
  };
  /* rootMargin: o que está atrás do próprio botão fixo (faixa de baixo) não conta como "visível" */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => {
    es.forEach(e => (e.isIntersecting ? vis.add(e.target) : vis.delete(e.target))); atualizar();
  }, { threshold: 0, rootMargin: '0px 0px -96px 0px' }) : null;
  if (io) root.querySelectorAll(alvos).forEach(el => io.observe(el));
  const t = atraso ? setTimeout(() => { liberado = true; atualizar(); }, atraso) : 0;
  atualizar();
  const desligar = () => { vivo = false; clearTimeout(t); io && io.disconnect(); bar.remove(); if (!document.querySelector('.an-fixo')) document.body.classList.remove('tem-fixo'); };
  return { desligar, atualizar };
}
