#!/bin/sh
# /dash com senha. Roda no boot do container (nginx:alpine executa /docker-entrypoint.d/*.sh antes de subir o nginx).
# Variáveis do serviço no Easypanel (Environment):
#   DASH_USER       usuário do painel (padrão: admin)
#   DASH_PASSWORD   senha do painel. VAZIA = /dash responde 404 (falha fechado)
#   DASH_N8N_TOKEN  token que o nginx manda ao n8n (header X-Dash-Token). Nunca chega ao navegador.
#   DASH_N8N_URL    opcional; padrão https://n8n.automato.pro/webhook/eb-dash
set -eu
CONF=/etc/nginx/dash/dash.conf
mkdir -p /etc/nginx/dash

if [ -z "${DASH_PASSWORD:-}" ] || [ -z "${DASH_N8N_TOKEN:-}" ]; then
  echo "dash-auth: DASH_PASSWORD ou DASH_N8N_TOKEN vazio -> /dash desligado (404)"
  printf 'location ^~ /dash { return 404; }\n' > "$CONF"
  exit 0
fi

# aspas e barras invertidas quebrariam a diretiva do nginx
case "$DASH_N8N_TOKEN" in *'"'*|*'\'*|*' '*) echo "dash-auth: DASH_N8N_TOKEN com caractere inválido -> /dash desligado"; printf 'location ^~ /dash { return 404; }\n' > "$CONF"; exit 0;; esac

USER_NAME="${DASH_USER:-admin}"
printf '%s:%s\n' "$USER_NAME" "$(openssl passwd -apr1 "$DASH_PASSWORD")" > /etc/nginx/dash/htpasswd
# só o grupo do nginx lê o hash; se o grupo não existir, os workers precisam ler o arquivo (644, dentro do container)
if chown root:nginx /etc/nginx/dash/htpasswd 2>/dev/null; then chmod 640 /etc/nginx/dash/htpasswd; else chmod 644 /etc/nginx/dash/htpasswd; fi

UPSTREAM="${DASH_N8N_URL:-https://n8n.automato.pro/webhook/eb-dash}"
UP_HOST=$(printf '%s' "$UPSTREAM" | sed -E 's#^https?://([^/:]+).*#\1#')
RESOLVER=$(awk '/^nameserver/ { print ($2 ~ /:/ ? "[" $2 "]" : $2); exit }' /etc/resolv.conf)

cat > "$CONF" <<EOF
# gerado por dash-auth.sh no boot: não editar
location ^~ /dash/api/ {
  auth_basic "Painel Efeito Biquini";
  auth_basic_user_file /etc/nginx/dash/htpasswd;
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
  auth_basic "Painel Efeito Biquini";
  auth_basic_user_file /etc/nginx/dash/htpasswd;
  add_header Cache-Control "no-store" always;
  add_header X-Robots-Tag "noindex, nofollow" always;
  try_files \$uri \$uri/ /dash/index.html;
}
EOF
echo "dash-auth: /dash ligado para o usuário $USER_NAME"
