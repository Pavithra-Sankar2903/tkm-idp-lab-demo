# NH44 Backstage frontend image
FROM node:24-trixie-slim AS build

WORKDIR /app

COPY package.json yarn.lock .yarnrc.yml backstage.json ./
COPY .yarn ./.yarn
COPY packages ./packages
COPY plugins ./plugins
COPY tsconfig.json playwright.config.ts ./

RUN corepack enable \
    && yarn install --immutable \
    && yarn workspace app build

FROM nginx:1.27-alpine

RUN rm -rf /usr/share/nginx/html/*

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/packages/app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]
