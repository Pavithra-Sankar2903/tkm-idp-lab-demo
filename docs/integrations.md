# Integrations

| Plugin | Entity tab / feature | Required secrets |
|--------|----------------------|------------------|
| GitHub + Actions | View Source, CI tab | `GITHUB_TOKEN` |
| Jira | Jira tab | `JIRA_EMAIL`, `JIRA_API_TOKEN` |
| Confluence | Search (Confluence results) | same Atlassian token |
| JFrog | JFrog Artifactory tab | `JFROG_URL`, `JFROG_TOKEN` |
| Argo CD | Argo CD tab | `ARGOCD_URL`, `ARGOCD_TOKEN` |
| TechDocs | Docs / View TechDocs | local builder |
| CodeQL | CodeQL tab (Security Insights) | `GITHUB_TOKEN` with code scanning / `security_events` read |
| Grafana | Overview dashboards + alerts | `GRAFANA_URL`, `GRAFANA_TOKEN` |
| Microsoft Entra | Sign-in | `AZURE_*`, `AUTH_SESSION_SECRET` |
