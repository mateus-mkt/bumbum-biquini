# Site estático do funil da Escola (sem build): nginx servindo site/
FROM nginx:1.27-alpine
# openssl: gera o hash da senha do /dash no boot (deploy/dash-auth.sh)
RUN apk add --no-cache openssl \
 && mkdir -p /etc/nginx/dash \
 && printf 'location ^~ /dash { return 404; }\n' > /etc/nginx/dash/dash.conf \
 && mkdir -p /etc/nginx/redir \
 && printf 'location ^~ /r/ { return 302 /oferta/; }\n' > /etc/nginx/redir/redir.conf
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/dash-auth.sh /docker-entrypoint.d/15-dash-auth.sh
COPY deploy/redir.sh /docker-entrypoint.d/16-redir.sh
RUN chmod 755 /docker-entrypoint.d/15-dash-auth.sh /docker-entrypoint.d/16-redir.sh
COPY site/ /usr/share/nginx/html/
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/healthz || exit 1
