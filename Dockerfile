# 22-12-2026 
# Root multi-stage Dockerfile (provided for CI / gear-shift).
# Build FROM REPO ROOT only:
#   docker build -f Dockerfile -t nh44-backstage .
#
# Do NOT add packages/backend/Dockerfile — gear-shift detects
# path "*/backend/Dockerfile" and sets build context to packages/backend.

# Stage 1 - Create yarn install skeleton layer
FROM node:24-trixie-slim AS packages
WORKDIR /app
COPY backstage.json package.json yarn.lock ./
COPY .yarn ./.yarn
COPY .yarnrc.yml ./
COPY packages packages
# plugins/ may only contain README in this repo; keep the directory for workspace layout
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
# Ensure node owns the tree before yarn link (avoids EACCES on node_modules)
RUN chown -R node:node /app
USER node
RUN yarn install --immutable
COPY --chown=node:node . .
# Ensure runtime dirs exist even if the CI checkout has no examples/ or TechDocs source
RUN mkdir -p examples docs \
 && if [ ! -f mkdocs.yml ]; then \
      printf "site_name: nh44-idp\nnav:\n  - Home: index.md\nplugins:\n  - techdocs-core\n" > mkdocs.yml; \
    fi \
 && if [ ! -f docs/index.md ]; then \
      printf "# NH44 Internal Developer Portal\n" > docs/index.md; \
    fi
RUN yarn tsc
RUN yarn --cwd packages/backend build
RUN mkdir -p packages/backend/dist/skeleton packages/backend/dist/bundle \
    && tar xzf packages/backend/dist/skeleton.tar.gz -C packages/backend/dist/skeleton \
    && tar xzf packages/backend/dist/bundle.tar.gz -C packages/backend/dist/bundle

# Stage 3 - Production image
FROM node:24-trixie-slim
RUN apt-get update && \
    apt-get install -y --no-install-recommends libsqlite3-dev python3 python3-venv build-essential && \
    rm -rf /var/lib/apt/lists/*
# TechDocs runs MkDocs in-process (techdocs.generator.runIn: local); Debian blocks system pip, so use a venv
RUN python3 -m venv /opt/venv && \
    /opt/venv/bin/pip install --no-cache-dir mkdocs-techdocs-core
ENV PATH="/opt/venv/bin:$PATH"
USER node
WORKDIR /app
COPY --from=build --chown=node:node /app/.yarn ./.yarn
COPY --from=build --chown=node:node /app/.yarnrc.yml ./
COPY --from=build --chown=node:node /app/backstage.json ./
COPY --from=build --chown=node:node /app/yarn.lock /app/package.json /app/packages/backend/dist/skeleton/ ./
RUN yarn workspaces focus --all --production && rm -rf "$(yarn cache clean)"
COPY --from=build --chown=node:node /app/packages/backend/dist/bundle/ ./
# Copy configs + examples from build stage (not host context) so CI forks without examples/ still work
COPY --from=build --chown=node:node /app/app-config.yaml ./
COPY --from=build --chown=node:node /app/app-config.production.yaml ./
COPY --from=build --chown=node:node /app/examples ./examples
# TechDocs source for backstage.io/techdocs-ref: dir:.. (resolves to /app)
COPY --from=build --chown=node:node /app/mkdocs.yml ./
COPY --from=build --chown=node:node /app/docs ./docs
COPY --from=build --chown=node:node /app/scripts/docker-entrypoint.sh ./scripts/docker-entrypoint.sh
# Strip CRLF in case the script was committed from Windows
RUN sed -i 's/\r$//' ./scripts/docker-entrypoint.sh
ENV NODE_ENV=production
EXPOSE 7007
ENTRYPOINT ["sh", "/app/scripts/docker-entrypoint.sh"]
CMD ["node", "packages/backend", "--config", "app-config.yaml", "--config", "app-config.production.yaml"]
