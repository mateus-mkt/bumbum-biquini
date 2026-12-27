/* Telas do upsell "só vídeo" (27/12, PDF aprovado pelo dono): Acelerador Bumbum Cheio = acompanhamento com a Bia no WhatsApp + bônus.
   Só HTML e comportamento de página ("oferta vista", rolagem, contagem, botão fixo). O fluxo e a compra (Pix / 1 clique) ficam em upsell.js.
   Ordem: 1 vídeo → (2 "vai desistir?") → 3 oferta no mesmo vídeo → 5A/5 downsell (só a Bia, R$ 47) → 6 comprou / 7 acesso liberado.
   Preço por segmento: Pix ou desconhecido → valor à vista em destaque + "ou 12x no cartão".
   Front no cartão → 1 clique da Cakto, que repete o parcelamento da compra do front (decisão do dono, 22/12: upsellInstallmentsFollowMain).
   Como não sabemos em quantas vezes ela pagou o front, o destaque é o valor cheio + "mesmo cartão e mesmo parcelamento". */
import { CONFIG } from './config.js';
import { store } from './attribution.js';
import { ev } from './upsell-rastreio.js';

const A = () => CONFIG.upsell;
const OF = () => CONFIG.upsell.ofertas.acomp;
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const brl = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(',00', '');
const brlInt = v => 'R$ ' + Number(v).toLocaleString('pt-BR');
const porDia = v => brl(Math.round((v / 21) * 100) / 100);   // nos 21 dias do ritual (dono, 23/12)
const vir = nome => (nome ? ', ' + esc(nome) : '');           // ", Ana" (some sem o nome)

/* ---------- respostas do QUIZ citadas na oferta (quiz-data.js) ---------- */
const QUIZ_EVITA = { praia: 'tirar a canga na praia', academia: 'treinar no meio da academia', roupa: 'usar roupa justa ou vestido', foto: 'tirar foto de costas', luz: 'ficar com a luz acesa', escada: 'subir a escada na frente de alguém' };
const QUIZ_TENTOU = { academia: 'academia', agachamento: 'agachamento todo dia', creme: 'creme e massagem', youtube: 'treino de YouTube', clinica: 'procedimento de clínica' };
const QUIZ_FORMATO = { caido: 'caído', achatado: 'achatado', quadrado: '"quadrado"', semvolume: 'sem volume' };
const arr = v => (Array.isArray(v) ? v : v ? [v] : []);
const lista = a => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]);
/* "A Bia já sabe o que você respondeu no teste": 3 linhas. Sem a resposta neste aparelho nem no servidor: linha neutra (não inventa) */
export function quizNaOferta(r = {}) {
  const f = QUIZ_FORMATO[arr(r.formato)[0]], ev1 = arr(r.evita).map(x => QUIZ_EVITA[x]).filter(Boolean)[0], tent = arr(r.tentou).map(x => QUIZ_TENTOU[x]).filter(Boolean);
  const obj = 'Objetivo → <b>o bumbum cheio que você veio buscar</b>';
  const l = [
    f ? `Seu bumbum hoje: ${esc(f)} → <b>foto do dia 0 e do dia 7, lado a lado</b>` : '',
    ev1 ? `Você evita ${esc(ev1)} → <b>é essa cena que a gente vai virar</b>` : 'Você já começou outras vezes → <b>dessa vez tem alguém do seu lado</b>',
    tent.length ? `Já tentou ${esc(lista(tent))}, e parou → <b>mensagem especial no dia 4</b>` : 'O dia em que todas param → <b>mensagem especial no dia 4</b>',
    f ? '' : obj,
  ].filter(Boolean);
  return l;
}

const presente = `<div class="pc-gift"><img src="/assets/img/up/04-sq.webp" alt="" width="74" height="74"><div><b>🎁 PRESENTE LIBERADO NO SEU APP</b><p>O <b>Lanche da Cama de hoje à noite</b>: 2 minutos antes de dormir. É seu, comprando qualquer coisa ou não.</p></div></div>`;

/* ---------- 1 · vídeo ---------- */
export const seloCompra = nome => `<span>✓</span>Compra confirmada${vir(nome)}!`;
export function htmlVideo(nome) {
  return `<div class="up-alerta" id="alerta">⚠️ Não feche esta página<span>Seu acesso chega logo depois deste vídeo.</span></div>
    <div id="antes"><div class="pc-selo" id="selo">${seloCompra(nome)}</div>
      <div class="up-hl"><h1>Quantas vezes você já parou <mark>e não contou pra ninguém?</mark></h1>
        <p>Antes do seu acesso, veja por que você sempre larga no mesmo ponto. <b>E por que a culpa nunca foi sua.</b></p></div></div>
    <div class="player-wrap up-player"><div id="pl-acomp"></div></div>
    <div class="pc-ac" id="acesso"><div class="t"><span>🔓 PREPARANDO O SEU ACESSO</span><b id="ac-pct">9%</b></div><div class="pc-bar"><i id="ac-bar" style="width:9%"></i></div>
      <ul><li><span>🎁</span><span>Presente liberado: <b>Lanche da Cama de hoje à noite</b></span></li><li><span>⏳</span><span>Seu app: chega no seu <b>e-mail</b> assim que o vídeo terminar</span></li></ul></div>
    <div id="resto" hidden></div>`;
}
/* a barra do acesso anda com o vídeo (9% → 99%) */
export function andarAcesso(root, t, dur) {
  const b = root.querySelector('#ac-bar'); if (!b) return;
  const p = Math.min(99, Math.round(9 + 90 * (t / (dur || 1))));
  b.style.width = p + '%'; root.querySelector('#ac-pct').textContent = p + '%';
}

/* ---------- 2 · voltou antes do preço ---------- */
export function htmlModal(nome) {
  return `<div class="pc-modal" role="dialog" aria-modal="true" aria-labelledby="pc-tit"><div><div class="ico">⏳</div><h2 id="pc-tit">Vai desistir de você de novo${vir(nome)}?</h2>
    <p>É sempre assim que começa. Primeiro o vídeo fica pra depois. Depois o ritual. E a canga volta pra cintura.</p>
    <p><b>O seu acesso ainda não foi enviado.</b> Fica mais uns minutos. Dessa vez, por você.</p>
    <button class="btn pulse" id="ficar">VOU FICAR ▶</button><button class="btn ghost" id="sair">Sair mesmo assim</button></div></div>`;
}

/* ---------- 3 · oferta (aparece embaixo do mesmo vídeo) ---------- */
/* resumo do preço + botão logo abaixo da headline / do vídeo: o bloco completo (capa + 5 itens) empurra o preço ~2 telas pra baixo.
   O botão rola até o bloco de preço e já começa o pagamento lá (Pix na tela ou 1 clique). */
function miniCta() {
  const of = OF(), p = of.oferta;
  return `<div class="up-mini"><p>Acompanhamento com a Bia + Plano, Lanche da Cama e 2 bônus · de <s>${brlInt(of.de)}</s> por <b>${brl(p.price)}</b></p>
    <button class="btn pulse" id="sim3">QUERO A BIA COMIGO</button></div>`;
}

function blocoPreco({ metodo }) {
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
    <button class="up-recusa" id="nao">Não, prefiro tentar sozinha de novo</button>`;
}

export const ALERTA_OFERTA = '⚠️ Não feche esta página<span>Seu acesso já está garantido. Esta condição só existe aqui.</span>';
export const htmlQuiz = (quizR, nome) => `<span class="t">🧬 A BIA JÁ SABE O QUE VOCÊ RESPONDEU NO TESTE${nome ? ', ' + esc(nome).toUpperCase() : ''}</span><ul>${quizNaOferta(quizR).map(l => `<li>${l}</li>`).join('')}</ul>`;
export function htmlOferta(quizR, nome, { metodo }) {
  const of = OF();
  const porFora = A().acomp.porFora.map(([t, v]) => `<tr><td>${esc(t)}</td><td>${brlInt(v)}</td></tr>`).join('');
  return `
      ${miniCta()}
      ${blocoPreco({ metodo })}
      <div class="up-bloco">
        <h2>Você não para por preguiça. Para porque <mark>está sozinha</mark>.</h2>
        <p>No dia 4 o espelho ainda não mudou, a coxa queima mais que o bumbum e ninguém te diz se você está fazendo certo. Aí falha um dia… dois… Você apaga a foto, guarda o biquíni no fundo da gaveta <b>e não conta pra ninguém que parou de novo.</b></p>
        <p class="mb6"><b>Com a Bia é assim, todo dia:</b></p>
        ${chatDemo(nome)}
        <ul class="up-fasc">
          <li>Por que <b>sentir na coxa</b> é o sinal de que o seu bumbum ainda está dormindo, e a correção de 1 frase que a Bia te manda na hora.</li>
          <li>O que fazer no <b>dia 4</b>, quando a maioria das mulheres larga tudo.</li>
          <li>A <b>foto do dia 7</b>, lado a lado com a do dia 0, pra você ver o que o espelho ainda não mostra.</li>
          <li><b>21 receitinhas de 2 minutos</b> pra fechar a noite do bumbum cheio, sem atacar a bolacha do sofá.</li>
        </ul>
      </div>
      <div class="up-sob" id="teste">${htmlQuiz(quizR, nome)}</div>
      <div class="up-bloco">
        <h2>Quanto custaria fazer isso por fora?</h2>
        <table class="up-fora">${porFora}</table>
        <p class="m0">E nenhum deles sabe que o seu bumbum está <b>adormecido</b>. Aqui: <b>${brl(of.oferta.price)}, uma vez só.</b></p>
      </div>
      <div class="up-bloco">
        <h2>Daqui a 21 dias, só existem dois caminhos</h2>
        <div class="up-caminhos">
          <div class="ruim"><b>❌ SOZINHA, DE NOVO</b>Você começa animada, falha um dia, falha dois… e no dia 21 está no mesmo lugar. A canga amarrada, a luz apagada, a foto só de frente. <b>E a vergonha de ter parado mais uma vez.</b></div>
          <div class="bom"><b>✅ COM A BIA</b>Ela te acompanha nos 7 dias em que todo mundo larga e te segura no dia 4. Você segue até o dia 21 sabendo o que fazer. E chega o dia em que você <b>tira a canga, anda até o mar e nem olha pra trás pra ver quem está olhando.</b></div>
        </div>
      </div>
      <div class="up-bloco up-faq">
        <h2>Perguntas</h2>
        <details open><summary>Quem vai me acompanhar?</summary><p>A Bia e a equipe do Efeito Biquíni. O acompanhamento segue o método, com as respostas que você já deu no teste. Dúvida fora do comum? Uma pessoa da equipe responde.</p></details>
        <details><summary>Vai lotar o meu WhatsApp?</summary><p>Não. Uma conversa curta por dia, durante os seus 7 dias de acompanhamento, no horário que você escolher.</p></details>
        <details><summary>E se eu falhar um dia?</summary><p>É pra isso que a Bia existe: ela te manda a versão de 1 minuto e o Plano Anti-Desistência. Você não volta pro zero.</p></details>
      </div>
      <button class="btn pulse" id="sim2">SIM! QUERO A BIA COMIGO POR ${brl(of.oferta.price)}</button>
      <button class="up-recusa" id="nao2">Não, prefiro tentar sozinha de novo</button>`;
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

/* preço na tela: "oferta vista", rolagem por seção e a contagem de 15 min */
export function ligarOferta(root) { ligarVisto(root); ligarTimer(root); }

/* "oferta vista" = o bloco de preço apareceu na tela (não só a página abriu) */
function ligarVisto(root) {
  const el = root.querySelector('#preco');
  if (!el || !('IntersectionObserver' in window)) { ev('upsell_offer_seen', { product: 'acomp', value: OF().oferta.price }); return; }
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); ev('upsell_offer_seen', { product: 'acomp', value: OF().oferta.price }); } }, { threshold: 0.4 });
  io.observe(el);
  ligarRolagem(root);
}

/* até onde ela rolou a página (1x por seção por tela): dor → teste → por fora → dois caminhos → perguntas → botão final */
function ligarRolagem(root) {
  if (!('IntersectionObserver' in window)) return;
  const blocos = [...root.querySelectorAll('#resto .up-bloco')];
  const alvos = [[blocos[0], 'dor_chat'], [root.querySelector('.up-sob'), 'teste'], [blocos[1], 'por_fora'], [blocos[2], 'caminhos'],
                 [root.querySelector('.up-faq'), 'perguntas'], [root.querySelector('#sim2'), 'botao_final']].filter(([el]) => el);
  const nome = new Map(alvos);
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    ev('upsell_scroll', { secao: nome.get(e.target) });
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
      if (s <= 0 && el.isConnected && !el.hidden && !store.get('eb_acomp_timer_fim')) { store.set('eb_acomp_timer_fim', 1); ev('upsell_timer_fim', {}); }
      el.hidden = true; clearInterval(t); return;
    }
    el.hidden = false;
    b.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  const t = setInterval(tick, 1000); tick();
}

/* ---------- 5 · downsell: só a Bia ---------- */
/* 5A = saiu antes do preço (ou pulou o vídeo no app); 5 = recusou depois do preço, ou voltou do checkout */
export function htmlDownsell(nome, variante, { metodo }) {
  const of = OF(), d = of.downsell;
  const cartao = metodo === 'cartao';
  const carta = variante === '5A'
    ? `<h2>Vai encarar o dia 4 sozinha de novo${vir(nome)}? 🥺</h2>
      <p>Você já sabe como termina. O espelho igual, a coxa queimando e aquela voz: <b>“viu? comigo nada funciona”</b>. Aí você para, apaga a foto e não conta pra ninguém.</p>
      <p>Dessa vez tem alguém pra não te deixar sumir. A <b>Bia</b> te chama todo dia no WhatsApp, corrige o seu movimento e te segura nesse dia.</p>
      <p class="m0">O acompanhamento completo sai por ${brl(of.oferta.price).replace(' ', '&nbsp;')}. Só nesta tela, <b>a Bia é sua pela metade do preço</b>:</p>`
    : `<h2>Me fala a verdade${vir(nome)}: sozinha já deu certo alguma vez? 🥺</h2>
      <p>Você começou animada. Contou os dias. E quando parou, não contou pra ninguém: <b>só voltou a puxar a blusa pra baixo e a fugir da foto.</b></p>
      <p class="m0">Eu não quero te ver se escondendo de novo. Por isso tirei os bônus e deixei o que te segura: <b>a Bia com você, todo dia, pela metade do preço</b>:</p>`;
  return `<div class="up-alerta">🛑 Espera! Última chance<span>Esta tela não aparece de novo.</span></div>
    <div class="an-carta">${carta}</div>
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

/* ---------- 6 · comprou: escolhe a hora e chama a Bia ---------- */
export const HORARIOS = [['acordar', '🌅', 'Logo ao acordar'], ['almoco', '☀️', 'Na hora do almoço'], ['noite', '🌙', 'À noite, antes de dormir'], ['livre', '🔀', 'Não tenho horário fixo']];
export function htmlComprou(nome, horario, linkApp) {
  return `<div class="pc-card"><div class="ico">💚</div><h2>Dessa vez você não está sozinha${vir(nome)}.</h2>
      <p>A Bia já está te esperando. Falta só 1 toque: <b>que horas ela te chama todo dia?</b></p>
      <div class="pc-hor">${HORARIOS.map(([v, i, t]) => `<button type="button" data-h="${v}" class="${v === horario ? 'on' : ''}" aria-pressed="${v === horario}"><span>${i}</span>${t}</button>`).join('')}</div>
      <a class="btn whats" id="bia" href="${esc(A().acomp.whatsapp)}" target="_blank" rel="noopener">CHAMAR A BIA AGORA NO WHATSAPP</a>
      <p class="peq">Mande a mensagem que já vai escrita. O seu acompanhamento começa hoje.</p></div>${presente}
    <a class="btn ghost" id="app" href="${esc(linkApp)}">📱 Abrir meu app</a>`;
}

/* ---------- 7 · não comprou: acesso liberado ---------- */
export function htmlLiberado(nome, linkApp) {
  return `<div class="pc-card"><div class="ico">🔓</div><h2>Seu acesso está liberado${vir(nome)}.</h2>
      <p>Só me promete uma coisa: quando chegar o dia 4 e der vontade de largar em silêncio, <b>abre o app mesmo assim</b>. São 7 minutos, ainda na cama.</p>
      <a class="btn pulse" id="app" href="${esc(linkApp)}">📱 ABRIR MEU APP</a>
      <p class="peq">O link também vai para o e-mail da sua compra.</p></div>${presente}`;
}

/* ---------- 8 e 9 · dentro do app (upsell-app.js) ----------
   8: antes dos 15 min, sem terminar o vídeo. 9: depois, nunca viu o vídeo (1x). */
export function htmlNoApp(nome, liberado, { video, pular, ajuda }) {
  const poster = CONFIG.videos.acomp.poster;
  return `<div class="up-noapp"><div class="pc-card"><div class="ico">${liberado ? '🔓' : '⏳'}</div>
      <h2>${liberado ? 'Seu app está liberado. Mas espera' : 'Antes do seu app, olha isto'}${vir(nome)}.</h2>
      <p>${liberado ? 'Se você começar igual às outras vezes, vai parar igual às outras vezes. <b>Este vídeo mostra o que te faz largar sempre no mesmo ponto.</b>'
        : 'Você não chegou aqui por vaidade. Chegou porque <b>cansou de se esconder</b>. Este vídeo mostra o que te fez parar todas as vezes. O seu app abre assim que ele terminar.'}</p>
      <a class="pc-vid" data-toque="capa_do_video" href="${esc(video)}"><img src="${esc(poster)}" alt=""><i>▶</i></a>
      <a class="btn pulse" data-toque="assistir_agora" href="${esc(video)}">▶ ASSISTIR AGORA</a>
      ${liberado ? `<a class="btn ghost" data-toque="pular_e_abrir_app" href="${esc(pular)}">Pular e abrir o app</a>` : `<a class="btn ghost" data-toque="ajuda" href="${esc(ajuda)}" target="_blank" rel="noopener">Preciso de ajuda</a>`}</div>${presente}</div>`;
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
