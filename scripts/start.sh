#!/usr/bin/env bash
# Load env and start Backstage. Use from EC2 after install.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

# shellcheck disable=SC1091
source "$ROOT_DIR/scripts/load-env.sh" "$@"

# Behind nginx on EC2, UI and API share the public HTTPS origin.
export APP_BASE_URL="${APP_BASE_URL:-https://3.7.151.198}"
export APP_BASE_URL="${APP_BASE_URL%/}"
export BACKEND_BASE_URL="${BACKEND_BASE_URL:-$APP_BASE_URL}"
export BACKEND_BASE_URL="${BACKEND_BASE_URL%/}"

export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=4096}"

echo "Starting Backstage..."
echo "  Public:  ${APP_BASE_URL}/"
echo "  API:     ${BACKEND_BASE_URL}/"
echo "  Auth:    Microsoft Entra ID"
exec yarn start
