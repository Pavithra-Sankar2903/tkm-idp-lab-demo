#!/bin/sh
# Container entrypoint for the Backstage backend image.
set -e

# Jira Cloud Basic auth needs Base64("email:api_token"). Anything else makes Jira
# treat calls as anonymous and answer 404 "No project could be found with key ...".
# Accepted inputs (first match wins):
#   JIRA_TOKEN = Base64("email:api_token")   -> used as-is
#   JIRA_TOKEN = "email:api_token" (plain)   -> encoded here
#   JIRA_EMAIL + JIRA_API_TOKEN (or raw ATATT... in JIRA_TOKEN) -> encoded here
jira_token="$(printf '%s' "${JIRA_TOKEN:-}" | tr -d '"\r\n ' | sed 's/^Basic//')"
encode() { printf '%s' "$1" | base64 | tr -d '\n'; }

case "$jira_token" in
  *@*:*)
    jira_token="$(encode "$jira_token")"
    ;;
  ""|ATATT*)
    jira_api="${JIRA_API_TOKEN:-}"
    [ -z "$jira_api" ] && [ -n "$jira_token" ] && jira_api="$jira_token"
    if [ -n "${JIRA_EMAIL:-}" ] && [ -n "$jira_api" ]; then
      jira_token="$(encode "$JIRA_EMAIL:$jira_api")"
    fi
    ;;
esac

if [ -n "$jira_token" ]; then
  JIRA_TOKEN="$jira_token"
  export JIRA_TOKEN
fi

exec "$@"
