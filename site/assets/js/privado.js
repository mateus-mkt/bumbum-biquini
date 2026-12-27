/* Dados pessoais na barra de endereço (?email= da Cakto, ?e= das mensagens, ?t= do link antigo do app).
   Este módulo é importado pelo track.js: roda ANTES de qualquer rastreamento, guarda o que veio em `daUrl` (só na memória da página)
   e tira da URL. Assim o e-mail nunca vai no endereço que o PostHog, o Pixel, o Clarity, o GTM e o coletor leem. */
/* Navegador que bloqueia o armazenamento (webview, cota cheia, cookies desligados): em vez de tela em branco, um armazenamento em memória
   só desta página, com o que der pra ler do original. */
['sessionStorage', 'localStorage'].forEach(nome => {
  const mem = {};
  try { const s = window[nome]; Object.keys(s).forEach(k => { mem[k] = s.getItem(k); }); s.setItem('eb_t', '1'); s.removeItem('eb_t'); return; } catch (e) { /* troca */ }
  const falso = {
    getItem: k => (Object.hasOwn(mem, k) ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; },
    clear: () => Object.keys(mem).forEach(k => delete mem[k]), key: i => Object.keys(mem)[i] ?? null, get length() { return Object.keys(mem).length; },
  };
  try { Object.defineProperty(window, nome, { value: falso, configurable: true }); } catch (e) { /* segue com os try de cada um */ }
});

const CHAVES = ['email', 'e', 'name', 'nome', 'phone', 'telefone', 'cpf'];
const TOKEN = 't';   // só no app: em outras páginas `t` não é nosso

export const daUrl = (() => {
  const out = {};
  try {
    const u = new URL(location.href); let mudou = false;
    [...u.searchParams.keys()].forEach(k => {
      const c = k.toLowerCase();
      if (!CHAVES.includes(c) && !(c === TOKEN && u.pathname.startsWith('/app'))) return;
      if (!(c in out)) out[c] = (u.searchParams.get(k) || '').trim();
      u.searchParams.delete(k); mudou = true;
    });
    if (mudou) history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  } catch (e) { /* endereço estranho: segue */ }
  out.mail = (out.email || out.e || '').toLowerCase();
  return out;
})();

const RE_PARAM = /([?&;](?:email|e|name|nome|phone|telefone|cpf|t)=)[^&#\s"'<>]*/gi;
const RE_EMAIL = /[\w.+-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/gi;
export const limparTexto = s => s.replace(RE_PARAM, '$1').replace(RE_EMAIL, '[email]');
/* tira e-mail e parâmetros pessoais de qualquer texto dentro de um objeto (endereço, atributo de botão, URL de origem) */
export function limpar(x, nivel = 0) {
  if (typeof x === 'string') return /[=@%]/.test(x) ? limparTexto(x) : x;
  if (!x || typeof x !== 'object' || nivel > 6 || x instanceof Date) return x;
  if (Array.isArray(x)) return x.map(v => limpar(v, nivel + 1));
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, limpar(v, nivel + 1)]));
}
