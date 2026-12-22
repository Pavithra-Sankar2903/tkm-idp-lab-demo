#!/usr/bin/env bash
# Enable HTTPS nginx for NH44 Backstage and print Entra redirect URI.
# Usage:
#   sudo bash ./scripts/enable-https.sh [host] [ssl_cert_dir]
# Examples:
#   sudo bash ./scripts/enable-https.sh 3.7.151.198 /etc/nginx/ssl/nh44-idp
#   sudo bash ./scripts/enable-https.sh idp.example.com /etc/letsencrypt/live/idp.example.com

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_HOST="${1:-${APP_HOST:-3.7.151.198}}"
SSL_CERT_DIR="${2:-${SSL_CERT_DIR:-/etc/nginx/ssl/nh44-idp}}"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "ERROR: run with sudo: sudo bash $0 $APP_HOST $SSL_CERT_DIR" >&2
  exit 1
fi

if ! command -v nginx >/dev/null 2>&1; then
  if command -v dnf >/dev/null 2>&1; then dnf install -y nginx
  elif command -v yum >/dev/null 2>&1; then yum install -y nginx
  elif command -v apt-get >/dev/null 2>&1; then apt-get update && apt-get install -y nginx
  fi
fi

if [[ ! -f "$SSL_CERT_DIR/fullchain.pem" || ! -f "$SSL_CERT_DIR/privkey.pem" ]]; then
  echo "ERROR: missing cert files under $SSL_CERT_DIR" >&2
  echo "  need: fullchain.pem and privkey.pem" >&2
  echo "  Lab self-signed: sudo bash $ROOT_DIR/scripts/make-self-signed-cert.sh ${APP_HOST} ${SSL_CERT_DIR}" >&2
  echo "  Let's Encrypt:   use /etc/letsencrypt/live/<host> as SSL_CERT_DIR" >&2
  exit 1
fi

echo "Installing HTTPS nginx config for https://${APP_HOST}/"
rm -f /etc/nginx/conf.d/nh44-backstage.conf
rm -f /etc/nginx/conf.d/default.conf 2>/dev/null || true
# Prefer our HTTPS conf only
rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true

sed -e "s|__APP_HOST__|${APP_HOST}|g" \
    -e "s|__SSL_CERT_DIR__|${SSL_CERT_DIR}|g" \
    "$ROOT_DIR/deploy/nginx-https.conf" \
  > /etc/nginx/conf.d/nh44-backstage-https.conf

if ! nginx -t; then
  echo "ERROR: nginx -t failed. Fix cert paths / config above." >&2
  journalctl -u nginx -n 30 --no-pager || true
  exit 1
fi

systemctl enable nginx
systemctl restart nginx
sleep 1

echo
echo "=== Listen check ==="
if ss -lntp 2>/dev/null | grep -q ':443'; then
  echo "OK: :443 is listening"
else
  echo "ERROR: :443 still not listening" >&2
  systemctl status nginx --no-pager || true
  journalctl -u nginx -n 40 --no-pager || true
  exit 1
fi

echo
echo "=== HTTPS enabled ==="
echo "  Portal:       https://${APP_HOST}/"
echo "  Entra URI:    https://${APP_HOST}/api/auth/microsoft/handler/frame"
echo "  Set in secrets / env:"
echo "    APP_BASE_URL=https://${APP_HOST}"
echo
curl -skI "https://127.0.0.1/" | head -15 || true
ss -lntp 2>/dev/null | grep -E ':80|:443' || true
