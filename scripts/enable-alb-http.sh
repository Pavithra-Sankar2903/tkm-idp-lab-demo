#!/usr/bin/env bash
# Configure nginx for AWS ALB + ACM (TLS on ALB, HTTP :80 on EC2).
# Usage: sudo bash ./scripts/enable-alb-http.sh [hostname]

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_HOST="${1:-${APP_HOST:-}}"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "ERROR: run with sudo: sudo bash $0 <hostname>" >&2
  exit 1
fi

if [[ -z "$APP_HOST" ]]; then
  echo "ERROR: pass the public FQDN, e.g. sudo bash $0 idp.example.com" >&2
  exit 1
fi

if ! command -v nginx >/dev/null 2>&1; then
  if command -v dnf >/dev/null 2>&1; then dnf install -y nginx
  elif command -v yum >/dev/null 2>&1; then yum install -y nginx
  elif command -v apt-get >/dev/null 2>&1; then apt-get update && apt-get install -y nginx
  fi
fi

echo "Installing ALB-fronted HTTP nginx for https://${APP_HOST}/"
rm -f /etc/nginx/conf.d/nh44-backstage-https.conf
rm -f /etc/nginx/conf.d/nh44-backstage.conf
rm -f /etc/nginx/conf.d/default.conf 2>/dev/null || true
rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true

sed "s|__APP_HOST__|${APP_HOST}|g" "$ROOT_DIR/deploy/nginx-behind-alb.conf" \
  > /etc/nginx/conf.d/nh44-backstage-alb.conf

nginx -t
systemctl enable nginx
systemctl restart nginx

echo
echo "=== EC2 side ready (HTTP :80 behind ALB) ==="
echo "  APP_BASE_URL=https://${APP_HOST}"
echo "  Entra URI:   https://${APP_HOST}/api/auth/microsoft/handler/frame"
echo
echo "ALB checklist:"
echo "  1) Target group → this instance, port 80, health check /healthz or /"
echo "  2) HTTPS listener :443 → that target group, certificate = ACM ARN"
echo "  3) Optional HTTP :80 listener → redirect to HTTPS"
echo "  4) DNS A/CNAME ${APP_HOST} → ALB"
echo "  5) SG: ALB→EC2 allow :80; internet→ALB allow :443"
echo
ss -lntp 2>/dev/null | grep -E ':80|:443' || true
curl -sI "http://127.0.0.1/healthz" | head -10 || true
