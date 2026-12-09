#!/usr/bin/env bash
# Load secrets into the current shell and write project-root .env for Backstage.
# Usage:
#   source ./scripts/load-env.sh
#   source ./scripts/load-env.sh ./scripts/secrets.local.json
#   source ./scripts/load-env.sh --aws nh44/backstage
#   source ./scripts/load-env.sh --aws arn:aws:secretsmanager:...
#
# NEVER commit .env or secrets.local.json

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

json_get() {
  local key="$1"
  local file="$2"
  if command -v jq >/dev/null 2>&1; then
    jq -r --arg k "$key" '.[$k] // empty' "$file"
  else
    python3 - "$key" "$file" <<'PY'
import json,sys
key, path = sys.argv[1], sys.argv[2]
data = json.load(open(path))
print(data.get(key) or "")
PY
  fi
}

export_from_json() {
  local file="$1"
  if [[ ! -f "$file" ]]; then
    echo "ERROR: secrets file not found: $file" >&2
    return 1
  fi

  export GITHUB_TOKEN="$(json_get GITHUB_TOKEN "$file")"
  export JFROG_URL="$(json_get JFROG_URL "$file")"
  export JFROG_TOKEN="$(json_get JFROG_TOKEN "$file")"
  export GRAFANA_URL="$(json_get GRAFANA_URL "$file")"
  export GRAFANA_TOKEN="$(json_get GRAFANA_TOKEN "$file")"
  export ARGOCD_URL="$(json_get ARGOCD_URL "$file")"
  export ARGOCD_TOKEN="$(json_get ARGOCD_TOKEN "$file")"
  export AZURE_CLIENT_ID="$(json_get AZURE_CLIENT_ID "$file")"
  export AZURE_CLIENT_SECRET="$(json_get AZURE_CLIENT_SECRET "$file")"
  export AZURE_TENANT_ID="$(json_get AZURE_TENANT_ID "$file")"
  export AUTH_SESSION_SECRET="$(json_get AUTH_SESSION_SECRET "$file")"
  export APP_BASE_URL="$(json_get APP_BASE_URL "$file")"

  # Jira Cloud needs Base64(email:api_token) in JIRA_TOKEN for Basic auth.
  local jira_basic jira_email jira_api
  jira_basic="$(json_get JIRA_BASIC "$file")"
  jira_email="$(json_get JIRA_EMAIL "$file")"
  jira_api="$(json_get JIRA_API_TOKEN "$file")"
  if [[ -z "$jira_api" ]]; then
    # Allow storing raw Atlassian API token under JIRA_TOKEN (starts with ATATT)
    local maybe
    maybe="$(json_get JIRA_TOKEN "$file")"
    if [[ "$maybe" == ATATT* ]]; then
      jira_api="$maybe"
    elif [[ -n "$maybe" ]]; then
      jira_basic="$maybe"
    fi
  fi

  if [[ -n "$jira_email" && -n "$jira_api" ]]; then
    export JIRA_EMAIL="$jira_email"
    export JIRA_API_TOKEN="$jira_api"
    export JIRA_TOKEN="$(printf '%s:%s' "$jira_email" "$jira_api" | base64 -w 0 2>/dev/null || printf '%s:%s' "$jira_email" "$jira_api" | base64)"
  elif [[ -n "$jira_basic" ]]; then
    export JIRA_TOKEN="$jira_basic"
  fi

  # Confluence collator uses the same Atlassian email + API token as Jira
  if [[ -z "${JIRA_API_TOKEN:-}" ]]; then
    export JIRA_API_TOKEN="$(json_get CONFLUENCE_TOKEN "$file")"
  fi
  if [[ -z "${JIRA_EMAIL:-}" ]]; then
    export JIRA_EMAIL="$(json_get CONFLUENCE_EMAIL "$file")"
  fi

  # Strip trailing slash from JFrog URL (avoids //artifactory 404)
  if [[ -n "${JFROG_URL:-}" ]]; then
    export JFROG_URL="${JFROG_URL%/}"
  fi

  # Session secret required for Entra / auth cookies
  if [[ -z "${AUTH_SESSION_SECRET:-}" ]]; then
    export AUTH_SESSION_SECRET="$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | xxd -p -c 32)"
  fi

  # Public portal URL (HTTPS). Used for app/backend baseUrl, CORS, Entra return.
  if [[ -z "${APP_BASE_URL:-}" ]]; then
    export APP_BASE_URL="https://3.7.151.198"
  else
    export APP_BASE_URL="${APP_BASE_URL%/}"
  fi
}

export_from_aws() {
  local secret_id="$1"
  local region="${AWS_REGION:-${AWS_DEFAULT_REGION:-ap-south-1}}"
  local tmp
  tmp="$(mktemp)"
  aws secretsmanager get-secret-value \
    --secret-id "$secret_id" \
    --region "$region" \
    --query SecretString \
    --output text >"$tmp"
  export_from_json "$tmp"
  rm -f "$tmp"
}

# Write project-root .env (gitignored) so yarn start / systemd can pick it up
write_dotenv() {
  local out="$ROOT_DIR/.env"
  umask 077
  cat >"$out" <<EOF
GITHUB_TOKEN=${GITHUB_TOKEN:-}
JIRA_EMAIL=${JIRA_EMAIL:-}
JIRA_API_TOKEN=${JIRA_API_TOKEN:-}
JIRA_TOKEN=${JIRA_TOKEN:-}
JFROG_URL=${JFROG_URL:-}
JFROG_TOKEN=${JFROG_TOKEN:-}
GRAFANA_URL=${GRAFANA_URL:-}
GRAFANA_TOKEN=${GRAFANA_TOKEN:-}
ARGOCD_URL=${ARGOCD_URL:-}
ARGOCD_TOKEN=${ARGOCD_TOKEN:-}
AZURE_CLIENT_ID=${AZURE_CLIENT_ID:-}
AZURE_CLIENT_SECRET=${AZURE_CLIENT_SECRET:-}
AZURE_TENANT_ID=${AZURE_TENANT_ID:-}
AUTH_SESSION_SECRET=${AUTH_SESSION_SECRET:-}
APP_BASE_URL=${APP_BASE_URL:-}
EOF
  chmod 600 "$out"
  echo "Wrote $out (mode 600, gitignored)"
}

# Ensure ARGOCD_URL has a non-empty placeholder so proxy/backend can start
ensure_argocd_url() {
  if [[ -z "${ARGOCD_URL:-}" ]]; then
    echo "WARNING: ARGOCD_URL empty — Argo CD UI will warn until set" >&2
    export ARGOCD_URL="https://argocd.invalid"
  else
    export ARGOCD_URL="${ARGOCD_URL%/}"
  fi
}

# Grafana proxy target must be non-empty for config substitution
ensure_grafana_url() {
  if [[ -z "${GRAFANA_URL:-}" ]]; then
    echo "WARNING: GRAFANA_URL empty — Grafana cards will fail until set" >&2
    export GRAFANA_URL="https://grafana.invalid"
  else
    export GRAFANA_URL="${GRAFANA_URL%/}"
  fi
}

MODE="${1:-}"
ARG="${2:-}"

if [[ "$MODE" == "--aws" ]]; then
  SECRET_ID="${ARG:-${AWS_SECRET_ID:-nh44/backstage}}"
  echo "Loading secrets from AWS Secrets Manager: $SECRET_ID"
  export_from_aws "$SECRET_ID"
elif [[ -n "$MODE" ]]; then
  echo "Loading secrets from file: $MODE"
  export_from_json "$MODE"
elif [[ -f "$ROOT_DIR/scripts/secrets.local.json" ]]; then
  echo "Loading secrets from scripts/secrets.local.json"
  export_from_json "$ROOT_DIR/scripts/secrets.local.json"
elif [[ -n "${AWS_SECRET_ID:-}" ]]; then
  echo "Loading secrets from AWS Secrets Manager: $AWS_SECRET_ID"
  export_from_aws "$AWS_SECRET_ID"
else
  echo "Usage:" >&2
  echo "  source ./scripts/load-env.sh ./scripts/secrets.local.json" >&2
  echo "  source ./scripts/load-env.sh --aws nh44/backstage" >&2
  return 1 2>/dev/null || exit 1
fi

ensure_argocd_url
ensure_grafana_url
if [[ -z "${APP_BASE_URL:-}" ]]; then
  export APP_BASE_URL="https://3.7.151.198"
else
  export APP_BASE_URL="${APP_BASE_URL%/}"
fi
write_dotenv

echo "Env loaded (lengths only):"
echo "  GITHUB_TOKEN=${#GITHUB_TOKEN}"
echo "  JIRA_TOKEN=${#JIRA_TOKEN}"
echo "  JFROG_TOKEN=${#JFROG_TOKEN}"
echo "  JFROG_URL=${JFROG_URL:-}"
echo "  GRAFANA_URL=${GRAFANA_URL:-}"
echo "  GRAFANA_TOKEN=${#GRAFANA_TOKEN}"
echo "  AZURE_CLIENT_ID=${#AZURE_CLIENT_ID}"
echo "  AUTH_SESSION_SECRET=${#AUTH_SESSION_SECRET}"
echo "  APP_BASE_URL=${APP_BASE_URL:-}"
