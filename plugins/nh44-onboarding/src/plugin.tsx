import React from 'react';
import {
  createFrontendPlugin,
  PageBlueprint,
} from '@backstage/frontend-plugin-api';
import LibraryAddIcon from '@material-ui/icons/LibraryAdd';
import { rootRouteRef } from './routes';

/**
 * NH44 Onboarding plugin — single + bulk paths from the mockup.
 */
export const nh44OnboardingPlugin = createFrontendPlugin({
  pluginId: 'nh44-onboarding',
  extensions: [
    PageBlueprint.make({
      name: 'onboarding',
      params: {
        path: '/onboarding',
        title: 'Onboarding',
        icon: <LibraryAddIcon />,
        routeRef: rootRouteRef,
        noHeader: true,
        loader: async () => {
          const { OnboardingPage } = await import('./components/OnboardingPage');
          return <OnboardingPage />;
        },
      },
    }),
  ],
  routes: {
    root: rootRouteRef,
  },
});
