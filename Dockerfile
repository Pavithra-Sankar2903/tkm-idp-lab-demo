# NH44 IDP mockup — static files served by nginx
# 19-11-26 
FROM nginx:1.27-alpine

WORKDIR /app
COPY . .

RUN yarn install
RUN yarn tsc
RUN yarn build:backend

# stage 2: run the backstage backend on Node 24
FROM node:24-trixie-slim

# Default nginx page is replaced with the portal
RUN rm -rf /usr/share/nginx/html/*

COPY index.html /usr/share/nginx/html/
COPY NH44_logo.png /usr/share/nginx/html/
COPY css/ /usr/share/nginx/html/css/
COPY js/ /usr/share/nginx/html/js/

# Hash-router SPA: always fall back to index.html for unknown paths
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]


