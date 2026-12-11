#!/bin/sh
# Container entrypoint for the Backstage backend image.
set -e

# Jira Cloud Basic auth needs Base64("email:api_token"). A raw API token makes Jira
# treat calls as anonymous and answer 404 "No project could be found with key ...".
# Derive it here so Secrets Manager only needs JIRA_EMAIL + JIRA_API_TOKEN.
jira_api="${JIRA_API_TOKEN:-}"
case "${JIRA_TOKEN:-}" in
  ATATT*) [ -z "$jira_api" ] && jira_api="$JIRA_TOKEN" ;;
esac
if [ -n "${JIRA_EMAIL:-}" ] && [ -n "$jira_api" ]; then
  JIRA_TOKEN="$(printf '%s:%s' "$JIRA_EMAIL" "$jira_api" | base64 | tr -d '\n')"
  export JIRA_TOKEN
fi

exec "$@"
