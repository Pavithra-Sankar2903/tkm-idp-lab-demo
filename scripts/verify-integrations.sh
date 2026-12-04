#!/usr/bin/env bash
# Smoke-test tokens and Backstage proxy paths. Run after: source ./scripts/load-env.sh
set -euo pipefail

ok=0
fail=0

check() {
  local name="$1"
  local code="$2"
  local expect="$3"
  if [[ "$code" == "$expect" ]]; then
    echo "OK   $name ($code)"
    ok=$((ok + 1))
  else
    echo "FAIL $name (got $code, want $expect)"
    fail=$((fail + 1))
  fi
}

echo "==> Direct upstream checks"

if [[ -n "${GITHUB_TOKEN:-}" ]]; then
  code=$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $GITHUB_TOKEN" https://api.github.com/user)
  check "GitHub /user" "$code" "200"
else
  echo "SKIP GitHub (GITHUB_TOKEN empty)"
fi

if [[ -n "${JFROG_URL:-}" && -n "${JFROG_TOKEN:-}" ]]; then
  code=$(curl -s -o /dev/null -w "%{http_code}" \
    -H "Authorization: Bearer $JFROG_TOKEN" \
    "${JFROG_URL%/}/artifactory/api/system/ping")
  check "JFrog ping" "$code" "200"
else
  echo "SKIP JFrog (JFROG_URL/TOKEN empty)"
fi

if [[ -n "${JIRA_TOKEN:-}" ]]; then
  code=$(curl -s -o /dev/null -w "%{http_code}" \
    -H "Authorization: Basic $JIRA_TOKEN" \
    -H "Accept: application/json" \
    "https://toyotakirloskar.atlassian.net/rest/api/3/myself")
  check "Jira /myself" "$code" "200"
else
  echo "SKIP Jira (JIRA_TOKEN empty)"
fi

echo
echo "==> Backstage backend (if running on :7007)"
code=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:7007/api/catalog/entities || true)
if [[ "$code" == "000" ]]; then
  echo "SKIP backend not listening on 7007"
else
  check "Catalog entities" "$code" "200"
  if [[ -n "${JFROG_TOKEN:-}" ]]; then
    pcode=$(curl -s -o /dev/null -w "%{http_code}" \
      "http://127.0.0.1:7007/api/proxy/jfrog-artifactory/api/artifactory/api/system/ping" || true)
    check "Proxy JFrog ping" "$pcode" "200"
  fi
fi

echo
echo "Passed=$ok Failed=$fail"
[[ "$fail" -eq 0 ]]
