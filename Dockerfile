Complete Backstage development Dockerfile 
Build: docker build -t nh44-backstage-idp .
Run: docker run -p 7007:7007 nh44-backstage-idp
#
Do NOT copy js/, css/, index.html 
-----------------------------------------------------------------------------
Stage 1 — package.json skeleton for install cache
-----------------------------------------------------------------------------
FROM node:24-trixie-slim AS packages
WORKDIR /app
COPY backstage.json package.json yarn.lock ./
COPY .yarn ./.yarn
COPY .yarnrc.yml ./
COPY packages packages
COPY plugins plugins
Keep only package.json files under packages/ (and plugins if present)
RUN find packages ! -name "package.json" -mindepth 2 -maxdepth 2 -exec rm -rf {} +
RUN find plugins ! -name "package.json" -mindepth 2 -maxdepth 2 -exec rm -rf {} + 2>/dev/null || true
-----------------------------------------------------------------------------
Stage 2 — install deps and build
-----------------------------------------------------------------------------
FROM node:24-trixie-slim AS build
RUN apt-get update && \
apt-get install -y --no-install-recommends libsqlite3-dev python3 build-essential && \
rm -rf /var/lib/apt/lists/*
USER node
WORKDIR /app
COPY --from=packages --chown=node:node /app .
RUN yarn install 
COPY --chown=node:node . .
RUN yarn tsc
RUN yarn --cwd packages/backend build
RUN mkdir -p packages/backend/dist/skeleton packages/backend/dist/bundle \
&& tar xzf packages/backend/dist/skeleton.tar.gz -C packages/backend/dist/skeleton \
&& tar xzf packages/backend/dist/bundle.tar.gz -C packages/backend/dist/bundle
-----------------------------------------------------------------------------
Stage 3 — production image
-----------------------------------------------------------------------------
FROM node:24-trixie-slim
RUN apt-get update && \
apt-get install -y --no-install-recommends libsqlite3-dev python3 build-essential && \
rm -rf /var/lib/apt/lists/*
USER node
WORKDIR /app
COPY --from=build --chown=node:node /app/.yarn ./.yarn
COPY --from=build --chown=node:node /app/.yarnrc.yml ./
COPY --from=build --chown=node:node /app/backstage.json ./
COPY --from=build --chown=node:node /app/yarn.lock /app/package.json /app/packages/backend/dist/skeleton/ ./
RUN yarn workspaces focus --all --production && rm -rf "$(yarn cache clean)"
COPY --from=build --chown=node:node /app/packages/backend/dist/bundle/ ./
COPY --chown=node:node app-config.yaml ./
COPY --chown=node:node examples ./examples
ENV NODE_ENV=production
EXPOSE 7007
CMD ["node", "packages/backend", "--config", "app-config.yaml", "--config", "app-config.production.yaml"]
