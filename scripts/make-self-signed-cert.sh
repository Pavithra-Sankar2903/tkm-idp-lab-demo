#!/usr/bin/env bash
# Create a lab self-signed cert for nginx HTTPS (use real certs in prod).
# Usage: sudo bash ./scripts/make-self-signed-cert.sh [host] [out_dir]

set -euo pipefail

APP_HOST="${1:-${APP_HOST:-3.7.151.198}}"
OUT_DIR="${2:-${SSL_CERT_DIR:-/etc/nginx/ssl/nh44-idp}}"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "ERROR: run with sudo" >&2
  exit 1
fi

mkdir -p "$OUT_DIR"
openssl req -x509 -nodes -newkey rsa:2048 -days 825 \
  -keyout "$OUT_DIR/privkey.pem" \
  -out "$OUT_DIR/fullchain.pem" \
  -subj "/CN=${APP_HOST}" \
  -addext "subjectAltName=DNS:${APP_HOST},IP:${APP_HOST}" 2>/dev/null \
|| openssl req -x509 -nodes -newkey rsa:2048 -days 825 \
  -keyout "$OUT_DIR/privkey.pem" \
  -out "$OUT_DIR/fullchain.pem" \
  -subj "/CN=${APP_HOST}"

chmod 640 "$OUT_DIR/privkey.pem" "$OUT_DIR/fullchain.pem"
chown root:root "$OUT_DIR/privkey.pem" "$OUT_DIR/fullchain.pem" 2>/dev/null || true

echo "Created:"
echo "  $OUT_DIR/fullchain.pem"
echo "  $OUT_DIR/privkey.pem"
echo "Next: sudo bash scripts/enable-https.sh ${APP_HOST} ${OUT_DIR}"
