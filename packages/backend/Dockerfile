# Thin wrapper: prefer repo-root Dockerfile.
# Always build with REPO ROOT as context, e.g.:
#   yarn build-image
#   bash scripts/build-image.sh
#   docker build -f Dockerfile -t backstage .
#
# Do NOT run: docker build -f Dockerfile .   from packages/backend
# (that makes context=packages/backend and fails with /.yarn /packages not found)

# Stage 1 - Create yarn install skeleton layer
FROM node:24-trixie-slim AS packages
WORKDIR /app
COPY backstage.json package.json yarn.lock ./
COPY .yarn ./.yarn
COPY .yarnrc.yml ./
COPY packages packages
COPY plugins plugins

RUN find packages ! -name "package.json" -mindepth 2 -maxdepth 2 -exec rm -rf {} + \
 && if [ -d plugins ]; then find plugins ! -name "package.json" -mindepth 2 -maxdepth 2 -exec rm -rf {} +; fi

# Stage 2 - Install dependencies and build packages
FROM node:24-trixie-slim AS build
RUN apt-get update && \
    apt-get install -y --no-install-recommends libsqlite3-dev python3 build-essential && \
    rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=packages /app .
RUN chown -R node:node /app
USER node
RUN yarn install --immutable
COPY --chown=node:node . .
RUN mkdir -p examples
RUN yarn tsc
RUN yarn --cwd packages/backend build
RUN mkdir -p packages/backend/dist/skeleton packages/backend/dist/bundle \
    && tar xzf packages/backend/dist/skeleton.tar.gz -C packages/backend/dist/skeleton \
    && tar xzf packages/backend/dist/bundle.tar.gz -C packages/backend/dist/bundle

# Stage 3 - Production image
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
COPY --from=build --chown=node:node /app/app-config.yaml ./
COPY --from=build --chown=node:node /app/app-config.production.yaml ./
COPY --from=build --chown=node:node /app/examples ./examples
ENV NODE_ENV=production
EXPOSE 7007
CMD ["node", "packages/backend", "--config", "app-config.yaml", "--config", "app-config.production.yaml"]
