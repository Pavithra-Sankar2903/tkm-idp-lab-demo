#!/usr/bin/env bash
# Load secrets into the current shell for Backstage.
# Usage:
#   source ./scripts/load-env.sh
#   source ./scripts/load-env.sh ./scripts/secrets.local.json
#   source ./scripts/load-env.sh --aws nh44/backstage
#
# NEVER commit secrets.local.json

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
  export GRAFANA_TOKEN="$(json_get GRAFANA_TOKEN "$file")"
  export ARGOCD_TOKEN="$(json_get ARGOCD_TOKEN "$file")"
  export AZURE_CLIENT_ID="$(json_get AZURE_CLIENT_ID "$file")"
  export AZURE_CLIENT_SECRET="$(json_get AZURE_CLIENT_SECRET "$file")"
  export AZURE_TENANT_ID="$(json_get AZURE_TENANT_ID "$file")"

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
    export JIRA_TOKEN="$(printf '%s:%s' "$jira_email" "$jira_api" | base64 -w 0 2>/dev/null || printf '%s:%s' "$jira_email" "$jira_api" | base64)"
  elif [[ -n "$jira_basic" ]]; then
    export JIRA_TOKEN="$jira_basic"
  fi

  # Strip trailing slash from JFrog URL (avoids //artifactory 404)
  if [[ -n "${JFROG_URL:-}" ]]; then
    export JFROG_URL="${JFROG_URL%/}"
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

echo "Env loaded (lengths only):"
echo "  GITHUB_TOKEN=${#GITHUB_TOKEN}"
echo "  JIRA_TOKEN=${#JIRA_TOKEN}"
echo "  JFROG_TOKEN=${#JFROG_TOKEN}"
echo "  JFROG_URL=${JFROG_URL:-}"
echo "  AZURE_CLIENT_ID=${#AZURE_CLIENT_ID}"
