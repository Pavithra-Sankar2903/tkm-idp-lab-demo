import {
  ApiBlueprint,
  createFrontendModule,
  discoveryApiRef,
  fetchApiRef,
} from '@backstage/frontend-plugin-api';
import { scmAuthApiRef } from '@backstage/integration-react';

/**
 * ScmAuth backed by backend /api/nh44-scm/credentials (GITHUB_TOKEN).
 * Enables GitHub Actions plugin without a GitHub OAuth App / user login.
 */
const scmAuthApi = ApiBlueprint.make({
  name: 'nh44-github-pat',
  params: (defineParams) =>
    defineParams({
      api: scmAuthApiRef,
      deps: {
        discoveryApi: discoveryApiRef,
        fetchApi: fetchApiRef,
      },
      factory: ({ discoveryApi, fetchApi }) => ({
        async getCredentials() {
          const baseUrl = await discoveryApi.getBaseUrl('nh44-scm');
          const response = await fetchApi.fetch(`${baseUrl}/credentials`);
          if (!response.ok) {
            const body = await response.text();
            throw new Error(
              `Failed to load GitHub credentials for Actions (${response.status}): ${body}`,
            );
          }
          const data = (await response.json()) as { token?: string };
          if (!data.token) {
            throw new Error('GitHub credentials response missing token');
          }
          return {
            token: data.token,
            headers: { Authorization: `Bearer ${data.token}` },
          };
        },
      }),
    }),
});

export const scmAuthModule = createFrontendModule({
  pluginId: 'app',
  extensions: [scmAuthApi],
});
