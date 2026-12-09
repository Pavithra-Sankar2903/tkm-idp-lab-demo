# Docker image pipeline (this Backstage repo only)

Use **this repository** as the application codebase for building the image.
Do not depend on `gear-shift-build` or any other repo for Dockerfile/context.

## Build commands

From the **repository root**:

```bash
yarn build-image
# or
bash scripts/build-image.sh
# or
docker build -f Dockerfile -t nh44-backstage .
```

GitHub Actions: `.github/workflows/docker-build.yml` runs the same build on push/PR to `main`.

## Files that MUST be present in GitHub

| Path | Why |
|------|-----|
| `Dockerfile` | Multi-stage image build (repo-root context) |
| `.dockerignore` | Keeps context small; must **not** exclude `packages/`, `.yarn/releases`, configs |
| `package.json` | Workspace root + `build-image` script |
| `yarn.lock` | Immutable install |
| `.yarnrc.yml` | Yarn Berry config |
| `.yarn/releases/` | Checked-in Yarn binary |
| `backstage.json` | Backstage app metadata |
| `app-config.yaml` | Runtime config |
| `app-config.production.yaml` | Production config overlay |
| `packages/` | `app` + `backend` (and others) |
| `packages/backend/package.json` | Backend package |
| `plugins/` | May be empty except README; directory must exist |
| `examples/` | Catalog examples copied into the image |
| `scripts/build-image.sh` | Always uses repo-root Docker context |
| `scripts/verify-docker-context.sh` | CI preflight check |
| `.github/workflows/docker-build.yml` | Pipeline in this repo |

## Secrets (runtime, not baked into the image)

Provide at deploy/runtime (env / K8s secret / AWS SM), **not** in git:

- `GITHUB_TOKEN`
- `JIRA_EMAIL` / `JIRA_API_TOKEN` (and derived `JIRA_TOKEN`)
- `GRAFANA_URL` / `GRAFANA_TOKEN`
- `ARGOCD_URL` / `ARGOCD_TOKEN`
- `JFROG_URL` / `JFROG_TOKEN`
- `AZURE_CLIENT_ID` / `AZURE_CLIENT_SECRET` / `AZURE_TENANT_ID`
- `AUTH_SESSION_SECRET`

## Common failures

| Error | Meaning | Fix |
|-------|---------|-----|
| `/.yarn` / `/packages` / `/yarn.lock` not found | Docker context is not repo root | Keep **only** root `Dockerfile` (no `packages/backend/Dockerfile`). Gear-shift treats `packages/backend` as a service and builds with that tiny context. |
| `/examples` not found | Old Dockerfile copied from host | Use current multi-stage Dockerfile (copies from build stage) |
| `EACCES ... node_modules` | Permissions in build stage | Current Dockerfile runs `chown -R node:node /app` before `yarn install` |
| `bundle.tar.gz` not found | Using old host-build Dockerfile without pre-build | Use root multi-stage `Dockerfile` only |

## If this code lives as `nh44-backstage-idp`

Push/mirror **this** tree (including the table above) to that GitHub repo and enable Actions there. The pipeline does not need any other repository.
