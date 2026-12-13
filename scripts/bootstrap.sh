#!/usr/bin/env bash
# One-shot bootstrap on a fresh EC2 clone of nh44-idp-ec2
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Enable Yarn Berry binary from repo"
corepack enable || true
yarn -v

echo "==> Install dependencies"
yarn install

echo "==> Install NH44 plugins"
bash "$ROOT_DIR/scripts/install-plugins.sh"

echo "==> Next steps"
echo "1. Copy scripts/secrets.example.json -> scripts/secrets.local.json and fill ROTATED secrets"
echo "   OR: source ./scripts/load-env.sh --aws <your-secret-id>"
echo "2. bash scripts/verify-integrations.sh"
echo "3. bash scripts/start.sh   # or: source scripts/load-env.sh && yarn start"
echo "4. Open https://3.7.151.198/  (nginx) → Catalog → nh44-idp → JFrog tab"
