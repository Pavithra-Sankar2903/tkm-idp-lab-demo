# Verify GitHub org access + which repos already have catalog-info.yaml
param(
  [string]$Org = "tkm-main-org"
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "load-env.ps1")

Write-Host "==> Org"
curl.exe -s -H "Authorization: Bearer $env:GITHUB_TOKEN" -H "Accept: application/vnd.github+json" `
  "https://api.github.com/orgs/$Org" | Select-String -Pattern '"login"|"name"|"public_repos"|"total_private_repos"'

Write-Host "`n==> Repos with catalog-info.yaml (code search)"
curl.exe -s -H "Authorization: Bearer $env:GITHUB_TOKEN" -H "Accept: application/vnd.github+json" `
  "https://api.github.com/search/code?q=filename:catalog-info.yaml+org:$Org+path:/"

Write-Host "`n==> Tip: add examples/catalog-info.github.template.yaml to each repo root as catalog-info.yaml"
