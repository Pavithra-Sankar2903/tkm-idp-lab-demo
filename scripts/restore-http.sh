#!/usr/bin/env bash
# Stop ALL HTTP→HTTPS redirects and serve the portal on :80 only.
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

echo "Removing HTTPS / redirect nginx configs..."
rm -f /etc/nginx/conf.d/nh44-backstage-https.conf
rm -f /etc/nginx/conf.d/default.conf 2>/dev/null || true
rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true
rm -f /etc/nginx/sites-enabled/nh44* 2>/dev/null || true

# Disable any other conf that forces HTTPS redirect
shopt -s nullglob
for f in /etc/nginx/conf.d/*.conf /etc/nginx/sites-enabled/* /etc/nginx/sites-available/*; do
  [[ -f "$f" ]] || continue
  if grep -Eq 'return[[:space:]]+301[[:space:]]+https://|listen[[:space:]]+443' "$f" 2>/dev/null; then
    echo "  disabling: $f"
    mv "$f" "${f}.https-disabled.$(date +%s)" || rm -f "$f"
  fi
done
shopt -u nullglob

sed "s/3\.7\.151\.198/${HOST_IP}/g" "$ROOT_DIR/deploy/nginx-http.conf" \
  > /etc/nginx/conf.d/nh44-backstage.conf

nginx -t
systemctl enable nginx
systemctl restart nginx

echo
echo "=== Verify (must NOT say Location: https://) ==="
curl -sI "http://127.0.0.1/" | head -15 || true
echo
echo "Listening ports:"
ss -lntp 2>/dev/null | grep -E ':80|:443|:3000|:7007' || netstat -lntp 2>/dev/null | grep -E ':80|:443|:3000|:7007' || true
echo
echo "HTTP restored. Use: http://${HOST_IP}/"
echo "In Chrome: clear HSTS for this IP or use Incognito if it still jumps to https."
