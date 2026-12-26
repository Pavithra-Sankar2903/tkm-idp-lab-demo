import {
  coreServices,
  createBackendPlugin,
} from '@backstage/backend-plugin-api';
import { catalogServiceRef } from '@backstage/plugin-catalog-node';
import express from 'express';
import rateLimit from 'express-rate-limit';
import {
  assertCanAccessRepo,
  assertIsNh44Admin,
  RepoAccessError,
} from '../permissions/repoAccess';
import { isNh44Admin } from '../permissions/roles';

/** GitHub repository names: letters, digits, dot, dash, underscore. */
const REPO_NAME_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * GitHub PAT for Actions (credentials) + Repository browser (contents/tree).
 */
export const nh44ScmPlugin = createBackendPlugin({
  pluginId: 'nh44-scm',
  register(env) {
    env.registerInit({
      deps: {
        httpRouter: coreServices.httpRouter,
        config: coreServices.rootConfig,
        logger: coreServices.logger,
        httpAuth: coreServices.httpAuth,
        userInfo: coreServices.userInfo,
        catalog: catalogServiceRef,
      },
      async init({ httpRouter, config, logger, httpAuth, userInfo, catalog }) {
        // Express Request types can diverge across duplicate @types/express copies in Docker builds.
        const router: express.Router = express.Router();
        router.use(express.json({ limit: '200kb' }));

        // CodeQL js/missing-rate-limiting — cap expensive GitHub API proxy traffic
        const limiter = rateLimit({
          windowMs: 15 * 60 * 1000, // 15 minutes
          max: 300, // enough for normal repo browsing; blocks DoS bursts
          standardHeaders: true,
          legacyHeaders: false,
          message: {
            error: 'Too many requests',
            detail: 'Rate limit exceeded for nh44-scm. Try again later.',
          },
        });
        router.use(limiter);

        const requireAuth = async (req: express.Request) => {
          // Cast avoids duplicate @types/express Request incompatibilities in CI/Docker
          return httpAuth.credentials(req as any, {
            allow: ['user'],
          });
        };

        const sendAccessError = (
          res: express.Response,
          err: unknown,
        ): boolean => {
          if (err instanceof RepoAccessError) {
            res.status(err.status).json({ error: err.message });
            return true;
          }
          return false;
        };

        const requireRepoAccess = async (
          req: express.Request,
          res: express.Response,
        ) => {
          const credentials = await requireAuth(req);
          try {
            await assertCanAccessRepo({
              owner: String(req.params.owner),
              repo: String(req.params.repo),
              credentials,
              userInfo,
              catalog,
            });
            return credentials;
          } catch (err) {
            if (sendAccessError(res, err)) {
              return undefined;
            }
            throw err;
          }
        };

        const resolveGithubToken = () => {
          let token =
            process.env.GITHUB_TOKEN ||
            process.env.GITHUB_ACCESS_TOKEN ||
            '';

          if (!token) {
            try {
              const integrations = config.getOptionalConfigArray(
                'integrations.github',
              );
              token = integrations?.[0]?.getOptionalString('token') ?? '';
            } catch {
              token = '';
            }
          }
          return token.trim();
        };

        const sanitizeGithubDetail = (text: string) => {
          const trimmed = text.trim();
          if (
            trimmed.startsWith('<!') ||
            /zscaler/i.test(trimmed) ||
            /<html[\s>]/i.test(trimmed)
          ) {
            return 'Blocked by network proxy (Zscaler). Use tree/blob APIs instead of path-based contents for .git* folders.';
          }
          return trimmed.slice(0, 500);
        };

        const githubFetch = async (
          apiPath: string,
          token: string,
          init?: RequestInit,
        ) => {
          const url = apiPath.startsWith('http')
            ? apiPath
            : `https://api.github.com${apiPath}`;
          return fetch(url, {
            ...init,
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'application/vnd.github+json',
              'X-GitHub-Api-Version': '2022-11-28',
              'User-Agent': 'NH44-Backstage-IDP',
              ...(init?.headers || {}),
            },
          });
        };

        router.get('/credentials', async (req, res) => {
          await requireAuth(req);
          const token = resolveGithubToken();
          if (!token) {
            res.status(500).json({
              error: 'GITHUB_TOKEN is not configured on the Backstage backend',
            });
            return;
          }
          res.json({ token });
        });

        // Single source of truth for "may this user onboard / delete apps".
        router.get('/access', async (req, res) => {
          const credentials = await requireAuth(req);
          const info = await userInfo.getUserInfo(credentials);
          res.json({
            isAdmin: isNh44Admin(info),
            userEntityRef: info.userEntityRef,
          });
        });

        // Onboarding only works inside the configured GitHub organization.
        const allowedOrg = (
          config.getOptionalString(
            'catalog.providers.github.tkmMainOrg.organization',
          ) || 'tkm-main-org'
        ).toLowerCase();

        const requireAdminForOrg = async (
          req: express.Request,
          res: express.Response,
        ): Promise<boolean> => {
          const credentials = await requireAuth(req);
          try {
            await assertIsNh44Admin({ credentials, userInfo });
          } catch (err) {
            if (sendAccessError(res, err)) {
              return false;
            }
            throw err;
          }
          if (String(req.params.org).toLowerCase() !== allowedOrg) {
            res.status(400).json({
              error: `Only the ${allowedOrg} organization can be onboarded.`,
            });
            return false;
          }
          if (!resolveGithubToken()) {
            res.status(500).json({ error: 'GITHUB_TOKEN is not configured' });
            return false;
          }
          return true;
        };

        // Repositories in the organization, for the bulk "GitHub organization" card.
        router.get('/orgs/:org/repos', async (req, res) => {
          if (!(await requireAdminForOrg(req, res))) {
            return;
          }
          const token = resolveGithubToken();
          try {
            const repos: Array<Record<string, unknown>> = [];
            for (let page = 1; page <= 10; page += 1) {
              const ghRes = await githubFetch(
                `/orgs/${encodeURIComponent(
                  String(req.params.org),
                )}/repos?type=all&sort=full_name&per_page=100&page=${page}`,
                token,
              );
              const text = await ghRes.text();
              if (!ghRes.ok) {
                res.status(ghRes.status).json({
                  error: `GitHub API ${ghRes.status}`,
                  detail: sanitizeGithubDetail(text),
                });
                return;
              }
              const batch = JSON.parse(text) as Array<any>;
              repos.push(
                ...batch.map(repo => ({
                  name: repo.name,
                  description: repo.description || '',
                  defaultBranch: repo.default_branch,
                  archived: Boolean(repo.archived),
                  private: Boolean(repo.private),
                  url: repo.html_url,
                })),
              );
              if (batch.length < 100) {
                break;
              }
            }
            res.json({ repos });
          } catch (err: any) {
            res.status(502).json({
              error: 'Failed to list organization repositories',
              detail: err?.message || String(err),
            });
          }
        });

        // New empty repository (with a README so the default branch exists).
        router.post('/orgs/:org/repos', async (req, res) => {
          if (!(await requireAdminForOrg(req, res))) {
            return;
          }
          const token = resolveGithubToken();
          const name = String(req.body?.name || '').trim();
          if (!REPO_NAME_PATTERN.test(name)) {
            res.status(400).json({
              error:
                'Repository name may contain letters, digits, ".", "-" and "_" only.',
            });
            return;
          }
          try {
            const ghRes = await githubFetch(
              `/orgs/${encodeURIComponent(String(req.params.org))}/repos`,
              token,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name,
                  description: String(req.body?.description || '').slice(0, 350),
                  private: req.body?.private !== false,
                  auto_init: true,
                }),
              },
            );
            const text = await ghRes.text();
            if (!ghRes.ok) {
              let detail = sanitizeGithubDetail(text);
              try {
                const parsed = JSON.parse(text);
                detail =
                  parsed?.errors?.[0]?.message || parsed?.message || detail;
              } catch {
                // keep sanitized text
              }
              res.status(ghRes.status).json({
                error: `GitHub API ${ghRes.status}`,
                detail,
              });
              return;
            }
            const repo = JSON.parse(text);
            logger.info(`Created repository ${repo.full_name}`);
            res.status(201).json({
              name: repo.name,
              url: repo.html_url,
              defaultBranch: repo.default_branch,
            });
          } catch (err: any) {
            res.status(502).json({
              error: 'Failed to create repository',
              detail: err?.message || String(err),
            });
          }
        });

        // Repo metadata (default branch, etc.)
        router.get('/repos/:owner/:repo', async (req, res) => {
          if (!(await requireRepoAccess(req, res))) {
            return;
          }
          const token = resolveGithubToken();
          if (!token) {
            res.status(500).json({ error: 'GITHUB_TOKEN is not configured' });
            return;
          }
          const { owner, repo } = req.params;
          const ghRes = await githubFetch(
            `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
            token,
          );
          const text = await ghRes.text();
          if (!ghRes.ok) {
            res.status(ghRes.status).json({
              error: `GitHub API ${ghRes.status}`,
              detail: text.slice(0, 500),
            });
            return;
          }
          res.type('application/json').send(text);
        });

        // All branches for the configured repo
        router.get('/repos/:owner/:repo/branches', async (req, res) => {
          if (!(await requireRepoAccess(req, res))) {
            return;
          }
          const token = resolveGithubToken();
          if (!token) {
            res.status(500).json({ error: 'GITHUB_TOKEN is not configured' });
            return;
          }
          const { owner, repo } = req.params;
          const perPage = Math.min(
            Number(req.query.per_page) || 100,
            100,
          );
          try {
            const names: string[] = [];
            let page = 1;
            for (;;) {
              const ghRes = await githubFetch(
                `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
                  repo,
                )}/branches?per_page=${perPage}&page=${page}`,
                token,
              );
              const text = await ghRes.text();
              if (!ghRes.ok) {
                res.status(ghRes.status).json({
                  error: `GitHub API ${ghRes.status}`,
                  detail: text.slice(0, 500),
                });
                return;
              }
              const batch = JSON.parse(text) as Array<{ name: string }>;
              names.push(...batch.map(b => b.name));
              if (batch.length < perPage) {
                break;
              }
              page += 1;
              if (page > 20) {
                break;
              }
            }
            res.json({ branches: names });
          } catch (err: any) {
            res.status(502).json({
              error: 'Failed to list branches',
              detail: err?.message || String(err),
            });
          }
        });

        // Folder listing like GitHub UI (contents API)
        router.get('/repos/:owner/:repo/contents', async (req, res) => {
          if (!(await requireRepoAccess(req, res))) {
            return;
          }
          const token = resolveGithubToken();
          if (!token) {
            res.status(500).json({ error: 'GITHUB_TOKEN is not configured' });
            return;
          }
          const { owner, repo } = req.params;
          const path = String(req.query.path || '').replace(/^\/+/, '');
          const ref = String(req.query.ref || 'HEAD');
          const apiPath = path
            ? `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
                repo,
              )}/contents/${path
                .split('/')
                .map(encodeURIComponent)
                .join('/')}?ref=${encodeURIComponent(ref)}`
            : `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
                repo,
              )}/contents?ref=${encodeURIComponent(ref)}`;

          try {
            const ghRes = await githubFetch(apiPath, token);
            const text = await ghRes.text();
            if (!ghRes.ok) {
              logger.warn(
                `GitHub contents ${owner}/${repo}/${path}: ${ghRes.status}`,
              );
              res.status(ghRes.status).json({
                error: `GitHub API ${ghRes.status}`,
                detail: sanitizeGithubDetail(text),
              });
              return;
            }
            res.type('application/json').send(text);
          } catch (err: any) {
            res.status(502).json({
              error: 'Failed to reach GitHub API',
              detail: err?.message || String(err),
            });
          }
        });

        // Keep recursive tree for large navigations / fallback
        router.get('/repos/:owner/:repo/tree', async (req, res) => {
          if (!(await requireRepoAccess(req, res))) {
            return;
          }
          const token = resolveGithubToken();
          if (!token) {
            res.status(500).json({ error: 'GITHUB_TOKEN is not configured' });
            return;
          }
          const { owner, repo } = req.params;
          const ref = String(req.query.ref || 'HEAD');
          const url = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
            repo,
          )}/git/trees/${encodeURIComponent(ref)}?recursive=1`;
          try {
            const ghRes = await githubFetch(url, token);
            const text = await ghRes.text();
            if (!ghRes.ok) {
              res.status(ghRes.status).json({
                error: `GitHub API ${ghRes.status}`,
                detail: sanitizeGithubDetail(text),
              });
              return;
            }
            res.type('application/json').send(text);
          } catch (err: any) {
            res.status(502).json({
              error: 'Failed to reach GitHub API',
              detail: err?.message || String(err),
            });
          }
        });

        /**
         * Create/update catalog-info.yaml on a new branch and open a GitHub PR.
         * Body: { content, baseBranch?, title?, body?, commitMessage? }
         */
        router.post(
          '/repos/:owner/:repo/catalog-info/pr',
          async (req, res) => {
            const credentials = await requireAuth(req);
            try {
              await assertIsNh44Admin({ credentials, userInfo });
            } catch (err) {
              if (sendAccessError(res, err)) {
                return;
              }
              throw err;
            }
            const token = resolveGithubToken();
            if (!token) {
              res.status(500).json({ error: 'GITHUB_TOKEN is not configured' });
              return;
            }

            const { owner, repo } = req.params;
            const content = String(req.body?.content || '');
            if (!content.trim() || !content.includes('kind: Component')) {
              res.status(400).json({
                error: 'content must be a catalog-info.yaml Component document',
              });
              return;
            }

            const baseBranch =
              String(req.body?.baseBranch || '').trim() || 'main';
            const branchName = `backstage/catalog-info-${Date.now()}`;
            const commitMessage =
              String(req.body?.commitMessage || '').trim() ||
              'Add catalog-info.yaml for Backstage';
            const prTitle =
              String(req.body?.title || '').trim() ||
              'Add Backstage catalog-info.yaml';
            const prBody =
              String(req.body?.body || '').trim() ||
              'Adds catalog-info.yaml so this service appears in the NH44 Applications catalog.';

            const ghJson = async (
              apiPath: string,
              init?: RequestInit,
            ): Promise<{
              ok: boolean;
              status: number;
              data: any;
              text: string;
            }> => {
              const method = init?.method || 'GET';
              const url = apiPath.startsWith('http')
                ? apiPath
                : `https://api.github.com${apiPath}`;
              const typedRes = await fetch(url, {
                ...init,
                method,
                headers: {
                  Authorization: `Bearer ${token}`,
                  Accept: 'application/vnd.github+json',
                  'X-GitHub-Api-Version': '2022-11-28',
                  'User-Agent': 'NH44-Backstage-IDP',
                  ...(method !== 'GET'
                    ? { 'Content-Type': 'application/json' }
                    : {}),
                  ...(init?.headers || {}),
                },
              });
              const text = await typedRes.text();
              let data: any = null;
              try {
                data = JSON.parse(text);
              } catch {
                data = null;
              }
              return {
                ok: typedRes.ok,
                status: typedRes.status,
                data,
                text,
              };
            };

            try {
              // Brand-new repositories have nothing to review, so commit straight
              // to the base branch instead of opening a pull request.
              if (req.body?.directCommit === true) {
                const contentsPath = `/repos/${encodeURIComponent(
                  owner,
                )}/${encodeURIComponent(repo)}/contents/catalog-info.yaml`;
                const current = await ghJson(
                  `${contentsPath}?ref=${encodeURIComponent(baseBranch)}`,
                );
                const directBody: Record<string, string> = {
                  message: commitMessage,
                  content: Buffer.from(content, 'utf8').toString('base64'),
                  branch: baseBranch,
                };
                if (current.ok && current.data?.sha) {
                  directBody.sha = String(current.data.sha);
                }
                const direct = await ghJson(contentsPath, {
                  method: 'PUT',
                  body: JSON.stringify(directBody),
                });
                if (!direct.ok) {
                  res.status(direct.status).json({
                    error: 'Failed to commit catalog-info.yaml',
                    detail: sanitizeGithubDetail(direct.text),
                  });
                  return;
                }
                logger.info(
                  `Committed catalog-info.yaml to ${owner}/${repo}@${baseBranch}`,
                );
                res.status(201).json({
                  committed: true,
                  branch: baseBranch,
                  updatedExisting: Boolean(directBody.sha),
                });
                return;
              }

              const ref = await ghJson(
                `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
                  repo,
                )}/git/ref/heads/${encodeURIComponent(baseBranch)}`,
              );
              if (!ref.ok) {
                res.status(ref.status).json({
                  error: `Cannot read base branch "${baseBranch}"`,
                  detail: sanitizeGithubDetail(ref.text),
                });
                return;
              }
              const baseSha = ref.data?.object?.sha as string;
              if (!baseSha) {
                res.status(502).json({ error: 'Base branch SHA missing' });
                return;
              }

              const newRef = await ghJson(
                `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
                  repo,
                )}/git/refs`,
                {
                  method: 'POST',
                  body: JSON.stringify({
                    ref: `refs/heads/${branchName}`,
                    sha: baseSha,
                  }),
                },
              );
              if (!newRef.ok) {
                res.status(newRef.status).json({
                  error: 'Failed to create branch',
                  detail: sanitizeGithubDetail(newRef.text),
                });
                return;
              }

              // If catalog-info.yaml already exists on base, include sha to update
              const existing = await ghJson(
                `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
                  repo,
                )}/contents/catalog-info.yaml?ref=${encodeURIComponent(
                  baseBranch,
                )}`,
              );
              const existingSha =
                existing.ok && existing.data?.sha
                  ? String(existing.data.sha)
                  : undefined;

              const putBody: Record<string, string> = {
                message: commitMessage,
                content: Buffer.from(content, 'utf8').toString('base64'),
                branch: branchName,
              };
              if (existingSha) {
                putBody.sha = existingSha;
              }

              const put = await ghJson(
                `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
                  repo,
                )}/contents/catalog-info.yaml`,
                {
                  method: 'PUT',
                  body: JSON.stringify(putBody),
                },
              );
              if (!put.ok) {
                res.status(put.status).json({
                  error: 'Failed to write catalog-info.yaml',
                  detail: sanitizeGithubDetail(put.text),
                });
                return;
              }

              const pull = await ghJson(
                `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
                  repo,
                )}/pulls`,
                {
                  method: 'POST',
                  body: JSON.stringify({
                    title: prTitle,
                    head: branchName,
                    base: baseBranch,
                    body: prBody,
                  }),
                },
              );
              if (!pull.ok) {
                res.status(pull.status).json({
                  error: 'File committed but failed to open PR',
                  detail: sanitizeGithubDetail(pull.text),
                  branch: branchName,
                });
                return;
              }

              logger.info(
                `Opened catalog-info PR for ${owner}/${repo}: ${pull.data?.html_url}`,
              );
              res.status(201).json({
                prUrl: pull.data?.html_url,
                prNumber: pull.data?.number,
                branch: branchName,
                updatedExisting: Boolean(existingSha),
              });
            } catch (err: any) {
              res.status(502).json({
                error: 'Failed to create catalog-info PR',
                detail: err?.message || String(err),
              });
            }
          },
        );

        /**
         * Remove catalog-info.yaml from the branch so a deleted application is
         * not imported again by the GitHub catalog provider.
         */
        router.delete('/repos/:owner/:repo/catalog-info', async (req, res) => {
          const credentials = await requireAuth(req);
          try {
            await assertIsNh44Admin({ credentials, userInfo });
          } catch (err) {
            if (sendAccessError(res, err)) {
              return;
            }
            throw err;
          }
          const token = resolveGithubToken();
          if (!token) {
            res.status(500).json({ error: 'GITHUB_TOKEN is not configured' });
            return;
          }
          const { owner, repo } = req.params;
          const branch = String(req.query.ref || '').trim() || 'main';
          const contentsPath = `/repos/${encodeURIComponent(
            owner,
          )}/${encodeURIComponent(repo)}/contents/catalog-info.yaml`;
          try {
            const current = await githubFetch(
              `${contentsPath}?ref=${encodeURIComponent(branch)}`,
              token,
            );
            if (current.status === 404) {
              res.json({ deleted: false, detail: 'catalog-info.yaml not found.' });
              return;
            }
            const currentText = await current.text();
            if (!current.ok) {
              res.status(current.status).json({
                error: `GitHub API ${current.status}`,
                detail: sanitizeGithubDetail(currentText),
              });
              return;
            }
            const removed = await githubFetch(contentsPath, token, {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                message: 'Remove catalog-info.yaml (application deleted in Backstage)',
                sha: JSON.parse(currentText).sha,
                branch,
              }),
            });
            const removedText = await removed.text();
            if (!removed.ok) {
              res.status(removed.status).json({
                error: 'Failed to delete catalog-info.yaml',
                detail: sanitizeGithubDetail(removedText),
              });
              return;
            }
            logger.info(`Deleted catalog-info.yaml from ${owner}/${repo}@${branch}`);
            res.json({ deleted: true });
          } catch (err: any) {
            res.status(502).json({
              error: 'Failed to delete catalog-info.yaml',
              detail: err?.message || String(err),
            });
          }
        });

        // File content by blob SHA — avoids Zscaler blocking URLs with ".git*" paths
        router.get('/repos/:owner/:repo/blobs/:sha', async (req, res) => {
          if (!(await requireRepoAccess(req, res))) {
            return;
          }
          const token = resolveGithubToken();
          if (!token) {
            res.status(500).json({ error: 'GITHUB_TOKEN is not configured' });
            return;
          }
          const { owner, repo, sha } = req.params;
          if (!/^[0-9a-f]{7,64}$/i.test(sha)) {
            res.status(400).json({ error: 'Invalid blob sha' });
            return;
          }
          const url = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
            repo,
          )}/git/blobs/${encodeURIComponent(sha)}`;
          try {
            const ghRes = await githubFetch(url, token);
            const text = await ghRes.text();
            if (!ghRes.ok) {
              logger.warn(
                `GitHub blob ${owner}/${repo}/${sha}: ${ghRes.status}`,
              );
              res.status(ghRes.status).json({
                error: `GitHub API ${ghRes.status}`,
                detail: sanitizeGithubDetail(text),
              });
              return;
            }
            res.type('application/json').send(text);
          } catch (err: any) {
            res.status(502).json({
              error: 'Failed to reach GitHub API',
              detail: err?.message || String(err),
            });
          }
        });

        httpRouter.use(router as any);
        logger.info(
          'NH44 SCM ready: credentials, repo, contents, tree, blobs, catalog-info PR',
        );
      },
    });
  },
});
