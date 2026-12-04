#!/usr/bin/env bash
# Generate self-signed TLS cert for the EC2 public IP and install nginx HTTPS proxy.
# Entra redirect (must match Azure App Registration exactly):
#   https://3.7.151.198/api/auth/microsoft/handler/frame
#
# After Microsoft login succeeds, Backstage returns the user to:
#   https://3.7.151.198/   (app.baseUrl)
#
# Usage:
#   sudo bash ./scripts/setup-https.sh
#   sudo bash ./scripts/setup-https.sh 3.7.151.198

set -euo pipefail

HOST_IP="${1:-3.7.151.198}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SSL_DIR="/etc/nginx/ssl"
CERT="${SSL_DIR}/nh44-backstage.crt"
KEY="${SSL_DIR}/nh44-backstage.key"
NGINX_SRC="${ROOT_DIR}/deploy/nginx-https.conf"
NGINX_DST="/etc/nginx/conf.d/nh44-backstage-https.conf"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "ERROR: run with sudo: sudo bash $0 ${HOST_IP}" >&2
  exit 1
fi

if ! command -v nginx >/dev/null 2>&1; then
  echo "Installing nginx..."
  if command -v dnf >/dev/null 2>&1; then
    dnf install -y nginx
  elif command -v yum >/dev/null 2>&1; then
    yum install -y nginx
  elif command -v apt-get >/dev/null 2>&1; then
    apt-get update && apt-get install -y nginx
  else
    echo "ERROR: cannot install nginx (no dnf/yum/apt)" >&2
    exit 1
  fi
fi

mkdir -p "$SSL_DIR"

echo "Generating/refreshing self-signed certificate for IP ${HOST_IP}..."
openssl req -x509 -nodes -newkey rsa:2048 -days 825 \
  -keyout "$KEY" \
  -out "$CERT" \
  -subj "/CN=${HOST_IP}/O=NH44 Backstage IDP/C=IN" \
  -addext "subjectAltName=IP:${HOST_IP}"
chmod 600 "$KEY"
chmod 644 "$CERT"

# Remove conflicting HTTP-only site / default that may bind :80/:443
rm -f /etc/nginx/conf.d/default.conf 2>/dev/null || true
rm -f /etc/nginx/conf.d/nh44-backstage.conf 2>/dev/null || true
if [[ -f /etc/nginx/sites-enabled/default ]]; then
  rm -f /etc/nginx/sites-enabled/default
fi

sed "s/3\.7\.151\.198/${HOST_IP}/g" "$NGINX_SRC" >"$NGINX_DST"

nginx -t
systemctl enable nginx
systemctl restart nginx

# Open local firewall if present (SG still needed in AWS)
if command -v firewall-cmd >/dev/null 2>&1; then
  firewall-cmd --permanent --add-service=https || true
  firewall-cmd --permanent --add-service=http || true
  firewall-cmd --reload || true
fi

echo
echo "HTTPS ready."
echo "  Portal (after login return URL):  https://${HOST_IP}/"
echo "  Entra redirect URI (Azure):       https://${HOST_IP}/api/auth/microsoft/handler/frame"
echo
echo "Important before Microsoft sign-in:"
echo "  1) AWS SG: allow TCP 443"
echo "  2) Azure → App Registration → Authentication → Web redirect URI (exact HTTPS URI above)"
echo "  3) In browser open https://${HOST_IP}/ once and accept the certificate warning"
echo "  4) Restart Backstage, then Sign in with Microsoft"
echo "  5) After success, popup closes and you stay on https://${HOST_IP}/"
