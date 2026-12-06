import React from 'react';
import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { EntityContentBlueprint } from '@backstage/plugin-catalog-react/alpha';
import { compatWrapper } from '@backstage/core-compat-api';
import { EntitySecurityInsightsContent } from '@roadiehq/backstage-plugin-security-insights';

/**
 * CodeQL / GitHub code scanning alerts on the entity page.
 * Needs github.com/project-slug + GITHUB_TOKEN with code scanning read.
 */
export const securityInsightsModule = createFrontendModule({
  pluginId: 'app',
  extensions: [
    EntityContentBlueprint.make({
      name: 'security-insights',
      params: {
        path: 'security-insights',
        title: 'CodeQL',
        group: 'development',
        loader: async () =>
          compatWrapper(React.createElement(EntitySecurityInsightsContent)),
      },
    }),
  ],
});
