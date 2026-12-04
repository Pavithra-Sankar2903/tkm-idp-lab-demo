#!/usr/bin/env bash
# Generate self-signed TLS cert for the EC2 public IP and install nginx HTTPS proxy.
# Usage (on EC2 as root or with sudo):
#   sudo bash ./scripts/setup-https.sh
#   sudo bash ./scripts/setup-https.sh 3.7.151.198
#
# After this:
#   1. Open security group: TCP 443 inbound
#   2. Azure Entra redirect URI:
#        https://3.7.151.198/api/auth/microsoft/handler/frame
#   3. Restart Backstage with updated app-config (https baseUrl)
#   4. Browse https://3.7.151.198/ (accept self-signed warning once)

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

if [[ ! -f "$CERT" || ! -f "$KEY" ]]; then
  echo "Generating self-signed certificate for IP ${HOST_IP}..."
  openssl req -x509 -nodes -newkey rsa:2048 -days 825 \
    -keyout "$KEY" \
    -out "$CERT" \
    -subj "/CN=${HOST_IP}/O=NH44 Backstage IDP/C=IN" \
    -addext "subjectAltName=IP:${HOST_IP}"
  chmod 600 "$KEY"
  chmod 644 "$CERT"
else
  echo "Using existing cert: $CERT"
fi

# Disable default site that may conflict on :80/:443
rm -f /etc/nginx/conf.d/default.conf 2>/dev/null || true
if [[ -f /etc/nginx/sites-enabled/default ]]; then
  rm -f /etc/nginx/sites-enabled/default
fi

# Render config with this IP (in case IP differs)
sed "s/3\.7\.151\.198/${HOST_IP}/g" "$NGINX_SRC" >"$NGINX_DST"

nginx -t
systemctl enable nginx
systemctl restart nginx

echo
echo "HTTPS ready."
echo "  Portal:          https://${HOST_IP}/"
echo "  Entra redirect:  https://${HOST_IP}/api/auth/microsoft/handler/frame"
echo
echo "Next:"
echo "  1) SG / firewall: allow TCP 443"
echo "  2) Azure App Registration → add the Entra redirect URI above (HTTPS)"
echo "  3) Restart Backstage (yarn start / scripts/start.sh)"
echo "  4) Browser: open https://${HOST_IP}/ and accept the self-signed warning"
