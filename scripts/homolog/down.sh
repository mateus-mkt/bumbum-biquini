#!/bin/sh
W=${HOMOLOG_DIR:-/tmp/homolog}
[ -f "$W/stub.pid" ] && kill "$(cat "$W/stub.pid")" 2>/dev/null
[ -f "$W/ng/nginx.pid" ] && kill "$(cat "$W/ng/nginx.pid")" 2>/dev/null
echo parado
