import {
  coreServices,
  createBackendPlugin,
} from '@backstage/backend-plugin-api';
import express from 'express';
import rateLimit from 'express-rate-limit';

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
      },
      async init({ httpRouter, config, logger, httpAuth }) {
        // Express Request types can diverge across duplicate @types/express copies in Docker builds.
        const router: express.Router = express.Router();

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
          await httpAuth.credentials(req as any, {
            allow: ['user', 'service'],
          });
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

        const githubFetch = async (apiPath: string, token: string) => {
          const url = apiPath.startsWith('http')
            ? apiPath
            : `https://api.github.com${apiPath}`;
          return fetch(url, {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'application/vnd.github+json',
              'X-GitHub-Api-Version': '2022-11-28',
              'User-Agent': 'NH44-Backstage-IDP',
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

        // Repo metadata (default branch, etc.)
        router.get('/repos/:owner/:repo', async (req, res) => {
          await requireAuth(req);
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
          await requireAuth(req);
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
          await requireAuth(req);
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
          await requireAuth(req);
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

        // File content by blob SHA — avoids Zscaler blocking URLs with ".git*" paths
        router.get('/repos/:owner/:repo/blobs/:sha', async (req, res) => {
          await requireAuth(req);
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
          'NH44 SCM ready: credentials, repo, contents, tree, blobs endpoints',
        );
      },
    });
  },
});
