#!/usr/bin/env bash
# Build the Backstage backend image with the REPO ROOT as Docker context.
# Usage (from anywhere):
#   bash scripts/build-image.sh
#   yarn build-image
#   IMAGE_TAG=nh44-backstage bash scripts/build-image.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
START_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

find_root() {
  local d="$1"
  while [[ -n "$d" && "$d" != "/" ]]; do
    if [[ -f "$d/yarn.lock" && -d "$d/packages" && -f "$d/backstage.json" && -d "$d/.yarn" ]]; then
      echo "$d"
      return 0
    fi
    d="$(dirname "$d")"
  done
  return 1
}

ROOT="$(find_root "$START_DIR" || true)"
if [[ -z "${ROOT:-}" ]]; then
  echo "ERROR: Could not find Backstage repo root (need yarn.lock, packages/, .yarn/, backstage.json)." >&2
  echo "Started from: $START_DIR" >&2
  exit 1
fi

TAG="${IMAGE_TAG:-backstage}"
DOCKERFILE="${DOCKERFILE:-$ROOT/Dockerfile}"

echo "Docker build"
echo "  context:    $ROOT"
echo "  dockerfile: $DOCKERFILE"
echo "  tag:        $TAG"
echo "  context listing (top):"
ls -la "$ROOT" | head -n 30

if [[ ! -f "$DOCKERFILE" ]]; then
  echo "ERROR: Dockerfile not found: $DOCKERFILE" >&2
  exit 1
fi

# Ensure optional paths exist so COPY never fails on empty forks
mkdir -p "$ROOT/plugins" "$ROOT/examples"

docker build -f "$DOCKERFILE" -t "$TAG" "$ROOT"
