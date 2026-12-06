import React from 'react';
import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { EntityContentBlueprint } from '@backstage/plugin-catalog-react/alpha';
import { compatWrapper } from '@backstage/core-compat-api';
import { GithubRepoTreeContent } from './GithubRepoTreeContent';

/**
 * Entity tab that browses the GitHub repository folder tree
 * (uses github.com/project-slug + proxy /github/api).
 *
 * Static import (not dynamic) avoids ChunkLoadError after yarn restart.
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
          compatWrapper(React.createElement(GithubRepoTreeContent)),
      },
    }),
  ],
});
