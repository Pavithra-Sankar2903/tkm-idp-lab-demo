# PowerShell env loader for Windows localhost
# Usage: . .\scripts\load-env.ps1
#        . .\scripts\load-env.ps1 .\scripts\secrets.local.json

param(
  [string]$SecretsFile = (Join-Path $PSScriptRoot "secrets.local.json")
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path $SecretsFile)) {
  throw "Secrets file not found: $SecretsFile"
}

$json = Get-Content -Raw -Path $SecretsFile | ConvertFrom-Json

function Set-Env([string]$Name, $Value) {
  if ($null -ne $Value -and "$Value" -ne "") {
    Set-Item -Path "Env:$Name" -Value "$Value"
  }
}

Set-Env "GITHUB_TOKEN" $json.GITHUB_TOKEN
Set-Env "JFROG_URL" ($json.JFROG_URL -replace '/$','')
Set-Env "JFROG_TOKEN" $json.JFROG_TOKEN
Set-Env "GRAFANA_URL" (($json.GRAFANA_URL) -replace '/$','')
Set-Env "GRAFANA_TOKEN" $json.GRAFANA_TOKEN
Set-Env "ARGOCD_TOKEN" $json.ARGOCD_TOKEN
Set-Env "ARGOCD_URL" (($json.ARGOCD_URL) -replace '/$','')
Set-Env "AZURE_CLIENT_ID" $json.AZURE_CLIENT_ID
Set-Env "AZURE_CLIENT_SECRET" $json.AZURE_CLIENT_SECRET
Set-Env "AZURE_TENANT_ID" $json.AZURE_TENANT_ID
Set-Env "AUTH_SESSION_SECRET" $json.AUTH_SESSION_SECRET
Set-Env "APP_BASE_URL" (($json.APP_BASE_URL) -replace '/$','')

# Stable session secret for Entra OAuth (do not use empty — breaks cookie sessions)
if (-not $env:AUTH_SESSION_SECRET) {
  $env:AUTH_SESSION_SECRET = "nh44-idp-local-session-secret-change-me"
}

if (-not $env:APP_BASE_URL) {
  $env:APP_BASE_URL = "https://3.7.151.198"
}

# Backstage fails substitution if ARGOCD_URL is unset — keep a sentinel until secrets are filled
if (-not $env:ARGOCD_URL) {
  Write-Warning "ARGOCD_URL is empty in secrets.local.json — Argo CD API calls will fail until you set the real base URL"
  $env:ARGOCD_URL = "https://argocd.invalid"
}

if (-not $env:GRAFANA_URL) {
  Write-Warning "GRAFANA_URL is empty — Grafana cards will fail until you set the real base URL"
  $env:GRAFANA_URL = "https://grafana.invalid"
}

$jiraEmail = $json.JIRA_EMAIL
$jiraApi = $json.JIRA_API_TOKEN
if (-not $jiraApi -and $json.JIRA_TOKEN -like "ATATT*") {
  $jiraApi = $json.JIRA_TOKEN
}

if ($jiraEmail -and $jiraApi) {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes("${jiraEmail}:${jiraApi}")
  $env:JIRA_TOKEN = [Convert]::ToBase64String($bytes)
} elseif ($json.JIRA_BASIC) {
  $env:JIRA_TOKEN = $json.JIRA_BASIC
} elseif ($json.JIRA_TOKEN -and $json.JIRA_TOKEN -notlike "ATATT*") {
  $env:JIRA_TOKEN = $json.JIRA_TOKEN
}

Write-Host "Env loaded (lengths only):"
Write-Host "  GITHUB_TOKEN=$($env:GITHUB_TOKEN.Length)"
Write-Host "  JIRA_TOKEN=$($env:JIRA_TOKEN.Length)"
Write-Host "  JFROG_TOKEN=$($env:JFROG_TOKEN.Length)"
Write-Host "  JFROG_URL=$($env:JFROG_URL)"
Write-Host "  ARGOCD_TOKEN=$($env:ARGOCD_TOKEN.Length)"
Write-Host "  ARGOCD_URL=$($env:ARGOCD_URL)"
Write-Host "  AZURE_CLIENT_ID=$($env:AZURE_CLIENT_ID.Length)"
Write-Host "  AZURE_TENANT_ID=$($env:AZURE_TENANT_ID.Length)"
Write-Host "  AUTH_SESSION_SECRET=$($env:AUTH_SESSION_SECRET.Length)"
Write-Host "  APP_BASE_URL=$($env:APP_BASE_URL)"
