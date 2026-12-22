import React from 'react';
import {
  createFrontendModule,
  createRouteRef,
  PageBlueprint,
} from '@backstage/frontend-plugin-api';
import DashboardIcon from '@material-ui/icons/Dashboard';
import AssessmentIcon from '@material-ui/icons/Assessment';
import SecurityIcon from '@material-ui/icons/Security';
import LockIcon from '@material-ui/icons/Lock';
import HistoryIcon from '@material-ui/icons/History';
import SettingsIcon from '@material-ui/icons/Settings';
import { ComingSoonPage } from './ComingSoonPage';

type PortalRoute = {
  name: string;
  path: string;
  title: string;
  summary: string;
  icon: React.ReactElement;
  routeRef: ReturnType<typeof createRouteRef>;
};

/** Coming-soon placeholders. Applications + Onboarding are real surfaces. */
const ROUTES: PortalRoute[] = [
  {
    name: 'dashboard',
    path: '/',
    title: 'Dashboard',
    summary:
      'Portfolio health, delivery signals, and shortcuts will appear on this dashboard.',
    icon: <DashboardIcon />,
    routeRef: createRouteRef(),
  },
  {
    name: 'scorecard',
    path: '/scorecard',
    title: 'Scorecard',
    summary: 'Scorecard rules and maturity views are not wired yet.',
    icon: <AssessmentIcon />,
    routeRef: createRouteRef(),
  },
  {
    name: 'security',
    path: '/security',
    title: 'Security',
    summary:
      'Org-wide security posture (CodeQL, secrets, policies) will be summarized here.',
    icon: <SecurityIcon />,
    routeRef: createRouteRef(),
  },
  {
    name: 'access',
    path: '/access',
    title: 'Access',
    summary: 'Users, groups, and role assignments will be managed here.',
    icon: <LockIcon />,
    routeRef: createRouteRef(),
  },
  {
    name: 'audit',
    path: '/audit',
    title: 'Audit trail',
    summary: 'The audit trail of portal actions will be listed here.',
    icon: <HistoryIcon />,
    routeRef: createRouteRef(),
  },
  {
    name: 'portal-settings',
    path: '/portal-settings',
    title: 'Settings',
    summary: 'Portal-wide settings from the NH44 mockup will appear here.',
    icon: <SettingsIcon />,
    routeRef: createRouteRef(),
  },
];

const pages = ROUTES.map(route =>
  PageBlueprint.make({
    name: route.name,
    params: {
      path: route.path,
      title: route.title,
      icon: route.icon,
      routeRef: route.routeRef,
      noHeader: true,
      loader: async () => {
        if (route.name === 'access') {
          const { AccessPage } = await import('../access/AccessPage');
          return <AccessPage />;
        }
        return <ComingSoonPage title={route.title} summary={route.summary} />;
      },
    },
  }),
);

export const portalModule = createFrontendModule({
  pluginId: 'app',
  extensions: pages,
});
