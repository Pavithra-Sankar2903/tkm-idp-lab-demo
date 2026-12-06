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
  @backstage-community/plugin-confluence \
  @roadiehq/backstage-plugin-jira \
  @roadiehq/backstage-plugin-argo-cd \
  @roadiehq/backstage-plugin-security-insights \
  @backstage-community/plugin-grafana

echo "==> Backend modules"
yarn workspace backend add \
  @backstage/plugin-catalog-backend-module-github \
  @backstage/plugin-auth-backend-module-microsoft-provider \
  @roadiehq/backstage-plugin-argo-cd-backend \
  @backstage-community/plugin-search-backend-module-confluence-collator

echo "==> Done."
echo "    Next: source ./scripts/load-env.sh && yarn start"
echo "    Entity tabs: GitHub Actions, Jira, JFrog, Argo CD, CodeQL; Search includes Confluence."
