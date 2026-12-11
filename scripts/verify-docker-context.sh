#!/usr/bin/env bash
# Fail fast if this checkout is missing files required for the multi-stage Dockerfile.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

missing=0
need() {
  local path="$1"
  if [[ ! -e "$path" ]]; then
    echo "MISSING: $path"
    missing=1
  else
    echo "OK:      $path"
  fi
}

echo "Verifying Docker build context at: $ROOT"
echo

need Dockerfile
need .dockerignore
need package.json
need yarn.lock
need .yarnrc.yml
need backstage.json
need app-config.yaml
need app-config.production.yaml
need packages
need packages/app/package.json
need packages/backend/package.json
need .yarn/releases
need examples
need plugins
need scripts/build-image.sh
need scripts/docker-entrypoint.sh

echo
if [[ "$missing" -ne 0 ]]; then
  echo "ERROR: Docker context is incomplete. Commit/push the missing paths to this Backstage repo."
  exit 1
fi

echo "Docker context looks complete."
