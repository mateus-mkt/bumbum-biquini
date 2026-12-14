/* Login do /dash. O nginx confere usuário e senha em /dash/entrar/auth e grava o cookie da sessão (deploy/dash-auth.sh).
   Sem rastreamento aqui. A senha só vai no cabeçalho dessa requisição; nada fica guardado no navegador além do cookie HttpOnly. */
const $ = s => document.querySelector(s);
const form = $('#entrar'), erro = $('#erro'), botao = $('#botao'), senha = $('#senha'), ver = $('#ver');

const mostrarErro = txt => {
  erro.textContent = txt; erro.hidden = false;
  const card = $('.e-card'); card.classList.remove('tremer'); void card.offsetWidth; card.classList.add('tremer');
};

ver.addEventListener('click', () => {
  const vis = senha.type === 'password';
  senha.type = vis ? 'text' : 'password';
  ver.textContent = vis ? 'ocultar' : 'mostrar';
  ver.setAttribute('aria-pressed', String(vis));
  ver.setAttribute('aria-label', vis ? 'Ocultar senha' : 'Mostrar senha');
  senha.focus();
});

// base64 de texto UTF-8 (senha com acento)
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

form.addEventListener('submit', async e => {
  e.preventDefault();
  const u = $('#usuario').value.trim(), p = senha.value;
  if (!u || !p) return mostrarErro('Preencha usuário e senha.');
  erro.hidden = true; botao.disabled = true; botao.textContent = 'Entrando…';
  try {
    const r = await fetch('/dash/entrar/auth', { headers: { Authorization: 'Basic ' + b64(u + ':' + p) }, credentials: 'same-origin', cache: 'no-store' });
    if (r.ok) { location.replace('/dash/'); return; }
    if (r.status === 401 || r.status === 403) mostrarErro('Usuário ou senha incorretos.');
    else if (r.status === 429) mostrarErro('Muitas tentativas. Espere um minuto e tente de novo.');
    else if (r.status === 404) mostrarErro('O painel está desligado neste servidor.');
    else mostrarErro(`Não consegui entrar agora (erro ${r.status}). Tente de novo.`);
  } catch {
    mostrarErro('Sem conexão com o servidor. Confira a internet e tente de novo.');
  }
  botao.disabled = false; botao.textContent = 'Entrar';
  senha.select();
});

$('#usuario').focus();
