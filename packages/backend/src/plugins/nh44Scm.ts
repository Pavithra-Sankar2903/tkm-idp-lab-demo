import {
  coreServices,
  createBackendPlugin,
} from '@backstage/backend-plugin-api';
import express from 'express';

/**
 * Serves GitHub PAT credentials to the frontend ScmAuth API so
 * @backstage-community/plugin-github-actions works with Guest login
 * (no GitHub OAuth app required).
 *
 * Also serves repo tree JSON for the Repository folder browser tab
 * (same token path as Actions — avoids broken /github/api proxy 403).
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
        const router = express.Router();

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

        router.get('/credentials', async (req, res) => {
          await httpAuth.credentials(req, { allow: ['user', 'service'] });

          const token = resolveGithubToken();
          if (!token) {
            res.status(500).json({
              error:
                'GITHUB_TOKEN is not configured on the Backstage backend',
            });
            return;
          }

          res.json({ token });
        });

        router.get('/repos/:owner/:repo/tree', async (req, res) => {
          await httpAuth.credentials(req, { allow: ['user', 'service'] });

          const token = resolveGithubToken();
          if (!token) {
            res.status(500).json({
              error: 'GITHUB_TOKEN is not configured on the Backstage backend',
            });
            return;
          }

          const { owner, repo } = req.params;
          const ref = String(req.query.ref || 'HEAD');
          const url = `https://api.github.com/repos/${encodeURIComponent(
            owner,
          )}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(
            ref,
          )}?recursive=1`;

          try {
            const ghRes = await fetch(url, {
              headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2022-11-28',
                'User-Agent': 'NH44-Backstage-IDP',
              },
            });
            const text = await ghRes.text();
            if (!ghRes.ok) {
              logger.warn(
                `GitHub tree ${owner}/${repo}: ${ghRes.status} ${text.slice(0, 200)}`,
              );
              res.status(ghRes.status).json({
                error: `GitHub API ${ghRes.status}`,
                detail: text.slice(0, 500),
              });
              return;
            }
            res.type('application/json').send(text);
          } catch (err: any) {
            logger.error(`GitHub tree request failed: ${err}`);
            res.status(502).json({
              error: 'Failed to reach GitHub API',
              detail: err?.message || String(err),
            });
          }
        });

        httpRouter.use(router);
        logger.info(
          'NH44 SCM ready: /api/nh44-scm/credentials and /repos/:owner/:repo/tree',
        );
      },
    });
  },
});
