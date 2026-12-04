#!/usr/bin/env bash
# Restore reachable HTTP portal (fixes "can't reach this page" when HTTPS/443 is broken).
# Usage: sudo bash ./scripts/restore-http.sh

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOST_IP="${1:-3.7.151.198}"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "ERROR: run with sudo: sudo bash $0" >&2
  exit 1
fi

if ! command -v nginx >/dev/null 2>&1; then
  if command -v dnf >/dev/null 2>&1; then dnf install -y nginx
  elif command -v yum >/dev/null 2>&1; then yum install -y nginx
  elif command -v apt-get >/dev/null 2>&1; then apt-get update && apt-get install -y nginx
  fi
fi

# Remove HTTPS site that 301s everything to :443
rm -f /etc/nginx/conf.d/nh44-backstage-https.conf
rm -f /etc/nginx/conf.d/default.conf 2>/dev/null || true
rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true

sed "s/3\.7\.151\.198/${HOST_IP}/g" "$ROOT_DIR/deploy/nginx-http.conf" \
  > /etc/nginx/conf.d/nh44-backstage.conf

nginx -t
systemctl enable nginx
systemctl restart nginx

echo
echo "HTTP restored."
echo "  Open:          http://${HOST_IP}/"
echo "  Entra URI:     http://${HOST_IP}/api/auth/microsoft/handler/frame"
echo
echo "Check from this host:"
echo "  curl -sI http://127.0.0.1/ | head -5"
echo "  ss -lntp | grep -E ':80|:3000|:7007' || netstat -lntp | grep -E ':80|:3000|:7007'"
echo
echo "If browser still fails: AWS Security Group must allow TCP 80 inbound."
