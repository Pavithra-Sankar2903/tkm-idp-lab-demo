import React from 'react';
import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { EntityContentBlueprint } from '@backstage/plugin-catalog-react/alpha';
import { compatWrapper } from '@backstage/core-compat-api';

/**
 * Replaces Roadie ArgoCdPage Router (which renders History only and returns
 * null when the API returns []). Shows overview + history and a clear warning
 * when ARGOCD_URL is missing.
 */
export const argoCdFixModule = createFrontendModule({
  pluginId: 'argocd',
  extensions: [
    EntityContentBlueprint.make({
      name: 'ArgoCdPage',
      params: {
        path: 'argocd',
        title: 'ArgoCD',
        loader: () =>
          import('./ArgoCdEntityContent').then(m =>
            compatWrapper(React.createElement(m.ArgoCdEntityContent)),
          ),
      },
    }),
  ],
});
