#!/bin/sh
# /dash com login. Roda no boot do container (nginx:alpine executa /docker-entrypoint.d/*.sh antes de subir o nginx).
# Variáveis do serviço no Easypanel (Environment):
#   DASH_USER       usuário do painel (padrão: admin)
#   DASH_PASSWORD   senha do painel. VAZIA = /dash responde 404 (falha fechado)
#   DASH_N8N_TOKEN  token que o nginx manda ao n8n (header X-Dash-Token). Nunca chega ao navegador.
#   DASH_N8N_URL    opcional; padrão https://n8n.automato.pro/webhook/eb-dash
#
# Como funciona o login (tela própria em /dash/entrar/, sem o diálogo nativo do navegador):
#   1. A tela manda usuário e senha para /dash/entrar/auth (cabeçalho Authorization: Basic), conferidos pelo htpasswd.
#   2. Se conferem, o nginx grava o cookie dash_s (HttpOnly, Secure, SameSite=Strict, 30 dias).
#      O valor é um hash de usuário + senha + token: trocar a senha derruba todas as sessões.
#   3. /dash e /dash/api/ exigem o cookie. Sem ele: página → /dash/entrar/, API → 401 em JSON.
#   Tentativas de login: até 10 por minuto (rajada de 5); depois 429.
set -eu
DIR=${DASH_CONF_DIR:-/etc/nginx/dash}
ZONE=${DASH_ZONE_FILE:-/etc/nginx/conf.d/00-dash-zone.conf}
CONF=$DIR/dash.conf
mkdir -p "$DIR"

desligar() { echo "dash-auth: $1 -> /dash desligado (404)"; printf 'location ^~ /dash { return 404; }\n' > "$CONF"; exit 0; }

if [ -z "${DASH_PASSWORD:-}" ] || [ -z "${DASH_N8N_TOKEN:-}" ]; then desligar "DASH_PASSWORD ou DASH_N8N_TOKEN vazio"; fi
# aspas e barras invertidas quebrariam a diretiva do nginx
case "$DASH_N8N_TOKEN" in *'"'*|*'\'*|*' '*) desligar "DASH_N8N_TOKEN com caractere inválido";; esac

USER_NAME="${DASH_USER:-admin}"
printf '%s:%s\n' "$USER_NAME" "$(openssl passwd -apr1 "$DASH_PASSWORD")" > "$DIR/htpasswd"
# só o grupo do nginx lê o hash; se o grupo não existir, os workers precisam ler o arquivo (644, dentro do container)
if chown root:nginx "$DIR/htpasswd" 2>/dev/null; then chmod 640 "$DIR/htpasswd"; else chmod 644 "$DIR/htpasswd"; fi
printf '{"ok":true}\n' > "$DIR/ok.json"
chmod 644 "$DIR/ok.json"

# sessão: hex de 64 caracteres, só [0-9a-f] (seguro dentro das aspas do nginx)
SESSAO=$(printf '%s' "dash-sessao|$USER_NAME|$DASH_PASSWORD|$DASH_N8N_TOKEN" | openssl dgst -sha256 | awk '{print $NF}')
COOKIE_OPTS="Path=/dash; HttpOnly; Secure; SameSite=Strict"

UPSTREAM="${DASH_N8N_URL:-https://n8n.automato.pro/webhook/eb-dash}"
UP_HOST=$(printf '%s' "$UPSTREAM" | sed -E 's#^https?://([^/:]+).*#\1#')
RESOLVER=$(awk '/^nameserver/ { print ($2 ~ /:/ ? "[" $2 "]" : $2); exit }' /etc/resolv.conf)

# zona de limite de tentativas (contexto http: conf.d/*.conf)
printf 'limit_req_zone $binary_remote_addr zone=dash_login:1m rate=10r/m;\n' > "$ZONE"

cat > "$CONF" <<EOF
# gerado por dash-auth.sh no boot: não editar
# tela de login (pública; não tem dado nenhum)
location ^~ /dash/entrar/ {
  add_header Cache-Control "no-store" always;
  add_header X-Robots-Tag "noindex, nofollow" always;
  add_header X-Frame-Options "DENY" always;
  try_files \$uri \$uri/ /dash/entrar/index.html;
}
# confere usuário e senha (htpasswd) e grava o cookie da sessão
location = /dash/entrar/auth {
  limit_except GET { deny all; }
  limit_req zone=dash_login burst=5 nodelay;
  limit_req_status 429;
  auth_basic "Painel Escola";
  auth_basic_user_file $DIR/htpasswd;
  error_page 401 = @dash_negado;
  default_type application/json;
  alias $DIR/ok.json;
  add_header Set-Cookie "dash_s=$SESSAO; Max-Age=2592000; $COOKIE_OPTS";
  add_header Cache-Control "no-store" always;
  add_header X-Robots-Tag "noindex, nofollow" always;
}
# senha errada: 403 (o navegador só abre o diálogo nativo com 401)
location @dash_negado {
  default_type application/json;
  add_header Cache-Control "no-store" always;
  return 403 '{"ok":false}';
}
location = /dash/sair {
  add_header Set-Cookie "dash_s=; Max-Age=0; $COOKIE_OPTS" always;
  add_header Cache-Control "no-store" always;
  return 302 /dash/entrar/;
}
location ^~ /dash/api/ {
  default_type application/json;
  if (\$cookie_dash_s != "$SESSAO") { return 401 '{"erro":"login"}'; }
  limit_except GET { deny all; }
  resolver ${RESOLVER:-127.0.0.11} valid=60s ipv6=off;
  set \$dash_up "$UPSTREAM";
  proxy_pass \$dash_up\$is_args\$args;
  proxy_ssl_server_name on;
  proxy_set_header Host $UP_HOST;
  proxy_set_header Authorization "";
  proxy_set_header Cookie "";
  proxy_set_header X-Dash-Token "$DASH_N8N_TOKEN";
  proxy_hide_header Set-Cookie;
  proxy_connect_timeout 10s;
  proxy_read_timeout 60s;
  add_header Cache-Control "no-store" always;
  add_header X-Robots-Tag "noindex, nofollow" always;
}
location ^~ /dash {
  if (\$cookie_dash_s != "$SESSAO") { return 302 /dash/entrar/; }
  add_header Cache-Control "no-store" always;
  add_header X-Robots-Tag "noindex, nofollow" always;
  add_header X-Frame-Options "DENY" always;
  try_files \$uri \$uri/ /dash/index.html;
}
EOF
echo "dash-auth: /dash ligado para o usuário $USER_NAME (login em /dash/entrar/)"
