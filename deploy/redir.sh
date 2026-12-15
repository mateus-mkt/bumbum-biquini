#!/bin/sh
# /r/<id>: links da régua de WhatsApp/e-mail. Roda no boot do container (antes do nginx subir).
# O nginx repassa o id ao n8n (webhook eb-r → eb.r_resolver no banco), que responde 302 para o destino
# e conta o clique. Se o n8n não responder, a pessoa cai na oferta (nunca numa página de erro).
# Variável opcional do serviço no Easypanel:
#   R_N8N_URL   padrão https://n8n.automato.pro/webhook/eb-r
set -eu
DIR=${R_CONF_DIR:-/etc/nginx/redir}
CONF=$DIR/redir.conf
mkdir -p "$DIR"

UPSTREAM="${R_N8N_URL:-https://n8n.automato.pro/webhook/eb-r}"
case "$UPSTREAM" in *'"'*|*'\'*|*' '*|*'$'*) echo "redir: R_N8N_URL inválida -> /r/ cai na oferta"; printf 'location ^~ /r/ { return 302 /oferta/; }\n' > "$CONF"; exit 0;; esac
UP_HOST=$(printf '%s' "$UPSTREAM" | sed -E 's#^https?://([^/:]+).*#\1#')
RESOLVER=$(awk '/^nameserver/ { print ($2 ~ /:/ ? "[" $2 "]" : $2); exit }' /etc/resolv.conf)

cat > "$CONF" <<EOF
# gerado por redir.sh no boot: não editar
location ~ "^/r/([A-Za-z0-9-]{1,60})/?\$" {
  set \$r_id \$1;
  limit_except GET HEAD { deny all; }
  resolver ${RESOLVER:-127.0.0.11} valid=60s ipv6=off;
  set \$r_up "$UPSTREAM";
  proxy_pass \$r_up?id=\$r_id;
  proxy_ssl_server_name on;
  proxy_set_header Host $UP_HOST;
  proxy_set_header Cookie "";
  proxy_set_header Authorization "";
  # IP real (Traefik do Easypanel manda X-Forwarded-For) e navegador: separam robô/prévia de clique de verdade
  proxy_set_header X-Forwarded-For \$http_x_forwarded_for;
  proxy_set_header X-Real-IP \$remote_addr;
  proxy_set_header User-Agent \$http_user_agent;
  proxy_redirect off;
  proxy_hide_header Set-Cookie;
  proxy_connect_timeout 5s;
  proxy_read_timeout 10s;
  proxy_intercept_errors on;
  error_page 400 404 500 502 503 504 = @r_falhou;
  add_header Cache-Control "no-store" always;
  add_header X-Robots-Tag "noindex, nofollow" always;
  add_header Referrer-Policy "no-referrer" always;
}
location @r_falhou { return 302 /oferta/; }
location /r/ { return 302 /oferta/; }
EOF
echo "redir: /r/<id> -> $UPSTREAM"
