#!/bin/sh
# Homologação LOCAL: banco novo (eb_homolog) + stub do n8n/Graph (:8787) + nginx do site com /r/ (:8766).
# Uso: sh scripts/homolog/up.sh   →   depois: node tests/homolog.e2e.mjs   →   sh scripts/homolog/down.sh
set -eu
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
W=${HOMOLOG_DIR:-/tmp/homolog}; mkdir -p "$W/ng/tmp" "$W/redir"
export PGHOST=${PGHOST:-/var/tmp/ebpg} PGPORT=${PGPORT:-5499} PGUSER=${PGUSER:-postgres}
pg_isready -q || { echo "Postgres local fora do ar (ver docs/banco-eb.md)"; exit 1; }
dropdb --if-exists eb_homolog; createdb eb_homolog
for f in 001_eb 002_dash 003_recuperacao; do psql -q -d eb_homolog -v ON_ERROR_STOP=1 -f "$ROOT/db/migrations/$f.sql" >/dev/null 2>&1; done
psql -q -d eb_homolog <<SQL
update eb.config set valor = 'segredo-homolog' where chave = 'cakto_secret';
update eb.config set valor = 'token-dash-homolog' where chave = 'dash_token';
update eb.config set valor = 'segredo-app-meta' where chave = 'wa_app_secret';
update eb.config set valor = 'verify-homolog' where chave = 'wa_verify_token';
update eb.config set valor = '5531994811420' where chave = 'telefones_teste';
update eb.config set valor = 'http://127.0.0.1:8766' where chave = 'site_url';
update eb.config set valor = 'teste' where chave = 'wa_modo';
SQL
# stub
if [ -f "$W/stub.pid" ] && kill -0 "$(cat "$W/stub.pid")" 2>/dev/null; then kill "$(cat "$W/stub.pid")"; fi
PGDATABASE=eb_homolog GRAPH_LOG="$W/graph.log" nohup node "$ROOT/scripts/homolog/stub.mjs" 8787 > "$W/stub.log" 2>&1 &
echo $! > "$W/stub.pid"
# nginx (mesma configuração de produção, porta 8766, /r/ gerado por redir.sh apontando para o stub)
R_CONF_DIR="$W/redir" R_N8N_URL="http://127.0.0.1:8787/webhook/eb-r" sh "$ROOT/deploy/redir.sh" >/dev/null
sed -e "s#listen 80;#listen 8766;#" -e "s#root /usr/share/nginx/html;#root $ROOT/site;#" \
    -e "s#include /etc/nginx/dash/\*.conf;##" -e "s#include /etc/nginx/redir/\*.conf;#include $W/redir/*.conf;#" "$ROOT/deploy/nginx.conf" > "$W/ng/server.conf"
cat > "$W/ng/nginx.conf" <<NG
pid $W/ng/nginx.pid; error_log $W/ng/err.log; daemon on;
events {}
http { include /etc/nginx/mime.types; access_log $W/ng/acc.log;
 client_body_temp_path $W/ng/tmp/c; proxy_temp_path $W/ng/tmp/p; fastcgi_temp_path $W/ng/tmp/f; uwsgi_temp_path $W/ng/tmp/u; scgi_temp_path $W/ng/tmp/s;
 include $W/ng/server.conf; }
NG
if [ -f "$W/ng/nginx.pid" ] && kill -0 "$(cat "$W/ng/nginx.pid")" 2>/dev/null; then kill "$(cat "$W/ng/nginx.pid")"; sleep 1; fi
nginx -c "$W/ng/nginx.conf"
sleep 1
curl -s -o /dev/null -w "site %{http_code}\n" http://127.0.0.1:8766/healthz
curl -s -o /dev/null -w "stub %{http_code}\n" "http://127.0.0.1:8787/_repasse"
