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
 * Token stays on the backend; only authenticated Backstage users (incl. Guest)
 * can call this endpoint.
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

        router.get('/credentials', async (req, res) => {
          // Require a Backstage user/service credential (Guest JWT is fine)
          await httpAuth.credentials(req, { allow: ['user', 'service'] });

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

          if (!token) {
            res.status(500).json({
              error:
                'GITHUB_TOKEN is not configured on the Backstage backend',
            });
            return;
          }

          res.json({ token });
        });

        httpRouter.use(router);
        logger.info(
          'NH44 SCM credentials endpoint ready at /api/nh44-scm/credentials',
        );
      },
    });
  },
});
