import React from 'react';
import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { EntityContentBlueprint } from '@backstage/plugin-catalog-react/alpha';
import { compatWrapper } from '@backstage/core-compat-api';

/**
 * Entity tab that browses the GitHub repository folder tree
 * (uses github.com/project-slug + proxy /github/api).
 */
export const githubRepoTreeModule = createFrontendModule({
  pluginId: 'app',
  extensions: [
    EntityContentBlueprint.make({
      name: 'github-repo-tree',
      params: {
        path: 'repository',
        title: 'Repository',
        group: 'development',
        loader: async () =>
          import('./GithubRepoTreeContent').then(m =>
            compatWrapper(React.createElement(m.GithubRepoTreeContent)),
          ),
      },
    }),
  ],
});
