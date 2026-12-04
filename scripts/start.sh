#!/usr/bin/env bash
# Load env and start Backstage (dev). Use from EC2 after install.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

# shellcheck disable=SC1091
source "$ROOT_DIR/scripts/load-env.sh" "$@"

export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=4096}"

echo "Starting Backstage..."
echo "  UI (direct):    http://127.0.0.1:3000"
echo "  Public (HTTPS): https://3.7.151.198/"
echo "  (run scripts/setup-https.sh once so nginx terminates TLS on :443)"
exec yarn start
