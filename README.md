# nh44-idp-ec2

Backstage IDP scaffold for Toyota Kirloskar Motor (NH44), ready for EC2 + nginx HTTPS + Microsoft Entra ID.

## Security (read first)

If any real tokens were pasted into chat or tickets, **rotate them now** in GitHub, Atlassian, JFrog, Grafana, Argo CD, and Azure.  
This repo only stores **placeholders**. Put real values in:

- AWS Secrets Manager, or
- `scripts/secrets.local.json` (gitignored)

## Prerequisites

- Node **24.15+** (template engines field) or matching Backstage-supported LTS
- Yarn 4 (repo includes `.yarn/releases`)
- AWS CLI if loading from Secrets Manager

## Quick start (EC2)

```bash
cd nh44-idp-ec2
bash scripts/bootstrap.sh

# Option A — local secrets file
cp scripts/secrets.example.json scripts/secrets.local.json
# edit secrets.local.json with ROTATED values
source ./scripts/load-env.sh ./scripts/secrets.local.json

# Option B — AWS Secrets Manager
source ./scripts/load-env.sh --aws nh44/backstage

bash scripts/verify-integrations.sh
bash scripts/start.sh
```

### HTTPS + Entra (EC2)

```bash
# 1) Put certs at e.g. /etc/nginx/ssl/nh44-idp/{fullchain.pem,privkey.pem}
sudo bash scripts/enable-https.sh 3.7.151.198 /etc/nginx/ssl/nh44-idp

# 2) secrets must include APP_BASE_URL=https://3.7.151.198 (or your DNS)
#    plus AZURE_CLIENT_ID / AZURE_CLIENT_SECRET / AZURE_TENANT_ID / AUTH_SESSION_SECRET

# 3) Entra App Registration → Web redirect URI (exact):
#    https://3.7.151.198/api/auth/microsoft/handler/frame

source ./scripts/load-env.sh --aws nh44/backstage
bash scripts/start.sh
```

Open **`https://…/`** → **Microsoft Entra ID** → Catalog → **nh44-idp**.

## Scripts

| Script | Purpose |
|--------|---------|
| `scripts/bootstrap.sh` | `yarn install` + install plugins |
| `scripts/install-plugins.sh` | JFrog, GitHub Actions, Jira, GitHub catalog module |
| `scripts/load-env.sh` | Export secrets from JSON or AWS SM |
| `scripts/verify-integrations.sh` | Curl GitHub / JFrog / Jira / proxy |
| `scripts/start.sh` | Load env + `yarn start` |

## Plugins included (config + wiring)

| Plugin | Config | UI wiring |
|--------|--------|-----------|
| GitHub catalog / SCM | `integrations.github` + `catalog.providers.github` | View Source via annotations |
| JFrog Artifactory | `proxy` + `jfrogArtifactory` | Entity **JFrog** tab |
| Jira | `proxy` + `jira` | Entity **Jira** tab + overview card |
| Confluence | `confluence` + search collator | **Search** Confluence results |
| GitHub Actions | package + ScmAuth | Entity **CI** tab (Overview cards off) |
| Argo CD | `argocd` + backend | Entity **Argo CD** tab |
| TechDocs | `techdocs` + `docs/` | View TechDocs |
| CodeQL / Security Insights | entity tab + `.github/workflows/codeql.yml` | Entity **CodeQL** tab (alerts); workflow on push/schedule — no PR gate |
| Grafana | `proxy` + `grafana` | Overview dashboards + alerts cards |
| Guest + Entra | `auth.providers` | Guest + Microsoft sign-in |

## Secrets JSON shape

See `scripts/secrets.example.json`.

For Jira Cloud, prefer:

```json
{
  "JIRA_EMAIL": "you@company.com",
  "JIRA_API_TOKEN": "ATATT..."
}
```

`load-env.sh` builds Base64 `email:token` into `JIRA_TOKEN`.

`JFROG_URL` must be `https://toyotakirloskarmotor.jfrog.io` **without** trailing slash.

## Docker image (this repo only)

No dependency on `gear-shift-build`. Build from **repo root**:

```bash
yarn verify:docker   # checks required files are present
yarn build-image     # docker build -f Dockerfile .
```

GitHub Actions: `.github/workflows/docker-build.yml`

Full checklist of paths that must exist on GitHub: [`docs/docker-pipeline.md`](docs/docker-pipeline.md).

## Entity annotations

`examples/entities.yaml` and `catalog-info.yaml` include:

- `github.com/project-slug`
- `jira/project-key: NH44IDP`
- `jfrog-artifactory/image-name: nh44-idp` (change to your real image name)
