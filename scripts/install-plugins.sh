#!/usr/bin/env bash
# Install NH44 integration plugins into the scaffolded app.
# Run from repo root after yarn install.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Frontend plugins"
yarn workspace app add \
  @backstage-community/plugin-jfrog-artifactory \
  @backstage-community/plugin-github-actions \
  @roadiehq/backstage-plugin-jira \
  @roadiehq/backstage-plugin-argo-cd

echo "==> Backend modules"
yarn workspace backend add \
  @backstage/plugin-catalog-backend-module-github \
  @roadiehq/backstage-plugin-argo-cd-backend

# Optional Entra (commented until you enable microsoft auth in app-config)
# yarn workspace backend add @backstage/plugin-auth-backend-module-microsoft-provider

echo "==> Done. App.tsx already registers JFrog; backend already loads GitHub catalog module."
echo "    Next: source ./scripts/load-env.sh && yarn start"
