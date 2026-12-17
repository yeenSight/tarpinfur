FROM nginx:1.28-alpine

COPY --chmod=755 19-check-token.sh /docker-entrypoint.d/19-check-token.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/19-check-token.sh
COPY default.conf.template /etc/nginx/templates/default.conf.template
