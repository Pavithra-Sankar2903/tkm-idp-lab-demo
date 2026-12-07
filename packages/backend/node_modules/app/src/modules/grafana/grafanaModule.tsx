import React from 'react';
import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { EntityContentBlueprint } from '@backstage/plugin-catalog-react/alpha';
import { compatWrapper } from '@backstage/core-compat-api';
import { GrafanaDashboardContent } from './GrafanaDashboardContent';

/**
 * Entity tab that embeds Grafana dashboard panels in-app via the
 * Grafana render API (Grafana Cloud blocks iframes with frame-ancestors none).
 */
export const grafanaDashboardModule = createFrontendModule({
  pluginId: 'app',
  extensions: [
    EntityContentBlueprint.make({
      name: 'grafana-dashboard',
      params: {
        path: 'grafana',
        title: 'Grafana',
        group: 'observability',
        loader: async () =>
          compatWrapper(React.createElement(GrafanaDashboardContent)),
      },
    }),
  ],
});
